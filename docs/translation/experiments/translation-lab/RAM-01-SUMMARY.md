# RAM-01 · R01–R05 研究协作与资产管理最小实施摘要

日期：2026-12-11（UTC）
状态：**delivered / awaiting centralized review**（服务器侧最小实施与只读验证已完成；等待负责人集中评审）
任务类型：Analysis / 资产管理落地（非翻译或评价实验）
固定契约：`collaboration-asset-protocol-v1.0.md` §7 @ `0163f988a62cc5e8bb7abcfcab9280cb071bac09`
同步基线：研究分支 `research/translation-lab-v0.1` @ `0f5dc9d305822fb445891448ed1e9397e9afef92`（并发管理提交仅新增四类会话与检查点规范，明确不改变 R01–R05、RAM-01 或 R06 排除项）
执行侧声明：本摘要由 T3 执行侧生成，程序校验与哈希核验不冒充管理侧独立评审或负责人批次验收。

## 1. R01–R05 分项实施状态

| 项目 | 状态 | 实际落地范围 |
|---|---|---|
| R01 职责及权威边界 | `implemented` | 按 ChatGPT（管理）/ GitHub（控制平面）/ T3（执行）/ Research Server（数据平面）边界执行；仅新增本摘要，未修改 `main`、正式 Guide/Skill、已发布译文、既有冻结资产、实验验收状态或 `docs/reword-status.md`（M 角色入口留待集中评审更新）；未合并 PR #7。 |
| R02 持久化研究资产根 | `implemented` | 只读盘点后，在现有持久化根卷（ext4）的私有工作区父目录下建立最小逻辑根 `reword-data`（目录 `0700`、文件 `0600`），独立于 Git 代码仓库与临时 worktree。仅按实际需求建立 `registry/`、`scripts/`、`research/`，未预建空分类目录；历史资产全部原地引用，未移动、删除或全量迁移。物理路径映射仅保存在服务器私有 `roots.local.json`。 |
| R03 最小资产登记 | `implemented` | 采用零依赖 Node 辅助脚本（仅写 `reword-data`，临时文件 + `rename` 原子写入）与 JSON manifest + JSON/JSONL 可重建索引。登记 13 项资产（9 项 `registered`、2 项 `partial`、2 项 `observed`），共 737 个登记文件条目；全部可读非凭据文件 SHA-256 复算通过，0 哈希漂移、0 必需文件缺失。凭据类文件按文件名守卫豁免读取。`registered` 仅表示登记范围内字节与引用已核验，不等于批次验收。 |
| R04 GitHub 最小交付 | `implemented` | 用合成夹具验证未来新批次默认仅交付 `TL-Bxx.md` + `TL-Bxx-SUMMARY.md`（含 `asset_id`、manifest 版本/摘要哈希、归档与同步状态）可用，无需默认公开 `result.json`；历史批次已批准的公开契约未追溯改动。本次仅向研究分支新增本摘要。 |
| R05 按需证据查询 | `implemented` | 对 3 个真实已完成历史批次（TL-B03、TL-B04、TL-B02）执行只读确定性查询：从原始冻结报告与计量文件重算样本、候选、错误计数、七维中位数、两两比较及 token/费用/耗时，并核对关键锚点与 GitHub 公开副本，全部一致；未发起任何模型调用或网络评价。另完成独立入口检查（仅凭持久化根、私有映射与固定提交在新进程中重建索引并解析全部必需文件）。 |
| R06 数据保护/灾备 | `not_tested`（明确排除） | 未新增备份、备份调度、灾备或恢复演练。服务器作为唯一逻辑权威仍存在单点原始资产丢失风险，不能宣称已安全备份或可灾备恢复。独立入口检查仅为逻辑查询验证，不是恢复演练。 |

## 2. 实际登记资产范围

| asset_id | run_id | state | 文件核验 | 范围与缺口说明 |
|---|---|---|---:|---|
| `exp:TL-B03-GE-CH08` | `TL-B03-GE-CH08-run1` | `registered` | 220/220 | Work 1400 第 8 章 `p000392`–`p000497`（106 段，0-based 段号）；S/T 初稿 + A–E 终稿；2 份匿名评价、2 份真实 OS 探针、21 次调用计量完整。工作区 `experiment.json` 保留 init 时 `prepared` 字段，finalized 以 `final/result.json` + `final/COMPLETE` 为证。 |
| `exp:TL-B04-GE-CH09` | `TL-B04-GE-CH09-run1` | `registered` | 206 通过 + 2 探针哨兵豁免 | Work 1400 第 9 章 `p000498`–`p000571`（74 段）；S/T 初稿 + A/B/C 终稿；E05 分析与 E04 候选/裁决、失败 phase1 报告、改动审计齐备；私有 `PRIVATE-MANIFEST.md` 37/37 哈希匹配。 |
| `exp:TL-B02-PV01-REPLAY` | `TL-B02-PV01-REPLAY-deepseek` | `registered` | 40/40 | Work 67138 第 12 章 208 段 × 4 候选、6 组比较；3 次正式调用计量完整。缺口：改动数据集未提供（按契约记 unknown）；B4 历史 R03 私有报告不可得；家庭私有副本缺 `pv01-draft.json`，已在隔离运行目录核验同一哈希。 |
| `exp:TL-B02-PV01-REPLAY-glm-attempt` | `TL-B02-PV01-REPLAY-glm-attempt` | `partial` | 8/8 | GLM 预跑 stage2 因提供方 429 中止，被 DeepSeek 正式运行取代；仅作失败/取代证据保留，未混入正式计量。 |
| `exp:PV-01-67138-CH12` | `PV-01-67138-CH12-v1` | `registered` | 22/22 | Work 67138 第 12 章 208 段，Guide V3.0 验证；复用并核对既有 `manifest.json` 及交付包哈希。验收状态仍为 `revised`（待负责人验收）；同 uid 目录隔离而非 POSIX uid 隔离；费用 unknown。 |
| `exp:BU-01-67138-CH12` | `BU-01-R02-CH12` | `partial` | 15 通过 + 1 凭据豁免 | Work 67138 第 12 章 R02 初稿/终稿/P2 KB/审校与回归记录；R03 三版本匿名评价未放行；delegate 侧 token 计量不可得（unknown）。 |
| `prod:1400` | `PROD-1400-publish-0e6ea06` | `registered` | 136/136 | 《远大前程》已上线全书 3899 段、KB、简注、复审报告、生产记录及未入库章节切片；`original.json` Git blob 与底本哈希一致。无独立会话审校；TL-B03/B04 实验稿未并入生产。 |
| `prod:67138` | `PROD-67138-publish-25b2800` | `registered` | 52/52 | 《太阳照常升起》已上线全书 3316 段、KB、简注、独立复审报告及生产记录；`original.json` Git blob 与底本哈希一致。 |
| `prod:64317` | `PROD-64317-publish` | `registered` | 12/12 | 《了不起的盖茨比》已上线译文与用户五阶段流水线源文件入口；15 段流水线漏切以旧译补齐的记录保留在 `notes.md`。 |
| `src:pg-downloads` | `catalog-fetch-2026-12-08` | `registered` | 12/12 | 3 部已译作品的 PG 原始下载缓存全量哈希核验；其余 73 个缓存目录仅概要观察。 |
| `exp:TL-B01` | `TL-B01-engineering-119faf2` | `registered` | 11/11 | 工程脚本、评价/实验 Skill 与合成示例（Git 固定提交引用），无真实模型私有运行目录。 |
| `archive:t3-attachments` | `t3-attachments-observed` | `observed` | 7/7 | 7 个交付/冻结附件概要登记（含 1 个未署名 Markdown 附件）；非权威源。 |
| `env:git-worktrees` | `worktree-inventory-ram01` | `observed` | 2/2 | 7 个 Git worktree 元数据观察；其中一个临时 worktree 存在前序会话遗留的暂存改动，未触碰。 |

索引重建一致性：从 13 份 manifest 重新生成的资产 ID 与 manifest SHA-256 和当前索引完全一致。

## 3. 只读证据查询验证结果（零模型调用）

查询前先复算全部登记文件哈希与契约交叉引用（`run/STATE.json`、`experiment.json` 候选哈希、`finalize-inputs.json`、`PRIVATE-MANIFEST.md`），全部通过；随后从原始 `review.json` 与 `run-metrics.json` 独立重算，与 `final/result.json` 逐项比对。

| query_id | 资产 | 样本与候选 | 重算指标（与冻结结果比对） | 锚点与公开副本核对 |
|---|---|---|---|---|
| `RAM-Q01-TL-B03` | `exp:TL-B03-GE-CH08` | 106 段；7 份候选；212 + 530 候选段；1 + 10 组比较 | 全部候选 Critical/Major/Minor、疑似/替代/偏好、七维中位数、两两比较 100% 一致。21/21 次调用：输入 16,978,485 / 输出 1,325,804 tokens（含缓存读取；未知 0）、USD 47.650901、调用累计 5,776,913 ms（非墙钟）。 | `p000487`（章首 "by jerks"）：T/B 保留增义 Minor，A 修复；`p000479`（"weeks of the year"）：B/C 保留周数误译 Minor，A 修复。`decisions.md` 遗留核对项：私有 `result.json` 与 `metrics/changes.json` 确定性改动均为 A=16、B=16、C=12、D=16、E=10（与交付 §7 表一致；交付 §5 正文“A 改 20 段”为文字笔误）；公开 `TL-B03-result-public.json` 的 `changes=null` 系公开副本置空，私有数据完整，costs 与 verification 和私有完全一致。 |
| `RAM-Q02-TL-B04` | `exp:TL-B04-GE-CH09` | 74 段；5 份候选；148 + 222 候选段；1 + 3 组比较 | 全部错误计数、七维中位数、两两比较 100% 一致。16 次调用（15 次已知 token，1 次失败尝试 token 组件 unknown）：已知输入 6,201,805 / 输出 869,524 tokens、USD 29.464028、调用累计 3,901,567 ms（墙钟约 69 分钟见原交付）。 | `p000557`：B 确定性 diff 改 10 段，编辑日志记 9 段，漏记 `p000557` 一字改动（与 `metrics/change-audit.json` 一致，未补造日志）；`p000569`：B 保留 1 处 Minor 语义反转。公开 `TL-B04-result-public.json` 与私有 `final/result.json` 逐字节相同。 |
| `RAM-Q03-TL-B02` | `exp:TL-B02-PV01-REPLAY` | 208 段；4 份候选；832 候选段；6 组比较 | 全部错误计数、七维中位数、两两比较 100% 一致。3/3 次调用：输入 822,279 / 输出 68,807 tokens、USD 2.74709、调用累计 278,997 ms。 | `p001506` 四候选文本与冻结哈希一致；公开 `TL-B02-result.json` 与私有逐字节相同（`changes` 原本即为 null）。 |

口径说明：Reword 段号 `pNNNNNN` 为 `original.json.paragraphs` 的 **0-based 数组下标**（生产 `check-chapter.mjs` 与实验 `validate-review.mjs` 一致），查询已按同一口径核对源文锚点。

## 4. 完整资产引用（脱敏）

- manifest schema：`reword-asset-manifest/1.0`；index schema：`reword-asset-index/1.0`；query record schema：`reword-derived-query/1.0`。
- 登记时间：2026-12-11（UTC）；索引 SHA-256：`6049daa08ccaba4875ef6c6ae2e1cb8f3936f869f49173ddb58931b16a9138e0`。
- 验证证据项：`verify-report.json`（13/13 资产 `ok=true`）、`RAM-Q01-TL-B03.json`、`RAM-Q02-TL-B04.json`、`RAM-Q03-TL-B02.json`、`independent-entry-check.json`、`delivery-format-check.json`（完整原件与私有盘点留服务器，不进入 GitHub）。

| asset_id | manifest_sha256（服务器私有清单摘要） |
|---|---|
| `exp:TL-B03-GE-CH08` | `29de1e51d35b67f659b8e290815f943653e34c13b3ea1357dd3b308f95c38474` |
| `exp:TL-B04-GE-CH09` | `da8c6abc30d10a0fd79ce68f5cf6f362b5fe657a4fb4c5b12fe0778bcfc99b67` |
| `exp:TL-B02-PV01-REPLAY` | `3c92d7b7ef0595f962b48b1a763a322da77b9f5f4d402ca9c55e38080c8f852f` |
| `exp:TL-B02-PV01-REPLAY-glm-attempt` | `4524f60fe9bf8c41ac798507bc680ff827d9c8e09f3d5ad112fa05f8ca487908` |
| `exp:PV-01-67138-CH12` | `82b7441b55ad2ae69588485856f1ac6e393ad8c682f5c6bf89c283c058fe7ed8` |
| `exp:BU-01-67138-CH12` | `89f9f66e5a9fb8b7b67da6a99544434da9b02f329ee550c20979b3a44571909a` |
| `prod:1400` | `2148e44b7eaf888d6bf3721d313537e6b75548e1fa9b30ff95d0851d040365e1` |
| `prod:67138` | `c022f5ff7958d5860a367678c79cc335e39a64ac626dcf0049f56138d3078e5c` |
| `prod:64317` | `fffe022243c41bb4841ae292002b23c315744dd2391ae6e3293d26f2747b7977` |
| `src:pg-downloads` | `b25e55c8674f9fa3507541b752bcfb5a5dab001037cdf7a5a52f6fc70feeeded` |
| `exp:TL-B01` | `077e7cf32752705017206a6c9627af0c977a5e79b805087e121672bcff0b52e5` |
| `archive:t3-attachments` | `b7ac932c6acc36cc2cbbec3f86494d45b15de4cf09b3ebfee42e4983292072b2` |
| `env:git-worktrees` | `97f17345918d5017f2feef8decc8f83c17a1912f2f4cf85ddbe4e5f7ca609968` |

## 5. 既有限制、剩余问题与下一批适用性

1. **R06 未覆盖**：无备份与灾备能力，原始私有资产仍存在单点丢失风险；历史实验的冻结与权限隔离措施保持不变。
2. **历史数据缺口不补造**：PV-01 费用、BU-01 delegate token、TL-B02 改动数据集与 B4 R03 私有报告、TL-B04 单次失败评价 token 分量、日常生产集中计量仍为 unknown/缺失。
3. **临时路径与并发工作区**：TL-B02/TL-B04 的私有 `provenance.json` 含临时 worktree 路径，恢复代码须使用 Git 固定提交；一个 `/tmp` 研究 worktree 留有前序会话未提交的暂存改动，未由本任务处置。
4. **受限材料未越权访问**：root-only 管理目录与凭据文件未读取；登记不给任何匿名评价会话新增访问 registry、身份映射或历史报告的能力。
5. **是否可用于下一批任务**：**可用于下一批经批准任务的资产解析、原地登记、只读证据查询与“契约 + SUMMARY”最小交付**。新任务归档按 `reword-data` 约定执行；历史资产继续按实际使用逐步纳管。本实施不自动授予任何新翻译/评价实验、生产变更、PR 合并或发布权限。

## 6. 交付状态与待负责人决策

- 服务器归档：已在约定范围内实际核验（13 项资产 manifest + 索引 + 3 份查询记录 + 独立入口与交付形式检查 + 完整私有盘点）；历史计量与未授权资产缺口如上，不宣称全量历史迁移完成。
- GitHub 同步：仅新增 `docs/translation/experiments/translation-lab/RAM-01-SUMMARY.md` 至 `research/translation-lab-v0.1`；实际提交 SHA 以 Git 推送返回与远端核验为准（不在本文件内硬编码自引用）。
- 待负责人决策：
  1. 集中评审 RAM-01 实施结果，并由 M 角色按需更新 `docs/reword-status.md` 中 RAM-01 状态。
  2. TL-B04 研究评审、PV-01 验收与后续 P00/P04/P05 等批次授权仍按原流程另行决定。
  3. 是否以及何时启动 R06 专项数据保护，留待负责人另行决定。
