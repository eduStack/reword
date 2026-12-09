/**
 * reword 的 service worker —— 模板
 *
 * 构建时 scripts/lib/pwa.js 把下面一行的占位符换成真实配置,写成 site/sw.js;
 * 站点上的 sw.js 是生成物,改了这个文件要重新构建。策略说明见 README 的"PWA 与缓存"。
 *
 *   页面                在线时取最新;离线,或在线但超过 timeout 毫秒还没响应,就用缓存里的上一版
 *   带版本号的文件      地址形如 文件?v=…,内容永远不变(样式、脚本、原文、译文、封面):有缓存就直接用,没有才下载
 *   EPUB / TXT 下载     不经过这里
 *   站点范围之外        不经过这里
 */
'use strict';

const CONFIG = __REWORD_SW_CONFIG__;

const ORIGIN = self.location.origin;
const SHELL_CACHE = `reword-shell-${CONFIG.version}`; // 清单与离线提示页:每个版本一份
const PAGE_CACHE = 'reword-pages'; // 访问过的页面,按路径记;跨版本保留,更新后不必重新访问就能离线打开
const DATA_CACHE = 'reword-data-1'; // 带版本号的文件
const CURRENT_DATA = new Set(CONFIG.current.map((p) => ORIGIN + CONFIG.base + p));

const absolute = (p) => ORIGIN + CONFIG.base + p;

/** 站内路径(以 / 开头);不在站点范围内返回 null */
function sitePath(url) {
  if (url.origin !== ORIGIN || !url.pathname.startsWith(CONFIG.base)) return null;
  return url.pathname.slice(CONFIG.base.length - 1);
}

/** 页面按路径记(?mode=… 这类参数不影响页面内容);其它按完整地址记 */
function cacheKey(req, isNav) {
  return new Request(isNav ? ORIGIN + new URL(req.url).pathname : req.url);
}

async function offlineResponse(isNav) {
  if (!isNav) return Response.error();
  const cache = await caches.open(SHELL_CACHE);
  const page = await cache.match(absolute('offline.html'));
  return (
    page ||
    new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>离线</title><p>现在是离线状态,这一页还没有存到本机。</p>', {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    })
  );
}

/**
 * 清掉旧版本的带版本号文件:当前版本用不到、缓存里的页面也不再引用的那些。
 * 缓存里的旧页面还引用着上一版的样式、译文时先留着——读者离线时打开的仍是那份旧页面,得配齐才读得成;
 * 等这些页面在线时更新过,它们就不再被引用,下一次清理时删掉。
 */
async function pruneData() {
  const data = await caches.open(DATA_CACHE);
  const stale = (await data.keys()).filter((r) => r.url.includes('?v=') && !CURRENT_DATA.has(r.url));
  if (!stale.length) return;
  const keep = new Set(CURRENT_DATA);
  const pages = await caches.open(PAGE_CACHE);
  for (const req of await pages.keys()) {
    const res = await pages.match(req);
    if (!res) continue;
    for (const m of (await res.text()).matchAll(/(\/[^"'()\s<>]+\?v=[0-9a-f]{10})/g)) keep.add(ORIGIN + m[1]);
  }
  await Promise.all(stale.filter((r) => !keep.has(r.url)).map((r) => data.delete(r)));
}

/** 在线优先:有缓存时限时等网络,超时先用缓存;网络结果回来后照样更新缓存 */
function networkFirst(event, isNav) {
  const req = event.request;
  const key = cacheKey(req, isNav);
  const cachePromise = caches.open(PAGE_CACHE);
  // cache: 'no-cache':每次都向服务器校验(没变时只回 304),不受托管方十分钟浏览器缓存期的影响
  const network = fetch(new Request(req.url, { headers: req.headers, cache: 'no-cache' }))
    .then((res) => {
      if (res.ok && res.type === 'basic') {
        cachePromise
          .then((cache) => cache.put(key, res.clone()))
          .then(() => {
            // 页面更新后,它引用的旧版文件可能没人要了
            if (isNav) return pruneData();
          })
          .catch(() => {});
      }
      return res;
    })
    .catch(() => null);
  // 网络这一步结束之前不让 worker 被回收:超时后仍要把缓存更新完
  event.waitUntil(network);
  event.respondWith(
    (async () => {
      const cached = await (await cachePromise).match(key);
      if (!cached) return (await network) || offlineResponse(isNav);
      let timer = null;
      const timeout = new Promise((resolve) => {
        timer = setTimeout(resolve, CONFIG.timeout, null);
      });
      const res = await Promise.race([network, timeout]);
      clearTimeout(timer);
      // 404 照实给(页面确实没了);其它失败(5xx、断网)退回缓存
      return res && (res.ok || res.status === 404) ? res : cached;
    })()
  );
}

/** 带版本号的文件:内容永远不变,有缓存就用缓存 */
async function cacheFirst(req) {
  const cache = await caches.open(DATA_CACHE);
  const cached = await cache.match(req.url);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) await cache.put(req.url, res.clone());
  return res;
}

/** 取一个文件存进缓存。绕开浏览器缓存直接问服务器:预取的目的就是把新版拿回来 */
async function putFresh(cache, url) {
  const res = await fetch(new Request(url, { cache: 'reload' }));
  if (res.ok && res.type === 'basic') await cache.put(url, res.clone());
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE);
      const data = await caches.open(DATA_CACHE);
      // 单个文件取不到(比如安装时正好断网)不算失败,下次用到时会再取。
      // 首页(空串)存进页面缓存,与在线时打开页面的记法一致,装完立刻能离线打开
      const pages = await caches.open(PAGE_CACHE);
      await Promise.all(
        CONFIG.precache.map((p) => {
          const target = p.includes('?v=') ? data : p === '' ? pages : shell;
          return putFresh(target, absolute(p)).catch(() => null);
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const stale = (await caches.keys()).filter((name) => name.startsWith('reword-shell-') && name !== SHELL_CACHE);
      await Promise.all(stale.map((name) => caches.delete(name)));
      await pruneData();
      await self.clients.claim();
      // 正在打开的页面是在本 worker 接管之前加载的,没经过缓存:补存一份,第一次访问之后就能离线重开
      const pages = await caches.open(PAGE_CACHE);
      const open = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
      await Promise.all(
        open.map((client) => {
          const p = sitePath(new URL(client.url));
          if (p === null || p.startsWith('/downloads/')) return null;
          return putFresh(pages, ORIGIN + new URL(client.url).pathname).catch(() => null);
        })
      );
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const p = sitePath(url);
  if (p === null || p.startsWith('/downloads/')) return;

  if (url.searchParams.has('v')) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (req.mode === 'navigate') {
    networkFirst(event, true);
    return;
  }
  if (p.startsWith('/assets/')) networkFirst(event, false); // 缓存里的旧页面用的还是不带版本号的地址
});

/** 页面把已经取到的原文、译文交过来存一份(第一次打开时取数还不经过这里,不存的话要等第二次打开才能离线读) */
self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || msg.type !== 'reword-cache-data' || !Array.isArray(msg.entries)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(DATA_CACHE);
      for (const entry of msg.entries) {
        if (!entry || typeof entry.url !== 'string' || typeof entry.body !== 'object' || entry.body === null) continue;
        const url = new URL(entry.url, self.location.href);
        const p = sitePath(url);
        // 只收本站、带版本号的原文与译文
        if (!p || !/^\/assets\/(books|translations)\//.test(p) || !url.searchParams.has('v')) continue;
        if (await cache.match(url.href)) continue;
        await cache.put(url.href, new Response(JSON.stringify(entry.body), { headers: { 'Content-Type': 'application/json; charset=utf-8' } }));
      }
    })()
  );
});
