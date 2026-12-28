# 参考项目与链接地址说明（`references/`）

本文件明确回答：**本修改版的扫码登录与第三方安卓渠道登录参考了哪个项目、哪个链接，以及脚本实际对接的接口地址是什么。**
以下所有 GitHub 源码链接均已通过 HTTP 请求实测可访问（返回 200），并固定到具体 commit，不会因分支后续更新而失效。

---

## 一、扫码登录与渠道登录参考了哪个项目？

分两个层面看，链路如下：

### 1. 直接代码基础（本 fork 直接 fork / 修改的对象）

- **项目名**：`netease-android`
- **原作者**：Naptila
- **GitHub 仓库地址**：https://github.com/Naptila/netease-android
- **本 fork 仓库**：https://github.com/Lunaoc123/netease-android
- **许可协议**：GPL-3.0-only
- **说明**：本修改版的控制面板、网易 MPay 扫码自动桥接（脚本内 `netease_qr_bridge_` 桥接）、「记住扫码账号」和四平台脚本结构，直接继承并修改自 **Naptila 的原版开源项目**。
  - 原版四端脚本目录地址：
    - ProxyPin：https://github.com/Naptila/netease-android/blob/main/proxypin/netease-ios-all-channels.js
    - Quantumult X：https://github.com/Naptila/netease-android/blob/main/quantumultx/netease-ios-all-channels.js
    - Shadowrocket：https://github.com/Naptila/netease-android/blob/main/shadowrocket/netease-ios-all-channels.js
    - Loon：https://github.com/Naptila/netease-android/blob/main/loon/netease-ios-all-channels.js

### 2. 原作者 Naptila 在 README「致谢」中明确标注的上游参考开源项目

- **项目名**：`idv-login`
- **作者**：KKeygen
- **GitHub 仓库地址**：https://github.com/KKeygen/idv-login
- **许可证**：GPL-3.0（分支：`main`）
- **依据（Naptila 原版 README 致谢章节原文）**：
  > 「[KKeygen/idv-login](https://github.com/KKeygen/idv-login)：感谢该项目开源的第三方安卓渠道服登录实现与各游戏渠道配置信息。」

**结论一句话**：你的修改版直接基于 **Naptila/netease-android**（https://github.com/Naptila/netease-android）改；而扫码/第三方安卓渠道登录协议与渠道配置在原版层面参考的开源项目是 **KKeygen/idv-login**（https://github.com/KKeygen/idv-login）。

---

## 二、KKeygen/idv-login 中与扫码、登录栈、多账号和九游对应的具体源码链接

以下链接固定到 commit `c3a72b9ae9c821cae53ab873ee543a8bd720f2ad`（核验时全部返回 200）：

### 扫码 / MPay / 登录栈 / 子账号切换

| 模块 | 作用 | 固定版本源码链接 |
| --- | --- | --- |
| MPay 桥接模块 | `mpay_wasm.py`，MPay 相关桥接逻辑 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/mpay_wasm.py |
| MPay 请求策略 | `mpay_request_policy.py` | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/mpay_request_policy.py |
| 登录栈管理 | `login_stack_mgr.py`，登录方式/通道栈管理 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/login_stack_mgr.py |
| 渠道重登录 | `channel_relogin.py`，渠道续期与重登录流程 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channel_relogin.py |
| 子账号/小号管理 | `subaccounts.py`，多子账号选择逻辑（含九游/UC 多账号） | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/subaccounts.py |

### 各扫码渠道参考实现

| 渠道 | 文件链接 |
| --- | --- |
| B 站渠道扫码 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/bilibiliChannelHandler.py |
| 华为渠道 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/huaChannelHandler.py |
| 荣耀渠道 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/honorChannelHandler.py |
| QQ / 应用宝 QQ | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/qqChannelHandler.py |
| OPPO 渠道 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoChannelHandler.py |
| vivo 渠道 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoChannelHandler.py |

#### OPPO、vivo 扫码来源补充说明与独立项目目录（已收录本仓库）

- 上表中的 OPPO、vivo 链接指向的是 `idv-login` 的**渠道登录处理**实现（主要是网页登录，其中 `vivoChannelHandler.py` 仅为 252 字节的平台转发壳文件，真实通用实现在 `vivoChannelHandler_legacy.py` 与 `vivoLogin/` 目录）。
- **作者 Naptila 原版脚本本身不含 OPPO、vivo 二维码扫码弹窗**；本修改版的 OPPO 扫码（`muc.heytap.com/v3/user-center/scancode-login` 二维码 + 101001 滑块验证）与 vivo 扫码（`passport.vivo.com.cn` 的 `generateQRCode` / `checkQRCodeState` / `checkUserConfirm`）是在参考上述渠道参数与签名体系的基础上独立实现的。
- 为方便单独查看，**OPPO 和 vivo 的扫码项目源码、上游原始参考 `.py` 文件（含 LICENSE）与全部来源链接**已整理到本仓库独立目录：[`oppo-vivo-qr/`](oppo-vivo-qr/)。
  - OPPO 扫码项目直达：[`oppo-vivo-qr/oppo-qr/`](oppo-vivo-qr/oppo-qr/)（[说明文档](oppo-vivo-qr/oppo-qr/README.md)）
  - vivo 扫码项目直达：[`oppo-vivo-qr/vivo-qr/`](oppo-vivo-qr/vivo-qr/)（[说明文档](oppo-vivo-qr/vivo-qr/README.md)）

### 九游（UC / `uc_platform`）专属协议参考文件（与九游多渠道切换直接相关）

| 文件 | 对应本项目中的功能 | 固定版本源码链接 |
| --- | --- | --- |
| `ucChannel.py` | 九游短信验证码登录、`refreshLogin` 自动续期、`code=214` 多子账号选择、`serviceTicket`/`accountId` 二次提交 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/ucLogin/ucChannel.py |
| `consts.py` | 九游接口常量、`sdk-account.9game.cn` / `sdk.9game.cn` 服务地址、RSA 公钥参数 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/ucLogin/consts.py |
| `crypto.py` | 九游请求/响应的 RSA + AES 加解密 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/ucLogin/crypto.py |
| `ucChannelHandler.py` | 九游渠道处理器入口与多账号调度 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/ucChannelHandler.py |
| `subaccounts.py` | 子账号列表、切换与管理 | https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/subaccounts.py |

---

## 三、脚本实际对接的接口与页面地址（来自脚本源码常量/正则）

以下是脚本内部实际匹配或请求的网络地址（**不是参考仓库地址，而是登录协议端点**）：

### 控制面板地址

- 面板主入口：`https://mgbsdk.matrix.netease.com/netease-panel`
- ProxyPin 额外兼容面板入口：`https://muc.heytap.com/netease-panel`
- 面板内 API（脚本本地处理，不经过外部服务器）：
  - 状态与模式列表：`/api/status?game=<游戏ID>`、`/api/mode?id=<模式ID>&game=<游戏ID>`
  - 账号切换/删除：`/api/account/select?ch=<渠道>&aid=<账号ID>`、`/api/account/remove?ch=<渠道>&aid=<账号ID>`
  - 九游短信与登录：`/api/uc/send_sms`、`/api/uc/login`
  - 设备伪装切换：`/api/device_spoof?mode=off|mi15|mi18`

### 网易 MPay 原生扫码接口（iOS 客户端游戏内「扫码登录」）

脚本强制开启 MPay 原生扫码参数 `MPAY_QR_CV = "c3.15.0"` 并匹配以下接口：

| 环节 | 匹配地址（脚本正则原样） |
| --- | --- |
| 查询登录方式 | `https://service.mkey.163.com/mpay/games/<gameid>/login_methods` |
| 游戏登录配置 | `https://service.mkey.163.com/mpay/games/<gameid>/config` |
| 生成扫码二维码/票据 | `https://service.mkey.163.com/mpay/api/qrcode/create_login` |
| 轮询扫码状态 | `https://service.mkey.163.com/mpay/api/qrcode/query` |
| 扫码换取 Token | `https://service.mkey.163.com/mpay/api/users/login/qrcode/exchange_token` |

### 九游 UC 渠道加密接口地址

- 短信发送服务 `unifiedAccount.sendSmsCode`：`http://sdk-account.9game.cn/ng/client/unifiedAccount.sendSmsCode?ver=0&df=adat&os=android`
- 短信登录服务 `unifiedAccount.loginBySmsCode`：`http://sdk-account.9game.cn/ng/client/unifiedAccount.loginBySmsCode?ver=0&df=adat&os=android`
- 默认网关（含 `system.getSecurityKey`、`si.apply`、`ucid.user.refreshLogin` 等）：`http://sdk.9game.cn/ng/client/<服务名>?ver=0&df=adat&os=android`
- 说明：以上 UC 请求与响应体均按 UC 协议使用 RSA 公钥加密会话密钥 + AES-CBC 加密报文传输（对应上方 `crypto.py` / `ucChannel.py` 参考实现）。
