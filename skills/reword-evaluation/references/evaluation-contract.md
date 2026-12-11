# Reword · 匿名评价契约 v0.1

状态：TL-B01 工程契约，研究用途。不是生产规范、评价结论或模型能力证明。配套 Guide V3.0、Translation Skill v0.4、Tuning Guide v0.3 与 Translation Lab v0.3。评价者只执行本契约，不修改候选稿、不重译、不发布。

## 1. 文件与目录

一份评价报告 `review.json` 对应一个任务、一个评价者。匿名材料由 `prepare-experiment.mjs` 生成：

- `01-chinese/`：中文盲读阶段。不得包含原文、其他译本、生成记录、身份映射、历史评分或其他评价者报告。
- `02-bilingual/`：双语阶段。仅在 `01-chinese` 报告冻结并通过校验后开放；包含原文、候选及同一组匿名编号。
- 身份映射、随机种子、冻结的 stage-one 报告和 stage-two 解锁记录在管理侧目录，评价者不可见。

评价者只获准读取当前阶段目录及自己的报告目录。目录分开不是权限隔离；必须使用独立进程/会话和真实文件权限，细节见 §7。

## 2. review.json 顶层

```json
{
  "schema_version": "reword-review/1.0",
  "review_id": "唯一评价 ID",
  "experiment_id": "与 experiment.json 一致",
  "task_id": "任务 ID",
  "reviewer_id": "任务预注册的评价者 ID",
  "created_at": "ISO-8601",
  "anonymization": {},
  "isolation": {},
  "phase1": {},
  "phase2": null,
  "limitations": [],
  "extensions": {}
}
```

`anonymization` 必须原样绑定匿名包：

```json
{
  "stage1_package_sha256": "01-chinese/metadata.json 的 package_sha256",
  "stage2_package_sha256": "02-bilingual/metadata.json 的 package_sha256；中文阶段为 null",
  "anonymous_ids": ["四个或更多匿名编号"],
  "display_order": ["与 metadata 完全一致的展示顺序"],
  "candidate_hashes": { "匿名编号": "候选段落数组的规范哈希" }
}
```

不得改写、重排或补造匿名编号。候选正文哈希变化、包文件变化或展示顺序变化都必须失败。

## 3. phase1：中文盲读冻结记录

`phase1` 字段固定为：

```json
{
  "frozen": true,
  "frozen_at": "ISO-8601",
  "read_complete": true,
  "read_order": ["按实际阅读顺序，等于 display_order"],
  "candidates": { "匿名编号": { "read": true, "paragraph_ids": [], "naturalness": {}, "literary_quality": {}, "author_voice": {}, "character_voice": {}, "narrative_rhythm": {}, "chapter_coherence": {}, "notes": "" } },
  "experience_notes": [],
  "findings": [],
  "limitations": [],
  "frozen_sha256": "对 phase1 去掉 frozen_sha256 后的规范哈希"
}
```

要求：

- `frozen=true`、`read_complete=true`，每份候选 `read=true`，`paragraph_ids` 覆盖全部目标段且顺序与原文段落 ID 一致。
- 六个中文维度各自 `rating` 为 1–5 整数，`evidence` 非空，`confidence` 为 `high|medium|low`。
- 中文阶段没有原文，禁止 `error`、禁止非空 `source_evidence`、禁止 Critical/Major/Minor；只能提出 `possible_issue`、`valid_alternative` 或 `preference`，且必须有候选译文内的 `target_anchor`。
- `frozen_sha256` 必须可由报告内容复算。冻结后再改任何字段都会导致哈希不匹配。

## 4. phase2：双语逐段核查

`phase2` 字段固定为：

```json
{
  "started_at": "ISO-8601，必须在 phase1 冻结之后",
  "source_sha256": "与 experiment/source 一致",
  "stage1_frozen_sha256": "等于 phase1.frozen_sha256",
  "coverage": { "method": "", "candidates": { "匿名编号": { "reviewed_ids": [], "unreviewed_ids": [] } } },
  "findings": [],
  "dimensions": {},
  "comparisons": [],
  "limitations": []
}
```

要求：

- 每份候选的 `reviewed_ids` 必须精确覆盖全部目标段；`unreviewed_ids` 必须为空。
- 七维评价齐全：`fidelity`、`completeness`、`literary_quality`、`author_voice`、`character_voice`、`narrative_rhythm`、`chapter_coherence`，各 `rating` 1–5、`evidence` 非空、`confidence` 合法。
- 全部预定两两比较必须恰好出现一次；N 份候选为 N(N−1)/2 组。允许 `tie` 与 `insufficient_evidence`，不得用脚本循环或模型自述冒充实际阅读。
- 每个非平局/非证据不足的比较至少有一个候选证据锚点。

## 5. findings

每条发现字段固定：

```json
{
  "id": "唯一 ID",
  "candidate": "匿名编号",
  "paragraph_ids": ["p000000"],
  "classification": "error | possible_issue | valid_alternative | preference",
  "category": "fidelity | completeness | literary_quality | author_voice | character_voice | narrative_rhythm | chapter_coherence | naturalness | culture | continuity | other",
  "severity": "Critical | Major | Minor | null",
  "confidence": "high | medium | low",
  "source_evidence": { "paragraph_id": "p000000", "quote": "原文逐字引文" },
  "target_anchor": "译文中的唯一锚点",
  "reason": "判断依据",
  "root_cause_key": "同一根因去重键"
}
```

规则：

- `classification=error`：`severity` 必须是 Critical/Major/Minor；`source_evidence.quote` 必须能在对应原文段落中按空白规范化后找到；`target_anchor` 必须能在对应候选段落中找到。
- `possible_issue`、`valid_alternative`、`preference`：`severity` 必须为 `null`；合理译法与偏好不计错误。
- 同一候选 + 同一 `root_cause_key` 只能出现一次；跨段同根因应合并 `paragraph_ids`。
- 中文阶段的发现不得包含 non-null `source_evidence` 或 severity；双语阶段所有发现都必须有原文证据与译文锚点。
- 程序只能核查锚点、哈希、覆盖与计数，不能证明判断在语义上正确。

## 6. isolation 与解冻

`isolation` 必须声明：

```json
{
  "separate_process_or_session": true,
  "source_hidden_in_chinese_pass": true,
  "management_mapping_hidden": true,
  "other_reviewers_hidden": true,
  "generation_logs_hidden": true,
  "historical_scores_hidden": true,
  "network_access": false,
  "probe_verdict": "passed | not_run",
  "limitations": []
}
```

- 中文阶段可以声明 `probe_verdict=not_run`；进入双语阶段前必须由管理侧探针证明真实拒绝访问，最终 `review.json` 必须为 `passed`。
- 任何“目录分开”“主会话换角色”“提示词禁止”都不能替代真实权限隔离。
- 无法隔离时停止并标记 blocked，记录具体差距；不得冒称盲评。

## 7. 实际权限要求

管理侧至少应证明：

- 评价者以独立 OS 身份/进程运行；不能读取管理侧身份映射、随机种子、stage-one 冻结件、其他评价者报告、生成日志或历史评分。
- `01-chinese` 不含原文；`02-bilingual` 在 stage-one 冻结并通过校验后才开放。
- 阶段材料对评价者只读；报告目录可写；共享仓库、Git 历史、连接器、其他会话和网络不能绕过限制。
- 探针必须实际尝试读取秘密文件和写入只读文件并得到拒绝；失败即 blocked。`isolation-probe.mjs` 提供合成 fixture 与真实包两种模式。

## 8. CLI

```sh
node skills/reword-evaluation/scripts/validate-review.mjs WORKSPACE EXPERIMENT_JSON RUN_DIR REVIEW_JSON [--stage1]
```

- 默认校验完整两阶段报告；`--stage1` 只校验中文冻结阶段。
- 退出码：0 通过；1 契约/校验失败；2 参数、读取或运行时异常。
- 输出 JSON 含 `ok`、任务、评价者、包哈希、phase1 冻结哈希、覆盖与比较计数。
- 校验通过不等于认知阅读已发生，也不等于专业审定。

## 9. 禁止事项

- 不得修改候选稿、重译、按评价结果选择性排除差候选或打补丁。
- 不得读取身份映射、其他评价者报告、生成日志、历史评分或未指定译本。
- 不得把平局、证据不足或评价者分歧强行合并成优胜者。
- 不得用单一加权总分抵消 Critical/Major 缺陷。
- 不得声称召回率、真实读者体验、专业人工审定或模型能力横评已验证。
- 不得把本契约用于生产发布；评价结果只服务实验研究。
