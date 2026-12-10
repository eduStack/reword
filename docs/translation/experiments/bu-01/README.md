# BU-01 · 多模型单章文学翻译实验

管理入口：[Issue #4](https://github.com/eduStack/reword/issues/4)。权威分支 `experiment/bu-01`，固定生产基线 `69a59d2a929ee40808d31ea66996c3d9952dcd74`（Guide v2.1 / Skill v0.3 / Tuning v0.2）。本分支仅管理实验，不自动合并main。

## 当前范围

负责人批准 [R00-09 单章最小化](decisions/R00-09.md)，契约v0.3.2。仅作品67138第十二章，208段含章题。[R00-10](decisions/R00-10.md) 对报告完成的校准v2.0作限定接受并放行R02-CH12；执行侧核对既有实际冻结版本、哈希及回归证据并登记R00-C交付后直接初译，无需再次审批，不新增准备。管理侧尚未独立核验v2.0实际修订文本及哈希。Qwen初稿冻结、Kimi整章一次独立审校、Qwen/GLM定向修订、必要回归、一次交付。全书条件授权撤销。R03-CH12一次三版本完整章节匿名评价待交付后独立放行。出版关闭。


R00-C 校准收尾已登记：[deliveries/R00-C.md](deliveries/R00-C.md)（calibration-v2.0-final，Kimi 定向回归通过、五组 check-chapter 全 PASS）；R00-10 已放行唯一一次 R02-CH12 生产，执行侧持有交接权。


R02-CH12 已交付：[deliveries/R02-CH12.md](deliveries/R02-CH12.md)（初稿与终稿均冻结并私有保存，Kimi 审校与两轮独立回归全过，Critical/Major 零未决）；交接权回管理侧，R03-CH12 三版本匿名评价待单独放行。

## 恢复顺序

1. 读取Issue #4、[最新契约](experiment.md)、[协作协议](protocol.md)、[状态](state.json)及[R00-09](decisions/R00-09.md)。
2. 核验固定基线、最新分支、状态、私有证据；复用已有进度，不新增准备。
3. 按R00-10完成已有证据的本地核对及登记后连续完成唯一章节，集中交付deliveries/R02-CH12.md、state和Issue；候选私有提供。管理侧独立组织后续匿名评价。
4. 无费用/请求/token总量硬上限，不追查精确型号；记录可信token、未知及估算。

## 边界

不翻译其他章节、不全书统稿、不修改正式规范、原著、旧译、main或网站，不自动上线。旧译仅供隔离管理与最终匿名评价。公开分支及Issue只提交脱敏信息和哈希；候选、私有裁决、匿名包、日志、配置、映射严禁公开。旧全书预算与20组评价设计仅保留为历史。