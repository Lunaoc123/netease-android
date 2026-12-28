# OPPO 上游参考源码来源说明

- **来源项目**：`KKeygen/idv-login`
- **项目主页**：https://github.com/KKeygen/idv-login
- **固定版本 commit**：`c3a72b9ae9c821cae53ab873ee543a8bd720f2ad`（本目录文件复制自该 commit，与当前 `main` HEAD 一致）
- **许可证**：上游仓库根目录为 GNU General Public License v3.0 许可证文本（部分源文件头标注 `SPDX-License-Identifier: GPL-3.0-or-later`），原文 `LICENSE` 已原样保存在本目录下。
- **处理方式**：以下 `.py` 文件均从上游对应路径**原样字节复制**，未增删或修改任何一行代码、保留原文件头版权与许可证注释。上游本身不含 OPPO 二维码扫码接口，其 OPPO 实现主要为 WebView 网页登录与 OpenAccount 签名体系，供参数与签名参考。

| 本地相对路径（已包含 `src/` 目录层级） | 作用 | 上游原始链接 |
| --- | --- | --- |
| `src/channelHandler/oppoChannelHandler.py` | OPPO 渠道处理器入口（参数组装、OpenAccount 授权、凭据持久化） | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoChannelHandler.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoChannelHandler.py) |
| `src/channelHandler/oppoLogin/consts.py` | OPPO 登录上下文常量（设备参数、默认 bizAppKey 体系等） | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoLogin/consts.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoLogin/consts.py) |
| `src/channelHandler/oppoLogin/oppoChannel.py` | OPPO 登录类入口分发 | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoLogin/oppoChannel.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoLogin/oppoChannel.py) |
| `src/channelHandler/oppoLogin/oppoChannel_legacy.py` | OPPO 登录通用实现 | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoLogin/oppoChannel_legacy.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoLogin/oppoChannel_legacy.py) |
| `src/channelHandler/oppoLogin/jsbridge.py` | OPPO WebView JSBridge 注入与 `loginResp` 捕获脚本 | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoLogin/jsbridge.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoLogin/jsbridge.py) |
| `src/channelHandler/oppoOpenAccount/client.py` | OPPO OpenAccount 客户端请求封装 | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoOpenAccount/client.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoOpenAccount/client.py) |
| `src/channelHandler/oppoOpenAccount/crypto.py` | OPPO OpenAccount 加解密实现 | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoOpenAccount/crypto.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoOpenAccount/crypto.py) |
| `src/channelHandler/oppoOpenAccount/sign.py` | OPPO OpenAccount 签名实现 | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoOpenAccount/sign.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/oppoOpenAccount/sign.py) |
