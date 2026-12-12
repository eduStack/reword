# reword

公有领域图书的**原文—中文对照**阅读站。原文语种不限于英语;每本书提供原文、中文、对照三种读法,逐段对应。零运行时依赖(Node 内置模块),部署在 GitHub Pages,域名 reword.page。

## 功能

- **三种读法**:原文、中文译文、逐段对照(中文在上、原文在下),阅读中随时切换
- **多来源**:原文取自 Project Gutenberg、Standard Ebooks、青空文库等公有领域书目平台,站内有"来源"一页逐个说明
- **版权门禁**:构建时按"美国 ∩ 中国"判定,不是公有领域的作品无法上线;每本书的页面写明卒年、初版年份、来源与许可
- **阅读器**:章节目录、按句分页、方向键翻页、进度记忆、字号调节;电脑、平板、手机自适应
- **中文电子书**:有译文的书自动生成中文 TXT 与 EPUB 下载
- **排行榜**:各来源平台自己的总榜前 100,只反映各站读者的访问与下载热度
- **PWA**:可添加到主屏幕当应用用;打开过的书离线可读,联网后自动换成最新内容

## 本地开发

```bash
npm run build      # 用仓库内的作品数据生成 site/(不联网)
npm run preview    # 本地预览 http://localhost:1314
npm run build -- --base=/reword/   # 按子路径构建
```

## 添加一本书

作品数据放在仓库内的 `works/<id>/`,构建只从这里读取:

| 文件 | 内容 |
|------|------|
| `meta.json` | 书名、作者与卒年、原文语种、初版年份、来源平台与编号、原文下载链接、许可说明 |
| `original.json` | 原文段落 `{paragraphs:[{t,h,c}], chapters, stats}` |
| `cover.jpg` | 封面(可选) |

中文译文放在 `translations/<id>/`,按章存为 `ch00.json`、`ch01.json`…(字符串数组),须与原文段落一一对应;段数不一致时构建失败。没有译书的书只提供原文阅读。

**想为某本书贡献译文?** 见 [文学翻译指南](docs/translation-guide.md)、[翻译 Skill](skills/reword-translation/SKILL.md) 和 [出版契约](docs/translation/publication-contract.md)。四阶段流程包括轻量全书理解与风格校准、高质量连续主译与结构校验、双视角独立审校、高能力最终编辑与章节接受；全书统稿及发布另需维护者确认。

取自 Project Gutenberg 的书可先用 `node scripts/fetch.js` 与 `node scripts/segment.js` 取到 `data/books/<id>/`(元数据、正文、切分好的段落),再整理进 `works/`。

```json
{
  "id": "64317",
  "title": "The Great Gatsby",
  "titleZh": "了不起的盖茨比",
  "author": "F. Scott Fitzgerald",
  "authorDeathYear": 1940,
  "lang": "en",
  "pubYear": 1925,
  "source": { "id": "gutenberg", "ref": "64317", "url": "https://www.gutenberg.org/ebooks/64317" },
  "attribution": "英文原文取自 Project Gutenberg 第 64317 号电子书,属公有领域。",
  "published": true
}
```

来源平台的信息在 `src/data/sources.json`("来源"页据此生成);`published` 设为 `false` 的作品不会被构建。

## 规划:多源公有领域接入

Standard Ebooks、Wikisource、青空文库、Faded Page、Gallica、TextGrid、Liber Liber、Project Runeberg 的调研结论、版权规则、候选作品池、架构设计与分阶段方案见 [docs/public-domain-sources.md](docs/public-domain-sources.md)。

## 目录索引(本地,不上线)

`catalog/` 是候选作品的注册表与生成的索引(`works.json` → `INDEX.md`)。它只在本地使用,不进入站点构建。

```bash
npm run catalog -- build            # 校验注册表并生成 catalog/INDEX.md
npm run catalog -- check <workKey>  # 查看一部作品的版权判定
npm run catalog -- find <关键词>     # 在来源目录快照中检索书名/作者
npm run catalog -- fetch            # 重新取来源目录快照(Gutenberg、Standard Ebooks)
node scripts/catalog-job.js --dry-run   # 查看后台建目录任务的进度
npm run catalog -- rankings         # 查看各来源的榜单
npm run catalog -- export-rankings  # 把榜单导出为站点"排行榜"页的数据
```

后台任务只拉取目录页、榜单与元数据,不下载原书、不翻译;用法与停止方式见 `docs/public-domain-sources.md` 第 10 节。

## PWA 与缓存

站点可以添加到主屏幕当应用用(安卓的 Chrome、Edge 会提示安装;iOS 在 Safari 里"添加到主屏幕"),打开过的书断网也能读。构建为此多生成三个文件:`manifest.json`(应用清单)、`offline.html`(断网时的提示页)、`sw.js`(service worker;源码是 `src/service-worker.js`,由 `scripts/lib/pwa.js` 填入配置)。应用图标都由 `src/assets/reword-logo.png` 缩放而来:普通图标(192、512)和 iOS 主屏幕图标(180)是原图铺满;可遮罩图标(512)供安卓启动器裁成圆形或圆角形,所以用原图铺满模糊后作底,图案缩到 77% 放在正中,免得被裁掉。换了 logo 之后这四个 PNG 要重新生成。图标下面的名字取 `config.json` 的 `appName`(现在是 Reword),没有这一项时用站点名称。浏览器标签页的图标是另一个文件 `src/assets/favicon.ico`(一个 ICO 里装了 16、24、32、48、64、128、256 七种尺寸,浏览器自己挑合适的),与主屏幕图标分开维护。

**译文更新怎么送到读者手上**:构建时给每份原文、译文、封面、样式、脚本算一个内容版本号(`scripts/lib/version.js`),页面里写的地址是 `文件?v=版本号`。内容一改地址就变,旧缓存自然失效,读者下次打开就是新版。阅读进度记的是"读到原文第几段"而不是页码,所以换了新版也不会跳位置。贡献者不需要为此做任何事。

| 请求 | service worker 的做法 |
|------|----------------------|
| 页面 | 在线时取最新(每次向服务器校验);离线,或在线但 4 秒没响应,就用缓存里的上一版 |
| 样式、脚本、图标、原文、译文、封面 | 地址带版本号,内容不会变:有缓存就直接用,没有才下载 |
| EPUB、TXT 下载,站外的请求 | 不经过 service worker |

几点行为细节:

- 第一次打开一本书时,页面会把已经取到的原文、译文交给 service worker 存一份;service worker 接管时还会把正在打开的这一页补存进缓存。所以只打开过一次,这本书当场就能离线重开。
- 访问过的页面按路径缓存,跨版本保留。更新之后,旧版文件只要还有缓存里的页面在引用就先留着(读者离线时打开的仍是那份旧页面,要配齐才读得成),等那些页面在线时更新过再清掉。
- 安装时预取外壳、封面和首页,所以添加到主屏幕之后,首页立刻能离线打开。
- service worker 的版本号是清单、离线页内容和全部带版本号地址的哈希,内容没变的重复构建不会让读者白白更新一遍。

调试时想清掉缓存:浏览器开发者工具的 Application(应用)面板 → Service Workers → Unregister,再删掉 Cache storage(`reword-pages`、`reword-shell-*`、`reword-data-1`);勾上 Update on reload 可以让每次刷新都检查 `sw.js`。本地预览(`npm run preview`)同样会注册 service worker。

## 部署

推送到 `main` 后,GitHub Actions 自动构建并部署(作品数据已在仓库内,构建不联网)。站点:https://reword.page/ 。

> 译文版权归 reword 所有(取自 BY-SA 来源的作品另行注明),仅供学习交流,以原文为准。

## 目录结构

```
├── config.json              # 站点名称、应用名与标语
├── works/<id>/              # 上线作品:meta.json、original.json、cover.jpg
├── translations/<id>/       # 中文译文(与原文逐段对齐)
├── catalog/                 # 本地目录索引(候选作品注册表,不上线)
├── scripts/
│   ├── build.js             # 静态站生成(含版权门禁)
│   ├── catalog.js           # 目录索引:build / check / find / fetch
│   ├── catalog-job.js       # 后台建目录任务(只取目录与元数据)
│   ├── fetch.js · segment.js  # Project Gutenberg 取书与切段
│   ├── preview.js           # 本地预览服务器
│   └── lib/                 # 版权规则、HTTP 客户端、电子书生成、内容版本号、PWA 文件生成
├── src/
│   ├── service-worker.js    # service worker 源码(构建时填入配置,生成 site/sw.js)
│   ├── assets/              # 样式、前端脚本、图标
│   ├── data/                # 来源页与排行榜页的数据
│   └── pages/about.html     # 关于页正文
├── data/                    # 抓取的原始数据与目录快照(不入库)
├── docs/public-domain-sources.md  # 调研、版权规则与推进策略
└── site/                    # 生成的站点(不入库)
```
