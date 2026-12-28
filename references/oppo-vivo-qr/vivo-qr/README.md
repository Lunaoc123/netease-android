# vivo 扫码项目（源码与来源）

本目录是 **vivo 扫码登录**的独立源码归档与参考来源说明。正式运行请继续使用仓库 `proxypin/netease-ios-all-channels.js`（或 `other-clients/` 下对应平台的脚本），本目录文件仅作查阅与来源备份。

## 一、本目录文件清单

| 文件/目录 | 说明 |
| --- | --- |
| [`vivo_qr_page_source.js`](vivo_qr_page_source.js) | 从 `proxypin/netease-ios-all-channels.js`（`QQ-1322`）按 AST 原样提取的 `VIVO_QR_LIB_JS`（本地二维码绘制库）与 `VIVO_QR_PAGE_JS`（扫码弹窗完整前端逻辑：出码、刷新、扫码状态轮询、确认登录）。已通过 `node --check` 语法检查。 |
| [`vivo_qr_backend_core.js`](vivo_qr_backend_core.js) | 从同一主脚本原样提取的 16 个 vivo 核心顶层函数：扫码接口转发（`vivoHandleQrApi`、`vivoFetchHop`）、扫码完成换票（`vivoHandleComplete`、`vivoFinalizeLogin`）、登录回调处理（`handleVivoCallbackResponse`）、小号拉取与重试（`vivoFetchSubAccounts`、`vivoFetchSubAccountsWithRetry`）与子账号切换（`vivoUseSubAccount`）等。已通过 `node --check` 语法检查。 |
| [`upstream-reference/`](upstream-reference/) | 参考来源项目 `KKeygen/idv-login` 中 vivo 相关的 5 个原始 `.py` 源文件（按原目录结构保存、原样未改，附上游 `LICENSE`），链接见 [`upstream-reference/SOURCE_INFO.md`](upstream-reference/SOURCE_INFO.md)。 |

## 二、vivo 扫码来源链路

- **面板与注入框架来源**：原作者 [Naptila/netease-android](https://github.com/Naptila/netease-android)。
- **渠道登录参数与小号拉取参考项目**：[KKeygen/idv-login](https://github.com/KKeygen/idv-login)（固定 commit `c3a72b9ae9c821cae53ab873ee543a8bd720f2ad`）。
  - 关键参考点：`passport.vivo.com.cn` 登录体系、`client_id=67` 与 `https://joint.vivo.com.cn/game-subaccount-login?from=login` 跳转参数、登录后拉取游戏小号列表的处理逻辑。
  - 重要细节：上游仓库的 `vivoChannelHandler.py` 只是一个 252 字节的转发入口文件，**真正实现位于 `vivoChannelHandler_legacy.py`（非 Windows 平台）和 `vivoChannelHandler_windows.py`（Windows 平台）以及 `vivoLogin/` 目录下**。本目录 `upstream-reference/` 已把入口和通用实现一并收录。上游 vivo 主体同样是网页登录，二维码扫码接口为本修改版独立接入。
- **本修改版 vivo 扫码实际流程与对接地址**：
  1. 面板弹窗通过本地桥接请求 vivo 通行证官方扫码三步接口（域名 `https://passport.vivo.com.cn`，带同源 `Origin`/`Referer`）：
     - 生成二维码：`POST /pass/QRCode/login/generateQRCode`
     - 查询扫码状态：`POST /pass/QRCode/login/checkQRCodeState`
     - 确认用户登录：`POST /pass/QRCode/login/checkUserConfirm`
  2. 拿到票据后访问 `https://passport.vivo.com.cn/v3/web/login/authorize` 完成授权回调，获取 Cookie / openid；
  3. 请求 `joint.vivo.com.cn` 拉取小号列表（失败时有限次数内部重试并显示 HTTP 状态码与错误原因），按所选小号换票并保存账号。

## 三、上游 vivo 参考文件直达链接（已验证 HTTP 200）

- 转发入口：`vivoChannelHandler.py` — https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoChannelHandler.py
- 真实通用实现：`vivoChannelHandler_legacy.py` — https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoChannelHandler_legacy.py
- 核心登录实现：`vivoLogin/vivoChannel_legacy.py` — https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoLogin/vivoChannel_legacy.py
- 小号管理：`vivoLogin/subaccounts.py` — https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoLogin/subaccounts.py

其余完整链接与本地路径一一对应表见 [`upstream-reference/SOURCE_INFO.md`](upstream-reference/SOURCE_INFO.md)。
