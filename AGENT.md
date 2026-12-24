# 知余（remain-mobile）

- 刷新计划存放在 `cmcc.data.refresh`。`cron.ts` 校验五段数字 Cron 并按本地时间计算下次调度，`widget.tsx` 通过 Widget 的 after 策略申请刷新。预设在 `index.tsx` 的 REFRESH_PRESETS，2 天对应每月单日。旧分钟值由 settings.ts 读取时兼容。

- 账号页右上角通过原生 `toolbar.topBarTrailing` 进入 `AddAccountPage`。移动、联通按钮只导入各自的 BoxJS 键。广电通过 `AppEvents.scenePhase` 比较离开前和回到新增页后的凭证，只自动导入新凭证。首次读取失败、凭证未变化或脚本被系统回收时可手动导入。

- 账号数据映射维护在 [FIELDS.md](FIELDS.md)。

- [Scripting 官方文档](https://scriptingapp.github.io/zh/)和[小组件入门](https://scriptingapp.github.io/zh/guide/Widget/Widget%20Quick%20Start)。账号、详情与设置在 `index.tsx`，卡片按 `styles/index.tsx` 的尺寸映射定位，多号同屏在 `styles/board.tsx` 的 DualBoardStyle。

- 远程仓库 [lineagelin/scripting-remain-mobile](https://github.com/lineagelin/scripting-remain-mobile)，默认分支 main。四网透明图标存放在 `assets/<carrier>.png`，来自 [anker1209/icon](https://github.com/anker1209/icon) 的 zgyd、zglt、zgdx、zggd 四张 PNG，分别对应移动、联通、电信、广电。手机端 `ui.tsx` 从该仓库 main 分支读取。替换图标后需推送到 main 才能更新手机端资源。

- 本目录为独立 Git 仓库，与同级 patch 分开维护。入口 index.tsx，组件 widget.tsx。保留原项目 LICENSE 和 README 致谢。
- script.json 是版本来源，首版 0.0.1。每次新版本只将末位加 1（0.0.2、0.0.3…）。发布时直接修改 script.json 中的版本号，Scripting 通过 GitHub 更新。日常开发、验证和发布均不生成 ZIP 安装包或离线 HTML，网页验证使用项目内的实时预览。
- 不提交测试、临时文件或本地忽略配置。Scripting 运行时声明由设备提供。
- 初始提交使用 `Initial commit.`，后续遵循 Conventional Commits 格式 `type(scope): description`，例如 `fix(unicom): 修正通用流量单位`。

- 移动余量接口在 `api.ts` 的 `P_REMAIN`（20085）。`newPlanRemainQryRes.planRemianFlowListRes.planRemianFlowRes[]` 按 `flowtype` 分组，0 通用、1 定向、2 国内其他、3 WLAN。mobileFlow.ts 按有效分包统计，1 为定向，其他类型（含 WLAN）合入通用，缺明细按组回退。设置页的「诊断信息」实时查询并展示原始接口返回。参考 [cmcc_workspace 协议说明](https://github.com/9527xiao9527/cmcc_workspace/blob/24af63fc21844313f78e7540279d407edb89ec9f/docs/protocols/USAGE_PROTOCOL.md#L30)，已用真实响应验证 2 和单位 03（MB），定向总量和余量为 N 时不当作 0。

- 联通查询在 `unicom.ts`。BoxJS 导入登录凭证，刷新时分别请求首页摘要和套餐明细。排查缺项时先区分明细请求失败和字段缺失。
- 联通通用流量依次读取 `flowSumList`、`resources.Flow.details` 分包、资源汇总、首页余量。部分套餐的 `canuseFlowAllUnit` 标 GB 但原值为 MB，用 `xusedvalue` 或分包总量交叉校验。累计已用可能包含不扣套餐额度的流量，不能直接从套餐总量倒扣。可在设置页的「诊断信息」核对来源。
- Scripting 导入包以 `script.json` 为根目录文件。重导同名脚本可能丢失凭证，独立测试包需同时改名和本地化名称。不使用原项目更新地址。

## 中国广电接入（待真机验证）

- ByteValley 的 Loon 插件直接写入 `#ComponentService`。BoxJS 的 `/query/data/` 不解码百分号转义，不能用 `%23`。通过 `POST /mcp` 的只读 `boxjs_get_data` 在 JSON 中传原键名，再兼容无前缀的 `ComponentService`。

- [ByteValley/NetTool](https://github.com/ByteValley/NetTool/tree/main/Scripting/Source/中國廣電) 有 Scripting、Loon 和 BoxJS 实现。微信小程序 10099 走 POST https://wx.10099.com.cn/contact-web/api/busi/qryUserInfo 。BoxJS 根键 ComponentService 的 ChinaBroadnet.Settings.Access 和 BodyData 分别用于 access 请求头和 JSON 的 data 字段。插件只保存最近一组，账号页单独导入，先查账号，再自动识别手机号或沿用已绑定凭证，无法确认才手填。broadnet.ts 查询成功后按号码存 Keychain，失效需重新获取。
- data.userData 中 finBalance 或 fee（分），flow、flowAll、flowUserd（KB，注意拼写），voice、voiceAll、voiceUsed（分钟）。总量未知时保持未知。独立分包接口 qryUserRes 参考 https://github.com/BiancoCat/10099-Tracker ，两接口能否共用凭证待验证。
