# 运行与章节记录（最小模板）

可在一个私有工作目录按作品组织，不规定额外数据库、固定文件数量或公开提交。下面是字段清单，可与已有 manifest、章级记录及审校报告合并；未知填 null/unknown，不使用空列表冒充已检查。

## 作品记录（一次建档，增量更新）

- work_id、书目、原语/目标语、版权依据及维护者选题/底本批准。
- source_path、source_commit、source_sha256、段落总数、章界、特殊结构、已研究范围/缺口。
- guide_commit/version、skill_commit/version、KB 版本和确认条目、风格样本 ID 及人工确认记录。
- model_id、可得参数、prompt_version、执行工作区及授权范围；不记录密钥/私有端点。
- KB 条目：entry_id、type、source_ids、evidence、scope、status（proposed/confirmed/rejected/superseded）、version。人物声音含语域和知情范围；专名/母题含允许变体及条件；外部考证注明来源。
- 校准样本：sample_id、原文 ID、文学功能、候选中文与版本、比较及被否决表达、最终锚点、写回规则 ID/范围、待决问题、实际批准角色/日期/版本（同一作品启动授权另记底本、模型方案、生产范围、章级接受及 Minor 规则）。另存半页风格声明、原译对照及规则清单的引用与明确接受记录，未批准标 proposed；生产初译停在硬停点。
- 语言指纹若采用量化证据，记录底本哈希、样本范围、统计方法/脚本版本及可比依据。诊断参考仅可使用已接受且风格版本及场景可比的同底本范围，保存范围/稿件哈希/确认状态；无参考如实记录。

## 章节记录（每章一份，可引用现有文件）

- 章节、first_id、last_id、切片范围和状态、实际加载的 KB/上下文版本、明确输入文件/哈希引用、可读及实际加载记录、前文状态；如获准 U01 试行，记录场景/提示引用、范围与配置，未启用不伪造。
- chunk 输出引用及校验结果；章初稿文件/哈希；独立审校报告文件/哈希、两方模型/实际独立会话与指定材料边界、冻结角色报告引用、中文及双语实际覆盖、最终编辑模型/角色。
- 独立审校分批时记录实际覆盖、发现文件及失败缺口；保持一份汇总报告，不增设批次人工门禁。
- 文本诊断：工具版本、底本/候选哈希、范围、参考及观察表版本（如有）、输出引用、异常处置或限制；同类合理差异可合并记，诊断不等于已接受。前一两章可选抽读，记录实际反馈。
- 裁决/补丁与原稿/修订稿引用、每项回归证据及状态；按 ID 的实际变动与裁决/补丁/回归覆盖核对、编辑新增发现与来源（保留冻结审校原件）、不一致及补充证据；无修改则写明原因。可重复缺陷另记已检索范围、同类命中 ID、逐处裁决与回归范围。
- 整章最终稿/哈希、结构及格式检查实际结果、内容与文学性/声音/跨章核验、未决问题及严重度、Minor 残留理由和接受授权。
- chapter_status: pending / translated / reviewed / revised / unchanged / accepted / blocked。只有必要门禁满足才能 accepted；其他不确定情况保留实际状态。
- 新知识提案及确认结果；值得调优的问题引用（不强制每章新增）。
- 实际分角色模型、限制（自然取得的 token/费用/耗时/交接数可选，不补采或核算）、执行者及接受人；获准生产研究可复用上述记录及实际失败/人工介入、私有 asset_id/run_id 和 manifest 引用，不为研究额外生成必填报告。

恢复：会话切换、压缩或上下文丢失后核对固定版本与目标 ID，重新加载已确认 KB、样本及必要前文；仅复用适用的有效状态；源字节、章界、KB/规则或稿件变动导致旧验收失效则重开影响范围，保留旧合格稿。切片/章节状态不得根据文件存在自动推定。全书接受及发布另有维护者确认，禁止从章级记录直接生成正式发布。

## manifest 与恢复工具

manifest.json 置于独立私有工作区根目录，作为已有证据的索引，不替代上面的作品及章级记录。Agent 按真实状态更新；无需另建数据库或人工批准节点。初始示例（占位值非有效哈希、非实际记录）：

```json
{
  "work_id": "example",
  "source_sha256": "<source SHA-256>",
  "versions": {
    "guide_commit": "<fixed commit>",
    "skill_commit": "<fixed commit>",
    "kb_version": "<confirmed version>",
    "prompt_version": "<fixed version>",
    "model_id": null
  },
  "inputs": [
    {"role": "guide", "path": "guide.md", "sha256": "<SHA-256>"},
    {"role": "skill", "path": "skill.md", "sha256": "<SHA-256>"},
    {"role": "kb", "path": "confirmed-kb.json", "sha256": "<SHA-256>"},
    {"role": "prompt", "path": "prompt.md", "sha256": "<SHA-256>"}
  ],
  "chapters": [
    {"id": "01", "first_id": "p000000", "last_id": "p000002", "status": "pending"}
  ]
}
```

- 输入文件引用使用工作区内相对路径及实际文件字节 SHA-256；至少 guide、skill、kb、prompt 四种 role，可列多项。版本填写实际固定值；model_id 未知可为 null。固定规范及 KB 的本地副本必须与实际采用版本一致，不伪造哈希。
- 章范围按确认顺序列出，不重叠，允许经授权的非全书范围；该索引不自动推断章界或全书覆盖。pending 可无记录；已有切片检查点则引用 record。
- 章级非 pending 状态（以及有 record 的 pending）保存当时 versions 的完整五字段副本、record={path,sha256}。record 指向原有章级记录，不另造验收证据。blocked 记录失败原因；translated/reviewed/revised/unchanged/accepted 另有 draft={path,sha256} 指向冻结初稿。
- reviewed/revised/unchanged/accepted 还须有 review={path,sha256}，指向双视角汇总报告（review_mode=dual、与底本及冻结初稿哈希一致、实际双视角覆盖全部 ID、无缺口、真实独立声明及两份冻结角色报告引用，见审校接口）。默认 dual；明确授权降级时章 manifest 条目填写 review_mode=combined、review_authorization 为非空具体授权引用，允许旧综合报告结构，保留实际限制。旧 V2.1 检查点使用固定旧版工具恢复；若迁入 V3.0，不得将旧综合报告静默当双视角，须明确授权兼容或补足独立证据。未完成审校继续保持 translated 或 blocked，并在记录中保留部分证据。
- revised/unchanged/accepted 还须有 current={path,sha256}，指向当前实际候选；unchanged 与初稿哈希相同。accepted 的 current 须通过 final 结构检查；章级记录另须证明全部语义门禁、必要回归、未决项及接受授权。工具只核对记录文件的哈希、版本、审校覆盖声明及结构，不能核实语义、真实审校隔离或接受决定。
- 运行 work-status.mjs 时传 WORKSPACE 和固定 SOURCE_JSON（底本可以在工作区外，只读）。next 指向第一个声明未接受或证据不通过的章；next=null 只表示列出的检查点声明均为 accepted 且通过程序范围内检查，不是出版许可。pending 先读已有章级记录再继续切片。版本变化一律提示复核检查点，实际影响由 Agent 核实，保留旧记录和旧合格稿；仅对已确认可复用或已重查的范围更新引用和版本。

## 调优记录

复用章级证据，遵循 `docs/translation/tuning-guide.md`：问题及证据 → 根因假设 → 最小改进 → 已知案例回归 → 后续真实章节观察 → 接受/待观察/回退。只在实际需要时创建案例库；不自动从单一审校偏好修改通用规范。
