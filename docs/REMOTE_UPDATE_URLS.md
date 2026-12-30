# 四平台远程更新与订阅地址汇总（`https://luna.2609026.xyz/`）

分发备注：以下远程更新与订阅服务均**由香港服务器 NAS 分发**。

## 一键导航页（推荐 Safari 打开）

- 公开下载与 App 唤起导航首页：https://luna.2609026.xyz/
  - 按 ProxyPin、Quantumult X、Shadowrocket、Loon 四个独立模块分区展示；
  - 支持一键唤起对应 App 导入；
  - 备注「由香港服务器分发」。
- 安全后台入口：`https://luna.2609026.xyz/admin`（需管理密码登录；后台与公开下载页隔离）。

## 各平台链接明细

### 1. ProxyPin（当前脚本 `QQ-1342`）
- 导入配置（订阅 JSON）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json`
- 远程更新网址（`remoteUrl`）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js`
- 纯脚本下载（等价路径）：`https://luna.2609026.xyz/script.js`

### 2. Quantumult X（当前脚本 `QX-1342`）
- 重写订阅（`.conf`）：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.conf`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.js?v=QX-1342`

### 3. Shadowrocket（当前脚本 `SR-1342`）
- 模块订阅（`.sgmodule`）：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js?v=SR-1342`

### 4. Loon（当前脚本 `LN-1342`）
- 插件订阅（`.plugin`）：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.plugin`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.js?v=LN-1342`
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

## 当前版本说明（`1342`）

- OPPO 扫码弹窗彻底去除二次核验内嵌网页 iframe：彻底取消 identify-engine-web 内嵌页面，所有滑块与身份核验均直接在弹窗原二维码位置原生显示。
- 扫码即隐码：手机扫码成功后二维码立即消失，原位显示「已扫码」确认卡片与脱敏账号提示。
- 滑块通过后同锁连贯推进：不再反复恢复二维码，滑块验证与后续登录在同一原子锁内连贯完成，杜绝无限「自动重试中」。
- 纯后端接口原生二次核验：直连官方 verification/check、list、gather-user-data、validate-data 及人脸 scan 接口（信封 AES 加密），原生渲染短信验证码（60 秒倒计时）、密码、人脸二维码卡片，支持多种核验方式切换；仅极冷门类型提示走原有「本机网页登录」外部跳转（非内嵌）。
- 内部路由新增 /api/uc/oppo_verify（纯 JS 路由，沿用 /api/uc/ 前缀拦截规则与 Loon requires-body=true 规则），密码与验证码绝不写入持久化存储；同时修复兜底 sceneAndroidSdk 返回滑块码漏判问题，用户在手机取消扫码时不自动弹新码。
- 作用域严格最小：仅修改 pollOppoQr、handlePanel（新增 /api/uc/oppo_verify）与 __patchFrontHtml1336；vivo 渠道、startOppoQr、completeOppoWebLogin、国密 SM3/SM4、设备伪装与 renderPanelHtml 面板外观均与上一版逐字节一致。纯 JS 更新，`configRequired: false`（`configVersion: "1334"`），直接「同步脚本」升级。
