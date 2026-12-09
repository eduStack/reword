# 章节独立综合审校接口

只组织一次整章独立审校；有缺口补审，重大修订需要定向独立回归，不默认启动三套审校或多轮全文审查。

## 最小交接

提供冻结的整章候选稿（有序 id/text、draft SHA-256）、固定原文对应段落（source SHA-256、ID、章界、相邻必要语境）、确认的相关 KB 和样本。先给中文及中文锚点，让审校者固定中文阅读观察；再给原文及必要双语规则。若运行环境不能分阶段隔离，只能如实记为综合审校，不宣称脱原盲读。不得提供初译者推理、历史审校、其他译本、私有管理映射或不相关项目记忆。检查实际可见上下文；自动附带信息可能破坏隔离。独立审校需与翻译者分离会话或独立进程，记录实际角色及模型；同一模型不同隔离会话不等于不同模型。

## 可复制任务

你是独立中文文学审校者，不是初译者。先通读冻结中文稿并记录自然度、阅读节奏、人物对白及叙述声音；再对照原语底本，覆盖全部目标段落，查语义、细节、遗漏增译、意象与反讽、文化语境、人物和作者声音及跨段连贯。勿因偏好强制重写；保留有证据的最小建议。实际覆盖、未覆盖和隔离限制必须如实记录。不得改稿、读其他译本、访问发布目录或执行发布；缺少材料标 blocked。不得把先看中文后看英文误称为两个独立审校者。

## 最小报告（JSON 字段示例，非结果）

```json
{
  "source_sha256": null,
  "draft_sha256": null,
  "reviewer_model": null,
  "independence": {"separate_from_translator": null, "source_hidden_in_chinese_pass": null, "limitations": []},
  "coverage": {"chinese_ids": [], "bilingual_ids": [], "unreviewed_ids": []},
  "reading_observations": [],
  "findings": [
    {
      "id": "F001",
      "paragraph_ids": [],
      "classification": null,
      "category": null,
      "severity": null,
      "confidence": null,
      "source_evidence": null,
      "target_anchor": null,
      "reason": null,
      "minimal_suggestion": null
    }
  ],
  "limitations": []
}
```

使用 error、possible_issue、valid_alternative、preference；Critical 为破坏重要语义或结构，Major 为显著质量损失须修，Minor 为轻微错误。合理替代、偏好通常 severity=null；可能问题按证据标待核实。报告仅列实际发现，不保留虚构占位条目。段落范围清单是覆盖声明而非无缺陷证明。

## 修改回归

编辑逐项记录发现 ID、accept/edit/reject/defer、证据和裁决理由/角色、旧/新稿哈希、实际修改前后锚点、回归执行者/类型、涉及的完整段落及相邻语境、原文依据、结果 pass/fail/pending、理由及后续动作。应用前确认冻结稿哈希、指定段落内锚点唯一、补丁不重叠且不改变 ID；单语发现结合原文复核，同根因去重保留来源。重大/争议/跨段影响或失败的回归交独立角色，只提供必要证据与实际修改稿；自检不能算独立复核。未通过不得关闭问题；不需要将普通修改扩大到整章重复审校。
