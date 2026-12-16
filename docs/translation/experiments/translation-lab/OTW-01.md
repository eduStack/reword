# OTW-01 · Open Translation Workflow v0.1
日期：2026-12-13。E 类专项；proposed / awaiting maintainer review。OTW-01 为本次建议编号。仅研究与最小管理同步，不授权工程、模型实验、正式规范变更、社区入口或出版。

## 1. 基线与证据
本轮初始管理 head c38f8f5ec3908e4c39448982731b054ff2bae648；main 53276498ea734d98e9d61d46049980c6ba4149b3。已读状态/协作入口、main README、Guide V3.2、Skill v0.6、Tuning v0.5、Publication Contract、package.json，定向核查 build.js、copyright.js、deploy.yml、研究分支 Web Profile、PS-01、FB01-SUMMARY、PS-02。main 根目录未见 LICENSE；README 与书页默认声明译文版权归 reword 所有，书页已有 translationLicense 字段；不推断第三方材料全无许可。部署 workflow 仅 main push 或手工触发，拥有 Pages/id-token 写权限，未见独立 PR CI。构建检查译文总段数，不等于章界、语义检查。未运行代码、未核验仓库保护配置或私有证据。

FB01：约2.1万词网页产品环境（含 Work/Codex）终稿可行；匿名全书中文与47段双语样本均平局，负责人知晓身份的阅读偏好支持替换，PR #17 已上线。单书、单评价者、输入/模型/流程混杂，不能证明模型优劣或删除审校。PS-02：跨账户 C01 校准、固定底本/KB、任务包和新会话恢复；GitHub B05 检查点 94,741词/2,427单元，初译1330/2427、接受276/2427，非外部实时进度。独立审校为流程声明，B01 R2 有单次回归豁免，不能泛化；长篇最终质量、恢复及规模化仍待验证。PS-01/FB01/PS-02 的历史权限、私有资产和失败不变。

## 2. 外部实践
- Standard Ebooks（https://standardebooks.org/contribute/producers；https://standardebooks.org/contribute/producing-an-ebook-step-by-step）：预先申报、整书负责、开放工具、全书校读、指定 reviewer；借组织方式而非照搬其 AI 使用规则。
- Distributed Proofreaders（https://www.pgdp.net/c/index.php；https://blog.pgdp.net/2026/03/01/my-25-years-at-distributed-proofreaders/）：独立多轮校对、分级参与与最终组装；文学翻译不同于确定文本转录，不能随机拼段。
- Project Gutenberg（https://www.gutenberg.org/help/public_domain_ebook_submission.html；https://www.gutenberg.org/policy/license）：合法来源清查、完整电子书交付、区分公版文字与商标/许可。
- Wikisource（https://en.wikisource.org/wiki/Wikisource:Copyright_policy）：开放许可与版权争议处理，持续纠错。
组合建议：Standard Ebooks 的整书组织 + DP 质量分工 + GitHub 贡献 + Reword 文学方法。不新增平台。

## 3. 产品与治理
Library 阅读出版；Translation Skill/Kit 统一工具；Community 贡献与审校；Research 内部迭代，逻辑划分不拆系统。默认一书一主译负责人，书间并行；长篇多人仅在主编、冻结底本/KB/风格、自然章节组边界、变更通知与跨章统稿明确时开放。支持完整译文、独立审校、已出版纠错三类贡献，读者可报告缺陷；不默认接受随机段落生产或多竞争译本。维护者保留准入、版本、验收和出版权；独立审校不能是主译会话换角色。Issues 是唯一认领入口：work_id/来源/版权依据、范围、贡献者、预计进度、版本、状态；available/claimed/calibration/production/review/published 或 blocked/withdrawn，使用最少 labels/Issue 正文，不建第二状态库；失联后联系、协商释放，试点可约定两周无更新提醒，不自动没收成果。贡献者可退出并选择授权交接已完成资产。以贡献质量而非数量为依据；维护者拒收或要求修订须给理由，争议可由另一维护者复核（无人时延后），不公开私人材料。

## 4. 贡献路径及 Kit
选书→认领 Issue→下载固定任务包→准备/校准→连续主译和质量闭环→候选提交→维护者验收/出版授权→正式 PR→合并/部署/回读→持续改进。继承三次集中决定（选题及校准授权、校准接受及生产授权、最终验收及出版授权）；不逐章人工审批，例外须明确。现行出版契约授权后才准备正式译文 PR；试点先受控候选包，未来若采用 Draft PR 验收须另行批准兼容调整，未接受稿不进入 main 发布目录；PR 可公开但不是出版，未获准公开稿不得上传。普通用户下载 ZIP、上传自己 AI、复制启动提示、独立会话搬运审校包、下载最终包，用 GitHub 网页提交或维护者协助形成 PR；不要求 Git CLI/Node/API Key。技术用户 fork/固定版本 + Skill + 本地工具；Work/Codex/Claude Code 按真实能力执行，网页能力不足交受信环境检验，不伪称执行或后台运行。统一结果契约而非统一模型；不承担集中算力或规定具体付费账户。
Kit 建议：00_START_HERE.md、manifest.json、冻结 source.json（与 works/<id>/original.json 绑定）、固定 Guide/Skill/Tuning/Publication 及获准 Profile、角色提示词、现有脚本、交付模板。复用现有 manifest/工具，不另造格式。作品级 KB/风格/校准在私有工作区产生；记录源文哈希、章段、模型实际可见信息（unknown 可用）、规则/候选版本、实际覆盖、失败与下一 ID；检查点用可恢复 ZIP，不依赖聊天记忆。中文审校包只有中文，双语有源文和冻结稿，各自不见其他报告/主译推理；独立会话+白名单+冻结，不能宣称技术隔离。无工具/隔离时停止或交获准环境；降级须明确批准。内部研究文档、私有日志、凭据、身份映射、全会话、未获准译稿及原始审校件不得公开。任务包仅合法可分发资产，不嵌入内部绝对路径等。

## 5. 质量与交付
G1 选题权利/查重/冻结底本和校准；G2 贡献者全章结构验证、完整独立中文/双语审校、编辑完整通读、最小充分修订、实际差异对账及风险回归；所有修改回归，重大/争议/跨段/失败项独立复核，无未解决 Critical/Major 或重大语义疑难；Minor 仅按预授权及理由。G3 全书统稿、出版体例、版权和贡献授权复核、确定性构建；G4 维护者独立验收和明确出版授权，合并后 Pages、公网及版本回读。不用模型评分或构建成功代替文学验收。
公开最小交付：translations/<id>/chNN.json 等正式纯文本数组、必要且获准的 meta 许可/署名字段及 notes/KB（非默认），贡献摘要（Issue、source/guide/skill/KB版本、可见模型、覆盖、回归、限制、责任人、授权）。新书底本由维护者批准/准备，不允许贡献者擅改原文。原始报告在贡献者私有工作区保留，维护者可在明确安全渠道和许可下索取最小证据；无法提供必要证据则不接受。不要将 manifest/progress 等额外 JSON 放在 translations 第一层。
拟议 PR CI：只读 contents、无 secrets/Pages/OIDC、与部署独立；基于可信 base 校验器，将 PR 内容当不可信数据，路径白名单/单书范围、固定 source SHA、真实章界、段数/顺序/非空、格式及特殊段、声明与文件一致、许可和敏感内容检查、体积及危险文件限制、本地等价构建（安全隔离），禁止修改代码/Actions 等混入译文 PR，禁止在 pull_request_target 权限下执行 fork 代码。实际脚本验收仍待工程授权，GitHub 安全参考 https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target 。源 ID 映射在发布转换时核对，最终数组不能独自证明语义。结构失败退回，不启动中心模型推理。
维护者负担控制：首批先短篇、有限并行、校准前置；优先自助闭环及结构过滤；维护者读全书统稿/证据摘要并按风险抽读原文（抽读不是替代贡献者全覆盖），检查首尾、人物声音、母题、疑难及实际修订；证据不足扩审/拒收；重要风险由独立审校者复验，社区审校者可承担经授权的具体检查。禁止以未经核查的自报取代验收。试点观察首次 CI 通过、真实缺陷与拒收原因、人工交接与维护者时间（自然可得）、返工及读者反馈；无真值不宣称召回率。
已出版作品：读者 Issue 指向 work_id、版次/段落、原译/原文及理由；局部修订按受影响范围回归，涉及重大语义/风格扩审；整书替换走全套门禁；Git 固定旧版本、说明变更，现行每书一个推荐版本；复用 PWA 内容版本和段落进度，不默认多版本 UI。REV-01/Tuning 接收可推广的脱敏问题，不把贡献者私有过程自动作为研究数据，不新增实验。

## 6. 版权许可（建议，未批准，非法律结论）
公版原著继续美国与中国交集、具体版本/附属材料逐项核查，全球发布仍有其他司法辖区风险。保留原作者署名、完整性、来源，PG 商标和现代注释/封面另核。不得复制受保护现代译本。建议代码 MIT、原创 Guide/Skill 文档与新贡献译文 CC BY 4.0（Skill 可执行代码 MIT），BY-SA 来源派生物在适用时依兼容条款 BY-SA 4.0 或原许可，封面按各自许可；也可由负责人选 CC0 或统一 BY-SA，但不得默认追溯重许可。代码、文档、译文按路径/文件说明，第三方材料原许可优先；需先盘点现有权利、README 默认声明、网站/电子书许可输出。公开仓库可 fork 不等于开源授权：https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository 。
贡献采用轻量 PR 勾选/声明：有权提交，未复制受保护译文，说明工具与来源、人工参与及已知限制；就其实际拥有的权利按适用许可证授权复制、修改、再分发与出版，非独占，不默认要求权利转让；接受许可的既有下游权利不能随意撤销。无版权部分不虚构权利；美国版权局 2025 报告 https://www.copyright.gov/newsnet/2025/1060.html 认为 AI 辅助不排除保护但须有人类作者贡献；中国著作权法 https://www.ncac.gov.cn/xxfb/flfg/flfg_532/202103/t20210309_50530.html ，翻译权及翻译作品权利须依法判断，AI 生成部分个案判断。CC BY https://creativecommons.org/licenses/by/4.0/ 允许商业改编和再分发，须署名、标变化；若希望禁商用需另行选择且不称为开放内容。工具服务条款、地区限制、公共署名与实际贡献权利需核查。采用 GitHub handle 或自愿笔名，区分 AI 辅助翻译贡献/人工编辑/审校，工具可见信息不虚构；书页及 EPUB/TXT 保留必要来源/许可署名，隐私最小化。版权投诉先暂停受影响出版、定向核实和记录裁决；泄露凭据撤销轮换，删除不等于清除历史。试点前法律/许可决策未解决则不得开放。

## 7. 最小实施与集中评审
OTW-A：负责人审议方案、许可及候选边界，未批准不实施。
OTW-B：经另行授权，最小工程准备：CONTRIBUTING.md（公开独立入口）、一个认领 Issue 模板、一个 PR 模板/声明、复用现有工具的 Kit 生成/校验、独立安全 PR CI、按权利决定的 LICENSE/路径说明和作品署名许可适配。网站参与入口先一个静态链接，纠错先复用 Issue；不建账号、翻译平台、模型 API、数据库、独立调度、排行榜或自动评价。
OTW-C：另行授权邀请式试点 1–2 位贡献者、1 部不与当前任务冲突的短篇，优先现有合法底本，执行完整门禁、记录实际交接/失败/负担。此为建议，不启动或选定具体作品。先用 PS-02 最终复盘消化实际长篇证据，不以其为新试点运行授权。通过限定试点评审才考虑公开入口与扩容；试点失败收敛 Kit/门禁，不扩张。
待负责人集中决定 D01 整书负责制与角色；D02 双路径、Kit 和三次集中决定；D03 自助质量闭环、CI 与候选/正式 PR 边界；D04 分层许可建议（含现行作品不追溯改许可）、署名与争议；D05 最小工程范围/邀请试点分阶段；D06 内外研究隔离和自然复盘。接受研究方案不等同工程/模型/出版授权。没有新模型、生产或工程动作；下一步仅负责人集中评审。