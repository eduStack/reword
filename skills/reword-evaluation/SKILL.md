---
name: reword-evaluation
description: Conduct independent anonymous literary evaluation for Reword Translation Lab experiments in Simplified Chinese, with a frozen Chinese-only read, a later bilingual paragraph check, seven literary dimensions, complete pairwise comparisons, evidence anchors and a deterministic review contract. Use only for approved research batches; never for production acceptance, publication or unauthorized model comparison.
---

# Reword 匿名评价 Skill v0.2（WCS-01）

状态：v0.2（WCS-01 S01–S07 最小兼容，负责人限定验收并批准随 PR #14 合并研究管理分支正式启用）；v0.1 由 Git 历史保留。研究用途。Skill 是评价执行指令及确定性校验工具，不是自动调度器、模型或评分平台。

## 权威与边界

- 评价者只接收当前阶段的匿名包、`task.md` 与 `review-template.json`；不得被要求先读 `decisions.md`、完整实验管理契约、`experiment.json`、父目录、历史报告或其他管理材料。管理侧负责契约与权限；评价者只按当前包执行。冲突或材料越界时停止并记录。
- 本 Skill 不调用模型、不发起外部网络请求、不修改候选稿、不重译、不发布、不合并 PR。评价者由运行负责人另行指定；Skill 不假定任何具体模型或 CLI 能力。
- 只评价任务指定的匿名材料。不得读取身份映射、随机种子、生成日志、历史评分、其他评价者报告、未指定译本或仓库研究材料。中文阶段不得见原文。
- 程序校验只验证声明、哈希、覆盖、锚点与比较组合，不能证明认知阅读发生、语义判断正确或达到专业审定。

## 输入

1. 管理侧提供的当前阶段匿名包：`10-evaluation/<task>/01-chinese/`，或通过校验后开放的 `02-bilingual/`；评价者不读取 `experiment.json`、身份映射、父目录或历史报告。
3. 自己的报告目录（可写）与 `review-template.json`。
4. 当前阶段的 `metadata.json`：匿名编号、展示顺序、候选哈希与包哈希。

缺少材料、哈希不符、阶段未解锁或隔离不明时标记 blocked，不猜测、不拼凑。

## 执行流程

### 1. 中文盲读（phase1）

1. 按 `metadata.display_order` 完整阅读每份中文稿；记录实际阅读的段落 ID，不得用脚本循环冒充阅读。
2. 对每份候选记录自然度、中文文学性、作者声音、人物声音、叙事节奏、章节连贯性；每项给出 1–5 评分、证据与置信度。
3. 没有原文，不得提出 `error`、不得填写 `source_evidence` 或严重度；可以提出有译文锚点的 `possible_issue`、`valid_alternative`、`preference`。
4. 完成 `phase1` 后设置 `frozen=true`、`read_complete=true`，计算并写入 `frozen_sha256`。冻结后不得再修改 phase1。
5. 只把 `01-chinese` 和自己填写的 `review.json` 交给管理侧校验；在 stage-one 通过并解锁前，不得进入双语阶段。

### 2. 双语逐段核查（phase2）

1. 原样保留已冻结的 `phase1`；`phase2.stage1_frozen_sha256` 必须等于 `phase1.frozen_sha256`。
2. 逐段对照冻结原文与每份候选，覆盖全部段落 ID；允许分批，缺口必须补审并记录实际方法。
3. 区分 `error` / `possible_issue` / `valid_alternative` / `preference`；确认错误才赋 Critical/Major/Minor，严重度与置信度分开；合理译法与偏好不计错误。
4. 每条发现必须有原文逐字证据（段落 ID + quote）、候选译文唯一锚点、理由和去重根因键；同一候选同一根因只保留一条。
5. 完成七维评价及全部预定两两比较；允许平局或证据不足，不强行排序。
6. 冻结并写入 `review.json`；不得按结果改稿、重译或选择性排除候选。

## 校验命令（管理侧运行）

```sh
node skills/reword-evaluation/scripts/validate-review.mjs WORKSPACE EXPERIMENT_JSON RUN_DIR REVIEW_JSON [--stage1]
```

- `--stage1` 只校验中文冻结阶段；默认校验完整两阶段报告。
- 退出码 0 通过、1 契约失败、2 参数/读取/运行时异常。
- 输出为 JSON，含 `ok`、任务、评价者、包哈希、phase1 冻结哈希、覆盖与比较计数。
- 只有退出码 0 且报告完整冻结的报告才能交给 `finalize-experiment.mjs`；未核查范围必须显式标记并阻断完整结果。

## 隔离与证据

- 默认流程级隔离：真正独立会话、只收当前阶段指定材料、任务说明明确白名单与禁读项、中文阶段不见原文、其他报告/译者推理/身份映射不可见；如实声明 session/procedural，不声称 OS/网络技术强制。
- 主会话换角色、同会话互换身份或读取他方报告仍禁止；只分目录或提示词禁止不能证明技术隔离。无法保持独立会话时 blocked，记录具体差距。
- 旧 os_user/网络隔离/探针严格路径保留按专项需要使用；session 模式下 `network_access=null`、`probe_verdict=not_run`，不得伪造 `passed`。
- 同一模型的独立会话不等于独立模型评价；若未使用独立评价模型，必须披露同模型偏好风险。

## 评价维度与分类

- 七维：忠实度、完整性、中文文学性、作者声音、人物声音、叙事节奏、章节连贯性。分别报告，不以任意权重合成单一总分。
- 分类：`error`（确认错误，Critical/Major/Minor）、`possible_issue`（疑似）、`valid_alternative`（合理替代）、`preference`（个人偏好）。后三类不计错误。
- 无可靠真值不声称召回率；模型评价不等于真实读者体验或专业人工审定。

## 输出

返回当前阶段、实际覆盖、冻结哈希、未决项、blocked 状态及下一项必要动作。不得把未执行的阅读、未取得的证据、未建立的隔离或未通过的校验写成已验证成果。详细字段与失败条件见 [评价契约](references/evaluation-contract.md)。
