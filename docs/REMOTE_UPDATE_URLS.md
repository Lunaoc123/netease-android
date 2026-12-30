# 四平台远程更新与订阅地址汇总（`https://luna.2609026.xyz/`）

分发备注：以下远程更新与订阅服务均**由香港服务器 NAS 分发**。

## 一键导航页（推荐 Safari 打开）

- 公开下载与 App 唤起导航首页：https://luna.2609026.xyz/
  - 按 ProxyPin、Quantumult X、Shadowrocket、Loon 四个独立模块分区展示；
  - 支持一键唤起对应 App 导入；
  - 备注「由香港服务器分发」。
- 安全后台入口：`https://luna.2609026.xyz/admin`（需管理密码登录；后台与公开下载页隔离）。

## 各平台链接明细

### 1. ProxyPin（当前脚本 `QQ-1343`）
- 导入配置（订阅 JSON）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json`
- 远程更新网址（`remoteUrl`）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js`
- 纯脚本下载（等价路径）：`https://luna.2609026.xyz/script.js`

### 2. Quantumult X（当前脚本 `QX-1343`）
- 重写订阅（`.conf`）：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.conf`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.js?v=QX-1343`

### 3. Shadowrocket（当前脚本 `SR-1343`）
- 模块订阅（`.sgmodule`）：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js?v=SR-1343`

### 4. Loon（当前脚本 `LN-1343`）
- 插件订阅（`.plugin`）：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.plugin`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.js?v=LN-1343`
- Loon 插件已包含抖音接口 `/netease-panel/api/(?:uc|m233|douyin)/` 的 `requires-body=true` 规则，确保九游、233乐园与抖音短信登录参数正确传递。

## 仓库内直连脚本（GitHub Raw 备用）

- ProxyPin：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.js
- Quantumult X：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/quantumultx/netease-ios-all-channels.js
- Shadowrocket：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.js
- Loon：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/loon/netease-ios-all-channels.js

## 重要更新时「重新获取配置文件」直达链接

当面板顶部出现「重要更新：需重新获取并导入配置文件」常驻横幅时，点击横幅中的「重新获取配置文件」按钮即可跳转到当前平台的配置文件链接（与以下一致）：

- ProxyPin `.json`：https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json
- Quantumult X `.conf`：https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.conf
- Shadowrocket `.sgmodule`：https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule
- Loon `.plugin`：https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.plugin

远端版本与通知清单（GitHub Raw，面板自动读取，无需手动访问）：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/version.json

## 当前版本说明（`1343`）

- 应要求完整回归 1341 的 OPPO 扫码登录方法：彻底移除 1342 自研的后端二次核验接口与自绘安全核验卡片逻辑，不再由后端代为拼装二次核验请求。1342 因验证会话与官方核验页上下文不一致触发 code=200052「您长时间未操作，请重新开始」，本版从根上消除该报错路径。
- 恢复 1341 的完整官方登录链路：扫码状态查询（check-qrcode）→ 官方 authn/check → authn/validate → 如需安全核验则打开 OPPO 官方 identify-engine-web 验证组件并通过官方 MessageChannel 协议回传一次性 ticket → 后端写入 ticket 后依次执行 /completion/v1/redirect-judge（带 X-Validation-Method:scan）→ /identity/v1/authn/login 换取游戏登录凭据。整条状态机与官方页面一一对应，不再自行拼装核验状态。
- 保留 1341 已实现的顶象滑块人机验证：扫码确认后若 authn/check 返回 101001 或滑块校验提示，立即展示官方顶象滑块/点选组件（直接渲染在弹窗当前区域，非内嵌网页登录页）；滑块通过后按官方格式序列化 captchaCode 提交 /api/uc/oppo_captcha，若滑块被拒自动重建全新滑块实例供重滑。
- 补强 1341 初次换票的一处参数遗漏：1341 初次 authn/check 请求体漏带 captchaAppId（仅滑块回传分支携带），易导致部分场景初次换票返回异常并反复出现「正在确认扫码授权，自动重试中（第N次）」。1343 在初次 authn/check 中同步传入 captchaAppId（4060aaa7cc8011b8664cb83cf655c3c0），与滑块回传分支保持一致，减少卡授权重试。
- OPPO 扫码弹窗 UI 全新简约精致设计（严格只改 OPPO 扫码弹窗，主面板 UI 零改动）：弹窗内二维码以纯白圆角卡片居中呈现，状态标题与辅助说明层次分明；简约样式仅在 OPPO 二维码弹窗激活时通过专属作用域 class 生效，关闭或切换渠道立即还原，主面板液态玻璃封面、徽章、按钮、反馈卡、打赏码与底部链接均保持原样。
- 扫完二维码后二维码立即消失：一旦检测到手机已扫码（scanned），立即隐藏二维码原图，原位置替换为浅灰圆角极简状态卡（淡绿圆形对勾图标 +「扫码成功，请在手机上确认」），不再出现二维码与后续提示文字叠在一起的情况。
- 人机验证界面极简无套框：进入顶象滑块验证时二维码保持隐藏，去掉 1341 的紫色边框卡片与大段重复说明文字，改为干净的浅灰圆角底板直接承载官方滑块组件，下方仅保留一行简短灰色提示与低调的文字链接「重新加载滑块」。
- 二次安全核验界面去除「网页内嵌网页」臃肿观感：进入 OPPO 官方安全验证（identify-engine-web）时二维码已消失，去掉 1341 外层紫色描边大卡片和粗重胶囊按钮，改为单层纯白细边圆角卡片无缝承载官方验证页（自带官方标题、输入区、数字键盘与「换个验证方式」），底部仅配一行极浅工具条（左侧文字链接「重新加载」、右侧文字链接「浏览器打开 ↗」），视觉上如原生界面般干净。
- 官方 MessageChannel 通信协议保持 1341 原样并已实测核验：严格校验 origin 白名单（id.heytap.com / id.oppo.com）与 iframe source，响应 identify$$channel_loaded$$ 并回传 identify$$message_channel_port_passed$$ 与 MessageChannel 端口；接收官方回传的 {type:'validate_success', ticket, processToken} 后通过 /api/uc/oppo_ticket 单次提交后端，防重复消费并立即切换为简洁加载进度视图。
- 验证/登录状态过渡清爽不闪烁：滑块提交、ticket 提交、登录凭据换取、断点续传（busy/resume/retry）期间统一保持二维码隐藏，展示居中的细圆环加载动画与单行进度文案；验证或登录成功显示淡绿对勾「登录成功」并在 0.9 秒后自动关闭弹窗刷新面板；只有二维码真正回到 INITIAL 待扫码态、手动点击「刷新二维码」或过期换新时才重新展示二维码。
- 保留 1341 的安全与容错机制：captchaCode 与 ticket 均为一次性凭证只提交一次、绝不持久化重放；opTicket 落盘与断点原子锁（__atomicQrMutate、exchangingAt 互斥锁、processToken/ticket/loginRes/rjDone 断点保护）与 1341 完全一致；保留 captchaCode/ticket 快速落盘接口 + 原 /api/qr/poll 推进模式，规避 Shadowrocket 与 Loon 脚本执行超时限制。
- 切后台收短信不误打断：保持 1341 的轮询恢复保护，当弹窗处于滑块验证（captcha）或官方二次核验（identify）模式时，切到其他应用收验证码再切回面板（focus / visibilitychange）或触发 resumeQrPoll 均不会重载正在操作的滑块或官方验证窗口；仅验证 iframe 内部主动刷新时重建通信端口。
- 脚本文件体积压缩至 400KB 以内：对四端最终 JS 使用 Terser 压缩（mangle.toplevel=false 保持顶层作用域绑定，keep_fnames=true 保留函数名，首行「// 脚本版本 XX-1343」注释与 RELEASE_CONFIG_REQUIRED 常量原样保留，内嵌 SCRIPT_CHANGELOG 以紧凑纯 JSON 格式回填确保面板「检查更新 / 同步脚本」自提取准确无误），压缩后四端 JS 均小于 400,000 字节（PP 约 399.5KB，QX/SR/LN 约 369~374KB），加载与同步更快、占用更小。
- 主面板与受保护逻辑零改动保证：renderPanelHtml 主面板模板字符串与 1341 逐字节一致（构建期函数源码比对与运行期沙箱 HTML 比对双重通过，主面板渲染结果与 1341 除页脚版本号标识外逐字节全等）；pollVivoQr、startVivoQr、startOppoQr、completeOppoWebLogin、国密 SM3/SM4（QQ UA 加解密）、小米 15/17 等设备伪装逻辑、B 站按钮（哔哩哔哩 ↗）、紫「魔改版 封面版」徽章、自有 GitHub、抖音群反馈卡与底部原作者 GitHub 链接全部保持原样。
- 本次为纯 JS 更新：四端 url 拦截规则与配置结构相比 1342 无任何变化（仅配置内脚本版本标签同步为 1343），configRequired=false、configVersion=1334。四端点击面板内「同步脚本」即可升级至 1343（QQ-1343 / QX-1343 / SR-1343 / LN-1343），无需重新获取或导入配置文件。
