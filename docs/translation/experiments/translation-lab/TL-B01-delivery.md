# TL-B01 · Translation Lab 最小工程实施交付记录

状态：ready_for_review（工程交付完成，等待负责人集中验收；未启动 TL-B02/TL-B03，未调用文学模型，未合并 PR）。

- 研究分支：`research/translation-lab-v0.1`
- PR：[#7](https://github.com/eduStack/reword/pull/7)（保持草稿，未合并）
- 固定研究提交：`c46cc2ac20f02d1d07204ffb2bb996275ca7841a`
- 生产基线：`main` `08052d8178441f6c06a4c1c1c6e0676ce82504fc`（Guide V3.0 / Translation Skill v0.4 / Tuning v0.3）
- 工程实施提交：`e843c68`（本记录随后单独提交，记录该实施提交）
- 授权范围：仅 TL-B01 最小工程实施、合成数据测试、实际隔离能力核验；未授权 TL-B02/TL-B03、真实翻译或评价、模型 API 调用、正式规范/生产/网站修改、PR 合并或发布。

## 1. 交付内容

| 路径 | 用途 |
|---|---|
| `skills/reword-evaluation/SKILL.md` | 独立匿名评价执行指令 |
| `skills/reword-evaluation/references/evaluation-contract.md` | review.json、阶段冻结、证据与校验契约 |
| `skills/reword-evaluation/scripts/validate-review.mjs` | 严格校验中文冻结记录、双语覆盖、证据锚点、分类、七维评价与全部比较 |
| `skills/reword-experiment/SKILL.md` | 本地实验执行、匿名化、阶段解锁、解盲与汇总指令 |
| `skills/reword-experiment/references/experiment-contract.md` | experiment/review/result/SUMMARY 契约、目录、隔离、D08 与停止规则 |
| `skills/reword-experiment/scripts/prepare-experiment.mjs` | 冻结输入、生成 stage-one 匿名包、随机编号与身份映射、stage-two 解锁 |
| `skills/reword-experiment/scripts/finalize-experiment.mjs` | 校验全部报告/解锁/隔离证据，程序化解盲与统计，生成 result/SUMMARY/私有审计 |
| `skills/reword-experiment/scripts/isolation-probe.mjs` | 非模型权限探针；合成 fixture 与真实目录两种模式 |
| `skills/reword-experiment/scripts/test-fixtures.mjs` | 合成测试 fixture |
| `skills/reword-evaluation/scripts/validate-review.test.mjs` | 契约与负例测试 |
| `skills/reword-experiment/scripts/experiment.test.mjs` | 2/4 候选端到端、失败保留、计量、隔离阻断、覆盖/中断/CLI 测试 |
| `skills/reword-experiment/scripts/isolation-probe.test.mjs` | 真实身份分离、真实目录权限、负向控制测试 |
| `docs/translation/experiments/translation-lab/TL-B01-isolation-evidence.json` | 脱敏隔离探针证据 |
| `docs/translation/experiments/translation-lab/TL-B01-synthetic-example/` | experiment/review/result/SUMMARY 四文件合成示例（非实验结论） |

未修改 `skills/reword-translation/`、`docs/translation-guide.md`、`docs/translation/tuning-guide.md`、`main`、作品、已发布译文、网站或构建资产。新增脚本复用 Node.js 18+ 内置模块及现有 `check-chapter.mjs` / `work-status.mjs` 的确定性校验与哈希工具，未引入数据库、Web 平台、第三方依赖或模型调用。

## 2. 实际执行与测试

环境：Linux，Node.js v22.22.0。以下均为实际执行结果，不是设计声明。

```sh
node --check skills/reword-evaluation/scripts/validate-review.mjs
node --check skills/reword-experiment/scripts/prepare-experiment.mjs
node --check skills/reword-experiment/scripts/finalize-experiment.mjs
node --check skills/reword-experiment/scripts/isolation-probe.mjs
# 全部通过

node --test skills/reword-evaluation/scripts/*.test.mjs skills/reword-experiment/scripts/*.test.mjs
# 27 tests: 26 pass, 0 fail, 1 skipped
# 跳过项：非 root 同身份探针；本机可执行真实身份分离，因此该分支不适用

node --test skills/reword-translation/scripts/*.test.mjs
# 67 tests: 67 pass, 0 fail
```

覆盖的验收点：

1. 2 候选初稿与 4 候选终稿、两个任务、两位评价者、全部 N(N−1)/2 比较；匿名映射可由种子复算，统计复算通过。
2. 拒绝漏段、重复/错序/空段、底本/候选/报告哈希变化、缺失/重复比较、非法锚点、非法类别/严重度、重复根因、包文件篡改。
3. 中文记录未冻结、中文阶段出现原文证据/严重度、stage-two 未解锁、映射缺失、phase1 冻结后改动、失败/缺失探针均不得解盲。
4. 多评价者分歧、平局、证据不足、失败候选、未知计量均保留；不产生单一加权总分或强制优胜者。
5. 路径逃逸、符号链接、覆盖、中断/不完整运行、旧输出不被覆盖、临时目录不留下带 `COMPLETE` 的可用产物；退出码符合契约。
6. D08：拒绝第三个模型、每模型第三个在途任务、全局超过四个、未授权在途调用、本地低能力模型；未授权时无模型/网络调用。
7. 现有生产脚本 67 项测试全过；`skills/reword-translation/` 与生产基线差异为零（见 §4）。

## 3. 实际隔离证据

探针以真实 OS 身份分离（orchestrator root → evaluator uid/gid 65534，`setpriv --clear-groups`）和独立网络命名空间（`unshare --net --fork`）运行；不是仅写提示词或分目录。脱敏报告见 [TL-B01-isolation-evidence.json](TL-B01-isolation-evidence.json)。

| 检查 | 结果 |
|---|---|
| 阶段材料可读 | 通过 |
| 阶段材料只读（写入被拒） | 通过（EACCES） |
| 报告目录可写 | 通过 |
| 源文快照不可读 | 通过（EACCES） |
| 身份映射不可读/不可列目录 | 通过（EACCES） |
| Git 历史文件不可读 | 通过（EACCES） |
| 父进程环境不可读 | 通过（EACCES） |
| 网络命名空间无非 loopback 接口/路由 | 通过 |
| 负向控制：secret 目录变为可读 | 探针 verdict=failed，相关检查为 false；不得解盲 |

隔离证据的边界：本地 shell 探针证明文件系统和网络权限，不证明真实模型会话、连接器、评价者运行时或认知阅读；这些只能在后续获授权运行中验证。同身份回退会被明确标记为未验证，绝不冒充通过。

## 4. 生产基线核对

```sh
git diff --stat 08052d8178441f6c06a4c1c1c6e0676ce82504fc e843c68 -- skills/reword-translation docs/translation-guide.md docs/translation/tuning-guide.md
# 无差异（仅新增 TL-B01 文件）
```

未修改正式生产指南、Translation Skill、Tuning Guide、作品、已发布译文、网站、构建或发布配置；未合并 PR。

## 5. 已知限制与风险

1. `validate-review` 只验证声明、覆盖、锚点、哈希、分类与比较组合，不能证明评价者真的逐段阅读、语义判断正确或达到专业审定。
2. 未启动真实模型会话；合成数据与本地探针不能证明模型隔离、实际模型独立性、调用并发控制或成本计量。
3. 同模型评价仍可能带偏好；报告必须披露同模型/未知模型限制，不能声称独立模型评价。
4. 公开结果已做基础脱敏（模型标识、身份映射、路径、评价者 ID、种子、匿名编号不进入公开文件），但仍需负责人在同步前按版权、隐私、凭据和映射规则复核。
5. 探针证据由管理侧提供；`finalize` 校验其结构与硬检查，不能证明报告未被伪造。真实运行须由负责人核验执行端与权限。
6. 单章、单模型、单次生成、评价主观性与无可靠真值限制外推；不声称召回率、统计显著或真实读者体验。
7. 未实现数据库、Web 平台、自动评分、重型编排或模型路由；这些不在 TL-B01 范围。

## 6. TL-B02 启动条件

TL-B02（PV-01 历史匿名评价回放）须另行批准，且至少满足：

1. 负责人明确批准 TL-B02 范围、预算、评价模型/执行端与私有工作区。
2. 实际核验 PV-01 私有包存在、合法、文件哈希、候选数量/范围、权限与身份映射；缺失关键材料则 blocked，不重新翻译。
3. 固定底本/版本/知识库/校准与评价配置；明确同模型或独立评价模型的限制。
4. 先跑中文盲读冻结与 stage-two 解锁，再完成双语核查与全部预定比较；历史评价不是真值，不要求新评价与历史排名一致。
5. 使用本交付的隔离探针在真实运行目录上取得通过证据；失败则不得解盲。
6. 不自动进入 TL-B03；TL-B03 仍需独立批准模型、预算、章节与运行范围。

## 7. 停止状态

TL-B01 工程交付完成，状态 ready_for_review。未启动 TL-B02/TL-B03，未调用文学模型，未修改正式规范或生产资产，未合并 PR，未发布。等待负责人集中验收；验收前不自动执行任何后续工作。
