# Reword · 当前项目状态（滚动恢复入口）

更新：2026-12-12。适用研究分支 research/translation-lab-v0.1；[协作与检查点规范](reword-collaboration.md)。本文件为当前摘要，按实际状态变化更新，不追加全量历史；每次更新以 Git 提交留痕。本次总控检查点依据核验的管理 head 81ddf47ff3b1294c1ed2eb1e160ccce703775eaf 和 main eb5754c6d42210c93ba403df45a1aeae43101e9f；本文件所在最新提交需实际读取。PR [#7](https://github.com/eduStack/reword/pull/7) 草稿未合并。仅状态/建议索引，不是运行、验收、公开或出版授权。

## M · 项目总控

- 定位：研究驱动的公有领域英译中文学翻译实践；研究与生产并行，不为实验停掉全部生产。
- 正式基线：Translation Guide V3.1、Translation Skill v0.5、Tuning Guide v0.4，Publication Contract 适用 V3.1；负责人集中限定验收并批准启用，[PR #8](https://github.com/eduStack/reword/pull/8) 已合并 main @ ca6eec2f5293526f349826be10fae610ab9adad1。受验候选 7495813809e2bd8108de08b8452bca97a3817e44，T3 Node v22.22.0，67/67 通过；启用收尾 a62088814f7be666df1f94c4920417b75fef9c81 仅状态、出版适用版本及编号追溯，未重跑测试。正式生产须从 main 已批准固定提交读取，不能使用研究分支中的旧版生产文档。保留 U01 专项条件试点、未验证真实作品端到端质量、V4.0 未批准等限制。
- 管理：负责人指定当前会话接管 M 类项目总控（逻辑编号 M01，active）；后续可用“启动项目总控会话”恢复并接管同一职责，不依赖旧聊天。四类会话 M/R/E/P、持续检查点；执行使用 T3 Claude Code/Codex + 既有 Skill，不新建 Agent/平台。R01 已接管研究主线，E/P 活动会话状态待核验，不代为创建或启动。
- 资产：R01–R05 已批准；RAM-01 已获负责人限定验收，专项工程建设结束，R01–R05 转入日常使用；执行侧报告五项 implemented，登记 13 项资产（9 registered、2 partial、2 observed）、737 个文件条目，完成 TL-B02/B03/B04 三项只读查询和独立入口验证，无新增模型调用。详见 [RAM-01-SUMMARY](translation/experiments/translation-lab/RAM-01-SUMMARY.md) @ 9fbcf0fac14f67bf4da08e4b01b410638a704c48。管理侧仅核验公开交付，未独立读取服务器；验收仅覆盖交付范围，不等于历史实验或生产验收；R06 仍排除，备份/灾备未验证。
- WCS-01 生产与研究协作规范收敛专项：负责人已授权专项准备；M01 完成最新管理分支/main、现行规范、活跃 Issue #10 及既有研究脚本冲突审查，[集中方案与修改清单](translation/experiments/translation-lab/WCS-01.md) S01–S07 全部批准实施；同一负责人三个集中决策时点。生产候选 [PR #11](https://github.com/eduStack/reword/pull/11) draft @ a2c5b2a9c56c09c63e23cd304cf2cb61db9c25f9 已提交，研究规范与既有工具最小兼容及两轨集中验证 [Issue #12](https://github.com/eduStack/reword/issues/12) 已授权、待 T3 人工认领；#10 已交付待验收（PS-01 §14），不重跑 B、不启动模型或生产。正式启用待集中评审。
- 当前待决策：TL-B04 研究验收；PV-01 revised 候选验收（如仍需）；研究主线 P00/P04/P05 综合方案已准备，待具体批次授权；第四部作品与 V3.1 更新合并为 [PS-01 真实文学翻译生产研究](translation/experiments/translation-lab/PS-01.md)，负责人已批准登记及 U01–U06 最小更新正式启用。PR #8 已合并并核验；P/R 并行准备作品与观察计划，实际翻译、U01 试行范围及嵌入式实验另行批准。建议研究/生产并行，不因评价研究暂停获准的生产。不要因本入口自动运行任何任务。
- 依据：[研究规范](translation/experiments/translation-lab/research-protocol-v1.3.md)、[资产协议/RAM-01](translation/experiments/translation-lab/collaboration-asset-protocol-v1.0.md)、[研究决策](translation/experiments/translation-lab/decisions.md)。

## R · 研究主线

- 会话接管：负责人指定当前会话为 R 类研究总控（逻辑会话 R01，active；区别于资产管理优化 R01–R05）。本次 R 检查点依据已核验管理 head `47949b453d8e7c8c9e9a71d46e7809f3eaf8f4ad`，继承 M01 已同步的全局状态；只维护研究路线、证据和建议，不接管具体 E/P 执行或 M 决策。
- 现行 [论文驱动实验计划 v0.4](translation/experiments/translation-lab/paper-driven-experiments-v0.4.md)（P00–P09；旧 v0.1/v0.2/v0.3 保留历史）与 [Research Protocol V1.3](translation/experiments/translation-lab/research-protocol-v1.3.md) 为路线入口。研究问题 RQ1 机制、RQ2 上下文/记忆、RQ3 评价、RQ4 交互、RQ5 生产泛化。
- 双循环：负责人批准 RP01–RP04，见 Research Protocol V1.3 §4.4–4.8；常规获准生产沉淀自然产生的过程数据、Tuning Guide 问题分级反馈，研究级机制交 E；P00/P04/P05 与获准生产并行，P01/P02/P03 优先评估新作品嵌入式实验，独立验证、试点与正式采纳分离。生产版本阶段固定，实验与出版稿分开冻结；不自动启动或扩大授权。
- 样本与复验：负责人批准 RS01–RS04，Research Protocol V1.3 §2.4–2.7、论文驱动计划 v0.4 §8。Development/Benchmark/Holdout 逻辑分类，固定同源对照、跨章/跨作品复验、部分交叉嵌入实验及独立生产验证；历史三部作品不直接视为作品级留出，第四部作品已选定，具体研究样本及留出章节尚未冻结。P00/P04/P05 复用合法已有资产，不新增翻译；不要求每部作品执行全部 P，不自动启动。
- 证据驱动：负责人批准 RE01–RE05（Research Protocol V1.3 §2.8、论文驱动计划 v0.4 §9）；外部证据和历史资产先复用，按 Evidence Gap 只做必要适配，以论文启发方法和现行生产方法作公平对照；重点研究边际收益、交互及最小工作流，不机械复现论文。必要独立验证、权限与质量底线不削弱。
- 下一阶段：TL-B04 集中评审；P00/P04/P05 评价校准优先（可与获准生产并行），P01-B 优先补独立审校边际收益；P01-A 最小粒度适配，P02-A/B、P03 按缺口与依赖准备。P07/P08 为核心优先方向，相关证据充分即可准备，不必等待无关单机制任务收尾。P09 独立跨作品及生产适用性验证保留，P06 延期。实际运行逐批授权；不自动启动。
- 当前探索性证据：E03 双视角审校、E07 主动全文编辑在 TL-B03 得到支持；E02 增强动态上下文未见净胜；常设 Voice 不支持。TL-B04 E05 文学功能分析呈正向信号（B 胜 A/C，B 仍有语义反转），E04 外部高难多候选未显示整章净收益。不是普适因果结论，TL-B04 仍待负责人研究验收。单模型/单评价者、尺度漂移、原证据未独立复核等限制保留。
- 研究资产：已读取 [RAM-01 集中交付](translation/experiments/translation-lab/RAM-01-SUMMARY.md) @ `9fbcf0fac14f67bf4da08e4b01b410638a704c48`；执行侧报告 13 项登记、TL-B02/B03/B04 三次只读重算及独立入口验证成功，负责人已接受限定验收，专项工程收尾，R06 仍排除。后续经批准的 Analysis 可按 `exp:TL-B02-PV01-REPLAY`、`exp:TL-B03-GE-CH08`、`exp:TL-B04-GE-CH09` 定向查询原证据。RAM-Q01 重算支持 TL-B03 A 改 16 段（20 为文字笔误），公开 changes=null 为副本置空；RAM-Q02 保留 TL-B04 B 漏记 p000557 改动、p000569 Minor 语义反转及一次失败评价 token 缺口。上述是执行侧报告，不冒充独立服务器核验或研究验收；不重跑既有批次。
- PS-01 研究准备：R01 已完成 [最小成本观察、暂定样本与 U01 设计](translation/experiments/translation-lab/PS-01.md) §8；全书自然观察，U01 拟最多2个场景/2章，零新增研究专用模型调用；具体样本、暴露及试点范围待 P 核验并由 M/负责人集中批准。不新增受控 A/B，不将本书当独立作品级留出，实际生产与试点均未授权。
- MCW-01 专项研究（proposed / 准备）：负责人提出研究模型能力演进与翻译工作流重叠；[专项准备方案](translation/experiments/translation-lab/MCW-01.md) 已保存。RQ1/RQ4、Paper B，先文献与能力映射，再单模型最小对照；模型×工作流交互须专项明确授权。复用 P01-B/P03/P07/P08，不改既有路线、PS-01 或质量门禁，不启动模型。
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
| WCS-01 | production candidate delivered / research implementation approved / formal activation pending | [方案](translation/experiments/translation-lab/WCS-01.md)，[PR #11](https://github.com/eduStack/reword/pull/11) 候选、[#12](https://github.com/eduStack/reword/issues/12) 集中实施验证待人工认领；#10 已交付待验收 |
| P00/P04/P05 | prepared / 待具体批次授权 | [综合研究方案 v1.0](translation/experiments/translation-lab/evaluation-reliability-plan-v1.0.md)，外部许可与实际样本待核验，尚未启动 |

新 E 会话按任务 ID 定向读取固定契约、适用规范和证据；新增任务按实际授权/交付更新本表，不把每个子步骤写成总状态。

## P · 作品翻译

- PS-01 P 类会话 P/PS-01 active；A01–A06 执行侧已交付并获负责人限定验收，[Issue #9](https://github.com/eduStack/reword/issues/9) 已关闭；详见 PS-01 §9–12。冻结底本796段/15章/21343正文词获接受，固定测试67/67，文学任务0，私有资产 src:pg-9298、prod:9298-ps01a-prep；保留查重/计量/版权日期修正及服务器未独立核验、R06 排除。负责人另行指定 DeepSeek Flash，条件批准 [PS-01-B / Issue #10](https://github.com/eduStack/reword/issues/10) 最小校准；单模型、最多5文学逻辑任务、I–II 最多3场景约900词，执行侧已交付 B00–B05（#10 评论；4文学任务、29段/886词、授权综合审校降级而非双视角、两处修订、结构回归3/3），见 PS-01 §14；待集中校准验收，不重跑；正式生产、U01、嵌入实验、出版未授权。 P 已集中评审 B，建议限定接受、不补做独立复审或额度/权限验证；童谣原意/儿童声音与呼应优先、不强制押韵，KB v0.1 confirmed/proposed 区分使用，建议 C 全书正常四阶段、DeepSeek Flash high、提示词与独立会话隔离（需另行任务授权）。见 §15；#10 仍 open/review，待集中决策。
- 正式生产入口：[Guide](translation-guide.md)、[Skill](../skills/reword-translation/SKILL.md)、[Tuning Guide](translation/tuning-guide.md)、[出版契约](translation/publication-contract.md)；实际读取 main 或获准固定提交。
- RAM-01 执行侧报告已登记三部上线作品资产：Work 1400《远大前程》（3899 段，prod:1400）、67138《太阳照常升起》（3316 段，prod:67138）、64317《了不起的盖茨比》（prod:64317）。保留历史质量限制：1400 无独立会话审校，64317 记录15段漏切用旧译补齐；TL-B03/B04 实验稿未并入生产。此为执行侧资产报告，不等于本轮独立核验网站或专业质量。
- 第四部作品：《哈丽特·弗里恩的生与死》（中文暂名，Life and Death of Harriett Frean，May Sinclair，1922；PG #9298）。PS-01 A limited accepted / B delivered / review / production not authorized；底本及暂定样本已接受，I–II 校准、XII–XIII 方法特定留出候选（保留源文暴露），非作品级留出，不宣称首译。正式生产规范固定 main @ ca6eec2f5293526f349826be10fae610ab9adad1（Guide V3.1 / Skill v0.5 / Tuning v0.4），不随 main 自动升级。PS-01 为纵向生产研究，非 TL 对照实验；U01 默认 off。依据 [PS-01](translation/experiments/translation-lab/PS-01.md) §12–14；B 已交付且 P 建议限定接受（§15），待负责人集中接受校准、童谣与KB政策及正式翻译授权。
- 其他新增活动生产任务、各作品已接受章界/版本和下一批授权：unknown / 待对应 P 会话核验。PV-01 仍 revised；不能把实验候选视为正式译文。
- 每部作品或生产阶段采用独立 P 会话与 T3 任务，复用现有作品记录；按 Research Protocol V1.3 的 RP01/RP02 登记自然产生的过程数据和最小问题反馈，嵌入式实验须另行批准；在取得真实状态后添加作品级状态链接及未完成事项，不复制整本 KB。

## 恢复入口

新会话先读本文件与 [协作规范](reword-collaboration.md)，选 M/R/E/P；只加载相应的固定契约/摘要/有效决策。若上次会话突然中断，查最新相关提交和最后已核验 CP；未保存工作标 unknown，不假定能恢复完整聊天。未获明确权限的任务不自动启动，私有证据按服务器资产协议定向查询。
