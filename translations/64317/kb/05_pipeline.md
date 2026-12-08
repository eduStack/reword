跨语言风格化翻译工程流水线（Gemini API Python 实现）
一、目录结构设计
```text
gatsby_translator/
├── kb/                                  # 从 NotebookLM 导出的记忆底座
│   ├── 01_style_guide.md                # 01_菲茨杰拉德风格白皮书
│   ├── 02_character_voices.md           # 02_人物语言特征表
│   ├── 03_glossary.md                   # 03_专有名词与核心意象对照表
│   └── samples/                         # 人工校准样本（Few-Shot）
│       ├── 04_ch1_opening.md
│       ├── 05_ch1_living_room.md
│       ├── 06_ch3_gatsby_intro.md
│       └── 07_ch9_ending.md
├── input/
│   └── 64317.txt                        # 古腾堡原著纯文本（脚本可自动下载）
├── output/
│   ├── chunks/                          # 每个切片的初译、审校意见、定稿存档
│   ├── progress.json                    # 断点续传状态记录
│   └── The_Great_Gatsby_CN.md           # 最终合并的完整中译本
└── translate_book.py                    # 主流水线脚本
```
二、核心设计亮点
三角色解耦（Translator → Critic → Reviser）：翻译者专注沉浸式风格迁移；独立审校者只对照《风格白皮书》五条红线与《术语表》挑刺；仅当审校发现问题时触发修订步，兼顾质量与 Token 成本。
滑动上下文记忆（Sliding Context）：每次翻译新切片时，自动注入上一切片的“剧情与情绪摘要”以及“上一段定稿译文末尾 300 字”，消除切片接缝处的人称、语气断层。
断点续传与通用复用：支持自动抓取任意古腾堡编号（--gutenberg-id），并内置 --bootstrap 模式，换新书时可一键生成初始《风格白皮书》《人物表》《术语表》草稿。