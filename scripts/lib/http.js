/**
 * http.js — 目录抓取与校验共用的 HTTP 客户端(零依赖)
 *
 * - 强制 IPv4(本机 IPv6 不通)
 * - 识别 HTTPS_PROXY / HTTP_PROXY / ALL_PROXY 环境变量中的 HTTP 代理(CONNECT 隧道)
 * - 全局限速、重定向、gzip、对限流与 5xx 的等待重试
 * - User-Agent 标明站点身份
 */
'use strict';

const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const tls = require('node:tls');
const zlib = require('node:zlib');

const UA = 'reword-catalog/1.0 (https://reword.page; https://github.com/eduStack/reword)';
let minInterval = 1000;
let lastAt = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function setRate(ms) {
  minInterval = ms;
}

function throttle() {
  const wait = lastAt + minInterval - Date.now();
  lastAt = Date.now() + Math.max(0, wait);
  return wait > 0 ? sleep(wait) : Promise.resolve();
}

function noProxy(host) {
  const v = process.env.NO_PROXY || process.env.no_proxy || '';
  return v
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .some((s) => host === s || host.endsWith('.' + s));
}

function proxyFor(url) {
  if (noProxy(url.hostname)) return null;
  const keys = url.protocol === 'http:' ? ['HTTP_PROXY', 'http_proxy'] : ['HTTPS_PROXY', 'https_proxy'];
  for (const k of [...keys, 'ALL_PROXY', 'all_proxy']) {
    const v = process.env[k];
    if (v) {
      const p = new URL(v);
      if (p.protocol === 'http:') return p; // 仅支持 HTTP 代理;socks 代理忽略
    }
  }
  return null;
}

function connectTunnel(proxy, host, port, timeout) {
  return new Promise((resolve, reject) => {
    const sock = net.connect({
      host: proxy.hostname,
      port: Number(proxy.port) || 80,
      family: net.isIPv4(proxy.hostname) ? 4 : undefined,
    });
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error('代理连接超时'));
    }, timeout);
    sock.once('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    sock.on('connect', () => {
      const cred =
        proxy.username || proxy.password
          ? 'Proxy-Authorization: Basic ' +
            Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64') +
            '\r\n'
          : '';
      sock.write(`CONNECT ${host}:${port} HTTP/1.1\r\nHost: ${host}:${port}\r\n${cred}\r\n`);
    });
    let head = '';
    sock.on('data', function onData(chunk) {
      head += chunk.toString('latin1');
      if (!head.includes('\r\n\r\n')) return;
      sock.removeListener('data', onData);
      clearTimeout(timer);
      if (!/^HTTP\/1\.[01] 200/.test(head)) {
        sock.destroy();
        reject(new Error('代理 CONNECT 失败: ' + head.split('\r\n')[0]));
        return;
      }
      const secure = tls.connect({ socket: sock, servername: host, ALPNProtocols: ['http/1.1'] });
      secure.once('secureConnect', () => resolve(secure));
      secure.once('error', reject);
    });
  });
}

class ProxyAgent extends https.Agent {
  constructor(proxy, timeout) {
    super({ keepAlive: false });
    this.proxy = proxy;
    this.timeout = timeout;
  }
  createConnection(options, callback) {
    connectTunnel(this.proxy, options.host, options.port || 443, this.timeout).then(
      (s) => callback(null, s),
      (e) => callback(e)
    );
  }
}

function rawRequest(url, { method = 'GET', headers = {}, body = null, timeout }) {
  return new Promise((resolve, reject) => {
    const proxy = proxyFor(url);
    const isTls = url.protocol === 'https:';
    const options = {
      method,
      family: 4,
      timeout,
      headers: { 'User-Agent': UA, Accept: '*/*', 'Accept-Encoding': 'gzip', ...headers }
    };
    if (body != null) {
      options.headers['Content-Length'] = Buffer.byteLength(body);
      if (!options.headers['Content-Type']) options.headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    if (isTls) {
      options.agent = proxy ? new ProxyAgent(proxy, timeout) : false;
      options.hostname = url.hostname;
      options.port = 443;
      options.path = url.pathname + url.search;
    } else if (proxy) {
      options.agent = false;
      options.host = proxy.hostname;
      options.port = Number(proxy.port) || 80;
      options.path = url.href;
      options.headers.Host = url.host;
    } else {
      options.agent = false;
      options.hostname = url.hostname;
      options.port = 80;
      options.path = url.pathname + url.search;
    }
    const req = (isTls ? https : http).request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let body = Buffer.concat(chunks);
        if (res.headers['content-encoding'] === 'gzip') {
          try {
            body = zlib.gunzipSync(body);
          } catch (e) {
            /* 保持原样 */
          }
        }
        resolve({ status: res.statusCode, headers: res.headers, body });
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('请求超时')));
    req.on('error', reject);
    if (body != null) req.write(body);
    req.end();
  });
}

/**
 * 发请求并跟随重定向。返回 { status, headers, body }。
 * 遇到限流(403/429)或 5xx 会等待后重试,重试用尽仍失败则抛错;404 原样返回。
 * form 传入对象时按 POST 提交表单(application/x-www-form-urlencoded)。
 */
async function request(urlStr, { headers = {}, tries = 3, timeout = 60000, maxRedirects = 5, method = 'GET', form = null } = {}) {
  let url = new URL(urlStr);
  const body = form ? new URLSearchParams(form).toString() : null;
  for (let hop = 0; ; hop++) {
    if (hop > maxRedirects) throw new Error('重定向次数过多');
    let res;
    for (let i = 0; ; i++) {
      await throttle();
      try {
        res = await rawRequest(url, {
          method: hop === 0 ? method : 'GET',
          headers,
          body: hop === 0 ? body : null,
          timeout
        });
      } catch (err) {
        if (i >= tries - 1) throw err;
        await sleep(10000 * (i + 1));
        continue;
      }
      if (res.status === 403 || res.status === 429 || res.status >= 500) {
        if (i >= tries - 1) throw new Error(`HTTP ${res.status}: ${url}`);
        await sleep(20000);
        continue;
      }
      break;
    }
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location) {
      url = new URL(res.headers.location, url);
      continue;
    }
    return res;
  }
}

const get = (url, opts) => request(url, opts);
const post = (url, form, opts) => request(url, { ...opts, method: 'POST', form });

module.exports = { get, post, request, setRate, UA };
