# 四平台远程更新与订阅地址汇总（`https://luna.2609026.xyz/`）

分发备注：以下远程更新与订阅服务均**由香港服务器 NAS 分发**。

## 一键导航页（推荐 Safari 打开）

- 公开下载与 App 唤起导航首页：https://luna.2609026.xyz/
  - 按 ProxyPin、Quantumult X、Shadowrocket、Loon 四个独立模块分区展示；
  - 支持一键唤起对应 App 导入；
  - 备注「由香港服务器分发」。
- 安全后台入口：`https://luna.2609026.xyz/admin`（需管理密码登录；后台与公开下载页隔离）。

## 各平台链接明细

### 1. ProxyPin（当前脚本 `QQ-1350`）
- 导入配置（订阅 JSON）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json`
- 远程更新网址（`remoteUrl`）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js`
- 纯脚本下载（等价路径）：`https://luna.2609026.xyz/script.js`

### 2. Quantumult X（当前脚本 `QX-1350`）
- 重写订阅（`.conf`）：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.conf`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.js?v=QX-1350`

### 3. Shadowrocket（当前脚本 `SR-1350`）
- 模块订阅（`.sgmodule`）：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js?v=SR-1350`

### 4. Loon（当前脚本 `LN-1350`）
- 插件订阅（`.plugin`）：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.plugin`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.js?v=LN-1350`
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

## 当前版本说明（`1349`）

- 修复华为扫码登录等待一会儿就报超时错误、自动中断的问题
- 合入作者新版，修复荣耀扫码偶发卡死与九游风控提示
- 新增第三方扫码记住账号和自动续期，扫码后不用反复扫
- 修复 VIVO 网页登录授权后回不到面板或提示登录成功却进不去
- 明日之后新增九游渠道入口并更新 VIVO 适配，OPPO 保持不变
- 本次拦截规则有更新，请重新下载并导入配置文件
