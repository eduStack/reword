# Reword · 实验执行契约 v0.1

状态：TL-B01 工程契约，研究用途。不是生产规范、运行授权或模型能力证明。配套正式 Guide V3.2、Translation Skill v0.6、Tuning Guide v0.5（从已批准 main 固定提交读取）与 Translation Lab v0.4。所有真实模型调用、作品运行和后续批次须另行批准。

## 1. 生命周期

1. `prepare-experiment init`：校验实验契约、授权、底本、候选和 D08 配置；冻结输入；为每个任务生成匿名 stage-one 包、随机种子与身份映射；源文不进入 stage-one。
2. 评价者完成中文盲读并冻结 `phase1`；管理侧用 `validate-review.mjs --stage1` 校验。
3. `prepare-experiment open-stage2`：只在 stage-one 报告冻结、哈希与覆盖通过后开放双语包；保存冻结 stage-one 报告与解锁记录。
4. 评价者完成双语核查、七维评价和全部两两比较，冻结 `review.json`；`validate-review.mjs` 校验完整报告。
5. `finalize-experiment`：校验所有任务/评价者报告、解锁记录与流程级声明；仅严格模式要求真实隔离探针；程序化解盲；生成 `result.json`、`SUMMARY.md` 与私有审计材料；不覆盖旧结果。

任何阶段失败都保留失败状态；不完整运行不得冒充完成。

## 2. experiment.json

```json
{
  "schema_version": "reword-experiment/1.0",
  "experiment_id": "...",
  "status": "prepared | running | awaiting_review | reviewed | finalized | blocked",
  "purpose": "...",
  "authorization": {},
  "hypothesis": "...",
  "source": {},
  "fixed_conditions": {},
  "variants": [],
  "candidates": [],
  "tasks": [],
  "evaluation": {},
  "execution": {},
  "budget": {},
  "stop_conditions": [],
  "failures": [],
  "created_at": "ISO-8601",
  "extensions": {}
}
```

### source

`work_id`、`path`（工作区内相对路径）、`sha256`、`first_id`、`last_id`、`paragraph_count`。脚本校验底本字节哈希、JSON `paragraphs` 数组、范围与每段 `t`/`h` 结构。底本变化必须重新核验，不得静默继续。

### fixed_conditions

`guide_version`、`skill_version`、`kb_version`、`prompt_version`、`language_pair`、`slicing`、`notes` 非空。`model` 为 `{id, route, reasoning, unknown_fields}`；未知字段写 null 并列入 `unknown_fields`。`os_user` 模式下，若 `authorization.model_calls_authorized=true`，模型 id、路由、推理配置必须非空且 `unknown_fields` 为空。`session` 模式下只要求可见的 id 与 reasoning 非空；`route` 可 null 并列入 `unknown_fields`（允许 route/backend/provider_route），不要求不可观察的供应商细节。

### variants 与 candidates

- `variants` 至少两个，恰有一个 `role=baseline`；`mechanism` 只允许 `context`、`review`、`edit`、`voice_review`、`notes`，值为非空字符串。
- `candidates` 每项：`id`、`task_id`、`variant_id`、`path`、`sha256`、`status`（`ready|failed`）、`note`。失败候选必须 `path=null`、`sha256=null`，并保留在 `failures` 与结果中；不得静默删除。
- ready 候选必须是 `[{id,text}]` 有序数组，ID 精确覆盖 source 范围、无遗漏/重复/空段；脚本复用 `check-chapter.mjs` 校验结构。

### tasks

每项：`id`、`phase`（`draft|final|other`）、`candidate_ids`、`reviewers`、`expected_comparisons`、`dimensions`、`random_seed`、`anonymous=true`、`note`。`expected_comparisons` 必须等于 N(N−1)/2；`dimensions` 必须包含七维。一个候选只能属于一个任务。

### evaluation

- `phases` 固定为 `["chinese","bilingual"]`。
- `classifications` 必须包含 `error|possible_issue|valid_alternative|preference`；`severities` 包含 `Critical|Major|Minor`；`confidences` 包含 `high|medium|low`。
- `reviewers`：`id`、`kind=independent_evaluator`、`model`、`separate_model_from_generator`、`same_model_disclosure`、`limitations`。同模型或未知模型必须披露，不能声称独立模型评价。
- `comparison_policy.allow_tie=true`、`allow_insufficient_evidence=true`。
- `isolation.required=true`。`mode=os_user`（旧严格路径）要求 `source_hidden_in_chinese_pass`、`management_mapping_hidden`、`reviewers_isolated`、`network_isolated`、`git_history_hidden` 全为 true。`mode=session`（默认）要求前三项为 true；`network_isolated` 必须为 null（不得声称技术网络隔离），`git_history_hidden` 可为 true 或 null（流程声明）。

### execution（D08）

```json
{
  "models": [{ "id": "m1", "max_in_flight": 2 }],
  "global_max_in_flight": 4,
  "local_low_capability_models": false,
  "in_flight": [],
  "model_calls_authorized": false
}
```

`os_user` 模式保留旧硬约束：最多两个高级文学模型；每模型最多两个在途任务；全局最多四个。`session` 模式只要求至少一个模型、每模型/全局在途为正整数（服从实际账户/执行器限制），不为新任务设置 D08 人工上限。两种模式都禁止本地低能力模型；未授权时 `in_flight` 必须为空；在途任务 ID 不得重复；模型调用授权必须与 `authorization.model_calls_authorized` 一致。契约支持配置，但不能替代运行端的真实并发控制。

### budget 与 failures

`budget.model_calls` 在 `os_user` 模式为非负整数；`session` 模式可为 null（未知）。未授权模型调用时必须为 0（session 模式允许 null）。token/费用未知写 null，不估造、不补采。`failures` 每项 `id`、`stage`、`reason`、`evidence`（null 或非空字符串），保留生成失败、未完成或不可用原因。

## 3. 私有运行目录

```text
RUN_DIR/
  STATE.json
  00-management/                  # 评价者不可见
    experiment.snapshot.json
    source.snapshot.json
    identity-maps/<task>.json
    package-manifest.json
    stage1-reviews/<task>/<reviewer>.json
    unlocks/<task>/<reviewer>.json
  10-evaluation/<task>/01-chinese/
    metadata.json
    candidates.json
    task.md
    review-template.json
    COMPLETE
  10-evaluation/<task>/02-bilingual/   # 解锁后创建
  reports/                        # 评价者自己的可写目录
```

- stage-one `metadata.source_sha256=null`，包内不含原文；stage-two 才含源文与 source hash。
- 身份映射含随机种子、匿名编号↔候选 ID、候选哈希与展示顺序；不得进入评价目录或公开结果。
- `STATE.json` 记录 `experiment_sha256`、任务状态与包哈希；`status=incomplete` 的运行不得被打开或解盲。

### 匿名化

- 每个任务用独立随机种子（实验固定值或加密随机）生成 4 字符匿名编号；编号不编码管理组别或顺序。
- 展示顺序由种子确定性洗牌；同一任务的中文/双语阶段使用同一组编号与顺序。
- `package_sha256` 由任务、编号、顺序、候选哈希、段落 ID、源绑定和文件哈希规范计算；包文件被改动即失败。stage-two 的 `source.json` 也纳入文件哈希，防止原文包被替换。

## 4. finalize 输入

```json
{
  "schema_version": "reword-finalize-inputs/1.0",
  "experiment_id": "...",
  "created_at": "ISO-8601",
  "reviews": [{ "task_id": "...", "reviewer_id": "...", "path": "...", "sha256": "..." }],
  "isolation_evidence": [{ "task_id": "...", "reviewer_id": "...", "path": "...", "sha256": "..." }],
  "run_metrics": null,
  "changes": null,
  "notes": "..."
}
```

- `reviews` 必须精确覆盖每个任务的每个预注册评价者，不得缺、不得多、不得重复；报告哈希必须匹配。
- `os_user` 模式：`isolation_evidence` 必须覆盖同一组合；探针报告必须 `verdict=passed`、`identity_separation=true`、`network_isolated=true`，包含 `stage_read`、`stage_read_only`、`report_write`、`secret_source_denied`、`management_mapping_denied`、`git_history_denied`、`network_no_external_interface`；身份分离时还必须有 `parent_env_denied`。若实验授权真实模型调用，探针必须 `synthetic=false`。
- `session` 模式：`isolation_evidence` 可为空数组；`finalize` 输出 `verification.isolation.verdict=not_run`、`claim=not_claimed`，明确区分程序核验通过与技术隔离未验证。若提供探针，仍按上述严格规则校验，只证明实际 operator/fixture 探针范围，不证明真实模型会话；不得伪造 `passed`。
- `run_metrics` 可选：schema `reword-run-metrics/1.0`，每条调用记录 role/token/费用/耗时/状态；未知值写 null，脚本只汇总已知值并报告未知条数，不估算。
- `changes` 可选：schema `reword-change-metrics/1.0`，按任务/候选记录 `changed_paragraph_ids`、`unchanged_paragraph_ids`、`revision_benefits`、`residual_issues`、`new_defects`；未提供时结果中的改动、修订收益、未改段残留和新缺陷为 null/unknown，不作推断。

## 5. 解盲与结果

`finalize-experiment` 必须：

1. 校验 experiment/source 快照未变、所有报告完整冻结、解锁记录中的 `phase1_frozen_sha256` 与最终报告一致；stage-one 后改 phase1 必须失败。
2. 从种子复算匿名编号与展示顺序；确认映射一一对应、候选哈希与包哈希一致；否则不进入有效解盲。
3. 保留失败候选、失败任务、未知计量、评价者分歧、平局与证据不足；不隐藏差候选。
4. 生成公开安全的 `result.json`、`SUMMARY.md`、`verification.json`；完整映射、报告引用与路径仅写入 `private/unblinding-audit.json` 与 `private/provenance.json`。
5. 输出目录独占；先写临时目录，成功后才改名；中断不得留下可用结果或 `COMPLETE`。

`result.json` 至少包含：实验假设与固定条件（模型标识脱敏）、覆盖、每个任务每个候选的确认错误（Critical/Major/Minor）、疑似、合理替代、偏好、七维描述统计、跨评价者确认根因、全部两两比较、失败、自然可得的可选计量、改动（如提供）、限制与 unknown。不得输出单一加权总分或强制优胜者。

`SUMMARY.md` 面向负责人与研究分析，包含研究问题、覆盖、候选表、维度表中位数、比较表、失败、限制和待决策项；计量自然可得时作背景；不含身份映射、私有路径、评价者身份或完整证据。

## 6. CLI 与退出码

```sh
node skills/reword-experiment/scripts/prepare-experiment.mjs init WORKSPACE EXPERIMENT_JSON NEW_DIR
node skills/reword-experiment/scripts/prepare-experiment.mjs open-stage2 WORKSPACE EXPERIMENT_JSON RUN_DIR STAGE1_REVIEW_JSON
node skills/reword-experiment/scripts/finalize-experiment.mjs WORKSPACE EXPERIMENT_JSON RUN_DIR INPUTS_JSON NEW_OUTPUT_DIR
node skills/reword-experiment/scripts/isolation-probe.mjs [--actual ...] [--out FILE]
```

- prepare/finalize 退出码：0 成功；1 契约、授权、哈希、隔离或校验失败；2 参数/读取/运行时异常。
- `isolation-probe` 退出码：0 通过；1 探针失败（包括无法建立真实身份分离或网络隔离）；2 参数/读取异常。
- 工作区必须在 Git 检出目录之外；拒绝路径逃逸、符号链接、覆盖已有产物和不完整输出。

## 7. 授权与停止

- 工程实施授权不等于模型运行授权。`model_calls_authorized=false` 时不得进行模型 API 请求，脚本也不发起网络请求。
- 缺关键输入、授权不明、实际独立会话或禁读边界失效、严格模式探针失败、候选结构失败、实际资源异常或明示授权限制耗尽时 blocked，保留失败证据；不选择性排除、不伪造完成。
- 不修改正式生产指南、Translation Skill、main、已发布译文、网站或构建资产；不合并 PR、不发布。
- 实际模型、可见推理配置、执行端和任务范围由负责人集中批准，供应商不可观察路由如实记 unknown；明示专项限制保留，不要求普通任务单独预算或额度预检；本契约不硬编码厂商或模型。
- 模型评价与程序校验不等于专业人工审定、真实读者体验或统计显著结论。
