# 古登堡书屋

基于 [Project Gutenberg](https://www.gutenberg.org) 公版书数据的纯静态图书网站:浏览、搜索、在线阅读、下载电子书。零运行时依赖(Node 内置模块),适合部署到 GitHub Pages。

## 功能

- **书目总览**:卡片式书墙,支持书名/作者/主题搜索、语言筛选、三种排序
- **在线阅读**:浏览器按需加载纯文本,自动去除样板文字、识别章节、分页排版;记忆阅读进度、可调字号
- **电子书下载**:EPUB / Kindle / TXT 链接直达 Gutenberg 官方文件
- **浅色 / 深色**主题自适应

## 本地开发

```bash
npm run fetch     # 从 gutenberg.org 抓取元数据、正文、封面 → data/(有缓存,可断点续抓)
npm run build     # 生成静态站点 → site/
npm run preview   # 本地预览 http://localhost:1314

# 或者一条命令完成抓取+构建:
npm run all
```

模拟 GitHub Pages 子路径构建(仓库部署后链接才正确):

```bash
npm run build -- --base=/gutenberg/
```

## 增删书目

编辑 `config.json` 的 `books` 数组,每项是 Gutenberg 书目 ID 和一个用于校验的期望书名片段:

```json
{ "id": 1342, "t": "Pride and Prejudice" }
```

然后重新 `npm run all`。若实际书名与预期不符,抓取结束会在终端列出警示。

## 部署到 GitHub Pages

1. 将本仓库推送到 GitHub 的 `main` 分支
2. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**
3. 之后每次 push 会自动执行 `.github/workflows/deploy.yml`:抓取数据 → 构建(自动按仓库名设置子路径)→ 部署

> 站点地址为 `https://<用户名>.github.io/<仓库名>/`。若使用 `<用户名>.github.io` 仓库或自定义域名(根路径),把 `deploy.yml` 中构建步骤的 `--base` 参数改为 `/` 即可。

## 目录结构

```
├── config.json              # 站点配置与精选书目
├── scripts/
│   ├── fetch.js             # 数据抓取(限速 + 重试 + 断点续抓)
│   ├── build.js             # 静态站点生成(含页面模板)
│   └── preview.js           # 本地预览服务器
├── src/assets/              # 样式与前端脚本(构建时复制)
├── .github/workflows/       # CI 自动部署
├── data/                    # 抓取的书目数据(不入库)
└── site/                    # 生成的站点(不入库)
```

## 版权说明

- 书目数据与文本均来自 Project Gutenberg,属美国公有领域作品
- 电子书文件由 gutenberg.org 官方服务器直接提供,本站不存储副本(仅缓存纯文本用于在线阅读)
