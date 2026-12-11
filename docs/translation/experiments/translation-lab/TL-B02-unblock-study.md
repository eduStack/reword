# TL-B02 · 启动阻塞最小处置研究

状态：调查完成，**blocked 结论不变**；本次未修改代码、未调用文学评价模型、未启动 TL-B03、未放宽隔离要求。所有新结论均来自本地非模型检查与一次性可丢弃目录探针。

- 研究分支：`research/translation-lab-v0.1`
- 固定管理提交：`666ec3c5ff42bffea74cfee021aff7baff8733dc`
- 已验收工程提交：`119faf27485fb8d5f1a15546da9f825025552ca4`
- 前次阻断报告：`c7e6605` / `8018667`
- PR：[#7](https://github.com/eduStack/reword/pull/7)（保持草稿，未合并）

## 1. 仍未解除的阻断条件

| # | 条件 | 状态 | 实际证据 |
|---|---|---|---|
| 1 | 评价模型、推理强度、预算、运行批准 | **未解除，需负责人输入** | TL-B02 提示词与契约中模型/推理/预算仍为占位；实验预注册中 `model=null`、`model_calls_authorized=false`。现有 CLI 支持 `--model`、`--effort`、`--max-budget-usd`，但具体值必须由负责人指定。 |
| 2 | 真实隔离评价会话与模型通信 | **技术路径已找到，尚缺一次正向会话验证** | 见 §2–§3。/srv 无损探针通过；系统 CLI 2.0.75 与 root 拥有的 2.1.341 副本均能以 uid 65534 在 /srv 工作目录启动并解析 `--restricted` 等参数。尚未调用模型，因此“真实会话中 Bash/WebFetch 被移除、文件工具被限制在 cwd”只有文档依据，缺一次最小哨兵会话的正向/负向证据。 |
| 3 | 四份候选组合确认 | **未解除，需负责人确认** | PV-01 交付包只有 PV-01 初稿与终稿；BU-01 R03 历史评价使用历史译本/Qwen 初稿/P2+ 终稿三版本。四份候选按“R03 三版本 + PV-01 终稿”重建，未由单一包枚举。 |
| 4 | 历史 R03 私有报告/身份映射 | **不阻断新评价，只限制历史对照** | 本地 `evaluation` 目录为空；仅有公开 R03 结论（报告 SHA `8f3223c8…`、匿名包 SHA `f756d1e9…`）。新评价可独立进行，解盲后只能做聚合方向对照。 |
| 5 | run root 与评价者 cwd 位置 | **可解决，需布局调整** | Claude Code 启动时 realpath cwd；uid 65534 无法穿越用户主目录（0770），实测报 `EACCES: lstat <home 下的仓库检出目录>`。把 cwd 与 run root 放到 `/srv`（祖先 0755）即可，探针已验证。 |
| 6 | 评价者使用的 CLI 版本 | **可解决，需最小部署步骤** | 系统 `/usr/local/bin/claude` 为 2.0.75、root 所有、uid 65534 可执行；当前用户 CLI 为 2.1.341，位于用户主目录下不可穿越。将 2.1.341 原生二进制以 root 只读副本放到 `/srv/.../tools` 后，uid 65534 可执行并解析全部受限参数。 |

## 2. `/srv` 受控实验目录能否解决目录权限问题

**能。** 在 `/srv` 下创建一次性 fixture，复现计划中的权限结构：

- evaluator cwd `0755`；`stage/` `0555`（`task.md` `0444`，只读）；`reports/` 可写；`secret/` `0700`（源文、身份映射、Git 哨兵）。
- 以 root → uid/gid 65534（`setpriv --clear-groups`）+ `unshare --net` 运行现有 `isolation-probe.mjs --actual`：`verdict=passed`。
- 全部检查通过：阶段材料可读、写入被拒（EACCES）、报告目录可写、源文/身份映射/目录列表/Git 历史/父进程环境均 EACCES、无非 loopback 接口或路由。
- 负向控制（secret 可读）仍为 `failed`；探针未使用真实评价材料，真实包哈希未变。

结论：此前失败不是权限模型问题，而是用户主目录为 `0770`，uid 65534 无法穿越。**真实运行必须把 evaluator cwd、stage、reports 与 home 放在祖先目录可穿越的 `/srv` 工作区；management 目录放在 cwd 之外并保持 0700。**

## 3. 当前 Claude Code 环境能否实现真实评价会话隔离及获准模型通信

**能，但属于“工具级限制 + 仅模型 API 通道”，不是操作系统网络命名空间。** 需要负责人明确接受这一边界。

可用能力（均为现有能力，无新系统）：

- 系统 Claude Code 2.0.75（`/usr/local/bin/claude`，root 所有，uid 65534 可执行）。
- 当前 2.1.341 原生二进制可 root 只读复制到 `/srv`；已验证 uid 65534 在 `/srv` cwd 下运行 `--version` 与完整受限参数解析成功。
- `--restricted` 的内置语义（CLI 帮助原文）：移除 Bash、PowerShell 及其他执行代码的工具与 WebFetch（除非 `--tools` 明确点名）；忽略 user/project/local settings；配合 `--strict-mcp-config` 跳过 MCP；不启动插件语言服务器；把文件工具限制在工作目录（含 `--add-dir`）；拒绝 `bypassPermissions`。
- `--safe-mode` 关闭 CLAUDE.md、skills、已安装插件、hooks、MCP、自定义命令等定制。
- `--tools Read,Write` 进一步只保留读写工具；`--permission-mode acceptEdits`、`--permission-prompts none`；`--no-session-persistence` 可避免落盘会话。
- 以 uid 65534 运行、fresh HOME/XDG、`env -i` 只保留 PATH/HOME/LANG 与模型端点凭据；management 目录 0700 且在 cwd 外。模型没有 Bash/WebFetch，文件工具也被限制在 cwd，因此不能读取管理侧、身份映射、Git 历史或环境凭据。
- 可设置 `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`、`DISABLE_TELEMETRY`、`DISABLE_ERROR_REPORTING` 关闭非必要流量；2.0.75 CLI 中已确认存在这些变量。

限制与未验证项：

- 评价进程仍通过主机网络访问已批准的模型端点。`--restricted` 限制的是评价者可用的工具，而不是切断进程网络。若合同要求“进程级无外网”，现有方案不满足，需要管理侧中继（见 §5）。
- 真实会话中的工具拒绝与文件限制尚未正向验证；需要一次**不含私有文本**的最小哨兵会话（模型调用），在已批准预算内完成。
- 2.0.75 系统 CLI 对当前自定义端点的兼容性未验证；2.1.341 副本与当前 CLI 同版本，风险更低。
- 模型 ID、推理强度、预算仍未指定；本次未调用模型。
- 832 候选段的读写与 review.json 输出量较大；单会话可能触发自动压缩或需要分批写入，耗时与费用须在哨兵会话后实测，不能沿用历史估算。

## 4. 能否用现有能力或最小配置调整解决

**能，不需要新的沙箱平台、代理服务或调度系统。** 最小方案：

1. 建立 `/srv/reword-tl-b02/`：
   - `management/` `0700`（experiment、身份映射、源文快照、解锁记录；不在 evaluator cwd 内）
   - `evaluator/` `0755`（cwd；`stage/` `0555`，`reports/` 由评价者可写）
   - `home/` `0700`（uid 65534，fresh HOME/XDG）
   - `tools/claude-code/` root 只读（2.1.341 副本，或使用系统 2.0.75）
2. 将现有 `prepare-experiment.mjs` 生成的 stage-one/ stage-two 包放入 `evaluator/stage/`；management 侧运行校验与 `open-stage2`。
3. 以 uid 65534 从 `evaluator/` 启动：
   `claude --restricted --strict-mcp-config --mcp-config '{"mcpServers":{}}' --tools Read,Write --safe-mode --permission-mode acceptEdits --permission-prompts none --no-session-persistence --model <批准> --effort <批准> -p "<仅指向 stage/task.md 的短指令>"`
   环境仅保留 PATH/HOME/LANG、模型端点与凭据、必要的禁遥测变量。
4. 评价者只读 `stage/`、只写 `reports/`；中文阶段阶段包不含源文；`phase1` 冻结并由 management 校验后才 `open-stage2`。
5. 一次最小哨兵会话（无私有文本）验证：尝试读取 cwd 外路径、Bash、WebFetch 均被拒绝；读取 `stage/sentinel.txt`、写入 `reports/sentinel.txt` 成功。通过后才开始真实评价。
6. 评价结束后由 management 以 root/受控方式取回并冻结 `review.json`，运行 `validate-review.mjs` 与 `finalize-experiment.mjs`；评价者不再有写权限。

该方案只增加目录布局、CLI 参数和一次哨兵会话，不增加代码或服务。

## 5. 若现有方案不可行：最简单可验证的替代

按优先级：

1. **零工具会话（最简隔离，推荐作为替代 A）**：同一 CLI 使用 `--tools ""`（不提供任何工具），stage 包由 management 侧作为提示词内容传入，模型只返回 review JSON 文本；management 侧保存原始响应并写入 `reports/`。评价者没有任何文件或网络工具，只能看到 management 明确转交的当前阶段材料，完全符合“管理侧仅转交获准数据与模型响应”。代价是 832 段输出与上下文需分批，management 侧需负责拼接与校验；仍需一次哨兵会话验证工具为空。
2. **管理侧中继（替代 B，仅在要求进程级无外网时）**：评价进程放在无外网命名空间，management 侧通过独立模型会话转交当前阶段材料并取回响应。这会引入新的中继组件，超出“不建设代理服务”的当前限制，应单独授权。
3. 不建议引入容器/沙箱平台或复杂调度系统。

## 6. 需要负责人批准的事项

1. 指定评价模型真实 ID、推理强度、调用/费用/时间预算，并批准 TL-B02 运行。
2. 确认四份候选组合（建议：历史译本 + BU-01 Qwen 初稿 + BU-01 P2+ 终稿 + PV-01 终稿）。
3. 明确接受“工具级限制 + 仅模型 API 通道”的隔离边界；若要求进程级无外网，则批准替代 B 或指定其他机制。
4. 批准在 `/srv/reword-tl-b02` 建立受控运行目录，并允许将现有 2.1.341 CLI 以 root 只读副本放入 `tools/`（或确认使用系统 2.0.75）。
5. 批准一次不含私有文本的最小哨兵模型会话及小额预算；通过后才开始真实评价。
6. 如需要历史 R03 对照，提供私有 R03 报告/映射；不可得则记录缺失，不宣称复现排名。

本次未修改代码、未调用模型、未启动 TL-B03、未合并 PR、未出版。
