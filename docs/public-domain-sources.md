# reword 多源公有领域图书资源体系:调研、系统分析与实施方案

> 状态:**调研与方案完成,待决策后进入开发**(本阶段未改动任何站点代码)
> 日期:2026-12-08
> 核实标注:✅ 已直接核实(官方页面/API 实测) · ◐ 部分核实 · ○ 未能直接核实,依据既有常识或二手资料

## 0. 摘要

1. 八个平台全部调研完毕。**Standard Ebooks、Faded Page、Wikisource、青空文库四个平台的许可与获取路径已直接核实**;DTA 的许可与下载、Liber Liber 的许可条款、Runeberg 的规模与使用声明也已核实。**未能直接核实**的是:Gallica 的接口细节、TextGrid 现行 API、Liber Liber 作品页格式、Runeberg 页级结构、青空文库官方 CSV 入口,列入 §8 待核清单。
2. 各源的权利结构差异很大,必须分三层处理:**原著版权 / 数字化版本的许可 / 平台使用规约**(§4)。同一本书在不同平台可用性不同,例如 Standard Ebooks 是 CC0,DTA 与 Wikisource 是 CC BY-SA(演绎作品须同样共享),Liber Liber 的正文自由但其排版封面是 BY-NC-SA。
3. **托管地决定可用书目。** GitHub Pages 在美国,受"出版后 95 年"规则约束(2026 年:1930 年及以前出版)。这会把一批 1930 年代的非英语现代主义经典挡在门外(布罗赫、横光利一《上海》、太宰治等)。这是本方案最大的待决策项(§9-1)。
4. 架构上,**现有管线可完整保留为下游契约**。新增"源适配器 → 统一 RawDocument → 版权/许可门禁",接到现有的 segment → 对齐 → 构建。
5. 建议实施顺序:P0 框架与门禁 → P1 Standard Ebooks(验证去重)→ P2 青空文库(选题价值最高、路径已核实)→ P3 Liber Liber → P4 DTA/TextGrid → P5 Wikisource 多语种、Runeberg、Gallica。

## 1. 目标与原则

1. **多源接入**:不再局限于 Project Gutenberg。
2. **原文语种优先**:直接取原著语种文本,不做"原文→英译→中译"的二次转译(法律与质量双重风险,见 §4.2)。
3. **缺译/旧译优先**:优先有文学价值、但缺优质中译、现有译本陈旧或从未译过的作品(候选池见 §5)。
4. **版权从严**:以发布地(美国)与中国两个法域的交集为准(§4.3、§4.6)。
5. **证据留存**:每本书的版权判定、来源、许可都写进元数据,可复核。

## 2. 平台调研

### 2.0 总览

| 平台 | 主要语种 | 规模 | 文本质量 | 版本许可 | 获取方式 | 接入难度 | 核实 |
|------|---------|------|---------|---------|---------|:--:|:--:|
| Project Gutenberg | 英为主,多语 | 79,769 条(文本 78,518) | 志愿校对,参差 | 美国公版 + PG 许可 | RDF/TXT 直链(现有) | 已接入 | ✅ |
| Standard Ebooks | 英 | 1551 种 | **顶级**(语义化 XHTML) | **CC0** | GitHub 每书一仓库、OPDS | 低 | ✅ |
| Faded Page | 英(加)为主 | 9232 本 | 分布式校对 | 加拿大公版 | 无 API,需爬列表;EPUB/TXT | 中 | ✅ |
| Wikisource | 多语种 | 中文库 544 万页居首 | 扫描对照,分级 | **CC BY-SA 4.0** | MediaWiki API、dumps | 中 | ✅ |
| 青空文库 | 日 | 未取得官方计数(○) | 人工录入+校对 | 公版作品自由使用 | 索引页→卡片→HTML | 低–中 | ✅ |
| Liber Liber | 意 | 未核实(○) | 待核 | 正文自由;排版封面 BY-NC-SA | WordPress 列表页 | 中 | ◐ |
| Gallica | 法为主 | 数百万文献 | **OCR,未校对** | 公版复制品 | SRU/IIIF(未核实) | 高 | ◐ |
| TextGrid / DTA | 德 | DTA 核心约 1500 种 | **TEI 精编** | DTA:CC BY-SA 4.0;TG 逐件不同 | 元数据打包、OAI-PMH;TG API 待核 | 中–高 | ◐ |
| Project Runeberg | 北欧 | 350 万页 | OCR,部分未校对 | 自由使用 | 静态 HTML,无 API | 中–高 | ◐ |

### 2.1 Project Gutenberg(基线,已接入)

- RDF 元数据 `/cache/epub/{id}/pg{id}.rdf`、纯文本 `pg{id}.txt`、封面;限速后稳定。✅(本项目实测)
- **官方目录快照(实测)**:`cache/epub/feeds/pg_catalog.csv`,79,769 条(文本 78,518),列含书名、语种、主题与**作者生卒年**(83% 的条目有);语种前五为英 63,162、法 4,216、芬 3,700、德 2,441、荷 1,118。可用于按卒年做版权预筛和定位编号。
- 收录以美国公版为准并按来源国 life+70 清权(◐,据版权调研)。局限:英文译本多,**非英语原作常只有英译**,不适合作为"原文优先"的来源。

### 2.2 Standard Ebooks ✅

- **覆盖**:志愿者以 PG 等为底本重排精校,GitHub 组织 1556 个公开仓库,其中书目仓库 1551 个(实测);基本为英文。([官网](https://standardebooks.org/)、[GitHub API](https://api.github.com/orgs/standardebooks))
- **质量**:语义化 XHTML,WCAG 2.2 AA 与 EPUB Accessibility 1.1 合规;弯引号、连字符、脚注、统一样式手册。([差异说明](https://standardebooks.org/about/what-makes-standard-ebooks-different))
- **许可**:成品整文件(含标记、封面)**CC0 1.0**;声明底文与封面艺术"据信处于美国公有领域"——**只保证美国口径**。([说明](https://standardebooks.org/about/standard-ebooks-and-the-public-domain))
- **获取**:OPDS(`/feeds/opds`);全量目录 feed 与 bulk zip 仅会员可用;**GitHub 组织每书一仓库**(命名 `作者_书名[_译者]`)是免费的完整批量通道。每书有在线 XHTML 章节(`/text`、单页全文)、epub/azw3/kepub;无独立 txt。([Feeds](https://standardebooks.org/feeds)、[Bulk](https://standardebooks.org/bulk-downloads))
- **定位**:与 PG 高度重叠。对 reword 的价值不是增量,而是**同书更优版本**(去重时的首选版本,见 §6.6)。

### 2.3 Faded Page ✅

- **覆盖**:9232 本;英文 8781、法文 266、德文 124、世界语 16;Canadiana 1603、短篇 1102,加拿大作家与题材为特色。([官网](https://www.fadedpage.com/))
- **质量**:扫描→OCR→分布式校对→排版。([About](https://www.fadedpage.com/about.php))
- **版权**:仅收加拿大公版;官方说明 2023-01-01 起 life+70、旧法已公版者不变,并提示他国用户须自查本国法。([Copyright](https://www.fadedpage.com/copyright.php))
- **获取**:**无 API/OPDS/MARC/bulk**。遍历 `allbooks.php?range=N&n=9232`(每页 250),书页 `showbook.php?pid=…`,下载 `link.php?file=<编号>.<ext>`(HTML/EPUB/MOBI/TXT)。
- **注意**:其收录含加拿大旧法(life+50)下已公版的作者(1971 年及以前去世),新增作品才须满 70 年;与美国 95 年规则口径不同,**入库前必须另过美国线核验**。会"偶尔从 PG harvest",需与 PG/SE 去重。([Mission](https://www.fadedpage.com/mission.php))

### 2.4 Wikisource(维基文库)✅

- **许可**:**CC BY-SA 4.0**(英文库、中文库 siteinfo 实测)。演绎作品(含译文)须署名并以相同许可共享。原始文本本身是公版,但保守做法是遵守平台的许可声明。
- **规模(内容页,API 实测)**:中文 5,441,587 · 波兰 1,354,668 · 英文 1,144,354 · 法文 729,209 · 德文 658,660 · 俄文 636,953 · 意大利文 227,370 · 西班牙文 90,348 · 葡萄牙文 39,730 · 瑞典文 32,874 · 拉丁 22,142 · 匈牙利 21,823 · 日文 19,824 · 芬兰 13,862 · 希腊 12,947。
- **API(实测可用)**:`/w/api.php` 的 `action=parse&prop=sections|text|wikitext`、`list=prefixsearch`(列子页)。作品按**子页一章**组织(实测:《The Great Gatsby》有 `/Chapter 1…9` 子页,部分重定向到具体版本页)。另有 dumps(`dumps.wikimedia.org`,实测可下载)。校对状态接口 `prop=proofread` 存在,返回格式未逐项核实(◐)。
- **质量**:ProofreadPage 机制逐页对照扫描件,各语种库质量不一(◐)。
- **额外价值**:中文库含大量**已进入公版的旧译**(如民国时期译本),可作术语参照或"旧译对照"功能(○,待抽样核实)。
- **定位**:非英语、非日语语种(德/法/意/俄/西/葡/波兰)原文的主要来源,也是候选池版权与版本信息最易交叉验证的地方。

### 2.5 青空文库(Aozora Bunko)✅

- **覆盖**:日本近代文学为主。官方计数未取得(○)。
- **质量**:人工录入、多人校对,附底本与初出信息。
- **利用规准**([原文](https://www.aozora.gr.jp/guide/kijyunn.html),实测):**著作权已消灭的作品**,"有偿无偿不问,可自由复制、再分发、共享",可"自由翻案利用",可转换格式、改写注记形式;**无需支付对价或取得谅解**。青空文库侧**希望**保留作品名、作者、底本、输入者、校正者、日期与"青空文庫作成ファイル"等信息,改换底本时期待注明作业履历。仍在保护期的作品仅限私用,除非卡片另有 CC 等许可。
- **获取**:无 API。索引页 `index_pages/person_all_a.html…` → 图书卡片 `cards/{作者六位}/card{作品号}.html` → 正文 `files/{作品号}_{编码}.html`(实测样例 `cards/000148/files/773_14560.html`)。规准文本提到官方"作家别作品一览 CSV",常见路径均 404,入口待确认(○)。robots.txt 仅见针对个别爬虫的 Crawl-delay(◐)。
- **正文标记(实测)**:Shift_JIS 编码;`<h1 class="title">`、`<h2 class="author">`、`<h3 class="o-midashi">`(大见出)、`<h4 class="naka-midashi">`(中见出,如"一""二"…)——**章节结构显式标记,无需正则猜测**;注音 `<ruby>` 标签密集(样本 1419 个),正文在 `<div class="main_text">`。
- **技术要点**:需处理 Shift_JIS、`<rt>` 注音剥离、外字(Unicode 未收录字符用图片代替,有专门的外字注记)。

### 2.6 Liber Liber ◐

- **许可**([Licenze](https://liberliber.it/opere/libri/licenze/),2021-02-25,实测):**不受著作权保护的作品可自由使用**(可印刷、修改、出售)——判定标准是作者、译者、编者均去世满 70 年。其版本中受保护的部分(**排版、封面**)除非另有说明按 **CC BY-NC-SA 4.0** 发布。仍在保护期的文本仅限个人使用;少数文本使用 GFDL。
- **对 reword 的含义**:正文可用;不要复用其排版与封面。
- **获取**:WordPress 站点(liberliber.it),书目列表 `/opere/libri/opere-a/ … opere-z/`、`/argomento/`。"整套文库下载"是商店商品。robots.txt 含 Content-Signal 声明。**作品页 URL 形态与下载格式未核实(○)**,P3 前需补。

### 2.7 Gallica(法国国家图书馆)◐

- **已核实**:api.bnf.fr 对 Gallica 的描述为"数百万文献,可免费查阅与下载"。([api.bnf.fr](https://api.bnf.fr/))
- **未核实(○)**:gallica.bnf.fr 对自动访问返回 403(直连、代理、浏览器 UA 均被拦截),SRU 检索、IIIF manifest、逐页 OCR 文本、批量数据集导出等接口形态**本次未能实测**。
- **风险**:文本为自动 OCR,老式排版(长 s 等)错误率高,无章节结构。只适合"别处没有"的法语作品,且需自建 OCR 清洗与章节启发式。

### 2.8 TextGrid 与 DTA ◐

- **DTA(Deutsches Textarchiv)✅**:德语核心语料**约 1500 种**,17 世纪初至 20 世纪初,以初版为底本,TEI 编码。([官网](https://www.deutschestextarchiv.de/))
  - **许可**:除另行标注外均为 **CC BY-SA 4.0**(2020-06-16 起,此前为 CC BY-NC 3.0);再利用时须将 **DTA 署名为电子版的制作者**。([Nutzungsbedingungen](https://www.deutschestextarchiv.de/doku/nutzungsbedingungen))
  - **获取**:元数据打包下载(OAI-DC 与 CMDI 的 zip,最近一次 2026-02-12);Atom feed(新增书目);OAI-PMH;OpenSearch。([Download](https://www.deutschestextarchiv.de/download)、[APIs](https://www.deutschestextarchiv.de/api))
- **TextGrid ◐**:定位是 XML/TEI 文本与图像的长期档案库。([textgrid.de](https://textgrid.de/))
  - **许可逐件不同**:发布时由项目自选 CC 许可,**BY-ND 类禁止演绎,不能用于翻译**;接入时必须按对象元数据的许可字段过滤(◐)。
  - **API**:旧的 TG-search 端点返回 404/超时,**现行端点未核实(○)**,P4 前需补。
- **结构**:TEI 中 `tei:div` + `head` 即章节,提取路径清晰。
- **注意**:两者都受德国 life+70 约束,只收录 1955 年及以前去世作者的作品;且以 1900 年前文献为主,1930 年前的现代德语文学主要靠 de.wikisource。

### 2.9 Project Runeberg ◐

- **覆盖**:北欧经典文学,1992 年创立,志愿者维护。([runeberg.org](https://runeberg.org/))
- **规模**:2025 年 10 月初为 **350 万页(175 延米书架)**;2025 年全年增长 13 万页以上。(官网首页,实测)
- **许可**:首页自述"自由且免费使用"。(瑞典文原文,实测)
- **获取**:无 API。作者页 `/authors/{简称}.html` → 作品页 `/{简称}/`。**页级文件结构与 OCR 标记未核实(○)**:站点对本机线路间歇超时。
- **质量**:OCR 为主;官网自述《Nordisk familjebok》等"尚缺校对与索引",各书质量不均。文学类主要语种为瑞典、丹麦、挪威,兼有芬兰、冰岛、拉丁。

## 3. 现有系统分析

### 3.1 架构现状

```
config.json ──books[{id,t}]──┐
                             ▼
scripts/fetch.js      抓 Gutenberg RDF/TXT/封面
                             ▼
data/books/<id>/{meta.json, book.txt, cover.jpg, paras.json}
                             ▼
scripts/segment.js    去 PG 样板 → 段落切分;章标仅识别英文与罗马数字
                             ▼
translations/<id>/chNN.json(入库;与 paras.json 逐段对齐)
                             ▼
scripts/build.js      校验段数 → 合并译文 → 阅读器三模式
                      → 中文 TXT/EPUB → 静态站
```

### 3.2 多源化的差距

| 环节 | 现状 | 多源要求 |
|------|------|----------|
| 书目入口 | config.json 仅 Gutenberg 数字 ID | 作品注册表:workKey + 每源标识 + 版权证据 |
| 抓取 | fetch.js 与 Gutenberg URL 硬耦合 | 源适配器层 |
| 元数据 | meta.json 为 PG RDF 字段 | 标准化 schema,补作者卒年、许可、版权判定 |
| 正文 | 单一 .txt,只会去 PG 样板 | TXT/HTML/EPUB/TEI 多格式,各源样板规则 |
| 编码 | UTF-8 | Shift_JIS、Latin-1 |
| 分段 | 英文章标正则 | 按语言/格式;结构化来源直接读标题标记 |
| 去重 | 无 | 同书多源的质量排序与去重 |
| 版权 | 照抄 RDF rights 字段 | 独立核验层 |
| 许可 | 默认公有领域 | CC0 / BY-SA / 平台规约 / 署名链 |

### 3.3 可复用资产

- **对齐校验机制**(段数 + 分隔符锚点):与来源无关,直接复用。
- **三模式阅读器、中文 TXT/EPUB 生成**:与语言无关。
- **CI 流水线**:fetch→segment→build,插入 ingest 步骤即可。
- **ZIP 写入器**:反向实现(读中央目录 + inflate,`node:zlib`)即得 EPUB 读取器。

## 4. 版权规则(截至 2026)

### 4.1 各国保护期限

| 法域 | 规则 | 关键细节 |
|------|------|----------|
| 美国 | 出版 ≤1930(95 年) | URAA 只恢复"1996-01-01 时来源国仍在保护期"的作品;来源国已公版的不恢复([版权局 Circular 38B](https://www.copyright.gov/circs/circ38b.pdf)) |
| 欧盟 | life+70 | 法国:战时延长条款,部分 1914–20 年代作品延至卒后约 94 年;德国:逝后首版仅 25 年相关权 |
| 日本 | 2018 年起 life+70,**不溯及** | **1967 年及以前去世者仍按 50 年** |
| 中国 | life+50(至 12-31) | 外国作品依条约自动受保护([著作权法](https://www.ncac.gov.cn/xxfb/flfg/flfg_532/202103/t20210309_50530.html)) |
| 加拿大 | 2022 年起 life+70,不追溯 | 1971 年及以前去世者仍公版;2023–2042 年为公版冻结期 |

### 4.2 三类权利

- **原著**:按作者卒年 + 法域期限。
- **译本**:依伯尔尼公约 2(3),译本是独立作品,期限自**译者**卒年起算。旧英译本转译的风险正在于此,且译文质量会二次衰减。**对策:只从原文直接翻译。**
- **数字化版本**:忠实复制不产生新版权(美国 Bridgeman 原则)。但存在**版本相关权**(意大利 20 年、德国逝后首版 25 年、北欧照片相关权),且平台会以开放许可或使用规约主张权利。合同与许可不是版权,但违约或违许可同样有风险。

### 4.3 发布地策略

GitHub Pages 在美国 → 美国法必须满足;面向中国用户 → 中国法下的主张可被提出。**取两国交集(从严)**。

### 4.4 核验清单

1. 作者卒年 → 各法域届满日。
2. 美国线:**出版年 ≤1930**(1931 年及以后的外国作品,或按 95 年、或经 URAA 恢复,均受保护)。
3. 底本若为译本:译者卒年。
4. 取美、中交集。
5. 证据留存:卒年出处、出版年、核验日期。

### 4.5 最常见踩坑

1. 原著公版 ≠ 译本可自由用。
2. 把 Gutenberg 的收录等同于本国可用(Faded Page 的 life+70、SE 的"仅美国")。
3. 把 95 年规则套到外国作品而不看 URAA。
4. 法国战时延长条款;日本红线记成 1970(实为 1967)。
5. 带 BY-ND 的版本用于翻译;复用 BY-NC-SA 的排版封面。

### 4.6 托管地带来的硬约束(本次调研的核心发现)

按"美∩中",可用作品 = **出版年 ≤1930 且作者 1975 年及以前去世**。对 reword 这意味着:

- 1930 年以前的作品基本全覆盖;
- **1931–1949 年出版的非美国作品**(恰恰是现代主义高峰、中译缺口最大的一段)在美国要到 2027–2045 年才逐年开放。例:横光利一《上海》(单行本 1932,2028 年开放)、布罗赫《梦游者》卷二卷三(1932)、《维吉尔之死》(1945,2041 年)、太宰治、中岛敦。
- 作者 1976 年及以后去世的作品在中国仍受保护。

若要解锁 1930 年代作品,只有两条正路:**等待逐年开放**,或**把站点托管到按 life+50/life+70 计算的法域**。后者是独立决策(§9-1)。

## 5. 候选作品池(线索级)

> 版权列是按 §4 规则的计算结果,出版年份需在选题台以初版逐卷确认。
> 无通行中译名的作品只列原文书名。"中译缺口"一列是**初步印象,未经检索核实(○)**,需在选题台用书目检索逐本确认。

★ 越多越优先(综合考虑选题价值、来源可靠度、接入难度)。

| 作品 | 作者(卒年) | 出版 | 美∩中 | 中译缺口(待核) | 来源 |
|------|-----------|------|:--:|------|------|
| **日语(青空文库)** | | | | | |
| 高野聖 / 歌行燈 | 泉鏡花(1939) | 1900 / 1910 | ✓ | 中译零散 | 青空 ★★★ |
| 機械 / 日輪 / 蝇 | 横光利一(1947) | 1923 / 1930 | ✓ | 中译零散 | 青空 ★★★ |
| 五重塔 | 幸田露伴(1947) | 1892 | ✓ | 中译少 | 青空 ★★ |
| たけくらべ / にごりえ | 樋口一葉(1896) | 1895–96 | ✓ | 有译,篇幅短 | 青空 ★ |
| 刺青 / 痴人の愛 | 谷崎潤一郎(1965) | 1910 / 1925 | ✓ | 有译 | 青空 ★ |
| **意大利语(Liber Liber)** | | | | | |
| I Malavoglia | Verga(1922) | 1881 | ✓ | 中译极少 | LL ★★★ |
| Canne al vento / La madre | Deledda(1936) | 1913 / 1920 | ✓ | 中译极少 | LL ★★★ |
| Uno, nessuno e centomila | Pirandello(1936) | 1926 | ✓ | 中译少 | LL ★★ |
| La coscienza di Zeno | Svevo(1928) | 1923 | ✓ | 有译 | LL ★ |
| Piccolo mondo antico | Fogazzaro(1911) | 1895 | ✓ | 中译少 | LL ★★ |
| **德语(DTA / de.wikisource)** | | | | | |
| Der Nachsommer | Stifter(1868) | 1857 | ✓ | 待查 | DTA ★★ |
| Effi Briest | Fontane(1898) | 1895 | ✓ | 有译 | wikisource ★ |
| Jürg Jenatsch | C. F. Meyer(1898) | 1876 | ✓ | 待查 | wikisource ★★ |
| Der Fall Maurizius | Wassermann(1934) | 1928 | ✓ | 待查 | wikisource ★★ |
| Der Weg ins Freie | Schnitzler(1931) | 1908 | ✓ | 待查 | wikisource ★★ |
| **北欧(Runeberg)** | | | | | |
| Kristin Lavransdatter | Undset(1949) | 1920–22 | ✓ | 有译 | Runeberg ★★ |
| Markens grøde / Pan | Hamsun(1952) | 1917 / 1894 | ✓ | 旧译 | Runeberg ★★ |
| Doktor Glas | Söderberg(1941) | 1905 | ✓ | 待查 | Runeberg ★★ |
| Niels Lyhne | J. P. Jacobsen(1886) | 1880 | ✓ | 待查 | Runeberg ★★ |
| **东欧与伊比利亚(Wikisource)** | | | | | |
| 玩偶(Lalka) | Prus(1912) | 1890 | ✓ | 旧译 | pl.wikisource ★★ |
| Камень / Tristia | Mandelstam(1938) | 1913 / 1922 | ✓ | 有译 | ru.wikisource ★ |
| Niebla | Unamuno(1936) | 1914 / 1927 | ✓ | 待查 | es.wikisource ★★ |
| Os Maias | Eça de Queirós(1900) | 1888 | ✓ | 待查 | pt.wikisource ★★ |

**被美国线挡住的代表作**(出版年 >1930,供决策 §9-1 参考):布罗赫《梦游者》(卷二三 1932,2028 年开放)、《维吉尔之死》(1945);横光利一《上海》(1932);谷崎《春琴抄》(1933);梦野久作《脑髓地狱》(1935);太宰治、中岛敦(1940 年代)。

## 6. 统一多源接入架构

### 6.1 数据流

```
works.json(作品注册表,人工维护)
   │  workKey / 各源标识 / 作者卒年 / 出版年
   ▼
scripts/sources/<源>.js(适配器)──► RawDocument(统一中间格式)
   │                                   { lang, blocks[{type,level,text}], source, license }
   ▼
scripts/lib/gate.js(门禁)      版权判定 + 许可过滤 + 去重选版   ← 任一不过即拒绝入库
   ▼
scripts/lib/normalize.js       RawDocument → paras.json(现有格式,契约不变)
   ▼
translations/<workKey>/chNN.json → build.js(现有,不变)
```

### 6.2 作品注册表 works.json

```json
{
  "workKey": "izumi-koyosho",
  "titleNative": "高野聖",
  "titleZh": "高野圣",
  "author": { "name": "泉鏡花", "deathYear": 1939 },
  "lang": "ja",
  "pubYear": 1900,
  "editions": [
    { "source": "aozora", "ref": "000022/card304", "quality": "proofread" }
  ],
  "copyright": { "us": "pd", "cn": "pd", "checkedAt": "2026-12-08", "evidence": "…" },
  "status": "pending-translation"
}
```

现有的《了不起的盖茨比》迁移为 `workKey: "gatsby"`,并保留 `translations/64317/` 路径不变。

### 6.3 源适配器接口

```js
module.exports = {
  id: 'aozora',
  async resolve(ref) { /* → 版本元数据 */ },
  async fetch(ref)    { /* → RawDocument */ }
};
```

| 源 | 格式 | 章节来源 | 特有处理 |
|----|------|---------|---------|
| gutenberg | txt | 正则(现有) | PG 样板 |
| standardebooks | XHTML/EPUB | OPF 目录 | 无 |
| fadedpage | EPUB/TXT | EPUB 目录 / 正则 | 列表爬取;限速 |
| wikisource | API HTML | 子页即章;`sections` | 重定向解析;署名链 |
| aozora | Shift_JIS HTML | `h3.o-midashi` / `h4.naka-midashi` | 注音剥离;外字映射 |
| liberliber | 待核 | 待核 | 不复用排版封面 |
| dta / textgrid | TEI XML | `tei:div` + `head` | 许可逐件过滤 |
| runeberg | HTML 逐页 | 标题启发式 | 页合并;Latin-1 |
| gallica | OCR 逐页 | 启发式 | OCR 清洗;仅兜底 |

### 6.4 版权与许可门禁

- `lib/copyright.js`:输入卒年、出版年、出版国,输出美/中/欧/日判定、依据与证据位。**构建时判定不为 pd 的一律拒绝入库。**
- 许可矩阵:`translationAllowed`(CC0、PD、BY、BY-SA 为真;ND、NC 为假或需另议)、`requiresAttribution`、`shareAlike`、`requiredCreditText`。
- 每本书自动生成"来源与许可"页:原著出处、数字化版本来源与许可、平台要求的署名文字(Aozora 的输入校对信息、DTA 的制作者署名、Wikisource 的署名与历史链接)。

### 6.5 去重与版本选择

- **作品级**:workKey 由"作者姓 + 原文书名"规范化生成;同一作品可有多个 edition。
- **选版优先级**:原文语种 > 质量等级(精编 TEI/SE > 人工录入校对 > 志愿校对 > OCR)> 结构化程度(有目录 > 有标题标记 > 纯文本)。
- **译本排除**:非原语种的 edition 只作参照,不作翻译底本。

### 6.6 章节提取

- 结构化来源直接读标记,不走正则。
- 纯文本来源用**按语言的章标表**:日(「一」「二」「第一回」)、英(Chapter / Roman)、德(Kapitel / Erstes Kapitel / Roman)、法(Chapitre / Première partie)、意(Capitolo / Parte)、西(Capítulo)、葡(Capítulo)、俄(Глава / Часть)、波兰(Rozdział)、北欧(Kapitel)。
- 无章标的长文回退:按字数均分并标注"机器分章"。

### 6.7 质量启发式(入库告警)

每万字的非常见字符比、断词率、重复行比例、平均段长、OCR 特征(如长 s、数字替换字母)。低于阈值的 edition 标记 `quality: ocr`,不进入选题推荐。

## 7. 来源接入顺序

> 执行方式已改为**定时增量**(见 §10):不一次做完,每次只推进小额度。下表保留为各来源接入的先后参考。

| 阶段 | 内容 | 试点 | 验收标准 | 规模 |
|------|------|------|---------|:--:|
| **P0 框架与门禁** | works.json、适配器接口、RawDocument、copyright.js、许可矩阵、来源许可页;盖茨比迁入新管线 | 盖茨比 | 迁移后 paras.json **逐段一致**;门禁对已知受保护样例正确拒绝 | 中 |
| **P1 Standard Ebooks** | GitHub 组织适配器;与 PG 去重选版 | 3 本 PG/SE 重叠书 | 同书自动选 SE 版;CC0 无署名负担 | 小 |
| **P2 青空文库** | 编码、注音、外字、标题标记;日文章节;日文排版(断句、 NO space) | 泉镜花《高野圣》 | 日中双语阅读可用;Aozora 署名信息完整 | 中 |
| **P3 Liber Liber** | 先补核作品页格式;意语章标 | Verga《I Malavoglia》 | 意中双语阅读可用 | 中 |
| **P4 DTA / TextGrid** | TEI 解析;BY-SA 署名;TextGrid 许可逐件过滤与 API 确认 | Stifter《晚夏》 | TEI→段落稳定;ND 文本被正确拒绝 | 中 |
| **P5 其余** | Wikisource 多语种(署名链);选题台(候选池评分、`next` 命令);Runeberg;Gallica(补核后) | 池内首批 5 本 | `npm run next` 给出带版权证据的下一本建议 | 大 |

每阶段独立交付、可停在任一阶段;每本书**先过门禁再动工**。

## 8. 风险与待核清单

| 待核项 | 影响 | 建议方式 |
|--------|------|---------|
| Gallica 的 SRU/IIIF/OCR 接口与权利声明 | P5 法语兜底源是否可行 | 站点拦截自动访问,需用真实浏览器查看官方文档 |
| TextGrid 现行 API 端点与各对象许可字段 | P4 | P4 启动时重试;或先用 DTA |
| Liber Liber 作品页 URL、下载格式、规模 | P3 | 浏览列表页抽样 |
| Runeberg 页级文件结构与 OCR 标记 | P5 | 线路稳定时重试 |
| 青空文库官方 CSV 入口与收录总数 | P2 批量列举 | 从"新馆"入口确认;否则遍历索引页 |
| 各平台收录总数(青空、Liber Liber、TextGrid) | 报告完整性 | 同上 |
| 候选池的"中译缺口" | 选题质量 | 选题台书目检索 + 逐本判断 |
| 候选池作品的出版年(尤其多卷本) | 美国线判定 | 以初版年份逐卷核 |

**过程说明**:本轮调研曾派出 5 个并行调研任务,其中版权、Standard Ebooks/Faded Page 两项完成,其余三项因额度限制中途终止;相关平台改由我直接访问官方页面与 API 补核,上述 ○ 项即因此遗留。

## 9. 决策记录(2026-12-08)

1. **版权口径**:按"美国 ∩ 中国"执行——出版年 ≤1930,且作者 1975 年及以前去世。1930 年代作品待逐年开放。
2. **译文许可**:按来源分别适用。BY-SA 来源(Wikisource、DTA)的译文以 CC BY-SA 发布,其余维持现状。
3. **当前阶段**:只下载原书原文,不翻译;逐步下载、翻译之后再上线。
4. **英文**:是原文语种之一,与其它语种同等。英文选书以 Standard Ebooks 目录(1551 种)为精选起点,其余到 Gutenberg(79,769 条)与 Faded Page 定位。
5. **Gallica**:资料由用户稍后转交,再补核实。
6. **译文来源**:将来全部由 reword 重译,不以公版旧译为底本;不做旧译对照。
7. **目录索引**:不一次建全,采用定时增量策略(§10)。先建本地索引,索引不上线。

## 10. 增量推进策略

**原则**:不一次建全。每部书按固定小步推进,每步可中断、可续作。

**当前执行方式(2026-12-08 决定)**

- **建目录**:由后台任务 `scripts/catalog-job.js` 分批、慢速进行——只取**目录页与元数据**,不下载原书正文。
- **下载原书、翻译**:不自动进行,都由人工单独发起。译完一本、上一本。

**后台任务做什么**

| 阶段 | 内容 | 请求节奏 |
|------|------|---------|
| 青空文库 | 遍历作品索引(47 个假名入口及其分页),得到全部书名、作者、译者与卡片编号 | 每 8 秒 1 次 |
| Faded Page | 翻完全部书目列表(37 页,9232 本,自带年份) | 每 5 秒 1 次 |
| 核验候选 | 用 Wikidata 交叉核对卒年与出版年,在本地目录快照里定位来源 | 每 3 秒 1 次 |
| 来源榜单 | Gutenberg 近 30 天榜、Standard Ebooks 人气排序、青空文库 2022 年访问榜(该榜已停更)、Faded Page 累计下载榜与获奖书单,以及目录中各书的累计下载量 | 每 5–6 秒 1 次 |

每 15 次请求休息 1 分钟;单次运行最长 3 小时。进度写入 `data/catalogs/journal.log`,断点存于 `data/catalogs/job-state.json`。

```bash
# 运行(会自动续作)
HTTPS_PROXY=<代理> NO_PROXY=aozora.gr.jp,fadedpage.com nohup node scripts/catalog-job.js > data/catalogs/job.out 2>&1 &
touch data/catalogs/STOP          # 停止(当前请求结束后停下并保存进度)
tail -f data/catalogs/journal.log # 看进度
node scripts/catalog.js build     # 重新生成 catalog/INDEX.md
```

**来源榜单**

各来源的排行榜快照存于 `data/catalogs/rankings/`,`node scripts/catalog.js rankings` 查看,索引页的"热度 / 榜单"栏与 `catalog/RANKINGS.md` 据此生成。Gutenberg 只提供近 30 天榜,没有总榜;青空文库的访问榜停在 2022 年 12 月;Faded Page 有自 2015 年起的累计下载榜和八份获奖、经典书单。榜单只反映各站读者的访问热度。

**每部书的状态**

```
candidate(线索)→ verified(核验完成)→ downloaded(原文入库)→ translating → translated → published(上线)
```

- **核验**包括:补齐作者卒年与出版年并交叉核对、版权判定、来源定位(在哪个平台、编号)。
- 注册表为 `catalog/works.json`;`node scripts/catalog.js build` 生成 `catalog/INDEX.md`;`check <workKey>` 查看单本判定。
- 后台任务只把作品从 candidate 推进到 verified;后面的状态只能由人工发起的下载、翻译来推进。

**仍待确定的参数**:翻译的频率与每次额度、翻译预算。

**限速与合规**:单次运行对每个站点有请求上限,请求间隔不少于 3 秒,使用带站点标识的 User-Agent;遇到限流即停,下次续作。

**每部书的状态**

```
candidate(线索)→ verified(核验完成)→ downloaded(原文入库)→ translating → translated → published(上线)
```

- **核验**包括:补齐作者卒年与出版年并交叉核对、版权判定、来源定位(在哪个平台、编号)。
- 注册表为 `catalog/works.json`;`node scripts/catalog.js build` 生成 `catalog/INDEX.md`;`check <workKey>` 查看单本判定。

**每类工作的额度(建议起点)**

| 工作 | 频率 | 每次额度 | 前置条件 |
|------|------|---------|---------|
| 核验登记 | 每天一次 | 3 部 | 来源目录快照(已具备) |
| 下载入库 | 每天一次 | 2 部,且"已下载未翻译"不超过 10 部 | 核验完成 |
| 翻译 | 每天一次 | 1 章 | 原文入库 |
| 上线 | 按书 | 整本译完并校验后 | 翻译完成 |

瓶颈是翻译:每天 1 章,约合每年 25 本(按每本 10 章)。前面的步骤只需保持一个小缓冲,不必超前。

**分阶段启用**:现在只开"核验登记";目录有一定规模后再开下载;翻译另定预算后再开;上线保持"译完一本、上一本"。

**限速与合规**:单次运行对每个站点有请求上限,请求间隔不少于 1 秒,使用带站点标识的 User-Agent;遇到限流即停,下次续作。

**执行方式**:确定性步骤(下载、切分、构建、部署)用 Node 脚本;需要判断的步骤(选书、翻译、抽查)由定时触发的 agent 完成,每次有额度上限。每次运行追加一行日志,便于查看进度。

**待定参数**:触发频率、每次额度、翻译预算、触发方式(由谁在什么时间发起)。

## 附:已有的工具与数据(本地)

- `scripts/catalog-job.js`:后台建目录任务(只取目录与元数据)。


- `scripts/lib/copyright.js`:版权规则引擎(美国、中国、欧盟、日本、加拿大)。
- `scripts/lib/http.js`:HTTP 客户端(强制 IPv4,支持代理与限速)。
- `scripts/catalog.js`:`fetch` 取来源目录快照,`build` 生成索引,`check` 单本判定,`find` 在快照中检索。
- `data/catalogs/`(不入库):Gutenberg 官方目录 79,769 条;Standard Ebooks 书目 1551 种。
- `catalog/`:注册表与生成的索引,目前 4 部(1 部已上线,3 部候选),余下按定时策略逐步补充。
