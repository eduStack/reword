# Reword · 当前项目状态（滚动恢复入口）

更新：2026-12-14。适用研究分支 research/translation-lab-v0.1；[协作与检查点规范](reword-collaboration.md)。本文件为当前摘要，按实际状态变化更新，不追加全量历史；每次更新以 Git 提交留痕。本次总控检查点依据本分支上一提交 01f1c100f2113ce244093a1c6b9bcc7b9a25657b 和 main ae37c6b3065a85623e578360a3566a9e9c98afba；本文件所在最新提交需实际读取。PR [#7](https://github.com/eduStack/reword/pull/7) 草稿未合并。仅状态/建议索引，不是运行、验收、公开或出版授权。

## M · 项目总控

- 定位：研究驱动的公有领域英译中文学翻译实践；研究与生产并行，不为实验停掉全部生产。
- 正式基线：Translation Guide V3.2、Translation Skill v0.6、Tuning Guide v0.5，Publication Contract 适用 V3.2；负责人限定验收 WCS-01 并批准 [PR #11](https://github.com/eduStack/reword/pull/11) 合并 main @ 23156693648a6f5d079d02a55ce1e4aeb69cf981。固定候选 a2c5b2a9c56c09c63e23cd304cf2cb61db9c25f9 的生产测试 67/67；启用收尾仅状态与追溯标记，未重跑测试。正式生产从 main 或获准固定提交读取，不采用研究分支旧生产文档，不自动升级 PS-01-C。保留 U01 条件性试点、质量/隐私/出版门禁及未验证真实作品端到端质量等限制。
- 管理：负责人指定当前会话接管 M 类项目总控（逻辑编号 M01，active）；后续可用“启动项目总控会话”恢复并接管同一职责，不依赖旧聊天。四类会话 M/R/E/P、持续检查点；执行使用 T3 Claude Code/Codex + 既有 Skill，不新建 Agent/平台。R01 已接管研究主线，E/P 活动会话状态待核验，不代为创建或启动。
- 资产：R01–R05 已批准；RAM-01 已获负责人限定验收，专项工程建设结束，R01–R05 转入日常使用；执行侧报告五项 implemented，登记 13 项资产（9 registered、2 partial、2 observed）、737 个文件条目，完成 TL-B02/B03/B04 三项只读查询和独立入口验证，无新增模型调用。详见 [RAM-01-SUMMARY](translation/experiments/translation-lab/RAM-01-SUMMARY.md) @ 9fbcf0fac14f67bf4da08e4b01b410638a704c48。管理侧仅核验公开交付，未独立读取服务器；验收仅覆盖交付范围，不等于历史实验或生产验收；R06 仍排除，备份/灾备未验证。
- WCS-01 生产与研究协作规范收敛专项：S01–S07 限定验收、正式启用，专项实施结束。[PR #11](https://github.com/eduStack/reword/pull/11) 已合并 main，[PR #14](https://github.com/eduStack/reword/pull/14) 已合并研究管理分支 @ cadf22666c99467b4bb6d71e56b80db9e95cd23a；[WCS-01 §9–10](translation/experiments/translation-lab/WCS-01.md) 保存交付、研究候选测试29 pass/1 skip/0 fail及收尾源码级28/28断言（非重跑Node集成套件）。[#12](https://github.com/eduStack/reword/issues/12) 获准核验后关闭。PR #7 保持草稿，不启动实际模型、实验或生产，不改变 #13 授权。
- 当前待决策：TL-B04 研究验收；PV-01 revised 候选验收（如仍需）；P00/P04/P05 综合方案及 P01-B/MCW-B0 具体研究批次待授权（MCW-A 已接受，MCW-C 暂缓）；PS-01 已最终接受、PR #15 已合并、Pages 部署成功、实际公网回读通过，#13 已关闭，PS-01 结束；U01 与嵌入式实验未授权。研究与生产并行，不因规范收尾阻塞获准生产，不因本入口自动启动任务。 9298 网页 GPT R3 版替换已按负责人授权完成：PR #17 合并 main @ 5327649、Pages 运行 48988308078 成功、公网回读通过（69 页、796 段、分隔页 68、末页“妈妈——”），旧 DeepSeek 版固定 acc4a8d 保留（非新研究）。 第五部作品 PS-02 已获负责人 R21 全书最终接受并正式出版：[PR #19](https://github.com/eduStack/reword/pull/19) 已合并 main @ ae37c6b、Pages 运行 49202641469 成功，公网回读通过（2,427段、35章、三部分部、EPUB/TXT）；后按负责人提供图补正式封面（PR #20 @ 133fcf6，运行 49205622443 成功），[Issue #18](https://github.com/eduStack/reword/issues/18) 已关闭；REV-01 复盘仍并行，不阻塞。 PS-03/WEB-AUTO-01 已完成全书单会话候选 CP08，后经独立综合审查修订 CP09，待15项疑似问题裁决、独立定向复验及负责人最终验收；出版未授权。
- 依据：[研究规范 V1.4](translation/experiments/translation-lab/research-protocol-v1.4.md)、[资产协议 V1.1/RAM-01](translation/experiments/translation-lab/collaboration-asset-protocol-v1.1.md)、[研究决策](translation/experiments/translation-lab/decisions.md)。

## R · 研究主线

- 会话接管：负责人指定当前会话为 R 类研究总控（逻辑会话 R01，active；区别于资产管理优化 R01–R05）。本次 R 检查点依据已核验管理 head `569a123a49ce20428f9ff0313945ecd376835ac3`，继承 M01 已同步的全局状态；只维护研究路线、证据和建议，不接管具体 E/P 执行或 M 决策。
- 现行 [论文驱动实验计划 v0.5](translation/experiments/translation-lab/paper-driven-experiments-v0.5.md)（P00–P09；旧版本保留）与 [Research Protocol V1.4](translation/experiments/translation-lab/research-protocol-v1.4.md) 为路线入口，协作规范 v1.1、Experiment Guide v0.4、研究与评价 Skill v0.2、资产协议 V1.1 正式启用。研究问题 RQ1 机制、RQ2 上下文/记忆、RQ3 评价、RQ4 交互、RQ5 生产泛化。质量为研究结局；自然计量可选、默认流程级独立会话，旧严格模式及已获准固定契约保留。
- 双循环：负责人批准 RP01–RP04，见 Research Protocol V1.4 §4.4–4.8；常规获准生产沉淀自然产生的过程数据、Tuning Guide 问题分级反馈，研究级机制交 E；P00/P04/P05 与获准生产并行，P01/P02/P03 优先评估新作品嵌入式实验，独立验证、试点与正式采纳分离。生产版本阶段固定，实验与出版稿分开冻结；不自动启动或扩大授权。
- 样本与复验：负责人批准 RS01–RS04，Research Protocol V1.4 §2.4–2.7、论文驱动计划 v0.5 §8。Development/Benchmark/Holdout 逻辑分类，固定同源对照、跨章/跨作品复验、部分交叉嵌入实验及独立生产验证；历史三部作品不直接视为作品级留出，第四部作品已选定，具体研究样本及留出章节尚未冻结。P00/P04/P05 复用合法已有资产，不新增翻译；不要求每部作品执行全部 P，不自动启动。
- 证据驱动：负责人批准 RE01–RE05（Research Protocol V1.4 §2.8、论文驱动计划 v0.5 §9）；外部证据和历史资产先复用，按 Evidence Gap 只做必要适配，以论文启发方法和现行生产方法作公平对照；重点研究边际收益、交互及最小工作流，不机械复现论文。必要独立验证、权限与质量底线不削弱。
- 下一阶段：TL-B04 集中评审；P00/P04/P05 评价校准优先（可与获准生产并行），P01-B/MCW-B0 优先补独立审校边际收益（共同初稿最小对照，待具体授权）；P01-A 最小粒度适配，P02-A/B、P03 按缺口与依赖准备。P07/P08 为核心优先方向，相关证据充分即可准备，不必等待无关单机制任务收尾。P09 独立跨作品及生产适用性验证保留，P06 延期。实际运行逐批授权；不自动启动。
- 当前探索性证据：E03 双视角审校、E07 主动全文编辑在 TL-B03 得到支持；E02 增强动态上下文未见净胜；常设 Voice 不支持。TL-B04 E05 文学功能分析呈正向信号（B 胜 A/C，B 仍有语义反转），E04 外部高难多候选未显示整章净收益。不是普适因果结论，TL-B04 仍待负责人研究验收。单模型/单评价者、尺度漂移、原证据未独立复核等限制保留。
- 研究资产：已读取 [RAM-01 集中交付](translation/experiments/translation-lab/RAM-01-SUMMARY.md) @ `9fbcf0fac14f67bf4da08e4b01b410638a704c48`；执行侧报告 13 项登记、TL-B02/B03/B04 三次只读重算及独立入口验证成功，负责人已接受限定验收，专项工程收尾，R06 仍排除。后续经批准的 Analysis 可按 `exp:TL-B02-PV01-REPLAY`、`exp:TL-B03-GE-CH08`、`exp:TL-B04-GE-CH09` 定向查询原证据。RAM-Q01 重算支持 TL-B03 A 改 16 段（20 为文字笔误），公开 changes=null 为副本置空；RAM-Q02 保留 TL-B04 B 漏记 p000557 改动、p000569 Minor 语义反转及一次失败评价 token 缺口。上述是执行侧报告，不冒充独立服务器核验或研究验收；不重跑既有批次。
- PS-01 研究准备：R01 已保存 [观察、样本与 U01 设计](translation/experiments/translation-lab/PS-01.md) §8；现行 PS-01 §16/#13 已接受 A/B 及暂定样本、授权全书正式翻译，U01 off，无额外受控 A/B；生产中自然积累质量证据，不强制计量或声称独立作品级留出。
- MCW-01 专项研究（MCW-A accepted / B0 纳入 P01-B 待具体授权 / C deferred）：负责人集中接受 A–D；[专项 §7](translation/experiments/translation-lab/MCW-01.md)、[论文计划 v0.5 §10](translation/experiments/translation-lab/paper-driven-experiments-v0.5.md) 生效。RQ1/RQ4、Paper B；复用共同初稿与严格可比资产，能力感知型路线融入 P01-B/P02/P03/P07/P08；MCW-C 暂缓，B1 仅条件扩展。未批准具体样本、模型或运行；不改 PS-01、正式 Guide/Skill、质量门禁或出版。
- MCW-01-FB01：R01 接收限定研究成果，中文全书及47段双语抽样平局，Minor 1/2；支持短篇集中式网页产品环境可行性，不证明模型固有优劣、统计等效或机制冗余。详 [FB01-SUMMARY](translation/experiments/translation-lab/FB01-SUMMARY.md)、[MCW-01 §9](translation/experiments/translation-lab/MCW-01.md)。comparison_completed_limited / private_archive_registration_pending；不追加评价，私有长期归档仍待核验。 负责人在 GPT R3 版正式替换上线后反馈“真人体验，gpt网页翻译的效果更好”。作为单一知晓版本身份的实际阅读偏好单独保留，不修改匿名评价平局结论、不外推模型优劣或宣称盲评；具体阅读范围、维度与理由未记录。见 FB01-SUMMARY 末节。
- 网页执行配置 Web Profile v0.1：负责人同意新增 [候选配置](translation/web-workflow.md)，基于 FB01 与现行 V3.2；文件化恢复、滚动章节组质量闭环、集中独立审校及低人工交接。candidate / awaiting production validation；未启用 main；PS-02 已获本书限定采用及生产授权，通用配置仍候选，长篇最终质量及实际自动交接待验证。
- WEB-LONG-01：已纳入未来研究主线，[方案 §8](translation/experiments/translation-lab/WEB-LONG-01.md)、[论文计划 v0.5 §11](translation/experiments/translation-lab/paper-driven-experiments-v0.5.md)。W1（5–8万词）优先随下一部合适获准正常生产积累 P02/P09 自然证据；W2（15–25万词）按实际 W1 结果/需要及另行授权。跨端接续按需且专项获批，不重译已接受章，不新增平台；未发生不宣称已验证。成果通用部分可提议反哺统一 Guide/Skill，特有部分留各 Profile；Web v0.1 仍候选。proposed / deferred / awaiting specific authorization；不改变原优先级及授权。 PS-02《最漫长的旅程》（实测94,741词）已完成 R21 生产及负责人最终验收，作为 W1 自然生产观察，证据待 REV-01/研究主线限定复盘；不启动额外受控实验或 W2。
- REV-01：E 类 Analysis 已接管，首次 PS-01/FB01 限定复盘完成，[专项入口及复盘](translation/experiments/translation-lab/REV-01.md) 供 R01 汇总；五项发现及 PS-02/W1 最小观察建议已登记，重点为实际审校贡献、回归追溯、长篇上下文与反馈延迟、真实读者偏好。保持既有研究优先级和授权，不重复评价、不新增审批或模型任务。 负责人已委派 PS-02 R21 限定生产复盘，按既有职责交 R01 汇总，与出版并行、不阻塞，不追加审校或实验。
- 当前研究待办：TL-B04 集中研究评审；P00/P04/P05 [评价可信度综合研究方案 v1.0](translation/experiments/translation-lab/evaluation-reliability-plan-v1.0.md) 已准备，初步核验文献及访问条件；外部标签尚未取得，具体契约、合法样本及运行权限交 E 会话准备并按批次另行批准。不以 RAM-01 技术交付替代评价有效性验证；不自动启动实验、修改生产指南或提出正式论文结论。
- 研究证据查找：[实验指南](translation/experiment-guide.md)、[决策](translation/experiments/translation-lab/decisions.md)、[历史研究参考](translation/research-references.md)。论文计划与研究协议为现行研究规划；具体运行以获准任务契约为准。

## E · 当前具体研究与管理任务索引

| 任务 | 当前状态 | 权威证据 / 下一步 |
|---|---|---|
| TL-B01 | 限定验收收尾 | [交付](translation/experiments/translation-lab/TL-B01-delivery.md)，不追加平台建设 |
| TL-B02 | 限定验收收尾 | [交付](translation/experiments/translation-lab/TL-B02-delivery.md)，不重跑历史回放 |
| TL-B03 | finalized / 已集中研究评审 | [交付](translation/experiments/translation-lab/TL-B03-delivery.md)，RAM-01 执行侧重算 A 实际改16段（20为笔误）、公开 changes=null 为脱敏副本置空，私有数据完整；保留原报告及证据限制，不声称全部研究判断已正式接受 |
| TL-B04 | finalized / 待负责人研究评审 | [交付](translation/experiments/translation-lab/TL-B04-delivery.md)，[摘要](translation/experiments/translation-lab/TL-B04-SUMMARY.md)，不自行重跑 |
| RAM-01 | 限定验收完成 / 专项收尾 | [实际交付](translation/experiments/translation-lab/RAM-01-SUMMARY.md)，R01–R05 转入日常使用；不追加专项工程，不自动扩大权限或开展 R06 |
| WCS-01 | 限定验收完成 / 正式启用 / 专项收尾 | [WCS-01 §10](translation/experiments/translation-lab/WCS-01.md)，PR #11/#14 已合并，#12 获准核验后关闭；不追加专项 |
| MCW-01 | MCW-A 第一轮研究接受收尾 / B0 合入 P01-B 待具体授权 / C 暂缓 | [专项 §7](translation/experiments/translation-lab/MCW-01.md)，[路线 §10](translation/experiments/translation-lab/paper-driven-experiments-v0.5.md)；R01 承接后续具体契约；未运行模型、未改生产 |
| MCW-01-FB01 | comparison_completed_limited / private_archive_registration_pending | [SUMMARY](translation/experiments/translation-lab/FB01-SUMMARY.md)，两阶段平局，限定完成；仅私有长期归档待核验 |
| WEB-LONG-01 | W1 natural observation / PS-02 final accepted & published / synthesis pending | [研究方案](translation/experiments/translation-lab/WEB-LONG-01.md)，[PS-02](translation/experiments/translation-lab/PS-02.md) 已完成生产验收并正式出版；自然证据待限定复盘，W2 待独立授权，不重复翻译 |
| REV-01 | active / PS-02 retrospective authorized / pending delivery | [专项入口](translation/experiments/translation-lab/REV-01.md)，PS-02 §8–9 已交接，复用现有证据、不阻塞出版；PS-01 首次复盘保留 |
| OTW-01 | proposed / 待负责人集中评审 | [Open Translation Workflow v0.1](translation/experiments/translation-lab/OTW-01.md)，开放贡献与许可、质量及最小工程研究；未授权实施、模型实验或公开入口 |
| WEB-AUTO-01 | PS-03 CP08 single-session complete / CP09 revised / final acceptance pending | [契约及进展](translation/experiments/translation-lab/PS-03.md)，后置独立综合审查不算单会话内部；待疑似项裁决和定向复验，不改变正式规范 |
| P00/P04/P05 | prepared / 待具体批次授权 | [综合研究方案 v1.0](translation/experiments/translation-lab/evaluation-reliability-plan-v1.0.md)，外部许可与实际样本待核验，尚未启动 |

新 E 会话按任务 ID 定向读取固定契约、适用规范和证据；新增任务按实际授权/交付更新本表，不把每个子步骤写成总状态。

## P · 作品翻译

- PS-01 P/PS-01 active；负责人最终验收及正式出版已批准（§20）；[PR #15](https://github.com/eduStack/reword/pull/15) 已合并 main @ acc4a8d，18作品文件与候选一致，[GitHub Pages运行48956145263](https://github.com/eduStack/reword/actions/runs/48956145263) 构建/部署成功。实际公网回读已通过：书籍页/中文阅读页（69页，末页“妈妈——”，分隔页68）、796段译文资产、封面、EPUB/TXT 均 200 且内容正确；#13 已关闭，PS-01 结束。详§22；无新增模型/实验，U01 off。
- 正式生产入口：[Guide V3.2](https://github.com/eduStack/reword/blob/23156693648a6f5d079d02a55ce1e4aeb69cf981/docs/translation-guide.md)、[Skill v0.6](https://github.com/eduStack/reword/blob/23156693648a6f5d079d02a55ce1e4aeb69cf981/skills/reword-translation/SKILL.md)、[Tuning Guide v0.5](https://github.com/eduStack/reword/blob/23156693648a6f5d079d02a55ce1e4aeb69cf981/docs/translation/tuning-guide.md)、[出版契约](https://github.com/eduStack/reword/blob/23156693648a6f5d079d02a55ce1e4aeb69cf981/docs/translation/publication-contract.md)；实际读取 main 或获准固定提交。PS-01-C 的既有 V3.1 固定契约不变。
- RAM-01 执行侧报告已登记三部上线作品资产：Work 1400《远大前程》（3899 段，prod:1400）、67138《太阳照常升起》（3316 段，prod:67138）、64317《了不起的盖茨比》（prod:64317）。保留历史质量限制：1400 无独立会话审校，64317 记录15段漏切用旧译补齐；TL-B03/B04 实验稿未并入生产。此为执行侧资产报告，不等于本轮独立核验网站或专业质量。
- 第四部作品：《哈丽雅特·弗里恩的生与死》（May Sinclair，1922；PG #9298）。PS-01 final accepted / PR #15 merged / Pages deployment succeeded / live readback verified / Issue #13 closed / PS-01 ended。main acc4a8d；原生产V3.1加精简、收尾V3.2，原冻结与后继资产分存，研究限制保留。[PS-01](translation/experiments/translation-lab/PS-01.md) §22；不重跑，U01 off。 负责人已明确批准以 FB01 网页 GPT R3 冻结稿替换既有线上译本；[PR #17](https://github.com/eduStack/reword/pull/17) head a71044a8372d85ba4e348bd05e7df509d37bf01f 已合并 main @ 53276498ea734d98e9d61d46049980c6ba4149b3，Pages 运行 48988308078 成功；公网回读 69 页、796 段译文资产（SHA-256 9b7caa5a…）、68/69 分隔 `※ ※ ※`、69/69 末段“妈妈——”，3 个新旧差异段确认非旧缓存。旧 DeepSeek 正式版固定 acc4a8d 保留，不重开 #13，不改变 FB01 历史比较及研究结论，不新增文学模型任务。
- 第五部作品：E. M. Forster《最漫长的旅程》（The Longest Journey，1907，PG #2604），[PS-02 §8](translation/experiments/translation-lab/PS-02.md#8-r21-全书终稿与负责人最终验收2026-12-14) final_accepted / translation_completed / publication_authorized / published / live_verified / Issue #18 closed。2026-12-14 负责人接受 R21 终稿；35章及卷首、2,427单元、94,741英文词；B01 276单元历史例外接受，B02–B10 2,151单元双视角完整审校及编辑通读，494项原始发现裁决、428段文学修订；R19/R20 合并431/431单元及33/33 Major通过，最终结构及2,660项归档哈希核验通过。保留 B01 R2 豁免及 R1 fail、流程级独立声明、实际 GPT 配置未知等证据限制；Web Profile v0.1 仅本书采用，U01 off。私有 R21 归档已核验，长期私有归档/RAM-01 登记待核验；最终稿哈希及验收证据索引见 §8。冻结输入自 [publication-inputs/2604](https://github.com/eduStack/reword/tree/d1f3a767867ffcaecd89a76cc5fb49cc27c24b41/publication-inputs/2604) @ `d1f3a767867ffcaecd89a76cc5fb49cc27c24b41` 重新提取并复核哈希；[PR #19](https://github.com/eduStack/reword/pull/19) head 4d2580a 的38个发布文件实际构建通过（2,427段/35章/三部分部/EPUB/TXT/其他作品逐字节不变），已合并 main @ `ae37c6b3065a85623e578360a3566a9e9c98afba`，[Pages 运行 49202641469](https://github.com/eduStack/reword/actions/runs/49202641469) build/deploy 成功，公网回读书籍页、中文/对照阅读、资产、EPUB/TXT、封面及版本缓存均通过（中文298页、对照154页、目录35章）；正式封面 PR #20 @ 133fcf6、运行 49205622443 成功，400×600 JPEG 46,333字节，书籍页与EPUB均引用并回读一致，[Issue #18](https://github.com/eduStack/reword/issues/18) 已关闭。详 PS-02 §12–13；未重译、未追加审校、未新增模型调用、未改其他作品、未合并交接分支或 PR #7；私有证据不公开。
- 第六部候选作品：夏目漱石《二百十日》（1906，青空文库 #751），[PS-03 / WEB-AUTO-01](translation/experiments/translation-lab/PS-03.md) single-session CP08 complete / CP09 revised / final_acceptance_pending / publication_not_authorized。五节，961正文段及5标题共966单元；CP08 后一次隔离会话独立综合审查确认4 Minor、无已确认Critical/Major，CP09修订4处并自查，15项疑似问题未全部裁决、独立定向复验待完成。管理侧实际读取[CP09交接](https://github.com/eduStack/reword/tree/b50ff2db5dc96a10af0e13c5d1f8d3c64edbdd5b/publication-inputs/aozora-751)，复算两文件哈希一致，966个ID逐项同序且唯一、无空译文；未重跑文学审校。候选交接非验收或出版，原件/完整私有审查报告不公开。
- 其他新增活动生产任务、各作品已接受章界/版本和下一批授权：unknown / 待对应 P 会话核验。PV-01 仍 revised；不能把实验候选视为正式译文。
- 每部作品或生产阶段采用独立 P 会话与 T3 任务，复用现有作品记录；按 Research Protocol V1.4 的 RP01/RP02 登记自然产生的过程数据和最小问题反馈，嵌入式实验须另行批准；在取得真实状态后添加作品级状态链接及未完成事项，不复制整本 KB。

## 恢复入口

新会话先读本文件与 [协作规范](reword-collaboration.md)，选 M/R/E/P；只加载相应的固定契约/摘要/有效决策。若上次会话突然中断，查最新相关提交和最后已核验 CP；未保存工作标 unknown，不假定能恢复完整聊天。未获明确权限的任务不自动启动，私有证据按服务器资产协议定向查询。
