# Reword · 当前项目状态（滚动恢复入口）

更新：2026-12-12。适用研究分支 research/translation-lab-v0.1；[协作与检查点规范](reword-collaboration.md)。本文件为当前摘要，按实际状态变化更新，不追加全量历史；每次更新以 Git 提交留痕。首次入口依据核验的管理 head 0163f988a62cc5e8bb7abcfcab9280cb071bac09 和 main 08052d8178441f6c06a4c1c1c6e0676ce82504fc；本文件所在最新提交需实际读取。PR [#7](https://github.com/eduStack/reword/pull/7) 草稿未合并。仅状态/建议索引，不是运行、验收、公开或出版授权。

## M · 项目总控

- 定位：研究驱动的公有领域英译中文学翻译实践；研究与生产并行，不为实验停掉全部生产。
- 正式基线：Translation Guide V3.0、Translation Skill v0.4、Tuning Guide v0.3（以 main/获准固定生产契约为准）；V3.1/V4.0 未批准发布。
- 管理：四类会话 M/R/E/P；持续检查点；执行使用 T3 Claude Code/Codex + 既有 Skill，不新建 Agent/平台。
- 资产：R01–R05 研究协作与资产管理规范已批准，RAM-01 prepared / awaiting T3 execution；当前未见实施 SUMMARY，不将服务器登记/恢复能力当成已实现；R06 不在范围内。
- 当前待办：按已批准 RAM-01 由负责人启动 T3 并集中评审；同时研究主线可准备下一批评价研究。是否实际启动生产作品、选择哪个作品及范围待核验/另行决定。不要因本入口自动运行任何任务。
- 依据：[研究规范](translation/experiments/translation-lab/research-protocol-v1.0.md)、[资产协议/RAM-01](translation/experiments/translation-lab/collaboration-asset-protocol-v1.0.md)、[研究决策](translation/experiments/translation-lab/decisions.md)。

## R · 研究主线

- 现行 [论文驱动实验计划 v0.2](translation/experiments/translation-lab/paper-driven-experiments-v0.2.md)（P00–P09；旧 v0.1 保留历史）与 [Research Protocol V1.0](translation/experiments/translation-lab/research-protocol-v1.0.md) 为路线入口。研究问题 RQ1 机制、RQ2 上下文/记忆、RQ3 评价、RQ4 交互、RQ5 生产泛化。
- 下一阶段：P00/P04/P05 评价校准优先（外部人工标签可用性须核验），随后 P01-A/B、P02-A/B 与 P03，条件性 P07/P08，最终 P09；P06 真人读者研究延期。E05 跨作品复验可纳入后续经批准机制/留出设计，不额外自动插队。具体论文证据及样本按批次预注册核验。
- 当前探索性证据：E03 双视角审校、E07 主动全文编辑在 TL-B03 得到支持；E02 增强动态上下文未见净胜；常设 Voice 不支持。TL-B04 E05 文学功能分析呈正向信号（B 胜 A/C，B 仍有语义反转），E04 外部高难多候选未显示整章净收益。不是普适因果结论，TL-B04 仍待负责人研究验收。单模型/单评价者、尺度漂移、原证据未独立复核等限制保留。
- 研究证据查找：[实验指南](translation/experiment-guide.md)、[决策](translation/experiments/translation-lab/decisions.md)、[历史研究参考](translation/research-references.md)。论文计划与研究协议为现行研究规划；具体运行以获准任务契约为准。

## E · 当前具体研究与管理任务索引

| 任务 | 当前状态 | 权威证据 / 下一步 |
|---|---|---|
| TL-B01 | 限定验收收尾 | [交付](translation/experiments/translation-lab/TL-B01-delivery.md)，不追加平台建设 |
| TL-B02 | 限定验收收尾 | [交付](translation/experiments/translation-lab/TL-B02-delivery.md)，不重跑历史回放 |
| TL-B03 | finalized / 已集中研究评审 | [交付](translation/experiments/translation-lab/TL-B03-delivery.md)，保留记录差异及证据限制；不声称全部研究判断已正式接受 |
| TL-B04 | finalized / 待负责人研究评审 | [交付](translation/experiments/translation-lab/TL-B04-delivery.md)，[摘要](translation/experiments/translation-lab/TL-B04-SUMMARY.md)，不自行重跑 |
| RAM-01 | prepared / awaiting T3 execution | [已批准 R01–R05 落地契约](translation/experiments/translation-lab/collaboration-asset-protocol-v1.0.md#7-r01r05-首次落地任务-ram-01)，未见实际交付，待集中评审 |
| P00/P04/P05 | research backlog | [v0.2 计划](translation/experiments/translation-lab/paper-driven-experiments-v0.2.md)，未见新的正式批次运行授权，不自动启动 |

新 E 会话按任务 ID 定向读取固定契约、适用规范和证据；新增任务按实际授权/交付更新本表，不把每个子步骤写成总状态。

## P · 作品翻译

- 正式生产入口：[Guide](translation-guide.md)、[Skill](../skills/reword-translation/SKILL.md)、[Tuning Guide](translation/tuning-guide.md)、[出版契约](translation/publication-contract.md)；实际读取 main 或获准固定提交。
- 仓库已存在 Work 1400（《远大前程》）、67138（《太阳照常升起》）、64317 的底本及译文资产。仅有文件不证明生产已接受、质量状态或实际服务器进度；本轮未核验各作品最新生产状态。
- 当前活动生产任务、各作品已接受章界/版本和下一批授权：unknown / 待对应 P 会话从正式仓库记录与合法服务器资产核验。不能把 TL-B03/B04 的实验稿视为正式译文。
- 每部作品或生产阶段采用独立 P 会话与 T3 任务，复用现有作品记录；在取得真实状态后添加作品级状态链接及未完成事项，不复制整本 KB。

## 恢复入口

新会话先读本文件与 [协作规范](reword-collaboration.md)，选 M/R/E/P；只加载相应的固定契约/摘要/有效决策。若上次会话突然中断，查最新相关提交和最后已核验 CP；未保存工作标 unknown，不假定能恢复完整聊天。未获明确权限的任务不自动启动，私有证据按服务器资产协议定向查询。
