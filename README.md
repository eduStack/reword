# reword

公有领域经典图书阅读站,版式仿 Gutenberg 经典界面。所有图书均为公有领域作品(原文来源包括 [Project Gutenberg](https://www.gutenberg.org) 等),附**中文全译**,支持英文原文 / 中文译文 / 双语对照三种阅读模式。零运行时依赖(Node 内置模块),部署于 GitHub Pages,域名 reword.page。

## 功能

- **经典版式**:首页搜索 + "最新发布"书目列表;图书页含书目记录表、下载格式表
- **三种阅读模式**:原文、译文、逐段双语对照,阅读中随时切换
- **阅读器**:章节目录、按句分页、翻页(方向键)、阅读进度记忆、字号调节
- **逐段对齐**:译文与原文按段落一一对应(全书 1650 段,已校验零错位)

## 本地开发

```bash
npm run fetch     # 抓取元数据、正文、封面 → data/(带缓存)
node scripts/segment.js   # 切分段落 → data/books/<id>/paras.json
npm run build     # 生成静态站点 → site/(自动合并译文并校验段数)
npm run preview   # 本地预览 http://localhost:1314
```

模拟 GitHub Pages 子路径构建:`npm run build -- --base=/reword/`

## 增删书目

1. 编辑 `config.json` 的 `books` 数组(Gutenberg 书目 ID + 期望书名片段)
2. 依次运行 `npm run fetch`、`node scripts/segment.js`、`npm run build`

## 翻译一本书

译文放在仓库根的 `translations/<id>/` 下(入库保存),按章节存 `ch00.json`、`ch01.json`…(JSON 字符串数组,与原文段落逐一对齐)。构建时合并为 `assets/translations/<id>.zh.json` 并**校验段数一致**,不一致则构建失败。无译文的书自动只提供原文模式。

## 部署

推送到 `main` 后,GitHub Actions 自动执行 抓取 → 构建(按仓库名设置子路径)→ 部署 Pages。站点:`https://edustack.github.io/reword/`。

> 译文版权归 reword 所有,仅供学习交流,以原文为准。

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
```

后台任务只拉取目录页与元数据,不下载原书、不翻译;用法与停止方式见 `docs/public-domain-sources.md` 第 10 节。

## 目录结构

```
├── config.json              # 站点配置与书目
├── scripts/
│   ├── fetch.js             # 数据抓取(限速 + 断点续抓)
│   ├── segment.js           # 段落切分(翻译与阅读共用同一切分)
│   ├── build.js             # 静态站生成(含三种模式阅读器)
│   └── preview.js           # 本地预览服务器
├── src/assets/              # 样式与前端脚本
├── data/books/<id>/         # 元数据、正文、封面、paras.json(不入库)
├── translations/<id>/       # 分章 JSON 译文(入库,全书对齐)
├── .github/workflows/       # CI 自动部署
└── site/                    # 生成的站点(不入库)
```
