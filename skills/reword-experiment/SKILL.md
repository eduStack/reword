---
name: reword-experiment
description: Prepare, anonymize, isolate, validate and finalize Reword Translation Lab experiment batches in a private workspace outside Git, using frozen experiment contracts, two-stage anonymous packages, real permission-isolation evidence, programmatic unblinding and aggregate results. Use only for approved research batches; never for production translation, model capability comparison or publication.
---

# Reword 实验执行 Skill v0.1

状态：v0.1（TL-B01 工程交付），研究用途；配套 Guide V3.0、Translation Skill v0.4、Tuning Guide v0.3 与 Translation Lab v0.3。Skill 是执行指令及三个确定性辅助脚本，不是调度器、模型服务或实验平台。

## 权威与启动

- 先读取 `docs/translation/experiment-guide.md`、`docs/translation/experiments/translation-lab/decisions.md`、本批次任务契约（如 TL-B01/B02/B03）与 [实验契约](references/experiment-contract.md)。批次契约优先；冲突或授权不明时 blocked。
- 核验研究分支最新提交、负责人实施/运行授权、底本字节哈希、候选版本、模型/推理/预算配置与工作区。工作区必须在 Git 检出目录之外；不得覆盖他人未提交变更。
- 工程实施授权不等于模型运行授权。`model_calls_authorized=false` 时脚本不做模型 API 请求、不发外部网络请求；真实模型执行只能在后续获授权运行中由执行端完成。

## 三个核心脚本

```sh
# 1. 冻结输入并生成匿名中文阶段包
node skills/reword-experiment/scripts/prepare-experiment.mjs init WORKSPACE EXPERIMENT_JSON NEW_DIR

# 2. 中文冻结报告校验通过后开放双语阶段
node skills/reword-experiment/scripts/prepare-experiment.mjs open-stage2 WORKSPACE EXPERIMENT_JSON RUN_DIR STAGE1_REVIEW_JSON

# 3. 全部报告冻结、隔离证据通过后程序化解盲
node skills/reword-experiment/scripts/finalize-experiment.mjs WORKSPACE EXPERIMENT_JSON RUN_DIR INPUTS_JSON NEW_OUTPUT_DIR

# 非模型权限探针（合成 fixture 或真实运行目录）
node skills/reword-experiment/scripts/isolation-probe.mjs [--actual --stage DIR --secret DIR --source FILE --mapping FILE --reports DIR --git FILE]
```

- prepare/finalize 退出码：0 成功；1 契约/授权/哈希/隔离/校验失败；2 参数/读取/运行时异常。
- 只接受有 `COMPLETE` 的阶段包和完整冻结报告；中断、缺失或哈希变化不得冒充完成。
- 输出目录独占；失败保留证据，不自动重试覆盖旧稿。

## 运行目录

```text
RUN_DIR/
  STATE.json
  00-management/      # 身份映射、种子、源文快照、冻结 stage-one 报告、解锁记录；评价者不可见
  10-evaluation/<task>/01-chinese/
  10-evaluation/<task>/02-bilingual/   # 仅冻结校验后开放
  reports/            # 评价者可写目录
```

- stage-one 包不含原文、生成者、路径、元数据、历史评分或管理组名；只含匿名编号、候选中文、展示顺序、任务说明与模板。
- 同一任务使用同一组匿名编号与展示顺序；不同任务独立编号与顺序。
- 身份映射与随机种子留在管理侧；不得进入评价目录、公开结果或 Git。

## 阶段门禁

1. **中文阶段**：完整阅读并冻结 `phase1`；`validate-review.mjs --stage1` 校验覆盖、六维评分、冻结哈希、无原文证据、无严重度。失败不得开放 stage-two。
2. **双语阶段**：保留冻结 phase1；逐段覆盖、七维评价、全部 N(N−1)/2 比较、原文证据与译文锚点、分类/严重度规则。完整报告通过 `validate-review.mjs` 才能解盲。
3. **隔离门禁**：评价者必须使用独立 OS 身份/进程；阶段材料只读、报告目录可写、管理侧与源文不可见、共享仓库/Git 历史/连接器/其他会话/网络不能绕过。探针失败或缺失即 blocked；只分目录或提示词禁止不算隔离。
4. **解盲门禁**：全部任务/评价者报告齐全且哈希一致；解锁记录的 `phase1_frozen_sha256` 与最终报告一致；身份映射可由种子复算且一一对应；候选/包哈希一致。任一失败不得解盲。

## D08 模型与并发

- 契约支持最多两个高级文学模型；每模型最多两个在途任务；全局最多四个；禁止本地低能力模型。
- 未授权模型调用时 `in_flight` 必须为空，`budget.model_calls=0`；脚本只校验配置，不执行并发控制。
- 若运行端不能可靠执行并发上限、模型身份或阶段权限切换，不得启用真实运行；记录具体差距。
- 不硬编码厂商、路由或推理档；具体配置由负责人在运行启动时指定并冻结。合成测试不得声称真实模型会话或成本计量已验证。

## 输出

`finalize-experiment` 生成：

- `result.json`：解盲后的组别、覆盖、确认错误、七维描述统计、完整比较、失败、成本、改动（如提供）、限制与 unknown；不含映射或私有路径；不使用单一加权总分。
- `SUMMARY.md`：研究问题、核心对比表、证据、成本、失败、限制与待负责人决策；公开安全。
- `verification.json`：契约、隔离探针、报告覆盖与解盲校验摘要。
- `private/unblinding-audit.json`、`private/provenance.json`：完整映射、报告引用、路径与运行来源；默认不上传。
- `COMPLETE`：仅在全部写入成功后出现。

## 禁止事项

- 不修改正式 Guide、Translation Skill、main、已发布译文、作品、网站或构建资产；不合并 PR、不发布。
- 不读取 PV-01 私有历史译稿、身份映射或完整评审，除非后续批次明确授权并完成合法性与权限核验。
- 不按评价结果偷偷重译、选择性排除差候选、打补丁或隐藏失败。
- 不把合成测试当真实模型隔离、能力比较、成本计量或专业审定。
- 不自动启动 TL-B02/TL-B03 或任何后续批次；完成本批次后停止，等待负责人集中验收。

详细 schema、字段规则、失败条件与 TL-B02 前置条件见 [实验契约](references/experiment-contract.md)。
