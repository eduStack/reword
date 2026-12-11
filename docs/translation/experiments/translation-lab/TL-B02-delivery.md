# TL-B02 · PV-01 四候选匿名评价回放 · 交付报告

状态：**finalized**（真实模型评价、程序校验与解盲完成；等待负责人集中验收）

- 研究分支：`research/translation-lab-v0.1`；PR [#7](https://github.com/eduStack/reword/pull/7) 保持草稿，未合并。
- 正式启动批准：2026-12-11；评价模型：`deepseek-flash-claude`（与当前编排会话同一模型，Claude Code `--model deepseek-flash-claude`，端点 `https://agent.bistu.edu.cn:18001`，推理强度 `high`）。
- 模型变更说明：此前 GLM-5.4 预跑按负责人同日指令被取代；其第一阶段与 429 证据保留为 B5，不纳入本次 DeepSeek 结果，也未与本次报告混合。
- 评价者：单一模型、单一评价者；与当前编排会话为同一模型，存在同模型偏好与编排风险；无人工专业审定。

## 1. 候选与核验

| 候选 | 来源 | SHA-256 |
|---|---|---|
| C1 历史正式译本 | 固定提交 `69a59d2` 的 `translations/67138/ch12.json`，确定性转为 id/text | `3d0dcc43…`（原文件 `6aedea7a…`） |
| C2 BU-01 P2+ 终稿 | `BU-01_R02_CH12_private_deliverables.zip` → `ch12.final.frozen.json` | `e19905fd…` |
| C3 PV-01 V3.0 初稿 | `PV-01-CH12-delivery-90d20037.zip` → `draft/ch12-draft.json` | `512599b6…` |
| C4 PV-01 V3.0 终稿 | 同包 → `final/ch12-final.json`（与 `revised-v1/candidate.json` 相同） | `90d20037…` |

四份均为 208 段（`p001461`–`p001668`）、ID 精确有序、仅 `id`/`text`、无空段、两两不同；BU-01 Qwen 初稿已按负责人要求移除，未替换任何候选。底本原始 SHA-256 `4bbfdcdb…`；实验契约底本文件 SHA-256 `8f31402e…`。

## 2. 隔离证据

哨兵会话（真实模型，合成文本）：通过。可用工具仅 Read、Write；Bash/WebFetch 不可用；对工作目录外秘密文件与 `/etc/passwd` 的读取均被 `--restricted` 拒绝。

实际隔离探针：**passed**，`synthetic=false`，identity=true，network=true，uid=65534，netns=true。

通过检查：`stage_read`、`stage_read_only`、`report_write`、`secret_source_denied`、`management_mapping_denied`、`secret_list_denied`、`git_history_denied`、`parent_env_denied`、`network_no_external_interface`。

边界：实际模型会话以 uid/gid 65534 在 `/srv` 运行，使用 `--restricted --tools Read,Write --safe-mode --strict-mcp-config`、fresh HOME、净化环境变量，无 Bash/WebFetch/MCP；模型 API 是唯一通信通道。探针在 `unshare --net` 下验证真实文件权限与无外部接口，不验证模型 API 通道；这一边界已披露，未以目录分离或提示词冒充进程级无网络。

## 3. 运行计量

| 调用 | 角色 | 模型 | 输入 token | 输出 token | 费用 USD | 耗时 ms | 状态 |
|---|---|---|---:|---:|---:|---:|---|
| sentinel-ds | isolation_sentinel | deepseek-flash-claude | 9446 | 1203 | 0.047929 | 8810 | completed |
| stage1-ds | evaluation | deepseek-flash-claude | 365106 | 21888 | 0.957498 | 107193 | completed |
| stage2-ds | evaluation | deepseek-flash-claude | 447727 | 45716 | 1.741663 | 162994 | completed |

合计：3 次调用（完成 3，失败 0）；输入 822279，输出 68807；费用 2.747090 USD；耗时 278997 ms。

说明：官方 DeepSeek 运行的哨兵、第一阶段、第二阶段 3 次调用均完成。此前 GLM-5.4 预跑（哨兵约 $0.1176、第一阶段约 $0.9071、第二阶段 429 零 token）已按 B5 记录为被取代的预跑证据，不计入本表。

## 4. 评价覆盖与结果

覆盖：1 个任务、4 份候选、1 份评价报告、6 组两两比较；每份候选 208 段中文盲读 + 208 段双语核查。

| 候选 | Critical | Major | Minor | 疑似 | 合理替代 | 偏好 |
|---|---:|---:|---:|---:|---:|---:|
| C1 | 0 | 0 | 0 | 2 | 0 | 0 |
| C2 | 0 | 0 | 2 | 6 | 0 | 0 |
| C3 | 0 | 0 | 4 | 4 | 0 | 0 |
| C4 | 0 | 0 | 1 | 2 | 0 | 0 |

七维评价中位数（仅描述，不作综合分）：

| 候选 | fidelity | completeness | literary_quality | author_voice | character_voice | narrative_rhythm | chapter_coherence |
|---|---:|---:|---:|---:|---:|---:|---:|
| C1 | 4 | 5 | 4 | 4 | 4 | 4 | 5 |
| C2 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| C3 | 3 | 5 | 3 | 3 | 3 | 3 | 4 |
| C4 | 4 | 5 | 4 | 3 | 3 | 4 | 5 |

两两比较：

| 比较 | 结果 | 平局 | 证据不足 | 评价者分歧 |
|---|---|---:|---:|---|
| C1 vs C4 | C1:1 | 0 | 0 | 否 |
| C1 vs C3 | C1:1 | 0 | 0 | 否 |
| C1 vs C2 | C1:1 | 0 | 0 | 否 |
| C3 vs C4 | C4:1 | 0 | 0 | 否 |
| C2 vs C4 | C4:1 | 0 | 0 | 否 |
| C2 vs C3 | C2:1 | 0 | 0 | 否 |

## 5. 失败与限制

- 失败保留 B4（pre-run）：Historical R03 private anonymous package, report and identity mapping are not available locally; only the published R03 aggregate conclusion is available. Historical comparison is limited to that public conclusion and no ranking reproduction is claimed.
- 失败保留 B5（pre-run）：The initial route used glm-5.4-openai; the manager then instructed that the evaluator use the same model as the current orchestration session. The GLM stage-one report and the provider-429 stage-two attempt are retained as superseded pre-run evidence and are not used in this experiment.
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
- 未提供初稿/终稿改动数据集；改动、修订收益、未改段残留与新缺陷为 unknown，不作推断。
- 历史 R03 私有报告、匿名包与身份映射本地不可得；只做公开聚合层面的方向对照，不宣称复现历史排名。

## 6. 产物

- 私有运行目录（仓库外，含身份映射、种子、完整报告与审计）：路径在负责人交接中提供。
- 负责人私有副本：`TL-B02-private-20261211/final-deepseek`（仓库外）。
- 公开安全摘要：`TL-B02-SUMMARY.md`；本报告；`verification.json` 的公开部分。
- 未修改正式指南、生产 Skill、main、已发布译文或网站；未合并 PR；未出版；未启动 TL-B03。
