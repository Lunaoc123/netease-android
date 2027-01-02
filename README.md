# netease-android（Lunaoc123 修改开源版 · ProxyPin 魔改版）

> 本项目是基于原作者 **Naptila** 开源项目的二次修改版本（衍生作品），当前发布版本脚本标识为 **`QQ-1360`**。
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
| [`proxypin/`](proxypin/) | **ProxyPin 独立专区**：魔改脚本（`QQ-1360`）与导入 JSON（`remoteUrl` 已指向 NAS 新域名并内联最新脚本） |
| [`other-clients/`](other-clients/) | **Quantumult X / Shadowrocket / Loon 合集专区**（三端统一放在这个独立文件夹下，内部再按平台分子文件夹，互不混杂） |
| ├─ [`other-clients/quantumultx/`](other-clients/quantumultx/) | Quantumult X 魔改脚本（`QX-1360`）与重写配置 `.conf` |
| ├─ [`other-clients/shadowrocket/`](other-clients/shadowrocket/) | Shadowrocket 魔改脚本（`SR-1360`）与模块 `.sgmodule` |
| └─ [`other-clients/loon/`](other-clients/loon/) | Loon 魔改脚本（`LN-1360`）与插件 `.plugin`（含抖音 `requires-body=true` 修复） |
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

### 三端脚本大小与 SHA-256 核对值（对应线上 NAS（PP QQ-1360 / QX-1360 / SR-1360 / LN-1360））

  - ProxyPin `QQ-1360`：685,514 字节；SHA-256 `9e550fc28fb5375ceaa59401097391cb4f85b8b0bd6ca69bc0cd214a7c59f6b6`
  - Quantumult X `QX-1360`：656,638 字节；SHA-256 `0c2d9db9741680e3481759d0910e367919a758a77f3f6929b881b83e8e72d1d2`
  - Shadowrocket `SR-1360`：667,470 字节；SHA-256 `20e1f6fd51caeb0948542fe87fda7e371f7e9d4d482021afbd02d84380b3cb1c`
  - Loon `LN-1360`：666,645 字节；SHA-256 `da8146b84311c2703c90f613b51996471a068675980305f0a0e8ae94b38322b8`




















## 本修改版开源内容

- ProxyPin 修改后纯源码脚本：[`proxypin/netease-ios-all-channels.js`](proxypin/netease-ios-all-channels.js)
  - 直链（可用于 ProxyPin 远程更新）：`https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.js`
  - 文件大小：685,514 字节；SHA-256：`9e550fc28fb5375ceaa59401097391cb4f85b8b0bd6ca69bc0cd214a7c59f6b6`
- ProxyPin 导入配置 JSON：[`proxypin/netease-ios-all-channels.json`](proxypin/netease-ios-all-channels.json)
  - 仓库内该 JSON 的 `remoteUrl` 已指向香港服务器 NAS 远程更新地址 `https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js`（由香港服务器分发）；内联 `script` 也已同步为最新 `QQ-1360` 源码，即使离线或 GitHub 源拉取较慢也可直接导入。
- Quantumult X 魔改源码与配置（`QX-1360`）：[`other-clients/quantumultx/netease-ios-all-channels.js`](other-clients/quantumultx/netease-ios-all-channels.js) / [`netease-ios-all-channels.conf`](other-clients/quantumultx/netease-ios-all-channels.conf)
  - GitHub 纯源码直链：`https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/quantumultx/netease-ios-all-channels.js`
  - 配置内 `script-path` 远程更新脚本地址已指向 NAS：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.js?v=QX-1360`
- Shadowrocket 魔改源码与模块（`SR-1360`）：[`other-clients/shadowrocket/netease-ios-all-channels.js`](other-clients/shadowrocket/netease-ios-all-channels.js) / [`netease-ios-all-channels.sgmodule`](other-clients/shadowrocket/netease-ios-all-channels.sgmodule)
  - GitHub 纯源码直链：`https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.js`
  - 模块内 `script-path` 远程更新脚本地址已指向 NAS：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js?v=SR-1360`
- Loon 魔改源码与插件（`LN-1360`）：[`other-clients/loon/netease-ios-all-channels.js`](other-clients/loon/netease-ios-all-channels.js) / [`netease-ios-all-channels.plugin`](other-clients/loon/netease-ios-all-channels.plugin)
  - GitHub 纯源码直链：`https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/loon/netease-ios-all-channels.js`
  - 插件内 `script-path` 远程更新脚本地址已指向 NAS：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.js?v=LN-1360`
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
  - 内嵌远程脚本网址：`https://luna.2609026.xyz/netease/quantumultx/netease-ios-all-channels.js?v=QX-1360`
- **Shadowrocket（模块）**
  - 订阅网址（`.sgmodule`）：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule`
  - 内嵌远程脚本网址：`https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js?v=SR-1360`
- **Loon（插件）**
  - 订阅网址（`.plugin`）：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.plugin`
  - 内嵌远程脚本网址：`https://luna.2609026.xyz/netease/loon/netease-ios-all-channels.js?v=LN-1360`

> 提示：从上述新域名配置/JSON 导入后，App 内记录的远程更新地址与脚本地址都会使用 `https://luna.2609026.xyz`。若此前导入过旧 IP 地址的订阅，建议改用上述新域名地址重新导入一次。

### GitHub 下载与国内防 DNS 污染备用镜像（当前 1360）

`raw.githubusercontent.com` 在部分国内运营商网络下可能被 DNS 污染或连接超时。遇到 GitHub 直链打不开、下载卡住时，直接换用下表中的 **国内防污染备用镜像**（`fastly.jsdelivr.net` / `cdn.jsdelivr.net`，国内 DNS 解析正常、不走 `raw.githubusercontent.com`）。镜像内容与 GitHub `main` 分支完全一致，导入后远程更新仍走香港服务器 NAS（`luna.2609026.xyz`）。

| 平台 | 用途 | GitHub Raw 直链 | 国内防污染备用镜像（推荐备用） |
| --- | --- | --- | --- |
| ProxyPin | 导入配置 `.json` | https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.json | https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/proxypin/netease-ios-all-channels.json |
| ProxyPin | 纯脚本 `.js` | https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.js | https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/proxypin/netease-ios-all-channels.js |
| Quantumult X | 重写订阅 `.conf` | https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/quantumultx/netease-ios-all-channels.conf | https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/quantumultx/netease-ios-all-channels.conf |
| Quantumult X | 纯脚本 `.js` | https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/quantumultx/netease-ios-all-channels.js | https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/quantumultx/netease-ios-all-channels.js |
| Shadowrocket | 模块 `.sgmodule` | https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.sgmodule | https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/shadowrocket/netease-ios-all-channels.sgmodule |
| Shadowrocket | 纯脚本 `.js` | https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.js | https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/shadowrocket/netease-ios-all-channels.js |
| Loon | 插件 `.plugin` | https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/loon/netease-ios-all-channels.plugin | https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/loon/netease-ios-all-channels.plugin |
| Loon | 纯脚本 `.js` | https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/loon/netease-ios-all-channels.js | https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/loon/netease-ios-all-channels.js |

- `cdn.jsdelivr.net` 备选镜像：把备用镜像地址中的 `fastly.jsdelivr.net` 替换为 `cdn.jsdelivr.net` 即可（两个域名均已实测返回与 1360 完全一致的文件）。
- 远端版本清单 `version.json`：
  - GitHub Raw：https://raw.githubusercontent.com/Lunaoc123/netease-android/main/version.json
  - 国内防污染镜像：https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/version.json


### 当前版本 1360 更新说明

- 修复部分线路较慢时漏掉新版本、提前报旧版本的问题
- 清理缓存后不再被旧检查回填，旧存档也不会盖掉新结果
- 断网与缓存命中不再误报远端最新，检查失败只查一轮
- 网页缓存清理范围更精确，清理失败与部分成功如实提示
- 补回 1347～1357 各版本独立更新日志，记录完整可查
- 本次只更新脚本，1354起不用重导配置文件

**配置拦截规则自 1354 起没有变化：已经是 1354 及以后版本的用户点「同步脚本」即可生效，不需要重新导入配置；仍在 1353 或更早版本的用户建议补导一次最新配置。面板更新日志已补回 1347～1357 各版本独立条目（与当时实际发布内容一致），其后已发版本的原条目保持不变。已保存的账号、备注与登录数据不受影响。**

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
     https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/quantumultx/netease-ios-all-channels.conf
     ```
   - **海外 CDN 镜像下载（jsDelivr 加速 · 由香港服务器同步分发仓库配置）**：
     ```text
     https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/quantumultx/netease-ios-all-channels.conf
     ```
3. 开启 **MitM** 与 **重写** 总开关。

## Shadowrocket 配置

1. 在 **配置 -> 当前配置 `(i)` -> HTTPS 解密** 中开启开关，生成、安装并在 iOS 证书信任设置中信任 CA 证书。
2. 在 **配置 -> 模块 -> `+`** 中添加并启用以下任一模块链接：
   > **备注**：下载链接已切换为本仓库账号（`Lunaoc123`）；标注「由香港服务器分发」的链接由香港节点服务器直接分发。本仓库内四端配置与导入 JSON 的远程更新地址（`script-path` / `remoteUrl`）均已接入 `https://luna.2609026.xyz`（香港服务器分发，海外同样可访问），从 GitHub 或海外 CDN 镜像下载配置后也会从该 NAS 地址拉取魔改脚本。
   - **GitHub 下载（本仓库 · 海外直连）**：
     ```text
     https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.sgmodule
     ```
   - **海外 CDN 镜像下载（jsDelivr 加速 · 由香港服务器同步分发仓库配置）**：
     ```text
     https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/shadowrocket/netease-ios-all-channels.sgmodule
     ```
3. 首页 **「全局路由」** 建议设为 **直连**（首次拉取远程模块与脚本缓存后即可全程直连）。

## Loon 配置

1. 在 **配置 -> 证书管理** 中生成、安装并前往 iOS `设置 -> 通用 -> 关于本机 -> 证书信任设置` 信任 CA 证书，并开启 **MITM** 与 **脚本** 开关。
2. 在 **配置 -> 插件 -> `+`** 中添加并启用以下任一插件链接：
   > **备注**：下载链接已切换为本仓库账号（`Lunaoc123`）；标注「由香港服务器分发」的链接由香港节点服务器直接分发。本仓库内四端配置与导入 JSON 的远程更新地址（`script-path` / `remoteUrl`）均已接入 `https://luna.2609026.xyz`（香港服务器分发，海外同样可访问），从 GitHub 或海外 CDN 镜像下载配置后也会从该 NAS 地址拉取魔改脚本。
   - **GitHub 下载（本仓库 · 海外直连）**：
     ```text
     https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/loon/netease-ios-all-channels.plugin
     ```
   - **海外 CDN 镜像下载（jsDelivr 加速 · 由香港服务器同步分发仓库配置）**：
     ```text
     https://cdn.jsdelivr.net/gh/Lunaoc123/netease-android@main/other-clients/loon/netease-ios-all-channels.plugin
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

