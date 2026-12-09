# Reword Literary Translation Guide v2.0
## TG-01 / TG-02 联合研究报告（候选，2026-12-09）

### 1. 范围及基线
仓库 `eduStack/reword`，main 基线 `25b28001d778ed0572828c850e05e7c53376d520`。本轮只读研究，不修改指南、译文、原著、网站、构建脚本。创建研究分支 `research/translation-guide-v2` 被 GitHub 403 拒绝；本文件为独立交付，不代表已入库。

### 2. 实践证据（TG-02）
已读取 `docs/translation-guide.md`、`translations/64317/kb/` 下六份文件，以及 `translations/64317/notes.md`。据指南及补漏记录，盖茨比全书9章1650段，首版定稿缺15段；补漏审校中10段通过、5段需要定向修订，包含无依据意象、反讽误译和遗漏。该记录不等于当前译文质量复验。

| 发现 | 改进 |
|---|---|
| 连续对话组漏段 | 按冻结底本逐片校验ID、边界、重复及缺失，不能只核总数 |
| 补漏旧译文仍存在问题 | 补漏和修订均执行回归核校 |
| 文学润色引入新意象 | 语义、文学效果双重约束 |
| 人物表已有情绪变化、术语已有语境变体 | 扩展现有实践而不是重复建设 |
| 流水线旧设计另下载TXT | 以 works/<id>/original.json 为唯一站内权威底本 |
| 已读知识底座未含校准样本及执行脚本 | 保存校准、提示词、版本及执行证据；不推断仓库其他位置不存在 |

### 3. 外部研究（TG-01）
- Literary Translation Skills：直接读取 Craft、QA、Evaluation 三个 SKILL.md。借鉴功能忠实、保留原作歧义、问题与偏好分类、编辑裁决、局部修订及盲测隔离。MIT；其公开偏好实验不是普适质量证明。
- book-translation-skill：直接读取 SKILL.md。借鉴三视角独立审校与最终编辑冲突裁决；其土耳其语到俄语经验不能直接证明英汉效果。未确认许可证，不复制内容或代码。
- Wenyi：读取 README 和工作流入口，确认全书上下文、术语冲突解决、修订历史及恢复机制。GPL-3.0-only；仅借鉴方法，不引入源码。
- TransAgents：读取 TACL 2025 论文摘要，借鉴准备与执行分阶段、角色职责、单语偏好和模型对比评价。未完整复核论文实验细节及实现。
- ollama-translator：读取 README 中多语种、格式、配置及恢复说明。借鉴语言适配和任务状态管理；未运行程序或验证其效果。

### 4. 候选决策账本（TG-03 输入）
| ID | 决策 | 优先级 |
|---|---|---|
| D01 | 原著是唯一语义权威，知识库为辅助 | P0 |
| D02 | 功能忠实与文学效果优先于机械句式复刻 | P0 |
| D03 | 保留有意歧义、反讽、重复、不确定性 | P0 |
| D04 | 禁止无依据增译、过度文学化、风格同质化 | P0 |
| D05 | 全局、语种、作品规范分层 | P0 |
| D06 | 支持全文及分层建档 | P1 |
| D07 | 作品知识库含静态知识和动态叙事状态 | P1 |
| D08 | 人工批准代表样本及中文风格锚点 | P0 |
| D09 | 选择性上下文及前后文，避免无限会话增长 | P1 |
| D10 | 固定术语、语境译法、动态称谓分类 | P1 |
| D11 | 冻结底本、唯一段落ID、切片全量对账 | P0 |
| D12 | 忠实度、中文文学性、作者风格独立审校 | P0 |
| D13 | 区分错误、疑似问题、合理替代、偏好 | P0 |
| D14 | 严重度与置信度分别记录 | P0 |
| D15 | 编辑裁决，不机械执行审校意见 | P0 |
| D16 | 最小必要修订，保护合格译文 | P0 |
| D17 | 修订后对照原文复核完整段落 | P0 |
| D18 | 未解决重大问题不能被后续清洁报告覆盖 | P0 |
| D19 | 跨章称谓、伏笔、视角和母题核验 | P1 |
| D20 | 严重错误门禁与文学偏好评价独立 | P0 |
| D21 | 匿名A/B比较模型及流程 | P1 |
| D22 | 记录版本、执行、覆盖范围及成本 | P1 |
| D23 | 区分技术验收、AI审校、专业人工审定 | P0 |
| D24 | 现有站点发布及段落对齐契约不变 | P0 |

### 5. TG-03 建议设计
S01 底本与版权准备 → S02 作品研究 → S03 人工风格校准 → S04 切片初译 → S05 三维审校 → S06 编辑裁决和回归 → S07 全书验收 → S08 出版交付。每阶段定义输入、产物、通过条件及停止条件。严重未决问题阻断出版。知识库新增内容采用候选/确认状态，后文参考不得提前揭示剧情。保留站点既有逐段1:1映射，工作数据仅放非构建目录。默认不按固定权重综合评价，先独立统计错误门禁及盲测偏好，再通过实验校准。

### 6. 后续验证计划
以同一冻结原文、模型、模型参数和预算比较 v1 与 v2，分别检验上下文、审校裁决和回归核校的增量；用独立会话及随机A/B顺序避免候选泄漏，允许平局与上下文不足，报告覆盖、确认错误、未决问题、偏好、token及成本。模型评价与人工评价分开。暂不启动自动化实现或发布。现有研究为候选分析，不是实测对照或正式架构批准。

### 7. 来源
- https://github.com/eduStack/reword/blob/25b28001d778ed0572828c850e05e7c53376d520/docs/translation-guide.md
- https://github.com/eduStack/reword/tree/25b28001d778ed0572828c850e05e7c53376d520/translations/64317/kb
- https://github.com/eduStack/reword/blob/25b28001d778ed0572828c850e05e7c53376d520/translations/64317/notes.md
- https://github.com/deprav1/literary-translation-skills/tree/main/skills （Craft blob 5b927a57567b02faf77f765637119b99006182da；QA blob 6eede5003937a2e62ea780bbb8afc2e641b552d2；Evaluation blob 693f12895f738a0febe34e331b7bfcd832436e46）
- https://github.com/oneryalcin/book-translation-skill/blob/main/skills/book-translation/SKILL.md （blob cad9e19b527e588d490b88356820fdd55742da94）
- https://github.com/BigDawnGhost/wenyi
- https://github.com/BigDawnGhost/wenyi/blob/main/docs/guide/pipeline.md
- https://aclanthology.org/2025.tacl-1.42/
- https://github.com/minyiyang/ollama-translator
