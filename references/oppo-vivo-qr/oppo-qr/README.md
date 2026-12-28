# OPPO 扫码项目（源码与来源）

本目录是 **OPPO 扫码登录**的独立源码归档与参考来源说明。正式运行请继续使用仓库 `proxypin/netease-ios-all-channels.js`（或 `other-clients/` 下对应平台的脚本），本目录文件仅作查阅与来源备份。

## 一、本目录文件清单

| 文件/目录 | 说明 |
| --- | --- |
| [`oppo_qr_page_source.js`](oppo_qr_page_source.js) | 从 `proxypin/netease-ios-all-channels.js`（`QQ-1322`）按 AST 原样提取的 `OPPO_QR_PAGE_JS`：扫码弹窗页面完整前端逻辑（本地绘制二维码、定时轮询扫码状态、101001 滑块安全验证联动、扫码确认换票）。已通过 `node --check` 语法检查。 |
| [`oppo_qr_backend_core.js`](oppo_qr_backend_core.js) | 从同一主脚本原样提取的 23 段 OPPO 核心顶层函数/声明：OpenAccount 参数构建与签名（`oppoSignOpenAccount`）、加密请求（`oppoPostOpenAccount`）、授权换票（`oppoAuthorizeOpenAccount`）、会话初始化（`prepareOppoSession`）、扫码桥接动作处理（`handleOppoBridgeAction`）、游戏 SDK 登录与角色拉取等。已通过 `node --check` 语法检查。 |
| [`upstream-reference/`](upstream-reference/) | 参考来源项目 `KKeygen/idv-login` 中 OPPO 相关的 8 个原始 `.py` 源文件（按原目录结构保存、原样未改，附上游 `LICENSE`），链接见 [`upstream-reference/SOURCE_INFO.md`](upstream-reference/SOURCE_INFO.md)。 |

## 二、OPPO 扫码来源链路

- **面板与注入框架来源**：原作者 [Naptila/netease-android](https://github.com/Naptila/netease-android)。
- **渠道参数、签名与加密参考项目**：[KKeygen/idv-login](https://github.com/KKeygen/idv-login)（固定 commit `c3a72b9ae9c821cae53ab873ee543a8bd720f2ad`）。
  - 关键参考点：`DEFAULT_OPPO_BIZ_APP_KEY`（`cd73441423364d90a6ac6fe2bc727542`）对应的 OPPO OpenAccount 应用参数体系、`oppoOpenAccount/sign.py` 与 `crypto.py` 的签名/加密规则、`oppoLogin/consts.py` 的登录上下文常量。
  - 注意：上游 `idv-login` 的 OPPO 文件实现的是 WebView 网页登录（`loginResp` → `api/authorize`），**不包含二维码扫码接口**；本修改版的二维码出码与轮询为独立接入。
- **本修改版 OPPO 扫码实际流程与对接地址**：
  1. 面板弹窗请求本地桥接：`/netease-panel/api/oppo_bridge/qr_api`（非面板域名下为 `/__oppo_bridge/qr_api`）；
  2. 桥接调用 OPPO 用户中心接口生成 `qid`，本地按 `https://muc.heytap.com/v3/user-center/scancode-login?...&src=usercenter-web&qid=<qid>` 生成二维码图片（不依赖第三方二维码图片服务器）；
  3. 轮询扫码状态；遇到风控返回 `code=101001` 时展示 OPPO 官方叮当安全验证（`dx-captcha` / `https://id.heytap.com/identify-engine-web` 与滑块桥接）；
  4. 扫码确认后换取凭据并执行 OpenAccount `api/authorize` 与网易游戏登录签名，拉取游戏角色并保存账号。

## 三、上游 OPPO 参考文件直达链接（已验证 HTTP 200）

- 渠道处理器入口：`oppoChannelHandler.py` — https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoChannelHandler.py
- 登录常量：`oppoLogin/consts.py` — https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoLogin/consts.py
- OpenAccount 签名与加密：`oppoOpenAccount/sign.py`、`crypto.py` — https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoOpenAccount/sign.py 、 https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoOpenAccount/crypto.py

其余完整链接与本地路径一一对应表见 [`upstream-reference/SOURCE_INFO.md`](upstream-reference/SOURCE_INFO.md)。
