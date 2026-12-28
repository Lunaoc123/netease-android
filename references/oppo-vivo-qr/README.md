# OPPO、vivo 扫码项目与来源说明（独立目录）

本目录专门整理 **OPPO 扫码** 和 **vivo 扫码** 两部分内容，独立放在 `references/oppo-vivo-qr/` 下，方便直接查看源码与参考来源，**不影响**仓库根目录 `proxypin/` 与 `other-clients/` 中正在远程更新的正式四端脚本。

## 一、两个子项目入口

| 子目录 | 内容 | 入口说明 |
| --- | --- | --- |
| [`oppo-qr/`](oppo-qr/) | **OPPO 扫码项目**：扫码弹窗前端源码、后端签名/桥接/换票核心函数，以及上游参考项目的 OPPO 原始源码 | 详见 [`oppo-qr/README.md`](oppo-qr/README.md) |
| [`vivo-qr/`](vivo-qr/) | **vivo 扫码项目**：扫码弹窗前端源码、后端二维码接口/桥接/换票/小号核心函数，以及上游参考项目的 vivo 原始源码 | 详见 [`vivo-qr/README.md`](vivo-qr/README.md) |

## 二、这两个扫码到底参考了哪个项目？（如实说明）

经核对作者 Naptila 原版源码（`Naptila/netease-android`）与上游开源项目 `KKeygen/idv-login`：

1. **原版 Naptila 没有内置 OPPO、vivo 二维码扫码弹窗**：
   - 项目框架（面板拦截、`uni_sauth` 注入、记住账号结构）来源于 **[Naptila/netease-android](https://github.com/Naptila/netease-android)**。
   - OPPO、vivo 的扫码弹窗和扫码接口流程是**本修改版额外接入实现的**，不是原版自带的。
2. **上游参考开源项目是 [KKeygen/idv-login](https://github.com/KKeygen/idv-login)**（作者 Naptila README「致谢」明确标注的开源参考项目，GPL-3.0）：
   - **OPPO**：参考了它的 OPPO OpenAccount 参数（如 `bizAppKey` 体系）、请求签名与加密（`oppoOpenAccount/`）、登录上下文常量（`oppoLogin/consts.py`）以及渠道处理器结构（`oppoChannelHandler.py`）。`idv-login` 的 OPPO 主体是网页登录流程，二维码扫码部分为本修改版独立实现。
   - **vivo**：参考了它的 vivo 登录参数（`passport.vivo.com.cn` 登录与 `client_id=67`、`joint.vivo.com.cn` 跳转）和小号拉取逻辑（`vivoChannelHandler_legacy.py`、`vivoLogin/`）。二维码扫码三步接口（`generateQRCode` / `checkQRCodeState` / `checkUserConfirm`）为本修改版按 vivo 通行证网页扫码协议独立实现。

## 三、上游源码归档说明

- 两个子目录下的 `upstream-reference/` 保存了 `KKeygen/idv-login` 在固定版本 commit `c3a72b9ae9c821cae53ab873ee543a8bd720f2ad` 下的 OPPO、vivo 相关 `.py` 源文件，**原样字节复制、未改动任何字符**（保留原版权声明与文件头），并附上上游 `LICENSE` 许可证原文。
- 每个 `upstream-reference/SOURCE_INFO.md` 中都列出了每个文件对应的 GitHub 原始网页链接和 Raw 下载链接（全部已实测返回 HTTP 200）。
- 本仓库整体以 **GPL-3.0** 发布，保留原作者 Naptila 与上游参考项目 KKeygen 的归属说明，详见仓库根目录 [`LICENSE`](../../LICENSE) 与 [`NOTICE`](../../NOTICE)。
