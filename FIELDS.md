# 知余 · 四网数据字段

适用版本 0.0.3。按当前代码写入 [Account](types.ts) 的字段整理，包含页面暂未展示的数据。✓ 表示已有解析路径，实际返回受地区、套餐和子接口状态影响。— 表示知余尚未解析，不能据此判断运营商是否提供。

## 四网共有

**成功查询必有话费余额。** 四网都能解析通用流量、语音和品牌或套餐名，但这三项可能缺失。四网账户均附带本地生成的尾号、更新时间和缓存状态。

| 展示项 | 字段 | 移动 | 联通 | 电信 | 广电 | 单位与说明 |
|---|---|:---:|:---:|:---:|:---:|---|
| 话费余额 | `balance` | ✓ | ✓ | ✓ | ✓ | 元，可为负 |
| 通用剩余 | `general.remainMB` | ✓ | ✓ | ✓ | ✓ | MB，广电为接口汇总 |
| 通用总量 | `general.totalMB` | ✓ | ✓ | ✓ | ✓ | MB，可能由已用和剩余相加 |
| 通用已用 | `general.usedMB` | ✓ | ✓ | ✓ | ✓ | MB，联通可能只计有额度的包 |
| 语音剩余 | `voice.remain` | ✓ | ✓ | ✓ | ✓ | 分钟 |
| 语音总量 | `voice.total` | ✓ | ✓ | ✓ | ✓ | 分钟，可能推算 |
| 语音已用 | `voice.used` | ✓ | ✓ | ✓ | ✓ | 分钟 |
| 品牌或套餐 | `user.brand` | ✓ | ✓ | ✓ | ✓ | 移动是品牌，其余为套餐名或简称 |
| 账号页套餐名称 | `planName` | 推断 | ✓ | ✓ | ✓ | 移动从有效通用分包中筛选唯一含“卡”或“套餐”的候选并排除常见附加包，可能误判或缺失。其余保留套餐原名 |

## 部分运营商可用

| 展示项 | 字段 | 移动 | 联通 | 电信 | 广电 | 说明 |
|---|---|:---:|:---:|:---:|:---:|---|
| 本月消费 | `monthFee` | ✓ | ✓ | ✓ | — | 元 |
| 定向流量 | `targeted.remainMB`、`totalMB`、`usedMB` | ✓ | ✓ | ✓ | — | MB，总量和已用可缺失 |
| 积分 | `points` | ✓ | ✓ | ✓ | — | 与星级积分分开 |
| 费用明细 | `ledger[].name / amount / time` | ✓ | ✓ | ✓ | — | 项目名、元、毫秒时间戳。仅移动为实际扣费时间 |
| 归属 | `user.channel` | ✓ | ✓ | — | — | 联通按城市代码映射省份 |
| 网龄 | `user.netYears` | ✓ | ✓ | — | ✓ | 年 |
| 星级 | `user.starLevel` | ✓ | — | — | ✓ | 数字 |
| 星级积分 | `user.starScore` | ✓ | — | — | — | 数字 |
| 会员等级 | `user.member` | — | ✓ | — | — | 如白银会员 |
| 短信 | `sms.remain / total / used` | — | ✓ | — | ✓ | 条，广电仅余量 |
| 云盘 | `cloud.remainMB / totalMB / usedMB` | — | ✓ | ✓ | — | MB，联通取首页云盘，电信取 `storageInfo` |
| 共享成员 | `shareCount` | — | — | ✓ | — | 个，电信套餐共享号码数 |
| 信用额度 | `user.credit` | — | ✓ | — | — | 元，联通 `exclusiveService.creditvale` |
| 本月通用累计已用 | `monthGeneralUsedMB` | — | ✓ | — | — | MB，可能含不扣套餐额度的用量 |
| 估算标记 | `general.estimated` | — | ✓ | — | — | 资源汇总回退且已用量吻合 MB 时标记 |

## 各家数据来源

### [中国移动](api.ts) · [流量合并](mobileFlow.ts)

- 余额和月消费优先取账本 `allThisMonthBill / allThisMonthOutBill`，缺失时取 `balance / payAmount`。明细取 `expendName / expendNum / expendTime`，按时间倒序。
- `planRemianFlowRes[]` 按 `flowtype` 分组。1 为定向，其他组含 0 通用、2 国内其他、3 WLAN 全并入通用，可能含使用限制。没有独立的“其他”展示字段。
- 优先累计有效分包 `totalRes / usedRes / remainRes`，无有效明细且未跳过过期项时回退组汇总 `flowSumNum / flowUsdNum / flowRemainNum`。03 为 MB，04 为 GB，N 不作零处理。
- 语音取 `voiceSumNum / voiceUsdNum / voiceRemainNum`。有语音对象时缺失的子项当前会补 0。积分取 `pointValue`，资料取 `userBrand / starLevel / starScore / userChannel / userAge`。

### [中国联通](unicom.ts)

- 余额取首页 fee 的 `number` 或 `feeResource.feePersent`，月消费取 `realfeecust`，积分取 point 的 `number`。账单取 `realTimeFeeSpecialFlagThree` 中的 `bill.integrateitem / realfee`。
- 通用依次尝试 `flowSumList` 类型 1、Flow.details 有额度分包、Flow 资源汇总、首页余量。定向取类型 2。分组 `xcanusevalue / xusedvalue` 按 MB 处理，汇总的展示单位需交叉核对。
- 例如 20 GB 包内已用 8.36 GB，另有 1.38 GB 只记用量。累计已用 9.74 GB，但包内仍剩 **11.64 GB**。进度条应使用同一额度的总量和剩余。
- 语音取 voice 的 `remainResource / userResource`，两者相加为总量。短信取 `smsList`，云盘取首页 `cloudDisk`，套餐取 `productName`，会员取 `levelTitle`，信用额度取 `exclusiveService.creditvale`，网龄按 `opendate` 计算，归属由登录信息中的 city 代码映射。

### [中国电信](telecom.ts)

- `indexBalanceDataInfo.balance` 非负且有正欠费时扣除 `arrear`。月消费取 `phoneBillRegion.subTitleHh`，费用分类取 `phoneBillBars[].title / barRightSubTitle`。
- `flowInfo.commonFlow / specialAmount` 分别为通用和定向，`used / balance` 从 KB 转 MB，相加为总量。语音取 `voiceDataInfo.total / used / balance`，缺总量时用已用加剩余。
- 积分取 `integralInfo.integral`，云盘取 `storageInfo`，共享号码数取 `mainProductOFFInfo.shareTipDesc`，套餐取 `mainProductOFFInfo.productOFFName`，去除括号及后缀。

### [中国广电](broadnet.ts)

- 当前接入 `qryUserInfo → data.userData`，余额优先取 `finBalance`（元），回退 `fee`（分除以 100）。套餐取 `packName`，星级取 `userLevel.userLevel`，网龄按 `openDate` 计算。
- 流量取 `flow / flowAll / flowUserd`（兼容 `flowUsed`），从 KB 转 MB。语音取 `voice / voiceAll / voiceUsed`，短信取 `sms`。有总量和已用时可推剩余，只有余量时保留余量。
- 当前将汇总流量放入通用栏，无法区分定向。分包接口未接入，字段覆盖按代码记录，仍需真机核对。

## 本地字段与页面取值

| 来源 | 字段 | 含义 |
|---|---|---|
| [号码槽位](slots.ts) | `carrier / tel / name / account / hist / error` | 运营商、号码、显示名、账号快照、历史、错误。展示号码优先用备注或尾号 |
| [账号快照](types.ts) | `phoneTail / fetchedAt / stale` | 末四位、最近成功查询时间（毫秒）、是否回退到旧数据 |
| [本机历史](history.ts) | `t / bal / fee / gen / tgt / voice` | 时间、余额、月消费、通用剩余、定向剩余、语音剩余。保留 62 天，20 分钟内覆盖上一笔 |
| [历史统计](history.ts) | `days / daily / today / avg / lastMonthFee` | 记录天数、每日用量、今日用量、近 7 个完整日的日均、上月最后一次记录的月消费。日均至少需两天有效数据 |
| [页面计算](ui.tsx) | 用量比例、预计耗尽日期 | 取决于额度及本机历史，不能视为运营商账单 |

- 四网通用卡片可固定显示余额，按数据有无显示通用、语音、套餐。定向缺失时让其他列占用空位。
- 1 GB = 1024 MB。余量为 0 时显示 0，缺失时隐藏或显示“—”。总量未知或非正时只显示数字，省略比例图。
- 联通和电信的费用明细按金额降序，时间统一填本月 1 日，适合做费用分类，不能画逐日扣费曲线。
