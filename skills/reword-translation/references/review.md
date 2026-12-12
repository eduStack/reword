# 章节双视角独立审校接口

默认两方独立审校，统一章级交付，不固定模型或并发，不默认多轮全文复审。各自覆盖全部目标 ID；分批保存实际覆盖及发现，缺口补审。中文只读中文及必要中文前文；双语直接对照底本和译文。各自与译者隔离、彼此隔离，不见对方发现、初译推理或其他译本。各自冻结报告后最终编辑合并发现并保留来源，原文裁决中文发现；诊断候选后置。默认独立会话、指定材料和明确提示词禁读约束；记录流程级隔离及实际限制，不默认 OS 权限、网络隔离或探针，不宣称技术强制。目录分离或同会话换角色不等于独立；实际污染保留证据并处理受影响结果。

## 审校包工具

prepare-review.mjs 接收 WORKSPACE、固定 SOURCE_JSON、DRAFT、FIRST_ID、LAST_ID、SOURCE_SHA256、CHINESE_CONTEXT、BILINGUAL_CONTEXT、NEW_DIR。DRAFT 与上下文为私有工作区相对路径；NEW_DIR 安全且未存在。底本与初稿只读。上下文 JSON 仅 rules、samples、adjacent 字符串数组；Agent 检查中文材料无原文或其他意见，工具不能验证语义或权限。中文只给 01-chinese，双语只给 02-bilingual，不交父目录；可并行，冻结前不互传。仅使用 COMPLETE 输出。模板空值非完成证据。

## 独立任务与章级汇总

中文：完整阅读冻结中文稿，关注自然度、节奏、对白、人物差异、叙述声音及阅读体验；有锚点的疑似项亦可提出，不声称已核查原文。双语：逐段对照原著、译文，查语义、细节、遗漏增译、意象、反讽、文化、文学功能及声音、跨段连贯；结合原文核对语义方向（含隐喻、主体对象、心理/程度变化、否定限定）与主题词链的文学呼应，不机械同词同译。均不得改稿、访问对方发现或发布；缺材料标 blocked。

两方报告包含 source_sha256、draft_sha256、review_role（chinese 或 bilingual）、reviewer_model（未知可 null）、independence（separate_from_translator、other_review_hidden_until_frozen；中文还须 source_hidden_in_chinese_pass）、coverage（reviewed_ids、unreviewed_ids）、reading_observations、findings、limitations。findings 保留 id、paragraph_ids、classification、category、severity、confidence、source_evidence（中文为 null，由编辑复核）、target_anchor、reason、minimal_suggestion。分类 error / possible_issue / valid_alternative / preference，Critical/Major/Minor 与置信度分开；合理替代及偏好通常 severity=null。高召回不制造问题。

汇总报告沿用 source_sha256、draft_sha256、coverage.chinese_ids/bilingual_ids/unreviewed_ids、reading_observations、findings、limitations，新增 review_mode: "dual"、independence.separate_review_contexts: true、independence.other_review_hidden_until_frozen: true、independence.source_hidden_in_chinese_pass: true、independence.separate_from_translator: true，并通过 reports.chinese / reports.bilingual（各为工作区相对 path、sha256）引用两份冻结角色报告。合并发现使用不冲突 ID，保留 origin（chinese/bilingual，可多项）和原发现 ID；同根因去重保留来源。实际覆盖一致、无缺口；Agent 汇总，不新增服务。程序检查哈希、角色、覆盖和声明，不证明真实隔离或阅读质量。

无法建立独立会话或实际污染无法在原授权内处理则暂停；经维护者明确授权可采用 V2.1 式独立综合审校（先固定中文观察再看原文，或如实记录阶段隔离限制），沿用旧汇总结构，review_mode: "combined"（旧报告可无此字段）。章 manifest 条目另载 review_mode: "combined" 与 review_authorization（具体授权引用）；不得冒称双视角、自检不得冒称独立。

最终编辑阅读完整章及必要相邻语境，严格裁决全部有效发现及诊断候选，并主动发现有实质影响的遗漏问题；在现有裁决记录中以唯一 ID、origin=editor 及原文/译文锚点记录新增发现，不改写冻结审校报告或冒称独立审校发现。局部、段落或场景最小充分修订。场景修订仍保留原 ID，以各段完整冻结文本或唯一锚点生成精确补丁；全部受影响段落和接缝回归，重大、争议、场景及失败独立定向复核。无行动项不重写。

## 补丁工具

apply-patches.mjs 接收 WORKSPACE、固定 SOURCE_JSON、DRAFT、FIRST_ID、LAST_ID、SOURCE_SHA256、PLAN、NEW_DIR。PLAN 为工作区相对 JSON 文件路径，以下仅为结构示例：

```json
{
  "source_sha256": "<source SHA-256>",
  "draft_sha256": "<frozen draft SHA-256>",
  "patches": [
    {
      "finding_id": "F001",
      "decision": "accept",
      "paragraph_id": "p000000",
      "old_anchor": "唯一旧译锚点",
      "replacement": "裁决后的文字"
    }
  ]
}
```

只列已由编辑完成证据核查并裁决 accept/edit 的修改；裁决理由、角色和原文证据仍保存在既有裁决记录。reject/defer 不进入补丁清单；无修改则不运行。每个旧锚点必须在冻结稿的指定段落内唯一存在，所有补丁坐标均基于同一原稿，不能重叠。需要删除文字时 replacement 可为空，但不能产生空段或破坏结构。工具先核对底本、初稿及结构，再应用精确替换，复验修改后结构；不使用正则或全书批量替换。冲突须重新裁决，不能绕过程序直接写旧稿。

输出新目录 candidate.json、patch-report.json 及 COMPLETE；原稿不覆盖。报告含底本/初稿/结果哈希、实际变动段落、补丁锚点与结构结果，回归状态固定 pending。只在完整标记存在且成功退出时使用新稿；不自动接受、关闭问题或发布。编辑按下节核对回归，必要时独立复核。工具通过不代表语义、文学质量或 final 出版格式通过。

## 修改回归

编辑逐项记录发现 ID、accept/edit/reject/defer、证据和裁决理由/角色、旧/新稿哈希、实际修改前后锚点、回归执行者/类型、涉及的完整段落及相邻语境、原文依据、结果 pass/fail/pending、理由及后续动作。应用前确认冻结稿哈希、指定段落内锚点唯一、补丁不重叠且不改变 ID；单语发现结合原文复核，同根因去重保留来源。重大/争议/跨段影响或失败的回归交独立角色，只提供必要证据与实际修改稿；自检不能算独立复核。按 ID 核对初稿至实际修订稿差异、补丁报告与回归记录；遗漏记录按实际证据补充，保留原始日志及差异。未通过不得关闭问题；不需要将普通修改扩大到整章重复审校。

确认可重复缺陷后由编辑按已完成的授权译稿范围检索同类源词、译词或句式，逐处记录命中 ID、语境判断、无需修改的理由及修改回归。已接受/已发布版本另行按授权处理；不以全书机械替换代替裁决。诊断告警不是 findings 中的已确认错误，未核实只能标 possible_issue 或合理差异。
