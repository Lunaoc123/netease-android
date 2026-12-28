# vivo 上游参考源码来源说明

- **来源项目**：`KKeygen/idv-login`
- **项目主页**：https://github.com/KKeygen/idv-login
- **固定版本 commit**：`c3a72b9ae9c821cae53ab873ee543a8bd720f2ad`（本目录文件复制自该 commit，与当前 `main` HEAD 一致）
- **许可证**：上游仓库根目录为 GNU General Public License v3.0 许可证文本（部分源文件头标注 `SPDX-License-Identifier: GPL-3.0-or-later`），原文 `LICENSE` 已原样保存在本目录下。
- **处理方式**：以下 `.py` 文件均从上游对应路径**原样字节复制**，未增删或修改任何一行代码、保留原文件头版权与许可证注释。上游本身不含 vivo `generateQRCode` 扫码接口，其 vivo 实现主要为网页登录参数与小号拉取参考。

| 本地相对路径（已包含 `src/` 目录层级） | 作用 | 上游原始链接 |
| --- | --- | --- |
| `src/channelHandler/vivoChannelHandler.py` | vivo 渠道处理器转发入口（按平台分发到 legacy 或 windows 实现，仅 252 字节） | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoChannelHandler.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoChannelHandler.py) |
| `src/channelHandler/vivoChannelHandler_legacy.py` | vivo 渠道处理器通用真实实现（非 Windows 平台） | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoChannelHandler_legacy.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoChannelHandler_legacy.py) |
| `src/channelHandler/vivoLogin/vivoChannel.py` | vivo 登录类入口分发 | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoLogin/vivoChannel.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoLogin/vivoChannel.py) |
| `src/channelHandler/vivoLogin/vivoChannel_legacy.py` | vivo 登录核心实现（含 `passport.vivo.com.cn` 登录与 `joint.vivo.com.cn` 参数） | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoLogin/vivoChannel_legacy.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoLogin/vivoChannel_legacy.py) |
| `src/channelHandler/vivoLogin/subaccounts.py` | vivo 小号列表与多子账号管理 | [原始文件](https://github.com/KKeygen/idv-login/blob/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoLogin/subaccounts.py) / [Raw 下载](https://raw.githubusercontent.com/KKeygen/idv-login/c3a72b9ae9c821cae53ab873ee543a8bd720f2ad/src/channelHandler/vivoLogin/subaccounts.py) |
