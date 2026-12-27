# AI 辅助开发说明与提示词（AI Prompt & Disclaimer）

## 重要提示

- **部分功能由 AI 生成存在版本不稳定因素**：本仓库中的二次修改代码由 AI 辅助生成并经本地模拟器、Playwright 端到端测试与真网资源代理验证，但第三方渠道（如 OPPO、VIVO、华为、抖音等）的风控策略与接口随时可能变动，不保证所有游戏、所有账号在所有网络环境下 100% 稳定登录。
- 请勿在提示词或代码中输入真实的账号密码、Cookie、Session Token、服务器管理密钥等敏感凭证。
- 本项目基于 **Naptila** 的开源项目二次修改，原项目地址：https://github.com/Naptila/netease-android 。

## 代表性 AI 提示词（Prompts）

以下是指导 AI 完成本项目主要二次修改的代表性提示词整理，供后续继续维护或二次开发参考：

### 1. 界面与封面（液态玻璃 / 平板适配 / 链接）
> 基于原作者 ProxyPin 脚本 `proxypin/netease-ios-all-channels.js` 做局部修改，不得删改原有登录逻辑。将控制面板封面改为液态玻璃质感（glassmorphism），同时适配 iPad 横屏与 iPhone 竖屏，不出现横向滚动。保留右上角原版直达链接风格并加入原作者 GitHub（https://github.com/Naptila/netease-android）与哔哩哔哩（https://space.bilibili.com/330170655）链接；页面内增加「问题反馈与交流群」卡片（QQ 群与抖音群链接），不显示作者原仓库之外的无关快捷链接。底部保留脚本版本号与修改者署名说明。

### 2. 远程更新与备份机制
> 关闭对原作者远程更新地址的自动同步（`syncUpstream=false`、更新模式 `mode=custom`），避免原作者更新覆盖本地魔改代码。将 ProxyPin 配置的 `remoteUrl` 指向自有远程更新服务（或本仓库 GitHub Raw 地址），更新或备份前先校验版本号、SHA256 和语法，并保留可回滚的历史备份。

### 3. 国密与设备指纹保护
> 保留并禁止删改国密 `SM3` / `SM4` 实现（`sm3Bytes`、`sm4CbcDecrypt`）以及 QQ 授权 UA 加解密保护逻辑；所有新增代码必须在这些模块之上工作，不得回退或覆盖。增加设备伪装开关（小米 15 / 小米 18 型号选项），改写渠道登录和网易 `uni_sauth` 上报中的设备机型字段，并提醒用户「仅作设备指纹伪装，不保证避免封号」。

### 4. OPPO 扫码登录与 101001 滑块验证码
> 修复 OPPO 扫码 `checkAuth` 在业务码 `101001`（身份校验未通过：需校验滑动验证码）时直接失败的问题。按照 OPPO 官方前端 `use-validate` 协议实现：弹出自同源 iframe 加载官方 `dx-captcha` SDK（通过脚本内 `handleOppoVerifyProxy` 白名单代理静态资源与 `/api/`、`/udid/` 请求，避免跨域与直连拦截）；用户完成滑块后拿到官方 `captchaCode`（`DINGXIANG` JSON 字符串）附到 `checkAuth` 请求并重新计算签名后重试。滑块取消或连续失败最多 3 次即停止，不死循环，并给出「刷新二维码」或「页面登录」引导。其他业务码（如 `100001`、`11208`、`4052`）保持原有重试与提示行为。

### 5. VIVO 拉取小号重试与失败详情
> 在 VIVO 网页登录回调 `joint.vivo.com.cn` 拉取小号或兑换小号失败时增加有限次数的内部重试与自动刷新，重试仍失败时展示 HTTP 状态码、接口 code/msg 与「重新拉取」按钮，不得直接静默跳转或丢失错误原因。

## 测试与贡献建议

提交修改前建议至少完成：
1. `node --check proxypin/netease-ios-all-channels.js` 语法检查；
2. 本地模拟器验证国密加解密向量与 52 组游戏×渠道 `uni_sauth` 组合；
3. Playwright 模拟扫码登录全流程（含 `101001` 滑块成功/取消/超限分支）；
4. 确认脚本与配置中不包含任何密码、Token 或管理密钥。
### 6. 三端移植（Quantumult X / Shadowrocket / Loon）与远程更新统一
> 将 ProxyPin 魔改版的液态玻璃面板、九游（uc_platform）短信与多账号切换、抖音渠道短信登录、设备伪装（小米 15 / 小米 18）移植到 Quantumult X、Shadowrocket、Loon 三端脚本；本地对照 Naptila 原版脚本逐渠道核对登录与 `uni_sauth` 行为，修复 Loon 插件对 `/netease-panel/api/douyin/` 缺少 `requires-body=true` 导致参数丢失的问题；四端面板统一加入「远程更新与订阅」卡片（`#remoteUpdateCard`），链接全部指向 `https://luna.2609026.xyz/` 并保留「香港服务器分发」备注。

### 7. NAS 远程更新服务端安全与缓存修复（server.js）
> 在自有 NAS 远程更新服务（不重构原有目录结构与 API）的前提下修复：公开下载端点支持 HEAD 请求并返回准确 Content-Length；ProxyPin `script.json` 的 `remoteUrl` 自动附带 `?v=脚本版本` 防缓存参数；版本号提取优先匹配页脚「脚本版本 XX-NNNN」并取最大版本号避免注释旧版本号干扰；`/api/login` 增加失败频率限制（但正确密码永不锁定防自锁）与定时安全比较；HTTPS 下 Cookie 自动加 `Secure`；备份恢复接口增加 ID 白名单校验防止路径穿越。
