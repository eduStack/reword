# TL-B02-PV01-REPLAY · 实验结果摘要

状态：finalized（程序化解盲与统计完成，等待负责人验收）

## 研究问题

The TL-B01 anonymous evaluation chain can be exercised end to end on four confirmed frozen Chapter 12 candidates, with a frozen Chinese read, full bilingual paragraph coverage, six pairwise comparisons, programmatic validation, unblinding and aggregate results, without reproducing or privileging the historical ranking.

## 范围与核验

- 底本：作品 67138，段落 p001461–p001668（208 段）。
- 任务数：1；评价者数：1；隔离结论：passed（operator_probe）。
- 模型调用授权：是；实验计量记录：由运行计量文件提供。
- 程序校验：1/1 份评价报告通过；匿名映射复算：通过。

## 候选错误与文学维度

### 任务 replay（other，1 位评价者）

| 候选 | Critical | Major | Minor | 疑似 | 合理替代 | 偏好 | 跨评价者确认根因 |
|---|---:|---:|---:|---:|---:|---:|---:|
| C1 | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| C2 | 0 | 0 | 2 | 6 | 0 | 0 | 0 |
| C3 | 0 | 0 | 4 | 4 | 0 | 0 | 0 |
| C4 | 0 | 0 | 1 | 2 | 0 | 0 | 0 |

七维评价中位数（仅描述，不作综合分）：

| 候选 | 忠实度 | 完整性 | 中文文学性 | 作者声音 | 人物声音 | 叙事节奏 | 章节连贯 |
|---|---:|---:|---:|---:|---:|---:|---:|
| C1 | 4 | 5 | 4 | 4 | 4 | 4 | 5 |
| C2 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| C3 | 3 | 5 | 3 | 3 | 3 | 3 | 4 |
| C4 | 4 | 5 | 4 | 3 | 3 | 4 | 5 |

两两比较（跨评价者投票；允许平局与证据不足）：

| 比较 | 结果 | 平局 | 证据不足 | 评价者分歧 |
|---|---|---:|---:|---|
| C1 vs C4 | C1:1 | 0 | 0 | 否 |
| C1 vs C3 | C1:1 | 0 | 0 | 否 |
| C1 vs C2 | C1:1 | 0 | 0 | 否 |
| C3 vs C4 | C4:1 | 0 | 0 | 否 |
| C2 vs C4 | C4:1 | 0 | 0 | 否 |
| C2 vs C3 | C2:1 | 0 | 0 | 否 |

## 成本与失败

- 调用 3 次（完成 3，失败 0）；token 输入 822279，输出 68807；费用 2.74709 USD；耗时 278997 ms。
- 失败保留：B4（pre-run）：Historical R03 private anonymous package, report and identity mapping are not available locally; only the published R03 aggregate conclusion is available. Historical comparison is limited to that public conclusion and no ranking reproduction is claimed.
- 失败保留：B5（pre-run）：The initial route used glm-5.4-openai; the manager then instructed that the evaluator use the same model as the current orchestration session. The GLM stage-one report and the provider-429 stage-two attempt are retained as superseded pre-run evidence and are not used in this experiment.

## 改动与残留

- 未提供改动数据集；初稿/终稿改动、未改段残留及新引入缺陷为 unknown，不作推断。

## 限制

- 程序校验只验证声明、覆盖、锚点、哈希和比较组合，不能证明评价者真的逐段阅读。
- 模型评价不等于真实读者体验或专业人工审定；单章、单模型、单次生成及主观性限制外推。
- 未提供可靠真值时不声称审校召回率；未提供运行计量时不估造 token、费用或耗时。
- Single evaluator model; no second reviewer and no human professional review.
- The evaluator is the same model as the current orchestration session (DeepSeek Flash); same-model orchestration and preference risk is disclosed.
- Model judgments are not proof of cognitive reading, semantic correctness or professional acceptance.
- The evaluator model had no code-execution tool; management computed canonical checksums and assembled the deterministic contract envelope without altering judgments.
- Historical R03 private report, package and identity mapping are unavailable; no historical ranking reproduction.
- The model session used the approved model API as its only communication channel; it had no Bash/WebFetch/network tools. The separate actual probe verifies OS identity, filesystem and no-external-interface, not the model API channel.
- 单模型、单次双语阅读；同一模型重读可能给出不同分值。
- 未做读者测试，不能声称代表真实读者体验。
- 评价者无 Bash/WebFetch/MCP，不能自行计算包哈希或运行校验脚本。
- 同源候选 （匿名候选）/（匿名候选） 的差异只按文本内观察处理，未假定生成来源。
- 没有人工专业审定；本报告不是生产发布依据。
- Programmatic validation checks declarations, hashes, coverage, anchors and comparison combinations, not semantic correctness.
- The evaluator model had no code-execution tool; management computed the canonical phase1 checksum and assembled the deterministic contract envelope without altering judgments.
- The model API was the only communication channel; the evaluator had no Bash/WebFetch/network tools.
- 第二阶段仍由单一模型 单一评价者 完成，全部判断是单模型的语感与对照判断，未经第二位评价者或人工专业审定交叉验证。
- 逐段覆盖为 4×208 段，但“读过”只能由记录中的段号与引文佐证，无法证明认知阅读的深度。
- （匿名候选） 与 （匿名候选） 高度同源，二者差异按同一底本的不同打磨程度处理，不能当作两次独立译文的比较。
- 所有原文引文与译文锚点均由模型人工核对；本次没有代码执行工具，未能程序化验证锚点唯一性或哈希。
- 本章含大量美国文化典故（布赖恩、门肯、德雷德·斯科特案、反沙龙联盟、乔·戴维森等），译文是否传递全部典故层次只能按上下文判断。
- 1—5 分为相对刻度，未与外部标尺校准，不同维度分值不宜相加或加权；Critical/Major 缺陷不应被总分抵消。
- 第一阶段的中文判断原样保留，本阶段只在其上补充原文核对，未改写 phase1。

## 待负责人决策

- 本摘要不使用单一加权总分，不强制优胜者；请结合各机制的错误、文学维度、偏好、成本、失败和限制裁决。
- 模型评价不等于真实读者体验或专业人工审定；单章、单模型、单次生成及评价主观性限制外推。
- 本摘要不含身份映射、私有路径、评价者身份或完整评价证据；完整材料保留在私有工作区。
