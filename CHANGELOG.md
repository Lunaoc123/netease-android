# 更新日志
本文件与脚本面板「更新日志」内嵌数据及 `version.json` 同步维护，每次发版更新。

## 1343 · 2026-12-30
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

## 1342 · 2026-12-30
- 1. 按用户实测反馈重构 OPPO 扫码登录弹窗：彻底去掉「网页内嵌网页」，移除 1341 版本中的 identify-engine-web 内嵌窗口（iframe 弹窗、MessageChannel 握手监听与相关弹窗 HTML 模板）以及内嵌网页地址拼接逻辑，扫码登录弹窗内不再嵌入任何 OPPO 网页。
- 2. 扫码后二维码立即消失并在原位显示验证：手机扫码成功（check-qrcode 返回 SCANNED）后，原二维码图片立即隐藏，在原二维码位置显示「已扫码 ✓」确认卡片（如上游返回账号名一并展示），提示在手机上点击确认登录；回到待扫码初始态时自动恢复显示二维码图片。
- 3. 人机验证滑块移至原二维码位置显示：扫码确认后若 OPPO 要求顶象滑块/点选人机验证（101001），原二维码不再保留在上方，而是在原二维码的正中间位置直接渲染官方顶象验证组件（280px 宽度自适应居中，白底圆角卡片与面板液态玻璃弹窗风格一致）。
- 4. 滑块人机验证通过后不再闪回二维码：滑块成功返回 captchaCode 后，后端在同一原子锁内立即连续执行 authn/check 换取 processToken、authn/validate 获取登录凭证（或进入二次核验）及后续登录流程，前端显示「人机验证已通过，正在继续 OPPO 登录」进度占位卡片，不再把二维码重新翻出来。
- 5. 修复 1341 主 check 请求缺少 captchaAppId 以及兜底分支漏判滑块的问题：authn/check 请求体对齐 OPPO 官方登录页参数（携带 captchaAppId、X-Validation-Method: scan）；sceneAndroidSdk 兜底重试若同样返回 101001 滑块拦截，现在也会正确弹滑块而不是误判为普通失败进入「自动重试中（第N次）」空转。
- 6. 滑块错误识别增强：同时检查响应顶层 code、error.code 是否为 101001，并兼容错误信息中的滑块/顶象/captcha 关键词，避免把滑块风控误判为普通异常；滑块过程中标签页切换（visibilitychange、focus、pageshow 触发的恢复轮询）不会重绘正在拖动的滑块。
- 7. 二次安全核验改为纯后端接口推进（无网页）：当 authn/validate 返回 verificationUrl 要求额外身份确认时，后端通过 OPPO 信封加密通道直接调用官方 identify-engine 底层接口（/api/verification/check、/api/verification/list、/api/verification/gather-user-data、/api/verification/validate-data），不再跳转或内嵌 identify-engine-web 网页。
- 8. 二次核验支持免验证直接放行（PASS）：当 /api/verification/list 返回 pass=true 时，后端自动按官方流程以 verMethod=PASS 调用 validate-data 获取 ticket，无需用户额外操作即可继续完成登录。
- 9. 二次核验支持原生短信验证码卡片：当验证方式包含 SMS 时，在弹窗原二维码位置渲染液态玻璃风格的原生验证卡片，展示官方返回的脱敏接收号码，提供「获取验证码」按钮（成功后自动 60 秒倒计时防重复点击）与验证码输入框、确认验证按钮。
- 10. 短信验证码交互细节：输入框支持系统短信验证码自动填充（autocomplete=one-time-code）与回车直接提交；用户切到短信 App 查看验证码再切回面板时，验证卡片不刷新、已输入的数字不丢失、倒计时继续走；发送失败或验证码错误仅在卡片内红字提示原因，不清空弹窗。
- 11. 二次核验支持原生密码验证卡片：当验证方式包含 PASSWORD 或用户在多验证方式间切换选择密码验证时，在原二维码位置显示密码输入框与确认按钮，密码仅在用户主动点击确认时经 OPPO 加密信封通道提交核验，绝不写入本地持久化状态或明文落盘。
- 12. 二次核验支持手机扫码人脸核验（H5_GA_FACE，纯二维码图片非网页）：当验证方式包含人脸核验时，后端调用 /api/verification/scan/generate-qrcode 获取官方人脸核验二维码图片地址，在原二维码位置用图片展示（与原登录二维码同样式尺寸），每 3 秒调用 scan/check-qrcode 查询人脸结果。
- 13. 人脸核验状态与 ticket 自动接续：人脸二维码已扫码（2310502）、核验中（2310515）在原位更新进度文案；刷脸成功返回 ticketNo 时自动将其作为登录 ticket 继续后续登录；二维码过期/超时/失败（2310503、2310516、2310517）时提示并提供「刷新人脸二维码」按钮，不无限空转。
- 14. 二次核验期间滑块联动处理：初始化核验环境、拉取核验列表、发送短信验证码或提交核验时若上游返回滑块人机验证（101001），会在原位置弹出滑块，完成后携带凭证自动重试对应步骤；提交密码/验证码环节如需滑块，输入值暂存在浏览器内存变量中并在提交后清空，不写入持久化存储。
- 15. 多种核验方式一键切换与清晰兜底：当 OPPO 返回多种可选核验方式（短信、人脸扫码、密码）时，验证卡片下方提供切换按钮（调 /api/uc/oppo_verify 的 select_method 切换）；若上游只提供密保问题等弹窗内无法原生支持的冷门核验类型，明确提示原因并保留底部「本机网页登录」官方网页入口供完成登录，绝不退回内嵌网页。
- 16. 内部接口复用 /api/uc/ 前缀保障四端 POST body 兼容：新增 /api/uc/oppo_verify 统一处理发送短信、提交验证码或密码、二次核验滑块回调、切换验证方式与刷新人脸二维码；保留原有 /api/uc/oppo_captcha（主滑块）与 /api/uc/oppo_ticket 兼容路由。因路径属于 /api/uc/ 前缀，Loon 的 requires-body=true 规则及 QX/SR/PP 规则原生覆盖。
- 17. 登录流程推进与游戏凭据换票完整保留：拿到二次核验 ticket 后设置 fromIdentify 标记并在 login 前先调 /completion/v1/redirect-judge 推进状态机；login 返回 100007 且未做过 redirect-judge 时自动补调一次并重试 login；保留 1341 的 secondaryTokenMap 直连游戏 SDK 登录、拉取最近角色与 saveChannelCred 凭据落库以及原 idToken 分支（completeOppoWebLogin）。
- 18. 并发锁与状态持久化同步：把二次核验产生的 identifyPt、identifyMethods、identifyMethod、identifyInited、smsSent、faceQid、faceQrUrl、idCaptchaStage 等字段纳入原子锁同步白名单，避免切后台或其他并发轮询把已推进的二次核验会话覆盖回旧状态；保留原 __atomicQrMutate 与 exchangingAt 互斥锁。
- 19. 重试与报错保护防止无限空转：扫码后流程处于进度、滑块或二次核验卡片时，普通 pending 不会把已消失的二维码重新显示出来；连续 recoverable 重试最多 8 次即暂停并给出「立即重试」按钮；validate 累计失败 6 次、二次核验列表加载失败 4 次后明确报错停止空转。
- 20. 改动范围严格限定为 OPPO 扫码：仅修改 pollOppoQr、handlePanel（新增 /api/uc/oppo_verify 内部路由分支）与 __patchFrontHtml1336（替换末尾注入的前端交互脚本）。经 AST 严格比对，pollVivoQr、startVivoQr、startOppoQr、completeOppoWebLogin、renderPanelHtml 原函数体、国密 SM3/SM4、设备伪装与所有其他渠道函数与 1341 逐字节一致。
- 21. 界面与外链保持不变：液态玻璃封面、紫「魔改版 封面版」徽章、右上角哔哩哔哩直达按钮、下方抖音群反馈卡（JS 内唯一抖音群链接）、页脚自有 GitHub 按钮与底部第一行原作者 GitHub 链接（仅保留该处原有链接）全部原样保留，脚本内无多余无关字样。
- 22. 本次为纯 JS 更新：四端 url 拦截规则与三端配置文件规则结构均无变化，configRequired=false、configVersion=1334。四端打开面板点击「同步脚本」即可升级到 1342（QQ-1342 / QX-1342 / SR-1342 / LN-1342），无需重新导入配置文件。

## 1341 · 2026-12-30
- 1. 修复 OPPO 扫码确认后卡在「正在确认扫码授权，自动重试中（第N次）…」无限空转的问题。根因已实证：手机扫码本身确认成功，但换 processToken 的 authn/check 被 OPPO 风控拦截返回 101001「需校验滑动验证码」，原脚本未处理滑块，一直把该失败当 pending 反复重试。
- 2. 修复无效的 sceneAndroidSdk 空转兜底：原脚本遇到 check 失败后拿安卓 SDK sceneId 套网页参数重试，必返回 100001 参数错误。1341 检测到 101001 或滑块提示时立即停止盲目重试与无效兜底，直接在扫码弹窗内嵌 OPPO 官方顶象人机验证组件。
- 3. 内嵌顶象滑块体验细节：滑块拼图或文字点选均由用户本人手动完成，兼容四端面板内置浏览器，非 heytap 域名源也可正常加载官方 cap-sec-gl.heytapmobi.com 脚本；滑块加载期间轮询自动暂停，不会销毁或重绘正在拖动的滑块实例。
- 4. 滑块结果提交与重滑保护：滑块通过后立即按官方格式序列化一次性 captchaCode 提交后端调 authn/check 换取 processToken；若滑块凭证被拒返回 101001，前端自动重建全新滑块实例让用户立即重滑；网络超时或点选取消保留明确提示与「重载滑块」按钮，绝不无限空转。
- 5. 新增 OPPO 扫码二次安全核验支持：当 authn/validate 返回 200 且带 verificationUrl（要求额外账号身份确认）时，持久化保存 processToken 断点并暂停自动轮询、返回 need_identify 状态；后续普通轮询直接返回核验提示，绝不重复调用 validate，避免二次消费 processToken 导致 200006 校验失败并错误清除凭证死循环。
- 6. 内嵌官方二次安全核验窗口：使用 sceneWeb、官方 bizAppKey 与持久化的 processToken 拼接 https://id.heytap.com/identify-engine-web 作为内嵌窗口地址，严格按官方协议校验来源（origin 白名单与 source 匹配）、发送 INIT_MSG 与 MessageChannel 握手，通过 port1 接收官方 validate_success 回传的 ticket。
- 7. 核验窗口防打断与备用入口：提供「重新加载验证窗口」和「在新窗口打开验证页」备用入口；用户切到其他应用收短信验证码再切回面板、触发 focus 或 visibilitychange 恢复轮询时，均不会重载正在输入的安全核验窗口，重复调用 resumeQrPoll 也不会打断在飞的核验流程。
- 8. 修正 redirect-judge → login 流程推进：拿到 ticket 后严格按官方流程先调 /completion/v1/redirect-judge（带 reRegister:false、processToken、ticket 与 X-Validation-Method:scan）推进登录状态机，再调 /identity/v1/authn/login 换取游戏凭据，根治漏调 redirect-judge 直接 login 报 100007「执行流程错误」。
- 9. 100007 自动兜底：原 validate 直接返回 ticket 的路径若偶发在 login 返回 100007 且未做过 redirect-judge，脚本也会自动补调一次 redirect-judge 并紧接着重试一次 login，成功后正常落库。
- 10. 扫码凭据识别不再死磕 accountToken.idToken：真机实测扫码链路的 login 成功返回（code=200）里 accountToken 为 null、没有 idToken，而是返回 ssoid + secondaryTokenMap（含 com.heytap.htms）+ refreshTicket + deviceId。1341 在保留原 idToken 分支的同时新增该有效凭据判定分支。
- 11. 新增 secondaryToken 直连游戏登录与角色拉取（函数内局部封装）：不依赖 idToken 和 api/authorize，使用 oppoPickSecondaryToken 选出包名对应 secondaryToken，调用原 oppoCallGameSdkLogin 与 oppoCallGameSdkLatestRole 登录游戏并拉取最近角色列表，格式化生成 subAccounts、chosenAccountId（取最近登录角色）与 nick。
- 12. 保存凭据与面板会话联动：拿到角色后通过原 saveChannelCred 保存为 OPPO 渠道凭据、将当前游戏 activeMode 切换为 oppo、设置 panelGame 并清理临时网页登录状态，复用原会话清理与 uni_sauth 改写机制（app_channel=oppo / login_channel=oppo / sessionid 换票均已验证可用）。
- 13. 报错透明化与二维码状态处理：二维码过期/失效（2310503 或 EXPIRED）与手机取消登录（CANCELED_LOGIN）分开提示；过期由前端自动换新 1 次后停止并提示手动刷新，取消不盲目自动换新。check 非滑块业务失败累计 4 次、login 明确业务拒绝累计 3 次后停止重试，展示上游真实错误码与原因并提示点击「刷新二维码」。
- 14. 保留全部原保护机制：redirect-judge 网络失败或 login 网络超时时保留断点自动重试（最多 6 次，超限明确报错）；redirect-judge 若返回 completionUrl 或 loginInterceptGuide 补全资料引导，明确提示先用网页登录/官方页完成补全。原 __atomicQrMutate 原子锁、exchangingAt 互斥锁、processToken/ticket/loginRes 断点续传与并发防重全部保留，一次性 captchaCode 与 ticket 均只消费一次、绝不持久化重放。
- 15. 改动范围严格限定为 OPPO 扫码：后端仅改 pollOppoQr（新增可选第三参数与内部局部辅助函数）和 handlePanel（新增 /api/uc/oppo_captcha 与 /api/uc/oppo_ticket 两个 OPPO 专属 POST 分支）。路径复用面板已有的 /api/uc/ 前缀，是因为 Loon 插件仅对 api/uc|m233|douyin 前缀开启 requires-body=true；复用该前缀后四端无需修改任何配置规则即可接收 POST body。
- 16. 接口采用「快速落盘 + 原轮询推进」防超时架构：两个新接口只做凭证校验与一次性落盘（滑块接口仅调一次 check 拿 processToken，ticket 接口仅写入内存并持久化）后立刻返回，把 redirect-judge、login、游戏 SDK 登录与拉角色等耗时操作交给原 /api/qr/poll（前端 48 秒超时）断点推进，避开 Shadowrocket 与 Loon 的 20 秒脚本执行超时限制。
- 17. 前端与 vivo 零改动保证：仅由 __patchFrontHtml1336 在最终 HTML 末尾追加 OPPO 弹窗包装脚本，非 OPPO 渠道的 pollLoop、closeQr、resumeQrPoll 全部原样透传调用 1340 原函数。经 AST 比对验证：pollVivoQr、startVivoQr、startOppoQr、renderPanelHtml、completeOppoWebLogin、国密 SM3/SM4、设备伪装及全部其他函数与 1340 逐字节一致；液态玻璃外观、B 站按钮、自有 GitHub、抖音群反馈卡与底部原作者链接全部保留。
- 18. 本次为纯 JS 更新：四端 url 拦截规则与配置结构均无变化，configRequired=false、configVersion=1334。四端打开面板点击「同步脚本」即可升级到 1341（QQ-1341 / QX-1341 / SR-1341 / LN-1341），无需重新导入配置文件。

## 1340 · 2026-12-30
- 合入原作者 v2.1.6 华为扫码后端修复：准确区分「已扫码待确认」（状态码 103000202）与「二维码已过期」（状态码 103000201），过期时立即清理旧二维码临时状态；登录成功后将完成结果保留 60 秒，避免刚登录成功又被紧随的轮询覆盖或重复处理。
- 合入原作者 v2.1.6 荣耀扫码后端修复：同样加入登录成功后 60 秒完成结果保护，并准确区分已扫码与二维码过期状态；遇到账号尚未授权此游戏（返回 1301 需授权）时，5 分钟内持续保留「该账号尚未授权此游戏」提示及「请确认未登错账号或选错渠道（如华为服）」提醒，避免提示一闪而过；点击「确认授权」仍正常走 confirmGrant 授权确认通道不受该缓存拦截，超过 5 分钟未确认的授权自动失效并提示重新扫码。
- 适配切回页面不打断华为/荣耀长查询：在面板现有自定义轮询逻辑（__patchFrontHtml1336）中记录每轮查询发起时间 st.pollStart，当当前渠道为华为（huawei）或荣耀（honor_sdk）且上一轮查询仍在进行中、距发起时间不足 12 秒时，切回标签页、窗口聚焦或页面恢复（visibilitychange / pageshow / focus 触发的 resumeQrPoll）不再强行清定时器、递增序号并打断重发，避免同一二维码并发两条长轮询导致通道排队超时或状态互相覆盖；超过 12 秒或查询已空闲时仍按原逻辑恢复轮询，其他渠道的恢复轮询行为完全不变。
- 作用域与既有二改保护：除版本标识（脚本版本号、SCRIPT_VERSION、SCRIPT_TAG）、SCRIPT_CHANGELOG 更新日志数组以及上述 pollHuaweiQr、pollHonorQr、__patchFrontHtml1336 三个函数外，其余所有函数（含 renderPanelHtml 面板外观模板、前端主 pollLoop 重试与二维码自动换新逻辑、OPPO/vivo 扫码协议、国密 SM3/SM4、设备伪装、远程更新并发保护等）均与 1339 逐字节一致；面板液态玻璃外观、右上角自有 GitHub 与作者哔哩哔哩按钮、「魔改版 封面版」徽章、下方抖音交流群反馈卡、底部版本号行与 11px 小字原作者 GitHub 链接全部保留。
- 本次为纯 JS 更新：四端 url 拦截规则与配置结构无变化，configRequired=false、configVersion=1334；用户打开面板「同步脚本」即可升级到 1340，无需重新导入配置文件。

## 1339 · 2026-12-29
- 右上角按钮调整：将顶部右侧紧跟在 GitHub 按钮右边的「抖音群 ↗」按钮改回作者的哔哩哔哩主页按钮「哔哩哔哩 ↗」（作者哔哩哔哩主页直达，样式保持原有粉色小按钮不变）。
- 其余入口与文字保持原样：右上角自有 GitHub 按钮、顶部「魔改版 封面版」徽章、底部第一行脚本版本号与操作提示、底部 11px 小字原作者 GitHub 链接均不变；下方「问题反馈与交流群」卡片里的「抖音交流群」按钮继续保留可用。
- 本次仅调整顶部这一颗按钮的跳转与文字，OPPO/vivo 扫码协议、国密 SM3/SM4、设备伪装、v2.1.5 检查更新并发保护、液态玻璃外观等全部功能代码零改动；纯 JS 更新 configRequired=false、configVersion=1334，直接「同步脚本」即可生效，无需重新导入配置文件。

## 1338 · 2026-12-29
- 面板底部说明精简：移除底部第二行「基于作者原版 v2.1.4 二改 · OPPO/vivo 完整原版二维码 · 魔改版 封面版」文字标注，第一行脚本版本号与操作提示完整保留。
- 面板底部以小字（11px）新增原作者 GitHub 仓库直达链接；右上角自有 GitHub 与抖音群按钮、顶部「魔改版 封面版」徽章均原样保留。
- 本次仅调整底部文字展示，OPPO/vivo 扫码协议、国密 SM3/SM4、设备伪装、液态玻璃面板外观等全部功能代码零改动；纯 JS 更新 configRequired=false、configVersion=1334，直接「同步脚本」即可生效，无需重新导入配置文件。

## 1337 · 2026-12-29
- 合入作者原版 v2.1.5 检查更新修复：后台或手动「检查更新」联网等待期间同时切换游戏、切换渠道或点「忽略更新」，请求返回后不再用旧状态覆盖回滚面板操作，也不会把已忽略的更新重复弹出。
- 检查更新改为先暂存远端结果、返回后重新读取最新面板状态再合并写入，并对比缓存时间戳，较慢的旧检查请求不会覆盖更新的检查缓存；忽略更新判断与 lastSeenVersion 均以最新落盘状态计算。
- 完整保留 QQ-1333 液态玻璃面板外观与全部二改功能（国密 SM3/SM4 QQ UA、小米15/18 设备伪装、抖音渠道服、清除网页缓存保账号、验活圆钮、反馈群卡、诊断卡、右上抖音群与自有 GitHub 链接），远程更新源仍为本版自有 NAS 与 GitHub。
- 完整保留 1336 全部 OPPO、vivo 扫码修复（出码与加密协议仍为作者 v2.1.4 原版未改，原子锁防旧快照抹会话、换票与确认断点落盘续传、网络波动重试、切回面板自动续上轮询）。
- 本次为纯 JS 更新（抓包拦截正则与三端模块匹配规则不变），configRequired=false、configVersion=1334，旧版面板直接「同步脚本」即可升级，无需重新导入配置文件，已保存账号不受影响。

## 1336 · 2026-12-29
- 修复 OPPO、vivo 扫码登录易卡住、报错中断与反复重扫问题：请求超时与 Cookie 响应头解析兼容加固，扫码状态/确认接口网络波动自动重试，不再因网络抖动误删二维码会话。
- OPPO 换票按 check/validate/login 断点落盘并加防重入保护，中途失败自动断点续换无需重扫；已确认扫码拿到登录令牌后，即使二维码过期也继续完成授权登录。
- vivo 确认成功立即落盘进入换票阶段，拉取小号或获取 openToken 失败自动重试，杜绝空 openToken 假成功；仅明确过期或手机取消才停止轮询并显示真实原因。
- 修复并发请求携带旧会话快照覆盖新扫码状态的问题：状态统一合并落盘保护，慢请求不会把刚生成的二维码、已切换的登录模式和已保存账号回滚。
- 扫码弹窗统一单飞轮询与超时保护，切去系统「设置」扫码再切回面板自动恢复轮询；补全网页登录兜底入口与小号下拉切换事件，完整保留液态玻璃面板外观与全部二改功能。
- 本次为纯 JS 脚本更新（拦截规则与三端模块匹配规则不变），configRequired=false，更新脚本即可生效，无需重新导入配置文件。

## 1335 · 2026-12-28
- 恢复 QQ-1333 液态玻璃面板外观与结构（含问题反馈交流群卡、内嵌设备伪装三按钮、游戏登录诊断卡、封面版徽章、三端远程更新订阅卡），保留作者 v2.1.4 完整未改动的 OPPO/vivo 原版二维码与协议。
- 重要更新弹窗下方红色按钮改为直接下载当前端最新 .js 脚本附件（走 NAS 强制附件下载，不再打开文本网页），顶部更新横幅按钮同步改为直接下载 JS。
- 保留国密 SM3/SM4、小米设备伪装、抖音渠道、验活小圆钮、清除网页缓存、更新日志，并补齐荣耀授权确认、233乐园滑块验证与九游小号下拉切换。

## 1334 · 2026-12-28（重要更新：需重新获取并导入配置文件）
- 全面更新至作者最新原版 v2.1.4 内核：合入官方九游游戏小号分页拉取与一键免短信切小号、长效凭证自动续期、233 乐园官方 App 手机号短信+拼图滑块验证与双 Token 自动续期、全渠道凭证在线验活与手动续期、荣耀未授权弹窗确认、深色主题与页脚检查更新加速
- OPPO、vivo 渠道二维码登录完整采用作者 v2.1.4 原版完整实现（函数与协议参数未经任何修改，函数级 SHA-256 与原版逐一比对一致）：点「登录」优先弹出官方二维码，弹窗底部保留「本机网页登录」备用入口；移除旧版自研 OPPO/vivo 桥接拦截与面板域名偏移，恢复官方 mgbsdk.matrix.netease.com 面板通道，修复此前 OPPO 扫码无法登录问题
- 同步合入作者 v2.1.2～v2.1.4 修复：ProxyPin 环境检查更新与加载更新日志卡死超时修复（含前端 8 秒超时与防重复请求）、ProxyPin 配置 remoteUrl 按原版去除版本号查询参数防内置拉取命中旧缓存、脚本升级后旧更新日志缓存自动失效
- 保留全部二改功能：国密 SM3/SM4 加密与应用宝 QQ 授权 UA 保护、设备伪装（小米型号覆盖 SDK/UA/uni_sauth 字段）、抖音渠道服短信登录、液态玻璃界面与平板适配、右上角抖音群直达链接（已去除作者 GitHub 与 Bilibili 快捷按钮）、「清除网页缓存」按钮（只清缓存保留已存账号）与在线验活刷新圆钮
- 【重要：需重新获取并导入配置文件】本次配置同步更新：① ProxyPin 拦截正则恢复作者 v2.1.4 官方域段（移除旧版自研 vivo 桥与多余域段），并为官方域段兼容带 ?game= 等查询串链接（保留官方 OPPO 扫码桥）；② QX/SR 拦截正则与原版一致，内嵌远程脚本地址更新为 1334 版本参数防旧缓存；③ Loon 插件内嵌脚本地址更新，抖音接口组保留 requires-body=true 确保手机号与验证码参数完整传递。仅点「同步脚本」不会更新上述抓包规则与模块配置，请点击「重新获取配置文件」下载并重新导入四端最新配置

## 1333 · 2026-12-28
- 新增面板底部「清除网页缓存」按钮：一键清理浏览器网页缓存（Cache Storage）、远程更新检查缓存与临时扫码会话残留
- 清除缓存只清临时缓存，已保存的账号、登录凭据、当前登录模式、设备伪装设置和已忽略更新记录全部保留，清理后自动刷新面板数据
- 同步上线两个独立的网络工具网页（各自独立文件与链接，不合并）：NAS 网络查询面板、CDN 网络面板（含 IP 归属查询）
- 本次为纯脚本功能更新，未改动拦截规则与三端配置文件，直接在面板点「同步脚本」即可生效

## 1331 · 2026-12-28
- 补回原版型号的账号验活小圆钮：点一下即可刷新并在线检测当前渠道凭据是否有效，失效自动标红
- 验活覆盖 4399、哔哩哔哩、华为、荣耀、vivo、OPPO、应用宝(微信/QQ)、九游、快手、233乐园、抖音全部现有渠道，且不会切换你当前选择的登录模式
- 新增面板「更新日志」：在页面底部点「更新日志」可随时查看每个版本改了什么
- 新增「重要更新通知」：当以后某次更新更换了拦截规则或模块配置、仅靠同步脚本无法生效时，旧面板会自动弹出提醒并提供「重新获取配置文件」直达按钮
- 更新检查优先读取 GitHub 更新清单，网络不通时自动改用 NAS 线上脚本核对版本，兼容国内移动网络

## 1330 · 2026-12-28
- 合入作者新版 OPPO 官方出码与四步换票协议，确认后自动换取渠道服票据
- 合入作者新版 vivo 加密扫码参数，保留换票重试与失败绝不切官服保护
- 保留账号登录（网页）与扫码登录双入口

## 1329 · 2026-12-28
- 四端 vivo 扫码闭环与 Cookie 连续性修复，避免误登官服
