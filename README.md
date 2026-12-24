# 知余 · remain-mobile

<img src="assets/cmcc.png" alt="中国移动" width="36"> <img src="assets/unicom.png" alt="中国联通" width="36"> <img src="assets/telecom.png" alt="中国电信" width="36"> <img src="assets/broadnet.png" alt="中国广电" width="36">

在桌面查看四家运营商的话费、流量和语音余量。移动按有效流量包统计，定向单列，其余合入通用（含其他流量和 WLAN）。合并后的数字包含可能有使用限制的流量。

[四网数据字段对照表](FIELDS.md)

## 组件样式

| 样式 | 回答什么 | 尺寸 |
|---|---|---|
| 全景（默认） | 什么都想看，多个号点标签切换 | 小 / 中 / 大 |
| 多号同屏 | 两到四个号同屏，够不够用到月底 | 中 / 大 |
| 自适应 | 余额加套餐各项 | 小 / 中 / 大 |
| 大字余额 | 还有多少钱 | 小 / 中 |
| 账单卡 | 银行卡造型的余额 | 中 |
| 今日额度 | 今天还能用多少 | 小 / 中 |
| 倒计时 | 还有几天重置 | 小 / 中 |
| 用量预测 | 够不够用到月底 | 小 / 中 / 大 |
| 用量月报 | 这个月怎么用的 | 中 / 大 |
| 多号翻页 | 多个号切换着看 | 中 / 大 |
| 多号对照 | 两到四个号对着看，还有多少钱（小号只放两个） | 小 / 中 / 大 |
| 多号表格 | 几个号同一项横着比（最多四个号） | 中 / 大 |
| 主号优先 | 主号看全，其他号各占一行（最多四个号） | 中 / 大 |
| 锁屏 | 不解锁就能看 | 圆形 / 长条 / 单行 |

浅色白底、深色深灰底，跟随系统切换；也可在「外观」里换纯色或相册图片背景。点小组件右上角的时间可以立即刷新。今日额度、用量月报要本机记几天历史才准。

## 安装

在 Scripting 中通过 [GitHub 仓库](https://github.com/lineagelin/scripting-remain-mobile) 安装和更新知余。知余使用独立的脚本名称，原组件的账号和历史不会自动迁移，请先保留旧版。

## 🚀 使用步骤

### 中国移动 / 中国联通

1. 装好 [Scripting](https://apps.apple.com/app/scripting/id6479691128) 和 Loon，Loon 里装好 BoxJS
2. Loon 导入 paperclip 插件（Loon → 插件 → 添加）：
   - 中国移动：`https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/loon/cmcc/cmcc.lpx`
   - 中国联通：`https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/loon/unicom/unicom.lpx`

   已装 paperclip Cookie 合集插件的不用再装。先在后台划掉对应的运营商 App 再重新打开，收到「获取成功」通知（直接切回已打开的 App 不会触发）
3. 保持 Loon 开启，在 Scripting 里运行「知余」，在「账号」右上角点「＋」，选择对应运营商的「从 BoxJS 导入」
4. iPhone 桌面长按空白 → + → 搜 Scripting → 选「知余」

导入一次后小组件每次刷新会自动续期，之后不再需要 Loon。提示「凭证失效」时重复第 2、3 步。移动号和联通号分别导入，小组件标题和图标按号码自动切换。

### 中国广电

需使用支持只读 `boxjs_get_data` 的 [BoxJS Loon 插件](https://github.com/chavyleung/scripts/blob/master/box/rewrite/boxjs.rewrite.loon.plugin)。如果 Loon 已提示写入成功但读取失败，先更新 BoxJS 脚本再导入，无需发送凭证。

1. 在「账号 → ＋ → 中国广电」复制 [Loon 插件地址](https://raw.githubusercontent.com/ByteValley/NetTool/main/Loon/Plugin/Component/ChinaBroadnet.lpx)，在 Loon 添加插件并开启 BoxJS。
2. 打开 10099 微信小程序，选择要绑定的号码，查询余量。插件只保留最近一次查询的凭证。
3. 返回知余的「新增账号」页时自动检测新凭证。未自动导入时，点中国广电下的「从 BoxJS 导入」。识别到唯一完整的号码时自动绑定。若接口未提供完整号码，已绑定的凭证会沿用原号码，首次导入时按提示补全。每次只导入最近查询的一个号，凭证失效后重新查询并导入。
4. 在账号详情的「余量诊断」核对数值、号码识别结果和字段名称。请勿分享 Access、BodyData 或完整请求。

### 中国电信

不需要 Loon 和 BoxJS。在「账号 → ＋ → 中国电信 → 验证登录」里按提示拖滑块、收短信，再输入服务密码。之后登录失效会自动重新登录；如果提示需要重新验证，按同样步骤再做一次。

### 更新和多账号

同名重导可能清除凭证，请保留旧版直到确认新版本可用。

**多账号**：在中国移动 / 中国联通 App 里用「切换账号」登录另一个号（不要「退出登录」），划掉重开 App 后再点「从 BoxJS 导入」，两个号都会保存。桌面放两个小组件，分别长按 → 编辑小组件 → 参数，填各自手机尾号 4 位；不填显示第一个号。

**小组件参数**：写「样式名 尾号」，如 `账单卡 1234`、`多号对照 主号:1234,副号:5678`（中英文逗号、冒号都行）。只写尾号用这个尺寸的默认样式；只写两个尾号用多号对照；什么都不写用默认样式和第一个号。在知余的「小组件 → 换个样式」里点「用这个样式」会设为默认并复制参数。

---

## ⚙️ 配置项

| 项 | 默认 | 说明 |
|---|---|---|
| BoxJS 域名 | `boxjs.com` | 「设置」里改，和你 BoxJS 的访问域名一致 |
| 刷新计划 | `0 */2 * * *` | 「设置」里可选 1、2、4、6、12 小时，或 1、2 天。点「刷新计划」可编辑 Cron |

按设备本地时间填写五段数字 Cron（分、时、日、月、星期）。支持 `*`、逗号列表、范围和步长，星期日用 0 或 7 表示。例如 `0 8,18 * * 1-5` 表示周一到周五的 8 点和 18 点。小时预设从零点起算，「2 天」按每月单日零点计算，遇到 31 日和次月 1 日会连续两天刷新。实际刷新以系统调度为准。

原有的整点预设自动转换为 Cron。无法等价转换的旧间隔（如 90 分钟）保留到手动修改为止。

组件把凭证保存在本机 Keychain，导入来源 BoxJS 也可能留有副本。查询结果缓存 5 分钟，本机历史保留 62 天。

---

## 🙏 致谢

知余基于 [MaYIHEI/patch](https://github.com/MaYIHEI/patch) 的三网组件独立开发，保留原项目 [MIT 许可](LICENSE)。

[四网透明图标](assets/)来自 [anker1209/icon](https://github.com/anker1209/icon)，图标及商标归各自权利人所有。

广电查询、BoxJS 插件和移动分包统计参考 [ByteValley/NetTool](https://github.com/ByteValley/NetTool/tree/main/Scripting/Source)。联通和电信还参考了以下项目。

**中国电信**

- [margrop/telecom-phone-device-id-tools](https://github.com/margrop/telecom-phone-device-id-tools)（MIT）：新设备短信授权流程与加密参数。它又参考了 [yahooor/cn-carrier-monitor](https://github.com/yahooor/cn-carrier-monitor)（MIT）和 [hlhk2017/ChinaTelecomMonitor-Homeassistant-Integration](https://github.com/hlhk2017/ChinaTelecomMonitor-Homeassistant-Integration)（MIT）
- [Cp0204/ChinaTelecomMonitor](https://github.com/Cp0204/ChinaTelecomMonitor)：服务密码登录与查询接口
- [Wangsc1/chinatelecom](https://github.com/Wangsc1/chinatelecom)：Scripting 上的登录与查询思路

**中国联通**

- [shui1iao/egern-unicom](https://github.com/shui1iao/egern-unicom)：自动续期与多号码处理
- [Timkeltis/ChinaUnicom-Scripting](https://github.com/Timkeltis/ChinaUnicom-Scripting)、[IBL3ND/module](https://github.com/IBL3ND/module)：Cookie 抓取与查询思路
