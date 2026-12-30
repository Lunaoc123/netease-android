# netease-android（Lunaoc123 修改开源版 · ProxyPin 魔改版）

> 本项目是基于原作者 **Naptila** 开源项目的二次修改版本（衍生作品），当前发布版本脚本标识为 **`QQ-1343`**。
> 协议：**GPL-3.0-only**（GNU General Public License v3.0，协议全文见 [`LICENSE`](LICENSE)，与原版保持一致）。
> 补充条款与声明（使用条款、免责声明、隐私说明、第三方声明、开源补充说明）见 [`terms/`](terms/) 文件夹（不改变 GPL-3.0 软件许可条款）。

## 原作者与原项目信息

- **原作者**：**Naptila**
- **原作者 GitHub 仓库**：https://github.com/Naptila/netease-android
- **原作者哔哩哔哩**：https://space.bilibili.com/330170655
- **原项目个人主页**：https://github.com/Naptila

感谢原作者 Naptila 的开源工作。本修改版完整保留原作者署名、GitHub 仓库地址、开源协议与原始说明（原版 README 见本文末尾附录）。


## 仓库目录结构（按模块分文件夹整理）

本仓库把四平台脚本、新增条款、参考来源、AI 提示词与说明文档分别放在独立文件夹中：

| 分区 / 文件夹 | 内容说明 |
| --- | --- |
| [`proxypin/`](proxypin/) | **ProxyPin 独立专区**：魔改脚本（`QQ-1343`）与导入 JSON（`remoteUrl` 已指向 NAS 新域名并内联最新脚本） |
| [`other-clients/`](other-clients/) | **Quantumult X / Shadowrocket / Loon 合集专区**（三端统一放在这个独立文件夹下，内部再按平台分子文件夹，互不混杂） |
| ├─ [`other-clients/quantumultx/`](other-clients/quantumultx/) | Quantumult X 魔改脚本（`QX-1343`）与重写配置 `.conf` |
| ├─ [`other-clients/shadowrocket/`](other-clients/shadowrocket/) | Shadowrocket 魔改脚本（`SR-1343`）与模块 `.sgmodule` |
| └─ [`other-clients/loon/`](other-clients/loon/) | Loon 魔改脚本（`LN-1343`）与插件 `.plugin`（含抖音 `requires-body=true` 修复） |
| [`terms/`](terms/) | **独立条款分区**：使用条款、免责声明、隐私说明、第三方声明、GPL-3.0 开源补充说明（不改变 GPL-3.0 软件许可条款） |
| [`references/`](references/) | **参考与指南独立分区**：扫码登录参考项目/链接说明（`REFERENCE_PROJECTS.md`）、OPPO 与 vivo 扫码项目源码及来源独立子目录（[`references/oppo-vivo-qr/`](references/oppo-vivo-qr/)）与九游多渠道切换指南（`UC_MULTI_ACCOUNT_GUIDE.md`） |
| [`docs/`](docs/) | **文档独立分区**：四端远程更新/订阅链接汇总（`REMOTE_UPDATE_URLS.md`）与本地测试报告（`TEST_REPORT.md`） |
| [`version.json`](version.json) / [`CHANGELOG.md`](CHANGELOG.md) | 远端版本与重要更新清单（供面板「检查更新」与「重要更新通知」读取）及同步更新日志 |
| [`ai-prompts/`](ai-prompts/) | **AI 提示词独立分区**：AI 辅助开发说明与代表性提示词（`README.md`） |

## 扫码登录参考来源与九游多渠道切换（速览）

### 扫码登录参考的是哪个项目、哪个链接？

- **直接代码基础（本 fork 的原项目）**：**Naptila / netease-android** —— https://github.com/Naptila/netease-android
  - 控制面板、网易 MPay 扫码自动桥接与四平台扫码框架均直接继承修改自该项目。
- **上游参考开源项目（原作者 README「致谢」明确标注）**：**KKeygen / idv-login** —— https://github.com/KKeygen/idv-login
  - 原作者 Naptila README 致谢原文：「感谢该项目开源的第三方安卓渠道服登录实现与各游戏渠道配置信息。」
  - 九游 SMS / `refreshLogin` / 子账号与 MPay 桥接等具体参考文件链接（全部已验证 200）见：[`references/REFERENCE_PROJECTS.md`](references/REFERENCE_PROJECTS.md)。

### OPPO、vivo 扫码项目与来源（已放进本仓库独立目录）

- **OPPO、vivo 扫码独立目录**：[`references/oppo-vivo-qr/`](references/oppo-vivo-qr/)
  - **OPPO 扫码项目**：[`references/oppo-vivo-qr/oppo-qr/`](references/oppo-vivo-qr/oppo-qr/)（含扫码弹窗前端源码、签名/桥接/换票核心函数、上游 OPPO 参考源码及原始链接）
  - **vivo 扫码项目**：[`references/oppo-vivo-qr/vivo-qr/`](references/oppo-vivo-qr/vivo-qr/)（含扫码弹窗前端源码、二维码三步接口/换票/拉小号核心函数、上游 vivo 参考源码及原始链接）
- **如实来源说明**：作者 Naptila 原版不含 OPPO、vivo 扫码弹窗，这两个扫码为本修改版额外实现；其渠道参数、签名加密与小号逻辑参考了上游开源项目 [KKeygen/idv-login](https://github.com/KKeygen/idv-login)（详见目录内 `README.md` 和 `SOURCE_INFO.md`，所有链接均已实测返回 200）。本目录仅作源码与来源归档，**不影响**四端正式脚本与远程更新。

### 九游（`uc_platform`）多渠道切换

- **支持游戏**：光·遇（`ma75`）、第五人格（`h55`）、实况足球（`ma78`）；其余未配置九游的游戏不会在面板显示九游选项。
- **九游 ↔ 其他渠道切换**：在面板选游戏后点「九游渠道服」短信登录即激活九游；切换其他渠道模式时，`uni_sauth` 只注入当前激活模式的会话并重签名，互不串号。
- **九游多账号/多子账号切换**：支持保存多个九游手机号一键切换（`/api/account/select`）；同一手机号下有多个子账号（上游返回 `code=214`）时，面板列出「主号/小号」候选供选择后按 `accountId` 独立保存；`sid` 过期自动走 `refreshLogin` 续期且不会产生重复账号条目。
- 详细原理与操作步骤见：[`references/UC_MULTI_ACCOUNT_GUIDE.md`](references/UC_MULTI_ACCOUNT_GUIDE.md)。

### 三端脚本大小与 SHA-256 核对值（对应线上 NAS（PP QQ-1343 / QX-1343 / SR-1343 / LN-1343））

  - ProxyPin `QQ-1343`：399,659 字节；SHA-256 `5ab5d7482935e532c89f94f1a28b387442fe30b0459dd9c2c31b748b69b91f54`
  - Quantumult X `QX-1343`：369,362 字节；SHA-256 `697e3f7f42997a2b5c9f784829995b06dba025821acaad8ef9c44da82580e0c0`
  - Shadowrocket `SR-1343`：374,494 字节；SHA-256 `27d4a4f03c7ec4f1b623d9c1e67238ee8c174c29a5b7d132010202529a6f02d4`
  - Loon `LN-1343`：374,041 字节；SHA-256 `d35d70bf1a222013c091086954c3e1225ab10db2c463f8eb260644cb437abcd1`












## 本修改版开源内容

- ProxyPin 修改后纯源码脚本：[`proxypin/netease-ios-all-channels.js`](proxypin/netease-ios-all-channels.js)
  - 直链（可用于 ProxyPin 远程更新）：`https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.js`
  - 文件大小：399,659 字节；SHA-256：`5ab5d7482935e532c89f94f1a28b387442fe30b0459dd9c2c31b748b69b91f54`
- ProxyPin 导入配置 JSON：[`proxypin/netease-ios-all-channels.json`](proxypin/netease-ios-all-channels.json)
  - 仓库内该 JSON 的 `remoteUrl` 已指向香港服务器 NAS 远程更新地址 `https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js`（由香港服务器分发）；内联 `script` 也已同步为最新 `QQ-1343` 源码，即使离线或 GitHub 源拉取较慢也可直接导入。
- Quantumult X 魔改源码与配置（`QX-1343`）：[`other-clients/quantumultx/netease-ios-all-channels.js`](other-clients/quantumultx/netease-ios-all-channels.js) / [`netease-ios-all-channels.conf`](other-clients/quantumultx/netease-ios-all-channels.conf)
  - GitHub 纯源码直链：`https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/quantumultx/netease-ios-all-channels.js`
  - 配置内 `script-path` 远程更新脚本地址已指向 NAS：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.js?v=QX-1343`
- Shadowrocket 魔改源码与模块（`SR-1343`）：[`other-clients/shadowrocket/netease-ios-all-channels.js`](other-clients/shadowrocket/netease-ios-all-channels.js) / [`netease-ios-all-channels.sgmodule`](other-clients/shadowrocket/netease-ios-all-channels.sgmodule)
  - GitHub 纯源码直链：`https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.js`
  - 模块内 `script-path` 远程更新脚本地址已指向 NAS：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js?v=SR-1343`
- Loon 魔改源码与插件（`LN-1343`）：[`other-clients/loon/netease-ios-all-channels.js`](other-clients/loon/netease-ios-all-channels.js) / [`netease-ios-all-channels.plugin`](other-clients/loon/netease-ios-all-channels.plugin)
  - GitHub 纯源码直链：`https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/loon/netease-ios-all-channels.js`
  - 插件内 `script-path` 远程更新脚本地址已指向 NAS：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.js?v=LN-1343`
  - Loon 插件对 `/netease-panel/api/(?:uc|m233|douyin)/` 接口组统一开启 `requires-body=true`（九游、233乐园、抖音短信 body 均完整传递），普通面板请求不强制读 body。
- 修改声明与版权说明：[`NOTICE`](NOTICE)
- AI 辅助说明与提示词：[`ai-prompts/README.md`](ai-prompts/README.md)


### NAS 远程更新与订阅地址（`https://luna.2609026.xyz` · 由香港服务器 NAS 分发）

- **统一一键导入与下载导航页（推荐 Safari 打开）**：https://luna.2609026.xyz/
  - 页面按 ProxyPin、Quantumult X、Shadowrocket、Loon 独立分区，支持一键唤起对应 App 导入，也可复制下方订阅链接手动导入。管理后台已移至 `/admin` 并受密码保护，公开页仅提供下载与导入。
- **ProxyPin**
  - 导入配置（订阅网址，含内联脚本兜底 + 新域名 `remoteUrl`）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json`
  - 远程更新网址（`remoteUrl`）：`https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js`
- **Quantumult X（重写引用）**
  - 订阅网址（`.conf`）：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.conf`
  - 内嵌远程脚本网址：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.js?v=QX-1343`
- **Shadowrocket（模块）**
  - 订阅网址（`.sgmodule`）：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule`
  - 内嵌远程脚本网址：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js?v=SR-1343`
- **Loon（插件）**
  - 订阅网址（`.plugin`）：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.plugin`
  - 内嵌远程脚本网址：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.js?v=LN-1343`

> 提示：从上述新域名配置/JSON 导入后，App 内记录的远程更新地址与脚本地址都会使用 `https://luna.2609026.xyz`。若此前导入过旧 IP 地址的订阅，建议改用上述新域名地址重新导入一次。


### 当前版本 1343 更新说明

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


## 本修改版主要改动摘要

1. 液态玻璃风格面板封面，适配平板横屏与手机竖屏；右上角保留抖音群直达链接（已去除原作者 GitHub 与 Bilibili 快捷按钮）。
2. 面板内增加「问题反馈与交流群」入口（反馈通道、QQ 交流群、抖音交流群），页脚标注原作者与修改说明。
3. 保留国密 SM3/SM4、全字段脱敏与小米 15 / 小米 18 设备伪装逻辑。
4. OPPO、vivo 扫码登录：完整采用作者 v2.1.4 原版二维码登录实现（未更改协议与参数），点「登录」优先弹码并保留网页登录备用入口。
5. VIVO 网页回调拉取小号重试与失败详情诊断；抖音渠道服、233 乐园等渠道与游戏适配（详见脚本版本说明）。
6. 自建远程更新与备份机制（默认关闭原作者自动同步，避免远程更新覆盖本修改版内容）。

## AI 提示与稳定性声明

- **脚本内 AI 字样核查说明**：四端脚本源码及配置中均无第三方 AI 品牌名称字样；仅面板底部保留「部分功能由 AI 生成存在版本不稳定因素」提示（按要求完整保留，不删除）。
- **部分功能由 AI 生成存在版本不稳定因素**：本修改版包含由 AI 辅助生成或重构的代码，虽然已通过本地模拟器回归、端到端测试与真网滑块代理验证，但渠道方风控和接口随时可能变化，实际稳定性以你的真机环境为准。
- 详细 AI 提示词示例、使用注意与安全规范请查看 **[`ai-prompts/README.md`](ai-prompts/README.md)**。

## 开源协议（License）

- 原项目采用 **GNU General Public License v3.0**（脚本头标注 `SPDX-License-Identifier: GPL-3.0-only`）。
- 本修改版作为原项目的衍生作品，**继续采用 GPL-3.0-only 开源协议**发布；完整协议文本原样保存在 [`LICENSE`](LICENSE) 文件中（未做任何删改）。
- 二次修改部分的著作权与许可同样受 GPL-3.0 约束：你可以自由使用、研究、修改和再分发本修改版，但再分发时必须附带 `LICENSE` 协议全文、保留原作者 Naptila 的署名与本修改说明（[`NOTICE`](NOTICE)），并将你修改后的源代码以相同协议公开。
- 另请注意原作者在下方原版 README 中关于项目用途与安全提示的说明。

---

## 附录：原作者原版 README（原文保留，其中链接与配置以原版作者发布为准）

# netease-android

> [!WARNING]
> **本项目完全免费，禁止用于任何商业用途。**<br>
> **本项目为个人独立开源项目，与网易（NetEase）及各渠道平台官方均无任何关联。**<br>
> **安全提示：请务必仅从本仓库或下方列出的官方镜像获取配置与脚本，切勿使用他人转发、网盘/群文件或付费购买的魔改脚本，详见 [账号安全与防盗号建议](#账号安全与防盗号建议)。**

在不越狱、不修改 IPA、不重签名客户端的前提下，通过 **Quantumult X**、**Shadowrocket**、**Loon** 或 **ProxyPin**（免费）规则，使 iOS 原版网易客户端切换登录**安卓官服**或**第三方安卓渠道服**（免登录官服账号），并通用开启网易 MPay 原生扫码登录。

## 支持范围

| 游戏 | Game ID | 支持模式 |
| --- | --- | --- |
| **《光·遇》国服** | `ma75` | 网易官服iOS（默认）、网易官服安卓、4399、B 站、华为、荣耀、VIVO（支持小号切换）、应用宝（微信 / QQ）、九游（短信登录）、233 乐园 |
| **《明日之后》国服** | `g66` | 网易官服iOS（默认）、网易官服安卓、4399、华为、荣耀、VIVO（支持小号切换）、OPPO（支持小号切换）、应用宝（微信 / QQ） |
| **《第五人格》国服** | `h55` | 网易官服iOS（默认）、网易官服安卓、4399、B 站、华为、荣耀、VIVO（支持小号切换）、OPPO（支持小号切换）、应用宝（微信 / QQ）、九游（短信登录） |
| **《阴阳师》国服** | `g37` | 网易官服iOS（默认）、网易官服安卓、4399、B 站、华为、荣耀、VIVO（支持小号切换）、OPPO（支持小号切换）、应用宝（微信 / QQ） |
| **《蛋仔派对》国服** | `u5` | 网易官服iOS（默认）、网易官服安卓、4399、华为、荣耀、VIVO（支持小号切换）、OPPO（支持小号切换）、应用宝（微信 / QQ）、快手、233 乐园 |
| **《实况足球》国服** | `ma78` | 网易官服iOS（默认）、网易官服安卓、华为、荣耀、VIVO（支持小号切换）、九游（短信登录） |
| **其他网易 MPay 游戏** | 通用 | 强制开启原生「扫码登录」入口 |

## Quantumult X 配置

1. 在 **设置 -> MitM** 中生成、安装并前往 iOS `设置 -> 通用 -> 关于本机 -> 证书信任设置` 信任根证书。
2. 在 **设置 -> 重写 -> 引用 -> `+`** 中添加以下任一订阅链接：
   > **备注**：下载链接已切换为本仓库账号（`Lunaoc123`）；标注「由香港服务器分发」的链接由香港节点服务器直接分发。本仓库内四端配置与导入 JSON 的远程更新地址（`script-path` / `remoteUrl`）均已接入 `https://luna.2609026.xyz`（香港服务器分发，海外同样可访问），从 GitHub 或海外 CDN 镜像下载配置后也会从该 NAS 地址拉取魔改脚本。
   - **GitHub 下载（本仓库 · 海外直连）**：
     ```text
     https://raw.githubusercontent.com/Lunaoc123/netease-android/main/quantumultx/netease-ios-all-channels.conf
     ```
   - **海外 CDN 镜像下载（jsDelivr 加速 · 由香港服务器同步分发仓库配置）**：
     ```text
     https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/quantumultx/netease-ios-all-channels.conf
     ```
3. 开启 **MitM** 与 **重写** 总开关。

## Shadowrocket 配置

1. 在 **配置 -> 当前配置 `(i)` -> HTTPS 解密** 中开启开关，生成、安装并在 iOS 证书信任设置中信任 CA 证书。
2. 在 **配置 -> 模块 -> `+`** 中添加并启用以下任一模块链接：
   > **备注**：下载链接已切换为本仓库账号（`Lunaoc123`）；标注「由香港服务器分发」的链接由香港节点服务器直接分发。本仓库内四端配置与导入 JSON 的远程更新地址（`script-path` / `remoteUrl`）均已接入 `https://luna.2609026.xyz`（香港服务器分发，海外同样可访问），从 GitHub 或海外 CDN 镜像下载配置后也会从该 NAS 地址拉取魔改脚本。
   - **GitHub 下载（本仓库 · 海外直连）**：
     ```text
     https://raw.githubusercontent.com/Lunaoc123/netease-android/main/shadowrocket/netease-ios-all-channels.sgmodule
     ```
   - **海外 CDN 镜像下载（jsDelivr 加速 · 由香港服务器同步分发仓库配置）**：
     ```text
     https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/shadowrocket/netease-ios-all-channels.sgmodule
     ```
3. 首页 **「全局路由」** 建议设为 **直连**（首次拉取远程模块与脚本缓存后即可全程直连）。

## Loon 配置

1. 在 **配置 -> 证书管理** 中生成、安装并前往 iOS `设置 -> 通用 -> 关于本机 -> 证书信任设置` 信任 CA 证书，并开启 **MITM** 与 **脚本** 开关。
2. 在 **配置 -> 插件 -> `+`** 中添加并启用以下任一插件链接：
   > **备注**：下载链接已切换为本仓库账号（`Lunaoc123`）；标注「由香港服务器分发」的链接由香港节点服务器直接分发。本仓库内四端配置与导入 JSON 的远程更新地址（`script-path` / `remoteUrl`）均已接入 `https://luna.2609026.xyz`（香港服务器分发，海外同样可访问），从 GitHub 或海外 CDN 镜像下载配置后也会从该 NAS 地址拉取魔改脚本。
   - **GitHub 下载（本仓库 · 海外直连）**：
     ```text
     https://raw.githubusercontent.com/Lunaoc123/netease-android/main/loon/netease-ios-all-channels.plugin
     ```
   - **海外 CDN 镜像下载（jsDelivr 加速 · 由香港服务器同步分发仓库配置）**：
     ```text
     https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/loon/netease-ios-all-channels.plugin
     ```

## ProxyPin 配置（免费）

> [!CAUTION]
> **必看安全提示**：ProxyPin 默认内置的根证书与私钥对**所有用户完全相同且已在开源仓库公开**。直接安装并信任默认证书会导致严重中间人劫持风险（即使关闭 ProxyPin 也会长期存在）。**安装前务必先点「重新生成根证书」**，切勿直接安装默认证书！<br>
> 若此前已安装过默认根证书（名称仅显示为 `ProxyPin CA` 且不带日期与随机后缀），请先前往 iOS `设置 -> 通用 -> VPN 与设备管理` **删除旧描述文件**，再按下方步骤重新生成并安装。

1. 在 App Store 下载安装 **ProxyPin**（国区可免费下载）。
2. 打开 ProxyPin，进入底部 **设置 -> HTTPS 代理**：
   1. **先点击「重新生成根证书」并确认**（在本机生成专属的独立根证书与私钥，名称会带有日期与随机码，如 `ProxyPin CA (YYYY-MM-DD,XXXXXX)`）；
   2. 开启 **启用 HTTPS 代理** 开关；
   3. 点击 **安装根证书** 安装刚生成的新描述文件，并前往 iOS `设置 -> 通用 -> 关于本机 -> 证书信任设置` 开启完全信任。
3. 使用 Safari 下载以下任一脚本配置文件（保存到「文件」）：
   > **备注**：下载链接已切换为本仓库账号（`Lunaoc123`）；标注「由香港服务器分发」的链接由香港节点服务器直接分发。本仓库内四端配置与导入 JSON 的远程更新地址（`script-path` / `remoteUrl`）均已接入 `https://luna.2609026.xyz`（香港服务器分发，海外同样可访问），从 GitHub 或海外 CDN 镜像下载配置后也会从该 NAS 地址拉取魔改脚本。
   - **GitHub 下载（本仓库 · 海外直连）**：
     ```text
     https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.json
     ```
   - **香港服务器分发 · 配置文件直链（由香港服务器分发）**：
     ```text
     https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json
     ```
   - **GitHub 纯脚本源码（.js）**：
     ```text
     https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.js
     ```
   - **香港服务器分发 · 纯脚本源码直链（由香港服务器分发）**：
     ```text
     https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js
     ```
4. 在底部 **配置 -> 脚本**（或左上角抽屉菜单 -> **脚本**）中开启 **启用脚本工具**，点击 **导入** 选择刚下载的 `netease-ios-all-channels.json` 并确认该脚本已开启。

## 使用方法

1. **先开启（或重连）** Quantumult X / Shadowrocket / Loon / ProxyPin，再打开游戏。
   > 如果开启代理工具前游戏已在后台运行，请先**彻底划掉游戏后台并重新打开**，否则可能出现「扫码登录」无法拉出或规则不生效的问题。
2. 用 **Safari** 打开控制面板，顶部选择游戏并切换模式或完成对应渠道登录（也可直接点击面板中的 **「打开游戏 ↗」** 跳转对应游戏）：
   ```text
   https://mgbsdk.matrix.netease.com/netease-panel
   ```
3. 返回游戏登录（保持代理工具运行的情况下，在面板换号或切换模式一般无需划掉后台重启，在游戏内重新登录即可；如状态未刷新再划掉后台重开）：
   - **网易官服iOS（默认）**：保留原生 iOS 端登录，不改写平台。
   - **网易官服安卓**：在面板切换为 **「网易官服安卓」** 后，正常登录网易官服账号即可进入安卓官服；使用游戏内「扫码登录」扫第三方安卓渠道服也会自动切安卓。
   - **第三方安卓渠道服**：在面板选择对应渠道并添加账号（每个渠道支持保存与一键切换多个账号），游戏登录页点击 **「渠道服秒登(扫码)」** 或 **「扫码登录」** 即可免官服号进服（未重启游戏直接返回时，按钮名称可能仍显示为「扫码登录」，直接点击同样生效）。
   - **记住扫码账号（可选）**：在面板顶部开启 **「记住扫码账号」** 后，原生扫码登录会持久化保存账号，下次重启游戏免扫码（对所有网易 MPay 游戏生效）。
4. 游玩期间请保持代理工具开启（网易与国内域名均走直连，不消耗节点流量；关闭后渠道服二次鉴权或重启登录会失败）。

> [!IMPORTANT]
> 请勿在安卓官服或第三方渠道服模式下通过 iOS App Store 进行游戏内充值，充值请使用安卓端或对应渠道官方充值入口。

## 账号安全与防盗号建议

> [!CAUTION]
> 代理脚本在开启 HTTPS 解密（MitM）后可以读取并改写命中域名的登录请求。一旦导入被他人篡改、植入窃密代码的恶意脚本，你的渠道账号登录态（Token / Cookie / 会话凭据）可能会被静默外发，从而导致**账号被盗**。使用前请务必注意以下事项：

1. **只从官方唯一可信来源获取规则与脚本**
   - 本修改版仅通过 GitHub 仓库（`https://github.com/Lunaoc123/netease-android` / `https://raw.githubusercontent.com/Lunaoc123/netease-android/...`）、jsDelivr CDN 镜像（`https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/...`）以及 ProxyPin 香港服务器分发节点（`https://luna.2609026.xyz/netease/proxypin/...`）分发；原作者官方渠道为 `github.com/Naptila/netease-android` 与 `dl.naptila.cc`。
   - **切勿**导入或购买来自闲鱼、贴吧、小红书、B 站私信、QQ/微信群、网盘或第三方搬运站的「打包版 / 整合版 / 懒人版 / 付费版」配置文件或 `.js` 脚本。
2. **有条件推荐自行 Fork 托管**
   - 如果有 GitHub 账号且具备一定动手能力，**推荐先 Fork 本项目到自己的仓库**，核对代码无误后将订阅/配置中的 `raw.githubusercontent.com` 链接替换为自己仓库的地址（或托管到自己可控的存储/镜像），后续拉取上游更新前先对比 Diff 再同步，从源头杜绝脚本被他人篡改的风险。
3. **务必使用本机独立生成的 CA 根证书**
   - **ProxyPin 用户**：ProxyPin 默认根证书与私钥全网共享且已公开，**严禁直接信任默认证书**；务必先在 `设置 -> HTTPS 代理` 中点击 **「重新生成根证书」** 再安装信任（若已安装默认证书，请先在 iOS `VPN 与设备管理` 中删除旧描述文件）。
   - **Quantumult X / Shadowrocket / Loon 用户**：三者在客户端内点击「生成证书」时均会本机随机生成独立私钥，但**切勿**直接信任他人分享的「懒人整套配置」里自带的 `ca-p12` 证书，请始终使用自己设备本地生成的根证书。
4. **导入前核对脚本地址与内容**
   - **Quantumult X / Shadowrocket / Loon**：添加远程订阅后，查看配置中的 `script-path` 或重写脚本链接，确认域名严格为 `raw.githubusercontent.com/Lunaoc123/netease-android/`、`cdn.jsdelivr.net/gh/Lunaoc123/`、`luna.2609026.xyz` 或你自己仓库的地址，谨防拼写相似的仿冒域名。
   - **ProxyPin（重点警惕）**：ProxyPin 的 `.json` 文件支持**直接内联完整的 `script` 代码**，即使文件名相同，他人发来的文件也可能已被暗中注入盗号逻辑或删除 `remoteUrl`。请务必亲自从上方官方链接或自己 Fork 的仓库下载，不要直接导入别人转发的 `.json` 文件。
   - **核对 MitM 域名**：不要使用附带来源不明脚本、或无故要求开启全局 `*` HTTPS 解密的配置。
5. **保护敏感凭据，不要外发抓包或配置**
   - **切勿**向陌生人发送抓包记录（`.har`、代理请求日志）、本地存储备份或导出后的个人配置，这些内容往往包含有效的 `access_token`、`Cookie`、`sessionid` 等登录凭据。
   - 不要轻信「远程帮你配置」「代登」「扫码代上号」等操作。
6. **日常自查与疑似中招后的应急处理**
   - 本项目所有登录请求均**直连**网易官方与对应渠道官方接口，不会向任何第三方服务器上传账号凭据。若在代理工具的请求记录中发现脚本向陌生域名外发数据，请立即停用并删除。
   - 如曾使用过来路不明的脚本或怀疑凭据泄露：
     1. 立即删除不明模块/规则/脚本，并在控制面板中点击账号右侧 `×` 清除本地保存的登录态；
     2. 立即前往对应渠道（华为、荣耀、VIVO、OPPO、B 站、4399、微信/QQ、九游、233 乐园、快手等）及网易官方 App/官网**修改密码**、**踢出异常登录设备**，并开启设备锁或二次验证；
     3. 确认已切换回本仓库官方源后再重新登录。

## 致谢

- [KKeygen/idv-login](https://github.com/KKeygen/idv-login)：感谢该项目开源的第三方安卓渠道服登录实现与各游戏渠道配置信息。

---

## 免责声明

一旦下载、导入或使用本项目脚本与配置，即视为您已充分阅读并同意以下条款：

- **使用范围**：本项目仅供个人学习交流及跨平台游玩本人合法持有的游戏账号，请遵守对应游戏的用户协议。
- **风险说明**：本项目仅在本地代理层改写登录请求，全程不修改游戏客户端文件，正常使用至今尚未收到封号反馈；但由于属于第三方辅助工具，无法保证完全不受官方后续策略变动影响，**请自行评估并承担使用风险**。
- **隐私与关联声明**：本项目与网易及各渠道官方均无任何隶属、合作或授权关系；渠道登录凭据仅保存在本地代理工具存储（`netease_ios_all_channels`）中，可随时在控制面板点击账号右侧 `×` 移除，所有请求均直连官方与渠道接口。
- **获取渠道与反馈**：请仅从本仓库或上方官方镜像获取配置与脚本，切勿使用来源不明的二次修改版本；如本仓库内容涉及版权或合规问题，请通过邮箱联系作者，收到后会第一时间处理。

## 开源协议

本项目基于 [GNU General Public License v3.0 (GPL-3.0)](LICENSE) 协议开源，完全免费，禁止闭源倒卖。**任何使用或修改本项目代码的衍生作品在分发时，均须保留原始版权与协议声明，并同样以 GPL-3.0 协议完整开源对应源码。**

