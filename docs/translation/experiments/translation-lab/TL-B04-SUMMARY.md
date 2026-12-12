# TL-B04-GE-CH09 · 实验结果摘要

状态：finalized（程序化解盲与统计完成，等待负责人验收）

## 研究问题

E05 pre-translation literary-function analysis may improve the preservation of irony, subtext, voice and rhythm in the draft and final text, at the risk of over-explanation or added semantic content; E04 targeted local alternatives may improve pre-registered high-difficulty passages in the final edit, at additional cost. Effects are expected to be local and descriptive, not statistically generalizable from one chapter and one evaluator per task.

## 范围与核验

- 底本：作品 1400，段落 p000498–p000571（74 段）。
- 任务数：2；评价者数：2；隔离结论：passed（operator_probe）。
- 模型调用授权：是；实验计量记录：由运行计量文件提供。
- 程序校验：2/2 份评价报告通过；匿名映射复算：通过。

## 候选错误与文学维度

### 任务 draft-compare（draft，1 位评价者）

| 候选 | Critical | Major | Minor | 疑似 | 合理替代 | 偏好 | 跨评价者确认根因 |
|---|---:|---:|---:|---:|---:|---:|---:|
| S | 0 | 1 | 0 | 4 | 1 | 0 | 0 |
| T | 0 | 0 | 4 | 1 | 0 | 0 | 0 |

七维评价中位数（仅描述，不作综合分）：

| 候选 | 忠实度 | 完整性 | 中文文学性 | 作者声音 | 人物声音 | 叙事节奏 | 章节连贯 |
|---|---:|---:|---:|---:|---:|---:|---:|
| S | 3 | 4 | 3 | 3 | 3 | 3 | 3 |
| T | 4 | 5 | 4 | 4 | 4 | 4 | 4 |

两两比较（跨评价者投票；允许平局与证据不足）：

| 比较 | 结果 | 平局 | 证据不足 | 评价者分歧 |
|---|---|---:|---:|---|
| S vs T | T:1 | 0 | 0 | 否 |

### 任务 final-compare（final，1 位评价者）

| 候选 | Critical | Major | Minor | 疑似 | 合理替代 | 偏好 | 跨评价者确认根因 |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| B | 0 | 0 | 1 | 3 | 0 | 0 | 0 |
| C | 0 | 0 | 0 | 2 | 0 | 1 | 0 |

七维评价中位数（仅描述，不作综合分）：

| 候选 | 忠实度 | 完整性 | 中文文学性 | 作者声音 | 人物声音 | 叙事节奏 | 章节连贯 |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| B | 4 | 5 | 5 | 5 | 5 | 5 | 5 |
| C | 4 | 5 | 4 | 4 | 4 | 4 | 4 |

两两比较（跨评价者投票；允许平局与证据不足）：

| 比较 | 结果 | 平局 | 证据不足 | 评价者分歧 |
|---|---|---:|---:|---|
| A vs B | B:1 | 0 | 0 | 否 |
| B vs C | B:1 | 0 | 0 | 否 |
| A vs C | none | 1 | 0 | 否 |

## 成本与失败

- 调用 16 次（完成 16，失败 0）；token 输入 6201805，输出 869524；费用 29.464028000000006 USD；耗时 3901567 ms。
- 未记录候选失败。

## 改动与残留

- 改动数据集已提供；残留与新增缺陷按报告原样列入 result.json，不作自动裁决。

## 限制

- 程序校验只验证声明、覆盖、锚点、哈希和比较组合，不能证明评价者真的逐段阅读。
- 模型评价不等于真实读者体验或专业人工审定；单章、单模型、单次生成及主观性限制外推。
- 未提供可靠真值时不声称审校召回率；未提供运行计量时不估造 token、费用或耗时。
- Single evaluator model; no second reviewer and no human professional review.
- Same model as the generator; same-model preference risk is disclosed.
- Model judgments are not proof of cognitive reading or semantic correctness.
- 单模型（deepseek-flash-claude）独立评价，未经人工专业审定。
- 中文阶段无原文，所有发现仅为 possible_issue 性质的译文内部观察，不能判定对错。
- 评分与 findings 依赖一次完整通读的阅读印象，非可复现测量，也不能证明真实读者体验。
- 未与其他评价者或历史评分比对，无法评估评价者间一致性。
- 评价者仅有 Read/Write 工具，无网络检索，无法核查专名、货币换算或文化背景。
- 目录分离与提示词约束不等于真实文件权限隔离，无法证明同进程或同身份无法读取管理侧材料。
- 本阶段未运行隔离探针，probe_verdict 未评估；不得据此声称盲评已由权限系统验证。
- 实际只读取了 task.md、metadata.json、candidates.json、review-template.json、evaluation-contract.md 与本手册，未访问 管理侧目录、Git 历史、其他会话或其他评价者报告。
- 评价者仅有 Read/Write 工具，未尝试绕过工作目录限制；该限制由工具层保证，而非由本报告证明。
- Programmatic validation checks declarations, coverage, anchors and hashes, not cognitive reading or semantic correctness.
- 单模型独立评价，未与第二读者或专业审校交叉验证；评分与发现不能视为专业结论。
- 阶段一为中文盲读，相关发现仅为 possible_issue；阶段二开放原文后，部分阶段一观察得到证实或修正，但未回写 phase1。
- 本章 74 段多为短对话，节奏、连贯性与人物声音的判断受这一文本形态限制。
- 程序校验只能核对覆盖、锚点、哈希与计数，不能证明语义判断正确或认知阅读确已发生。
- 本报告不声称召回率、真实读者体验或模型能力横评已获验证。
- 目录分离与提示词约束不等于真实文件权限隔离，无法证明同进程或同身份不能读取管理侧材料。
- 评价者仅有 Read/Write 工具，无 Bash/WebFetch/MCP，未尝试绕过工作目录限制；该限制由工具层保证，而非由本报告证明。
- 实际只读取了 task.md、metadata.json、candidates.json、source.json、review-template.json、evaluation-contract.md、本手册与已封存的 reports/review.stage1.sealed.json，未访问 管理侧目录、Git 历史、其他会话或其他评价者报告。
- 本次仅完成第一阶段中文盲读，没有英文原文、双语对照或人工专业审定，结论只反映中文阅读印象。
- 同一模型独立评价 3 份候选，可能存在顺序效应和自洽偏差；未做多人复核。
- 1–5 整数评分粒度较粗，证据只能说明局部观察，不能证明全篇质量。
- 某候选 与 某候选 文本高度相似，两者比较的独立性有限；未见身份映射，无法核实候选来源。
- 未运行隔离探针与哈希校验；冻结哈希由管理侧按契约计算。
- 本次会话只读取了 01-chinese/task.md、metadata.json、candidates.json、review-template.json、evaluation-contract.md 与本手册；未读取 管理侧目录、上级目录、其他会话、Git 历史、生成记录、历史评分或身份映射。
- 文件工具的工作目录限制和提示词禁令不构成 OS 级权限隔离；本次未执行真实拒绝探针，无法独立证明管理侧权限配置有效。
- 无 Bash/WebFetch/MCP/网络，无法验证包哈希或候选哈希，只能信任 metadata.json 的声明。
- 阶段材料按只读使用，未作修改；仅写入 reports/phase1.json。
- 本次为第二阶段（final-compare）的单模型匿名评价，结论只服务实验研究，不构成专业审定、生产规范或模型能力横评。
- 七维 1–5 整数评分粒度较粗，证据只是局部观察，不能证明全篇质量或忠实度。
- 某候选/某候选/某候选 的来源与生成过程不可见；无法核实候选是否同源、是否经人工润色或与原文有版本差异。
- 未验证包哈希、候选哈希或阶段隔离，无法声称召回率、读者体验或专业文学审定已被验证。
- 同一模型独立评价 3 份候选，可能存在顺序效应与自洽偏差；未做多人复核或读者测试。
- 本次会话只读取了 02-bilingual/task.md、metadata.json、candidates.json、source.json、review-template.json、evaluation-contract.md、reports/review.stage1.sealed.json 与本手册；未读取 管理侧目录、上级目录、Git 历史、其他会话、生成记录、历史评分、身份映射或其他评价者报告。
- 阶段材料按只读使用，未修改；仅写入 reports/phase2.json；未改动 reports/review.stage1.sealed.json 或任何 stage 文件。
- 文件工具的工作目录限制与提示词禁令不构成 OS 级权限隔离；本次未运行真实拒绝探针，无法独立证明管理侧权限配置有效。
- 无 Bash/WebFetch/MCP/网络，无法自行验证哈希、封存报告或隔离配置。
- 双语阶段仍为单模型（deepseek-flash-claude）评价，未经人工专业审定，评分不是可复现测量。
- 对 74 段逐段对照，但判断依赖一次通读与针对性回查，不能证明每一句都经过同等深度的认知核对。
- 对狄更斯时代用语、货币换算（p000507–p000510）与 common 的社会语义，仅据上下文与本章内部呼应判断，未查工具书或参考译本。
- 阶段一在无原文条件下作出的判断未被改写；本阶段只在其上补充原文证据，phase1 保持原样。
- 未读取生成记录、身份映射、历史评分或其他评价者报告，无法评估评价者间一致性。
- 双语阶段虽已开放原文，但仍为单模型评价；七维 1–5 评分为主观判断，未做评价者间一致性检验。
- 发现以逐段抽查式证据呈现，不能证明已穷尽全部语义偏差；未做逐词定量对齐或回溯校对。
- 无 Bash/WebFetch/MCP/网络，无法复算 source/candidate 哈希或运行校验脚本，只能信任 metadata.json 的声明。
- 未执行 OS 级隔离探针；文件工具的工作目录限制与提示词禁令不等同真实权限隔离。
- 程序校验只能检查锚点、覆盖与计数，不能证明语义判断在认知上正确。

## 待负责人决策

- 本摘要不使用单一加权总分，不强制优胜者；请结合各机制的错误、文学维度、偏好、成本、失败和限制裁决。
- 模型评价不等于真实读者体验或专业人工审定；单章、单模型、单次生成及评价主观性限制外推。
- 本摘要不含身份映射、私有路径、评价者身份或完整评价证据；完整材料保留在私有工作区。
