# 四平台远程更新与订阅地址汇总（`https://luna.2609026.xyz/`）

分发备注：以下远程更新与订阅服务均**由香港服务器 NAS 分发**。

## 一键导航页（推荐 Safari 打开）

- 公开下载与 App 唤起导航首页：https://luna.2609026.xyz/
  - 按 ProxyPin、Quantumult X、Shadowrocket、Loon 四个独立模块分区展示；
  - 支持一键唤起对应 App 导入；
  - 备注「由香港服务器分发」。
- 安全后台入口：`https://luna.2609026.xyz/admin`（需管理密码登录；后台与公开下载页隔离）。

## 各平台链接明细

### 1. ProxyPin（当前脚本 `QQ-1358`）
- 导入配置（订阅 JSON）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json`
- 远程更新网址（`remoteUrl`）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js`
- 纯脚本下载（等价路径）：`https://luna.2609026.xyz/script.js`

### 2. Quantumult X（当前脚本 `QX-1358`）
- 重写订阅（`.conf`）：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.conf`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.js?v=QX-1358`

### 3. Shadowrocket（当前脚本 `SR-1358`）
- 模块订阅（`.sgmodule`）：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js?v=SR-1358`

### 4. Loon（当前脚本 `LN-1358`）
- 插件订阅（`.plugin`）：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.plugin`
- 内嵌远程脚本地址：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.js?v=LN-1358`
- Loon 插件已包含抖音接口 `/netease-panel/api/(?:uc|m233|douyin)/` 的 `requires-body=true` 规则，确保九游、233乐园与抖音短信登录参数正确传递。

## 仓库内直连脚本与配置（GitHub Raw + 国内防 DNS 污染镜像备用）

> 大陆部分地区运营商 DNS 会污染 `raw.githubusercontent.com`（解析到错误 IP 或连接超时）。若下方 GitHub Raw 直链打不开，直接改用对应的 `fastly.jsdelivr.net` 或 `cdn.jsdelivr.net` 备用镜像链接（国内 DNS 解析正常，已实测返回与 `main` 分支完全一致的 1358 文件）。

### GitHub Raw 直链（海外或网络畅通时）
- ProxyPin `.js`：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.js
- ProxyPin `.json`：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.json
- Quantumult X `.js`：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/quantumultx/netease-ios-all-channels.js
- Quantumult X `.conf`：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/quantumultx/netease-ios-all-channels.conf
- Shadowrocket `.js`：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.js
- Shadowrocket `.sgmodule`：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.sgmodule
- Loon `.js`：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/loon/netease-ios-all-channels.js
- Loon `.plugin`：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/loon/netease-ios-all-channels.plugin

### 国内防 DNS 污染备用镜像一（fastly.jsdelivr.net）
- ProxyPin `.js`：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/proxypin/netease-ios-all-channels.js
- ProxyPin `.json`：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/proxypin/netease-ios-all-channels.json
- Quantumult X `.js`：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/quantumultx/netease-ios-all-channels.js
- Quantumult X `.conf`：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/quantumultx/netease-ios-all-channels.conf
- Shadowrocket `.js`：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/shadowrocket/netease-ios-all-channels.js
- Shadowrocket `.sgmodule`：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/shadowrocket/netease-ios-all-channels.sgmodule
- Loon `.js`：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/loon/netease-ios-all-channels.js
- Loon `.plugin`：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/loon/netease-ios-all-channels.plugin

### 国内防 DNS 污染备用镜像二（cdn.jsdelivr.net）
- ProxyPin `.js`：https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/proxypin/netease-ios-all-channels.js
- Quantumult X `.js`：https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/quantumultx/netease-ios-all-channels.js
- Shadowrocket `.js`：https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/shadowrocket/netease-ios-all-channels.js
- Loon `.js`：https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/loon/netease-ios-all-channels.js

## 重要更新时「重新获取配置文件」直达链接

当面板顶部出现「重要更新：需重新获取并导入配置文件」常驻横幅时，点击横幅中的「重新获取配置文件」按钮即可跳转到当前平台的配置文件链接（与以下一致）：

- ProxyPin `.json`：https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json
- Quantumult X `.conf`：https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.conf
- Shadowrocket `.sgmodule`：https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule
- Loon `.plugin`：https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.plugin

远端版本与通知清单（GitHub Raw，面板自动读取，无需手动访问）：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/version.json
  - 防 DNS 污染备用镜像（`raw.githubusercontent.com` 被污染时可手动核对）：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/version.json

## 当前版本说明（`1358`）

- 检查更新多线路同时测速取最新，告别转圈和网络异常报错
- 合入作者九游二次安全验证与扫码续期，修复验证回跳卡死
- 修复华为荣耀扫码超时中断，优化已存账号下拉与备注保活
- 恢复各端网页标题后缀，网页登录按钮与扫码登录同款
- 去掉 OPPO 页面的参考来源小字，面板界面更干净清爽
- 本次只更新脚本，1354起不用重导配置，更早版本建议补导一次

配置规则自 1354 起未变化：1354 及以后版本点「同步脚本」即可生效，不需要重新导入配置；更早版本建议补导一次最新配置。在面板更新日志中，近期多条中间版本已合并为上面这一条。
