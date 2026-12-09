# reword

公有领域图书的**原文—中文对照**阅读站。原文语种不限于英语;每本书提供原文、中文、对照三种读法,逐段对应。零运行时依赖(Node 内置模块),部署在 GitHub Pages,域名 reword.page。

## 功能

- **三种读法**:原文、中文译文、逐段对照(中文在上、原文在下),阅读中随时切换
- **多来源**:原文取自 Project Gutenberg、Standard Ebooks、青空文库等公有领域书目平台,站内有"来源"一页逐个说明
- **版权门禁**:构建时按"美国 ∩ 中国"判定,不是公有领域的作品无法上线;每本书的页面写明卒年、初版年份、来源与许可
- **阅读器**:章节目录、按句分页、方向键翻页、进度记忆、字号调节;电脑、平板、手机自适应
- **中文电子书**:有译文的书自动生成中文 TXT 与 EPUB 下载
- **排行榜**:各来源平台自己的总榜前 100,只反映各站读者的访问与下载热度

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

**想为某本书贡献译文?** 见 [文学翻译指南](docs/translation-guide.md)、[翻译 Skill](skills/reword-translation/SKILL.md) 和 [出版契约](docs/translation/publication-contract.md)。四阶段流程包括作品准备与风格校准、章节初译与结构校验、独立综合审校与定向修订、章节验收与问题沉淀；全书统稿及发布另需维护者确认。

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

## 部署

推送到 `main` 后,GitHub Actions 自动构建并部署(作品数据已在仓库内,构建不联网)。站点:https://reword.page/ 。

> 译文版权归 reword 所有(取自 BY-SA 来源的作品另行注明),仅供学习交流,以原文为准。

## 目录结构

```
├── config.json              # 站点名称与标语
├── works/<id>/              # 上线作品:meta.json、original.json、cover.jpg
├── translations/<id>/       # 中文译文(与原文逐段对齐)
├── catalog/                 # 本地目录索引(候选作品注册表,不上线)
├── scripts/
│   ├── build.js             # 静态站生成(含版权门禁)
│   ├── catalog.js           # 目录索引:build / check / find / fetch
│   ├── catalog-job.js       # 后台建目录任务(只取目录与元数据)
│   ├── fetch.js · segment.js  # Project Gutenberg 取书与切段
│   ├── preview.js           # 本地预览服务器
│   └── lib/                 # 版权规则、HTTP 客户端、电子书生成
├── src/
│   ├── assets/              # 样式与前端脚本
│   ├── data/                # 来源页与排行榜页的数据
│   └── pages/about.html     # 关于页正文
├── data/                    # 抓取的原始数据与目录快照(不入库)
├── docs/public-domain-sources.md  # 调研、版权规则与推进策略
└── site/                    # 生成的站点(不入库)
```
