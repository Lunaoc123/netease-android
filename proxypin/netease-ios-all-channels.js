// 脚本版本 QQ-1360
/**
 * NetEase iOS Multi-Game & Multi-Channel Switcher + Universal MPay QR Login (ProxyPin)
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Features:
 *   A. Multi-game control panel (built-in Safari UI, per-game independent mode & credentials):
 *      - Official modes (all configured games):
 *        1. ios           - 网易官服iOS (原生 iOS 透传，默认)
 *        2. official      - 网易官服安卓 (ios -> ad)
 *      - Third-party Android channel modes (per-game config in `GAMES[gameId].channels`):
 *        3. 4399com       - 4399 渠道服 (Safari OAuth + refresh_token)
 *        4. bilibili_sdk  - B站渠道服 (扫码登录 + auto.login 自动续期)
 *        5. huawei        - 华为渠道服 (扫码/本机网页登录 + ST 实时签发 gameAuthSign)
 *        6. honor_sdk     - 荣耀渠道服 (扫码/本机网页登录 + configLogin / ST 续期)
 *        7. nearme_vivo   - VIVO 渠道服 (扫码/网页登录 + 小号选择)
 *        8. oppo          - OPPO 渠道服 (扫码/网页登录 + 小号选择)
 *        9. myapp         - 应用宝（微信）渠道服 (微信扫码 + refresh_token 续期)
 *       10. myapp_qq      - 应用宝（QQ）渠道服 (QQ 扫码/一键授权)
 *       11. uc_platform   - 九游渠道服 (短信登录 + serviceTicket 续期 + 小号切换)
 *       12. kuaishou_new  - 快手渠道服 (Safari 网页授权 + 自动续期)
 *       13. m233          - 233 乐园渠道服 (控制台短信验证码登录 + 双 Token 自动续期)
 *   B. Zero-Official-Account QR Auto-Bridge:
 *      - Active automatically for any game whose current mode is a logged-in third-party channel;
 *        automatically disabled in `official` and `ios` modes (normal QR scan).
 *   C. Universal NetEase iOS MPay QR Login:
 *      - Forces native MPay QR login (`cv=c3.15.0`) for all NetEase games, with an optional
 *        persistent QR account toggle (`qrRemember`) in the control panel.
 *
 * Safari Panel URL:
 *   https://mgbsdk.matrix.netease.com/netease-panel
 */
var _NETEASE_ALL = (function () {
    "use strict";

    const DEBUG = true;
    const STATE_FILE_NAME = "netease_ios_all_channels.json";
    const SESSION_KEY = "netease_ios_all_channels";
    const PANEL_PATH = "/netease-panel";
    const PANEL_BASE = "https://mgbsdk.matrix.netease.com" + PANEL_PATH;
    const DEFAULT_GAME_ID = "ma75";
    const SCRIPT_VERSION = "1360";
    const PLATFORM_ID = "proxypin";
    const PLATFORM_LABEL = "ProxyPin";
    const VERSION_CHECK_ENDPOINTS = [
        { label: "NAS 国内加速源", url: "https://luna.2609026.xyz/netease/version.json", headers: { Accept: "application/json", "Cache-Control": "no-cache" } },
        { label: "GitHub Raw", url: "https://raw.githubusercontent.com/Lunaoc123/netease-android/main/version.json", headers: { Accept: "application/json", "Cache-Control": "no-cache" } },
        { label: "GitHub API", url: "https://api.github.com/repos/Lunaoc123/netease-android/contents/version.json?ref=main", headers: { Accept: "application/vnd.github.raw+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "netease-android-custom/1334" } }
    ];
    const UPDATE_CHECK_TTL_MS = 6 * 60 * 60 * 1000;

    const CHANNEL_COMMON = {
        m4399: {
            channel: "4399com",
            oauthApi: "https://m.4399api.com/openapiv2/oauth.html",
            refreshApi: "https://m.4399api.com/openapiv2/oauth-getinfobyrefresh.html",
            ua: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36",
        },
        bilibili: {
            channel: "bilibili_sdk",
            qrGenUrl: "https://wpg-api.biligame.com/api/pcg/qrcode/login/generate",
            qrPollUrl: "https://wpg-api.biligame.com/api/pcg/qrcode/login/status/poll",
            autoLoginUrl: "https://wpg-api.biligame.com/api/pcg/auto.login",
        },
        huawei: {
            channel: "huawei",
            qrHost: "https://id1.cloud.huawei.com",
            asHost: "https://setting1.hicloud.com",
            oauthHost: "https://oauth-login.platform.hicloud.com",
            gameApi: "https://jgw-drcn.jos.dbankcloud.cn/gameservice/api/gbClientApi",
            ver: "53000",
            ua: "com.huawei.hwid/5.3.0.312 (Linux; Android 12; SM-G9910) RestClient/5.3.0.312",
        },
        honor: {
            channel: "honor_sdk",
            accountAppId: "com.hihonor.id",
            accountVer: "9.0.2.351",
            ifaceVer: "60101",
            gameCenterApi: "https://gamecenter-api-drcn.hispace.hihonorcloud.com",
            apkVer: 20014303,
            apkVerName: "2.0.14.301",
            coreVer: 80014303,
            areaId: "1",
            chId: "HONOR_01",
            amsPkg: "com.hihonor.gameassistant.gameservice",
            sites: {
                "1": ["hnid-drcn.cloud.hihonor.com", "hnid-drcn.platform.hihonorcloud.com", "login.platform.hihonorcloud.com"],
                "5": ["hnid-dra.cloud.hihonor.com", "hnid-dra.platform.hihonorcloud.com", "hnoauth-login-dra.cloud.hihonor.com"],
                "7": ["hnid-dre.cloud.hihonor.com", "hnid-dre.platform.hihonorcloud.com", "hnoauth-login-dre.cloud.hihonor.com"],
                "8": ["hnid-drru.cloud.hihonor.com", "hnid-drru.platform.hihonorcloud.com", "hnoauth-login-drru.cloud.hihonor.com"],
            },
        },
        vivo: {
            channel: "nearme_vivo",
            loginUrl: "https://passport.vivo.com.cn/#/login?client_id=67&redirect_uri=https%3A%2F%2Fjoint.vivo.com.cn%2Fgame-subaccount-login%3Ffrom%3Dlogin&cha=1",
            getBaseUrl: "https://joint.vivo.com.cn/h5/union/get",
            useUrl: "https://joint.vivo.com.cn/h5/union/use",
            ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/105.0.0.0 Safari/537.36 Edg/105.0.1343.27",
        },
        oppo: {
            channel: "oppo",
            loginUrl: "https://muc.heytap.com/account-external-sdk/login",
            webviewUa:
                "Mozilla/5.0 (Linux; Android 12.0.0; MI=8 Build/V417IR; wv) " +
                "AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/101.0.4951.61 " +
                "Safari/537.36 DayNight/0 ColorOSVersion/ language/zh languageTag/zh-CN " +
                "locale/zh_CN timeZone/Asia/Shanghai model/MI appPackageName/com.heytap.htms " +
                "appVersion/2012701 foldMode/ largeScreen/false displayWidth/1600 displayHeight/864 " +
                "realScreenWidth/1600 realScreenHeight/900 navHeight/72 isThird/1 X-BusinessSystem/other " +
                "hardwareType/Mobile isMagicWindow/0 isTalkBackState/0 JSBridge/2 ClientType/UserCenter " +
                "usercenter/2.1.27_efe796d_250819_outgoing_dom_f91d222_250808 WebFitMethod/1 switchHost/1 " +
                "localstorageEncrypt/1 deepThemeColor/rgba(0,189,19,1.0) themeColor/rgba(0,189,19,1.0) " +
                "isPanel/0 regionCode/CN Business/account",
            pkgAccountSdk: "com.oplus.account.open.sdk",
            pkgHost: "com.heytap.htms",
            appVersion: 2012701,
            appVersionStr: "2012701",
            bizk: "3cd48b0c781835478b0a1783a9eff0c9",
            bizkSecret: "6CyfIPKEDKF0RIR3fdtFsQ==",
            bizAppKey: "cd73441423364d90a6ac6fe2bc727542",
            appId: "31288517",
            pkgNameSign: "00e7ec6745698936072925f64fc2a3e8",
            openAccountBase: "https://uc-client-cn.heytapmobi.com",
            authVerifyBase: "https://client-uc.heytapmobi.com",
            gameSdkBase: "https://isdk.heytapmobi.com",
            sign2Oak: "a78b923440df20ce",
            sign2Salt: "a31cfccd172003e00f5ac59c95387a3b",
            rsaBlobStoreNew:
                "STORENEW" +
                "MIICeAIBADANBgkqhkiG9w0BAQEFAASCAmIwggJeAgEAAoGBANYFY/UJGSzhIhpx6YM5KJ9yRHc7YeURxzb9tDvJvMfENHlnP3DtVkOIjERbpsSd76fjtZnMWY60TpGLGyrNkvuV40L15JQhHAo9yURpPQoI0eg3SLFmTEI/MUiPRCwfwYf2deqKKlsmMSysYYHX9JiGzQuWiYZaawxprSuiqDGvAgMBAAECgYEAtQ0QV00gGABISljNMy5aeDBBTSBWG2OjxJhxLRbndZM81OsMFysgC7dq+bUS6ke1YrDWgsoFhRxxTtx/2gDYciGp/c/h0Td5pGw7T9W6zo2xWI5oh1WyTnn0Xj17O9CmOk4fFDpJ6bapL+fyDy7gkEUChJ9+p66WSAlsfUhJ2TECQQD5sFWMGE2IiEuz4fIPaDrNSTHeFQQr/ZpZ7VzB2tcG7GyZRx5YORbZmX1jR7l3H4F98MgqCGs88w6FKnCpxDK3AkEA225CphAcfyiH0ShlZxEXBgIYt3V8nQuc/g2KJtiV6eeFkxmOMHbVTPGkARvt5VoPYEjwPTg43oqTDJVtlWagyQJBAOvEeJLno9aHNExvznyD4/pR4hec6qqLNgMyIYMfHCl6d3UodVvC1HO1/nMPl+4GvuRnxuoBtxj/PTe7AlUbYPMCQQDOkf4sVv58tqslO+I6JNyHy3F5RCELtuMUR6rG5x46FLqqwGQbO8ORq+m5IZHTV/Uhr4h6GXNwDQRh1EpVW0gBAkAp/v3tPI1riz6UuG0I6uf5er26yl5evPyPrjrD299L4Qy/1EIunayC7JYcSGlR01+EDYYgwUkec+QgrRC/NstV",
        },
        myapp: {
            channel: "myapp",
            sigMagic: "5C2F##3[6$^(68#%#D3E96;]35q#FB46",
            qqCodeKey: "yyb@cloud_game:CQ8FA#",
            _qqUaEnc: "AtkH87pZQW93MUsApOPgmzeCmYzYTBO8l2oL2heBstMqYpijXmtj1y8SZC4wjLJMJQHYXsXkwH9HgZdH6gcg0i6PtRL2ySOPolkwl0GJMhVdQpUP7P/jPw636a7FD8o0T4sopvzfd4hXrIWsxf2/zk1f45ZzXfb4APoznUtNdTlkDJBPKWKtiAud6QEXLAiPjeNceUKST0E1F3mBk6WXeyY=",
            get qqUa() { return decryptUaConst(this._qqUaEnc); },
        },
        uc: {
            channel: "uc_platform",
            appId: "17",
            clientSdkVer: "9.8.1.4",
            initRsaVer: 1,
            initRsaPubKeyB64:
                "MFwwDQYJKoZIhvcNAQEBBQADSwAwSAJBAKjnX9Dkb4gVT2PbXg9QLPUS" +
                "moOQndKra4wfGwub16R/zjdqLJgDo6DisetD4diIw/1gjdSU+6nCEaiK" +
                "+5a9F/8CAwEAAQ==",
            hostMap: {
                "unifiedAccount.sendSmsCode": "sdk-account.9game.cn",
                "unifiedAccount.loginBySmsCode": "sdk-account.9game.cn",
            },
            defaultHost: "sdk.9game.cn",
        },
        kuaishou: {
            channel: "kuaishou_new",
            oauthAuthorizeUrl: "https://open.kuaishou.com/oauth2/authorize",
            gameApiHost: "https://game-channel.gamed.kuaishou.com",
            pathGameLogin: "/game/login?platform=ks",
            pathRefreshToken: "/game/refresh_token",
            pathUserInfo: "/game/user_info",
            defaultAllinSdkVersion: "1.22.0",
            defaultKwaiSdkVersion: "1.5.0.465-full",
            defaultSdkVersion: "1.5.0.465",
            defaultAppChannel: "kuaishou_new",
            defaultScope: "user_info",
        },
        m233: {
            channel: "m233",
            defaultLoginChannel: "233leyuan",
            defaultAppChannel: "allysdk.233leyuan",
            appApiBaseUrl: "https://api.233lyly.com",
            pathAppSendSms: "/auth/v1/sms/phone/login/with/length",
            pathAppPhoneLogin: "/auth/v1/phone/login",
            pathAppTokenRenew: "/auth/v1/double/token/renew",
            pathCaptchaCreate: "/verification/captcha/create",
            pathCaptchaVerify: "/verification/captcha/verify",
            captchaBizCode: "ly_login_1wd65k6j",
            captchaType: "blockPuzzle",
            appVersionCode: "4918769",
            ssoBaseUrl: "https://sso.233lyly.com",
            pathEmpowerCheck: "/sso/sdk/empower/v2/check",
            pathEmpowerToken: "/sso/sdk/empower/v2/auth/token",
            combineBaseUrl: "https://combine.233lyly.com/",
            pathSsoCheck: "combine/auth/v2/account/sso/check",
            pathAccountCheck: "combine/auth/v2/account/check",
            defaultMpgSdkVersion: "30222",
            defaultCpId: "168061",
            defaultVersionName: "1.0.0",
            defaultVersionCode: 100,
            edVersion: "AO",
        },
    };

    const GAMES = {
        ma75: {
            name: "光·遇",
            sign_key: "lM8jwFDFbrbKABNJr3IAKZHyavfDQfHu",
            app_scheme: "com.netease.mpay.2jfepsztqu7vc0fg",
            disable_select_platform: true,
            channels: {
                "4399com": {
                    game_key: "114816",
                    package_name: "com.netease.sky.m4399",
                    sdk_version: "3.16.0",
                    game_version: "0.14.0",
                    game_version_code: 140,
                },
                bilibili_sdk: {
                    bili_game_id: "833",
                    app_key: "h9Ejat5tFh81cq8",
                    sdk_version: "5.9.6",
                },
                huawei: {
                    app_id: "100685413",
                    cp_id: "900086000000106632",
                    package_name: "com.netease.sky.huawei",
                    sdk_version: "6.1.0.301",
                },
                honor_sdk: {
                    app_id: "104450825",
                    cp_id: "109999802650",
                    package_name: "com.netease.sky.honor",
                    sdk_version: "2.0.17.301",
                },
                nearme_vivo: {
                    package_name: "com.netease.sky.vivo",
                    sdk_version: "4.7.2.0",
                },
                myapp: {
                    wx_app_id: "wx365db603f56bf4da",
                    offer_id: "1109425751",
                    sdk_version: "2.2.2",
                },
                uc_platform: {
                    uc_game_id: 918836,
                    version_code: 412659,
                    version_name: "0.16.5",
                    sdk_version: "9.7.12.0",
                },
                m233: {
                    app_key: "168061442297",
                    cp_id: "168061",
                    login_channel: "233leyuan",
                    app_channel: "allysdk.233leyuan",
                    package_name: "com.netease.sky.meta",
                    version_name: "0.17.0",
                    version_code: 431999,
                    mpg_sdk_version: "30222",
                    sdk_version: "3.2.22",
                },
            },
        },
        g66: {
            name: "明日之后",
            sign_key: "-BQb6RCHHhYI1ADS6pJigOehE-sITVya",
            app_scheme: "com.netease.mpay.rkga1gfecirghixi",
            inject_platform_prop: true,
            channels: {
                "4399com": {
                    game_key: "114816",
                    package_name: "com.netease.mrzh.m4399",
                    sdk_version: "3.14.4",
                },
                huawei: {
                    app_id: "100245697",
                    cp_id: "900086000000106632",
                    package_name: "com.netease.mrzh.huawei",
                    sdk_version: "6.1.0.301",
                },
                honor_sdk: {
                    app_id: "104451293",
                    cp_id: "109999802650",
                    package_name: "com.netease.mrzh.honor",
                    sdk_version: "2.0.15.301",
                },
                nearme_vivo: {
                    package_name: "com.netease.mrzh.vivo",
                    sdk_version: "4.9.1.0",
                },
                oppo: {
                    package_name: "com.netease.mrzh.nearme.gamecenter",
                    sdk_version: "6070105",
                },
                myapp: {
                    wx_app_id: "wx0e002353baf972cb",
                    offer_id: "1106958946",
                    sdk_version: "2.2.2",
                },
                uc_platform: {
                    uc_game_id: 833255,
                    login_channel: "uc_platform",
                    app_channel: "allysdk.uc_platform",
                    version_code: 766,
                    version_name: "5.0.766",
                    sdk_version: "9.7.8.0",
                    },
            },
        },
        h55: {
            name: "第五人格",
            sign_key: "SvShWXDcmogbZJoU3YWe3Su3Ci-mCRcw",
            app_scheme: "com.netease.id5",
            inject_platform_prop: true,
            channels: {
                "4399com": {
                    game_key: "114816",
                    package_name: "com.netease.dwrg.m4399",
                    sdk_version: "3.16.0",
                },
                bilibili_sdk: {
                    bili_game_id: "301",
                    app_key: "h9Ejat5tFh81cq8",
                    sdk_version: "5.9.6",
                },
                huawei: {
                    app_id: "100129243",
                    cp_id: "900086000000106632",
                    package_name: "com.netease.dwrg.huawei",
                    sdk_version: "6.1.0.301",
                },
                honor_sdk: {
                    app_id: "104450525",
                    cp_id: "109999802650",
                    package_name: "com.netease.dwrg.honor",
                    sdk_version: "2.0.14.301",
                },
                nearme_vivo: {
                    package_name: "com.netease.dwrg5.vivo",
                    sdk_version: "4.7.2.0",
                },
                oppo: {
                    package_name: "com.netease.dwrg.nearme.gamecenter",
                    sdk_version: "6070105",
                },
                myapp: {
                    wx_app_id: "wxc88a4fdf253cb98c",
                    offer_id: "1106682786",
                    sdk_version: "2.2.2",
                },
                uc_platform: {
                    uc_game_id: 800051,
                    version_code: 262401653,
                    version_name: "2026.0828.1653",
                    sdk_version: "9.7.10.0",
                },
            },
        },
        g37: {
            name: "阴阳师",
            sign_key: "67NZ2Sw4p_QHNoSi1XTm7fJSb0-fpQVf",
            app_scheme: "com.netease.onmyoji",
            use_simulator_bridge: true,
            qr_code_params: {
                cv: "a5.21.0",
                app_channel: "netease.mumumnqmacos_cps_dev",
                qrcode_channel_type: "3",
            },
            channels: {
                "4399com": {
                    game_key: "114816",
                    package_name: "com.netease.onmyoji.m4399",
                    sdk_version: "3.12.2",
                },
                bilibili_sdk: {
                    bili_game_id: "166",
                    app_key: "8dd76735d22d4191b4eefdc3152f79ac",
                    sdk_version: "5.9.6",
                },
                huawei: {
                    app_id: "10531189",
                    cp_id: "900086000000106632",
                    package_name: "com.netease.onmyoji.huawei",
                    sdk_version: "6.1.0.301",
                    extra_sdk_info: true,
                },
                honor_sdk: {
                    app_id: "104451104",
                    cp_id: "109999802650",
                    package_name: "com.netease.onmyoji.honor",
                    sdk_version: "2.0.14.301",
                },
                nearme_vivo: {
                    package_name: "com.netease.onmyoji.vivo",
                    sdk_version: "4.7.2.0",
                },
                oppo: {
                    package_name: "com.netease.onmyoji.nearme.gamecenter",
                    sdk_version: "6070105",
                },
                myapp: {
                    wx_app_id: "wx29b9e58996008b84",
                    offer_id: "1105545164",
                    sdk_version: "2.2.2",
                },
            },
        },
        u5: {
            name: "蛋仔派对",
            sign_key: "AFhte0-UFSsBUxO3yaM747mxyQHGiG06",
            app_scheme: "com.netease.mpay.kkgdif1xbdak0jbe",
            inject_platform_prop: true,
            channels: {
                "4399com": {
                    game_key: "114816",
                    package_name: "com.netease.party.m4399",
                    sdk_version: "3.14.4",
                },
                huawei: {
                    app_id: "103596439",
                    cp_id: "900086000000106632",
                    package_name: "com.netease.party.huawei",
                    sdk_version: "6.1.0.301",
                },
                honor_sdk: {
                    app_id: "104450728",
                    cp_id: "109999802650",
                    package_name: "com.netease.party.honor",
                    sdk_version: "2.0.17.301",
                },
                nearme_vivo: {
                    package_name: "com.netease.party.vivo",
                    sdk_version: "4.7.2.0",
                },
                oppo: {
                    package_name: "com.netease.party.nearme.gamecenter",
                    sdk_version: "6070105",
                },
                myapp: {
                    wx_app_id: "wx7869269b36f12fb3",
                    offer_id: "1112051453",
                    sdk_version: "2.2.2",
                },
                kuaishou_new: {
                    app_id: "ks700309745414378879",
                    package_name: "com.netease.party.kuaishou",
                    sdk_version: "1.5.0.465",
                },
                m233: {
                    app_key: "1239037058",
                    cp_id: "168061",
                    login_channel: "233leyuan",
                    app_channel: "233leyuan",
                    package_name: "com.netease.party.meta",
                    version_name: "1.0.313",
                    version_code: 313,
                    mpg_sdk_version: "30218",
                    sdk_version: "3.2.18",
                },
            },
        },
        ma78: {
            name: "实况足球",
            sign_key: "QFfWa20Aj-kErIZJULkRbVIvgfSme676",
            app_scheme: "com.netease.mpay.ju9uxziadyhvbotf",
            inject_platform_prop: true,
            qr_code_params: {
                cv: "a5.21.0",
                app_channel: "netease.mumumnqmacos_cps_dev",
                qrcode_channel_type: "3",
            },
            channels: {
                huawei: {
                    app_id: "100190221",
                    cp_id: "900086000000106632",
                    package_name: "com.netease.pes.huawei",
                    sdk_version: "6.13.0.300",
                    openid_auth: true,
                },
                honor_sdk: {
                    app_id: "104451084",
                    cp_id: "109999802650",
                    package_name: "com.netease.pes.honor",
                    sdk_version: "2.0.17.301",
                },
                nearme_vivo: {
                    package_name: "com.netease.pes.vivo",
                    sdk_version: "4.7.2.0",
                },
                uc_platform: {
                    uc_game_id: 546815,
                    version_code: 311010002,
                    version_name: "11.1.0",
                    sdk_version: "9.7.12.0",
                },
            },
        },
    };

    const MODES = [
        { id: "ios", name: "网易官服iOS", shortName: "官服 iOS", desc: "原生 iOS 登录", auth: "none" },
        { id: "official", name: "网易官服安卓", shortName: "官服安卓", desc: "官服安卓登录，支持原生扫码登录", auth: "none" },
        { id: "4399com", name: "4399 渠道服", shortName: "4399", desc: "Safari 网页授权", auth: "redirect" },
        { id: "bilibili_sdk", name: "B 站渠道服", shortName: "B站", desc: "B站 App 扫码登录", auth: "qr" },
        { id: "huawei", name: "华为渠道服", shortName: "华为", desc: "扫码或网页登录华为账号", auth: "qr_web" },
        { id: "honor_sdk", name: "荣耀渠道服", shortName: "荣耀", desc: "扫码或网页登录荣耀账号", auth: "qr_web" },
        { id: "nearme_vivo", name: "VIVO 渠道服", shortName: "VIVO", desc: "扫码或网页登录 VIVO 账号 · 支持切换小号", auth: "redirect" },
        { id: "oppo", name: "OPPO 渠道服", shortName: "OPPO", desc: "扫码或网页登录 OPPO 欢太账号 · 支持切换小号", auth: "redirect" },
        { id: "myapp", name: "应用宝（微信）", shortName: "微信", desc: "微信扫码授权", auth: "qr_img" },
        { id: "myapp_qq", name: "应用宝（QQ）", shortName: "QQ", desc: "QQ 扫码或本机 QQ 授权", auth: "qr_web" },
        { id: "uc_platform", name: "九游渠道服", shortName: "九游", desc: "手机号短信验证码登录 · 支持切换小号", auth: "sms" },
        { id: "kuaishou_new", name: "快手渠道服", shortName: "快手", desc: "Safari 网页授权登录", auth: "redirect" },
        { id: "m233", name: "233 乐园渠道服", shortName: "233乐园", desc: "手机号短信验证码登录", auth: "sms" },
        { id: "douyin", name: "抖音渠道服", shortName: "抖音", desc: "抖音服绑定的网易手机账号短信验证码登录", auth: "douyin_sms" },
    ];

    const MPAY_QR_CV = "c3.15.0";
    const BRIDGE_UID = "9900112233445566";
    const BRIDGE_TOKEN = "netease_qr_bridge_token";
    const BRIDGE_CODE_PREFIX = "netease_qr_bridge_";

    const SAUTH_RE = /^https:\/\/(?:mgbsdk\.matrix\.netease\.com|mgb-[a-z0-9_]+\.unisdk\.netease\.com)(\/([a-z0-9_]+)\/sdk\/uni_sauth)(\?[^#]*)?$/;
    const PANEL_RE = /^https:\/\/mgbsdk\.matrix\.netease\.com\/netease-panel(\/[^?#]*)?(?:\?([^#]*))?$/;
    const UC_RECHECK_CB_RE = /^https?:\/\/mikasa\.ackerman\/login\/onRecheckSuccess(?:\?([^#]*))?$/i;
    const UC_RECHECK_CB_LOCAL_RE = /^https?:\/\/mgbsdk\.matrix\.netease\.com\/netease-panel\/uc-recheck-cb(?:\?([^#]*))?$/i;
    const M4399_CB_RE = /^https:\/\/m\.4399api\.com\/openapi\/oauth-callback\.html(?:\?([^#]*))?$/;
    const VIVO_CB_RE = /^https:\/\/joint\.vivo\.com\.cn\/game-subaccount-login(?:\?([^#]*))?$/;
    const OPPO_BRIDGE_RE = /^https:\/\/muc\.heytap\.com\/__oppo_bridge(\/[^?#]*)(?:\?([^#]*))?$/i;
    const OPPO_WEB_RE = /^https:\/\/(?:muc|safe|id|titan)\.heytap\.com(\/[^?#]*)(?:\?([^#]*))?$/i;
    const OPPO_STATIC_RE = /\.(?:js|css|png|jpg|jpeg|gif|webp|svg|ico|woff2?|ttf|eot|map|json|mp4|webm)(?:\?|$)/i;
    const KUAISHOU_OAUTH_RE = /^https:\/\/open\.kuaishou\.com\/oauth2\/(?:authorize|web\/api\/(?:grant|redirect))(?:\?[^#]*)?$/i;
    const MPAY_LOGIN_METHODS_RE = /^https:\/\/service\.mkey\.163\.com\/mpay\/games\/([^/?#]+)\/login_methods(?:\?[^#]*)?$/;
    const MPAY_CONFIG_RE = /^https:\/\/service\.mkey\.163\.com\/mpay\/games\/([^/?#]+)\/config(?:\?[^#]*)?$/;
    const MPAY_CREATE_LOGIN_RE = /^https:\/\/service\.mkey\.163\.com\/mpay\/api\/qrcode\/create_login(?:\?[^#]*)?$/;
    const MPAY_QUERY_RE = /^https:\/\/service\.mkey\.163\.com\/mpay\/api\/qrcode\/query(?:\?[^#]*)?$/;
    const MPAY_EXCHANGE_TOKEN_RE = /^https:\/\/service\.mkey\.163\.com\/mpay\/api\/users\/login\/qrcode\/exchange_token(?:\?[^#]*)?$/;
    const MPAY_GAME_USER_RE = /^https:\/\/service\.mkey\.163\.com\/mpay\/games\/([^/?#]+)\/devices\/[^/?#]+\/users\/([^/?#]+)(?:\/(info|user_center|logout))?(?:\?[^#]*)?$/i;;
        const MPAY_USERS_API_RE = /^https:\/\/service\.mkey\.163\.com(\/mpay\/api\/users\/[^?#]*)(?:\?([^#]*))?$/i;

    const HEX_SHA256_RE = /^[a-fA-F0-9]{64}$/;
    const BASE64_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
    const HOP_HEADER_RE = /^(?:content-length|content-encoding|transfer-encoding|connection)$/i;
    const FORWARD_STRIP_RE = /^(?:content-length|content-encoding|transfer-encoding|connection|x-requested-with)$/i;

    const B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const SHA256_INIT = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    const SHA256_K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    const MD5_S = [
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];
    const MD5_K = [
        0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
        0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
        0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
        0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
        0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
        0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
        0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
        0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
    ];

    function log(tag, detail) {
        if (!DEBUG) return;
        if (typeof console === "object" && console && typeof console.log === "function") {
            console.log("[netease-all] " + tag + (detail ? " | " + detail : ""));
        }
    }

    function notify(title, sub, detail) {
        log(title + " " + sub, detail);
    }

    function isPlainObject(v) {
        return v !== null && typeof v === "object" && !Array.isArray(v);
    }

    function findHeaderKey(headers, name) {
        const lower = name.toLowerCase();
        return Object.keys(headers || {}).find((k) => k.toLowerCase() === lower);
    }

    function getHeader(headers, name) {
        const k = findHeaderKey(headers, name);
        if (!k) return "";
        const v = headers[k];
        if (Array.isArray(v)) return v.join("; ");
        return v === undefined || v === null ? "" : String(v);
    }

    function hex2(b) {
        const v = b & 0xff;
        return (v < 16 ? "0" : "") + v.toString(16);
    }

    function utf8ToBytes(str) {
        const encoded = encodeURIComponent(String(str));
        const out = [];
        for (let i = 0; i < encoded.length; i++) {
            if (encoded[i] === "%") {
                out.push(parseInt(encoded.slice(i + 1, i + 3), 16));
                i += 2;
            } else {
                out.push(encoded.charCodeAt(i));
            }
        }
        return out;
    }

    function bytesToUtf8(bytes) {
        if (!bytes || !bytes.length) return "";
        if (typeof TextDecoder === "function") {
            try { return new TextDecoder("utf-8").decode(bytes); } catch (_) {}
        }
        let esc = "";
        for (let i = 0; i < bytes.length; i++) esc += "%" + hex2(bytes[i]);
        try { return decodeURIComponent(esc); } catch (_) {
            let s = "";
            for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
            return s;
        }
    }

    function md5Hex(str) {
        const bytes = utf8ToBytes(str);
        const origLen = bytes.length;
        bytes.push(0x80);
        while (bytes.length % 64 !== 56) bytes.push(0);
        const lo = (origLen * 8) >>> 0;
        const hi = Math.floor((origLen * 8) / 0x100000000) >>> 0;
        for (let i = 0; i < 4; i++) bytes.push((lo >>> (i * 8)) & 0xff);
        for (let i = 0; i < 4; i++) bytes.push((hi >>> (i * 8)) & 0xff);

        let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
        const m = new Array(16);
        for (let off = 0; off < bytes.length; off += 64) {
            for (let i = 0; i < 16; i++) {
                const j = off + i * 4;
                m[i] = bytes[j] | (bytes[j + 1] << 8) | (bytes[j + 2] << 16) | (bytes[j + 3] << 24);
            }
            let a = a0, b = b0, c = c0, d = d0;
            for (let i = 0; i < 64; i++) {
                let f, g;
                if (i < 16) { f = (b & c) | (~b & d); g = i; }
                else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) & 15; }
                else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) & 15; }
                else { f = c ^ (b | ~d); g = (7 * i) & 15; }
                const tmp = (a + f + MD5_K[i] + m[g]) | 0;
                const s = MD5_S[i];
                const rot = (tmp << s) | (tmp >>> (32 - s));
                a = d; d = c; c = b; b = (b + rot) | 0;
            }
            a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
        }
        let out = "";
        for (const w of [a0, b0, c0, d0]) {
            out += hex2(w) + hex2(w >>> 8) + hex2(w >>> 16) + hex2(w >>> 24);
        }
        return out;
    }

    function rotr32(v, s) {
        return (v >>> s) | (v << (32 - s));
    }

    function sha256Bytes(messageBytes) {
        const padded = messageBytes.slice();
        const bitLen = padded.length * 8;
        padded.push(0x80);
        while (padded.length % 64 !== 56) padded.push(0);
        const hi = Math.floor(bitLen / 0x100000000);
        const lo = bitLen >>> 0;
        for (let i = 3; i >= 0; i--) padded.push((hi >>> (i * 8)) & 0xff);
        for (let i = 3; i >= 0; i--) padded.push((lo >>> (i * 8)) & 0xff);

        const state = SHA256_INIT.slice();
        const w = new Array(64);
        for (let off = 0; off < padded.length; off += 64) {
            for (let i = 0; i < 16; i++) {
                const j = off + i * 4;
                w[i] = (padded[j] << 24) | (padded[j + 1] << 16) | (padded[j + 2] << 8) | padded[j + 3];
            }
            for (let i = 16; i < 64; i++) {
                const w15 = w[i - 15], w2 = w[i - 2];
                const s0 = rotr32(w15, 7) ^ rotr32(w15, 18) ^ (w15 >>> 3);
                const s1 = rotr32(w2, 17) ^ rotr32(w2, 19) ^ (w2 >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
            }
            let [a, b, c, d, e, f, g, h] = state;
            for (let i = 0; i < 64; i++) {
                const sum1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
                const ch = (e & f) ^ (~e & g);
                const t1 = (h + sum1 + ch + SHA256_K[i] + w[i]) | 0;
                const sum0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
                const maj = (a & b) ^ (a & c) ^ (b & c);
                const t2 = (sum0 + maj) | 0;
                h = g; g = f; f = e; e = (d + t1) | 0;
                d = c; c = b; b = a; a = (t1 + t2) | 0;
            }
            state[0] = (state[0] + a) | 0; state[1] = (state[1] + b) | 0;
            state[2] = (state[2] + c) | 0; state[3] = (state[3] + d) | 0;
            state[4] = (state[4] + e) | 0; state[5] = (state[5] + f) | 0;
            state[6] = (state[6] + g) | 0; state[7] = (state[7] + h) | 0;
        }
        const out = [];
        for (let i = 0; i < 8; i++) {
            const x = state[i];
            out.push((x >>> 24) & 0xff, (x >>> 16) & 0xff, (x >>> 8) & 0xff, x & 0xff);
        }
        return out;
    }

    function sha256Hex(str) {
        return sha256Bytes(utf8ToBytes(str)).map(hex2).join("");
    }

    function hmacSha256Bytes(keyStr, msgStr) {
        let kb = utf8ToBytes(keyStr);
        if (kb.length > 64) kb = sha256Bytes(kb);
        while (kb.length < 64) kb.push(0);
        const ipad = kb.map((x) => x ^ 0x36);
        const opad = kb.map((x) => x ^ 0x5c);
        return sha256Bytes(opad.concat(sha256Bytes(ipad.concat(utf8ToBytes(msgStr)))));
    }

    function hmacSha256Hex(keyStr, msgStr) {
        return hmacSha256Bytes(keyStr, msgStr).map(hex2).join("");
    }

    function hmacSha256Base64(keyStr, msgStr) {
        return base64EncodeBytes(hmacSha256Bytes(keyStr, msgStr));
    }

    function base64EncodeBytes(bytes) {
        let out = "";
        for (let i = 0; i < bytes.length; i += 3) {
            const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
            out +=
                B64_ALPHABET[(n >>> 18) & 63] +
                B64_ALPHABET[(n >>> 12) & 63] +
                (i + 1 < bytes.length ? B64_ALPHABET[(n >>> 6) & 63] : "=") +
                (i + 2 < bytes.length ? B64_ALPHABET[n & 63] : "=");
        }
        return out;
    }

    function base64DecodeBytes(b64) {
        const clean = String(b64 || "").replace(/\s+/g, "");
        if (!clean || !BASE64_RE.test(clean)) throw new Error("invalid_base64");
        const pad = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
        const out = new Uint8Array((clean.length / 4) * 3 - pad);
        let p = 0;
        for (let i = 0; i < clean.length; i += 4) {
            const a = B64_ALPHABET.indexOf(clean[i]);
            const b = B64_ALPHABET.indexOf(clean[i + 1]);
            const c = clean[i + 2] === "=" ? 0 : B64_ALPHABET.indexOf(clean[i + 2]);
            const d = clean[i + 3] === "=" ? 0 : B64_ALPHABET.indexOf(clean[i + 3]);
            const n = (a << 18) | (b << 12) | (c << 6) | d;
            out[p++] = (n >>> 16) & 0xff;
            if (clean[i + 2] !== "=") out[p++] = (n >>> 8) & 0xff;
            if (clean[i + 3] !== "=") out[p++] = n & 0xff;
        }
        return out;
    }

    function base64EncodeUtf8(str) {
        return base64EncodeBytes(utf8ToBytes(str));
    }

    function decodeSauthJsonFlexible(raw) {
        if (isPlainObject(raw)) return { obj: raw, fmt: "obj" };
        if (typeof raw !== "string") return { obj: null, fmt: typeof raw };
        let s = raw.trim();
        if (!s) return { obj: null, fmt: "empty" };
        if (s.startsWith("{")) return { obj: JSON.parse(s), fmt: "json" };
        if (s.startsWith('"') && s.endsWith('"')) {
            try {
                const unq = JSON.parse(s);
                if (typeof unq === "string") s = unq.trim();
                if (s.startsWith("{")) return { obj: JSON.parse(s), fmt: "quoted_json" };
            } catch (_) {}
        }
        if (s.indexOf("%") !== -1) {
            try {
                const dec = decodeURIComponent(s).trim();
                if (dec.startsWith("{")) return { obj: JSON.parse(dec), fmt: "url_json" };
                s = dec;
            } catch (_) {}
        }
        // Try flexible base64 (strip whitespace & escaped slashes, URL-safe, auto-pad)
        const b64Candidate = s.replace(/\\\//g, "/").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
        let padded = b64Candidate;
        while (padded.length % 4 !== 0) padded += "=";
        if (BASE64_RE.test(padded)) {
            const txt = base64DecodeUtf8(padded).trim();
            if (txt.startsWith("{")) return { obj: JSON.parse(txt), fmt: "b64_json" };
            return { obj: null, fmt: "b64_nonjson(len=" + txt.length + ")" };
        }
        const bad = Array.from(new Set(b64Candidate.replace(/[A-Za-z0-9+/=]/g, "").split(""))).slice(0, 8).join("");
        return { obj: null, fmt: "unknown(len=" + s.length + ",bad=" + bad + ")" };
    }

    function base64DecodeFlexibleUtf8(raw) {
        let clean = String(raw || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
        while (clean.length % 4 !== 0) clean += "=";
        return base64DecodeUtf8(clean);
    }

    function base64DecodeUtf8(b64) {
        if (typeof b64 !== "string" || b64.length === 0 || b64.length > 524288 || !BASE64_RE.test(b64)) {
            throw new Error("invalid_base64");
        }
        let esc = "";
        for (let i = 0; i < b64.length; i += 4) {
            const a = B64_ALPHABET.indexOf(b64[i]);
            const b = B64_ALPHABET.indexOf(b64[i + 1]);
            const c = b64[i + 2] === "=" ? 0 : B64_ALPHABET.indexOf(b64[i + 2]);
            const d = b64[i + 3] === "=" ? 0 : B64_ALPHABET.indexOf(b64[i + 3]);
            const n = (a << 18) | (b << 12) | (c << 6) | d;
            const cnt = b64[i + 2] === "=" ? 1 : b64[i + 3] === "=" ? 2 : 3;
            for (let j = 0; j < cnt; j++) esc += "%" + hex2((n >>> (16 - j * 8)) & 0xff);
        }
        return decodeURIComponent(esc);
    }

    function quoteStrict(v) {
        return encodeURIComponent(String(v === undefined || v === null ? "" : v))
            .replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
    }

    function encodeForm(obj) {
        return Object.keys(obj)
            .filter((k) => obj[k] !== undefined && obj[k] !== null)
            .map((k) => quoteStrict(k) + "=" + quoteStrict(obj[k]))
            .join("&");
    }

    function parseQuery(qs) {
        const out = {};
        if (!qs) return out;
        for (const pair of qs.split("&")) {
            if (!pair) continue;
            const eq = pair.indexOf("=");
            const k = eq >= 0 ? pair.slice(0, eq) : pair;
            const v = eq >= 0 ? pair.slice(eq + 1) : "";
            try {
                out[decodeURIComponent(k.replace(/\+/g, " "))] = decodeURIComponent(v.replace(/\+/g, " "));
            } catch (_) {
                out[k] = v;
            }
        }
        return out;
    }

    function randomChars(chars, len) {
        let s = "";
        for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
        return s;
    }

    function randomHex(len) {
        return randomChars("0123456789abcdef", len);
    }

    function randomDigits(len) {
        return randomChars("0123456789", len);
    }

    function randomUuid() {
        const h = randomHex(32);
        return h.slice(0, 8) + "-" + h.slice(8, 12) + "-4" + h.slice(13, 16) + "-a" + h.slice(17, 20) + "-" + h.slice(20, 32);
    }

    function escapeXml(str) {
        return String(str === undefined || str === null ? "" : str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&apos;");
    }

    function parseXmlTag(xml, tag) {
        if (typeof xml !== "string") return "";
        const re = new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">", "i");
        const m = re.exec(xml);
        if (!m) return "";
        return m[1].trim()
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, "\"")
            .replace(/&apos;/g, "'")
            .replace(/&amp;/g, "&");
    }

    function parseCookieString(cookieStr) {
        const jar = {};
        if (typeof cookieStr !== "string" || !cookieStr) return jar;
        for (const part of cookieStr.split(";")) {
            const eq = part.indexOf("=");
            if (eq <= 0) continue;
            const k = part.slice(0, eq).trim();
            const v = part.slice(eq + 1).trim();
            if (k) jar[k] = v;
        }
        return jar;
    }

    function mergeSetCookies(jar, headers) {
        const out = Object.assign({}, jar || {});
        if (!headers) return out;
        for (const k of Object.keys(headers)) {
            if (k.toLowerCase() !== "set-cookie") continue;
            const raw = headers[k];
            const rawList = Array.isArray(raw) ? raw : [raw];
            for (const entry of rawList) {
                const items = String(entry).split(/,\s*(?=[^;,=\s]+=)/);
                for (const item of items) {
                    const first = String(item).split(";")[0];
                    const eq = first.indexOf("=");
                    if (eq <= 0) continue;
                    const name = first.slice(0, eq).trim();
                    const val = first.slice(eq + 1).trim();
                    if (name) out[name] = val;
                }
            }
        }
        return out;
    }

    function serializeCookies(jar) {
        return Object.keys(jar || {})
            .filter((k) => jar[k] !== undefined && jar[k] !== "")
            .map((k) => k + "=" + jar[k])
            .join("; ");
    }

    function encodeUrlQueryAllowed(str) {
        const bytes = utf8ToBytes(String(str));
        let out = "";
        for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            const ok =
                (b >= 0x41 && b <= 0x5a) || (b >= 0x61 && b <= 0x7a) || (b >= 0x30 && b <= 0x39) ||
                b === 0x2d || b === 0x2e || b === 0x5f || b === 0x7e ||
                b === 0x21 || b === 0x24 || b === 0x26 || b === 0x27 ||
                b === 0x28 || b === 0x29 || b === 0x2a || b === 0x2b ||
                b === 0x2c || b === 0x3b || b === 0x3d || b === 0x3a ||
                b === 0x40 || b === 0x2f || b === 0x3f;
            out += ok ? String.fromCharCode(b) : "%" + hex2(b).toUpperCase();
        }
        return out;
    }


    // ── Multi-Game Registry & Persistent State (File + Session) ──

    let _activeContext = null;
    let _pendingFileWrite = null;

    function getGame(gameId) {
        if (typeof gameId === "string" && Object.prototype.hasOwnProperty.call(GAMES, gameId)) {
            return GAMES[gameId];
        }
        return null;
    }

    function resolveGameId(raw) {
        return getGame(raw) ? raw : DEFAULT_GAME_ID;
    }

    function getModesForGame(gameId) {
        return MODES.filter((m) => m.auth === "none" || Boolean(getChannelCfg(gameId, m.id)));
    }

    function getChannelCfg(gameId, channelId) {
        const game = getGame(gameId);
        if (!game || !game.channels) return null;
        if (channelId === "myapp_qq") {
            const m = game.channels.myapp;
            return m && m.offer_id ? m : null;
        }
        if (channelId === "douyin") {
            if (game.channels.douyin) return game.channels.douyin;
            return { app_channel: (gameId === "g37" || gameId === "ma78") ? "netease.douyin_cpt_dev" : "netease.douyin", login_channel: "netease", sdk_version: "5.15.0" };
        }
        return game.channels[channelId] || null;
    }

    function makeEmptyGameState() {
        return { activeMode: "ios", creds: {}, accounts: {}, pendingQr: {}, devices: {}, savedQrSauth: null, savedQrUsers: {} };
    }

    function makeDefaultState() {
        return {
            panelGame: DEFAULT_GAME_ID,
            redirectGame: DEFAULT_GAME_ID,
            qrRemember: false,
            games: {},
            pendingBridgeQr: null,
            pendingOppoWeb: null,
            pendingUcRecheck: null,
            pendingVivoWeb: null,
            pendingQqOAuth: null,
            lastQrSauth: null,
            lastQrChannel: null,
            updateCache: null,
            dismissedNotifyVersion: "",
            lastSeenVersion: "",
        };
    }

    function getGameState(state, gameId) {
        const gid = resolveGameId(gameId);
        if (!isPlainObject(state.games)) state.games = {};
        if (!isPlainObject(state.games[gid])) state.games[gid] = makeEmptyGameState();
        const gs = state.games[gid];
        if (typeof gs.activeMode !== "string") gs.activeMode = "ios";
        if (!isPlainObject(gs.creds)) gs.creds = {};
        if (!isPlainObject(gs.accounts)) gs.accounts = {};
        if (!isPlainObject(gs.pendingQr)) gs.pendingQr = {};
        if (!isPlainObject(gs.devices)) gs.devices = {};
        return gs;
    }

    // ── Multi-Account Credential Store ────────────────────────

    function deriveChannelAccountId(channelId, cred) {
        if (!isPlainObject(cred)) return "acct_" + String(channelId || "");
        let raw = "";
        if (channelId === "4399com" || channelId === "bilibili_sdk") raw = cred.uid;
        else if (channelId === "huawei") raw = cred.userId;
        else if (channelId === "honor_sdk") raw = cred.userId || (cred.unionToken && cred.unionToken.openId);
        else if (channelId === "nearme_vivo") raw = cred.openId || cred.subOpenId;
        else if (channelId === "oppo") raw = (cred.loginResp && cred.loginResp.ssoid) || cred.chosenAccountId;
        else if (channelId === "myapp" || channelId === "myapp_qq") raw = cred.openid;
        else if (channelId === "uc_platform") raw = cred.passportKey || cred.accountId;
        else if (channelId === "kuaishou_new") raw = cred.gameId;
        else if (channelId === "m233") raw = cred.m233Uuid;
        else if (channelId === "douyin") raw = cred.uid || cred.userId || cred.mobile;
        const s = String(raw || "").trim();
        if (s) return s;
        return String(cred._accountId || ("acct_" + String(channelId || "ch")));
    }

    function extractChannelUid(channelId, cred) {
        if (!isPlainObject(cred)) return "";
        if (channelId === "oppo") {
            return String(cred.chosenAccountId || (cred.loginResp && cred.loginResp.ssoid) || "");
        }
        if (channelId === "kuaishou_new") {
            return String(cred.gameId || "");
        }
        if (channelId === "m233") {
            return String(cred.m233Uuid || "");
        }
        return String(
            cred.uid || cred.subOpenId || cred.chosenAccountId || cred.openid ||
            cred.userId || cred.accountId || (cred.unionToken && cred.unionToken.openId) || ""
        );
    }

    function getChannelBucket(gs, channelId) {
        if (!isPlainObject(gs.creds)) gs.creds = {};
        if (!isPlainObject(gs.accounts)) gs.accounts = {};
        const raw = gs.accounts[channelId];
        if (isPlainObject(raw) && Array.isArray(raw.list)) {
            const list = raw.list.filter((e) => isPlainObject(e) && e.id && isPlainObject(e.cred));
            let activeId = typeof raw.activeId === "string" ? raw.activeId : "";
            if (list.length > 0 && !list.some((e) => e.id === activeId)) {
                activeId = list[0].id;
            }
            return { activeId: list.length ? activeId : "", list };
        }
        const legacy = gs.creds[channelId];
        if (isPlainObject(legacy)) {
            const id = deriveChannelAccountId(channelId, legacy);
            return { activeId: id, list: [{ id, cred: legacy }] };
        }
        return { activeId: "", list: [] };
    }

    function persistChannelBucket(gs, channelId, bucket) {
        if (!isPlainObject(gs.creds)) gs.creds = {};
        if (!isPlainObject(gs.accounts)) gs.accounts = {};
        const list = Array.isArray(bucket && bucket.list)
            ? bucket.list.filter((e) => isPlainObject(e) && e.id && isPlainObject(e.cred))
            : [];
        if (list.length === 0) {
            delete gs.accounts[channelId];
            delete gs.creds[channelId];
            return;
        }
        let activeId = typeof bucket.activeId === "string" ? bucket.activeId : "";
        let activeEntry = list.find((e) => e.id === activeId);
        if (!activeEntry) {
            activeEntry = list[0];
            activeId = activeEntry.id;
        }
        gs.accounts[channelId] = { activeId, list };
        gs.creds[channelId] = activeEntry.cred;
    }

    function getChannelCred(gs, channelId) {
        const bucket = getChannelBucket(gs, channelId);
        if (bucket.list.length === 0) return null;
        const entry = bucket.list.find((e) => e.id === bucket.activeId) || bucket.list[0];
        return entry ? entry.cred : null;
    }

    function findChannelCredById(gs, channelId, accountId) {
        const aid = String(accountId || "").trim();
        if (!aid) return null;
        const bucket = getChannelBucket(gs, channelId);
        const entry = bucket.list.find((e) => e.id === aid);
        return entry ? entry.cred : null;
    }

    function saveChannelCred(gs, channelId, cred) {
        if (!isPlainObject(cred)) return "";
        const bucket = getChannelBucket(gs, channelId);
        const id = deriveChannelAccountId(channelId, cred);
        const copy = Object.assign({}, cred);
        const idx = bucket.list.findIndex((e) => e.id === id);
        if (idx >= 0) { const prevNote = bucket.list[idx] && bucket.list[idx].note; bucket.list[idx] = prevNote ? { id, cred: copy, note: prevNote } : { id, cred: copy }; }
        else bucket.list.push({ id, cred: copy });
        bucket.activeId = id;
        persistChannelBucket(gs, channelId, bucket);
        return id;
    }

    function selectChannelAccount(gs, channelId, accountId) {
        const aid = String(accountId || "").trim();
        const bucket = getChannelBucket(gs, channelId);
        if (!aid || !bucket.list.some((e) => e.id === aid)) return false;
        bucket.activeId = aid;
        persistChannelBucket(gs, channelId, bucket);
        return true;
    }

    function setChannelAccountNote(gs, channelId, accountId, note) {
        const ch = String(channelId || "");
        const aid = String(accountId || "").trim();
        const bucket = getChannelBucket(gs, ch);
        if (!bucket || !Array.isArray(bucket.list)) return { ok: false, error: "account_list_missing" };
        const entry = bucket.list.find((it) => it && it.id === aid);
        if (!entry) return { ok: false, error: "account_not_found" };
        const clean = String(note == null ? "" : note).replace(/[\r\n\t]+/g, " ").trim().slice(0, 24);
        if (clean) entry.note = clean;
        else delete entry.note;
        persistChannelBucket(gs, ch, bucket);
        return { ok: true, note: clean };
    }

    let _pxVerifyByIdQueue = null;
    async function verifyChannelAccountById(state, gameId, channelId, targetAid) {
        const ch = String(channelId || "");
        const gid = resolveGameId(gameId);
        const gs0 = getGameState(state, gid);
        const bucket0 = getChannelBucket(gs0, ch);
        const targetId = String(targetAid == null ? "" : targetAid).trim();
        const realActiveId0 = bucket0.activeId || "";
        // 验当前生效号（或未指定 aid）：完全走原路径，零额外写盘、零行为差异
        if (!targetId || targetId === realActiveId0) {
            return await verifyChannelSession(state, gid, ch);
        }

        const runById = async () => {
            const realActiveMode = gs0.activeMode || "ios";
            const targetEntry = bucket0.list.find((it) => it && it.id === targetId);
            if (!targetEntry) {
                return { ok: false, status: "expired", accountId: targetId, error: "account_not_found", message: "未找到该账号，可能已被移除" };
            }
            const beforeCredJson = JSON.stringify(targetEntry.cred || null);
            const tmpState = JSON.parse(JSON.stringify(state));
            const tmpGs = getGameState(tmpState, gid);
            const tmpBucket = getChannelBucket(tmpGs, ch);
            tmpBucket.activeId = targetId;
            persistChannelBucket(tmpGs, ch, tmpBucket);

            let r = null;
            try {
                r = await verifyChannelSession(tmpState, gid, ch);
            } catch (err) {
                r = { ok: false, status: "network_error", message: "网络异常，请稍后重试" };
            }

            // 复原落盘：无论临时副本内部 prepare 是否调用了 saveState/saveChannelCred，都把真实生效号恢复回来。
            // PP 的 loadState 内部会先 await flushStateFile 排空队列；saveState 串入队列尾部；QX/SR/LN 同步 KV 立即生效。
            try {
                const afterBucket = getChannelBucket(tmpGs, ch);
                let refreshedCred = null;
                if (r && (r.status === "valid" || r.status === "local_ok")) {
                    const m1 = afterBucket.list.find((it) => it && it.id === targetId);
                    if (m1 && m1.cred) refreshedCred = m1.cred;
                    else if (afterBucket.list.length && afterBucket.activeId) {
                        const m2 = afterBucket.list.find((it) => it && it.id === afterBucket.activeId);
                        if (m2 && m2.cred) refreshedCred = m2.cred;
                    }
                    if (!refreshedCred && tmpGs.creds && isPlainObject(tmpGs.creds[ch])) {
                        refreshedCred = tmpGs.creds[ch];
                    }
                }
                const credChanged = refreshedCred && JSON.stringify(refreshedCred) !== beforeCredJson;
                const expectActive = realActiveId0;

                for (let pass = 0; pass < 2; pass++) {
                    const latestState = await loadState();
                    const lgs = getGameState(latestState, gid);
                    const lb = getChannelBucket(lgs, ch);
                    const mergedList = [];
                    for (const it of lb.list) {
                        if (!it || !it.id) continue;
                        const nObj = { id: it.id, cred: it.cred };
                        if (it.id === targetId) {
                            if (targetEntry.note !== undefined && targetEntry.note !== "") nObj.note = targetEntry.note;
                            else if (it.note !== undefined && it.note !== "") nObj.note = it.note;
                            if (credChanged) nObj.cred = refreshedCred;
                        } else if (it.note !== undefined && it.note !== "") {
                            nObj.note = it.note;
                        }
                        mergedList.push(nObj);
                    }
                    if (mergedList.length === 0 && bucket0.list.length > 0) {
                        for (const it of bucket0.list) {
                            if (it && it.id) mergedList.push(JSON.parse(JSON.stringify(it)));
                        }
                    }
                    let chosenActive = expectActive;
                    if (!mergedList.some((it) => it.id === chosenActive)) {
                        if (lb.activeId && mergedList.some((it) => it.id === lb.activeId)) chosenActive = lb.activeId;
                        else chosenActive = mergedList[0] ? mergedList[0].id : "";
                    }
                    persistChannelBucket(lgs, ch, { activeId: chosenActive, list: mergedList });
                    lgs.activeMode = realActiveMode;

                    const commitObj = JSON.parse(JSON.stringify(latestState));
                    saveState(commitObj);
                    const confirmState = await loadState();
                    const cgs = getGameState(confirmState, gid);
                    const cb = getChannelBucket(cgs, ch);
                    if ((cb.activeId || "") === chosenActive && (cgs.activeMode || "ios") === realActiveMode) {
                        break;
                    }
                }
            } catch (restoreErr) {
                try { console.warn("[px-verify-restore] " + String((restoreErr && restoreErr.message) || restoreErr)); } catch (_) {}
            }

            const out = Object.assign({}, (r && typeof r === "object") ? r : {});
            if (!out.status) {
                const msg = String(out.message || out.error || "");
                if (msg.indexOf("不支持") !== -1) {
                    out.status = "unsupported";
                    out.message = "该渠道不支持在线检测";
                    out.ok = true;
                } else {
                    out.status = "network_error";
                    if (!out.message) out.message = msg || "网络异常，请稍后重试";
                }
            }
            out.accountId = targetId;
            return out;
        };

        const prev = _pxVerifyByIdQueue || Promise.resolve();
        const next = prev.then(runById, runById);
        _pxVerifyByIdQueue = next.catch(() => {});
        return next;
    }

    function removeChannelAccount(gs, channelId, accountId) {
        const aid = String(accountId || "").trim();
        const bucket = getChannelBucket(gs, channelId);
        const nextList = bucket.list.filter((e) => e.id !== aid);
        const removed = nextList.length !== bucket.list.length;
        const nextActive = bucket.activeId === aid
            ? (nextList.length ? nextList[0].id : "")
            : bucket.activeId;
        persistChannelBucket(gs, channelId, { activeId: nextActive, list: nextList });
        return { removed, remaining: nextList.length, activeId: nextActive };
    }

    function clearChannelCreds(gs, channelId) {
        if (isPlainObject(gs.accounts)) delete gs.accounts[channelId];
        if (isPlainObject(gs.creds)) delete gs.creds[channelId];
    }

    // ── End Multi-Account Credential Store ────────────────────

    function parseState(raw) {
        const def = makeDefaultState();
        if (!raw || typeof raw !== "string") return def;
        try {
            const parsed = JSON.parse(raw);
            if (!isPlainObject(parsed)) return def;
            const games = {};
            if (isPlainObject(parsed.games)) {
                for (const gid of Object.keys(parsed.games)) {
                    const g = parsed.games[gid];
                    if (!isPlainObject(g)) continue;
                    games[gid] = {
                        activeMode: typeof g.activeMode === "string" ? g.activeMode : "ios",
                        creds: isPlainObject(g.creds) ? g.creds : {},
                        accounts: isPlainObject(g.accounts) ? g.accounts : {},
                        pendingQr: isPlainObject(g.pendingQr) ? g.pendingQr : {},
                        devices: isPlainObject(g.devices) ? g.devices : {},
                        savedQrSauth: isPlainObject(g.savedQrSauth) ? g.savedQrSauth : null,
                        savedQrUsers: isPlainObject(g.savedQrUsers) ? g.savedQrUsers : {},
                    };
                }
            } else if (parsed.activeMode || isPlainObject(parsed.creds)) {
                games[DEFAULT_GAME_ID] = {
                    activeMode: typeof parsed.activeMode === "string" ? parsed.activeMode : "ios",
                    creds: isPlainObject(parsed.creds) ? parsed.creds : {},
                    accounts: isPlainObject(parsed.accounts) ? parsed.accounts : {},
                    pendingQr: isPlainObject(parsed.pendingQr) ? parsed.pendingQr : {},
                    devices: isPlainObject(parsed.devices) ? parsed.devices : {},
                    savedQrSauth: null,
                    savedQrUsers: {},
                };
            }
            return {
                panelGame: resolveGameId(parsed.panelGame),
                redirectGame: resolveGameId(parsed.redirectGame || parsed.panelGame),
                qrRemember: Boolean(parsed.qrRemember),
                games,
                pendingBridgeQr: isPlainObject(parsed.pendingBridgeQr) ? parsed.pendingBridgeQr : null,
                pendingOppoWeb: isPlainObject(parsed.pendingOppoWeb) ? parsed.pendingOppoWeb : null,
                pendingUcRecheck: isPlainObject(parsed.pendingUcRecheck) ? parsed.pendingUcRecheck : null,
                pendingVivoWeb: isPlainObject(parsed.pendingVivoWeb) ? parsed.pendingVivoWeb : null,
                pendingQqOAuth: isPlainObject(parsed.pendingQqOAuth) ? parsed.pendingQqOAuth : null,
                lastQrSauth: isPlainObject(parsed.lastQrSauth) ? parsed.lastQrSauth : null,
                lastQrChannel: isPlainObject(parsed.lastQrChannel) ? parsed.lastQrChannel : null,
                updateCache: isPlainObject(parsed.updateCache) ? parsed.updateCache : null,
                dismissedNotifyVersion: typeof parsed.dismissedNotifyVersion === "string" ? parsed.dismissedNotifyVersion : "",
                lastSeenVersion: typeof parsed.lastSeenVersion === "string" ? parsed.lastSeenVersion : "",
                deviceSpoof: normalizeDeviceSpoofMode(parsed.deviceSpoof),
                updateCheckCache: isPlainObject(parsed.updateCheckCache) ? parsed.updateCheckCache : null,
                dismissedUpdateVersion: typeof parsed.dismissedUpdateVersion === "string" ? parsed.dismissedUpdateVersion : "",
                confirmedConfigVersion: Number(parsed.confirmedConfigVersion) || 0,
                cacheClearedAt: Number(parsed.cacheClearedAt) || 0,
            };
        } catch (_) {
            return def;
        }
    }

    async function getStateFilePath() {
        if (typeof getApplicationSupportDirectory !== "function" || typeof File !== "function") return null;
        try {
            const dir = await getApplicationSupportDirectory();
            if (typeof dir === "string" && dir.length > 0) {
                return dir.replace(/[\\/]+$/, "") + "/" + STATE_FILE_NAME;
            }
        } catch (_) {}
        return null;
    }

    async function writeStateFile(raw) {
        const filePath = await getStateFilePath();
        if (!filePath) return;
        try {
            const f = File(filePath);
            const exists = typeof f.existsSync === "function" ? await f.existsSync() : await f.exists();
            if (!exists) {
                if (typeof f.createSync === "function") await f.createSync(true, false);
                else await f.create(true, false);
            }
            if (typeof f.writeAsStringSync === "function") {
                await f.writeAsStringSync(raw, false);
            } else {
                await f.writeAsString(raw, false);
            }
        } catch (_) {}
    }

    /* __1336_flushStateFile_replaced_by_inject__ */

    /* __1336_loadState_replaced_by_inject__ */

    /* __1336_saveState_replaced_by_inject__ */

    // ── HTTP Helpers (ProxyPin fetch / onRequest / onResponse) ──

    function getReqUrl(req) {
        if (!req) return "";
        if (typeof req.url === "string" && /^https?:\/\//i.test(req.url)) return req.url;
        if (req.host) {
            let u = "https://" + String(req.host) + String(req.path || "");
            if (isPlainObject(req.queries) && Object.keys(req.queries).length > 0 && u.indexOf("?") === -1) {
                u += "?" + encodeForm(req.queries);
            }
            return u;
        }
        return String(req.url || "");
    }

    function extractFetchHeaders(hdrObj) {
        const out = {};
        if (!hdrObj) return out;
        const put = (k, v) => {
            k = String(k || "").toLowerCase();
            if (!k || v === undefined || v === null || typeof v === "function") return;
            v = String(v);
            if (k === "set-cookie") {
                if (!Array.isArray(out[k])) out[k] = [];
                out[k].push(v);
            } else {
                out[k] = out[k] !== undefined ? (out[k] + ", " + v) : v;
            }
        };
        let done = false;
        try {
            if (typeof hdrObj.entries === "function") {
                const it = hdrObj.entries();
                if (Array.isArray(it)) {
                    for (const pair of it) {
                        if (Array.isArray(pair) && pair.length >= 2) put(pair[0], pair[1]);
                    }
                    done = Object.keys(out).length > 0;
                } else if (it && typeof it[Symbol.iterator] === "function") {
                    for (const pair of it) {
                        if (Array.isArray(pair) && pair.length >= 2) put(pair[0], pair[1]);
                    }
                    done = Object.keys(out).length > 0;
                }
            }
        } catch (_) {}
        if (!done) {
            try {
                if (typeof hdrObj.forEach === "function") {
                    hdrObj.forEach((v, k) => {
                        if (String(k || "").toLowerCase() === "set-cookie" && out["set-cookie"]) return;
                        put(k, v);
                    });
                }
            } catch (_) {}
            try {
                for (const k of Object.keys(hdrObj)) {
                    const v = hdrObj[k];
                    if (typeof v === "function" || v === undefined || v === null) continue;
                    put(k, v);
                }
            } catch (_) {}
        }
        try {
            if (typeof hdrObj.getSetCookie === "function") {
                const sc = hdrObj.getSetCookie();
                if (Array.isArray(sc) && sc.length > 0) out["set-cookie"] = sc.map((x) => String(x));
            }
        } catch (_) {}
        return out;
    }

    function formatErr(err) {
        if (!err) return "unknown_error";
        if (typeof err === "string") return err;
        if (typeof err.message === "string" && err.message) return err.message;
        if (typeof err.error === "string" && err.error) return err.error;
        try { return JSON.stringify(err); } catch (_) { return String(err); }
    }

    let _ioRecorder = null;

    async function withIoRecorder(fn) {
        const prev = _ioRecorder;
        const io = { httpResponses: 0, ioErrors: 0 };
        _ioRecorder = io;
        try {
            return await fn(io);
        } finally {
            _ioRecorder = prev;
        }
    }

    async function fetchDirect(url, method, headers, body, timeoutMs) {
        const h = Object.assign({}, headers || {});
        for (const k of Object.keys(h)) {
            if (FORWARD_STRIP_RE.test(k) && !(k.toLowerCase() === "connection" && String(h[k]).toLowerCase() === "close")) delete h[k];
        }
        const upper = String(method || "GET").toUpperCase();
        const opts = { method: upper };
        if (Object.keys(h).length > 0) opts.headers = h;
        if (upper === "POST" || upper === "PUT" || upper === "PATCH") {
            opts.body = typeof body === "string" ? body : "";
        }
        const ms = Number(timeoutMs) > 0 ? Number(timeoutMs) : 8500;
        const task = (async () => {
            const resp = await fetch(url, opts);
            if (_ioRecorder) _ioRecorder.httpResponses++;
            let text = "";
            try {
                if (resp && typeof resp.text === "function") {
                    const t = await resp.text();
                    if (typeof t === "string") text = t;
                }
            } catch (_) {}
            if (!text && resp && Array.isArray(resp.body) && resp.body.length > 0) {
                text = bytesToUtf8(resp.body);
            }
            return {
                statusCode: resp && resp.status !== undefined ? Number(resp.status) : 200,
                headers: extractFetchHeaders(resp && resp.headers),
                body: text,
            };
        })();
        task.catch(() => {});
        let timer = null;
        const timeoutP = new Promise((_, reject) => {
            timer = setTimeout(() => {
                if (_ioRecorder) _ioRecorder.ioErrors++;
                reject(new Error("fetch_timeout_" + ms + "ms"));
            }, ms);
        });
        try {
            return await Promise.race([task, timeoutP]);
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    function setJsonResponse(response, statusCode, obj) {
        const body = JSON.stringify(obj);
        response.statusCode = Number(statusCode) || 200;
        response.headers = {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Length": String(utf8ToBytes(body).length),
            "Cache-Control": "no-store",
        };
        response.body = body;
        return response;
    }

    function setHtmlResponse(response, statusCode, html) {
        const body = String(html);
        response.statusCode = Number(statusCode) || 200;
        response.headers = {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Length": String(utf8ToBytes(body).length),
            "Cache-Control": "no-store",
        };
        response.body = body;
        return response;
    }

    function setRedirectResponse(response, location) {
        response.statusCode = 302;
        response.headers = {
            Location: String(location),
            "Content-Length": "0",
            "Cache-Control": "no-store",
        };
        response.body = "";
        return response;
    }

    function setModifiedJsonBody(response, bodyStr) {
        const headers = Object.assign({}, response.headers || {});
        for (const k of Object.keys(headers)) {
            if (HOP_HEADER_RE.test(k) || k.toLowerCase() === "content-type") delete headers[k];
        }
        headers["Content-Type"] = "application/json; charset=utf-8";
        headers["Content-Length"] = String(utf8ToBytes(bodyStr).length);
        response.headers = headers;
        response.body = bodyStr;
        return response;
    }

    function setJsonRequestBody(request, bodyStr) {
        if (!isPlainObject(request.headers)) request.headers = {};
        for (const k of Object.keys(request.headers)) {
            if (/^(?:content-type|content-length|transfer-encoding)$/i.test(k)) {
                delete request.headers[k];
            }
        }
        request.headers["Content-Type"] = "application/json; charset=utf-8";
        request.headers["Content-Length"] = String(utf8ToBytes(bodyStr).length);
        request.body = bodyStr;
        return request;
    }

    function readReqBodyText(req) {
        if (!req) return "";
        if (typeof req.body === "string") return req.body;
        if (Array.isArray(req.body) || req.body instanceof Uint8Array) return bytesToUtf8(req.body);
        if (Array.isArray(req.rawBody) || req.rawBody instanceof Uint8Array) return bytesToUtf8(req.rawBody);
        return "";
    }

    function setCtxSlot(ctx, key, val) {
        if (!ctx) return;
        ctx[key] = val;
        if (isPlainObject(ctx.session)) {
            ctx.session["_slot_" + key] = { ts: Date.now(), val };
        }
    }

    function takeCtxSlot(ctx, key, maxAgeMs) {
        if (!ctx) return undefined;
        let out = ctx[key];
        if (isPlainObject(ctx.session) && Object.prototype.hasOwnProperty.call(ctx.session, "_slot_" + key)) {
            const rec = ctx.session["_slot_" + key];
            delete ctx.session["_slot_" + key];
            if (out === undefined && isPlainObject(rec) && Date.now() - Number(rec.ts || 0) < (maxAgeMs || 60000)) {
                out = rec.val;
            }
        }
        return out;
    }

    // ── Channel 1: 4399 ───────────────────────────────────────

    function build4399Udid() {
        const now = new Date();
        const p2 = (n) => (n < 10 ? "0" : "") + n;
        const ts =
            String(now.getFullYear()) + p2(now.getMonth() + 1) + p2(now.getDate()) +
            p2(now.getHours()) + p2(now.getMinutes()) + p2(now.getSeconds());
        const prefix = ts + md5Hex(randomHex(32)) + "00";
        return prefix + md5Hex("cn.m4399.uuid" + prefix).slice(0, 14);
    }

    function build4399Device(cfg, prev, uid) {
        const d = isPlainObject(prev) ? prev : {};
        return {
            DEVICE_IDENTIFIER: String(d.DEVICE_IDENTIFIER || "pc-idv-login"),
            PLATFORM_TYPE: "android",
            SDK_VERSION: cfg.sdk_version,
            GAME_KEY: cfg.game_key,
            GAME_VERSION: String(d.GAME_VERSION || cfg.game_version || "1.0.0"),
            GAME_VERSION_CODE: Number(d.GAME_VERSION_CODE || cfg.game_version_code || 100),
            BID: cfg.package_name,
            RUNTIME: "android",
            CANAL_IDENTIFIER: CHANNEL_COMMON.m4399.channel,
            UDID: String(d.UDID || build4399Udid()),
            DEBUG: "false",
            VIP_INFO: "",
            TEAM: 0,
            UID: String(uid || ""),
            SCREEN_RESOLUTION: "1080*1920",
            DEVICE_MODEL: "Pixel 7",
            SYSTEM_VERSION: "13",
            NETWORK_TYPE: "wifi",
        };
    }

    async function post4399(url, device, extra) {
        const body = "device=" + quoteStrict(JSON.stringify(device)) + "&" + encodeForm(extra);
        const resp = await fetchDirect(url, "POST", {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "User-Agent": CHANNEL_COMMON.m4399.ua,
        }, body);
        let data = null;
        try { data = JSON.parse(resp.body); } catch (_) {}
        return { statusCode: Number(resp.statusCode), data, code: isPlainObject(data) ? String(data.code || "") : "" };
    }

    function is4399Ok(data) {
        return isPlainObject(data) && (String(data.code) === "100" || String(data.code) === "200") &&
            isPlainObject(data.result) && Boolean(data.result.uid) && Boolean(data.result.state);
    }

    async function start4399Login(state, gameId, response) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "4399com");
        if (!cfg) return setHtmlResponse(response, 200, "<h3>当前游戏未配置 4399 渠道</h3><p><a href='" + PANEL_PATH + "'>返回控制面板</a></p>");
        const gs = getGameState(state, gid);
        const dev = build4399Device(cfg, gs.devices.m4399, "");
        gs.devices.m4399 = dev;
        state.panelGame = gid;
        state.redirectGame = gid;
        saveState(state);
        const res = await post4399(CHANNEL_COMMON.m4399.oauthApi, dev, { top_bar: "1" });
        const loginUrl = res.code === "607" && isPlainObject(res.data && res.data.result)
            ? String(res.data.result.login_url || res.data.result.login_url_backup || "")
            : "";
        if (!loginUrl) {
            return setHtmlResponse(response, 200, "<h3>获取 4399 登录链接失败</h3><p>code=" + res.code + "</p><p><a href='" + PANEL_PATH + "'>返回控制面板</a></p>");
        }
        return setRedirectResponse(response, loginUrl);
    }

    async function handle4399CallbackResponse(qs, response) {
        const query = parseQuery(qs || "");
        const rawBody = typeof response.body === "string" ? response.body : "";
        let data = null;
        try { data = JSON.parse(rawBody); } catch (_) {}
        if (is4399Ok(data)) {
            const state = await loadState();
            const gid = resolveGameId(state.redirectGame || state.panelGame);
            const game = getGame(gid);
            const gs = getGameState(state, gid);
            const r = data.result;
            const uid = String(r.uid);
            const prev = findChannelCredById(gs, "4399com", uid) || {};
            const cred = {
                uid,
                state: String(r.state),
                accessToken: String(r.access_token || prev.accessToken || ""),
                refreshToken: String(query.refresh_token || prev.refreshToken || ""),
                nick: String(r.nick || r.username || uid),
                updatedAt: Date.now(),
            };
            saveChannelCred(gs, "4399com", cred);
            gs.activeMode = "4399com";
            state.panelGame = gid;
            saveState(state);
            notify((game ? game.name : gid) + " 4399 登录成功", cred.nick, "已切换当前模式为 4399");
            return setRedirectResponse(response, PANEL_BASE + "?game=" + encodeURIComponent(gid) + "&msg=4399_ok");
        }
        return response;
    }

    async function prepare4399Session(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "4399com");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "4399com");
        if (!cfg || !c || !c.uid || !c.state) return null;
        const dev = build4399Device(cfg, gs.devices.m4399, "");
        gs.devices.m4399 = dev;
        let cred = Object.assign({}, c);
        let diag = "cached";

        if (cred.refreshToken) {
            try {
                const r = await post4399(CHANNEL_COMMON.m4399.refreshApi, build4399Device(cfg, dev, cred.uid), {
                    refresh_token: cred.refreshToken, source: "4399", cloud_ext: "",
                });
                if (is4399Ok(r.data)) {
                    cred.uid = String(r.data.result.uid);
                    cred.state = String(r.data.result.state);
                    cred.accessToken = String(r.data.result.access_token || cred.accessToken || "");
                    cred.updatedAt = Date.now();
                    diag = "rt_ok";
                }
            } catch (_) {}
        }
        if (diag === "cached" && cred.state) {
            try {
                const r = await post4399(CHANNEL_COMMON.m4399.oauthApi, dev, { state: cred.state, source: "4399", refresh: "1" });
                if (is4399Ok(r.data)) {
                    cred.uid = String(r.data.result.uid);
                    cred.state = String(r.data.result.state);
                    cred.updatedAt = Date.now();
                    diag = "state_ok";
                }
            } catch (_) {}
        }
        saveChannelCred(gs, "4399com", cred);
        saveState(state);
        return {
            channel: "4399com",
            sdkVersion: cfg.sdk_version,
            uid: cred.uid,
            session: cred.state,
            escapeSlash: true,
            extraReq: { is_unisdk_guest: 0, get_access_token: "1", realname: JSON.stringify({ realname_type: 0, age: 22 }) },
            extraSeed: { realname: JSON.stringify({ realname_type: 0, age: 22 }) },
            diag,
        };
    }

    // ── Channel 2: Bilibili ───────────────────────────────────

    function biliSign(params, appKey) {
        const keys = Object.keys(params).sort();
        let plain = "";
        for (const k of keys) {
            if (k !== "sign" && params[k] !== undefined && params[k] !== null) {
                plain += String(params[k]);
            }
        }
        return md5Hex(plain + appKey);
    }

    async function startBiliQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "bilibili_sdk");
        if (!cfg) return { ok: false, error: "当前游戏未配置 B 站渠道" };
        const gs = getGameState(state, gid);
        const params = {
            game_id: cfg.bili_game_id,
            timestamp: String(Math.floor(Date.now() / 1000)),
        };
        params.sign = biliSign(params, cfg.app_key);
        const resp = await fetchDirect(CHANNEL_COMMON.bilibili.qrGenUrl, "POST", {
            "Content-Type": "application/x-www-form-urlencoded",
        }, encodeForm(params));
        const data = JSON.parse(resp.body || "{}");
        if (data.code !== 0 || !data.ticket) {
            return { ok: false, error: "B站二维码生成失败 code=" + data.code };
        }
        const ticket = String(data.ticket);
        const redirectUrl = String(data.redirect_url || "https://game.bilibili.com/sdk/scanH5/");
        const gameBaseId = data.game_base_id !== undefined && data.game_base_id !== null ? String(data.game_base_id) : "";
        const sep = redirectUrl.indexOf("?") === -1 ? "?" : "&";
        const qrContent = redirectUrl + sep + "ticket=" + quoteStrict(ticket) + "&fromNative=false&id=" + quoteStrict(gameBaseId);
        gs.pendingQr.bilibili_sdk = { ticket, createdAt: Date.now() };
        saveState(state);
        return { ok: true, kind: "text", qrText: qrContent, tip: "请使用哔哩哔哩 App 扫码登录" };
    }

    async function pollBiliQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "bilibili_sdk");
        const gs = getGameState(state, gid);
        const p = gs.pendingQr.bilibili_sdk;
        if (!cfg || !p || !p.ticket) return { status: "expired", msg: "请先生成二维码" };
        const params = {
            game_id: cfg.bili_game_id,
            is_gov_ver: "1",
            merchant_id: "",
            ticket: p.ticket,
            timestamp: String(Math.floor(Date.now() / 1000)),
            zone_id: "",
        };
        params.sign = biliSign(params, cfg.app_key);
        const resp = await fetchDirect(CHANNEL_COMMON.bilibili.qrPollUrl, "POST", {
            "Content-Type": "application/x-www-form-urlencoded",
        }, encodeForm(params));
        let data = {};
        try { data = JSON.parse(resp.body || "{}"); } catch (_) {}
        if (data.code === 0 && data.access_key && data.uid) {
            const cred = {
                uid: String(data.uid),
                accessKey: String(data.access_key),
                nick: String(data.uname || data.uid),
                expires: Number(data.expires || (Math.floor(Date.now() / 1000) + 30 * 86400)),
                updatedAt: Date.now(),
            };
            saveChannelCred(gs, "bilibili_sdk", cred);
            delete gs.pendingQr.bilibili_sdk;
            gs.activeMode = "bilibili_sdk";
            saveState(state);
            notify((game ? game.name : gid) + " B站 登录成功", cred.nick, "已切换当前模式为 B站");
            return { status: "ok", nick: cred.nick };
        }
        return { status: "pending", code: data.code };
    }

    async function prepareBiliSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "bilibili_sdk");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "bilibili_sdk");
        if (!cfg || !c || !c.uid || !c.accessKey) return null;
        let cred = Object.assign({}, c);
        let diag = "cached";
        try {
            const params = {
                access_key: cred.accessKey,
                game_id: cfg.bili_game_id,
                is_gov_ver: "1",
            };
            params.sign = biliSign(params, cfg.app_key);
            const resp = await fetchDirect(CHANNEL_COMMON.bilibili.autoLoginUrl + "?" + encodeForm(params), "POST", {});
            const data = JSON.parse(resp.body || "{}");
            if (data.code === 0 && data.uid) {
                cred.uid = String(data.uid);
                if (data.access_key) cred.accessKey = String(data.access_key);
                if (data.uname) cred.nick = String(data.uname);
                cred.updatedAt = Date.now();
                saveChannelCred(gs, "bilibili_sdk", cred);
                saveState(state);
                diag = "auto_ok";
            }
        } catch (_) {}
        return {
            channel: "bilibili_sdk",
            sdkVersion: cfg.sdk_version,
            uid: cred.uid,
            session: cred.accessKey,
            escapeSlash: true,
            extraReq: { is_unisdk_guest: 0, get_access_token: "1", realname: JSON.stringify({ realname_type: 0, age: 22 }) },
            extraSeed: { realname: JSON.stringify({ realname_type: 0, age: 22 }) },
            diag,
        };
    }

    // ── Channel 3: Huawei ─────────────────────────────────────

    function ensureHuaweiDevice(state, gameId) {
        const gs = getGameState(state, gameId);
        if (!isPlainObject(gs.devices.huawei) || !gs.devices.huawei.device_uuid) {
            gs.devices.huawei = {
                device_uuid: randomUuid(),
                deviceId: randomHex(64),
                deviceIdType: 4,
                brand: "HUAWEI",
                manufacturer: "HUAWEI",
                phoneType: "ALN-AL00",
                androidVersion: "12",
            };
            saveState(state);
        }
        return gs.devices.huawei;
    }

    function hwCtrId() {
        return String(Date.now()) + randomDigits(19);
    }

    async function hwPost(url, body, ctype, jar, timeoutMs) {
        const headers = {
            "Content-Type": ctype,
            Authorization: String(Date.now()),
            "User-Agent": CHANNEL_COMMON.huawei.ua,
            Connection: "close",
        };
        const ck = serializeCookies(jar);
        if (ck) headers.Cookie = ck;
        const resp = await fetchDirect(url + "&ctrID=" + hwCtrId(), "POST", headers, body, timeoutMs);
        return { statusCode: Number(resp.statusCode), body: resp.body || "", cookies: mergeSetCookies(jar, resp.headers) };
    }

    async function startHuaweiQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "huawei");
        if (!cfg) return { ok: false, error: "当前游戏未配置华为渠道" };
        const gs = getGameState(state, gid);
        ensureHuaweiDevice(state, gid);
        const url = CHANNEL_COMMON.huawei.qrHost + "/DimensionalCode/getqrInfo?Version=" + CHANNEL_COMMON.huawei.ver +
            "&cVersion=HwID_5.3.0.312&blackScreen=0&appBrand=HUAWEI";
        const body = "version=53000&appID=com.huawei.hwid&loginChannel=7000700&reqClientType=701&confirmFlag=1&lang=zh_CN";
        let res;
        try {
            res = await hwPost(url, body, "application/x-www-form-urlencoded; charset=UTF-8", {}, 8000);
        } catch (_) {
            res = await hwPost(url, body, "application/x-www-form-urlencoded; charset=UTF-8", {}, 8000);
        }
        const data = JSON.parse(res.body || "{}");
        if (!data.qrToken || !data.content) {
            return { ok: false, error: "华为二维码获取失败 http=" + res.statusCode };
        }
        gs.pendingQr.huawei = {
            qrToken: String(data.qrToken),
            qrCode: String(data.qrCode || ""),
            cookies: res.cookies,
            createdAt: Date.now(),
        };
        saveState(state);
        return {
            ok: true,
            kind: "text",
            qrText: String(data.content),
            webUrl: String(data.content),
            webLabel: "网页登录",
            tip: "请使用手机扫码登录，或点下方「网页登录」",
        };
    }

    async function pollHuaweiQr(state, gameId) {
        try {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const gs = getGameState(state, gid);
        const p = gs.pendingQr.huawei;
        if (p && p.done && Date.now() - Number(p.completedAt || 0) < 60000) {
            return { status: "ok", nick: String(p.nick || "") };
        }
        if (!p || !p.qrToken) return { status: "expired", msg: "请先生成二维码" };
        const url = CHANNEL_COMMON.huawei.qrHost + "/DimensionalCode/async?Version=" + CHANNEL_COMMON.huawei.ver +
            "&cVersion=HwID_5.3.0.312&blackScreen=0&appBrand=HUAWEI";
        let res;
        try {
            res = await hwPost(url, "qrToken=" + quoteStrict(p.qrToken), "application/x-www-form-urlencoded; charset=UTF-8", p.cookies, 13000);
        } catch (_) {
            return { status: "pending", code: "timeout" };
        }
        p.cookies = res.cookies;
        let scan = {};
        try { scan = JSON.parse(res.body || "{}"); } catch (_) {}
        const rc = String(scan.resultCode !== undefined ? scan.resultCode : "0");
        if (rc === "103000201") {
            delete gs.pendingQr.huawei;
            saveState(state);
            return { status: "expired", msg: "二维码已过期" };
        }
        if (!scan.userID) {
            gs.pendingQr.huawei = p;
            saveState(state);
            return { status: rc === "103000202" ? "scanned" : "pending", code: rc };
        }

        const dev = ensureHuaweiDevice(state, gid);
        const xml =
            '<?xml version="1.0" encoding="UTF-8"?><LoginByQrCodeReq>' +
            "<version>" + CHANNEL_COMMON.huawei.ver + "</version>" +
            "<accountType>" + escapeXml(scan.accountType || "0") + "</accountType>" +
            "<userAccount>" + escapeXml(scan.userAccount || "") + "</userAccount>" +
            "<userID>" + escapeXml(scan.userID || "") + "</userID>" +
            "<qrCode>" + escapeXml(p.qrCode || "") + "</qrCode>" +
            "<qrSiteID>" + escapeXml(scan.siteID || "1") + "</qrSiteID>" +
            "<code>" + escapeXml(scan.code || "") + "</code>" +
            "<appID>com.huawei.hwid</appID>" +
            "<reqClientType>7</reqClientType><loginChannel>7000000</loginChannel>" +
            "<osVersion>12</osVersion><plmn></plmn>" +
            "<uuid>" + escapeXml(dev.device_uuid) + "</uuid>" +
            "<languageCode>zh_CN</languageCode><deviceSecure>0</deviceSecure>" +
            "<mainAcctLogin>1</mainAcctLogin><clientID></clientID><riskToken></riskToken>" +
            "<deviceInfo><deviceID>" + escapeXml(dev.device_uuid) + "</deviceID>" +
            "<deviceType>6</deviceType><terminalType>Android</terminalType></deviceInfo>" +
            "<loginType>1</loginType></LoginByQrCodeReq>";

        const exUrl = CHANNEL_COMMON.huawei.asHost + "/AccountServer/IDM/loginByQrCode?Version=" + CHANNEL_COMMON.huawei.ver +
            "&cVersion=HwID_5.3.0.312&blackScreen=0&appBrand=HUAWEI";
        const ex = await hwPost(exUrl, xml, "text/html; charset=UTF-8", p.cookies, 10000);
        const st = parseXmlTag(ex.body, "serviceToken");
        if (!st) return { status: "error", msg: "华为换取 serviceToken 失败" };
        const nick = parseXmlTag(ex.body, "nickName") || String(scan.userAccount || scan.userID);

        saveChannelCred(gs, "huawei", {
            serviceToken: st,
            userId: String(scan.userID),
            nick,
            accessToken: "",
            expiredTime: 0,
            updatedAt: Date.now(),
        });
        gs.pendingQr.huawei = { done: true, nick, completedAt: Date.now() };
        gs.activeMode = "huawei";
        saveState(state);
        notify((game ? game.name : gid) + " 华为 登录成功", nick, "已切换当前模式为华为");
        return { status: "ok", nick };
    
        } catch (__netErr) {
            return { status: "error", code: "retry", recoverable: true, msg: "网络波动，正在自动重试，请稍候" };
        }
    }

    async function ensureHuaweiGameToken(cfg, cred, dev, needOpenId, forceRefresh) {
        const now = Math.floor(Date.now() / 1000);
        if (!forceRefresh && cred.accessToken && cred.expiredTime && now < cred.expiredTime - 60 && (!needOpenId || cred.openId)) {
            return cred.accessToken;
        }
        const st = cred.serviceToken;
        if (!st || st.length < 20) return "";
        const transformed = st.slice(0, 20) + sha256Hex(st + ":" + cfg.package_name);
        const url = CHANNEL_COMMON.huawei.oauthHost + "/oauth2/v3/silent_token?client_id=" + cfg.app_id +
            "&sdkVersion=61400300&ctrID=" + hwCtrId();
        const body = encodeForm({
            grant_type: "service_token",
            service_token: transformed,
            scope: "openid",
            device_type: "6",
            package_name: cfg.package_name,
            siteId: "1",
            device_id: dev.device_uuid,
            need_code: "true",
            client_id: cfg.app_id,
        });
        const resp = await fetchDirect(url, "POST", {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: String(Date.now()),
            "User-Agent": CHANNEL_COMMON.huawei.ua,
        }, body);
        const data = JSON.parse(resp.body || "{}");
        if (!data.access_token || data.error) return "";
        cred.accessToken = String(data.access_token);
        if (data.open_id) cred.openId = String(data.open_id);
        cred.expiredTime = now + Number(data.expire_in || data.expires_in || 3600);
        return cred.accessToken;
    }

    async function prepareHuaweiSession(state, gameId, forceRefresh) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "huawei");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "huawei");
        if (!cfg || !c || !c.serviceToken) return null;
        const dev = ensureHuaweiDevice(state, gid);
        const cred = Object.assign({}, c);

        if (cfg.openid_auth) {
            const at = await ensureHuaweiGameToken(cfg, cred, dev, true, Boolean(forceRefresh));
            saveChannelCred(gs, "huawei", cred);
            saveState(state);
            if (!at || !cred.openId) return null;
            const extraData = JSON.stringify({
                playerLevel: "0",
                sdk_info: {
                    openid: String(cred.openId),
                    accessToken: String(at),
                    transtition_version: 2,
                },
            });
            return {
                channel: "huawei",
                sdkVersion: cfg.sdk_version,
                uid: String(cred.openId),
                session: String(at),
                escapeSlash: false,
                strictUrlEncodeValues: true,
                extraReq: {
                    is_unisdk_guest: 0,
                    anonymous: "",
                    get_access_token: "1",
                    extra_data: extraData,
                    timestamp: "",
                    realname: JSON.stringify({ realname_type: 0, duration: 0 }),
                },
                extraSeed: {
                    anonymous: "",
                    get_access_token: "1",
                    extra_data: extraData,
                    timestamp: "",
                    realname: JSON.stringify({ realname_type: 0, duration: 0 }),
                },
                diag: "hw_openid_ok",
            };
        }

        let authData = null;
        for (let attempt = 0; attempt < 2; attempt++) {
            const at = await ensureHuaweiGameToken(cfg, cred, dev, false, Boolean(forceRefresh) && attempt === 0);
            if (!at) return null;
            const bodyObj = {
                hmsSdkVersionCode: 60100302,
                hmsSdkVersionName: "6.1.0.302",
                hmsApkVersionName: "6.14.0.302",
                hmsApkVersionCode: 61400302,
                kitver: 61400300,
                thirdAppVersion: "1.5.99",
                clientPackage: "com.huawei.gamebox",
                locale: "zh_CN",
                timeZone: "Asia/Shanghai",
                serviceType: 47,
                odm: 0,
                countryCode: "CN",
                deviceId: dev.deviceId,
                deviceIdType: dev.deviceIdType,
                brand: dev.brand,
                manufacturer: dev.manufacturer,
                phoneType: dev.phoneType,
                androidVersion: dev.androidVersion,
                method: "client.hms.gs.getGameAuthSign",
                appId: cfg.app_id,
                cpId: cfg.cp_id,
                gamePackage: cfg.package_name,
                idType: 2,
                gamePopTime: 0,
                extraBody: "json=" + JSON.stringify({ appId: cfg.app_id }),
                accessToken: at,
            };
            const resp = await fetchDirect(CHANNEL_COMMON.huawei.gameApi, "POST", {
                "Content-Type": "application/x-www-form-urlencoded",
                "User-Agent": "com.huawei.hms.game/6.14.0.300 (Linux; Android 12; " + dev.phoneType + ") RestClient/7.0.6.300",
            }, encodeForm(bodyObj));
            const d = JSON.parse(resp.body || "{}");
            if (String(d.rtnCode) === "0" && d.playerId && d.gameAuthSign && d.ts) {
                authData = d;
                break;
            }
            if (String(d.rtnCode) === "2") {
                cred.accessToken = "";
                cred.expiredTime = 0;
            } else {
                break;
            }
        }

        saveChannelCred(gs, "huawei", cred);
        saveState(state);
        if (!authData) return null;

        const playerLevel = String(authData.playerLevel !== undefined ? authData.playerLevel : "1");
        const extraData = cfg.extra_sdk_info
            ? JSON.stringify({
                playerLevel,
                sdk_info: {
                    transtition_version: 1,
                    openId: String(authData.openId || ""),
                    accessToken: String(cred.accessToken || ""),
                },
            })
            : playerLevel;

        return {
            channel: "huawei",
            sdkVersion: cfg.sdk_version,
            uid: String(authData.playerId),
            session: String(authData.gameAuthSign),
            escapeSlash: false,
            strictUrlEncodeValues: true,
            extraReq: {
                is_unisdk_guest: 0,
                anonymous: "",
                get_access_token: cfg.extra_sdk_info ? "1" : "0",
                extra_data: extraData,
                timestamp: String(authData.ts),
                realname: JSON.stringify({ realname_type: 0, duration: 0 }),
            },
            extraSeed: {
                anonymous: "",
                get_access_token: cfg.extra_sdk_info ? "1" : "0",
                extra_data: extraData,
                timestamp: String(authData.ts),
                realname: JSON.stringify({ realname_type: 0, duration: 0 }),
            },
            diag: "hw_sign_ok",
        };
    }

    // ── Channel 4: Honor ──────────────────────────────────────

    function ensureHonorDevice(state, gameId) {
        const gs = getGameState(state, gameId);
        if (!isPlainObject(gs.devices.honor) || !gs.devices.honor.accountDeviceId) {
            gs.devices.honor = {
                accountDeviceId: randomUuid(),
                deviceId: randomHex(64),
                brand: "HONOR",
                manufacturer: "HONOR",
                phoneType: "PGT-AN10",
                androidVersion: "13",
            };
            saveState(state);
        }
        const hnDev = gs.devices.honor;
        const hnSpoof = getDeviceSpoofProfile(state);
        if (!hnSpoof) return hnDev;
        return Object.assign({}, hnDev, {
            brand: hnSpoof.brand,
            manufacturer: hnSpoof.manufacturer,
            phoneType: hnSpoof.model,
            androidVersion: hnSpoof.androidVersion,
        });
    }

    async function honorAccountPost(site, svcIdx, path, body, ctype, dev, jar, extraQuery, gameHeaders, timeoutMs) {
        const hc = CHANNEL_COMMON.honor;
        const hosts = hc.sites[String(site)] || hc.sites["1"];
        const q = Object.assign({
            Version: hc.ifaceVer,
            cVersion: "HiHonorID_" + hc.accountVer,
            blackScreen: "0",
            appBrand: "HONOR",
            ctrID: hwCtrId(),
        }, extraQuery || {});
        const headers = Object.assign({
            "Content-Type": ctype || "application/x-www-form-urlencoded; charset=UTF-8",
            "x-apk-version": hc.accountVer,
            PKG: hc.accountAppId,
            UUID: dev.accountDeviceId,
            Connection: "close",
        }, gameHeaders ? gameHeaders : { Authorization: String(Date.now()) });
        const ck = serializeCookies(jar);
        if (ck) headers.Cookie = ck;
        const url = "https://" + hosts[svcIdx] + path + "?" + encodeForm(q);
        const resp = await fetchDirect(url, "POST", headers, body, timeoutMs);
        return { statusCode: Number(resp.statusCode), body: resp.body || "", cookies: mergeSetCookies(jar, resp.headers) };
    }

    function honorTerminalInfo(cfg, dev, openId, token) {
        const hc = CHANNEL_COMMON.honor;
        return {
            openId: openId || "",
            accessToken: token || "",
            randomId: dev.deviceId,
            chId: hc.chId,
            pName: cfg.package_name,
            apkVer: hc.apkVer,
            apkVerName: hc.apkVerName,
            hman: dev.brand,
            htype: dev.phoneType,
            osVer: dev.androidVersion,
            language: "zh_CN",
        };
    }

    function parseHonorGameSession(data) {
        if (!isPlainObject(data)) return null;
        if (data.errorCode !== undefined && data.errorCode !== null && String(data.errorCode) !== "0") return null;
        const wrap = data.loginData || data.data || {};
        if (!isPlainObject(wrap)) return null;
        if (wrap.errorCode !== undefined && wrap.errorCode !== null && String(wrap.errorCode) !== "0") return null;
        const ld = isPlainObject(wrap.data) ? wrap.data : wrap;
        const ut = ld.unionToken;
        if (!isPlainObject(ut) || !ut.openId || !ut.token) return null;
        return { unionToken: ut, displayName: String(ld.displayName || "") };
    }

    async function honorExchangeOAuthCode(cfg, cred, dev, diagOut, grantPermission) {
        const st = cred.serviceToken;
        if (!st || st.length < 20) {
            if (diagOut) diagOut.detail = "empty_st";
            return "";
        }
        const transformed = st.slice(0, 20) + sha256Hex(st + ":" + cfg.package_name);
        const form = {
            grant_type: "service_token",
            service_token: transformed,
            scope: "openid",
            device_type: "6",
            package_name: cfg.package_name,
            siteId: String(cred.siteId || "1"),
            device_id: dev.accountDeviceId,
            need_code: "true",
            app_version: "",
            client_id: cfg.app_id,
        };
        if (grantPermission) form.isPermissionGranted = "1";
        const res = await honorAccountPost(
            cred.siteId || "1", 2, "/oauth2/v3/silent_token",
            encodeForm(form),
            "application/x-www-form-urlencoded; charset=UTF-8",
            dev, {},
            { client_id: cfg.app_id },
            { PKG: cfg.package_name, APPID: cfg.app_id, UID: cred.userId || "" }
        );
        let d = {};
        try { d = JSON.parse(res.body || "{}"); } catch (_) {}
        if (d.code) return String(d.code);
        if (diagOut) {
            diagOut.error = d.error !== undefined && d.error !== null ? String(d.error) : "";
            diagOut.subError = d.sub_error !== undefined && d.sub_error !== null ? String(d.sub_error) : "";
            const parts = [];
            if (diagOut.subError) parts.push("sub=" + diagOut.subError);
            if (diagOut.error) parts.push("err=" + diagOut.error);
            if (d.error_description) parts.push(String(d.error_description).slice(0, 60));
            if (parts.length === 0) parts.push("http=" + res.statusCode);
            diagOut.detail = parts.join(" ");
        }
        return "";
    }

    async function honorAggregateLogin(cfg, oauthCode, dev) {
        const hc = CHANNEL_COMMON.honor;
        const resp = await fetchDirect(hc.gameCenterApi + "/game/union/sdk/v1/aggregate/login", "POST", {
            apkVer: String(hc.apkVer),
            "core-version": String(hc.coreVer),
            "Area-Id": hc.areaId,
            "sdk-version": String(hc.coreVer),
            "x-uuid": dev.deviceId,
            "Content-Type": "application/json",
        }, JSON.stringify({
            amsPackageName: hc.amsPkg,
            appId: cfg.app_id,
            oauthCode,
            realNameAuthMode: 0,
            scene: 0,
            trackingStr: "",
            tInfo: honorTerminalInfo(cfg, dev, "", ""),
        }));
        let d = {};
        try { d = JSON.parse(resp.body || "{}"); } catch (_) {}
        return parseHonorGameSession(d);
    }

    async function honorConfigLogin(cfg, openId, token, dev) {
        const hc = CHANNEL_COMMON.honor;
        const resp = await fetchDirect(hc.gameCenterApi + "/game/union/sdk/v1/aggregate/configLogin", "POST", {
            apkVer: String(hc.apkVer),
            "core-version": String(hc.coreVer),
            "Area-Id": hc.areaId,
            "sdk-version": String(hc.coreVer),
            "x-uuid": dev.deviceId,
            "Content-Type": "application/json",
        }, JSON.stringify({
            amsPackageName: hc.amsPkg,
            appVersionCode: 0,
            realNameAuthMode: 0,
            scene: 0,
            trackingStr: "",
            tInfo: honorTerminalInfo(cfg, dev, openId, token),
        }));
        let d = {};
        try { d = JSON.parse(resp.body || "{}"); } catch (_) {}
        return parseHonorGameSession(d);
    }

    async function startHonorQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "honor_sdk");
        if (!cfg) return { ok: false, error: "当前游戏未配置荣耀渠道" };
        const gs = getGameState(state, gid);
        const dev = ensureHonorDevice(state, gid);
        const hc = CHANNEL_COMMON.honor;
        const qrForm = encodeForm({
            version: hc.ifaceVer,
            appID: hc.accountAppId,
            loginChannel: "7000700",
            reqClientType: "701",
            confirmFlag: "1",
            lang: "zh_CN",
        });
        let res;
        try {
            res = await honorAccountPost("1", 0, "/DimensionalCode/getqrInfo", qrForm, "application/x-www-form-urlencoded; charset=UTF-8", dev, {}, null, null, 8000);
        } catch (_) {
            res = await honorAccountPost("1", 0, "/DimensionalCode/getqrInfo", qrForm, "application/x-www-form-urlencoded; charset=UTF-8", dev, {}, null, null, 8000);
        }
        const info = JSON.parse(res.body || "{}");
        const content = String(info.content || "");
        const qIdx = content.indexOf("?");
        const qp = parseQuery(qIdx >= 0 ? content.slice(qIdx + 1) : "");
        const qrCode = String(qp.qRCode || info.qrCode || "");
        const qrSiteID = String(qp.qrSiteID || "1");
        if (!content || !info.qrToken || !qrCode) {
            return { ok: false, error: "荣耀二维码获取失败" };
        }
        gs.pendingQr.honor_sdk = {
            qrToken: String(info.qrToken),
            qrCode,
            qrSiteID,
            cookies: res.cookies,
            createdAt: Date.now(),
        };
        saveState(state);
        return {
            ok: true,
            kind: "text",
            qrText: content,
            webUrl: content,
            webLabel: "网页登录",
            tip: "请使用手机扫码登录，或点下方「网页登录」",
        };
    }

    async function pollHonorQr(state, gameId, confirmGrant) {
        try {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "honor_sdk");
        const gs = getGameState(state, gid);
        const p = gs.pendingQr.honor_sdk;
        if (!cfg || !p) return { status: "expired", msg: "请先生成二维码" };
        const dev = ensureHonorDevice(state, gid);

        if (confirmGrant) {
            if (p.stage !== "grant" || !isPlainObject(p.grantCred) || Date.now() - Number(p.grantAt || 0) > 300000) {
                delete gs.pendingQr.honor_sdk;
                saveState(state);
                return { status: "expired", msg: "授权已过期，请重新扫码" };
            }
            const cred = p.grantCred;
            const oauthDiag = {};
            const oauthCode = await honorExchangeOAuthCode(cfg, cred, dev, oauthDiag, true);
            if (!oauthCode) {
                delete gs.pendingQr.honor_sdk;
                saveState(state);
                return { status: "error", msg: "荣耀授权失败" + (oauthDiag.detail ? " (" + oauthDiag.detail + ")" : "") };
            }
            const sessionData = await honorAggregateLogin(cfg, oauthCode, dev);
            if (!sessionData) return { status: "error", msg: "荣耀游戏中心登录失败" };
            cred.unionToken = sessionData.unionToken;
            if (sessionData.displayName) cred.nick = sessionData.displayName;
            saveChannelCred(gs, "honor_sdk", cred);
            gs.pendingQr.honor_sdk = { done: true, nick: cred.nick, completedAt: Date.now() };
            gs.activeMode = "honor_sdk";
            saveState(state);
            notify((game ? game.name : gid) + " 荣耀 登录成功", cred.nick, "已切换当前模式为荣耀");
            return { status: "ok", nick: cred.nick };
        }
        if (p.done && Date.now() - Number(p.completedAt || 0) < 60000) {
            return { status: "ok", nick: String(p.nick || "") };
        }
        if (p.stage === "grant" && Date.now() - Number(p.grantAt || 0) < 300000) {
            return {
                status: "need_grant",
                msg: "该账号尚未授权此游戏",
                tip: "请确认未登错账号或选错渠道（如华为服）",
            };
        }
        if (!p.qrToken) return { status: "expired", msg: "请先生成二维码" };
        const hc = CHANNEL_COMMON.honor;
        let res;
        try {
            res = await honorAccountPost(
                p.qrSiteID || "1", 0, "/DimensionalCode/async",
                encodeForm({ qrToken: p.qrToken }),
                "application/x-www-form-urlencoded; charset=UTF-8", dev, p.cookies, null, null, 13000
            );
        } catch (_) {
            return { status: "pending", code: "timeout" };
        }
        p.cookies = res.cookies;
        let scan = {};
        try { scan = JSON.parse(res.body || "{}"); } catch (_) {}
        const rc = String(scan.resultCode !== undefined ? scan.resultCode : "0");
        if (rc === "103000201") {
            delete gs.pendingQr.honor_sdk;
            saveState(state);
            return { status: "expired", msg: "二维码已过期" };
        }
        if (!(rc === "0" && scan.userID && scan.code)) {
            gs.pendingQr.honor_sdk = p;
            saveState(state);
            return { status: rc === "103000202" ? "scanned" : "pending", code: rc };
        }

        const site = String(scan.siteID || "1");
        const xml =
            '<?xml version="1.0" encoding="UTF-8"?><LoginByQrCodeReq>' +
            "<version>" + hc.ifaceVer + "</version>" +
            "<accountType>" + escapeXml(scan.accountType || "0") + "</accountType>" +
            "<userAccount>" + escapeXml(scan.userAccount || "") + "</userAccount>" +
            "<userID>" + escapeXml(scan.userID || "") + "</userID>" +
            "<qrCode>" + escapeXml(p.qrCode) + "</qrCode>" +
            "<qrSiteID>" + escapeXml(p.qrSiteID || "1") + "</qrSiteID>" +
            "<code>" + escapeXml(scan.code || "") + "</code>" +
            "<appID>" + hc.accountAppId + "</appID>" +
            "<reqClientType>7</reqClientType><loginChannel>7000000</loginChannel>" +
            "<osVersion>" + escapeXml(dev.androidVersion) + "</osVersion><plmn></plmn>" +
            "<uuid>" + escapeXml(dev.accountDeviceId) + "</uuid>" +
            "<languageCode>zh_CN</languageCode><deviceSecure>0</deviceSecure>" +
            "<mainAcctLogin>1</mainAcctLogin><clientID></clientID>" +
            "<riskToken>" + escapeXml(scan.riskToken || "") + "</riskToken>" +
            "<deviceInfo><deviceID>" + escapeXml(dev.accountDeviceId) + "</deviceID>" +
            "<deviceType>6</deviceType><terminalType>Android</terminalType></deviceInfo>" +
            "<loginType>1</loginType></LoginByQrCodeReq>";

        const ex = await honorAccountPost(site, 1, "/AccountServer/IDM/loginByQrCode", xml, "text/html; charset=UTF-8", dev, p.cookies);
        const st = parseXmlTag(ex.body, "serviceToken");
        if (!st) return { status: "error", msg: "荣耀换取 serviceToken 失败" };
        const userId = parseXmlTag(ex.body, "userID") || String(scan.userID);
        const nick = parseXmlTag(ex.body, "nickName") || String(scan.userAccount || userId);

        const cred = { serviceToken: st, siteId: site, userId, nick, unionToken: null, updatedAt: Date.now() };
        const oauthDiag = {};
        const oauthCode = await honorExchangeOAuthCode(cfg, cred, dev, oauthDiag);
        if (!oauthCode) {
            if (oauthDiag.error === "1301") {
                gs.pendingQr.honor_sdk = { stage: "grant", grantCred: cred, grantAt: Date.now() };
                saveState(state);
                return {
                    status: "need_grant",
                    msg: "该账号尚未授权此游戏",
                    tip: "请确认未登错账号或选错渠道（如华为服）",
                };
            }
            return { status: "error", msg: "荣耀获取游戏授权码失败" + (oauthDiag.detail ? " (" + oauthDiag.detail + ")" : "") };
        }
        const sessionData = await honorAggregateLogin(cfg, oauthCode, dev);
        if (!sessionData) return { status: "error", msg: "荣耀游戏中心登录失败" };

        cred.unionToken = sessionData.unionToken;
        if (sessionData.displayName) cred.nick = sessionData.displayName;
        saveChannelCred(gs, "honor_sdk", cred);
        gs.pendingQr.honor_sdk = { done: true, nick: cred.nick, completedAt: Date.now() };
        gs.activeMode = "honor_sdk";
        saveState(state);
        notify((game ? game.name : gid) + " 荣耀 登录成功", cred.nick, "已切换当前模式为荣耀");
        return { status: "ok", nick: cred.nick };
    
        } catch (__netErr) {
            return { status: "error", code: "retry", recoverable: true, msg: "网络波动，正在自动重试，请稍候" };
        }
    }

    async function prepareHonorSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "honor_sdk");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "honor_sdk");
        if (!cfg || !c || (!c.unionToken && !c.serviceToken)) return null;
        const dev = ensureHonorDevice(state, gid);
        const cred = Object.assign({}, c);
        let diag = "cached";

        let refreshed = null;
        if (cred.unionToken && cred.unionToken.openId && cred.unionToken.token) {
            try {
                refreshed = await honorConfigLogin(cfg, cred.unionToken.openId, cred.unionToken.token, dev);
                if (refreshed) diag = "cfg_ok";
            } catch (_) {}
        }
        if (!refreshed && cred.serviceToken) {
            try {
                const code = await honorExchangeOAuthCode(cfg, cred, dev);
                if (code) {
                    refreshed = await honorAggregateLogin(cfg, code, dev);
                    if (refreshed) diag = "st_ok";
                }
            } catch (_) {}
        }
        if (refreshed) {
            cred.unionToken = refreshed.unionToken;
            if (refreshed.displayName) cred.nick = refreshed.displayName;
            cred.updatedAt = Date.now();
            saveChannelCred(gs, "honor_sdk", cred);
            saveState(state);
        }
        if (!cred.unionToken || !cred.unionToken.openId || !cred.unionToken.token) return null;

        return {
            channel: "honor_sdk",
            sdkVersion: cfg.sdk_version,
            uid: String(cred.unionToken.openId),
            session: String(cred.unionToken.token),
            escapeSlash: false,
            extraReq: {
                is_unisdk_guest: 0,
                get_access_token: "1",
                realname: JSON.stringify({ realname_type: 0, duration: 0 }),
            },
            extraSeed: {
                realname: JSON.stringify({ realname_type: 0, duration: 0 }),
            },
            diag,
        };
    }

    // ── Channel 5: VIVO ───────────────────────────────────────

    function vivoSleep(ms) {
        if (typeof setTimeout !== "function") return Promise.resolve();
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    
    const VIVO_MAODUN_SPKI = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAm7MUmXKP9+BrMaLkbMSNjySZo2t6ygPGF5+CCBNeoK3k5CS1cdS+u+KhSpxPylfo4aS3tJiqmQtF6fT4PrzcE+dnZinmxchh3j3jai3gimMFPJq6zj7Odtks04UXup26HYzLKbiWAgVBrm9Bmm0rxyUW3FgwUYItsEAodw7XBElCNqZSJo5JbVW8J0rJ6az+kBhA35sVgEvfsVuFU9RRq+dvgVPVNWAQLMQKKrkku3Bkr3DxN1HjubUXewVyCLMkbNLp7kGku0CL13hoybTQsTMgkF1MxlavB0jnJbyq/mwNWTiR8TjpKaRcsP7uR16t97cKYL2u1/umEXWS0du7uQIDAQAB";
    const VIVO_MAODUN_HDR = {"proto":[0,32],"keyVer":[0,1],"encType":65,"tokLen":18,"keyTokenM":[99,111,109,46,118,105,118,111,46,115,100,107,112,108,117,103,105,110]};
    const _vivoMaodunState = { pub: null, pubSpki: "", keyIv: null, extraInfo: "" };

    function vivoMaodunCrc32(bytes) {
        let c = -1;
        for (let i = 0; i < bytes.length; i++) {
            c ^= bytes[i];
            for (let j = 0; j < 8; j++) c = (c & 1) ? (-306674912 ^ (c >>> 1)) : (c >>> 1);
        }
        return (-1 ^ c) >>> 0;
    }

    function vivoMaodunConcat(arrs) {
        let n = 0;
        for (const a of arrs) n += a.length;
        const out = new Uint8Array(n);
        let o = 0;
        for (const a of arrs) { out.set(a, o); o += a.length; }
        return out;
    }

    function vivoMaodunSession() {
        if (!_vivoMaodunState.keyIv) {
            const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
            let k = "", iv = "";
            for (let i = 0; i < 16; i++) {
                k += chars[Math.floor(Math.random() * chars.length)];
                iv += chars[Math.floor(Math.random() * chars.length)];
            }
            _vivoMaodunState.keyIv = { aesKey: k, aesIv: iv, keyBytes: new Uint8Array(utf8ToBytes(k)), ivBytes: new Uint8Array(utf8ToBytes(iv)) };
        }
        return _vivoMaodunState.keyIv;
    }

    function vivoMaodunEncryptText(plainText) {
        const spkiStr = (CHANNEL_COMMON.vivo && CHANNEL_COMMON.vivo.maodunTestSpki) || VIVO_MAODUN_SPKI;
        if (!_vivoMaodunState.pub || _vivoMaodunState.pubSpki !== spkiStr) {
            _vivoMaodunState.pub = parseDerRsaSpki(spkiStr);
            _vivoMaodunState.pubSpki = spkiStr;
        }
        const s = vivoMaodunSession();
        const H = VIVO_MAODUN_HDR;
        const rsaBytes = rsaPkcs1v15Encrypt(s.keyBytes, _vivoMaodunState.pub);
        const hdrBody = vivoMaodunConcat([
            new Uint8Array(H.proto),
            new Uint8Array([0, 203]),
            new Uint8Array(H.keyVer),
            new Uint8Array([H.encType]),
            new Uint8Array([H.tokLen]),
            new Uint8Array(H.keyTokenM),
            s.ivBytes,
            new Uint8Array([(rsaBytes.length >>> 8) & 255, rsaBytes.length & 255]),
            rsaBytes,
        ]);
        const crc = vivoMaodunCrc32(hdrBody);
        const crcPart = new Uint8Array([0, 0, 0, 0, (crc >>> 24) & 255, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255]);
        const inner = vivoMaodunConcat([crcPart, hdrBody]);
        const withLen = vivoMaodunConcat([new Uint8Array([((inner.length + 2) >>> 8) & 255, (inner.length + 2) & 255]), inner]);
        const aesCipher = aes128CbcEncrypt(new Uint8Array(utf8ToBytes(plainText)), s.keyBytes, s.ivBytes);
        return base64EncodeBytes(vivoMaodunConcat([withLen, aesCipher])).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }

    function vivoMaodunDecryptText(token) {
        const clean = String(token || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/]/g, "");
        const b64 = clean + "===".slice(0, (4 - (clean.length % 4)) % 4);
        const bytes = base64DecodeBytes(b64);
        if (bytes.length < 40 || ((bytes[12] << 8) | bytes[13]) !== 203) return { code: 100009, data: null };
        const i = bytes[17];
        const o = i + 34;
        const a = (bytes[o] << 8) | bytes[o + 1];
        const start = o + 2 + a;
        if (start < 0 || start >= bytes.length) return { code: 100009, data: null };
        const sBytes = bytes.subarray(start);
        const ss = vivoMaodunSession();
        const plain = aes128CbcDecrypt(sBytes, ss.keyBytes, ss.ivBytes);
        return { code: 0, data: bytesToUtf8(plain) };
    }

    function vivoUnionMsg(d) {
        if (!d) return "";
        const m = d.msg;
        if (m && typeof m === "object") return String(m.showMsg || m.msg || "");
        return m !== undefined && m !== null ? String(m) : "";
    }

    function vivoUnionParseBody(rawBody) {
        const raw = String(rawBody || "");
        let txt = raw.trim();
        if (txt && txt.charAt(0) !== "{") {
            try {
                const dec = vivoMaodunDecryptText(raw);
                if (dec && dec.code === 0 && dec.data) txt = String(dec.data).trim();
            } catch (_) {}
        }
        try { return JSON.parse(txt || "{}"); } catch (_) { return {}; }
    }

    function vivoUnionBuildParams(params) {
        return Object.keys(params).map((k) => k + "=" + params[k]).join("&");
    }

async function vivoFetchSubAccounts(cfg, cookies, extraInfo, packageName) {
        const jar = cookies || {};
        const pkg = jar.vvc_pn || packageName || (cfg && cfg.package_name) || "";
        const effExtra = extraInfo || _vivoMaodunState.extraInfo || "";
        const params = { gamePackage: pkg };
        if (effExtra) params.extraInfo = effExtra;
        const jvq = vivoMaodunEncryptText(vivoUnionBuildParams(params));
        const url = CHANNEL_COMMON.vivo.getBaseUrl + "?jvq_param=" + encodeURIComponent(jvq);
        const resp = await fetchDirect(url, "GET", {
            Cookie: serializeCookies(jar),
            "User-Agent": CHANNEL_COMMON.vivo.ua,
            Accept: "application/json, text/plain, */*",
            Referer: "https://joint.vivo.com.cn/game-subaccount-login?from=login",
        });
        const newCookies = mergeSetCookies(jar, resp.headers);
        const d = vivoUnionParseBody(resp.body);
        if (d.code !== 0 || !isPlainObject(d.data)) {
            return {
                ok: false,
                cookies: newCookies,
                code: d && d.code !== undefined ? d.code : null,
                msg: vivoUnionMsg(d),
                http: Number(resp.statusCode) || 0,
            };
        }
        if (d.extraInfo) _vivoMaodunState.extraInfo = String(d.extraInfo);
        return {
            ok: true,
            data: d.data,
            cookies: newCookies,
            extraInfo: _vivoMaodunState.extraInfo || "",
            packageName: pkg,
        };
    }

    async function vivoFetchSubAccountsWithRetry(cfg, cookies) {
        let curCookies = Object.assign({}, cookies || {});
        let last = { ok: false, cookies: curCookies, code: null, msg: "", http: 0 };
        for (let attempt = 0; attempt < 2; attempt++) {
            if (attempt > 0) await vivoSleep(500);
            try {
                const res = await vivoFetchSubAccounts(cfg, curCookies);
                curCookies = res.cookies || curCookies;
                if (res.ok && Array.isArray(res.data.subAccounts) && res.data.subAccounts.length > 0) {
                    return res;
                }
                last = res;
            } catch (e) {
                last = {
                    ok: false,
                    cookies: curCookies,
                    code: "ERR",
                    msg: String((e && e.message) || e || ""),
                    http: 0,
                };
            }
        }
        return last;
    }

    function vivoRetryHtml(nextRetry) {
        const n = Number(nextRetry) || 1;
        return (
            '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
            '<meta name="viewport" content="width=device-width,initial-scale=1">' +
            '<title>正在同步 VIVO 登录状态</title>' +
            '<style>body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;text-align:center;padding:48px 20px;color:#333;background:#f8f9fb}p{color:#666;font-size:14px}</style>' +
            '</head><body><h3>正在同步 VIVO 登录状态…</h3><p>第 ' + n + ' 次自动重试，请稍候</p>' +
            '<script>setTimeout(function(){' +
            'var u=location.href.split("#")[0].replace(/([?&])_vretry=\\d+&?/g,"$1").replace(/[?&]$/,"");' +
            'location.replace(u+(u.indexOf("?")>=0?"&":"?")+"_vretry=' + n + '");' +
            '},900);</script></body></html>'
        );
    }

    function vivoFailHtml(gid, info) {
        const panelUrl = PANEL_BASE + "?game=" + encodeURIComponent(gid);
        const detailParts = [];
        if (info && info.http) detailParts.push("HTTP " + info.http);
        if (info && info.code !== null && info.code !== undefined) detailParts.push("code=" + info.code);
        if (info && info.msg) detailParts.push(info.msg);
        const detailText = detailParts.length ? detailParts.join(" / ") : "未获取到小号列表";
        return (
            '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
            '<meta name="viewport" content="width=device-width,initial-scale=1">' +
            '<title>VIVO 拉取小号失败</title>' +
            '<style>body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;text-align:center;padding:40px 20px;color:#333;background:#f8f9fb}' +
            '.detail{color:#666;font-size:13px;margin:10px 0 22px;word-break:break-all}' +
            '.btns{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}' +
            'a,button{display:inline-block;padding:10px 18px;border-radius:10px;font-size:15px;text-decoration:none;border:none;cursor:pointer}' +
            '.btn-retry{background:#007aff;color:#fff}.btn-back{background:#e5e7eb;color:#111}</style>' +
            '</head><body><h3>VIVO 登录回调成功但拉取小号失败</h3>' +
            '<div class="detail">' + escapeXml(detailText) + '</div>' +
            '<div class="btns">' +
            '<button class="btn-retry" onclick="var u=location.href.split(\'#\')[0].replace(/([?&])_vretry=\\d+&?/g,\'$1\').replace(/[?&]$/,\'\');location.replace(u);">重新拉取</button>' +
            '<a class="btn-back" href="' + escapeXml(panelUrl) + '">返回控制面板</a>' +
            '</div></body></html>'
        );
    }

    async function vivoUseSubAccount(cfg, cookies, subOpenId, extraInfo, packageName) {
        const jar = cookies || {};
        const pkg = jar.vvc_pn || packageName || (cfg && cfg.package_name) || "";
        const effExtra = extraInfo || _vivoMaodunState.extraInfo || "";
        const params = { subOpenId: String(subOpenId || ""), gamePackage: pkg };
        if (effExtra) params.extraInfo = effExtra;
        const jvq = vivoMaodunEncryptText(vivoUnionBuildParams(params));
        const resp = await fetchDirect(CHANNEL_COMMON.vivo.useUrl, "POST", {
            "Content-Type": "application/x-www-form-urlencoded",
            Cookie: serializeCookies(jar),
            "User-Agent": CHANNEL_COMMON.vivo.ua,
            Accept: "application/json, text/plain, */*",
            Origin: "https://joint.vivo.com.cn",
            Referer: "https://joint.vivo.com.cn/game-subaccount-login?from=login",
        }, "jvq_param=" + encodeURIComponent(jvq));
        const newCookies = mergeSetCookies(jar, resp.headers);
        const d = vivoUnionParseBody(resp.body);
        if (d.code !== 0 || !d.data) {
            return {
                ok: false,
                cookies: newCookies,
                code: d && d.code !== undefined ? d.code : null,
                msg: vivoUnionMsg(d),
                http: Number(resp.statusCode) || 0,
            };
        }
        return { ok: true, openToken: String(d.data), cookies: newCookies };
    }

    async function handleVivoCallbackResponse(qs, request, response) {
        const query = parseQuery(qs || "");
        const state = await loadState();
        const pendingWeb = isPlainObject(state.pendingVivoWeb) ? state.pendingVivoWeb : null;
        const pwFresh = Boolean(pendingWeb && Date.now() - Number(pendingWeb.createdAt || 0) < 15 * 60 * 1000);
        const shouldHandle = String(query._vpass || "") !== "1" && (Boolean(query.openid) || pwFresh);
        if (!shouldHandle) { return response; }
        const reqCookie = getHeader(request && request.headers, "Cookie") || "";
        let cookies = parseCookieString((pendingWeb && pendingWeb.cookies) || "");
        if (reqCookie) Object.assign(cookies, parseCookieString(reqCookie));
        try { if (typeof globalThis.__vivoLastCb !== "undefined" && globalThis.__vivoLastCb && Date.now() - Number(globalThis.__vivoLastCb.ts || 0) < 10 * 60 * 1000 && !reqCookie && globalThis.__vivoLastCb.ck) { Object.assign(cookies, parseCookieString(globalThis.__vivoLastCb.ck)); } } catch (_) {}
        try { cookies = mergeSetCookies(cookies, response && response.headers || {}); } catch (_) {}
        const gid = resolveGameId((pendingWeb && pendingWeb.gameId) || state.redirectGame || state.panelGame);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "nearme_vivo");
        if (!cfg) { return setHtmlResponse(response, 200, "<h3>当前游戏未配置 VIVO 渠道</h3><p><a href='" + PANEL_BASE + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>"); }
        const retryCount = parseInt(query._vretry || "0", 10) || 0;
        const pkgName = String(query.packageName || "");
        if (isPlainObject(state.pendingVivoWeb)) { state.pendingVivoWeb.cookies = serializeCookies(cookies); } else { state.pendingVivoWeb = { gameId: gid, createdAt: Date.now(), cookies: serializeCookies(cookies) }; }
        saveState(state); await flushStateFile();

        let info = null;
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                info = await vivoFetchSubAccounts(cfg, cookies, null, pkgName);
            } catch (eGet) {
                info = { ok: false, http: 0, code: null, msg: String((eGet && eGet.message) || eGet || "网络异常"), cookies };
            }
            cookies = (info && info.cookies) || cookies;
            if (info && info.ok && info.data && Array.isArray(info.data.subAccounts) && info.data.subAccounts.length > 0) break;
            if (attempt < 2) await vivoSleep(350);
        }
        if (!info || !info.ok || !info.data || !Array.isArray(info.data.subAccounts)) {
            log("vivo_subaccounts_fail", "gid=" + gid + " retry=" + retryCount + " http=" + (info && info.http) + " code=" + (info && info.code) + " cookies=" + Object.keys(cookies).length);
            if (retryCount < 2) { return setHtmlResponse(response, 200, vivoRetryHtml(retryCount + 1)); }
            return setHtmlResponse(response, 200, vivoFailHtml(gid, info || {}));
        }
        const subs = info.data.subAccounts.map((s) => ({
            subOpenId: String((s && s.subOpenId) || ""),
            nickName: String((s && s.nickName) || "默认帐号"),
        })).filter((s) => s.subOpenId);
        if (subs.length === 0) {
            if (retryCount < 2) { return setHtmlResponse(response, 200, vivoRetryHtml(retryCount + 1)); }
            return setHtmlResponse(response, 200, vivoFailHtml(gid, { http: info.http || 200, code: info.code !== undefined ? info.code : 0, msg: "未获取到可用的小号列表，请重新登录" }));
        }

        const gs = getGameState(state, gid);
        const openId = String((info.data && info.data.openId) || query.openid || "");
        const prev = findChannelCredById(gs, "nearme_vivo", openId) || {};
        const chosen = subs.find((s) => s.subOpenId === String(query.subOpenId || prev.subOpenId || "")) || subs[0];
        let useRes = { ok: false, openToken: "", cookies };
        for (let uTry = 0; uTry < 3; uTry++) {
            try {
                useRes = await vivoUseSubAccount(cfg, cookies, chosen.subOpenId, info.extraInfo || "", info.packageName || cfg.package_name || "");
            } catch (eUse) {
                useRes = { ok: false, openToken: "", http: 0, code: null, cookies };
            }
            cookies = useRes.cookies || cookies;
            if (useRes && useRes.ok && useRes.openToken) break;
            if (uTry < 2) await vivoSleep(300);
        }
        if (!useRes || !useRes.ok || !useRes.openToken) {
            log("vivo_use_fail", "gid=" + gid + " sub=" + chosen.subOpenId + " http=" + (useRes && useRes.http) + " code=" + (useRes && useRes.code));
            if (isPlainObject(state.pendingVivoWeb)) { state.pendingVivoWeb.cookies = serializeCookies(cookies); }
            saveState(state); await flushStateFile();
            if (retryCount < 2) { return setHtmlResponse(response, 200, vivoRetryHtml(retryCount + 1)); }
            return setHtmlResponse(response, 200, vivoFailHtml(gid, { http: (useRes && useRes.http) || 0, code: useRes && useRes.code !== undefined ? useRes.code : null, msg: "换取小号登录凭证失败，请重新登录" }));
        }

        const cred = {
            openId,
            nick: String(info.data.nickName || "") + "-" + chosen.nickName,
            subOpenId: chosen.subOpenId,
            openToken: String(useRes.openToken),
            extraInfo: info.extraInfo || "",
            packageName: info.packageName || cfg.package_name || "",
            subAccounts: subs,
            cookies,
            updatedAt: Date.now(),
        };
        saveChannelCred(gs, "nearme_vivo", cred);
        gs.activeMode = "nearme_vivo";
        state.panelGame = gid;
        state.redirectGame = gid;
        state.pendingVivoWeb = null;
        saveState(state); await flushStateFile();
        try { notify((game ? game.name : gid) + " VIVO 登录成功", cred.nick, "共 " + subs.length + " 个小号，可在面板切换"); } catch (_) {}
        await flushStateFile(); return setRedirectResponse(response, PANEL_BASE + "?game=" + encodeURIComponent(gid) + "&msg=vivo_ok");
    }


    const VIVO_QR = {
        baseUrl: "https://passport.vivo.com.cn",
        authUrl: "https://passport.vivo.com.cn/v3/web/login/authorize?client_id=67&redirect_uri=" +
            encodeURIComponent("https://joint.vivo.com.cn/game-subaccount-login?from=login"),
        rsaSpki: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAgF21fulwAZs3l6ru8M2f" +
            "LPDO9Y4+0zOF0Dblz7nOmrGYGDIpcPwegNYLvpQrcFq2YjfCzVF+n1xd+k8hiYxd" +
            "wggp9oiB9UCN4MLr+qOZXtWKxBJDQAOn3w+tu0SwGwKsONI+CDGtF5l5yfjAunTY" +
            "wLduc3aqZjPmo2UXbGdGqrGbxPS5lY3/kZykce+i+txO7vYfJevHYyg5eaOGfpjN" +
            "8/666L60mv+Xpqd272c3VcbjbYW5ZJCljhZnHR+cPeAyn6P5encb0afQhoyz0LnA" +
            "RiRP51C9Nv4avG/RbGgD2o4asbaEXJ6zPgDxRE4e34EkhGM46XcmmJeQSA54LSJ4" +
            "3QIDAQAB",
        aesIvStr: "16-Bytes--String",
    };

    let _vivoQrRsaPub = null;
    function getVivoQrRsaPub() {
        if (!_vivoQrRsaPub) _vivoQrRsaPub = parseDerRsaSpki(VIVO_QR.rsaSpki);
        return _vivoQrRsaPub;
    }

    function vivoEncodeParams(obj) {
        const parts = [];
        for (const k of Object.keys(obj || {})) {
            const v = obj[k];
            parts.push(k + "=" + encodeURIComponent(v === null || v === undefined ? "" : String(v)));
        }
        return parts.join("&");
    }

    async function vivoPassportSafePost(pathStr, paramsObj, cookies) {
        const ts = Date.now();
        const full = Object.assign({}, paramsObj || {}, {
            countryCode: "CN",
            deviceType: "pc",
            timeStamp: ts,
            nounce: md5Hex(String(ts) + Math.floor(1000 * Math.random())),
            locale: "zh_CN",
            authcookie: 1,
            e: 3,
            msminv: "26060500",
        });
        const aesKeyStr = randomHex(16);
        const aesKey = new Uint8Array(utf8ToBytes(aesKeyStr));
        const aesIv = new Uint8Array(utf8ToBytes(VIVO_QR.aesIvStr));
        const encData = bytesToHexLower(aes128CbcEncrypt(new Uint8Array(utf8ToBytes(vivoEncodeParams(full))), aesKey, aesIv));
        const encKey = base64EncodeBytes(rsaPkcs1v15Encrypt(aesKey, getVivoQrRsaPub()));
        const body = vivoEncodeParams({ encData, encKey, encVer: "1_1_2" });
        const headers = {
            "Content-Type": "application/x-www-form-urlencoded",
            Origin: VIVO_QR.baseUrl,
            Referer: VIVO_QR.baseUrl + "/",
            "X-Requested-With": "XMLHttpRequest",
            "User-Agent": CHANNEL_COMMON.vivo.ua,
        };
        const ck = serializeCookies(cookies);
        if (ck) headers.Cookie = ck;
        const resp = await fetchDirect(VIVO_QR.baseUrl + pathStr, "POST", headers, body);
        const newCookies = mergeSetCookies(cookies, resp.headers);
        const raw = String(resp.body || "").trim();
        let data = {};
        if (raw.indexOf("enc:") === 0) {
            const dec = aes128CbcDecrypt(hexToBytes(raw.slice(4)), aesKey, aesIv);
            data = JSON.parse(bytesToUtf8(dec));
        } else if (raw.charAt(0) === "{") {
            data = JSON.parse(raw);
        }
        return { data, cookies: newCookies, statusCode: resp.statusCode };
    }

    async function startVivoQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "nearme_vivo");
        if (!cfg) return { ok: false, error: "当前游戏未配置 VIVO 渠道" };
        const res = await vivoPassportSafePost("/pass/QRCode/login/generateQRCode", { QRCodeScene: "pcLogin" }, {});
        const d = res && res.data;
        const webFallback = PANEL_PATH + "/start/nearme_vivo?game=" + encodeURIComponent(gid);
        if (!d || Number(d.code) !== 0 || !d.data || !d.data.scanCodeNum) {
            const msg = (d && d.msg) ? String(d.msg) : ("code=" + (d && d.code));
            return { ok: false, error: "VIVO 二维码获取失败：" + msg, webUrl: webFallback, webLabel: "网页登录" };
        }
        const gs = getGameState(state, gid);
        gs.pendingQr.nearme_vivo = {
            scanCodeNum: String(d.data.scanCodeNum),
            stage: "scan",
            cookies: res.cookies || {},
            nickName: "",
            openId: "",
            createdAt: Date.now(),
        };
        saveState(state);
        return {
            ok: true,
            kind: "text",
            qrText: String(d.data.scanCodeNum),
            webUrl: webFallback,
            webLabel: "网页登录",
            tip: "请打开“设置”>“vivo账号”扫码登录",
        };
    }

    async function pollVivoQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "nearme_vivo");
        const gs = getGameState(state, gid);
        const p = gs.pendingQr.nearme_vivo;
        if (!cfg || !p || !p.scanCodeNum) return { status: "expired", msg: "请先生成二维码" };
        const sessId = "v:" + String(p.scanCodeNum);
        const lockToken = "V" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
        const saveNow = async (releaseLock) => {
            const snapP = JSON.parse(JSON.stringify(p));
            if (snapP.exchangingAt && !releaseLock) { snapP.exchangingAt = Date.now(); p.exchangingAt = snapP.exchangingAt; snapP.lockOwner = lockToken; p.lockOwner = lockToken; }
            const r = await __atomicQrMutate(state, gid, "nearme_vivo", sessId, (curP) => {
                for (const k of Object.keys(curP)) {
                    if (k === "exchangingAt" || k === "lockOwner") { if (!releaseLock) continue; }
                    if (!Object.prototype.hasOwnProperty.call(snapP, k)) delete curP[k];
                }
                Object.assign(curP, snapP);
                if (releaseLock) { delete curP.exchangingAt; delete curP.lockOwner; }
                return { saved: true };
            });
            return Boolean(r && r.ok);
        };
        const acquireLock = async () => {
            let busy = false;
            const acq = await __atomicQrMutate(state, gid, "nearme_vivo", sessId, (curP) => {
                if (curP.exchangingAt && Date.now() - Number(curP.exchangingAt) < 45000 && curP.lockOwner !== lockToken) {
                    busy = true;
                    return false;
                }
                curP.exchangingAt = Date.now();
                curP.lockOwner = lockToken;
                p.exchangingAt = curP.exchangingAt;
                p.lockOwner = lockToken;
                return { ok: true };
            });
            if (busy) return "busy";
            if (!acq || !acq.ok) return "stale";
            return "ok";
        };
        const dropSession = async (msg, codeTag) => {
            __markQrDeleted(state, gid, "nearme_vivo", sessId);
            if (gs.pendingQr.nearme_vivo && __qrSessId(gs.pendingQr.nearme_vivo) === sessId) delete gs.pendingQr.nearme_vivo;
            await __atomicQrMutate(state, gid, "nearme_vivo", sessId, (curP, latest) => {
                if (latest.games && latest.games[gid] && latest.games[gid].pendingQr) delete latest.games[gid].pendingQr.nearme_vivo;
                return { deleted: true };
            });
            return { status: "expired", msg, code: codeTag || "expired" };
        };

        if (p.stage !== "confirm" && p.stage !== "exchange") {
            let res = null;
            try {
                res = await vivoPassportSafePost("/pass/QRCode/login/checkQRCodeState", { scanCodeNum: p.scanCodeNum }, p.cookies || {});
            } catch (errS) {
                return { status: "pending", code: "retry", msg: "网络波动，正在重试查询 vivo 扫码状态…" };
            }
            const d = res && res.data;
            p.cookies = (res && res.cookies) || p.cookies || {};
            const code = d && d.code !== undefined ? Number(d.code) : -1;
            if (code === 15015) {
                if (res && res.cookies) { try { await saveNow(false); } catch (_) {} }
                return { status: "pending", msg: "等待扫码确认..." };
            }
            if (code === 15016) {
                return await dropSession("二维码已过期，请重新生成", "expired");
            }
            if (code === 0) {
                p.stage = "confirm";
                if (d.data && d.data.nickName) p.nickName = String(d.data.nickName);
                if (d.data && d.data.openid) p.openId = String(d.data.openid);
                await saveNow(false);
                return { status: "scanned", msg: "已扫码，请在手机上确认..." };
            }
            return { status: "pending", code: "retry", msg: "扫码状态同步中：" + ((d && d.msg) || ("code=" + code)) };
        }

        let holdsLock = false;
        if (p.stage !== "exchange") {
            const lk = await acquireLock();
            if (lk === "busy") return { status: "scanned", code: "retry", msg: "正在确认 vivo 登录状态，请稍候…" };
            if (lk !== "ok") return { status: "pending", code: "stale", msg: "扫码会话已刷新，请扫最新二维码…" };
            holdsLock = true;

            let cRes = null;
            try {
                cRes = await vivoPassportSafePost("/pass/QRCode/login/checkUserConfirm", {
                    scanCodeNum: p.scanCodeNum,
                    rememberMe: true,
                    clientId: "67",
                }, p.cookies || {});
            } catch (errC) {
                await saveNow(true);
                return { status: "scanned", code: "retry", msg: "网络波动，正在重试确认 vivo 登录状态…" };
            }
            const cd = cRes && cRes.data;
            let cookies = (cRes && cRes.cookies) || p.cookies || {};
            p.cookies = cookies;
            const cCode = cd && cd.code !== undefined ? Number(cd.code) : -1;
            if (cCode === 15021) {
                await saveNow(true);
                return { status: "scanned", msg: "已扫码，请在手机上确认..." };
            }
            if (cCode === 15016 || cCode === 15022) {
                return await dropSession(cCode === 15022 ? "已在手机端取消登录，请重新生成二维码" : "二维码已过期，请重新生成", cCode === 15022 ? "canceled" : "expired");
            }
            if (cCode !== 0) {
                p.confirmTries = (Number(p.confirmTries) || 0) + 1;
                if (p.confirmTries >= 3) {
                    p.stage = "exchange";
                    p.cookies = cookies;
                    await saveNow(false);
                } else {
                    await saveNow(true);
                    return { status: "scanned", code: "retry", msg: "确认状态同步中：" + ((cd && cd.msg) || ("code=" + cCode)) };
                }
            } else {
                p.stage = "exchange";
                p.cookies = cookies;
                if (cd && cd.data && cd.data.openid && !p.openId) p.openId = String(cd.data.openid);
                await saveNow(false);
            }
        }

        if (!holdsLock) {
            const lk2 = await acquireLock();
            if (lk2 === "busy") return { status: "pending", code: "busy", msg: "登录换票处理中，请稍候…" };
            if (lk2 !== "ok") return { status: "pending", code: "stale", msg: "扫码会话已刷新，请扫最新二维码…" };
            holdsLock = true;
            try {
                const latestSt = await loadState();
                const lg = latestSt && latestSt.games && latestSt.games[gid];
                const lp = lg && lg.pendingQr && lg.pendingQr.nearme_vivo;
                if (lp && String(lp.scanCodeNum) === String(p.scanCodeNum) && lp.stage === "exchange") {
                    for (const k of ["cookies", "openId", "confirmTries", "exFail", "stage"]) {
                        if (lp[k] !== undefined && (k !== "cookies" || Object.keys(p.cookies || {}).length === 0)) p[k] = lp[k];
                    }
                }
            } catch (_) {}
        }

        let cookies = p.cookies || {};
        let authOpenId = p.openId || "";
        const pullSubsOnce = async () => {
            let info = null;
            try { info = await vivoFetchSubAccounts(cfg, cookies); } catch (_) { info = { ok: false, cookies, code: "ERR", msg: "network" }; }
            if (info && info.cookies) cookies = info.cookies;
            if (!info || !info.ok || !Array.isArray(info.data && info.data.subAccounts) || info.data.subAccounts.length === 0) {
                try {
                    const ar = await fetchDirect(VIVO_QR.authUrl, "GET", {
                        Referer: VIVO_QR.baseUrl + "/",
                        "User-Agent": CHANNEL_COMMON.vivo.ua,
                        Cookie: serializeCookies(cookies),
                    });
                    cookies = mergeSetCookies(cookies, ar.headers);
                    const loc = getHeader(ar.headers, "Location");
                    if (loc && loc.indexOf("openid=") !== -1) {
                        const q = parseQuery(loc.split("?")[1] || "");
                        if (q.openid) authOpenId = String(q.openid);
                    }
                } catch (_) {}
                try {
                    info = await vivoFetchSubAccountsWithRetry(cfg, cookies);
                    if (info && info.cookies) cookies = info.cookies;
                } catch (_) { info = null; }
            }
            return info;
        };

        try {
            let info = await pullSubsOnce();
            p.cookies = cookies;
            if (!info || !info.ok || !Array.isArray(info.data && info.data.subAccounts) || info.data.subAccounts.length === 0) {
                p.exFail = (Number(p.exFail) || 0) + 1;
                await saveNow(true);
                return { status: "pending", code: "retry", msg: "正在拉取 vivo 小号列表（第" + p.exFail + "次自动重试）…" };
            }

            const subs = info.data.subAccounts.map((s) => ({
                subOpenId: String(s.subOpenId || ""),
                nickName: String(s.nickName || "默认帐号"),
            })).filter((s) => s.subOpenId);
            if (subs.length === 0) {
                p.exFail = (Number(p.exFail) || 0) + 1;
                await saveNow(true);
                return { status: "pending", code: "retry", msg: "正在同步可用 vivo 小号，自动重试中…" };
            }

            const openId = String(info.data.openId || authOpenId || p.openId || "");
            const prev = findChannelCredById(gs, "nearme_vivo", openId) || {};
            const chosen = subs.find((s) => s.subOpenId === prev.subOpenId) || subs[0];
            let useRes = { ok: false, openToken: "", cookies };
            try {
                useRes = await vivoUseSubAccount(cfg, cookies, chosen.subOpenId, (info && info.extraInfo) || "", (info && info.packageName) || "");
                if (!useRes || !useRes.ok || !useRes.openToken) {
                    await vivoSleep(300);
                    useRes = await vivoUseSubAccount(cfg, (useRes && useRes.cookies) || cookies, chosen.subOpenId, (info && info.extraInfo) || "", (info && info.packageName) || "");
                }
            } catch (_) { useRes = { ok: false, cookies }; }
            cookies = (useRes && useRes.cookies) || cookies;
            p.cookies = cookies;
            p.openId = openId;

            if (!useRes || !useRes.ok || !useRes.openToken) {
                p.exFail = (Number(p.exFail) || 0) + 1;
                await saveNow(true);
                return { status: "pending", code: "retry", msg: "正在获取登录令牌（第" + p.exFail + "次自动重试），无需重新扫码…" };
            }

            const cred = {
                openId,
                nick: String(info.data.nickName || p.nickName || "") + "-" + chosen.nickName,
                subOpenId: chosen.subOpenId,
                openToken: String(useRes.openToken),
                extraInfo: (info && info.extraInfo) || "",
                packageName: (info && info.packageName) || "",
                subAccounts: subs,
                cookies,
                updatedAt: Date.now(),
            };
            saveChannelCred(gs, "nearme_vivo", cred);
            gs.activeMode = "nearme_vivo";
            __markQrDeleted(state, gid, "nearme_vivo", sessId);
            if (gs.pendingQr.nearme_vivo && __qrSessId(gs.pendingQr.nearme_vivo) === sessId) delete gs.pendingQr.nearme_vivo;
            saveState(state);
            await __atomicQrMutate(state, gid, "nearme_vivo", sessId, (curP, latest) => {
                if (latest.games && latest.games[gid] && latest.games[gid].pendingQr) delete latest.games[gid].pendingQr.nearme_vivo;
                return { done: true };
            });
            if (typeof flushStateFile === "function") await flushStateFile();
            notify((game ? game.name : gid) + " VIVO 扫码登录成功", cred.nick, "共 " + subs.length + " 个小号，可在面板切换");
            return { status: "ok", nick: cred.nick };
        } catch (errE) {
            p.cookies = cookies;
            try { await saveNow(true); } catch (_) {}
            return { status: "pending", code: "retry", msg: "登录换票自动恢复中，请稍候…" };
        }
    }

    async function prepareVivoSession(state, gameId, forceRefresh) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "nearme_vivo");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "nearme_vivo");
        if (!cfg || !c || !c.subOpenId || !c.cookies) return null;
        const cred = Object.assign({}, c);
        let diag = "cached";
        if (forceRefresh) {
            try {
                const subRes = await vivoFetchSubAccounts(cfg, cred.cookies);
                if (subRes.cookies) cred.cookies = subRes.cookies;
                if (subRes.extraInfo) cred.extraInfo = subRes.extraInfo;
                if (subRes.packageName) cred.packageName = subRes.packageName;
                if (subRes.ok && Array.isArray(subRes.data && subRes.data.subAccounts) && subRes.data.subAccounts.length > 0) {
                    const subs = subRes.data.subAccounts.map((s) => ({
                        subOpenId: String(s.subOpenId || ""),
                        nickName: String(s.nickName || "默认帐号"),
                    })).filter((s) => s.subOpenId);
                    if (subs.length > 0) {
                        cred.subAccounts = subs;
                        const chosen = subs.find((s) => s.subOpenId === cred.subOpenId) || subs[0];
                        cred.subOpenId = chosen.subOpenId;
                        const baseNick = String(subRes.data.nickName || String(cred.nick || "").split("-")[0] || "");
                        cred.nick = (baseNick ? baseNick + "-" : "") + chosen.nickName;
                    }
                }
            } catch (_) {}
        }
        try {
            const useRes = await vivoUseSubAccount(cfg, cred.cookies, cred.subOpenId, cred.extraInfo || "", cred.packageName || "");
            if (useRes.ok && useRes.openToken) {
                cred.openToken = useRes.openToken;
                cred.cookies = useRes.cookies;
                cred.updatedAt = Date.now();
                saveChannelCred(gs, "nearme_vivo", cred);
                saveState(state);
                diag = "use_ok";
            }
        } catch (_) {}
        if (!cred.openToken) return null;

        return {
            channel: "nearme_vivo",
            sdkVersion: cfg.sdk_version,
            uid: String(cred.subOpenId),
            session: String(cred.openToken),
            escapeSlash: true,
            extraReq: {
                is_unisdk_guest: 0,
                get_access_token: "1",
                realname: JSON.stringify({ realname_type: 0, age: 22 }),
            },
            extraSeed: {
                realname: JSON.stringify({ realname_type: 0, age: 22 }),
            },
            diag,
        };
    }

    // ── Channel 5b: OPPO ──────────────────────────────────────

    let oppoRsqSeq = Math.floor(Date.now() / 1000) % 100000;

    function formatOppoDatePrefix() {
        const d = new Date();
        const p2 = (n) => (n < 10 ? "0" : "") + n;
        return String(d.getFullYear()).slice(-2) + p2(d.getMonth() + 1) + p2(d.getDate()) + p2(d.getHours());
    }

    function ensureOppoDevice(state, gameId, deviceIdOverride) {
        const gs = getGameState(state, gameId);
        const prev = isPlainObject(gs.devices.oppo) ? gs.devices.oppo : {};
        const guidUuid = (typeof prev.guidUuid === "string" && prev.guidUuid) ? prev.guidUuid : randomHex(32);
        const vaid = (typeof prev.vaid === "string" && /^\d{8}[0-9a-f]{32}$/.test(prev.vaid))
            ? prev.vaid
            : (formatOppoDatePrefix() + guidUuid.slice(0, 32));
        const udid = (typeof prev.udid === "string" && prev.udid) ? prev.udid : randomHex(32);
        const devId = (typeof deviceIdOverride === "string" && deviceIdOverride)
            ? deviceIdOverride
            : String(prev.deviceId || "");
        const changed = !prev.guidUuid || !prev.vaid || !prev.udid || devId !== String(prev.deviceId || "");
        const dev = {
            guidUuid,
            vaid,
            udid,
            deviceId: devId,
            guid: CHANNEL_COMMON.oppo.pkgHost + guidUuid,
        };
        if (changed) {
            gs.devices.oppo = { guidUuid, vaid, udid, deviceId: devId };
            saveState(state);
        }
        return dev;
    }

    function oppoBuildVipHeaders(dev) {
        const oc = CHANNEL_COMMON.oppo;
        const rawXDevice = { wd: 1600, ht: 900, devicetype: "Mobile" };
        const rawXApp = {
            ucVersion: 0,
            ucPackage: "",
            acVersion: 200202,
            acPackage: oc.pkgAccountSdk,
            payVersion: 0,
            appPackage: oc.pkgHost,
            deviceId: dev.deviceId,
            appVersion: oc.appVersion,
            instantVersion: "",
            hostPackage: oc.pkgHost,
            hostVersion: oc.appVersion,
            fromHT: "true",
            overseaClient: "false",
            foldMode: "",
        };
        const rawXContext = {
            country: "CN",
            maskRegion: "CN",
            timeZone: "Asia/Shanghai",
            locale: "zh_CN",
        };
        const rawXSdk = {
            sdkName: "UCBasic",
            sdkBuildTime: "2024-01-16 14:58:22",
            sdkVersionName: "2.0.8",
            headerRevisedVersion: 1,
        };
        const rawXSys = {
            romVersion: "0",
            osVersion: "12.0.0",
            androidVersion: "31",
            osVersionCode: "31",
            osBuildTime: 1752315442000,
            uid: "0",
            utype: "P",
            betaEnv: false,
            rpname: "dipper",
            rotaver: "0",
            guid: dev.guid,
        };
        const rawXSystem = {
            uid: "0",
            usn: "",
            utype: "P",
            rpname: "dipper",
            rotaver: "0",
        };
        const rawXDeviceInfo = {
            model: "MI",
            ht: 900,
            wd: 1600,
            brand: "Xiaomi",
            hardwareType: "Mobile",
            nfc: false,
            lsd: false,
        };
        const emptySec = JSON.stringify({
            imei: "",
            imei1: "",
            mac: "",
            serialNum: "",
            serial: "",
            wifissid: "",
            hasPermission: false,
            deviceName: "",
            marketName: "",
        });
        return {
            "Ext-App": "/" + oc.appVersionStr + "/" + oc.pkgHost,
            "Ext-Instant-Version": "",
            "Ext-Mobile": "//" + dev.deviceId + "/1/CN",
            "Ext-System": "MI/12.0.0/2/Xiaomi//CHINA+MOBILE/200202/",
            "X-APP": quoteStrict(JSON.stringify(rawXApp)),
            "X-BIZ-PACKAGE": oc.pkgHost,
            "X-BIZ-VERSION": "2.1.27_efe796d_250819_outgoing_dom",
            "X-BusinessSystem": "other",
            "X-Client-Country": "CN",
            "X-Client-Device": dev.deviceId,
            "X-Client-GUID": dev.guid,
            "X-Client-HTOSVersion": "0",
            "X-Client-Locale": "zh_CN",
            "X-Client-Timezone": "Asia/Shanghai",
            "X-Client-package": oc.pkgAccountSdk,
            "X-Context": quoteStrict(JSON.stringify(rawXContext)),
            "X-Device": base64EncodeUtf8(JSON.stringify(rawXDevice)),
            "X-Device-Info": quoteStrict(JSON.stringify(rawXDeviceInfo)),
            "X-From-HT": "true",
            "X-Op-Upgrade": "true",
            "X-SDK": quoteStrict(JSON.stringify(rawXSdk)),
            "X-SDK-TYPE": "open",
            "X-SDK-VERSION": "2.2.2",
            "X-Safety": emptySec,
            "X-Security": emptySec,
            "X-Sys": quoteStrict(JSON.stringify(rawXSys)),
            "X-Sys-TalkBackState": "false",
            "X-System": base64EncodeUtf8(JSON.stringify(rawXSystem)),
            "accept-language": "zh-CN",
        };
    }

    function oppoBuildEnvParamMinimal() {
        const nowMs = Date.now();
        const upMs = Math.floor(Math.random() * 7200000) + 600000;
        const payload = {
            SysInfo: {
                osVersion: "V10.0.11.0",
                romVersion: "V417IR release-keys",
                apiVersion: 31,
                secVersion: "2018-10-01",
                bootloaderVersion: "unknown",
                usbStatus: false,
                curTime: nowMs,
                upTime: upMs,
                activeTime: upMs,
            },
            DevInfo: {
                buildID: "1.0.0.0",
                model: "MI",
                product: "dipper",
                brand: "Xiaomi",
                hwName: "Xiaomi",
                platform: "phone",
            },
            NetInfo: {
                networkType: "",
                cellIP: "",
                isVpn: false,
                vpnIP: "",
            },
            EnvInfo: {
                isRoot: false,
                isVirtual: false,
                vmApp: "",
                hookFrame: false,
                hookMethods: false,
                isFileExist: false,
                OSisDebuggable: false,
                roSecure: 1,
            },
            HardInfo: {
                screenSize: "1600,900",
                screenDpi: 240,
                cpuID: "fp asimd aes pmull sha1 sha2 crc32 atomics,ARMv8 processor rev 1 (aarch64),8,placeholder,null",
                cpuType: "arm64-v8a,armeabi-v7a,armeabi",
                btName: "NOP",
                btMac: null,
            },
            OtherInfo: {
                batteryStatus: "charging",
                batteryPresent: true,
                batteryHealth: 2,
                sdkVersion: "1.1.0",
            },
        };
        return quoteStrict(JSON.stringify(payload));
    }

    function oppoBuildEnvInfoPkg(deviceId) {
        const oc = CHANNEL_COMMON.oppo;
        return JSON.stringify({
            appId: oc.appId,
            deviceId: String(deviceId || ""),
            envParam: oppoBuildEnvParamMinimal(),
            pkgName: oc.pkgAccountSdk,
            pkgNameSign: oc.pkgNameSign,
        });
    }

    function oppoJavaValueToString(value) {
        if (value === null || value === undefined) return "null";
        if (typeof value === "boolean") return value ? "true" : "false";
        if (Array.isArray(value)) return "[" + value.map(oppoJavaValueToString).join(", ") + "]";
        if (isPlainObject(value)) {
            const keys = Object.keys(value).sort();
            return "{" + keys.map((k) => oppoJavaValueToString(k) + "=" + oppoJavaValueToString(value[k])).join(", ") + "}";
        }
        return String(value);
    }

    function oppoSignOpenAccount(fields) {
        const parts = [];
        for (const name of Object.keys(fields || {})) {
            const value = fields[name];
            if (name === "sign" || value === null || value === undefined) continue;
            if (typeof value === "string" && !value.trim()) continue;
            if (Array.isArray(value) && value.length === 0) continue;
            if (isPlainObject(value) && Object.keys(value).length === 0) continue;
            parts.push(name + "=" + oppoJavaValueToString(value) + "&");
        }
        parts.sort((a, b) => {
            const al = a.toLowerCase();
            const bl = b.toLowerCase();
            return al < bl ? -1 : al > bl ? 1 : 0;
        });
        const src = parts.join("");
        const withKey = (!src || src.endsWith("&"))
            ? (src + "key=" + CHANNEL_COMMON.oppo.bizkSecret)
            : (src + "&key=" + CHANNEL_COMMON.oppo.bizkSecret);
        return md5Hex(withKey);
    }

    async function oppoPostOpenAccount(baseUrl, pathStr, dev, payloadFields, extraHeaders) {
        const headers = oppoBuildVipHeaders(dev);
        headers.is_open_account = "true";
        headers.Accept = "application/json";
        headers["X-Protocol-Ver"] = "3.0";
        headers["X-Protocol-Version"] = "3.0";
        headers["Content-Type"] = "application/json; charset=UTF-8";
        for (const drop of ["X-Key", "X-I-V", "X-Security", "X-Safety", "X-Protocol", "X-Session-Ticket"]) {
            delete headers[drop];
        }
        if (isPlainObject(extraHeaders)) Object.assign(headers, extraHeaders);
        const url = baseUrl.replace(/\/+$/, "") + "/" + pathStr.replace(/^\/+/, "");
        const resp = await fetchDirect(url, "POST", headers, JSON.stringify(payloadFields));
        try { return JSON.parse(resp.body || "{}"); } catch (_) { return {}; }
    }

    async function oppoBuildVerifyUrl(dev, param) {
        const oc = CHANNEL_COMMON.oppo;
        const p = isPlainObject(param) ? param : {};
        const fields = {
            mspBizK: String(p.bizk || ""),
            mspBizSec: String(p.bizs || ""),
            appId: String(p.appId || "") || "3574817",
            ssoId: "",
            businessId: String(p.businessId || ""),
            deviceId: "",
            userToken: "",
            processToken: String(p.processToken || ""),
            captchaCode: "",
            envParam: oppoBuildEnvParamMinimal(),
            isBiometricClear: true,
            isLockScreenClear: false,
            validateSdkVersion: "2.2.1",
            duid: dev.guid,
            source: "app",
            bizk: oc.bizk,
            timestamp: Date.now(),
        };
        fields.sign = oppoSignOpenAccount(fields);
        const resp = await oppoPostOpenAccount(oc.authVerifyBase, "api/v2/business/authentication/auth", dev, fields, {
            "X-Sys-TalkBackState": "false",
            "X-BusinessSystem": "other",
            "X-Client-package": oc.pkgHost,
            "Ext-Mobile": "///1/CN",
            "X-Client-DUID": dev.guid,
        });
        const data = isPlainObject(resp.data) ? resp.data : (isPlainObject(resp.result) ? resp.result : {});
        const verifyUrl = String(data.verificationUrl || "");
        if (!verifyUrl) throw new Error("OPPO 获取安全校验页地址失败");
        return verifyUrl;
    }

    async function oppoAuthorizeOpenAccount(dev, idToken) {
        const oc = CHANNEL_COMMON.oppo;
        const fields = {
            bizk: oc.bizk,
            timestamp: Date.now(),
            envInfo: oppoBuildEnvInfoPkg(dev.deviceId),
            accountIdToken: String(idToken),
            bizAppKey: oc.bizAppKey,
        };
        fields.sign = oppoSignOpenAccount(fields);
        return oppoPostOpenAccount(oc.openAccountBase, "api/authorize", dev, fields);
    }

    async function oppoRefreshOpenAccount(dev, loginResp) {
        const oc = CHANNEL_COMMON.oppo;
        const accountToken = isPlainObject(loginResp.accountToken) ? loginResp.accountToken : {};
        const secMap = isPlainObject(loginResp.secondaryTokenMap) ? loginResp.secondaryTokenMap : null;
        const hostSec = secMap && secMap[oc.pkgHost] ? String(secMap[oc.pkgHost]) : "";
        const pkgSignMap = hostSec ? { [oc.pkgHost]: hostSec } : null;
        const fields = {
            bizk: oc.bizk,
            timestamp: Date.now(),
            refreshToken: String(accountToken.refreshToken || ""),
            ssoid: String(loginResp.ssoid || ""),
            primaryToken: String(loginResp.primaryToken || ""),
            packageSignMap: pkgSignMap,
            refreshTicket: String(loginResp.refreshTicket || ""),
            envInfo: oppoBuildEnvInfoPkg(dev.deviceId),
            accessToken: String(accountToken.accessToken || ""),
        };
        fields.sign = oppoSignOpenAccount(fields);
        return oppoPostOpenAccount(oc.openAccountBase, "api/token/refresh", dev, fields);
    }

    function oppoPickSecondaryToken(cred) {
        const oc = CHANNEL_COMMON.oppo;
        const lr = isPlainObject(cred && cred.loginResp) ? cred.loginResp : null;
        const sec1 = lr && isPlainObject(lr.secondaryTokenMap) ? lr.secondaryTokenMap : null;
        const sec2 = isPlainObject(cred && cred.secondaryTokenMap) ? cred.secondaryTokenMap : null;
        if (sec1 && sec1[oc.pkgHost]) return String(sec1[oc.pkgHost]);
        if (sec2 && sec2[oc.pkgHost]) return String(sec2[oc.pkgHost]);
        for (const m of [sec1, sec2]) {
            if (!m) continue;
            const keys = Object.keys(m);
            if (keys.length === 1 && m[keys[0]]) return String(m[keys[0]]);
        }
        return "";
    }

    function oppoBuildGameSdkHeaders(pathStr, queryStr, fullUrl, dev, sdkVer) {
        const oc = CHANNEL_COMMON.oppo;
        const ua = quoteStrict("Xiaomi/M2102K1AC/32/12/unknown/" + sdkVer + "/2401/" + sdkVer);
        const ocs = quoteStrict("Xiaomi/M2102K1AC/32/12/unknown/" + sdkVer + "/unknown/" + sdkVer);
        const tMs = String(Date.now());
        const deviceIdHdr = "///" + dev.vaid;
        const prefix = oc.sign2Oak + oc.sign2Salt + ocs + tMs + deviceIdHdr + pathStr + queryStr;
        const sign = md5Hex(prefix + String(prefix.length) + oc.rsaBlobStoreNew);
        oppoRsqSeq += 1;
        return {
            Accept: "application/json; charset=UTF-8",
            "User-Agent": ua,
            t: tMs,
            id: deviceIdHdr,
            udid: dev.udid,
            oaid: "",
            vaid: dev.vaid,
            MkMixId: "",
            ocs,
            ch: "2401",
            oak: oc.sign2Oak,
            locale: "-;cn",
            rom: "unknown",
            pid: "1001",
            country: "CN",
            sdkversion: String(sdkVer),
            sdkType: "0",
            net: "wifi",
            sign,
            appversion: "2.0.15",
            appid: "OPPO#1001#CN",
            ouidStatus: "false",
            clientTime: tMs,
            ct: tMs,
            h: "900",
            w: "1600",
            rsq: String(oppoRsqSeq),
            extOriginalUrl: fullUrl,
        };
    }

    async function oppoCallGameSdkLogin(pkgName, secondaryToken, dev, sdkVer) {
        const pathStr = "/gamesdk/v2/user/login";
        const queryStr = encodeForm({ adId: "", pkgName, token: secondaryToken });
        const fullUrl = CHANNEL_COMMON.oppo.gameSdkBase + pathStr + "?" + queryStr;
        const resp = await fetchDirect(fullUrl, "GET", oppoBuildGameSdkHeaders(pathStr, queryStr, fullUrl, dev, sdkVer));
        if (Number(resp.statusCode) !== 200) throw new Error("OPPO GameSDK user/login HTTP " + resp.statusCode);
        const j = JSON.parse(resp.body || "{}");
        const userDto = isPlainObject(j.userDto) ? j.userDto : (isPlainObject(j.user_dto) ? j.user_dto : {});
        const rawAccounts = Array.isArray(j.gameAccounts) ? j.gameAccounts : (Array.isArray(j.game_accounts) ? j.game_accounts : []);
        return {
            code: String(j.code !== undefined && j.code !== null ? j.code : ""),
            msg: String(j.msg || ""),
            ticket: String(j.ticket || ""),
            userName: String(userDto.userName || userDto.user_name || ""),
            age: Number(userDto.age || 0) || 0,
            fallbackAccounts: rawAccounts.map((a) => ({
                accountId: String(a.id || a.accountId || ""),
                accountName: String(a.accountName || a.account_name || ""),
                roleName: "",
                loginTime: 0,
            })).filter((a) => a.accountId),
        };
    }

    async function oppoCallGameSdkLatestRole(pkgName, secondaryToken, dev, sdkVer) {
        const pathStr = "/gamesdk/v2/user/account-latest-role";
        const queryStr = encodeForm({ pkgName, token: secondaryToken });
        const fullUrl = CHANNEL_COMMON.oppo.gameSdkBase + pathStr + "?" + queryStr;
        const resp = await fetchDirect(fullUrl, "GET", oppoBuildGameSdkHeaders(pathStr, queryStr, fullUrl, dev, sdkVer));
        if (Number(resp.statusCode) !== 200) throw new Error("OPPO GameSDK latest-role HTTP " + resp.statusCode);
        const j = JSON.parse(resp.body || "{}");
        const rawList = Array.isArray(j.accountMsgDtoList) ? j.accountMsgDtoList : (Array.isArray(j.account_msg_dto_list) ? j.account_msg_dto_list : []);
        const accounts = rawList.map((a) => ({
            accountId: String(a.accountId || a.account_id || a.id || ""),
            accountName: String(a.accountName || a.account_name || ""),
            roleName: String(a.roleName || a.role_name || ""),
            loginTime: Number(a.loginTime || a.login_time || 0) || 0,
        })).filter((a) => a.accountId);
        return {
            code: String(j.code !== undefined && j.code !== null ? j.code : ""),
            msg: String(j.msg || ""),
            accounts,
        };
    }

    function oppoFormatRoleAccounts(accounts) {
        const arr = [];
        const map = {};
        const usedLabels = {};
        let guIndex = 0;
        for (const a of accounts || []) {
            let base = "";
            if (a.accountName && a.accountName.indexOf("GU") === 0) {
                guIndex += 1;
                base = a.roleName ? ("默认账号" + guIndex + " (" + a.roleName + ")") : ("默认账号" + guIndex);
            } else if (a.accountName) {
                base = a.accountName;
            } else if (a.roleName) {
                base = a.roleName;
            } else {
                base = a.accountId;
            }
            const label = usedLabels[base] ? (base + " (" + a.accountId + ")") : base;
            usedLabels[label] = 1;
            map[a.accountId] = label;
            arr.push({ subOpenId: a.accountId, nickName: label });
        }
        return { subAccounts: arr, labelMap: map };
    }

    function oppoBuildInjectScript(dev, gameId) {
        const oc = CHANNEL_COMMON.oppo;
        const ok = (data) => ({ code: 0, msg: "success!", data });
        const methodResults = {
            "accountExternalSdk.getSDKConfig": ok({
                bizk: oc.bizk,
                brand: "other",
                business: oc.pkgHost,
                country: "CN",
                envInfo: JSON.stringify({
                    appId: oc.appId,
                    deviceId: dev.deviceId,
                    envParam: "",
                    pkgName: oc.pkgAccountSdk,
                    pkgNameSign: oc.pkgNameSign,
                }),
            }),
            "vip.getClientContext": ok({
                ColorOsVersion: "0",
                GUID: dev.guid,
                appVersion: 0,
                buzRegion: "",
                deviceId: dev.guid,
                deviceRegion: "CN",
                fromPackageName: oc.pkgHost,
                isHTExp: false,
                language: "zh",
                languageTag: "zh-CN",
                locale: "zh_CN",
                model: "MI",
                openId: dev.guid,
                packagename: oc.pkgHost,
                payApkVersionCode: 0,
                romBuildDisplay: "V417IR release-keys",
                timeZone: "Asia/Shanghai",
            }),
            "account.getCurrentDomain": ok({ domain: oc.openAccountBase }),
            "vip.reportWebLog": ok({}),
            "vip.setClientTitle": ok({}),
            "accountExternalSdk.getSupportThirdLoginTypes": ok({ loginTypes: "[]" }),
            "accountExternalSdk.isOpLogin": { code: 5999, msg: "handleJsApi failed! exception", data: {} },
            "account.getClientHeader": { code: 1, msg: "unsupported operation!", data: {} },
            "vip.setTitle": { code: 1, msg: "unsupported operation!", data: {} },
            "vip.getToken": ok({
                accountName: "",
                classifyByAge: "",
                country: "",
                ssoid: "",
                ssoid_s: "",
                token: "",
                token_s: "",
            }),
            "vip.getHeaderJson": ok(oppoBuildVipHeaders(dev)),
        };
        const safeJson = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
        return "(function(){" +
            "if(window.__neteaseOppoBridge)return;window.__neteaseOppoBridge=1;" +
            "var UA=" + safeJson(oc.webviewUa) + ";" +
            "try{Object.defineProperty(Navigator.prototype,'userAgent',{get:function(){return UA;},configurable:true});}catch(e){try{Object.defineProperty(navigator,'userAgent',{get:function(){return UA;},configurable:true});}catch(e2){}}" +
            "var RES=" + safeJson(methodResults) + ";" +
            "var PANEL=" + safeJson(PANEL_BASE + "?game=" + encodeURIComponent(gameId)) + ";" +
            "var isTop=(window===window.top);" +
            "var obsCb=null,execCb=null,execBiz='',submitting=false,ov=null;" +
            "function sendCb(cb,obj){if(cb===undefined||cb===null||cb===''||cb==='null'||cb==='undefined')return;var s=JSON.stringify(obj);setTimeout(function(){try{if(window.HeytapJsApi&&typeof window.HeytapJsApi.callback==='function')window.HeytapJsApi.callback(String(cb),s);}catch(e){}},0);}" +
            "function toast(msg){if(!msg)return;try{var d=document.createElement('div');d.textContent=msg;d.style.cssText='position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#111827;color:#fff;padding:8px 14px;border-radius:999px;font-size:13px;z-index:2147483647;max-width:85vw;text-align:center;';document.body.appendChild(d);setTimeout(function(){if(d.parentNode)d.parentNode.removeChild(d);},3000);}catch(e){}}" +
            "function closeOv(doRefresh){if(ov&&ov.parentNode)ov.parentNode.removeChild(ov);ov=null;if(doRefresh){try{if(typeof window.onRefresh==='function')window.onRefresh();}catch(e){}}}" +
            "function openOv(url,title){closeOv(false);var w=document.createElement('div');w.style.cssText='position:fixed;inset:0;z-index:2147483646;background:#fff;display:flex;flex-direction:column;';" +
            "var bar=document.createElement('div');bar.style.cssText='height:44px;background:#1d4ed8;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-size:14px;font-family:-apple-system,sans-serif;';" +
            "var sp=document.createElement('span');sp.textContent=title||'OPPO 安全校验';" +
            "var bt=document.createElement('button');bt.textContent='返回';bt.style.cssText='background:rgba(255,255,255,.2);color:#fff;border:0;border-radius:6px;padding:5px 10px;font-size:13px;';" +
            "bt.onclick=function(){if(obsCb){var c=obsCb;obsCb=null;sendCb(c,{code:0,msg:'success!',data:{}});closeOv(false);}else{closeOv(true);}};" +
            "var fr=document.createElement('iframe');fr.src=url;fr.style.cssText='flex:1;width:100%;border:0;';" +
            "bar.appendChild(sp);bar.appendChild(bt);w.appendChild(bar);w.appendChild(fr);document.body.appendChild(w);ov=w;}" +
            "function finishLogin(loginResp){if(submitting)return;submitting=true;toast('正在保存 OPPO 账号与角色...');" +
            "fetch('/__oppo_bridge/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({loginResp:loginResp})})" +
            ".then(function(r){return r.json();}).then(function(d){if(d&&d.ok){location.replace(d.redirectUrl||PANEL);}else{submitting=false;toast((d&&d.error)||'OPPO 登录保存失败');}})" +
            ".catch(function(e){submitting=false;toast('请求异常：'+e);});}" +
            "if(isTop){window.addEventListener('message',function(ev){var d=ev&&ev.data;if(!d||!d.__oppoPopupFinish)return;var p=d.param||{};" +
            "if(obsCb){var c=obsCb;obsCb=null;sendCb(c,{code:0,msg:'success!',data:p});closeOv(false);return;}" +
            "var tk=p&&p.data&&p.data.ticket;if(String(p.code)==='200'&&tk&&execCb){var ec=execCb,eb=execBiz;execCb=null;execBiz='';sendCb(ec,{code:0,msg:'success!',data:{businessId:eb,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk}});closeOv(true);return;}" +
            "var op=p&&p.data&&p.data.operate;if(op&&op.operateType==='loginVerify'&&op.operateSuccess&&p.data&&p.data.needResult){closeOv(true);}});}" +
            "window.HeytapNativeApi={getNavBarType:function(){return 0;},invoke:function(method,paramStr,cb){" +
            "var p={};try{if(typeof paramStr==='string'&&paramStr)p=JSON.parse(paramStr);else if(paramStr&&typeof paramStr==='object')p=paramStr;}catch(e){}" +
            "if(method==='vip.makeToast'){toast(p.content||'');sendCb(cb,{code:0,msg:'success!',data:{}});return true;}" +
            "if(method==='vip.openAndObserveWebview'){if(!p.content){sendCb(cb,{code:5999,msg:'content is empty',data:{}});return true;}obsCb=cb;openOv(p.content,'OPPO 验证');return true;}" +
            "if(method==='account.CallMethodExecutor'){execCb=cb;execBiz=String(p.businessId||'');toast('正在拉起安全校验...');" +
            "fetch('/__oppo_bridge/auth_verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)})" +
            ".then(function(r){return r.json();}).then(function(d){if(d&&d.ok&&d.verifyUrl)openOv(d.verifyUrl,'OPPO 安全校验');else toast((d&&d.error)||'安全校验初始化失败');})" +
            ".catch(function(e){toast('安全校验异常：'+e);});return true;}" +
            "if(method==='vip.onFinish'&&!isTop){try{window.top.postMessage({__oppoPopupFinish:true,param:p},'*');}catch(e){}return true;}" +
            "if((method==='vip.onFinish'||method==='accountExternalSdk.setToken')&&isTop){var lr=p.loginResp||p;if(lr&&lr.accountToken&&lr.accountToken.idToken){finishLogin(lr);}sendCb(cb,{code:0,msg:'success!',data:{}});return true;}" +
            "sendCb(cb,RES[method]||{code:-1,msg:'unknown method',data:{}});return true;}};" +
            "})();";
    }

    function oppoInjectHtml(html, dev, gameId) {
        const scriptTag = "<script>" + oppoBuildInjectScript(dev, gameId) + "</script>";
        if (/<head(?:\s[^>]*)?>/i.test(html)) {
            return html.replace(/<head(?:\s[^>]*)?>/i, (m) => m + scriptTag);
        }
        return scriptTag + html;
    }

    function isOppoWebActive(state, url) {
        if (/^https:\/\/muc\.heytap\.com\/account-external-sdk\/login(?:[?#]|$)/i.test(url)) return true;
        const po = state && state.pendingOppoWeb;
        return Boolean(isPlainObject(po) && Date.now() - Number(po.createdAt || 0) < 600000);
    }

    async function completeOppoWebLogin(state, gameId, loginResp) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "oppo");
        if (!cfg || !cfg.package_name) throw new Error("当前游戏未配置 OPPO 渠道");
        const oc = CHANNEL_COMMON.oppo;
        const parseObj = (v) => {
            if (isPlainObject(v)) return Object.assign({}, v);
            if (typeof v === "string") { try { const pj = JSON.parse(v); if (isPlainObject(pj)) return Object.assign({}, pj); } catch (_) {} }
            return null;
        };
        const mergeSecMap = (base, extra) => {
            const out = Object.assign({}, isPlainObject(base) ? base : {});
            if (isPlainObject(extra)) for (const k of Object.keys(extra)) { if (extra[k] && !out[k]) out[k] = String(extra[k]); }
            return out;
        };
        const withTimeout = (p, ms, tag) => Promise.race([
            p,
            new Promise((_, rej) => setTimeout(() => rej(new Error(tag + "_timeout")), ms)),
        ]);

        if (typeof loginResp === "string") loginResp = parseObj(loginResp);
        if (isPlainObject(loginResp) && isPlainObject(loginResp.loginResp)) loginResp = loginResp.loginResp;
        if (isPlainObject(loginResp) && isPlainObject(loginResp.data)) {
            const d0 = loginResp.data;
            if (!loginResp.ssoid && !loginResp.accountToken && !loginResp.secondaryTokenMap) loginResp = d0.loginResp && isPlainObject(d0.loginResp) ? d0.loginResp : d0;
        }
        if (!isPlainObject(loginResp)) throw new Error("OPPO 登录响应为空，请重新登录");

        const lr = Object.assign({}, loginResp);
        const at = parseObj(lr.accountToken || lr.account_token) || {};
        if (!at.idToken && lr.idToken) at.idToken = String(lr.idToken);
        if (!at.accessToken && lr.accessToken) at.accessToken = String(lr.accessToken);
        if (!at.refreshToken && lr.refreshToken) at.refreshToken = String(lr.refreshToken);
        lr.accountToken = at;
        if (!lr.ssoid && (lr.ssoId || lr.sso_id)) lr.ssoid = String(lr.ssoId || lr.sso_id);
        if (!lr.ssoid && at.ssoid) lr.ssoid = String(at.ssoid);
        const ssoid = String(lr.ssoid || "");
        if (!ssoid) throw new Error("OPPO 登录信息缺少账号标识，请重新登录");
        lr.ssoid = ssoid;

        let secMap = parseObj(lr.secondaryTokenMap) || {};
        if (!Object.keys(secMap).length && lr.secondaryTokenMap && typeof lr.secondaryTokenMap === "object") secMap = Object.assign({}, lr.secondaryTokenMap);
        const idToken = String(at.idToken || "");
        let dev = ensureOppoDevice(state, gid, String(lr.deviceId || ""));
        const gs = getGameState(state, gid);
        const prevCred = getChannelCred(gs, "oppo");
        const t0 = Date.now();

        const candidates = [];
        const pushTok = (t) => { const s = String(t || "").trim(); if (s && candidates.indexOf(s) < 0) candidates.push(s); };
        const collectTokens = () => {
            const authSec = isPlainObject(lr._authSecMap) ? lr._authSecMap : {};
            pushTok(secMap[oc.pkgHost]);
            pushTok(authSec[oc.pkgHost]);
            if (cfg.package_name) pushTok(secMap[cfg.package_name]);
            for (const k of Object.keys(secMap)) pushTok(secMap[k]);
            for (const k of Object.keys(authSec)) pushTok(authSec[k]);
        };

        if (idToken) {
            try {
                const authResp = await withTimeout(oppoAuthorizeOpenAccount(dev, idToken), 8500, "authorize");
                if (authResp && authResp.success === true && isPlainObject(authResp.data)) {
                    const ad = authResp.data;
                    lr._authSecMap = parseObj(ad.secondaryTokenMap) || {};
                    const rft = String(ad.refreshToken || ad.refresh_token || "");
                    if (rft && !at.refreshToken) at.refreshToken = rft;
                    const act = String(ad.accessToken || ad.access_token || "");
                    if (act && !at.accessToken) at.accessToken = act;
                    for (const k of ["primaryToken", "refreshTicket"]) if (ad[k] && !lr[k]) lr[k] = String(ad[k]);
                    const serverDevId = String(ad.deviceId || "");
                    if (serverDevId) { lr.deviceId = serverDevId; dev = ensureOppoDevice(state, gid, serverDevId); }
                }
            } catch (_) {}
        }
        collectTokens();

        if (!candidates.length && at.refreshToken) {
            try {
                const rf = await withTimeout(oppoRefreshOpenAccount(dev, lr), 7000, "refresh_init");
                if (rf && rf.success === true && isPlainObject(rf.data)) {
                    const rm = parseObj(rf.data.secondaryTokenMap);
                    if (rm) { secMap = mergeSecMap(secMap, rm); }
                    if (rf.data.refreshToken) at.refreshToken = String(rf.data.refreshToken);
                    if (rf.data.accessToken) at.accessToken = String(rf.data.accessToken);
                    if (rf.data.deviceId) { lr.deviceId = String(rf.data.deviceId); dev = ensureOppoDevice(state, gid, lr.deviceId); }
                    collectTokens();
                }
            } catch (_) {}
        }

        const sdkVer = parseInt(cfg.sdk_version, 10) || 6070105;
        const isOkTicket = (r) => Boolean(r && (!r.code || String(r.code) === "0" || String(r.code) === "200") && r.ticket);
        let loginRes = null;
        let okToken = "";
        let lastErrMsg = "";

        for (let i = 0; i < candidates.length && i < 3; i++) {
            if (i > 0 && Date.now() - t0 > 14000) break;
            const tok = candidates[i];
            let gLogin = null;
            try {
                gLogin = await withTimeout(oppoCallGameSdkLogin(cfg.package_name, tok, dev, sdkVer), 8500, "game_login");
            } catch (eG) {
                lastErrMsg = String((eG && eG.message) || eG || "网络异常").slice(0, 40) || "网络异常";
                continue;
            }
            if (isOkTicket(gLogin)) {
                okToken = tok;
                loginRes = gLogin;
                break;
            }
            lastErrMsg = String((gLogin && gLogin.msg) || ("返回码 " + (gLogin && gLogin.code))) || "未返回票据";
        }

        if (!loginRes && at.refreshToken && Date.now() - t0 < 16000) {
            try {
                const r2 = await withTimeout(oppoRefreshOpenAccount(dev, lr), 6500, "refresh2");
                if (r2 && r2.success === true && isPlainObject(r2.data)) {
                    const d2 = r2.data;
                    const rm2 = parseObj(d2.secondaryTokenMap);
                    if (rm2) {
                        secMap = Object.assign({}, secMap, rm2);
                        lr._authSecMap = Object.assign({}, lr._authSecMap || {}, rm2);
                    }
                    if (d2.refreshToken) at.refreshToken = String(d2.refreshToken);
                    if (d2.accessToken) at.accessToken = String(d2.accessToken);
                    if (d2.deviceId) { lr.deviceId = String(d2.deviceId); dev = ensureOppoDevice(state, gid, lr.deviceId); }
                    const retryCands = [];
                    const pushR = (t) => { const s = String(t || "").trim(); if (s && retryCands.indexOf(s) < 0) retryCands.push(s); };
                    pushR(rm2 && rm2[oc.pkgHost]);
                    pushR(secMap[oc.pkgHost]);
                    if (cfg.package_name) pushR(secMap[cfg.package_name]);
                    for (const tok2 of retryCands) {
                        if (Date.now() - t0 > 21000) break;
                        try {
                            const g2 = await withTimeout(oppoCallGameSdkLogin(cfg.package_name, tok2, dev, sdkVer), 7500, "game_login2");
                            if (isOkTicket(g2)) { okToken = tok2; loginRes = g2; break; }
                            lastErrMsg = String((g2 && g2.msg) || lastErrMsg || "未返回票据");
                        } catch (eR) { lastErrMsg = String((eR && eR.message) || eR || "网络异常").slice(0, 40); }
                    }
                }
            } catch (_) {}
        }

        const savedAuthSecMap = isPlainObject(lr._authSecMap) ? lr._authSecMap : null;
        delete lr._authSecMap;
        if (!loginRes || !loginRes.ticket) {
            throw new Error("没能换取当前游戏的登录凭证" + (lastErrMsg ? "（" + lastErrMsg.slice(0, 24) + "）" : "") + "，请重新扫码或改用密码登录");
        }

        let roleRes = { accounts: [] };
        try {
            const rr = await withTimeout(oppoCallGameSdkLatestRole(cfg.package_name, okToken, dev, sdkVer), 5000, "role_list");
            if (isPlainObject(rr) && Array.isArray(rr.accounts)) roleRes = rr;
        } catch (_) {}
        let acctList = roleRes.accounts.length > 0 ? roleRes.accounts : (Array.isArray(loginRes.fallbackAccounts) ? loginRes.fallbackAccounts : []);
        const prevSsoid = prevCred ? String(prevCred.ssoid || (prevCred.loginResp && prevCred.loginResp.ssoid) || "") : "";
        if (acctList.length === 0 && prevCred && prevSsoid && prevSsoid === ssoid && Array.isArray(prevCred.subAccounts) && prevCred.subAccounts.length > 0) {
            acctList = prevCred.subAccounts.map((x, idx) => ({
                accountId: String((x && x.subOpenId) || ""),
                accountName: "",
                roleName: String((x && x.nickName) || ""),
                loginTime: Date.now() - idx,
            })).filter((x) => x.accountId);
        }
        if (acctList.length === 0) {
            throw new Error("已换到凭证但没查到游戏角色，请确认这个 OPPO 账号在当前游戏已创建角色");
        }

        const finalSecMap = mergeSecMap(savedAuthSecMap, secMap);
        finalSecMap[oc.pkgHost] = okToken;
        lr.secondaryTokenMap = finalSecMap;

        const cred = {
            loginResp: lr,
            ssoid,
            authorized: Boolean(idToken),
            updatedAt: Date.now(),
            secondaryTokenMap: Object.assign({}, finalSecMap),
        };
        const fmt = oppoFormatRoleAccounts(acctList);
        cred.subAccounts = fmt.subAccounts;
        const sorted = acctList.slice().sort((a, b) => (b.loginTime || 0) - (a.loginTime || 0));
        const preferred = prevCred && prevCred.chosenAccountId ? String(prevCred.chosenAccountId) : "";
        const best = (acctList.find((a) => a.accountId === preferred)) || sorted[0] || acctList[0];
        cred.chosenAccountId = best.accountId;
        cred.nick = fmt.labelMap[best.accountId] || loginRes.userName || lr.accountName || ssoid || best.accountId;

        saveChannelCred(gs, "oppo", cred);
        gs.activeMode = "oppo";
        state.panelGame = gid;
        state.pendingOppoWeb = null;
        saveState(state);
        notify((game ? game.name : gid) + " OPPO 登录成功", cred.nick, "已切换当前模式为 OPPO");
        return {
            ok: true,
            nick: cred.nick,
            redirectUrl: PANEL_BASE + "?game=" + encodeURIComponent(gid) + "&msg=oppo_ok",
        };
    }


    const OPPO_ID_V1 = {
        baseUrl: "https://id-cn.heytap.com",
        signKey: "4iAEb620alQ8s8c8ss8o0K8sS",
        signSecret: "80620774fE983aab1E8C564e3f213b62",
        acAppKey: "CuGsbe6HdAe6vDBHFew2Di",
        rsaPubSpki: "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDpgSW5VkZ6/xvh+wMXezrOokNdiupuvuMj4RVJy44byWDupl4H37z907A26RVdFzMeyLUQB4rsDIaXdxCODlljWW+/K96uF5MsDtOFUBw7VlOclIjcYTv/YDQEul8JoXoOuy1Yf3b5sbTpTuVTcl97tAuLJ8PoGe2K7N3B1eUQqQIDAQAB",
        sceneWeb: "7ZnczV5V9PmYBpMCKTiL",
        sceneAndroidSdk: "99m1eE15MAUPz7pEtMUw",
    };

    let _oppoIdRsaPub = null;
    function getOppoIdRsaPub() {
        if (!_oppoIdRsaPub) _oppoIdRsaPub = parseDerRsaSpki(OPPO_ID_V1.rsaPubSpki);
        return _oppoIdRsaPub;
    }

    function createOppoQrSessionCtx() {
        const pub = getOppoIdRsaPub();
        const aesKey = randomHex(16);
        const aesIv = randomHex(16);
        const encKey = base64EncodeBytes(rsaOaepSha1Encrypt(new Uint8Array(utf8ToBytes(aesKey)), pub));
        const encIv = base64EncodeBytes(rsaOaepSha1Encrypt(new Uint8Array(utf8ToBytes(aesIv)), pub));
        return {
            deviceId: randomHex(32),
            traceId: "LG_" + randomHex(32),
            aesKey,
            aesIv,
            encKey,
            encIv,
            createdAt: Date.now(),
        };
    }

    async function oppoIdentityV1Post(ctx, pathStr, bodyObj, extraHeaders) {
        const oc = CHANNEL_COMMON.oppo;
        const plain = JSON.stringify(bodyObj || {});
        const reqTime = String(Date.now());
        const rb = md5Hex(plain);
        const sigStr = "requestBody=" + rb + "&requestTime=" + reqTime + "&signAlgorithm=HMAC1_SK" + OPPO_ID_V1.signKey;
        const sign = hmacSha1Base64(OPPO_ID_V1.signSecret, sigStr);
        const keyBytes = new Uint8Array(utf8ToBytes(ctx.aesKey));
        const ivBytes = new Uint8Array(utf8ToBytes(ctx.aesIv));
        const encData = base64EncodeBytes(aes128CtrCrypt(new Uint8Array(utf8ToBytes(plain)), keyBytes, ivBytes));
        const payload = JSON.stringify(ctx.encKey + "." + ctx.encIv + "." + encData);
        const headers = Object.assign({
            "Content-Type": "application/json;charset=UTF-8",
            Accept: "application/json",
            "X-Envelope-Version": "V1",
            "X-Sign-Key": OPPO_ID_V1.signKey,
            "X-Sign": sign,
            "X-RequestTime": reqTime,
            "X-App-AcAppKey": OPPO_ID_V1.acAppKey,
            "X-App-DeviceId": ctx.deviceId,
            "X-App-FromHT": "true",
            "X-App-OverseaClient": "false",
            "X-App-TraceId": ctx.traceId,
            "X-Biz-AppKey": oc.bizAppKey,
            "X-Device-Brand": "OPPO",
            "X-Device-ClientType": "WEB",
            "X-Web-Client-Type": "pc",
            "X-Timezone": "GMT+8",
            "Accept-Language": "zh-CN",
        }, extraHeaders || {});
        const resp = await fetchDirect(OPPO_ID_V1.baseUrl + pathStr, "POST", headers, payload);
        const raw = String(resp.body || "").trim();
        if (!raw) throw new Error("OPPO 扫码接口空响应 HTTP " + resp.statusCode);
        if (raw.charAt(0) === "{") {
            return JSON.parse(raw);
        }
        const decBytes = aes128CtrCrypt(base64DecodeBytes(raw), keyBytes, ivBytes);
        return JSON.parse(bytesToUtf8(decBytes));
    }

    async function startOppoQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "oppo");
        if (!cfg) return { ok: false, error: "当前游戏未配置 OPPO 渠道" };
        const ctx = createOppoQrSessionCtx();
        const res = await oppoIdentityV1Post(ctx, "/identity/v1/authn/scan-code/generate-qrcode", { appId: "usercenter-web" });
        const d = res && res.data;
        const webFallback = PANEL_PATH + "/start/oppo?game=" + encodeURIComponent(gid);
        if (!res || Number(res.code) !== 200 || !d || !d.qid || !d.qrcodeUrl) {
            const msg = (res && res.error && res.error.message) || ("code=" + (res && res.code));
            return { ok: false, error: "OPPO 二维码获取失败：" + msg, webUrl: webFallback, webLabel: "网页登录" };
        }
        const gs = getGameState(state, gid);
        gs.pendingQr.oppo = Object.assign(ctx, { qid: String(d.qid) });
        saveState(state);
        return {
            ok: true,
            kind: "img",
            qrImg: String(d.qrcodeUrl),
            webUrl: webFallback,
            webLabel: "网页登录",
            tip: "请使用手机，进入“设置-账号”扫码登录",
        };
    }

    function oppoExtractErr(res, fallback) {
        const m = res && res.error && res.error.message;
        const c = res && res.code !== undefined ? String(res.code) : "";
        return (m ? String(m) : fallback) + (c ? " (code=" + c + ")" : "");
    }

    async function pollOppoQr(state, gameId, opts) {
        const oOpts = isPlainObject(opts) ? opts : {};
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "oppo");
        const gs = getGameState(state, gid);
        const p = gs.pendingQr.oppo;
        if (!cfg || !p || !p.qid || !p.aesKey) return { status: "expired", msg: "请先生成二维码" };
        const sessId = "q:" + String(p.qid);
        const lockToken = "L" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
        const saveNow = async (releaseLock) => {
            const snapP = JSON.parse(JSON.stringify(p));
            if (snapP.exchangingAt && !releaseLock) snapP.exchangingAt = Date.now();
            if (snapP.exchangingAt && !releaseLock) { p.exchangingAt = snapP.exchangingAt; p.lockOwner = lockToken; snapP.lockOwner = lockToken; }
            const r = await __atomicQrMutate(state, gid, "oppo", sessId, (curP) => {
                for (const k of Object.keys(curP)) {
                    if (k === "exchangingAt" || k === "lockOwner") { if (!releaseLock) continue; }
                    if (!Object.prototype.hasOwnProperty.call(snapP, k)) delete curP[k];
                }
                Object.assign(curP, snapP);
                if (releaseLock) { delete curP.exchangingAt; delete curP.lockOwner; }
                return { saved: true };
            });
            return Boolean(r && r.ok);
        };
        const dropSession = async (msg, codeTag) => {
            __markQrDeleted(state, gid, "oppo", sessId);
            if (gs.pendingQr.oppo && __qrSessId(gs.pendingQr.oppo) === sessId) delete gs.pendingQr.oppo;
            await __atomicQrMutate(state, gid, "oppo", sessId, (curP, latest) => {
                if (latest.games && latest.games[gid] && latest.games[gid].pendingQr) delete latest.games[gid].pendingQr.oppo;
                return { deleted: true };
            });
            return { status: "expired", msg, code: codeTag || "expired" };
        };

        let stRes = null;
        if (!p.loginRes) {
            try {
                stRes = await oppoIdentityV1Post(p, "/identity/v1/authn/scan-code/check-qrcode", { qid: p.qid });
            } catch (errQ) {
                return { status: "pending", code: "retry", msg: "网络波动，正在自动重试查询扫码状态…" };
            }
            if (!stRes || Number(stRes.code) !== 200 || !isPlainObject(stRes.data)) {
                return { status: "pending", code: "retry", msg: "扫码状态查询重试中：" + oppoExtractErr(stRes, "网络异常") };
            }
        }
        const st = stRes && stRes.data ? String(stRes.data.qrCodeStatus || "") : (p.loginRes ? "CONFIRMED" : "");

        if (!p.loginRes) {
            if (st === "INITIAL") {
                if (p.processToken || p.ticket) {
                    delete p.processToken;
                    delete p.ticket;
                    await saveNow(false);
                }
                return { status: "pending" };
            }
            if (st === "SCANNED") return { status: "scanned", msg: "已扫码，请在手机上确认登录..." };
            if (st === "EXPIRED" || st === "INVALID" || st === "CANCELED_LOGIN" || st === "CANCELED_AUTHORIZE") {
                const canceled = st.indexOf("CANCELED") === 0;
                return await dropSession(canceled ? "已取消扫码登录" : "二维码已过期，请重新生成", canceled ? "canceled" : "expired");
            }
            if (st !== "CONFIRMED") {
                return { status: "pending", code: "retry", msg: "等待扫码状态更新…" };
            }

        }

        let lockBusy = false;
        const snapLocalP = JSON.parse(JSON.stringify(p));
        const acq = await __atomicQrMutate(state, gid, "oppo", sessId, (curP) => {
            if (curP.exchangingAt && Date.now() - Number(curP.exchangingAt) < 45000 && curP.lockOwner !== lockToken) {
                lockBusy = true;
                return false;
            }
            for (const k of ["processToken", "ticket", "loginRes", "captchaRequired", "identifyRequired", "fromIdentify", "rjDone"]) {
                if (curP[k] !== undefined) snapLocalP[k] = curP[k];
            }
            for (const k of Object.keys(curP)) {
                if (!Object.prototype.hasOwnProperty.call(snapLocalP, k)) delete curP[k];
            }
            Object.assign(curP, snapLocalP);
            curP.exchangingAt = Date.now();
            curP.lockOwner = lockToken;
            for (const k of ["processToken", "ticket", "loginRes", "captchaRequired", "identifyRequired", "fromIdentify", "rjDone", "exchangingAt", "lockOwner"]) {
                if (curP[k] !== undefined) p[k] = curP[k];
            }
            return { ok: true };
        });
        if (lockBusy) return { status: "pending", code: "busy", msg: "登录处理中，请稍候…" };
        if (!acq || !acq.ok) return { status: "pending", code: "stale", msg: "二维码会话已刷新，请扫最新二维码…" };

        const oc = CHANNEL_COMMON.oppo;
        const sdkHeaders = {
            "X-Biz-AppId": oc.appId,
            "X-App-HostPackage": oc.pkgHost,
            "X-Biz-Package": oc.pkgHost,
            "X-Biz-Version": "2.1.27_efe796d_250819_outgoing_dom",
            "X-Sdk-Type": "open",
            "X-Sdk-Version": "2.2.2",
            "X-Protocol-Version": "3.0",
            "X-App": JSON.stringify({
                appPackage: oc.pkgHost,
                hostPackage: oc.pkgHost,
                appVersion: oc.appVersion,
                ucPackage: oc.pkgAccountSdk,
                fromHT: "true",
            }),
        };

        const DX_CAPTCHA_APP_ID = "4060aaa7cc8011b8664cb83cf655c3c0";
        const buildIdentifyUrl = (pt) => "https://id.heytap.com/identify-engine-web?sceneId=" + encodeURIComponent(OPPO_ID_V1.sceneWeb) + "&bizAppKey=" + encodeURIComponent("TZeSXfQXxrCyjhvARaVrmw") + "&region=CN&processToken=" + encodeURIComponent(String(pt || ""));
        const needCaptchaResp = (msg) => ({ status: "need_captcha", code: "need_captcha", captchaAppId: DX_CAPTCHA_APP_ID, msg: msg || "OPPO 需要完成滑块/点选人机验证，请在下方完成验证" });
        const needIdentifyResp = (pt) => ({ status: "need_identify", code: "need_identify", identifyUrl: buildIdentifyUrl(pt), processToken: String(pt || ""), msg: "OPPO 需要完成一次账号安全确认，请在下方官方窗口按提示操作（完成后自动登录）" });
        const isNeedCaptchaErr = (res) => {
            if (!res || Number(res.code) === 200) return false;
            const c = res.code !== undefined ? Number(res.code) : NaN;
            const m = String((res.error && res.error.message) || res.message || res.msg || "");
            return c === 101001 || /滑动验证码|滑块|人机验证|滑块验证/.test(m);
        };
        const doRedirectJudge = async () => {
            let rj = null;
            try {
                rj = await oppoIdentityV1Post(p, "/completion/v1/redirect-judge", {
                    reRegister: false,
                    processToken: p.processToken,
                    ticket: p.ticket,
                }, { "X-Validation-Method": "scan" });
            } catch (_) { rj = null; }
            return rj;
        };
        try {
            const optTicket = String(oOpts.identifyTicket || "").trim();
            if (optTicket) {
                if (!p.processToken) {
                    await saveNow(true);
                    return { status: "expired", code: "expired", msg: "登录会话已失效，请点击「刷新二维码」重新扫码" };
                }
                if (!p.ticket && !p.loginRes) {
                    p.ticket = optTicket;
                    p.fromIdentify = true;
                    delete p.identifyRequired;
                    p.valFails = 0;
                    p.loginFails = 0;
                }
                await saveNow(true);
                return { status: "pending", code: "resume", msg: "安全验证已完成，正在换取游戏登录凭据…" };
            }

            const optCaptcha = String(oOpts.captchaCode || "").trim();
            if (optCaptcha) {
                if (!p.loginRes && !p.processToken) {
                    let capRes = null;
                    try {
                        capRes = await oppoIdentityV1Post(p, "/identity/v1/authn/check", {
                            accountId: p.qid,
                            sceneId: OPPO_ID_V1.sceneWeb,
                            fromRegisterPage: false,
                            deviceToken: "{}",
                            captchaCode: optCaptcha,
                            captchaAppId: DX_CAPTCHA_APP_ID,
                        }, { "X-Validation-Method": "scan" });
                    } catch (_) { capRes = null; }
                    if (capRes && Number(capRes.code) === 200 && capRes.data && capRes.data.processToken) {
                        p.processToken = String(capRes.data.processToken);
                        p.checkFails = 0;
                        p.valFails = 0;
                        p.loginFails = 0;
                        delete p.captchaRequired;
                        await saveNow(true);
                        return { status: "pending", code: "resume", msg: "人机验证已通过，正在确认登录授权…" };
                    }
                    if (capRes && String(capRes.code) === "2310503") {
                        await saveNow(true);
                        return await dropSession("二维码已过期，请重新扫码", "expired");
                    }
                    p.captchaRequired = true;
                    await saveNow(true);
                    return needCaptchaResp("滑块验证未通过（" + oppoExtractErr(capRes, "网络波动或验证失效") + "），请重新完成下方滑块/点选");
                }
                await saveNow(true);
                return { status: "pending", code: "resume", msg: "正在继续确认登录授权…" };
            }

            if (!p.loginRes && !p.processToken && p.captchaRequired) {
                await saveNow(true);
                return needCaptchaResp("OPPO 需要完成滑块/点选人机验证，请在下方完成验证（无需重新扫码）");
            }
            if (!p.loginRes && p.identifyRequired && p.processToken && !p.ticket) {
                await saveNow(true);
                return needIdentifyResp(p.processToken);
            }

            if (!p.loginRes && !p.processToken) {
                let checkRes = null;
                try {
                    checkRes = await oppoIdentityV1Post(p, "/identity/v1/authn/check", {
                        accountId: p.qid,
                        sceneId: OPPO_ID_V1.sceneWeb,
                        fromRegisterPage: false,
                        deviceToken: "{}",
                        captchaAppId: DX_CAPTCHA_APP_ID,
                    }, { "X-Validation-Method": "scan" });
                } catch (_) { checkRes = null; }
                if (isNeedCaptchaErr(checkRes)) {
                    p.captchaRequired = true;
                    p.checkFails = 0;
                    await saveNow(true);
                    return needCaptchaResp("OPPO 触发了人机验证：请在下方拖动滑块（或按提示点选）完成验证，无需重新扫码");
                }
                if (!checkRes || Number(checkRes.code) !== 200 || !checkRes.data || !checkRes.data.processToken) {
                    try {
                        const retryRes = await oppoIdentityV1Post(p, "/identity/v1/authn/check", {
                            accountId: p.qid,
                            sceneId: OPPO_ID_V1.sceneAndroidSdk,
                            fromRegisterPage: false,
                            deviceToken: "{}",
                        }, Object.assign({ "X-Validation-Method": "scan" }, sdkHeaders));
                        if (retryRes && Number(retryRes.code) === 200 && retryRes.data && retryRes.data.processToken) {
                            checkRes = retryRes;
                        } else if (isNeedCaptchaErr(retryRes)) {
                            checkRes = retryRes;
                        }
                    } catch (_) {}
                }
                if (checkRes && Number(checkRes.code) === 200 && checkRes.data && checkRes.data.processToken) {
                    p.processToken = String(checkRes.data.processToken);
                    p.checkFails = 0;
                    p.valFails = 0;
                    await saveNow(false);
                } else {
                    p.checkFails = (Number(p.checkFails) || 0) + 1;
                    if (p.checkFails >= 4) {
                        await saveNow(true);
                        return { status: "error", code: "check_failed", msg: "扫码确认被 OPPO 拒绝：" + oppoExtractErr(checkRes, "多次确认未通过") + "，请点击「刷新二维码」重新扫码" };
                    }
                    await saveNow(true);
                    return { status: "pending", code: "retry", msg: "正在确认扫码授权，自动重试中（第" + p.checkFails + "次）…" };
                }
            }

            if (!p.loginRes && !p.ticket) {
                let valRes = null;
                try {
                    valRes = await oppoIdentityV1Post(p, "/identity/v1/authn/validate", {
                        validateParam: {},
                        processToken: p.processToken,
                    }, { "X-Validation-Method": "scan" });
                } catch (_) { valRes = null; }
                if (valRes && Number(valRes.code) === 200 && valRes.data && valRes.data.ticket) {
                    p.ticket = String(valRes.data.ticket);
                    p.valFails = 0;
                    p.loginFails = 0;
                    await saveNow(false);
                } else if (valRes && Number(valRes.code) === 200 && isPlainObject(valRes.data) && valRes.data.verificationUrl) {
                    p.identifyRequired = true;
                    p.valFails = 0;
                    await saveNow(true);
                    return needIdentifyResp(p.processToken);
                } else {
                    p.valFails = (Number(p.valFails) || 0) + 1;
                    if (p.valFails >= 2) {
                        delete p.processToken;
                        delete p.ticket;
                        p.valFails = 0;
                    }
                    await saveNow(true);
                    return { status: "pending", code: "retry", msg: "正在刷新授权凭证，自动恢复中…" };
                }
            }

            if (!p.loginRes) {
                if (p.fromIdentify && !p.rjDone && p.ticket && p.processToken) {
                    const rj = await doRedirectJudge();
                    if (!rj) {
                        await saveNow(true);
                        if ((Number(p.loginFails) || 0) > 6) {
                            return { status: "error", code: "rj_network", msg: "登录状态推进网络多次超时，请点击「刷新二维码」重试" };
                        }
                        return { status: "pending", code: "retry", msg: "安全验证已通过，正在推进登录流程（网络波动自动重试）…" };
                    }
                    if (Number(rj.code) !== 200) {
                        await saveNow(true);
                        return { status: "error", code: "rj_failed", msg: "OPPO 登录流程推进失败：" + oppoExtractErr(rj, "redirect-judge 未通过") + "，请点击「刷新二维码」重试" };
                    }
                    if (isPlainObject(rj.data) && (rj.data.completionUrl || rj.data.loginInterceptGuide)) {
                        await saveNow(true);
                        return { status: "error", code: "need_completion", msg: "该 OPPO 账号需先完成资料补全/迁移引导，请在手机官方登录页完成后再扫码，或改用「网页登录」" };
                    }
                    p.rjDone = true;
                    await saveNow(false);
                }
                const gamePkg = (cfg && cfg.package_name) ? String(cfg.package_name) : String(oc.pkgHost);
                const loginBody = {
                    packages: [gamePkg],
                    processToken: p.processToken,
                    ticket: p.ticket,
                };
                const loginSdkHeaders = {
                    "Accept": "application/json, text/plain, */*",
                    "X-Biz-AppKey": "TZeSXfQXxrCyjhvARaVrmw",
                    "X-Device-Brand": "HEYTAP",
                    "X-Biz-Package": gamePkg,
                    "X-Biz-Version": "2.1.27_efe796d_250819_outgoing_dom",
                    "X-Sdk-Type": "open",
                    "X-Sdk-Version": "2.2.2",
                    "X-Protocol-Version": "3.0",
                    "X-App": JSON.stringify({
                        appPackage: gamePkg,
                        hostPackage: gamePkg,
                        appVersion: 1,
                        ucPackage: oc.pkgAccountSdk || "com.oplus.account.open.sdk",
                        fromHT: "true",
                    }),
                };
                let loginRes = null;
                try {
                    loginRes = await oppoIdentityV1Post(p, "/identity/v1/authn/login", loginBody, loginSdkHeaders);
                } catch (_) { loginRes = null; }
                if (loginRes && Number(loginRes.code) === 100007 && !p.rjDone) {
                    const rj2 = await doRedirectJudge();
                    if (rj2 && Number(rj2.code) === 200 && !(isPlainObject(rj2.data) && (rj2.data.completionUrl || rj2.data.loginInterceptGuide))) {
                        p.rjDone = true;
                        try {
                            loginRes = await oppoIdentityV1Post(p, "/identity/v1/authn/login", loginBody, loginSdkHeaders);
                        } catch (_) { loginRes = null; }
                    }
                }
                if (loginRes && Number(loginRes.code) === 200 && isPlainObject(loginRes.data)
                    && loginRes.data.ssoid
                    && ((isPlainObject(loginRes.data.accountToken) && loginRes.data.accountToken.idToken)
                        || (isPlainObject(loginRes.data.secondaryTokenMap) && Object.keys(loginRes.data.secondaryTokenMap).length > 0))) {
                    p.loginRes = loginRes.data;
                    p.loginFails = 0;
                    await saveNow(false);
                } else {
                    p.loginFails = (Number(p.loginFails) || 0) + 1;
                    if (!loginRes) {
                        await saveNow(true);
                        if (p.loginFails > 6) {
                            return { status: "error", code: "login_network", msg: "登录换票网络多次超时，请点击「刷新二维码」重新扫码" };
                        }
                        return { status: "pending", code: "retry", msg: "登录换票网络波动，正在自动重试（第" + p.loginFails + "次）…" };
                    }
                    if (p.loginFails >= 3) {
                        await saveNow(true);
                        return { status: "error", code: "login_failed", msg: "OPPO 登录换票未通过：" + oppoExtractErr(loginRes, "未返回有效游戏凭据") + "，请点击「刷新二维码」重新扫码" };
                    }
                    if (!p.fromIdentify) {
                        delete p.ticket;
                    }
                    await saveNow(true);
                    return { status: "pending", code: "retry", msg: "登录换票重试中（第" + p.loginFails + "次），无需重新扫码…" };
                }
            }

            const lr = p.loginRes;
            try {
                const done = await completeOppoWebLogin(state, gid, lr);
                __markQrDeleted(state, gid, "oppo", sessId);
                if (gs.pendingQr.oppo && __qrSessId(gs.pendingQr.oppo) === sessId) delete gs.pendingQr.oppo;
                await __atomicQrMutate(state, gid, "oppo", sessId, (curP, latest) => {
                    if (latest.games && latest.games[gid] && latest.games[gid].pendingQr) delete latest.games[gid].pendingQr.oppo;
                    return { done: true };
                });
                return { status: "ok", nick: done && done.nick ? done.nick : (lr.ssoid || "") };
            } catch (errW) {
                p.webFails = (Number(p.webFails) || 0) + 1;
                const m = String((errW && errW.message) || errW || "换取游戏凭证失败");
                try { log("oppo_login_err", m); } catch (_) {}
                if (p.webFails >= 3) {
                    delete p.loginRes;
                    delete p.ticket;
                    delete p.processToken;
                    p.webFails = 0;
                    await saveNow(true);
                    return { status: "error", code: "oppo_session_failed", msg: "OPPO 渠道登录未完成：" + m.slice(0, 48) + "，请点击「刷新二维码」重新扫码" };
                }
                await saveNow(true);
                return { status: "pending", code: "retry", msg: "已确认扫码，正在换取游戏凭证（第" + p.webFails + "次）…" };
            }
        } catch (errAll) {
            try { await saveNow(true); } catch (_) {}
            return { status: "pending", code: "retry", msg: "登录流程自动恢复中，请稍候…" };
        }
    }

    async function prepareOppoSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "oppo");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "oppo");
        if (!cfg || !c || !isPlainObject(c.loginResp) || !cfg.package_name) return null;

        const oc = CHANNEL_COMMON.oppo;
        const parseObj = (v) => {
            if (isPlainObject(v)) return Object.assign({}, v);
            if (typeof v === "string") { try { const pj = JSON.parse(v); if (isPlainObject(pj)) return Object.assign({}, pj); } catch (_) {} }
            return null;
        };
        const withTimeout = (p, ms, tag) => Promise.race([
            p,
            new Promise((_, rej) => setTimeout(() => rej(new Error(tag + "_timeout")), ms)),
        ]);
        const t0 = Date.now();
        const cred = Object.assign({}, c);
        const loginResp = Object.assign({}, c.loginResp);
        loginResp.accountToken = parseObj(loginResp.accountToken) || {};
        cred.loginResp = loginResp;
        const sdkVer = parseInt(cfg.sdk_version, 10) || 6070105;
        let dev = ensureOppoDevice(state, gid, String(loginResp.deviceId || ""));

        const getTokens = () => {
            const out = [];
            const pushT = (t) => { const s = String(t || "").trim(); if (s && out.indexOf(s) < 0) out.push(s); };
            pushT(oppoPickSecondaryToken({ loginResp, secondaryTokenMap: cred.secondaryTokenMap }));
            const maps = [loginResp.secondaryTokenMap, cred.secondaryTokenMap];
            for (const m of maps) { const pm = parseObj(m); if (pm) { pushT(pm[oc.pkgHost]); pushT(pm[cfg.package_name]); } }
            return out;
        };
        const tryLoginTok = async (tok) => {
            try {
                const r = await withTimeout(oppoCallGameSdkLogin(cfg.package_name, tok, dev, sdkVer), 8000, "sdk_login");
                if (r && (!r.code || String(r.code) === "0" || String(r.code) === "200") && r.ticket) return r;
            } catch (_) {}
            return null;
        };

        let loginRes = null;
        let usedToken = "";
        let toks = getTokens();
        for (let i = 0; i < toks.length && i < 2; i++) {
            if (i > 0 && Date.now() - t0 > 9000) break;
            loginRes = await tryLoginTok(toks[i]);
            if (loginRes) { usedToken = toks[i]; break; }
        }

        let diag = "cached";
        if (!loginRes) {
            let refreshResp = null;
            try { refreshResp = await withTimeout(oppoRefreshOpenAccount(dev, loginResp), 7000, "refresh"); } catch (_) {}
            if (!refreshResp || refreshResp.success !== true || !isPlainObject(refreshResp.data)) return null;
            const d = refreshResp.data;
            const rm = parseObj(d.secondaryTokenMap);
            if (rm && Object.keys(rm).length > 0) {
                cred.secondaryTokenMap = Object.assign({}, parseObj(cred.secondaryTokenMap) || {}, rm);
                loginResp.secondaryTokenMap = Object.assign({}, parseObj(loginResp.secondaryTokenMap) || {}, rm);
            }
            if (d.refreshToken) loginResp.accountToken.refreshToken = String(d.refreshToken);
            if (d.accessToken) loginResp.accountToken.accessToken = String(d.accessToken);
            if (d.deviceId) {
                loginResp.deviceId = String(d.deviceId);
                dev = ensureOppoDevice(state, gid, loginResp.deviceId);
            }
            toks = getTokens();
            for (let i = 0; i < toks.length && i < 2; i++) {
                loginRes = await tryLoginTok(toks[i]);
                if (loginRes) { usedToken = toks[i]; break; }
            }
            diag = "rt_ok";
        }
        if (!loginRes || !loginRes.ticket || !usedToken) return null;

        let roleRes = { accounts: [] };
        try {
            const rr = await withTimeout(oppoCallGameSdkLatestRole(cfg.package_name, usedToken, dev, sdkVer), 4500, "latest_role");
            if (isPlainObject(rr) && Array.isArray(rr.accounts)) roleRes = rr;
        } catch (_) {}
        let acctList = roleRes.accounts.length > 0 ? roleRes.accounts : (Array.isArray(loginRes.fallbackAccounts) ? loginRes.fallbackAccounts : []);
        if (acctList.length === 0 && Array.isArray(cred.subAccounts) && cred.subAccounts.length > 0) {
            acctList = cred.subAccounts.filter((x) => isPlainObject(x) && x.subOpenId).map((x, idx) => ({
                accountId: String(x.subOpenId),
                accountName: "",
                roleName: String(x.nickName || ""),
                loginTime: Date.now() - idx,
            }));
            diag += "+cached_roles";
        }
        if (acctList.length === 0) return null;

        const finalMap = parseObj(cred.secondaryTokenMap) || parseObj(loginResp.secondaryTokenMap) || {};
        finalMap[oc.pkgHost] = usedToken;
        cred.secondaryTokenMap = Object.assign({}, finalMap);
        loginResp.secondaryTokenMap = Object.assign({}, parseObj(loginResp.secondaryTokenMap) || {}, finalMap);
        cred.loginResp = loginResp;

        const fmt = oppoFormatRoleAccounts(acctList);
        cred.subAccounts = fmt.subAccounts;
        const preferred = String(cred.chosenAccountId || "");
        const sorted = acctList.slice().sort((a, b) => (b.loginTime || 0) - (a.loginTime || 0));
        const chosen = acctList.find((a) => a.accountId === preferred) || sorted[0] || acctList[0];
        cred.chosenAccountId = chosen.accountId;
        cred.nick = fmt.labelMap[chosen.accountId] || loginRes.userName || chosen.accountId;
        cred.updatedAt = Date.now();
        saveChannelCred(gs, "oppo", cred);
        saveState(state);

        const extraDataStr = JSON.stringify({ adv_channel: "0", adid: "0" });
        const realnameStr = JSON.stringify({ realname_type: 0, age: loginRes.age || 0 });
        return {
            channel: "oppo",
            loginChannel: "oppo",
            appChannel: "oppo",
            sdkVersion: String(sdkVer),
            uid: chosen.accountId,
            session: loginRes.ticket,
            escapeSlash: true,
            extraReq: {
                is_unisdk_guest: 0,
                get_access_token: "1",
                extra_data: extraDataStr,
                realname: realnameStr,
            },
            extraSeed: {
                extra_data: extraDataStr,
                realname: realnameStr,
            },
            diag,
        };
    }

    function __notifyOppoSauthGuard(state, gameProfile, pathGameId) {
        try {
            const nowT = Date.now();
            if (nowT - Number(state.oppoFailNotifyAt || 0) < 60000) return;
            state.oppoFailNotifyAt = nowT;
            saveState(state);
            notify("OPPO 登录未生效", (gameProfile ? gameProfile.name : pathGameId) + " 未登录到渠道服", "请回面板重新登录 OPPO 后再进游戏（本次未按官服登录）");
        } catch (_) {}
    }

    async function handleOppoBridgeResponse(context, request, response, subPath) {
        const state = await loadState();
        const gid = resolveGameId((isPlainObject(state.pendingOppoWeb) && state.pendingOppoWeb.gameId) || state.redirectGame || state.panelGame);
        const slotBody = takeCtxSlot(context, "oppoBridgeBody", 60000);
        const rawBody = (typeof slotBody === "string" && slotBody)
            ? slotBody
            : readReqBodyText(request);
        let body = {};
        try { body = JSON.parse(rawBody || "{}"); } catch (_) {}
        try {
            if (subPath === "/auth_verify") {
                const dev = ensureOppoDevice(state, gid, "");
                const verifyUrl = await oppoBuildVerifyUrl(dev, body);
                return setJsonResponse(response, 200, { ok: true, verifyUrl });
            }
            if (subPath === "/complete") {
                const res = await completeOppoWebLogin(state, gid, body.loginResp || body);
                return setJsonResponse(response, 200, res);
            }
            return setJsonResponse(response, 404, { ok: false, error: "not_found" });
        } catch (err) {
            return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
        }
    }

    async function handleOppoWebResponse(url, response) {
        const state = await loadState();
        if (!isOppoWebActive(state, url) || OPPO_STATIC_RE.test(url)) return response;
        const status = Number(response.statusCode || 0);
        const ct = String(getHeader(response.headers, "Content-Type") || "").toLowerCase();
        if (status !== 200 || ct.indexOf("text/html") === -1 || typeof response.body !== "string") {
            return response;
        }
        const po = state.pendingOppoWeb;
        const gid = resolveGameId((isPlainObject(po) && po.gameId) || state.redirectGame || state.panelGame);
        const dev = ensureOppoDevice(state, gid, "");
        const headers = Object.assign({}, response.headers || {});
        for (const k of Object.keys(headers)) {
            if (/^(?:x-frame-options|content-security-policy|content-security-policy-report-only|content-length|content-encoding|transfer-encoding|content-type)$/i.test(k)) {
                delete headers[k];
            }
        }
        const injected = oppoInjectHtml(response.body, dev, gid);
        headers["Content-Type"] = "text/html; charset=utf-8";
        headers["Content-Length"] = String(utf8ToBytes(injected).length);
        response.headers = headers;
        response.body = injected;
        return response;
    }

    // ── Channel 6: MyApp (WeChat) ─────────────────────────────

    function ysdkSig(ts) {
        return md5Hex(String(ts) + CHANNEL_COMMON.myapp.sigMagic);
    }

    async function startMyAppQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "myapp");
        if (!cfg) return { ok: false, error: "当前游戏未配置应用宝渠道" };
        const gs = getGameState(state, gid);
        const ts = String(Date.now());
        const sig = ysdkSig(ts);
        const r1 = await fetchDirect(
            "https://ysdk.qq.com/auth/wx_scan_code_login?" + encodeForm({
                noncestr: "netease-all-" + ts,
                scope: "snsapi_userinfo,snsapi_friend,snsapi_message",
                wx_appid: cfg.wx_app_id,
                loginplatform: "2",
                sig,
                appid: cfg.wx_app_id,
                timestamp: ts,
            }),
            "GET", {}
        );
        const j1 = JSON.parse(r1.body || "{}");
        if (Number(r1.statusCode) !== 200 || Number(j1.ret) !== 0) {
            return { ok: false, error: "微信扫码初始化失败 ret=" + j1.ret };
        }
        delete j1.msg;
        delete j1.ret;
        const r2 = await fetchDirect("https://open.weixin.qq.com/connect/sdk/qrconnect?" + encodeForm(j1), "GET", {});
        const j2 = JSON.parse(r2.body || "{}");
        const qrB64 = j2.qrcode && j2.qrcode.qrcodebase64;
        if (!qrB64 || !j2.uuid) {
            return { ok: false, error: "获取微信二维码失败" };
        }
        gs.pendingQr.myapp = { uuid: String(j2.uuid), ts, sig, createdAt: Date.now() };
        saveState(state);
        return {
            ok: true,
            kind: "img",
            qrImg: "data:image/png;base64," + qrB64,
            tip: "请使用另一台设备的微信扫码登录",
        };
    }

    async function pollMyAppQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "myapp");
        const gs = getGameState(state, gid);
        const p = gs.pendingQr.myapp;
        if (!cfg || !p || !p.uuid) return { status: "expired", msg: "请先生成二维码" };
        const resp = await fetchDirect(
            "https://long.open.weixin.qq.com/connect/l/qrconnect?f=json&uuid=" + quoteStrict(p.uuid),
            "GET", {}
        );
        let poll = {};
        try { poll = JSON.parse(resp.body || "{}"); } catch (_) {}
        const errCode = String(poll.wx_errcode || "");
        if (errCode === "403") {
            delete gs.pendingQr.myapp;
            saveState(state);
            return { status: "error", msg: "用户已取消授权" };
        }
        if (errCode === "402") {
            delete gs.pendingQr.myapp;
            saveState(state);
            return { status: "expired", msg: "二维码已过期" };
        }
        if (!poll.wx_code) {
            return { status: errCode === "404" ? "scanned" : "pending", code: errCode };
        }

        const r3 = await fetchDirect(
            "https://ysdk.qq.com/auth/wx_verify_code?" + encodeForm({
                channel: "00000000",
                code: String(poll.wx_code),
                offerid: cfg.offer_id,
                platform: "desktop_m_wechat",
                client_hope_switch: "1",
                wx_appid: cfg.wx_app_id,
                version: cfg.sdk_version,
                sig: p.sig,
                anti_hope_switch: "1",
                appid: cfg.wx_app_id,
                timestamp: p.ts,
            }),
            "GET", {}
        );
        const v = JSON.parse(r3.body || "{}");
        if (Number(r3.statusCode) !== 200 || Number(v.ret) !== 0 || !v.openid || !v.atk) {
            return { status: "error", msg: "微信校验失败 ret=" + v.ret };
        }

        let nick = String(v.openid).slice(0, 10);
        try {
            const uResp = await fetchDirect(
                "https://api.weixin.qq.com/sns/userinfo?access_token=" + quoteStrict(v.atk) + "&openid=" + quoteStrict(v.openid),
                "GET", {}
            );
            const uJson = JSON.parse(uResp.body || "{}");
            if (uJson.nickname) nick = String(uJson.nickname);
        } catch (_) {}

        saveChannelCred(gs, "myapp", {
            openid: String(v.openid),
            atk: String(v.atk),
            rtk: String(v.rtk || ""),
            atkExpire: Number(v.atk_expire || 7200),
            issuedAt: Math.floor(Date.now() / 1000),
            pf: String(v.pf || ""),
            pfKey: String(v.pfKey || ""),
            nick,
            updatedAt: Date.now(),
        });
        delete gs.pendingQr.myapp;
        gs.activeMode = "myapp";
        saveState(state);
        notify((game ? game.name : gid) + " 应用宝(微信) 登录成功", nick, "已切换当前模式为应用宝");
        return { status: "ok", nick };
    }

    async function prepareMyAppSession(state, gameId, forceRefresh) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "myapp");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "myapp");
        if (!cfg || !c || !c.openid || !c.atk) return null;
        const cred = Object.assign({}, c);
        const now = Math.floor(Date.now() / 1000);
        let diag = "cached";

        let valid = !forceRefresh && (cred.issuedAt + cred.atkExpire > now + 120);
        if (!valid && cred.rtk) {
            try {
                const resp = await fetchDirect(
                    "https://api.weixin.qq.com/sns/oauth2/refresh_token?" + encodeForm({
                        appid: cfg.wx_app_id,
                        grant_type: "refresh_token",
                        refresh_token: cred.rtk,
                    }),
                    "GET", {}
                );
                const d = JSON.parse(resp.body || "{}");
                if (d.access_token && d.refresh_token && !d.errcode) {
                    cred.atk = String(d.access_token);
                    cred.rtk = String(d.refresh_token);
                    if (d.openid) cred.openid = String(d.openid);
                    cred.atkExpire = Number(d.expires_in || 7200);
                    cred.issuedAt = now;
                    cred.updatedAt = Date.now();
                    saveChannelCred(gs, "myapp", cred);
                    saveState(state);
                    diag = "rt_ok";
                }
            } catch (_) {}
        }
        if (forceRefresh && diag === "cached" && !cred.rtk && cred.atk && cred.openid) {
            try {
                const resp = await fetchDirect(
                    "https://api.weixin.qq.com/sns/auth?" + encodeForm({
                        access_token: cred.atk,
                        openid: cred.openid,
                    }),
                    "GET", {}
                );
                const d = JSON.parse(resp.body || "{}");
                if (Number(d.errcode) === 0) diag = "wx_auth_ok";
            } catch (_) {}
        }

        const extraDataStr = JSON.stringify({
            login_type: 8,
            session_id: "hy_gameid",
            session_type: "wc_actoken",
            openid: cred.openid,
            openkey: cred.atk,
            pf: cred.pf || "",
            pfkey: cred.pfKey || "",
            zoneid: "1",
        });

        return {
            channel: "myapp",
            sdkVersion: cfg.sdk_version,
            uid: cred.openid,
            session: cred.atk,
            escapeSlash: true,
            extraReq: {
                is_unisdk_guest: 0,
                get_access_token: "1",
                extra_data: extraDataStr,
                realname: JSON.stringify({ realname_type: 0, age: 22 }),
            },
            extraSeed: {
                extra_data: extraDataStr,
                realname: JSON.stringify({ realname_type: 0, age: 22 }),
            },
            diag,
        };
    }

    // ── Channel 6b: MyApp (QQ) ────────────────────────────────

    function qqHash33(str) {
        let e = 0;
        const s = String(str || "");
        for (let i = 0; i < s.length; i++) {
            e = (e + (e << 5) + s.charCodeAt(i)) | 0;
        }
        return e & 0x7fffffff;
    }

    function qqGtk(skey) {
        let h = 5381;
        const s = String(skey || "");
        for (let i = 0; i < s.length; i++) {
            h += (h << 5) + s.charCodeAt(i);
            h = h & 0x7fffffff;
        }
        return h & 0x7fffffff;
    }

    function qqMergeCookies(jar, headers) {
        const out = Object.assign({}, jar || {});
        if (!headers) return out;
        for (const k of Object.keys(headers)) {
            if (k.toLowerCase() !== "set-cookie") continue;
            const raw = headers[k];
            const rawArr = Array.isArray(raw) ? raw : [String(raw)];
            for (const entry of rawArr) {
                const items = String(entry).split(/,\s*(?=[^;,=\s]+=)/);
                for (const item of items) {
                    const first = String(item).split(";")[0].trim();
                    const idx = first.indexOf("=");
                    if (idx <= 0) continue;
                    const name = first.slice(0, idx).trim();
                    const val = first.slice(idx + 1).trim();
                    if (name && val) out[name] = val;
                }
            }
        }
        return out;
    }

    function decodeJsEscapes(str) {
        return String(str || "")
            .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/\\\//g, "/");
    }

    function parsePtuiCb(text) {
        const m = /ptuiCB\s*\(([\s\S]*?)\)\s*;?/.exec(String(text || ""));
        if (!m) return null;
        const args = [];
        const re = /'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"/g;
        let hit;
        while ((hit = re.exec(m[1])) !== null) {
            args.push(decodeJsEscapes(hit[1] !== undefined ? hit[1] : hit[2]));
        }
        return args;
    }

    function resolveRelativeUrl(baseUrl, loc) {
        const target = String(loc || "").trim();
        if (!target) return "";
        if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return target;
        const m = /^(https?:\/\/[^/?#]+)/i.exec(String(baseUrl || ""));
        if (!m) return target;
        if (target.startsWith("//")) return (m[1].startsWith("https:") ? "https:" : "http:") + target;
        if (target.startsWith("/")) return m[1] + target;
        const dir = String(baseUrl || "").split(/[?#]/)[0].replace(/[^/]*$/, "");
        return dir + target;
    }

    function extractQqOAuthResult(text) {
        const s = decodeJsEscapes(String(text || "")).replace(/&amp;/g, "&");
        const candidates = [s];
        const u1Match = /[?&]u1=([^&"'\s<>]+)/i.exec(s);
        if (u1Match && u1Match[1]) {
            try { candidates.push(decodeURIComponent(u1Match[1])); } catch (_) {}
        }
        for (const cand of candidates) {
            const codeMatch = /(?:auth:?|https?:)\/\/[^\s"'<>]*tauth\.qq\.com[^\s"'<>]*[?&]code=[^\s"'<>]+/i.exec(cand);
            if (codeMatch) {
                const u = codeMatch[0];
                const qIdx = u.indexOf("?");
                const q = parseQuery(qIdx >= 0 ? u.slice(qIdx + 1).split("#")[0] : "");
                if (q.code) {
                    return {
                        flow: "code",
                        code: String(q.code),
                        pf: String(q.pf || ""),
                        pfkey: String(q.pfkey || ""),
                    };
                }
            }
            const impMatch = /https?:\/\/imgcache\.qq\.com\/open\/connect\/widget\/mobile\/login\/proxy\.htm#[^\s"'<>]+/i.exec(cand);
            if (impMatch) {
                const u = impMatch[0];
                const hIdx = u.indexOf("#");
                const frag = parseQuery(hIdx >= 0 ? u.slice(hIdx + 1) : "");
                if (frag.access_token && frag.openid) {
                    return {
                        flow: "implicit",
                        accessToken: String(frag.access_token),
                        openid: String(frag.openid),
                        payToken: String(frag.pay_token || ""),
                        expiresIn: Number(frag.expires_in || 7200) || 7200,
                    };
                }
            }
        }
        return null;
    }

    async function authorizeQqCodeViaCookies(cfg, jar) {
        const skey = (jar && (jar.p_skey || jar.skey)) || "";
        if (!skey) return null;
        const postResp = await fetchDirect("https://graph.qq.com/oauth2.0/authorize", "POST", {
            "User-Agent": getQqAuthUa(typeof state !== "undefined" ? state : null),
            "Content-Type": "application/x-www-form-urlencoded",
            Referer: "https://openmobile.qq.com/",
            Cookie: serializeCookies(jar),
        }, encodeForm({
            response_type: "code",
            client_id: cfg.offer_id,
            redirect_uri: "auth://tauth.qq.com/",
            scope: "all",
            state: "",
            switch: "",
            from_ptlogin: "1",
            src: "1",
            update_auth: "1",
            g_tk: String(qqGtk(skey)),
            auth_time: String(Date.now()),
            ui: randomUuid(),
        }));
        const fLoc = getHeader(postResp.headers, "Location");
        return extractQqOAuthResult(fLoc || "") || extractQqOAuthResult(postResp.body || "");
    }

    async function exchangeMyAppQqCode(cfg, code, pf, pfkey) {
        const timestamp = String(Math.floor(Date.now() / 1000));
        const body = JSON.stringify({ appID: String(cfg.offer_id), loginCode: String(code) });
        const contentType = "application/json; charset=utf-8";
        const signStr = "POST\n/cmd/QQCodeLogin\n" + contentType + "\nysdk\n" + timestamp + "\n" + body;
        const digest = hmacSha256Base64(CHANNEL_COMMON.myapp.qqCodeKey, signStr);
        const resp = await fetchDirect("https://ysdk.qq.com/cmd/QQCodeLogin?", "POST", {
            "Content-Type": contentType,
            "Auth-Secret-ID": "ysdk",
            "Auth-Secret-Digest": digest,
            "Auth-Request-Time": timestamp,
        }, body);
        const json = JSON.parse(resp.body || "{}");
        if (Number(json.code) !== 0) {
            throw new Error("QQ 授权码交换失败 (code=" + json.code + ")");
        }
        const data = isPlainObject(json.data) ? json.data : null;
        if (!data || Number(data.ret) !== 0 || !data.openID || !data.accessToken) {
            throw new Error("QQ 登录校验失败 (ret=" + (data ? data.ret : -1) + ")");
        }
        return {
            openid: String(data.openID),
            atk: String(data.accessToken),
            rtk: String(data.refreshToken || ""),
            atkExpire: Number(data.expiresIn || 5184000) || 5184000,
            pf: String(pf || ""),
            pfKey: String(pfkey || ""),
        };
    }

    async function verifyMyAppQqImplicit(cfg, imp) {
        const ts = String(Date.now());
        const sig = ysdkSig(ts);
        const resp = await fetchDirect(
            "https://ysdk.qq.com/auth/qq_verify_login?" + encodeForm({
                channel: "00000000",
                offerid: cfg.offer_id,
                atk: imp.accessToken,
                ptk: imp.payToken || "",
                openid: imp.openid,
                loginType: "0",
                loginplatform: "0",
                platform: "desktop_m_qq",
                isCheckATK: "1",
                isCheckPTK: "1",
                version: cfg.sdk_version,
                sig,
                timestamp: ts,
                appid: cfg.offer_id,
                client_hope_switch: "1",
                anti_hope_switch: "1",
                visitor_switch: "-1",
                regChannel: "",
            }),
            "GET", {}
        );
        const json = JSON.parse(resp.body || "{}");
        if (Number(resp.statusCode) !== 200 || Number(json.ret) !== 0) {
            throw new Error("QQ YSDK 校验失败 (ret=" + json.ret + ")");
        }
        return {
            openid: String(json.openid || imp.openid),
            atk: String(json.atk || imp.accessToken),
            rtk: String(json.rtk || ""),
            atkExpire: Number(json.atk_expire || imp.expiresIn || 7200) || 7200,
            pf: String(json.pf || ""),
            pfKey: String(json.pfKey || ""),
        };
    }

    async function startMyAppQqQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "myapp_qq");
        if (!cfg) return { ok: false, error: "当前游戏未配置应用宝 QQ 渠道" };
        const gs = getGameState(state, gid);
        const ua = getQqAuthUa(typeof state !== "undefined" ? state : null);
        const mAuthUrl =
            "https://openmobile.qq.com/oauth2.0/m_authorize?client_id=" + quoteStrict(cfg.offer_id) +
            "&scope=all&redirect_uri=auth://tauth.qq.com/&style=qr&response_type=code";

        const r1 = await fetchDirect(mAuthUrl, "GET", { "User-Agent": ua });
        let cookies = qqMergeCookies({}, r1.headers);
        let xloginUrl = "";
        const loc1 = getHeader(r1.headers, "Location");
        if (loc1 && loc1.indexOf("xlogin") !== -1) {
            xloginUrl = resolveRelativeUrl(mAuthUrl, loc1);
        } else {
            const mSrc = /var\s+src\s*=\s*["']([^"']+)["']/.exec(String(r1.body || ""));
            if (mSrc && mSrc[1]) xloginUrl = decodeJsEscapes(mSrc[1]);
        }
        if (!xloginUrl || xloginUrl.indexOf("?") === -1) {
            return { ok: false, error: "QQ 授权页初始化失败" };
        }
        const xloginQs = xloginUrl.slice(xloginUrl.indexOf("?") + 1);

        const r2 = await fetchDirect(xloginUrl, "GET", {
            "User-Agent": ua,
            Referer: mAuthUrl,
            Cookie: serializeCookies(cookies),
        });
        cookies = qqMergeCookies(cookies, r2.headers);
        const verMatch = /ptui_version\s*=\s*encodeURIComponent\(["']([^"']+)["']\)/.exec(String(r2.body || ""));
        const jsVer = verMatch ? verMatch[1] : "";

        const qrShowUrl =
            "https://ssl.ptlogin2.qq.com/ptqrshow?s=8&e=0&appid=716027609&type=1&t=" + Math.random() +
            "&u1=http%3A%2F%2Fconnect.qq.com&daid=381&pt_3rd_aid=" + quoteStrict(cfg.offer_id);
        const r3 = await fetchDirect(qrShowUrl, "GET", {
            "User-Agent": ua,
            Referer: xloginUrl,
            Cookie: serializeCookies(cookies),
        });
        cookies = qqMergeCookies(cookies, r3.headers);

        const cbMatch = /ptui_qrcode_CB\s*\(\s*(\{[\s\S]*?\})\s*\)/.exec(String(r3.body || ""));
        let qrJson = {};
        try { qrJson = cbMatch ? JSON.parse(cbMatch[1]) : {}; } catch (_) {}
        const qrUrl = String(qrJson.qrcode || "");
        if (!qrUrl || !cookies.qrsig) {
            return { ok: false, error: "获取 QQ 二维码失败" };
        }

        gs.pendingQr.myapp_qq = {
            qrsig: cookies.qrsig,
            cookies,
            xloginUrl,
            xloginQs,
            mAuthUrl,
            jsVer,
            createdAt: Date.now(),
        };
        saveState(state);
        return {
            ok: true,
            kind: "text",
            qrText: qrUrl,
            webUrl: "wtloginmqq3://ptlogin/qlogin?qrcode=" + quoteStrict(qrUrl),
            webLabel: "QQ 一键授权",
            tip: "请使用 QQ 扫码或点下方「QQ 一键授权」，确认后切回本页即可",
        };
    }

    async function pollMyAppQqQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "myapp_qq");
        const gs = getGameState(state, gid);
        const p = gs.pendingQr.myapp_qq;
        if (p && p.done && Date.now() - Number(p.completedAt || 0) < 60000) {
            return { status: "ok", nick: String(p.nick || "") };
        }
        if (!cfg || !p || !p.qrsig || !p.xloginQs) return { status: "expired", msg: "请先生成二维码" };

        const ua = getQqAuthUa(typeof state !== "undefined" ? state : null);
        const openLoginData = p.xloginQs + "&pt_flex=1";
        const pollUrl =
            "https://ssl.ptlogin2.qq.com/ptqrlogin?u1=http%3A%2F%2Fconnect.qq.com" +
            "&from_ui=1&type=1&ptlang=2052" +
            "&ptqrtoken=" + qqHash33(p.qrsig) +
            "&daid=381&aid=716027609" +
            "&pt_3rd_aid=" + quoteStrict(cfg.offer_id) +
            "&pt_openlogin_data=" + quoteStrict(openLoginData) +
            "&device=2&ptopt=1&pt_uistyle=35" +
            (p.jsVer ? "&jsver=" + quoteStrict(p.jsVer) : "") +
            "&r=" + Math.random();

        const resp = await fetchDirect(pollUrl, "GET", {
            "User-Agent": ua,
            Referer: p.xloginUrl || "https://xui.ptlogin2.qq.com/",
            Cookie: serializeCookies(p.cookies),
        });
        let cookies = qqMergeCookies(p.cookies, resp.headers);
        const cb = parsePtuiCb(resp.body);
        if (!cb || cb.length === 0) return { status: "pending" };

        const code = String(cb[0] || "");
        if (code === "66") return { status: "pending", code };
        if (code === "67") return { status: "scanned", code };
        if (code === "65" || code === "68") {
            delete gs.pendingQr.myapp_qq;
            saveState(state);
            return { status: "expired", msg: cb[4] || "二维码已失效，请重新获取" };
        }
        if (code !== "0") {
            return { status: "error", msg: cb[4] || ("QQ 扫码失败 code=" + code) };
        }

        const sigUrl = String(cb[2] || "");
        const cbNick = String(cb[5] || "").trim();
        let oauthRes = extractQqOAuthResult(sigUrl);
        if (!oauthRes && (cookies.p_skey || cookies.skey)) {
            oauthRes = await authorizeQqCodeViaCookies(cfg, cookies);
        }
        if (!oauthRes && /^https?:\/\//i.test(sigUrl)) {
            try {
                const sigResp = await fetchDirect(sigUrl, "GET", {
                    "User-Agent": ua,
                    Referer: p.xloginUrl || "https://xui.ptlogin2.qq.com/",
                    Cookie: serializeCookies(cookies),
                });
                cookies = qqMergeCookies(cookies, sigResp.headers);
                oauthRes = extractQqOAuthResult(getHeader(sigResp.headers, "Location")) || extractQqOAuthResult(sigResp.body || "");
                if (!oauthRes && (cookies.p_skey || cookies.skey)) {
                    oauthRes = await authorizeQqCodeViaCookies(cfg, cookies);
                }
            } catch (err) {
                oauthRes = extractQqOAuthResult(String(err || ""));
                if (!oauthRes && (cookies.p_skey || cookies.skey)) {
                    oauthRes = await authorizeQqCodeViaCookies(cfg, cookies);
                }
            }
        }
        if (!oauthRes) {
            return { status: "error", msg: "QQ 授权回调解析失败，请重试" };
        }

        const tokenInfo = oauthRes.flow === "code"
            ? await exchangeMyAppQqCode(cfg, oauthRes.code, oauthRes.pf, oauthRes.pfkey)
            : await verifyMyAppQqImplicit(cfg, oauthRes);

        let nick = cbNick || tokenInfo.openid.slice(0, 10);
        try {
            const uResp = await fetchDirect(
                "https://graph.qq.com/user/get_user_info?access_token=" + quoteStrict(tokenInfo.atk) +
                "&oauth_consumer_key=" + quoteStrict(cfg.offer_id) +
                "&openid=" + quoteStrict(tokenInfo.openid),
                "GET", {}
            );
            const uJson = JSON.parse(uResp.body || "{}");
            if (uJson.nickname) nick = String(uJson.nickname);
        } catch (_) {}

        saveChannelCred(gs, "myapp_qq", {
            openid: tokenInfo.openid,
            atk: tokenInfo.atk,
            rtk: tokenInfo.rtk,
            atkExpire: tokenInfo.atkExpire,
            issuedAt: Math.floor(Date.now() / 1000),
            pf: tokenInfo.pf,
            pfKey: tokenInfo.pfKey,
            nick,
            updatedAt: Date.now(),
        });
        gs.pendingQr.myapp_qq = { done: true, nick, completedAt: Date.now() };
        gs.activeMode = "myapp_qq";
        saveState(state);
        notify((game ? game.name : gid) + " 应用宝(QQ) 登录成功", nick, "已切换当前模式为应用宝(QQ)");
        return { status: "ok", nick };
    }

    async function prepareMyAppQqSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "myapp_qq");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "myapp_qq");
        if (!cfg || !c || !c.openid || !c.atk) return null;

        const extraDataStr = JSON.stringify({
            login_type: 2,
            session_id: "openid",
            session_type: "kp_actoken",
            openid: c.openid,
            openkey: c.atk,
            pf: c.pf || "",
            pfkey: c.pfKey || "",
            zoneid: "1",
        });

        return {
            channel: "myapp",
            loginChannel: "myapp",
            appChannel: "myapp",
            sdkVersion: cfg.sdk_version,
            uid: c.openid,
            session: c.atk,
            escapeSlash: true,
            extraReq: {
                is_unisdk_guest: 0,
                get_access_token: "1",
                extra_data: extraDataStr,
                realname: JSON.stringify({ realname_type: 0, age: 22 }),
            },
            extraSeed: {
                extra_data: extraDataStr,
                realname: JSON.stringify({ realname_type: 0, age: 22 }),
            },
            diag: "qq_ok",
        };
    }

    // ── Channel 7: UC / 九游 (AES-128-CBC + RSA-PKCS1v15 + SMS) ──

    const AES_SBOX = new Uint8Array([
        0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
        0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
        0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
        0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
        0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
        0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
        0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
        0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
        0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
        0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
        0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
        0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
        0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
        0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
        0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
        0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16,
    ]);
    const AES_INV_SBOX = new Uint8Array(256);
    for (let i = 0; i < 256; i++) AES_INV_SBOX[AES_SBOX[i]] = i;
    const AES_RCON = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

    function aesGmul(a, b) {
        let p = 0;
        for (let i = 0; i < 8; i++) {
            if (b & 1) p ^= a;
            const hi = a & 0x80;
            a = (a << 1) & 0xff;
            if (hi) a ^= 0x1b;
            b >>>= 1;
        }
        return p;
    }

    function aes128ExpandKey(key) {
        const rk = new Uint8Array(176);
        rk.set(key.subarray(0, 16), 0);
        for (let i = 4; i < 44; i++) {
            let t0 = rk[(i - 1) * 4], t1 = rk[(i - 1) * 4 + 1], t2 = rk[(i - 1) * 4 + 2], t3 = rk[(i - 1) * 4 + 3];
            if (i % 4 === 0) {
                const tmp = t0;
                t0 = AES_SBOX[t1] ^ AES_RCON[i / 4];
                t1 = AES_SBOX[t2];
                t2 = AES_SBOX[t3];
                t3 = AES_SBOX[tmp];
            }
            rk[i * 4] = rk[(i - 4) * 4] ^ t0;
            rk[i * 4 + 1] = rk[(i - 4) * 4 + 1] ^ t1;
            rk[i * 4 + 2] = rk[(i - 4) * 4 + 2] ^ t2;
            rk[i * 4 + 3] = rk[(i - 4) * 4 + 3] ^ t3;
        }
        return rk;
    }

    function aes128EncryptBlock(inp, rk) {
        const s = new Uint8Array(16);
        for (let i = 0; i < 16; i++) s[i] = inp[i] ^ rk[i];
        for (let r = 1; r <= 10; r++) {
            for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
            // ShiftRows (column-major)
            let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
            t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
            t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
            if (r < 10) {
                for (let c = 0; c < 4; c++) {
                    const o = c * 4;
                    const a0 = s[o], a1 = s[o + 1], a2 = s[o + 2], a3 = s[o + 3];
                    s[o] = aesGmul(a0, 2) ^ aesGmul(a1, 3) ^ a2 ^ a3;
                    s[o + 1] = a0 ^ aesGmul(a1, 2) ^ aesGmul(a2, 3) ^ a3;
                    s[o + 2] = a0 ^ a1 ^ aesGmul(a2, 2) ^ aesGmul(a3, 3);
                    s[o + 3] = aesGmul(a0, 3) ^ a1 ^ a2 ^ aesGmul(a3, 2);
                }
            }
            const ro = r * 16;
            for (let i = 0; i < 16; i++) s[i] ^= rk[ro + i];
        }
        return s;
    }

    function aes128DecryptBlock(inp, rk) {
        const s = new Uint8Array(16);
        for (let i = 0; i < 16; i++) s[i] = inp[i] ^ rk[160 + i];
        for (let r = 9; r >= 0; r--) {
            // InvShiftRows
            let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
            t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
            t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
            for (let i = 0; i < 16; i++) s[i] = AES_INV_SBOX[s[i]];
            const ro = r * 16;
            for (let i = 0; i < 16; i++) s[i] ^= rk[ro + i];
            if (r > 0) {
                for (let c = 0; c < 4; c++) {
                    const o = c * 4;
                    const a0 = s[o], a1 = s[o + 1], a2 = s[o + 2], a3 = s[o + 3];
                    s[o] = aesGmul(a0, 14) ^ aesGmul(a1, 11) ^ aesGmul(a2, 13) ^ aesGmul(a3, 9);
                    s[o + 1] = aesGmul(a0, 9) ^ aesGmul(a1, 14) ^ aesGmul(a2, 11) ^ aesGmul(a3, 13);
                    s[o + 2] = aesGmul(a0, 13) ^ aesGmul(a1, 9) ^ aesGmul(a2, 14) ^ aesGmul(a3, 11);
                    s[o + 3] = aesGmul(a0, 11) ^ aesGmul(a1, 13) ^ aesGmul(a2, 9) ^ aesGmul(a3, 14);
                }
            }
        }
        return s;
    }

    function aes128CbcEncrypt(plainBytes, key, iv) {
        const rk = aes128ExpandKey(key);
        const padLen = 16 - (plainBytes.length % 16);
        const padded = new Uint8Array(plainBytes.length + padLen);
        padded.set(plainBytes, 0);
        padded.fill(padLen, plainBytes.length);
        const out = new Uint8Array(padded.length);
        let prev = iv;
        const blk = new Uint8Array(16);
        for (let off = 0; off < padded.length; off += 16) {
            for (let i = 0; i < 16; i++) blk[i] = padded[off + i] ^ prev[i];
            const enc = aes128EncryptBlock(blk, rk);
            out.set(enc, off);
            prev = enc;
        }
        return out;
    }

    function aes128CbcDecrypt(cipherBytes, key, iv) {
        if (cipherBytes.length === 0 || cipherBytes.length % 16 !== 0) throw new Error("aes_bad_len");
        const rk = aes128ExpandKey(key);
        const out = new Uint8Array(cipherBytes.length);
        let prev = iv;
        for (let off = 0; off < cipherBytes.length; off += 16) {
            const cur = cipherBytes.subarray(off, off + 16);
            const dec = aes128DecryptBlock(cur, rk);
            for (let i = 0; i < 16; i++) out[off + i] = dec[i] ^ prev[i];
            prev = cur;
        }
        const padLen = out[out.length - 1];
        if (padLen < 1 || padLen > 16 || padLen > out.length) throw new Error("aes_bad_pad");
        for (let i = out.length - padLen; i < out.length; i++) {
            if (out[i] !== padLen) throw new Error("aes_bad_pad");
        }
        return out.subarray(0, out.length - padLen);
    }

    function aes128EcbEncrypt(plainBytes, key) {
        const rk = aes128ExpandKey(key);
        const padLen = 16 - (plainBytes.length % 16);
        const padded = new Uint8Array(plainBytes.length + padLen);
        padded.set(plainBytes, 0);
        padded.fill(padLen, plainBytes.length);
        const out = new Uint8Array(padded.length);
        for (let off = 0; off < padded.length; off += 16) {
            out.set(aes128EncryptBlock(padded.subarray(off, off + 16), rk), off);
        }
        return out;
    }

    function aes128EcbDecrypt(cipherBytes, key) {
        if (cipherBytes.length === 0 || cipherBytes.length % 16 !== 0) throw new Error("aes_bad_len");
        const rk = aes128ExpandKey(key);
        const out = new Uint8Array(cipherBytes.length);
        for (let off = 0; off < cipherBytes.length; off += 16) {
            out.set(aes128DecryptBlock(cipherBytes.subarray(off, off + 16), rk), off);
        }
        const padLen = out[out.length - 1];
        if (padLen < 1 || padLen > 16 || padLen > out.length) throw new Error("aes_bad_pad");
        for (let i = out.length - padLen; i < out.length; i++) {
            if (out[i] !== padLen) throw new Error("aes_bad_pad");
        }
        return out.subarray(0, out.length - padLen);
    }

    function bytesToBigInt(bytes) {
        let hex = "";
        for (let i = 0; i < bytes.length; i++) hex += hex2(bytes[i]);
        return BigInt("0x" + (hex || "0"));
    }

    function bigIntToBytes(n, len) {
        let hex = n.toString(16);
        if (hex.length % 2) hex = "0" + hex;
        const out = new Uint8Array(len);
        const rawLen = hex.length / 2;
        const start = len - rawLen;
        for (let i = 0; i < rawLen; i++) {
            const idx = start + i;
            if (idx >= 0) out[idx] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    function bigModPow(base, exp, mod) {
        let result = 1n;
        let b = base % mod;
        let e = exp;
        while (e > 0n) {
            if (e & 1n) result = (result * b) % mod;
            e >>= 1n;
            b = (b * b) % mod;
        }
        return result;
    }

    function parseDerRsaSpki(b64) {
        const der = base64DecodeBytes(b64);
        let pos = 0;
        const readTagLen = () => {
            const tag = der[pos++];
            let len = der[pos++];
            if (len & 0x80) {
                const cnt = len & 0x7f;
                len = 0;
                for (let i = 0; i < cnt; i++) len = (len << 8) | der[pos++];
            }
            return { tag, len };
        };
        if (readTagLen().tag !== 0x30) throw new Error("der_no_seq");
        const alg = readTagLen();
        if (alg.tag !== 0x30) throw new Error("der_no_alg");
        pos += alg.len;
        const bs = readTagLen();
        if (bs.tag !== 0x03) throw new Error("der_no_bitstr");
        pos += 1; // unused bits byte (0x00)
        if (readTagLen().tag !== 0x30) throw new Error("der_no_rsaseq");
        const nHdr = readTagLen();
        if (nHdr.tag !== 0x02) throw new Error("der_no_n");
        let nBytes = der.subarray(pos, pos + nHdr.len);
        pos += nHdr.len;
        while (nBytes.length > 1 && nBytes[0] === 0) nBytes = nBytes.subarray(1);
        const eHdr = readTagLen();
        if (eHdr.tag !== 0x02) throw new Error("der_no_e");
        const eBytes = der.subarray(pos, pos + eHdr.len);
        return { n: bytesToBigInt(nBytes), e: bytesToBigInt(eBytes), kLen: nBytes.length };
    }

    function rsaPkcs1v15Encrypt(plainBytes, pub) {
        const psLen = pub.kLen - plainBytes.length - 3;
        if (psLen < 8) throw new Error("rsa_msg_too_long");
        const em = new Uint8Array(pub.kLen);
        em[0] = 0x00;
        em[1] = 0x02;
        for (let i = 0; i < psLen; i++) em[2 + i] = 1 + Math.floor(Math.random() * 255);
        em[2 + psLen] = 0x00;
        em.set(plainBytes, 3 + psLen);
        const c = bigModPow(bytesToBigInt(em), pub.e, pub.n);
        return bigIntToBytes(c, pub.kLen);
    }


    function sha1Bytes(messageBytes) {
        const bytes = messageBytes instanceof Uint8Array ? messageBytes : new Uint8Array(messageBytes);
        const bitLen = bytes.length * 8;
        const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
        const total = bytes.length + 1 + padLen + 8;
        const buf = new Uint8Array(total);
        buf.set(bytes, 0);
        buf[bytes.length] = 0x80;
        const hi = Math.floor(bitLen / 0x100000000);
        const lo = bitLen >>> 0;
        buf[total - 8] = (hi >>> 24) & 0xff; buf[total - 7] = (hi >>> 16) & 0xff;
        buf[total - 6] = (hi >>> 8) & 0xff;  buf[total - 5] = hi & 0xff;
        buf[total - 4] = (lo >>> 24) & 0xff; buf[total - 3] = (lo >>> 16) & 0xff;
        buf[total - 2] = (lo >>> 8) & 0xff;  buf[total - 1] = lo & 0xff;
        let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
        const w = new Int32Array(80);
        const rol = (v, n) => (v << n) | (v >>> (32 - n));
        for (let off = 0; off < total; off += 64) {
            for (let i = 0; i < 16; i++) {
                const p = off + i * 4;
                w[i] = (buf[p] << 24) | (buf[p + 1] << 16) | (buf[p + 2] << 8) | buf[p + 3];
            }
            for (let i = 16; i < 80; i++) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
            let a = h0, b = h1, c = h2, d = h3, e = h4;
            for (let i = 0; i < 80; i++) {
                let f, k;
                if (i < 20) { f = (b & c) | ((~b) & d); k = 0x5a827999; }
                else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
                else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
                else { f = b ^ c ^ d; k = 0xca62c1d6; }
                const t = (rol(a, 5) + f + e + k + w[i]) | 0;
                e = d; d = c; c = rol(b, 30); b = a; a = t;
            }
            h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
        }
        const out = new Uint8Array(20);
        const hs = [h0, h1, h2, h3, h4];
        for (let i = 0; i < 5; i++) {
            out[i * 4] = (hs[i] >>> 24) & 0xff; out[i * 4 + 1] = (hs[i] >>> 16) & 0xff;
            out[i * 4 + 2] = (hs[i] >>> 8) & 0xff; out[i * 4 + 3] = hs[i] & 0xff;
        }
        return out;
    }

    function hmacSha1Base64(keyStr, msgStr) {
        let k = new Uint8Array(utf8ToBytes(keyStr));
        const m = new Uint8Array(utf8ToBytes(msgStr));
        if (k.length > 64) k = sha1Bytes(k);
        const kp = new Uint8Array(64);
        kp.set(k, 0);
        const ipad = new Uint8Array(64 + m.length);
        const opad = new Uint8Array(64 + 20);
        for (let i = 0; i < 64; i++) { ipad[i] = kp[i] ^ 0x36; opad[i] = kp[i] ^ 0x5c; }
        ipad.set(m, 64);
        opad.set(sha1Bytes(ipad), 64);
        return base64EncodeBytes(sha1Bytes(opad));
    }

    function aes128CtrCrypt(inputBytes, keyBytes, ivBytes) {
        const rk = aes128ExpandKey(keyBytes);
        const ctr = new Uint8Array(16);
        ctr.set(ivBytes.subarray(0, 16), 0);
        const out = new Uint8Array(inputBytes.length);
        for (let off = 0; off < inputBytes.length; off += 16) {
            const ks = aes128EncryptBlock(ctr, rk);
            const end = Math.min(16, inputBytes.length - off);
            for (let i = 0; i < end; i++) out[off + i] = inputBytes[off + i] ^ ks[i];
            for (let i = 15; i >= 0; i--) {
                ctr[i] = (ctr[i] + 1) & 0xff;
                if (ctr[i] !== 0) break;
            }
        }
        return out;
    }

    function mgf1Sha1(seed, len) {
        const out = new Uint8Array(len);
        let off = 0, ctr = 0;
        while (off < len) {
            const inp = new Uint8Array(seed.length + 4);
            inp.set(seed, 0);
            inp[seed.length] = (ctr >>> 24) & 0xff;
            inp[seed.length + 1] = (ctr >>> 16) & 0xff;
            inp[seed.length + 2] = (ctr >>> 8) & 0xff;
            inp[seed.length + 3] = ctr & 0xff;
            const h = sha1Bytes(inp);
            const take = Math.min(20, len - off);
            out.set(h.subarray(0, take), off);
            off += take;
            ctr++;
        }
        return out;
    }

    function rsaOaepSha1Encrypt(plainBytes, pub) {
        const hLen = 20;
        const k = pub.kLen;
        const dbLen = k - hLen - 1;
        if (plainBytes.length > dbLen - hLen - 1) throw new Error("rsa_oaep_msg_too_long");
        const db = new Uint8Array(dbLen);
        db.set(sha1Bytes(new Uint8Array(0)), 0);
        db[dbLen - plainBytes.length - 1] = 0x01;
        db.set(plainBytes, dbLen - plainBytes.length);
        const seed = randomBytes(hLen);
        const dbMask = mgf1Sha1(seed, dbLen);
        for (let i = 0; i < dbLen; i++) db[i] ^= dbMask[i];
        const seedMask = mgf1Sha1(db, hLen);
        for (let i = 0; i < hLen; i++) seed[i] ^= seedMask[i];
        const em = new Uint8Array(k);
        em[0] = 0x00;
        em.set(seed, 1);
        em.set(db, 1 + hLen);
        const c = bigModPow(bytesToBigInt(em), pub.e, pub.n);
        return bigIntToBytes(c, k);
    }

    function bytesToHexLower(bytes) {
        let s = "";
        for (let i = 0; i < bytes.length; i++) s += hex2(bytes[i]);
        return s;
    }

    function hexToBytes(hexStr) {
        const s = String(hexStr || "").trim();
        const out = new Uint8Array(Math.floor(s.length / 2));
        for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
        return out;
    }

    function randomBytes(n) {
        const out = new Uint8Array(n);
        for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
        return out;
    }

    function ensureUcDevice(state, gameId) {
        const gs = getGameState(state, gameId);
        let d = isPlainObject(gs.devices.uc) ? gs.devices.uc : null;
        if (!d || !d.androidId || !d.utdid || !d.csid) {
            d = {
                androidId: (d && d.androidId) || randomHex(16),
                utdid: (d && d.utdid) || randomHex(24),
                csid: (d && d.csid) || randomUuid(),
                firstInstallTime: (d && d.firstInstallTime) || Date.now(),
                rsaVer: (d && d.rsaVer) || CHANNEL_COMMON.uc.initRsaVer,
                rsaPubKeyB64: (d && d.rsaPubKeyB64) || CHANNEL_COMMON.uc.initRsaPubKeyB64,
                werewolf: (d && d.werewolf) || "",
                si: (d && d.si) || "",
            };
            gs.devices.uc = d;
            saveState(state);
        }
        const ucSpoof = getDeviceSpoofProfile(state);
        if (ucSpoof) {
            d._spoof = {
                model: ucSpoof.model, brand: ucSpoof.brand, androidVersion: ucSpoof.androidVersion,
                sdkInt: ucSpoof.sdkInt, width: ucSpoof.width, height: ucSpoof.height,
            };
        } else if (d._spoof) {
            delete d._spoof;
        }
        return d;
    }

    function ucBuildClientData(dev) {
        const md5Upper = (s) => md5Hex(s || "ffffffffffffffff").toUpperCase();
        const mikasa = md5Upper("");
        const sola = md5Upper("");
        const ackerman = md5Upper(dev.androidId);
        const kaisa = md5Upper(dev.csid);
        const uya = md5Upper(dev.utdid);
        const ex = [
            "werewolf:" + (dev.werewolf || ""),
            "orient:L",
            "sola:" + sola,
            "csid:" + dev.csid,
            "netType:-2",
            "bssid:02:00:00:00:00:00",
            "utdid:" + dev.utdid,
            "net_id:-1",
            "imsi:",
            "osId:" + dev.androidId,
            "resY:1080",
            "resX:1920",
            "ssid:<unknown ssid>",
            "mac:",
            "kaisa:" + kaisa,
            "ackerman:" + ackerman,
            "imei:",
            "mikasa:" + mikasa,
            "model:Pixel 6",
            "mobi:",
            "net:wifi",
            "uya:" + uya,
            "oaId:null",
        ].join("|");
        return {
            ex,
            fr: "API Level-33 - Google Pixel 6-13",
            os: "android",
            si: dev.si || "",
            ve: CHANNEL_COMMON.uc.clientSdkVer,
            mve: CHANNEL_COMMON.uc.clientSdkVer,
            appId: CHANNEL_COMMON.uc.appId,
            apiLevel: 33,
            ssid: "<unknown ssid>",
        };
    }

    function ucBuildGameData(cfg, dev) {
        return {
            cpId: 0,
            gameId: cfg.uc_game_id,
            channelId: "",
            serverId: 0,
            serverName: "",
            roleId: "",
            roleName: "",
            roleLevel: "",
            zoneId: "",
            zoneName: "",
            apkChannelId: "",
            versionCode: cfg.version_code,
            versionName: cfg.version_name,
            brandId: "JY",
            firstInstallTime: Number(dev.firstInstallTime) || Date.now(),
            packType: "net",
            sign: "",
            runtimeType: "",
        };
    }

    async function ucCallApi(cfg, dev, service, data) {
        const ucCommon = CHANNEL_COMMON.uc;
        const pub = parseDerRsaSpki(dev.rsaPubKeyB64 || ucCommon.initRsaPubKeyB64);
        const aesKey = randomBytes(16);
        const aesIv = randomBytes(16);
        const body = {
            id: Date.now(),
            service,
            data: data || {},
            game: ucBuildGameData(cfg, dev),
            client: ucBuildClientData(dev),
        };
        const plainBytes = new Uint8Array(utf8ToBytes(JSON.stringify(body)));
        const encPayload = {
            k: base64EncodeBytes(rsaPkcs1v15Encrypt(aesKey, pub)),
            i: base64EncodeBytes(rsaPkcs1v15Encrypt(aesIv, pub)),
            d: base64EncodeBytes(aes128CbcEncrypt(plainBytes, aesKey, aesIv)),
            v: Number(dev.rsaVer) || ucCommon.initRsaVer,
        };
        const host = ucCommon.hostMap[service] || (String(service || "").indexOf("unifiedAccount.") === 0 ? "sdk-account.9game.cn" : ucCommon.defaultHost);
        // UC SDK API MUST use HTTP (HTTPS resets connection)
        const url = "http://" + host + "/ng/client/" + service + "?ver=0&df=adat&os=android";
        const resp = await fetchDirect(url, "POST", {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "okhttp/${project.version}",
            Host: host,
        }, JSON.stringify(encPayload));
        const rawJson = JSON.parse(resp.body || "{}");
        const code = rawJson.c !== undefined ? rawJson.c : -1;
        if (!rawJson.d) return { code, state: {} };
        const decBytes = aes128CbcDecrypt(base64DecodeBytes(rawJson.d), aesKey, aesIv);
        const result = JSON.parse(bytesToUtf8(decBytes));
        result.code = code;
        return result;
    }

    async function ucInitConfig(state, gameId, force) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "uc_platform");
        if (!cfg) throw new Error("当前游戏未配置九游渠道");
        const gs = getGameState(state, gid);
        const dev = ensureUcDevice(state, gid);
        if (!force && dev.si) return dev;
        try {
            const skRes = await ucCallApi(cfg, dev, "system.getSecurityKey", {});
            if (skRes && skRes.state && Number(skRes.state.code) === 1 && isPlainObject(skRes.data)) {
                const secKey = String(skRes.data.securityKey || "");
                const bar = secKey.indexOf("|");
                if (bar > 0) {
                    const ver = parseInt(secKey.slice(0, bar), 10);
                    const b64 = secKey.slice(bar + 1);
                    if (Number.isInteger(ver) && b64) {
                        parseDerRsaSpki(b64); // validate before persisting
                        dev.rsaVer = ver;
                        dev.rsaPubKeyB64 = b64;
                    }
                }
                const wf = String(skRes.data.device || skRes.data.crcCode || "");
                if (wf) dev.werewolf = wf;
            }
        } catch (_) {}
        const siRes = await ucCallApi(cfg, dev, "si.apply", {});
        if (siRes && siRes.state && Number(siRes.state.code) === 1 && isPlainObject(siRes.data) && siRes.data.si) {
            dev.si = String(siRes.data.si);
        }
        gs.devices.uc = dev;
        saveState(state);
        return dev;
    }

    function ucAppendRedirectUri(rawUrl, cbUrl) {
        const u = String(rawUrl || "").trim();
        if (!u || !cbUrl) return u;
        const enc = encodeURIComponent(cbUrl);
        if (/([?&])redirect_uri=[^&#]*/i.test(u)) {
            return u.replace(/([?&])redirect_uri=[^&#]*/i, "$1redirect_uri=" + enc);
        }
        const hashIdx = u.indexOf("#");
        const base = hashIdx >= 0 ? u.slice(0, hashIdx) : u;
        const hash = hashIdx >= 0 ? u.slice(hashIdx) : "";
        const sep = base.indexOf("?") >= 0 ? "&" : "?";
        return base + sep + "redirect_uri=" + enc + hash;
    }

    function ucBuildRecheckReply(state, gid, action, sc, res, stMsg) {
        const d = isPlainObject(res && res.data) ? res.data : {};
        const rawUrl = String(d.authUrl || d.auth_url || "").trim();
        if (!rawUrl) {
            return { ok: false, error: "触发九游安全风控(code=" + sc + ")，未返回验证地址，请稍后重试" };
        }
        const rid = randomHex(12);
        const finalUrl = ucAppendRedirectUri(rawUrl, "https://mgbsdk.matrix.netease.com/netease-panel/uc-recheck-cb");
        state.pendingUcRecheck = { rid, authCode: "", createdAt: Date.now() };
        saveState(state);
        log("uc recheck", "game=" + gid + " action=" + action + " code=" + sc);
        return {
            ok: false,
            needRecheck: true,
            rid,
            recheckCode: sc,
            authUrl: finalUrl,
            msg: String(stMsg || "触发九游二次安全验证"),
        };
    }

    async function ucSendSms(state, gameId, mobile, countryCode, authCode) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "uc_platform");
        if (!cfg) return { ok: false, error: "当前游戏未配置九游渠道" };
        const m = String(mobile || "").trim();
        const cc = String(countryCode || "86").trim() || "86";
        const ac = String(authCode || "").trim();
        if (!m) return { ok: false, error: "请输入手机号" };
        const dev = await ucInitConfig(state, gid, false);
        const reqData = { mobile: m, countryCode: cc };
        if (ac) reqData.authCode = ac;
        const res = await ucCallApi(cfg, dev, "unifiedAccount.sendSmsCode", reqData);
        const st = (res && res.state) || {};
        const sc1 = Number(st.code);
        if (sc1 === 1) return { ok: true };
        if (sc1 === 112 || sc1 === 113 || sc1 === 213) {
            return ucBuildRecheckReply(state, gid, "send_sms", sc1, res, st.msg);
        }
        // If SI or key expired, re-init once and retry
        if (sc1 !== 1 && dev.si && !ac) {
            dev.rsaVer = CHANNEL_COMMON.uc.initRsaVer;
            dev.rsaPubKeyB64 = CHANNEL_COMMON.uc.initRsaPubKeyB64;
            dev.si = "";
            await ucInitConfig(state, gid, true);
            const retry = await ucCallApi(cfg, dev, "unifiedAccount.sendSmsCode", reqData);
            const st2 = (retry && retry.state) || {};
            const sc2 = Number(st2.code);
            if (sc2 === 1) return { ok: true };
            if (sc2 === 112 || sc2 === 113 || sc2 === 213) {
                return ucBuildRecheckReply(state, gid, "send_sms", sc2, retry, st2.msg);
            }
            return { ok: false, error: String(st2.msg || ("发送失败 code=" + st2.code)) };
        }
        return { ok: false, error: String(st.msg || ("发送失败 code=" + st.code)) };
    }


    function ucFormatAidLabel(a, idx) {
        if (!isPlainObject(a)) return "小号 " + ((idx || 0) + 1);
        const rem = String(a.accountRemark || "").trim();
        const desc = String(a.description || "").trim();
        const sub = String(a.subDescription || "").trim();
        const alias = String(a.accountAlias || "").trim();
        let rolePart = "";
        if (typeof a.accountRoleInfo === "string" && a.accountRoleInfo.trim().charAt(0) === "{") {
            try {
                const ri = JSON.parse(a.accountRoleInfo);
                const rParts = [ri.zoneName, ri.roleName, ri.roleLevel ? ("Lv." + ri.roleLevel) : ""].filter(Boolean);
                if (rParts.length) rolePart = rParts.join(" ");
            } catch (_) {}
        }
        const parts = [];
        for (const p of [rem, desc, sub, rolePart, alias]) {
            if (p && parts.indexOf(p) === -1) parts.push(p);
        }
        if (parts.length === 0) return String(a.accountId || ("小号 " + ((idx || 0) + 1)));
        return parts.slice(0, 2).join(" · ");
    }

    function ucNormalizeAidList(rawList) {
        const out = [];
        const seen = {};
        const list = Array.isArray(rawList) ? rawList : [];
        for (let i = 0; i < list.length; i++) {
            const a = list[i];
            const id = String((a && a.accountId) || "").trim();
            if (!id || seen[id]) continue;
            seen[id] = 1;
            out.push({
                subOpenId: id,
                nickName: ucFormatAidLabel(a, out.length),
            });
        }
        return out;
    }

    async function ucFetchAllSubAccounts(cfg, dev, serviceTicket, initialList, initialTotal) {
        const st = String(serviceTicket || "").trim();
        let allRaw = Array.isArray(initialList) ? initialList.slice() : [];
        let total = Number(initialTotal || 0);
        if (!st) return ucNormalizeAidList(allRaw);

        if (allRaw.length === 0) {
            try {
                const r1 = await ucCallApi(cfg, dev, "unifiedAccount.loginAccountSwitch", { serviceTicket: st });
                if (r1 && Number((r1.state || {}).code) === 1 && isPlainObject(r1.data)) {
                    if (Array.isArray(r1.data.accountList)) allRaw = r1.data.accountList.slice();
                    total = Number(r1.data.totalCount || allRaw.length);
                }
            } catch (_) {}
        }
        if (allRaw.length === 0) {
            try {
                const rp1 = await ucCallApi(cfg, dev, "unifiedAccount.pageQueryGameAccount", {
                    serviceTicket: st,
                    page: 1,
                    size: 10,
                });
                if (rp1 && Number((rp1.state || {}).code) === 1 && isPlainObject(rp1.data)) {
                    if (Array.isArray(rp1.data.accountList)) allRaw = rp1.data.accountList.slice();
                    total = Number(rp1.data.totalCount || allRaw.length);
                }
            } catch (_) {}
        }
        for (let page = 2; page <= 5 && ((total > allRaw.length) || (total === 0 && allRaw.length >= (page - 1) * 10)); page++) {
            try {
                const rp = await ucCallApi(cfg, dev, "unifiedAccount.pageQueryGameAccount", {
                    serviceTicket: st,
                    page,
                    size: 10,
                });
                if (!rp || Number((rp.state || {}).code) !== 1 || !isPlainObject(rp.data)) break;
                const more = Array.isArray(rp.data.accountList) ? rp.data.accountList : [];
                if (rp.data.totalCount) total = Number(rp.data.totalCount);
                if (more.length === 0) break;
                allRaw = allRaw.concat(more);
                if (more.length < 10) break;
            } catch (_) {
                break;
            }
        }
        return ucNormalizeAidList(allRaw);
    }

    async function ucLoginByServiceTicket(cfg, dev, serviceTicket, accountId, refreshToken) {
        const req = {
            clusterCode: "",
            serviceTicket: String(serviceTicket || ""),
            accountId: String(accountId || ""),
            silent: false,
        };
        if (refreshToken) req.refreshToken = String(refreshToken);
        return ucCallApi(cfg, dev, "unifiedAccount.loginByServiceTicket", req);
    }

    async function ucSwitchSubAccount(state, gameId, targetAid) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "uc_platform");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "uc_platform");
        const sub = String(targetAid || "").trim();
        if (!cfg || !c || !sub) return { ok: false, error: "参数无效" };
        if (!c.serviceTicket) return { ok: false, error: "当前账号缺少 serviceTicket，请重新短信登录一次以启用切小号" };
        const dev = await ucInitConfig(state, gid, false);
        const res = await ucLoginByServiceTicket(cfg, dev, c.serviceTicket, sub, c.refreshToken || "");
        const st = (res && res.state) || {};
        const d = isPlainObject(res && res.data) ? res.data : {};
        if (Number(st.code) !== 1 || !d.sid) {
            return { ok: false, error: String(st.msg || ("切小号失败 code=" + st.code)) };
        }
        const now = Math.floor(Date.now() / 1000);
        const aid = String(d.accountId || d.ucid || sub).trim();
        const found = (c.subAccounts || []).find((s) => s.subOpenId === aid || s.subOpenId === sub);
        const baseNick = String(c.mobile || d.mobile || c.passportKey || "").trim();
        const subLabel = found ? found.nickName : (isPlainObject(d.accountInfo) ? ucFormatAidLabel(d.accountInfo, 0) : aid);
        const cred = Object.assign({}, c, {
            sid: String(d.sid),
            accountId: aid,
            refreshToken: String(d.refreshToken || c.refreshToken || ""),
            serviceTicket: String(d.serviceTicket || c.serviceTicket || ""),
            sidExpireTime: now + Number(d.timeout || 86400),
            nick: baseNick && baseNick !== subLabel ? (baseNick + "-" + subLabel) : subLabel,
            updatedAt: Date.now(),
        });
        saveChannelCred(gs, "uc_platform", cred);
        saveState(state);
        return { ok: true, nick: cred.nick };
    }

    async function ucLoginBySms(state, gameId, mobile, smsCode, countryCode, authCode) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "uc_platform");
        if (!cfg) return { ok: false, error: "当前游戏未配置九游渠道" };
        const m = String(mobile || "").trim();
        const code = String(smsCode || "").trim();
        const cc = String(countryCode || "86").trim() || "86";
        const ac = String(authCode || "").trim();
        if (!m || !code) return { ok: false, error: "请输入手机号和验证码" };
        const dev = await ucInitConfig(state, gid, false);
        const gs = getGameState(state, gid);
        const loginReqData = {
            mobile: m,
            countryCode: cc,
            smsCode: code,
            loginType: 1,
        };
        if (ac) loginReqData.authCode = ac;
        let res = await ucCallApi(cfg, dev, "unifiedAccount.loginBySmsCode", loginReqData);
        let st = (res && res.state) || {};
        let sc = Number(st.code);
        let preSubs = [];
        let st214 = "";
        let mob214 = m;

        if (sc === 214) {
            const d214 = isPlainObject(res.data) ? res.data : {};
            st214 = String(d214.serviceTicket || "");
            mob214 = String(d214.mobile || m);
            const rawList = Array.isArray(d214.accountList) ? d214.accountList : [];
            preSubs = await ucFetchAllSubAccounts(cfg, dev, st214, rawList, d214.totalCount);
            if (preSubs.length === 0) {
                return { ok: false, error: "未获取到可用的九游小号列表" };
            }
            const prevCred = findChannelCredById(gs, "uc_platform", mob214) || findChannelCredById(gs, "uc_platform", m) || {};
            const target = (prevCred.accountId && preSubs.find((s) => s.subOpenId === String(prevCred.accountId))) || preSubs[0];
            res = await ucCallApi(cfg, dev, "unifiedAccount.loginBySmsCode", {
                mobile: m,
                countryCode: cc,
                smsCode: code,
                loginType: 1,
                serviceTicket: st214,
                accountId: target.subOpenId,
            });
            st = (res && res.state) || {};
            sc = Number(st.code);
        }

        if (sc === 1) {
            const d = isPlainObject(res.data) ? res.data : {};
            const sid = String(d.sid || "").trim();
            const aid = String(d.accountId || d.ucid || "").trim();
            if (!sid || !aid) return { ok: false, error: "九游未返回 sid 或 accountId" };
            const timeout = Number(d.timeout || 86400);
            const savedSt = String(d.serviceTicket || st214 || "").trim();
            const mob = String(d.mobile || mob214 || m || "").trim();
            const passportKey = mob || String(d.localId || "") || aid;
            let subAccounts = [];
            if (savedSt) {
                subAccounts = await ucFetchAllSubAccounts(cfg, dev, savedSt, null, 0);
            }
            if (preSubs.length > subAccounts.length) subAccounts = preSubs;
            if (subAccounts.length === 0 && isPlainObject(d.accountInfo) && d.accountInfo.accountId) {
                subAccounts = ucNormalizeAidList([d.accountInfo]);
            }
            const curSub = subAccounts.find((s) => s.subOpenId === aid);
            const subLabel = curSub ? curSub.nickName : (isPlainObject(d.accountInfo) ? ucFormatAidLabel(d.accountInfo, 0) : "");
            const baseNick = mob || String(d.nickName || d.userName || aid);
            const nick = subLabel && subLabel !== baseNick ? (baseNick + "-" + subLabel) : baseNick;
            saveChannelCred(gs, "uc_platform", {
                sid,
                accountId: aid,
                passportKey,
                mobile: mob,
                refreshToken: String(d.refreshToken || ""),
                serviceTicket: savedSt,
                subAccounts,
                sidExpireTime: Math.floor(Date.now() / 1000) + timeout,
                nick,
                updatedAt: Date.now(),
            });
            gs.activeMode = "uc_platform";
            saveState(state);
            const tip = subAccounts.length > 1 ? ("共 " + subAccounts.length + " 个小号，可在面板切换") : "已切换当前模式为九游";
            notify((game ? game.name : gid) + " 九游 登录成功", nick, tip);
            return { ok: true, nick };
        }
        if (sc === 112 || sc === 113 || sc === 213) {
            return ucBuildRecheckReply(state, gid, "login", sc, res, st.msg);
        }
        return { ok: false, error: String(st.msg || ("登录失败 code=" + st.code)) };
    }

    async function prepareUcSession(state, gameId, forceRefresh) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "uc_platform");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "uc_platform");
        if (!cfg || !c || (!c.sid && !c.refreshToken)) return null;
        const cred = Object.assign({}, c);
        const now = Math.floor(Date.now() / 1000);
        let diag = "cached";

        const needRefresh = Boolean(forceRefresh) || !cred.sid || !cred.accountId || (cred.sidExpireTime > 0 && now >= cred.sidExpireTime - 300);
        if (needRefresh) {
            let refreshed = false;
            let dev = null;
            if (cred.refreshToken && cred.sid) {
                try {
                    dev = await ucInitConfig(state, gid, false);
                    const res = await ucCallApi(cfg, dev, "ucid.user.refreshLogin", {
                        sid: cred.sid,
                        refreshToken: cred.refreshToken,
                    });
                    const st = (res && res.state) || {};
                    const d = isPlainObject(res && res.data) ? res.data : {};
                    if (Number(st.code) === 1 && d.sid) {
                        cred.sid = String(d.sid);
                        if (d.accountId || d.ucid) cred.accountId = String(d.accountId || d.ucid);
                        if (d.refreshToken) cred.refreshToken = String(d.refreshToken);
                        if (d.serviceTicket) cred.serviceTicket = String(d.serviceTicket);
                        cred.sidExpireTime = now + Number(d.timeout || 86400);
                        cred.updatedAt = Date.now();
                        refreshed = true;
                        diag = "rt_ok";
                    }
                } catch (_) {}
            }
            if (!refreshed && cred.serviceTicket && cred.accountId) {
                try {
                    if (!dev) dev = await ucInitConfig(state, gid, false);
                    const res = await ucLoginByServiceTicket(cfg, dev, cred.serviceTicket, cred.accountId, cred.refreshToken || "");
                    const st = (res && res.state) || {};
                    const d = isPlainObject(res && res.data) ? res.data : {};
                    if (Number(st.code) === 1 && d.sid) {
                        cred.sid = String(d.sid);
                        if (d.accountId || d.ucid) cred.accountId = String(d.accountId || d.ucid);
                        if (d.refreshToken) cred.refreshToken = String(d.refreshToken);
                        if (d.serviceTicket) cred.serviceTicket = String(d.serviceTicket);
                        cred.sidExpireTime = now + Number(d.timeout || 86400);
                        cred.updatedAt = Date.now();
                        refreshed = true;
                        diag = "st_ok";
                    }
                } catch (_) {}
            }
            if (refreshed && forceRefresh && cred.serviceTicket) {
                try {
                    if (!dev) dev = await ucInitConfig(state, gid, false);
                    const subs = await ucFetchAllSubAccounts(cfg, dev, cred.serviceTicket, null, 0);
                    if (subs.length > 0) cred.subAccounts = subs;
                } catch (_) {}
            }
            if (refreshed) {
                saveChannelCred(gs, "uc_platform", cred);
                saveState(state);
            }
        }

        if (!cred.sid || !cred.accountId) return null;
        return {
            channel: "uc_platform",
            loginChannel: String(cfg.login_channel || "uc_platform"),
            appChannel: String(cfg.app_channel || "uc_platform"),
            sdkVersion: cfg.sdk_version,
            uid: String(cred.accountId),
            session: String(cred.sid),
            escapeSlash: true,
            extraReq: { is_unisdk_guest: 0, get_access_token: "1", realname: JSON.stringify({ realname_type: 0, age: 22 }) },
            extraSeed: { realname: JSON.stringify({ realname_type: 0, age: 22 }) },
            diag,
        };
    }

    // ── Channel 8: Kuaishou / 快手 (OAuth2 + Game Cloud SDK) ──

    function ensureKuaishouDevice(state, gameId) {
        const gs = getGameState(state, gameId);
        let d = isPlainObject(gs.devices.kuaishou_new) ? gs.devices.kuaishou_new : null;
        if (!d || !d.did || !d.udid) {
            d = {
                did: "ANDROID_" + randomHex(16),
                udid: randomUuid(),
            };
            gs.devices.kuaishou_new = d;
            saveState(state);
        }
        return d;
    }

    function kuaishouCallbackPrefix(cfg) {
        const pkg = String((cfg && cfg.package_name) || "").trim();
        return pkg ? pkg + "://login/result" : "";
    }

    function kuaishouBuildLoginUrl(cfg, forceLogin) {
        const kc = CHANNEL_COMMON.kuaishou;
        const appId = String((cfg && cfg.app_id) || "").trim();
        const redirectUri = kuaishouCallbackPrefix(cfg);
        if (!appId || !redirectUri) throw new Error("缺少快手渠道参数");
        const query =
            "app_id=" + encodeURIComponent(appId) +
            "&response_type=code" +
            "&state=1234" +
            "&scope=" + encodeURIComponent(kc.defaultScope) +
            "&redirect_uri=" + encodeURIComponent(redirectUri);
        if (forceLogin) {
            const followUrl = "https://open.kuaishou.com/oauth2/web/api/redirect?" + query;
            const stsUrl = "https://open.kuaishou.com/oauth2/web/api/sts?followUrl=" + encodeURIComponent(followUrl);
            return "https://open.kuaishou.com/web/oauth/login?sid=kuaishou.oauth&callback=" + encodeURIComponent(stsUrl);
        }
        return kc.oauthAuthorizeUrl + "?" + query;
    }

    function kuaishouMatchCallbackLocation(state, loc) {
        const raw = String(loc || "").trim();
        if (!raw) return null;
        const m = /^([a-z0-9._-]+):\/\/login\/result(?:\?([^#]*))?$/i.exec(raw);
        if (!m) return null;
        const schemePkg = m[1].toLowerCase();
        const qs = m[2] || "";
        let targetGid = "";
        for (const gid of Object.keys(GAMES)) {
            const cfg = getChannelCfg(gid, "kuaishou_new");
            if (cfg && String(cfg.package_name || "").trim().toLowerCase() === schemePkg) {
                targetGid = gid;
                break;
            }
        }
        if (!targetGid) {
            const pk = state && isPlainObject(state.pendingKuaishou) ? state.pendingKuaishou : null;
            if (pk && pk.gameId && Date.now() - Number(pk.createdAt || 0) < 10 * 60 * 1000) {
                targetGid = resolveGameId(pk.gameId);
            } else {
                return null;
            }
        }
        return PANEL_BASE + "/kuaishou/callback/" + encodeURIComponent(targetGid) + (qs ? "?" + qs : "");
    }

    function kuaishouBuildHeaders(cfg, dev, contentType, gameToken, gameId) {
        const kc = CHANNEL_COMMON.kuaishou;
        const appId = String((cfg && cfg.app_id) || "").trim();
        const pkg = String((cfg && cfg.package_name) || "").trim();
        const did = String((dev && dev.did) || "").trim();
        const cookieParts = ["app_id=" + appId];
        if (did) cookieParts.push("did=" + did);
        cookieParts.push("language=zh-CN");
        if (gameToken) cookieParts.push("game_token=" + gameToken);
        if (gameId) cookieParts.push("game_id=" + gameId);

        const headers = {};
        if (contentType) headers["Content-Type"] = contentType;
        headers["Cookie"] = cookieParts.join("; ");
        headers["device-id"] = did;
        headers["kanas-device-id"] = did;
        headers["os"] = "ANDROID_PHONE";
        headers["os-version"] = "14";
        headers["device-model"] = "Pixel+6";
        headers["device-rom"] = "Android";
        headers["network-type"] = "WIFI";
        headers["sdk-version"] = kc.defaultAllinSdkVersion;
        headers["kwai-sdk-version"] = kc.defaultKwaiSdkVersion;
        headers["app-version"] = String((cfg && cfg.version_name) || "1.0.0");
        headers["app-version-code"] = String((cfg && cfg.version_code) || "100");
        headers["packageName"] = pkg;
        headers["channel"] = "ks";
        headers["user-agent"] = "game-cloud-sdk";
        headers["sdk-branch"] = "fixLoginRiskControl";
        headers["locale"] = "zh_CN";
        headers["context-app-id"] = appId;
        return headers;
    }

    function kuaishouRealnameType(certificated, adult) {
        if (!certificated) return 2;
        return adult ? 0 : 1;
    }

    function kuaishouParseUserInfo(obj) {
        if (!isPlainObject(obj)) return null;
        const nick = String(obj.user_name || "").trim();
        const hasRealnameFields = Object.prototype.hasOwnProperty.call(obj, "certificated") ||
            Object.prototype.hasOwnProperty.call(obj, "adult");
        if (!nick && !hasRealnameFields) return null;
        return {
            nick,
            certificated: obj.certificated !== false,
            adult: obj.adult !== false,
        };
    }

    async function kuaishouExchangeOauthCode(cfg, dev, code) {
        const kc = CHANNEL_COMMON.kuaishou;
        const body = JSON.stringify({ code: String(code || "") });
        const resp = await fetchDirect(
            kc.gameApiHost + kc.pathGameLogin,
            "POST",
            kuaishouBuildHeaders(cfg, dev, "application/json; charset=utf-8", "", ""),
            body
        );
        if (Number(resp.statusCode) !== 200) {
            throw new Error("快手登录接口异常 (HTTP " + resp.statusCode + ")");
        }
        let json = null;
        try { json = JSON.parse(String(resp.body || "")); } catch (_) {
            throw new Error("快手登录响应解析失败");
        }
        const result = Number(json && json.result !== undefined ? json.result : -1);
        if (result !== 1) {
            const errMsg = String((json && json.error_msg) || "").trim() ||
                (result === 100201116 ? "该快手账号已被封禁" : "快手登录失败 (code=" + result + ")");
            throw new Error(errMsg);
        }
        const gameId = String((json && json.game_id) || "").trim();
        const gameToken = String((json && json.game_token) || "").trim();
        if (!gameId || !gameToken) throw new Error("快手登录未返回有效凭据");
        return {
            gameId,
            gameToken,
            refreshToken: String((json && json.refresh_token) || "").trim(),
            userInfo: kuaishouParseUserInfo(json && json.user_info),
        };
    }

    async function kuaishouRefreshGameToken(cfg, dev, refreshToken, gameId) {
        const kc = CHANNEL_COMMON.kuaishou;
        const form = encodeForm({
            refresh_token: String(refreshToken || ""),
            game_id: String(gameId || ""),
        });
        const resp = await fetchDirect(
            kc.gameApiHost + kc.pathRefreshToken,
            "POST",
            kuaishouBuildHeaders(cfg, dev, "application/x-www-form-urlencoded", "", ""),
            form
        );
        if (Number(resp.statusCode) !== 200) {
            throw new Error("快手续期异常 (HTTP " + resp.statusCode + ")");
        }
        let json = null;
        try { json = JSON.parse(String(resp.body || "")); } catch (_) {
            throw new Error("快手续期响应解析失败");
        }
        const result = Number(json && json.result !== undefined ? json.result : -1);
        if (result !== 1) throw new Error("快手续期失败 (code=" + result + ")");
        const newToken = String((json && json.game_token) || "").trim();
        if (!newToken) throw new Error("快手续期未返回有效 token");
        return {
            gameId: String((json && json.game_id) || "").trim() || String(gameId || ""),
            gameToken: newToken,
            refreshToken: String((json && json.refresh_token) || "").trim(),
            userInfo: kuaishouParseUserInfo(json && json.user_info),
        };
    }

    async function kuaishouQueryUserInfo(cfg, dev, gameId, gameToken) {
        const kc = CHANNEL_COMMON.kuaishou;
        const url = kc.gameApiHost + kc.pathUserInfo + "?game_id=" + encodeURIComponent(String(gameId || ""));
        const resp = await fetchDirect(
            url,
            "GET",
            kuaishouBuildHeaders(cfg, dev, "", gameToken, gameId)
        );
        if (Number(resp.statusCode) !== 200) return null;
        let json = null;
        try { json = JSON.parse(String(resp.body || "")); } catch (_) { return null; }
        if (Number(json && json.result !== undefined ? json.result : -1) !== 1) return null;
        return kuaishouParseUserInfo(json);
    }

    async function handleKuaishouCallback(state, gameId, q) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "kuaishou_new");
        if (!cfg) return { ok: false, gameId: gid, error: "当前游戏未配置快手渠道" };
        const code = String((q && q.code) || "").trim();
        if (!code) {
            const errMsg = String((q && (q.error_description || q.error)) || "快手授权失败：未获取到授权码").trim();
            return { ok: false, gameId: gid, error: errMsg };
        }
        try {
            const dev = ensureKuaishouDevice(state, gid);
            const loginRes = await kuaishouExchangeOauthCode(cfg, dev, code);
            let userInfo = loginRes.userInfo;
            if (!userInfo) {
                try {
                    userInfo = await kuaishouQueryUserInfo(cfg, dev, loginRes.gameId, loginRes.gameToken);
                } catch (_) {
                    userInfo = null;
                }
            }
            if (!userInfo) userInfo = { nick: "", certificated: true, adult: true };
            const nick = userInfo.nick || loginRes.gameId;
            const gs = getGameState(state, gid);
            const prevEntry = getChannelBucket(gs, "kuaishou_new").list.find((e) => e.id === loginRes.gameId);
            const prevRefresh = prevEntry && isPlainObject(prevEntry.cred) ? String(prevEntry.cred.refreshToken || "") : "";
            saveChannelCred(gs, "kuaishou_new", {
                gameId: loginRes.gameId,
                gameToken: loginRes.gameToken,
                refreshToken: loginRes.refreshToken || prevRefresh,
                nick,
                certificated: Boolean(userInfo.certificated),
                adult: Boolean(userInfo.adult),
                realnameType: kuaishouRealnameType(userInfo.certificated, userInfo.adult),
                updatedAt: Date.now(),
            });
            gs.activeMode = "kuaishou_new";
            state.panelGame = gid;
            delete state.pendingKuaishou;
            saveState(state);
            notify((game ? game.name : gid) + " 快手 登录成功", nick, "已切换当前模式为快手");
            return { ok: true, gameId: gid, nick };
        } catch (err) {
            return { ok: false, gameId: gid, error: formatErr(err) };
        }
    }

    async function prepareKuaishouSession(state, gameId, forceRefresh) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "kuaishou_new");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "kuaishou_new");
        if (!cfg || !c) return null;
        const appId = String(cfg.app_id || "").trim();
        const pkg = String(cfg.package_name || "").trim();
        if (!appId || !pkg) return null;

        const kc = CHANNEL_COMMON.kuaishou;
        const dev = ensureKuaishouDevice(state, gid);
        const cred = Object.assign({}, c);

        let ksGameId = String(cred.gameId || "").trim();
        let gameToken = String(cred.gameToken || "").trim();
        let refreshToken = String(cred.refreshToken || "").trim();
        let nick = String(cred.nick || "").trim();
        let realnameType = Number.isFinite(Number(cred.realnameType)) ? Number(cred.realnameType) : 0;
        let diag = "kuaishou_cached";

        if (!ksGameId || !gameToken) return null;

        if (refreshToken) {
            try {
                const refreshed = await kuaishouRefreshGameToken(cfg, dev, refreshToken, ksGameId);
                if (refreshed.gameId) ksGameId = refreshed.gameId;
                gameToken = refreshed.gameToken;
                if (refreshed.refreshToken) refreshToken = refreshed.refreshToken;
                if (refreshed.userInfo) {
                    if (refreshed.userInfo.nick) nick = refreshed.userInfo.nick;
                    realnameType = kuaishouRealnameType(refreshed.userInfo.certificated, refreshed.userInfo.adult);
                    cred.certificated = Boolean(refreshed.userInfo.certificated);
                    cred.adult = Boolean(refreshed.userInfo.adult);
                    cred.realnameType = realnameType;
                }
                cred.gameId = ksGameId;
                cred.gameToken = gameToken;
                cred.refreshToken = refreshToken;
                if (nick) cred.nick = nick;
                cred.updatedAt = Date.now();
                saveChannelCred(gs, "kuaishou_new", cred);
                saveState(state);
                diag = "kuaishou_refreshed";
            } catch (_) {}
        } else if (forceRefresh) {
            try {
                const ui = await kuaishouQueryUserInfo(cfg, dev, ksGameId, gameToken);
                if (ui) {
                    if (ui.nick) { nick = ui.nick; cred.nick = nick; }
                    realnameType = kuaishouRealnameType(ui.certificated, ui.adult);
                    cred.certificated = Boolean(ui.certificated);
                    cred.adult = Boolean(ui.adult);
                    cred.realnameType = realnameType;
                    cred.updatedAt = Date.now();
                    saveChannelCred(gs, "kuaishou_new", cred);
                    saveState(state);
                    diag = "kuaishou_info_ok";
                }
            } catch (_) {}
        }

        const loginCh = String(cfg.login_channel || "kuaishou_new");
        const appCh = String(cfg.app_channel || kc.defaultAppChannel);
        const realname = JSON.stringify({ realname_type: realnameType });
        return {
            channel: "kuaishou_new",
            loginChannel: loginCh,
            appChannel: appCh,
            sdkVersion: String(cfg.sdk_version || kc.defaultSdkVersion),
            uid: ksGameId,
            session: gameToken,
            escapeSlash: true,
            extraReq: { is_unisdk_guest: 0, get_access_token: "1", realname },
            extraSeed: { realname },
            diag,
        };
    }

    async function handleKuaishouOauthResponse(response) {
        const state = await loadState();
        const loc = getHeader(response.headers, "Location");
        if (loc) {
            const cbUrl = kuaishouMatchCallbackLocation(state, loc);
            if (cbUrl) {
                const hdrs = Object.assign({}, response.headers || {});
                const locKey = findHeaderKey(hdrs, "Location") || "Location";
                hdrs[locKey] = cbUrl;
                response.headers = hdrs;
                return response;
            }
        }
        if (typeof response.body === "string" && response.body.trim().startsWith("{")) {
            try {
                const obj = JSON.parse(response.body);
                if (isPlainObject(obj) && typeof obj.location === "string") {
                    const cbUrl = kuaishouMatchCallbackLocation(state, obj.location);
                    if (cbUrl) {
                        obj.location = cbUrl;
                        return setModifiedJsonBody(response, JSON.stringify(obj));
                    }
                }
            } catch (_) {}
        }
        return response;
    }

    // ── Channel 9: 233 乐园 (AES-128-ECB + Direct 233leyuan) ──

    function ensureM233Device(state, gameId) {
        const gs = getGameState(state, gameId);
        const prev = isPlainObject(gs.devices.m233) ? gs.devices.m233 : null;
        if (prev && prev.udid && prev.imei && String(prev.onlyId || "").length >= 16) {
            const sp0 = getDeviceSpoofProfile(state);
            return sp0 ? Object.assign({}, prev, { model: sp0.model, brand: sp0.brand.toLowerCase() }) : prev;
        }
        const dev = {
            udid: randomUuid(),
            imei: "86" + randomDigits(13),
            onlyId: randomHex(16),
            model: "ALN-AL00",
            brand: "huawei",
        };
        gs.devices.m233 = dev;
        saveState(state);
        const m233Spoof = getDeviceSpoofProfile(state);
        return m233Spoof ? Object.assign({}, dev, { model: m233Spoof.model, brand: m233Spoof.brand.toLowerCase() }) : dev;
    }

    function m233EncryptKey(onlyId) {
        const s = String(onlyId || "");
        let out = "";
        for (let i = 0; i < s.length && out.length < 16; i += 2) out += s[i];
        while (out.length < 16) out += "0";
        return new Uint8Array(utf8ToBytes(out));
    }

    function m233DecryptKey(onlyId) {
        const s = String(onlyId || "");
        let odd = "";
        for (let i = 1; i < s.length && odd.length < 16; i += 2) odd += s[i];
        let rev = odd.split("").reverse().join("");
        while (rev.length < 16) rev += "0";
        return new Uint8Array(utf8ToBytes(rev));
    }

    async function m233CombinePost(cfg, dev, path, bodyObj, extraHeaders) {
        const mc = CHANNEL_COMMON.m233;
        const onlyId = String(dev.onlyId || "");
        const headers = Object.assign({
            appKey: String(cfg.app_key || "").trim(),
            cpId: String(cfg.cp_id || "").trim() || mc.defaultCpId,
            gamePackageName: String(cfg.package_name || "").trim(),
            selfPackageName: "com.meta.box",
            appVersionCode: "0",
            gameVersionCode: String(cfg.version_code !== undefined ? cfg.version_code : mc.defaultVersionCode),
            sdkVersion: String(cfg.mpg_sdk_version || mc.defaultMpgSdkVersion),
            onlyId,
            env: "system",
            metapaychannel: "",
            "Content-Type": "text/plain",
            "Ed-Version": mc.edVersion,
        }, extraHeaders || {});

        const plainBytes = new Uint8Array(utf8ToBytes(JSON.stringify(bodyObj || {})));
        const encryptedBody = base64EncodeBytes(aes128EcbEncrypt(plainBytes, m233EncryptKey(onlyId)));
        const resp = await fetchDirect(mc.combineBaseUrl + path, "POST", headers, encryptedBody);
        const rawText = String(resp.body || "").trim();
        if (!rawText) throw new Error("233 乐园服务返回空响应 (HTTP " + resp.statusCode + ")");

        const edVer = getHeader(resp.headers, "Ed-Version").trim();
        let jsonText = rawText;
        if (edVer.toUpperCase() === mc.edVersion || !rawText.startsWith("{")) {
            try {
                const cipher = base64DecodeBytes(rawText);
                jsonText = bytesToUtf8(aes128EcbDecrypt(cipher, m233DecryptKey(onlyId)));
            } catch (_) {
                jsonText = rawText;
            }
        }
        let root = null;
        try { root = JSON.parse(jsonText); } catch (_) {
            throw new Error("233 乐园服务响应解析失败 (HTTP " + resp.statusCode + ")");
        }
        const code = Number(root && root.code !== undefined ? root.code : -1);
        if (code !== 200) {
            throw new Error(String((root && root.message) || ("233 乐园校验失败 (code=" + code + ")")));
        }
        if (!isPlainObject(root && root.data)) throw new Error("233 乐园服务响应缺少 data");
        return root.data;
    }

    function m233ParseAccount(data, fallbackCombineToken) {
        const myInfo = isPlainObject(data && data.myInfo) ? data.myInfo : null;
        const uuid = String((myInfo && myInfo.uuid) || (data && data.uuid) || "").trim();
        const sessionId = String((myInfo && myInfo.sessionId) || "").trim();
        const combineToken = String((data && data.combineToken) || "").trim() || String(fallbackCombineToken || "");
        const nickname = String((myInfo && myInfo.nickname) || "").trim();
        const isRealName = Boolean(myInfo && myInfo.bindIdCard === true);
        const age = Number((myInfo && myInfo.age) || 0) || 0;
        if (!uuid || !sessionId) throw new Error("233 乐园未返回有效会话凭据");
        return { uuid, combineToken, sessionId, nickname, isRealName, age };
    }

    async function m233ExchangeSsoToken(cfg, dev, authToken) {
        const data = await m233CombinePost(cfg, dev, CHANNEL_COMMON.m233.pathSsoCheck, { authToken });
        return m233ParseAccount(data, "");
    }

    async function m233RefreshAccount(cfg, dev, uuid, combineToken, sessionId) {
        if (combineToken) {
            try {
                const data = await m233CombinePost(cfg, dev, CHANNEL_COMMON.m233.pathAccountCheck, {}, {
                    uuid,
                    Authorization: combineToken,
                });
                return m233ParseAccount(data, combineToken);
            } catch (err) {
                if (!sessionId) throw err;
            }
        }
        if (sessionId) {
            const data = await m233CombinePost(cfg, dev, CHANNEL_COMMON.m233.pathAccountCheck, {}, {
                uuid,
                sessionId,
            });
            return m233ParseAccount(data, combineToken);
        }
        throw new Error("233 乐园缺少续期凭据");
    }

    async function m233AppRequest(dev, path, bodyObj, opts) {
        const mc = CHANNEL_COMMON.m233;
        const onlyId = String((dev && dev.onlyId) || "");
        if (!onlyId) throw new Error("233 乐园设备标识缺失");
        const encrypted = Boolean(opts && opts.encrypted);
        const headers = Object.assign({
            uuid: "",
            onlyId,
            appVersionCode: mc.appVersionCode,
            channelId: "official",
            apkChannelId: "official",
            iosAndroid: "a",
            selfPackageName: "com.meta.box",
            supportAbi: "2",
            appAbi: "2",
            deviceBrand: String((dev && dev.brand) || "huawei"),
            deviceModel: String((dev && dev.model) || "ALN-AL00"),
            systemVersion: "13",
            systemVersionCode: "33",
            "Content-Type": encrypted ? "text/plain" : "application/json; charset=UTF-8",
            Accept: "application/json",
        }, (opts && opts.headers) || {});
        if (encrypted) headers["Ed-Version"] = mc.edVersion;

        const bodyText = JSON.stringify(bodyObj || {});
        const reqBody = encrypted
            ? base64EncodeBytes(aes128EcbEncrypt(new Uint8Array(utf8ToBytes(bodyText)), m233EncryptKey(onlyId)))
            : bodyText;
        const resp = await fetchDirect(mc.appApiBaseUrl + path, "POST", headers, reqBody);
        const rawText = String(resp.body || "").trim();
        if (!rawText) throw new Error("233 乐园主服务返回空响应 (HTTP " + resp.statusCode + ")");

        const ct = getHeader(resp.headers, "Content-Type").toLowerCase();
        const edVer = getHeader(resp.headers, "Ed-Version").trim().toUpperCase();
        let jsonText = rawText;
        if (edVer === mc.edVersion || ct.indexOf("text/plain") === 0 || !rawText.startsWith("{")) {
            try {
                jsonText = bytesToUtf8(aes128EcbDecrypt(base64DecodeBytes(rawText), m233DecryptKey(onlyId)));
            } catch (_) {
                jsonText = rawText;
            }
        }
        let root = null;
        try { root = JSON.parse(jsonText); } catch (_) {
            throw new Error("233 乐园主服务响应解析失败 (HTTP " + resp.statusCode + ")");
        }
        return {
            code: Number(root && root.code !== undefined ? root.code : -1),
            message: String((root && root.message) || ""),
            data: root ? root.data : null,
        };
    }

    async function m233AppPost(dev, path, bodyObj, opts) {
        const res = await m233AppRequest(dev, path, bodyObj, opts);
        if (res.code !== 200) {
            throw new Error(String(res.message || "请求失败") + " (code=" + res.code + ")");
        }
        return res.data;
    }

    function m233PngDims(b64) {
        try {
            const b = base64DecodeBytes(String(b64 || ""));
            if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
                const w = ((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19]) >>> 0;
                const h = ((b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]) >>> 0;
                if (w > 0 && h > 0) return { width: w, height: h };
            }
        } catch (_) {}
        return { width: 0, height: 0 };
    }

    async function m233CaptchaCreate(state, gameId) {
        const gid = resolveGameId(gameId);
        if (!getChannelCfg(gid, "m233")) return { ok: false, error: "当前游戏未配置 233 乐园渠道" };
        const mc = CHANNEL_COMMON.m233;
        const dev = ensureM233Device(state, gid);
        const res = await m233AppRequest(dev, mc.pathCaptchaCreate, {
            bizCode: mc.captchaBizCode,
            type: mc.captchaType,
        }, { encrypted: true });
        if (res.code !== 200 || !isPlainObject(res.data)) {
            return { ok: false, error: res.message || ("获取滑块验证码失败 (code=" + res.code + ")") };
        }
        const d = res.data;
        const param = isPlainObject(d.param) ? d.param : {};
        const image = String(d.image || "");
        const blockImage = String(param.blockImage || "");
        if (!image || !blockImage) return { ok: false, error: "滑块验证码数据不完整" };
        const bgDims = m233PngDims(image);
        const pieceDims = m233PngDims(blockImage);
        return {
            ok: true,
            token: String(d.token || ""),
            bg: "data:image/png;base64," + image,
            piece: "data:image/png;base64," + blockImage,
            bgWidth: bgDims.width || 310,
            bgHeight: bgDims.height || 155,
            pieceWidth: pieceDims.width || 47,
            pieceHeight: pieceDims.height || 155,
        };
    }

    async function m233CaptchaVerify(state, gameId, token, x) {
        const gid = resolveGameId(gameId);
        if (!getChannelCfg(gid, "m233")) return { ok: false, error: "当前游戏未配置 233 乐园渠道" };
        const tk = String(token || "").trim();
        const numX = Number(x);
        if (!tk) return { ok: false, error: "滑块验证凭证缺失" };
        if (!isFinite(numX) || numX < 0) return { ok: false, error: "滑块位置无效" };
        const dev = ensureM233Device(state, gid);
        const rounded = Math.round(numX * 10) / 10;
        const xStr = Number.isInteger(rounded) ? rounded.toFixed(1) : String(rounded);
        const res = await m233AppRequest(dev, CHANNEL_COMMON.m233.pathCaptchaVerify, {
            token: tk,
            points: "{\"x\":" + xStr + ",\"y\":5.0}",
        }, { encrypted: true });
        if (res.code !== 200 || !isPlainObject(res.data)) {
            return { ok: false, error: res.message || ("滑块验证失败 (code=" + res.code + ")") };
        }
        const vt = String(res.data.verificationToken || "").trim();
        if (!vt) return { ok: false, error: "滑块验证未返回凭证" };
        return { ok: true, verificationToken: vt };
    }

    async function m233RenewAppToken(dev, accessToken, refreshToken) {
        const mc = CHANNEL_COMMON.m233;
        const rt = String(refreshToken || "").trim();
        if (!rt) throw new Error("233 乐园缺少 refreshToken");
        const data = await m233AppPost(dev, mc.pathAppTokenRenew, {
            accessToken: String(accessToken || "").trim(),
            refreshToken: rt,
        }, { headers: { isAuthorizable: "false" } });
        const newAt = String((data && data.accessToken) || "").trim();
        const newRt = String((data && data.refreshToken) || "").trim();
        const expire = Number((data && data.accessTokenExpire) || 0);
        if (!newAt) throw new Error("233 乐园刷新 accessToken 失败");
        return { accessToken: newAt, refreshToken: newRt, accessTokenExpire: expire };
    }

    async function m233RefreshViaAppToken(cfg, dev, accessToken) {
        const mc = CHANNEL_COMMON.m233;
        const appKey = String(cfg.app_key || "").trim();
        const pkg = String(cfg.package_name || "").trim();
        const at = String(accessToken || "").trim();
        if (!appKey || !pkg || !at) throw new Error("233 乐园缺少主 App 授权凭据");

        const checkResp = await fetchDirect(mc.ssoBaseUrl + mc.pathEmpowerCheck, "POST", {
            "Content-Type": "application/json",
            Accept: "application/json",
            appKey,
        }, JSON.stringify({ selfPkgName: pkg, biz: "game" }));
        let checkRoot = null;
        try { checkRoot = JSON.parse(checkResp.body || "{}"); } catch (_) {}
        const tempToken = String((checkRoot && checkRoot.data && checkRoot.data.tempToken) || "").trim();
        if (!checkRoot || Number(checkRoot.code) !== 200 || !tempToken) {
            throw new Error("233 乐园授权校验失败 (" + String((checkRoot && checkRoot.message) || ("HTTP " + checkResp.statusCode)) + ")");
        }

        const tokResp = await fetchDirect(mc.ssoBaseUrl + mc.pathEmpowerToken, "POST", {
            "Content-Type": "application/json",
            Accept: "application/json",
            appKey,
        }, JSON.stringify({
            tempToken,
            userAuthToken: at,
            permissionList: ["user_info"],
        }));
        let tokRoot = null;
        try { tokRoot = JSON.parse(tokResp.body || "{}"); } catch (_) {}
        const authToken = String((tokRoot && tokRoot.data && tokRoot.data.authToken) || "").trim();
        if (!tokRoot || Number(tokRoot.code) !== 200 || !authToken) {
            throw new Error("233 乐园换取授权码失败 (" + String((tokRoot && tokRoot.message) || ("HTTP " + tokResp.statusCode)) + ")");
        }

        return m233ExchangeSsoToken(cfg, dev, authToken);
    }

    async function m233AppSendSms(state, gameId, mobile, verificationToken) {
        const gid = resolveGameId(gameId);
        if (!getChannelCfg(gid, "m233")) return { ok: false, error: "当前游戏未配置 233 乐园渠道" };
        const phone = String(mobile || "").trim();
        if (!/^1\d{10}$/.test(phone)) return { ok: false, error: "请输入正确的 11 位手机号" };
        const dev = ensureM233Device(state, gid);
        const body = { phoneNumber: phone };
        const vt = String(verificationToken || "").trim();
        if (vt) body.verificationToken = vt;
        const res = await m233AppRequest(dev, CHANNEL_COMMON.m233.pathAppSendSms, body);
        if (res.code === 151000) {
            return { ok: false, needCaptcha: true, error: res.message || "请完成滑块验证" };
        }
        if (res.code !== 200) {
            return { ok: false, error: String(res.message || "发送验证码失败") + " (code=" + res.code + ")" };
        }
        if (!isPlainObject(res.data) || res.data.success === false) {
            return { ok: false, error: res.message || "验证码发送失败" };
        }
        return { ok: true, length: Number(res.data.length) === 4 ? 4 : 6 };
    }

    async function m233AppLoginBySms(state, gameId, mobile, smsCode) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "m233");
        if (!cfg) return { ok: false, error: "当前游戏未配置 233 乐园渠道" };
        const phone = String(mobile || "").trim();
        const code = String(smsCode || "").trim();
        if (!/^1\d{10}$/.test(phone)) return { ok: false, error: "请输入正确的 11 位手机号" };
        if (!code) return { ok: false, error: "请输入短信验证码" };

        const dev = ensureM233Device(state, gid);
        const loginData = await m233AppPost(dev, CHANNEL_COMMON.m233.pathAppPhoneLogin, {
            phone,
            phoneCode: code,
            enableDoubleToken: true,
        });
        const accessToken = String((loginData && loginData.accessToken) || "").trim();
        const refreshToken = String((loginData && loginData.refreshToken) || "").trim();
        const accessTokenExpire = Number((loginData && loginData.accessTokenExpire) || 0);
        if (!accessToken) return { ok: false, error: "233 乐园登录未返回 accessToken" };

        const account = await m233RefreshViaAppToken(cfg, dev, accessToken);
        const nick = account.nickname || String((loginData && loginData.myInfo && loginData.myInfo.nickname) || "") || account.uuid;
        const gs = getGameState(state, gid);
        saveChannelCred(gs, "m233", {
            m233Uuid: account.uuid,
            m233CombineToken: account.combineToken,
            m233SessionId: account.sessionId,
            m233AccessToken: accessToken,
            m233RefreshToken: refreshToken,
            m233AccessTokenExpire: accessTokenExpire,
            m233Nickname: account.nickname,
            m233IsRealName: account.isRealName,
            m233Age: account.age,
            nick,
            updatedAt: Date.now(),
        });
        gs.activeMode = "m233";
        state.panelGame = gid;
        saveState(state);
        notify((game ? game.name : gid) + " 233 乐园 登录成功", nick, "已切换当前模式为 233 乐园");
        return { ok: true, gameId: gid, nick };
    }

    async function prepareM233Session(state, gameId, opts) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "m233");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "m233");
        if (!cfg || !c) return null;
        const appKey = String(cfg.app_key || "").trim();
        if (!appKey) return null;

        const mc = CHANNEL_COMMON.m233;
        const dev = ensureM233Device(state, gid);
        const cred = Object.assign({}, c);

        let uuid = String(cred.m233Uuid || "");
        let sessionId = String(cred.m233SessionId || "");
        let nick = String(cred.nick || "");
        let diag = "m233_direct_cached";

        const combineToken = String(cred.m233CombineToken || "");
        let appAccessToken = String(cred.m233AccessToken || "");
        let appRefreshToken = String(cred.m233RefreshToken || "");
        let appAccessExpire = Number(cred.m233AccessTokenExpire || 0);
        let refreshed = null;
        let refreshErr = "";

        if (uuid && (combineToken || sessionId)) {
            try {
                refreshed = await m233RefreshAccount(cfg, dev, uuid, combineToken, sessionId);
                diag = "m233_direct_refresh_ok";
            } catch (err) {
                refreshErr = formatErr(err);
                log("m233_refresh_fail", "gid=" + gid + " err=" + refreshErr);
            }
        }
        if (!refreshed && (appAccessToken || appRefreshToken)) {
            const nowMs = Date.now();
            const expMs = appAccessExpire > 0 && appAccessExpire < 1e12 ? appAccessExpire * 1000 : appAccessExpire;
            let renewed = false;
            const doRenew = async () => {
                const r = await m233RenewAppToken(dev, appAccessToken, appRefreshToken);
                appAccessToken = r.accessToken;
                appAccessExpire = r.accessTokenExpire;
                cred.m233AccessToken = appAccessToken;
                if (r.refreshToken) {
                    appRefreshToken = r.refreshToken;
                    cred.m233RefreshToken = r.refreshToken;
                }
                cred.m233AccessTokenExpire = appAccessExpire;
                renewed = true;
            };
            if (appRefreshToken && (!appAccessToken || (expMs > 0 && nowMs >= expMs - 300000))) {
                try {
                    await doRenew();
                } catch (err) {
                    refreshErr = formatErr(err);
                    log("m233_app_renew_fail", "gid=" + gid + " err=" + refreshErr);
                }
            }
            if (appAccessToken) {
                try {
                    refreshed = await m233RefreshViaAppToken(cfg, dev, appAccessToken);
                    diag = renewed ? "m233_app_renew_ok" : "m233_app_token_ok";
                    refreshErr = "";
                } catch (err) {
                    refreshErr = formatErr(err);
                    log("m233_app_empower_fail", "gid=" + gid + " err=" + refreshErr);
                    if (!renewed && appRefreshToken) {
                        try {
                            await doRenew();
                            refreshed = await m233RefreshViaAppToken(cfg, dev, appAccessToken);
                            diag = "m233_app_renew_retry_ok";
                            refreshErr = "";
                        } catch (err2) {
                            refreshErr = formatErr(err2);
                            log("m233_app_renew_retry_fail", "gid=" + gid + " err=" + refreshErr);
                        }
                    }
                }
            }
        }
        if (refreshed) {
            uuid = refreshed.uuid;
            sessionId = refreshed.sessionId;
            if (refreshed.nickname) nick = refreshed.nickname;
            else if (!nick) nick = uuid;
            cred.m233Uuid = refreshed.uuid;
            if (refreshed.combineToken) cred.m233CombineToken = refreshed.combineToken;
            cred.m233SessionId = refreshed.sessionId;
            if (refreshed.nickname) cred.m233Nickname = refreshed.nickname;
            cred.m233IsRealName = refreshed.isRealName;
            cred.m233Age = refreshed.age;
            cred.nick = nick;
            cred.updatedAt = Date.now();
            saveChannelCred(gs, "m233", cred);
            saveState(state);
        } else if (!(opts && opts.silent) && refreshErr && /401|402|身份验证失败|过期|失效|token/i.test(refreshErr)) {
            const game = getGame(gid);
            notify((game ? game.name : gid) + " 233 乐园登录已过期", nick || uuid, "请回控制台重新短信登录 233 乐园");
        }

        if (!uuid || !sessionId) return null;
        const loginCh = String(cfg.login_channel || mc.defaultLoginChannel);
        const appCh = String(cfg.app_channel || mc.defaultAppChannel);
        const age = Number(cred.m233Age || 0) > 0 ? Number(cred.m233Age) : 22;
        const realname = JSON.stringify({ realname_type: 0, age });
        return {
            channel: "m233",
            loginChannel: loginCh,
            appChannel: appCh,
            sdkVersion: cfg.sdk_version || "3.2.22",
            uid: uuid,
            session: sessionId,
            escapeSlash: true,
            extraReq: { is_unisdk_guest: 0, get_access_token: "1", realname },
            extraSeed: { realname },
            diag,
        };
    }

    async function verifyMyAppQqSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "myapp_qq");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "myapp_qq");
        if (!cfg || !c) return { ok: true, status: "expired", message: "未找到 QQ 登录凭据，请重新登录" };
        const openid = String(c.openid || "").trim();
        const atk = String(c.atk || "").trim();
        const qqAppId = String(cfg.offer_id || "").trim();
        if (!openid || !atk || !qqAppId) {
            return { ok: true, status: "expired", message: "QQ 登录凭据不完整，请重新登录" };
        }
        return withIoRecorder(async (io) => {
            try {
                const resp = await fetchDirect(
                    "https://graph.qq.com/user/get_user_info?" + encodeForm({
                        access_token: atk,
                        oauth_consumer_key: qqAppId,
                        openid,
                    }),
                    "GET", {}
                );
                let json = null;
                try { json = JSON.parse(resp.body || "{}"); } catch (_) {}
                if (Number(resp.statusCode) >= 200 && Number(resp.statusCode) < 300 && json && Number(json.ret) === 0) {
                    const cred = Object.assign({}, c);
                    const nick = String(json.nickname || "").trim() || String(cred.nick || "").trim() || openid;
                    cred.nick = nick;
                    cred.updatedAt = Date.now();
                    saveChannelCred(gs, "myapp_qq", cred);
                    saveState(state);
                    return { ok: true, status: "valid", nick, diag: "qq_info_ok", message: "凭证有效" };
                }
                return { ok: true, status: "expired", message: "QQ 授权已过期或失效，请重新登录" };
            } catch (_) {
                if (io.httpResponses === 0 && io.ioErrors > 0) {
                    return { ok: true, status: "network_error", message: "网络连接异常，请检查网络后重试" };
                }
                return { ok: true, status: "expired", message: "QQ 授权校验失败，请重新登录" };
            }
        });
    }

    function isLiveRefreshDiag(channelId, diag) {
        if (channelId === "oppo") return true;
        const d = String(diag || "");
        return Boolean(d) && d !== "cached" && !d.endsWith("_cached");
    }

    async function verifyChannelSession(state, gameId, channelId) {
        const gid = resolveGameId(gameId);
        const ch = String(channelId || "").trim();
        const cfg = getChannelCfg(gid, ch);
        if (!cfg) return { ok: false, error: "当前游戏未配置该渠道" };
        const gs = getGameState(state, gid);
        const bucket = getChannelBucket(gs, ch);
        const cred = getChannelCred(gs, ch);
        if (!cred) return { ok: false, error: "该渠道尚未登录" };
        const accountId = bucket.activeId || "";
        if (ch === "douyin") {
            if (cred.session && (cred.uid || cred.userId)) {
                return { ok: true, status: "valid", channel: ch, accountId, nick: String(cred.nick || ""), message: "本地登录凭据已保存（抖音票据在游戏登录时实时验证）" };
            }
            return { ok: true, status: "expired", channel: ch, accountId, message: "本地登录凭据不完整，请重新登录抖音渠道" };
        }
        if (ch === "myapp_qq") {
            const r = await verifyMyAppQqSession(state, gid);
            r.channel = ch;
            r.accountId = accountId;
            return r;
        }
        return withIoRecorder(async (io) => {
            let session = null;
            try {
                if (ch === "4399com") session = await prepare4399Session(state, gid);
                else if (ch === "bilibili_sdk") session = await prepareBiliSession(state, gid);
                else if (ch === "huawei") session = await prepareHuaweiSession(state, gid, true);
                else if (ch === "honor_sdk") session = await prepareHonorSession(state, gid);
                else if (ch === "nearme_vivo") session = await prepareVivoSession(state, gid, true);
                else if (ch === "oppo") session = await prepareOppoSession(state, gid);
                else if (ch === "myapp") session = await prepareMyAppSession(state, gid, true);
                else if (ch === "uc_platform") session = await prepareUcSession(state, gid, true);
                else if (ch === "kuaishou_new") session = await prepareKuaishouSession(state, gid, true);
                else if (ch === "m233") session = await prepareM233Session(state, gid, { silent: true });
                else return { ok: false, error: "不支持检测该渠道" };
            } catch (_) {
                session = null;
            }
            const liveVerified = Boolean(session) && isLiveRefreshDiag(ch, session.diag);
            if (liveVerified) {
                const latest = getChannelCred(gs, ch) || cred;
                const nick = String((latest && latest.nick) || "").trim();
                return {
                    ok: true,
                    status: "valid",
                    channel: ch,
                    accountId,
                    nick,
                    diag: String(session.diag || ""),
                    message: (Array.isArray(latest && latest.subAccounts) && latest.subAccounts.length > 0)
                        ? ("凭证有效，已同步 " + latest.subAccounts.length + " 个小号")
                        : "凭证有效，已自动续期",
                };
            }
            if (io.httpResponses === 0 && io.ioErrors > 0) {
                return {
                    ok: true,
                    status: "network_error",
                    channel: ch,
                    accountId,
                    message: "网络连接异常，请检查网络后重试",
                };
            }
            return {
                ok: true,
                status: "expired",
                channel: ch,
                accountId,
                message: "凭证已过期或失效，请重新登录",
            };
        });
    }



    function fetchWithTimeout(url, method, headers, timeoutMs) {
        const p = fetchDirect(url, method, headers);
        if (typeof setTimeout !== "function" || !(timeoutMs > 0)) return p;
        return new Promise((resolve, reject) => {
            let settled = false;
            let t = null;
            try {
                t = setTimeout(() => {
                    if (!settled) { settled = true; reject(new Error("timeout")); }
                }, timeoutMs);
            } catch (_) {
                p.then(resolve, reject);
                return;
            }
            p.then((v) => {
                if (!settled) {
                    settled = true;
                    try { if (typeof clearTimeout === "function" && t !== null && t !== undefined) clearTimeout(t); } catch (_) {}
                    resolve(v);
                }
            }, (e) => {
                if (!settled) {
                    settled = true;
                    try { if (typeof clearTimeout === "function" && t !== null && t !== undefined) clearTimeout(t); } catch (_) {}
                    reject(e);
                }
            });
        });
    }

    function compareSemver(a, b) {
        const pa = String(a || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
        const pb = String(b || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
        for (let i = 0; i < 3; i++) {
            const d = (pa[i] || 0) - (pb[i] || 0);
            if (d !== 0) return d > 0 ? 1 : -1;
        }
        return 0;
    }

    async function checkScriptUpdate(state, force, context) {
        const now = Date.now();
        let dirty = false;
        let data = null;
        if (
            !force &&
            isPlainObject(state.updateCache) &&
            isPlainObject(state.updateCache.data) &&
            now - Number(state.updateCache.checkedAt || 0) < UPDATE_CHECK_TTL_MS &&
            compareSemver(SCRIPT_VERSION, state.updateCache.data.version) <= 0
        ) {
            data = state.updateCache.data;
        } else {
            let fetchedCache = null;
            for (const ep of VERSION_CHECK_ENDPOINTS) {
                try {
                    const resp = await fetchWithTimeout(ep.url, "GET", ep.headers, 5000);
                    if (Number(resp.statusCode) >= 200 && Number(resp.statusCode) < 300) {
                        let parsed = JSON.parse(resp.body || "{}");
                        if (isPlainObject(parsed) && typeof parsed.content === "string" && parsed.encoding === "base64") {
                            parsed = JSON.parse(base64DecodeUtf8(parsed.content.replace(/\s+/g, "")));
                        }
                        if (isPlainObject(parsed) && parsed.version) {
                            fetchedCache = { checkedAt: now, data: parsed, source: ep.label };
                            break;
                        }
                    }
                } catch (_) {}
            }
            // 1337 (from upstream v2.1.5): reload latest state after network wait so concurrent panel changes are not reverted
            const previousCheck = state.updateCache && state.updateCache.checkedAt;
            if (PLATFORM_ID === "proxypin") {
                state = await loadState(context);
            } else {
                state = await loadState();
            }
            const cache = state.updateCache;
            if (cache && cache.checkedAt !== previousCheck && cache.checkedAt >= now && isPlainObject(cache.data)) {
                data = cache.data;
            } else if (fetchedCache) {
                state.updateCache = fetchedCache;
                data = fetchedCache.data;
                dirty = true;
            }
        }
        if (!state.lastSeenVersion) {
            state.lastSeenVersion = SCRIPT_VERSION;
            dirty = true;
        }
        const prevSeen = String(state.lastSeenVersion || SCRIPT_VERSION);
        if (dirty) saveState(state);
        if (!isPlainObject(data)) {
            return {
                ok: true, currentVersion: SCRIPT_VERSION, version: SCRIPT_VERSION, platform: PLATFORM_ID, hasUpdate: false,
                summary: "本地更新日志（当前 " + SCRIPT_TAG + " · 基于原版 v2.1.4）",
                changelog: ["全面更新至作者最新原版 v2.1.4 内核：合入官方九游游戏小号分页拉取与一键免短信切小号、长效凭证自动续期、233 乐园官方 App 手机号短信+拼图滑块验证与双 Token 自动续期、全渠道凭证在线验活与手动续期、荣耀未授权弹窗确认、深色主题与页脚检查更新加速","OPPO、vivo 渠道二维码登录完整采用作者 v2.1.4 原版完整实现（函数与协议参数未经任何修改，函数级 SHA-256 与原版逐一比对一致）：点「登录」优先弹出官方二维码，弹窗底部保留「本机网页登录」备用入口；移除旧版自研 OPPO/vivo 桥接拦截与面板域名偏移，恢复官方 mgbsdk.matrix.netease.com 面板通道，修复此前 OPPO 扫码无法登录问题","同步合入作者 v2.1.2～v2.1.4 修复：ProxyPin 环境检查更新与加载更新日志卡死超时修复（含前端 8 秒超时与防重复请求）、ProxyPin 配置 remoteUrl 按原版去除版本号查询参数防内置拉取命中旧缓存、脚本升级后旧更新日志缓存自动失效","保留全部二改功能：国密 SM3/SM4 加密与应用宝 QQ 授权 UA 保护、设备伪装（小米型号覆盖 SDK/UA/uni_sauth 字段）、抖音渠道服短信登录、液态玻璃界面与平板适配、右上角抖音群直达链接（已去除作者 GitHub 与 Bilibili 快捷按钮）、「清除网页缓存」按钮（只清缓存保留已存账号）与在线验活刷新圆钮","【重要：需重新获取并导入配置文件】本次配置同步更新：① ProxyPin 拦截正则恢复作者 v2.1.4 官方域段（移除旧版自研 vivo 桥与多余域段），并为官方域段兼容带 ?game= 等查询串链接（保留官方 OPPO 扫码桥）；② QX/SR 拦截正则与原版一致，内嵌远程脚本地址更新为 1334 版本参数防旧缓存；③ Loon 插件内嵌脚本地址更新，抖音接口组保留 requires-body=true 确保手机号与验证码参数完整传递。仅点「同步脚本」不会更新上述抓包规则与模块配置，请点击「重新获取配置文件」下载并重新导入四端最新配置","[1333] 面板新增「清除网页缓存」按钮（只清缓存、保留已保存账号）"],
                mirrorUrl: String(CONFIG_DOWNLOAD_URL || "")
            };
        }
        const latestVer = String(data.version || "").trim();
        const notifyVer = String(data.notifyVersion || "").trim();
        const dismissed = String(state.dismissedNotifyVersion || "").trim();
        const configRequired = Boolean(data.configRequired);
        const notDismissed = !dismissed || compareSemver(notifyVer, dismissed) > 0;
        const jsOutdated = Boolean(notifyVer && compareSemver(notifyVer, SCRIPT_VERSION) > 0);
        const latestOutdated = Boolean(latestVer && compareSemver(latestVer, SCRIPT_VERSION) > 0);
        const proxypinConfigNotice = Boolean(
            PLATFORM_ID === "proxypin" &&
            configRequired &&
            notifyVer &&
            compareSemver(notifyVer, prevSeen) > 0
        );
        const hasUpdate = Boolean(
            force
                ? (latestOutdated || proxypinConfigNotice)
                : (notDismissed && (jsOutdated || proxypinConfigNotice))
        );
        if (!hasUpdate && compareSemver(SCRIPT_VERSION, prevSeen) > 0) {
            state.lastSeenVersion = SCRIPT_VERSION;
            saveState(state);
        }
        const localChangelogFallback = ["全面更新至作者最新原版 v2.1.4 内核：合入官方九游游戏小号分页拉取与一键免短信切小号、长效凭证自动续期、233 乐园官方 App 手机号短信+拼图滑块验证与双 Token 自动续期、全渠道凭证在线验活与手动续期、荣耀未授权弹窗确认、深色主题与页脚检查更新加速","OPPO、vivo 渠道二维码登录完整采用作者 v2.1.4 原版完整实现（函数与协议参数未经任何修改，函数级 SHA-256 与原版逐一比对一致）：点「登录」优先弹出官方二维码，弹窗底部保留「本机网页登录」备用入口；移除旧版自研 OPPO/vivo 桥接拦截与面板域名偏移，恢复官方 mgbsdk.matrix.netease.com 面板通道，修复此前 OPPO 扫码无法登录问题","同步合入作者 v2.1.2～v2.1.4 修复：ProxyPin 环境检查更新与加载更新日志卡死超时修复（含前端 8 秒超时与防重复请求）、ProxyPin 配置 remoteUrl 按原版去除版本号查询参数防内置拉取命中旧缓存、脚本升级后旧更新日志缓存自动失效","保留全部二改功能：国密 SM3/SM4 加密与应用宝 QQ 授权 UA 保护、设备伪装（小米型号覆盖 SDK/UA/uni_sauth 字段）、抖音渠道服短信登录、液态玻璃界面与平板适配、右上角抖音群直达链接（已去除作者 GitHub 与 Bilibili 快捷按钮）、「清除网页缓存」按钮（只清缓存保留已存账号）与在线验活刷新圆钮","【重要：需重新获取并导入配置文件】本次配置同步更新：① ProxyPin 拦截正则恢复作者 v2.1.4 官方域段（移除旧版自研 vivo 桥与多余域段），并为官方域段兼容带 ?game= 等查询串链接（保留官方 OPPO 扫码桥）；② QX/SR 拦截正则与原版一致，内嵌远程脚本地址更新为 1334 版本参数防旧缓存；③ Loon 插件内嵌脚本地址更新，抖音接口组保留 requires-body=true 确保手机号与验证码参数完整传递。仅点「同步脚本」不会更新上述抓包规则与模块配置，请点击「重新获取配置文件」下载并重新导入四端最新配置","[1333] 面板新增「清除网页缓存」按钮（只清缓存、保留已保存账号）"];
        const fmtLogItem = (x) => {
            if (x && typeof x === "object" && Array.isArray(x.items)) {
                return ("版本 " + String(x.version || "") + (x.configRequired ? "（需重新导入配置）" : "") + "：" + x.items.join("；"));
            }
            return String(x || "").trim();
        };
        const changelog = Array.isArray(data.changelog)
            ? data.changelog.map(fmtLogItem).filter(Boolean)
            : (typeof data.changelog === "string" && data.changelog.trim() ? [data.changelog.trim()] : localChangelogFallback);
        return {
            ok: true,
            currentVersion: SCRIPT_VERSION,
            platform: PLATFORM_ID,
            hasUpdate,
            version: latestVer || notifyVer,
            notifyVersion: notifyVer,
            configRequired,
            proxypinReimport: Boolean(PLATFORM_ID === "proxypin" && configRequired),
            summary: String(data.summary || "").trim(),
            changelog,
            url: String(data.ourRepoUrl || "https://github.com/Lunaoc123/netease-android").trim(),
            mirrorUrl: PLATFORM_ID === "proxypin"
                ? String(data.proxypinMirrorUrl || String(CONFIG_DOWNLOAD_URL || "https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json")).trim()
                : "",
        };
    }


    // ── Universal MPay QR Login + Multi-Game Auto-Bridge ─────

    function shortMpayGameId(raw) {
        const s = String(raw || "");
        const idx = s.lastIndexOf("-");
        return idx >= 0 ? s.slice(idx + 1) : s;
    }

    function getUrlQueryParam(url, key) {
        const qIdx = String(url || "").indexOf("?");
        if (qIdx === -1) return "";
        const q = parseQuery(String(url).slice(qIdx + 1));
        return q[key] !== undefined ? String(q[key]) : "";
    }

    function isQrBridgeReady(state, gameId) {
        const game = getGame(gameId);
        if (!state || !game) return false;
        const gs = getGameState(state, gameId);
        const m = gs.activeMode || "ios";
        return (
            m !== "official" &&
            m !== "ios" &&
            Boolean(getChannelCfg(gameId, m)) &&
            Boolean(getChannelCred(gs, m))
        );
    }

    function buildBridgeUserResp(state, gameId) {
        const gid = resolveGameId(gameId);
        const gs = state ? getGameState(state, gid) : makeEmptyGameState();
        const mode = gs.activeMode || "ios";
        const cred = getChannelCred(gs, mode);
        const modeMeta = MODES.find((x) => x.id === mode);
        const label = (cred && cred.nick) ? String(cred.nick) : (modeMeta ? modeMeta.name : "渠道服账号");
        const clientDataB64 = base64EncodeUtf8(JSON.stringify({ display_username: label }));
        return {
            user: {
                id: BRIDGE_UID,
                token: BRIDGE_TOKEN,
                login_type: 1,
                login_channel: "netease",
                account: "netease_channel_bridge",
                client_username: label,
                display_username: label,
                nickname: label,
                avatar: "",
                bind_user_id: "",
                client_data: clientDataB64,
                need_aas: 0,
                need_mask: 0,
                realname_status: 2,
                realname_verify_status: 2,
                verify_status: 0,
                mobile_bind_status: 0,
                related_login_status: 0,
                detect_is_new_user: false,
                is_new: false,
            },
            ext_info: {},
        };
    }

    async function handleMpayLoginMethodsResponse(rawGameId, response) {
        const sid = shortMpayGameId(rawGameId);
        const game = getGame(sid);
        const state = await loadState();
        const bridgeActive = Boolean(game) && isQrBridgeReady(state, sid);
        const statusCode = Number(response.statusCode || 0);
        const rawBody = typeof response.body === "string" ? response.body : "";
        if (statusCode === 200 && rawBody) {
            try {
                const data = JSON.parse(rawBody);
                if (isPlainObject(data)) {
                    const entry = {
                        login_url: "",
                        name: bridgeActive ? "渠道服秒登(扫码)" : "扫码登录",
                        icon_url: "",
                        text_color: "",
                        hot: true,
                        type: 17,
                        icon_url_large: "",
                    };
                    if (!Array.isArray(data.entrance) || data.entrance.length === 0 || !Array.isArray(data.entrance[0])) {
                        data.entrance = [[entry]];
                    } else {
                        const group = data.entrance[0].filter((item) => !(isPlainObject(item) && Number(item.type) === 17));
                        if (bridgeActive) group.unshift(entry);
                        else group.push(entry);
                        data.entrance[0] = group;
                    }
                    if (!(game && game.disable_select_platform)) {
                        data.select_platform = true;
                        data.qrcode_select_platform = true;
                        if (isPlainObject(data.config)) {
                            for (const k of Object.keys(data.config)) {
                                if (isPlainObject(data.config[k])) data.config[k].select_platforms = [1, 2, 8];
                            }
                        }
                    }
                    log("mpay login_methods", "game=" + (sid || "?") + " bridge=" + bridgeActive);
                    return setModifiedJsonBody(response, JSON.stringify(data));
                }
            } catch (_) {}
        }
        return response;
    }

    async function handleMpayConfigResponse(rawGameId, response) {
        const sid = shortMpayGameId(rawGameId);
        const qrRemember = Boolean((await loadState()).qrRemember);
        const statusCode = Number(response.statusCode || 0);
        const rawBody = typeof response.body === "string" ? response.body : "";
        if (statusCode === 200 && rawBody) {
            try {
                const data = JSON.parse(rawBody);
                const cfg = data && data.game && data.game.config;
                if (isPlainObject(cfg)) {
                    cfg.qrcode_login_allow_third_party_channel = true;
                    if (qrRemember) cfg.web_token_persist = true;
                    const modules = cfg.modules;
                    if (isPlainObject(modules)) {
                        if (isPlainObject(modules.login)) {
                            modules.login.select_platform = true;
                            modules.login.qrcode_select_platform = true;
                        }
                        const qr = isPlainObject(modules["login.qrcode"])
                            ? modules["login.qrcode"]
                            : isPlainObject(modules.login && modules.login.qrcode)
                                ? modules.login.qrcode
                                : null;
                        if (qr) {
                            qr.enabled = true;
                            qr.allow_mobile = 1;
                            qr.allow_third_party_channel = true;
                            qr.allow_scan_mobile_qrcode = true;
                            qr.only_allow_ios_scan = false;
                            if (qrRemember) {
                                qr.web_token_persist = 1;
                                qr.web_token_persist_3party = 1;
                            }
                        }
                    }
                    log("mpay config", "game=" + (sid || "?") + (qrRemember ? " qrRem=1" : ""));
                    return setModifiedJsonBody(response, JSON.stringify(data));
                }
            } catch (_) {}
        }
        return response;
    }

    function handleMpayCreateLoginRequest(request) {
        if (!isPlainObject(request.queries)) request.queries = {};
        const url = getReqUrl(request);
        const rawGameId = String(request.queries.jf_game_id || request.queries.game_id || getUrlQueryParam(url, "jf_game_id") || getUrlQueryParam(url, "game_id") || "");
        const sid = shortMpayGameId(rawGameId);
        const game = getGame(sid);
        const overrides = (game && isPlainObject(game.qr_code_params)) ? game.qr_code_params : { cv: MPAY_QR_CV };
        for (const k of Object.keys(overrides)) {
            if (String(request.queries[k] || "") !== String(overrides[k])) {
                request.queries[k] = String(overrides[k]);
            }
        }
        return request;
    }

    async function handleMpayCreateLoginResponse(request, response) {
        const url = getReqUrl(request);
        const rawGameId = getUrlQueryParam(url, "jf_game_id") || getUrlQueryParam(url, "game_id");
        const sid = shortMpayGameId(rawGameId);
        const statusCode = Number(response.statusCode || 0);
        const rawBody = typeof response.body === "string" ? response.body : "";
        const state = await loadState();
        if (statusCode === 200 && rawBody) {
            try {
                const obj = JSON.parse(rawBody);
                if (isPlainObject(obj) && typeof obj.uuid === "string" && obj.uuid) {
                    if (getGame(sid) && isQrBridgeReady(state, sid)) {
                        const gs = getGameState(state, sid);
                        state.pendingBridgeQr = {
                            uuid: obj.uuid,
                            gameId: sid,
                            mode: gs.activeMode,
                            createdAt: Date.now(),
                        };
                        saveState(state);
                        obj.query_interval = 1;
                        obj.scanner_guide_text = "正在自动注入安卓渠道服 (" + gs.activeMode + ")，无需扫码...";
                        return setModifiedJsonBody(response, JSON.stringify(obj));
                    } else if (state.pendingBridgeQr) {
                        state.pendingBridgeQr = null;
                        saveState(state);
                    }
                }
            } catch (_) {}
        }
        return response;
    }

    async function handleMpayQrQueryResponse(request, response) {
        const url = getReqUrl(request);
        const uuid = getUrlQueryParam(url, "uuid");
        const state = await loadState();
        const pb = state.pendingBridgeQr;
        const pbGameId = isPlainObject(pb) ? String(pb.gameId || "") : "";
        const isArmed =
            Boolean(uuid) &&
            isPlainObject(pb) &&
            pb.uuid === uuid &&
            Boolean(pbGameId) &&
            Date.now() - Number(pb.createdAt || 0) < 120000 &&
            isQrBridgeReady(state, pbGameId);

        const statusCode = Number(response.statusCode || 0);
        const rawBody = typeof response.body === "string" ? response.body : "";
        if (!isArmed || statusCode !== 200 || !rawBody) return response;

        try {
            const obj = JSON.parse(rawBody);
            if (isPlainObject(obj)) {
                delete obj.code;
                delete obj.reason;
                const qrObj = isPlainObject(obj.qrcode) ? obj.qrcode : {};
                qrObj.status = 2;
                qrObj.uuid = uuid;
                qrObj.valid = 1;
                obj.qrcode = qrObj;
                obj.login_info = {
                    login_channel: "netease",
                    code: BRIDGE_CODE_PREFIX + uuid,
                };
                state.pendingBridgeQr = Object.assign({}, pb, { confirmedAt: Date.now() });
                saveState(state);
                return setModifiedJsonBody(response, JSON.stringify(obj));
            }
        } catch (_) {}
        return response;
    }

    async function handleMpayExchangeTokenRequest(context, request) {
        const url = getReqUrl(request);
        const bodyStr = typeof request.body === "string" ? request.body : "";
        const reqGameId = shortMpayGameId(getUrlQueryParam(url, "jf_game_id") || getUrlQueryParam(url, "game_id"));
        const state = await loadState();
        const pb = state.pendingBridgeQr;
        const pbGameId = isPlainObject(pb) ? String(pb.gameId || "") : "";
        const bridgeGameId = (reqGameId && getGame(reqGameId)) ? reqGameId : pbGameId;
        const hasPlainBridge = url.indexOf(BRIDGE_CODE_PREFIX) !== -1 || bodyStr.indexOf(BRIDGE_CODE_PREFIX) !== -1;
        const hasArmedBridge =
            isPlainObject(pb) &&
            Number(pb.confirmedAt || 0) > 0 &&
            Date.now() - Number(pb.confirmedAt) < 15000 &&
            Boolean(bridgeGameId) &&
            (!reqGameId || !pbGameId || reqGameId === pbGameId) &&
            isQrBridgeReady(state, bridgeGameId);

        if ((hasPlainBridge || hasArmedBridge) && bridgeGameId && isQrBridgeReady(state, bridgeGameId)) {
            setCtxSlot(context, "bridgeExchange", { gameId: bridgeGameId });
            if (String(request.method || "").toUpperCase() === "POST") {
                return setJsonRequestBody(request, "{}");
            }
        }
        return request;
    }

    async function handleMpayExchangeTokenResponse(context, request, response) {
        const url = getReqUrl(request);
        const bodyStr = typeof request.body === "string" ? request.body : "";
        const bodyQ = bodyStr ? parseQuery(bodyStr) : {};
        const reqGameId = shortMpayGameId(
            getUrlQueryParam(url, "jf_game_id") ||
            getUrlQueryParam(url, "game_id") ||
            bodyQ.jf_game_id ||
            bodyQ.game_id ||
            ""
        );
        const statusCode = Number(response.statusCode || 0);
        const rawBody = typeof response.body === "string" ? response.body : "";
        const state = await loadState();

        const pb = state.pendingBridgeQr;
        const pbGameId = isPlainObject(pb) ? String(pb.gameId || "") : "";
        const be = takeCtxSlot(context, "bridgeExchange", 30000);
        const ctxGameId = isPlainObject(be) ? String(be.gameId || "") : "";
        const bridgeGameId = ctxGameId || ((reqGameId && getGame(reqGameId)) ? reqGameId : pbGameId);
        const hasPlainBridge = url.indexOf(BRIDGE_CODE_PREFIX) !== -1 || bodyStr.indexOf(BRIDGE_CODE_PREFIX) !== -1;
        const hasArmedBridge =
            Boolean(ctxGameId) ||
            (isPlainObject(pb) &&
                Number(pb.confirmedAt || 0) > 0 &&
                Date.now() - Number(pb.confirmedAt) < 15000 &&
                Boolean(bridgeGameId) &&
                (!reqGameId || !pbGameId || reqGameId === pbGameId) &&
                isQrBridgeReady(state, bridgeGameId));

        if ((hasPlainBridge || hasArmedBridge) && bridgeGameId && isQrBridgeReady(state, bridgeGameId)) {
            state.pendingBridgeQr = null;
            saveState(state);
            return setJsonResponse(response, 200, buildBridgeUserResp(state, bridgeGameId));
        }

        if (statusCode === 200 && rawBody) {
            try {
                const obj = JSON.parse(rawBody);
                const u = isPlainObject(obj && obj.user) ? obj.user : null;
                const ch = u ? String(u.login_channel || "") : "";
                const reqGs = reqGameId && getGame(reqGameId) ? getGameState(state, reqGameId) : null;
                const allowQrCapture = !reqGs || reqGs.activeMode !== "ios" || Boolean(state.qrRemember);
                if (ch) {
                    state.lastQrChannel = { gameId: reqGameId || "", channel: ch, createdAt: Date.now() };
                    if (ch === "netease") state.lastQrSauth = null;
                    saveState(state);
                }
                let qrDisplayLabel = "";
                if (ch && ch !== "netease" && allowQrCapture) {
                    const pcExt = isPlainObject(u.pc_ext_info) ? u.pc_ext_info : {};
                    const topExt = isPlainObject(obj.ext_info) ? obj.ext_info : {};
                    let rawExtra = pcExt.extra_unisdk_data || topExt.extra_unisdk_data || "";
                    if (typeof rawExtra === "string" && rawExtra) {
                        try { rawExtra = JSON.parse(rawExtra); } catch (_) {}
                    }
                    let sauthObj = null;
                    if (isPlainObject(rawExtra) && rawExtra.SAUTH_JSON !== undefined && rawExtra.SAUTH_JSON !== null) {
                        sauthObj = decodeSauthJsonFlexible(rawExtra.SAUTH_JSON).obj;
                    }
                    if (sauthObj) {
                        const effGid =
                            (reqGameId && getGame(reqGameId) ? reqGameId : "") ||
                            shortMpayGameId(sauthObj.gameid || topExt.src_jf_game_id || topExt.from_game_id || topExt.src_game_id || "");
                        const targetGs = effGid && getGame(effGid) ? getGameState(state, effGid) : reqGs;
                        const savedUid = String(sauthObj.sdkuid || u.id || "");
                        const chNameMap = {
                            nearme_vivo: "VIVO", oppo: "OPPO", huawei: "华为", honor_sdk: "荣耀",
                            harmony: "鸿蒙", xiaomi_app: "小米", bilibili_sdk: "B站", uc_platform: "九游",
                            "4399com": "4399", myapp: "应用宝", kuaishou_new: "快手", "233leyuan": "233乐园",
                            "360_assistant": "360", flyme: "魅族", lenovo_open: "联想", baidu: "百度",
                            coolpad_sdk: "酷派", gionee: "金立", nubia: "努比亚", nubia_2: "努比亚",
                            blackshark_sdk: "黑鲨", douyin: "抖音", toutiao_sdk: "头条", sogou: "搜狗",
                            guopan: "果盘", appchina: "应用汇", dangle: "当乐", "52tt": "TT语音",
                        };
                        const uidTail = savedUid.length >= 4 ? ("(" + savedUid.slice(-4) + ")") : "";
                        qrDisplayLabel = (chNameMap[ch] || ch) + "扫码" + uidTail;
                        const qrExt = isPlainObject(obj.ext_info) ? Object.assign({}, obj.ext_info, { is_remember: true }) : { is_remember: true };
                        const qrUser = Object.assign({
                            login_type: 17,
                            account: ch + "_" + savedUid,
                            client_username: qrDisplayLabel,
                            display_username: qrDisplayLabel,
                            nickname: qrDisplayLabel,
                            avatar: "",
                            bind_user_id: "",
                            need_aas: 0,
                            need_mask: 0,
                            realname_status: 2,
                            realname_verify_status: 2,
                            verify_status: 0,
                            mobile_bind_status: 0,
                            related_login_status: 0,
                            detect_is_new_user: false,
                            is_new: false,
                        }, u);
                        if (!qrUser.login_type) qrUser.login_type = 17;
                        const rec = {
                            gameId: effGid || reqGameId || "",
                            channel: ch,
                            uid: savedUid,
                            sauth: sauthObj,
                            qrUser,
                            qrExtInfo: qrExt,
                            createdAt: Date.now(),
                        };
                        state.lastQrSauth = rec;
                        if (targetGs && Boolean(state.qrRemember) && savedUid) {
                            if (!isPlainObject(targetGs.savedQrUsers)) targetGs.savedQrUsers = {};
                            targetGs.savedQrUsers[savedUid] = rec;
                            const uids = Object.keys(targetGs.savedQrUsers);
                            if (uids.length > 10) {
                                uids.sort((a, b) => Number((targetGs.savedQrUsers[a] && targetGs.savedQrUsers[a].createdAt) || 0) - Number((targetGs.savedQrUsers[b] && targetGs.savedQrUsers[b].createdAt) || 0));
                                while (uids.length > 10) delete targetGs.savedQrUsers[uids.shift()];
                            }
                            targetGs.savedQrSauth = rec;
                        }
                        log("mpay qr_sauth_save", "gid=" + (effGid || "?") + " ch=" + ch + " uid=" + savedUid + " persist=" + Boolean(targetGs && state.qrRemember));
                        saveState(state);
                    }
                }
                if (u && Boolean(state.qrRemember)) {
                    if (!isPlainObject(obj.ext_info)) obj.ext_info = {};
                    obj.ext_info.is_remember = true;
                    if (isPlainObject(u.pc_ext_info)) {
                        u.pc_ext_info.is_remember = true;
                    }
                    if (ch && ch !== "netease") {
                        if (!u.login_type) u.login_type = 17;
                        if (qrDisplayLabel) {
                            if (!u.display_username) u.display_username = qrDisplayLabel;
                            if (!u.client_username) u.client_username = qrDisplayLabel;
                            if (!u.nickname) u.nickname = qrDisplayLabel;
                        }
                    }
                    return setModifiedJsonBody(response, JSON.stringify(obj));
                }
            } catch (_) {}
        }
        return response;
    }

    async function handleMpayUsersApiRequest(context, request, pathStr, qs) {
        const bodyStr = typeof request.body === "string" ? request.body : "";
        const hitsBridge =
            pathStr.indexOf(BRIDGE_UID) !== -1 ||
            (qs && qs.indexOf(BRIDGE_UID) !== -1) ||
            bodyStr.indexOf(BRIDGE_UID) !== -1 ||
            bodyStr.indexOf(BRIDGE_TOKEN) !== -1;

        if (hitsBridge) {
            const state = await loadState();
            const url = getReqUrl(request);
            const reqGameId = shortMpayGameId(getUrlQueryParam(url, "jf_game_id") || getUrlQueryParam(url, "game_id"));
            const bridgeGid =
                (reqGameId && getGame(reqGameId))
                    ? reqGameId
                    : ((isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId) || state.panelGame || DEFAULT_GAME_ID);
            setCtxSlot(context, "bridgeUser", { path: pathStr, gameId: bridgeGid });
            if (String(request.method || "").toUpperCase() === "POST") {
                return setJsonRequestBody(request, "{}");
            }
        }
        return request;
    }

    async function handleMpayUsersApiResponse(context, response) {
        const bu = takeCtxSlot(context, "bridgeUser", 30000);
        if (!isPlainObject(bu)) return response;
        const state = await loadState();
        const bridgeGid = String(bu.gameId || DEFAULT_GAME_ID);
        const pathStr = String(bu.path || "");
        if (/realname|aas|anti/i.test(pathStr)) {
            return setJsonResponse(response, 200, {
                code: 0,
                status: 2,
                realname_status: 2,
                need_aas: 0,
                verify_status: 0,
                user: buildBridgeUserResp(state, bridgeGid).user,
            });
        }
        return setJsonResponse(response, 200, buildBridgeUserResp(state, bridgeGid));
    }

    // ── Unified uni_sauth Handlers (Two-Stage Request + Response) ──

    function updateContentLength(headers, bodyText) {
        const contentLenKey = findHeaderKey(headers, "Content-Length");
        if (contentLenKey) {
            headers[contentLenKey] = String(utf8ToBytes(bodyText).length);
        }
    }

    function buildSimulatorSauthStr(seedObj, loginCh, appCh, username, strictValues, uid) {
        const orderedKeys = [
            "gameid", "login_channel", "app_channel", "platform", "username",
            "udid", "sessionid", "sdk_version", "ip", "aim_info",
            "deviceid", "get_access_token", "client_login_sn",
            "source_app_channel", "source_platform",
            "version", "pay_channel", "uid", "sdkuid", "full_uid", "session", "device_id",
        ];
        const skipKeys = {
            sdk_udid: 1, channel_gameid: 1, sdk_ext_info: 1,
            hostid: 1, sdklog: 1, is_unisdk_guest: 1,
        };
        const m = {};
        for (const k of Object.keys(seedObj || {})) {
            if (!skipKeys[k] && seedObj[k] !== undefined && seedObj[k] !== null) {
                m[k] = seedObj[k];
            }
        }
        const finalUid = String(uid || m.sdkuid || "");
        if (username) {
            m.username = username;
            m.full_uid = username;
        }
        if (loginCh) m.login_channel = loginCh;
        if (appCh) {
            m.app_channel = appCh;
            m.pay_channel = appCh;
            if (!m.source_app_channel) m.source_app_channel = appCh;
        }
        if (!m.source_platform && m.platform) m.source_platform = m.platform;
        if (m.sdk_version) m.version = m.sdk_version;
        if (finalUid) {
            m.uid = finalUid;
            m.sdkuid = finalUid;
        }
        if (m.sessionid !== undefined && m.sessionid !== null) m.session = m.sessionid;
        if (m.deviceid !== undefined && m.deviceid !== null) m.device_id = m.deviceid;

        const parts = [];
        const seen = {};
        const encodeVal = (k, v) => {
            const s = quoteStrict(v);
            return (k === "username" || k === "full_uid") ? s.replace(/%40/g, "@") : s;
        };
        for (const k of orderedKeys) {
            if (Object.prototype.hasOwnProperty.call(m, k)) {
                parts.push(k + "=" + encodeVal(k, m[k]));
                seen[k] = 1;
            }
        }
        for (const k of Object.keys(m)) {
            if (!seen[k]) parts.push(k + "=" + encodeVal(k, m[k]));
        }
        return parts.join("&");
    }

    function findSavedQrUser(gs, uid) {
        if (!isPlainObject(gs) || !uid) return null;
        const key = String(uid);
        if (isPlainObject(gs.savedQrUsers) && isPlainObject(gs.savedQrUsers[key]) && isPlainObject(gs.savedQrUsers[key].sauth)) {
            return gs.savedQrUsers[key];
        }
        if (isPlainObject(gs.savedQrSauth) && isPlainObject(gs.savedQrSauth.sauth) && String(gs.savedQrSauth.uid || "") === key) {
            return gs.savedQrSauth;
        }
        return null;
    }

        function parseJwtExp(tok) {
        if (typeof tok !== "string") return 0;
        const parts = tok.split(".");
        if (parts.length !== 3) return 0;
        try {
            let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
            while (b64.length % 4) b64 += "=";
            const obj = JSON.parse(base64DecodeUtf8(b64));
            return Number(obj && obj.exp) || 0;
        } catch (_) {
            return 0;
        }
    }

    async function refreshNeteaseQrAccessToken(gameProfile, sauthUrl, pathGameId, refreshToken) {
        if (!gameProfile || !gameProfile.sign_key || !refreshToken) return { ok: false, token: "", rejected: false };
        const m = /^(https:\/\/[^/]+)(\/[^/]+\/sdk)\/uni_sauth/.exec(String(sauthUrl || ""));
        if (!m) return { ok: false, token: "", rejected: false };
        const refreshPath = m[2] + "/iam/oauth2/refresh";
        const refreshUrl = m[1] + refreshPath;
        const body = JSON.stringify({ refresh_token: String(refreshToken) });
        const ts = String(Math.floor(Date.now() / 1000));
        const nonce = randomHex(32).toUpperCase();
        const sign = hmacSha256Hex(gameProfile.sign_key, "POST" + refreshPath + body + "\n" + ts + "\n" + nonce);
        const resp = await fetchDirect(refreshUrl, "POST", {
            "Content-Type": "application/json",
            Accept: "application/json",
            "X-Gas-Timestamp": ts,
            "X-Gas-Nonce": nonce,
            "X-Client-Sign": sign,
            "X-Common-SDK": "ios=2.9.3",
        }, body);
        let d = {};
        try { d = JSON.parse(resp.body || "{}"); } catch (_) {}
        const tok =
            (typeof d.access_token === "string" && d.access_token) ||
            (isPlainObject(d.data) && typeof d.data.access_token === "string" && d.data.access_token) ||
            (isPlainObject(d.oauth2) && typeof d.oauth2.access_token === "string" && d.oauth2.access_token) ||
            "";
        const httpCode = Number(resp.statusCode || 0);
        const apiCode = Number(d && d.code);
        const diag = "http=" + httpCode + " body=" + String(resp.body || "").slice(0, 180).replace(/[\r\n]+/g, " ");
        log("mpay oauth2_refresh", "game=" + pathGameId + " " + diag);
        if (httpCode === 200 && apiCode === 200 && tok) {
            return { ok: true, token: tok, rejected: false };
        }
        const rejected = httpCode === 401 || httpCode === 403 || apiCode === 400 || apiCode === 401 || apiCode === 403;
        return { ok: false, token: "", rejected };
    }

    function syncSavedQrOauth2(g, pathGameId, uid, loginObj) {
        const oauth2 = isPlainObject(loginObj) && isPlainObject(loginObj.oauth2) ? loginObj.oauth2 : null;
        if (!uid || !oauth2) return false;
        const rec = findSavedQrUser(g, uid);
        if (!rec) return false;
        let changed = false;
        const rt = typeof oauth2.refresh_token === "string" ? oauth2.refresh_token : "";
        if (rt && rt !== rec.refreshToken) {
            rec.refreshToken = rt;
            rec.refreshUpdatedAt = Date.now();
            changed = true;
        }
        const at = typeof oauth2.access_token === "string" ? oauth2.access_token : "";
        const newAtExp = parseJwtExp(at);
        if (at && newAtExp > 0) {
            const curAtExp = parseJwtExp(isPlainObject(rec.sauth) ? rec.sauth.access_token : "");
            if (!curAtExp || newAtExp > curAtExp) {
                rec.sauth = Object.assign({}, isPlainObject(rec.sauth) ? rec.sauth : {}, { access_token: at });
                rec.refreshedAt = Date.now();
                changed = true;
            }
        }
        if (changed) {
            if (isPlainObject(g.savedQrSauth) && String(g.savedQrSauth.uid || "") === String(uid)) {
                g.savedQrSauth = rec;
            }
            log("mpay saved_qr_oauth2", "game=" + pathGameId + " uid=" + uid + " rt=" + Boolean(rt) + " atJwt=" + Boolean(newAtExp > 0));
        }
        return changed;
    }

    async function replaySavedQrUniSauth(gameProfile, rp, newTok) {
        if (!gameProfile || !gameProfile.sign_key || !isPlainObject(rp) || !isPlainObject(rp.rewritten) || !newTok) {
            return null;
        }
        const rObj = Object.assign({}, rp.rewritten, { access_token: newTok });
        const rRaw = JSON.stringify(rObj);
        const rBody = rp.escapeSlash ? rRaw.replace(/\//g, "\\/") : rRaw;
        const rHeaders = {
            "Content-Type": "application/json",
            Accept: "application/json",
        };
        if (rp.commonSdk) rHeaders["X-Common-SDK"] = rp.commonSdk;
        if (rp.userAgent) rHeaders["User-Agent"] = rp.userAgent;
        let rGas = "";
        if (rp.hasGas) {
            const rTs = String(Math.floor(Date.now() / 1000));
            const rNonce = randomHex(32).toUpperCase();
            rHeaders["X-Gas-Timestamp"] = rTs;
            rHeaders["X-Gas-Nonce"] = rNonce;
            rGas = "\n" + rTs + "\n" + rNonce;
        }
        rHeaders[rp.signKeyName || "X-Client-Sign"] = hmacSha256Hex(gameProfile.sign_key, rp.signPrefix + rBody + rGas);
        return await fetchDirect(rp.url, "POST", rHeaders, rBody);
    }

        async function handleMpayGameUserResponse(rawGameId, uid, subPath, response) {
        const sid = shortMpayGameId(rawGameId);
        const game = getGame(sid);
        if (!game || !uid) return response;
        const state = await loadState();
        if (!state.qrRemember) return response;
        const gs = getGameState(state, sid);
        const saved = findSavedQrUser(gs, uid);
        if (!saved || !isPlainObject(saved.qrUser)) return response;
        if (gs.activeMode !== "official" || isQrBridgeReady(state, sid)) return response;
        const sub = String(subPath || "").toLowerCase();
        log("mpay game_user_persist", "game=" + sid + " ch=" + String(saved.channel || "") + " uid=" + uid + (sub ? " sub=" + sub : ""));
        if (sub === "logout") {
            return setJsonResponse(response, 200, { code: 0 });
        }
        if (sub === "user_center") {
            return setJsonResponse(response, 200, { code: 0, user: saved.qrUser, entry_list: [], buttons: [] });
        }
        return setJsonResponse(response, 200, {
            user: saved.qrUser,
            ext_info: isPlainObject(saved.qrExtInfo) ? saved.qrExtInfo : { is_remember: true },
        });
    }

        async function handleUniSauthRequest(context, request, match) {
        const pathGameId = match[2] || "";
        const method = String(request.method || "").toUpperCase();
        if (method !== "POST" || typeof request.body !== "string" || !request.body) {
            return request;
        }
        let payload;
        try { payload = JSON.parse(request.body); } catch (_) { return request; }
        const gameProfile = getGame(pathGameId);
        if (!isPlainObject(payload) || !gameProfile || payload.gameid !== pathGameId) {
            return request;
        }

        const headers = request.headers || {};
        const signKeyName = findHeaderKey(headers, "X-Client-Sign");
        const timeKeyName = findHeaderKey(headers, "X-Gas-Timestamp");
        const nonceKeyName = findHeaderKey(headers, "X-Gas-Nonce");
        const origSign = signKeyName ? getHeader(headers, signKeyName) : "";
        const ts = timeKeyName ? getHeader(headers, timeKeyName) : "";
        const nonce = nonceKeyName ? getHeader(headers, nonceKeyName) : "";
        const gasSuffix = ts && nonce ? "\n" + ts + "\n" + nonce : "";
        const signPrefix = method + match[1] + (match[3] || "");

        if (!signKeyName || !HEX_SHA256_RE.test(origSign) ||
            hmacSha256Hex(gameProfile.sign_key, signPrefix + request.body + gasSuffix) !== origSign.toLowerCase()) {
            return request;
        }

        const state = await loadState();
        const gs = getGameState(state, pathGameId);
        const mode = gs.activeMode || "ios";
        const recentQrCh =
            isPlainObject(state.lastQrChannel) &&
            (!state.lastQrChannel.gameId || state.lastQrChannel.gameId === pathGameId) &&
            Date.now() - Number(state.lastQrChannel.createdAt || 0) < 30000
                ? String(state.lastQrChannel.channel || "")
                : "";
        const recentQrSauth =
            isPlainObject(state.lastQrSauth) &&
            isPlainObject(state.lastQrSauth.sauth) &&
            (!state.lastQrSauth.gameId || state.lastQrSauth.gameId === pathGameId) &&
            Date.now() - Number(state.lastQrSauth.createdAt || 0) < 30000
                ? state.lastQrSauth
                : null;
        const savedQrCand = Boolean(state.qrRemember) ? findSavedQrUser(gs, payload.sdkuid || "") : null;
        const savedQrSauth =
            savedQrCand &&
            (!payload.login_channel || payload.login_channel === "netease" || payload.login_channel === savedQrCand.channel)
                ? savedQrCand
                : null;
        const activeQrSauth = recentQrSauth || savedQrSauth;
        const recentNeteaseQr = recentQrCh === "netease";
        const useSimBridge = Boolean(gameProfile.use_simulator_bridge) && mode !== "douyin";
        const staleSimulator = useSimBridge && payload.login_channel === "netease_simulator";
        let staleChannelFixed = false;
        if ((mode === "official" || mode === "ios") && ((recentNeteaseQr && payload.login_channel !== "netease") || staleSimulator)) {
            payload = Object.assign({}, payload, {
                login_channel: "netease",
                app_channel: "app_store",
                source_app_channel: "app_store",
            });
            staleChannelFixed = true;
        }
        const isScannedThirdParty =
            mode === "official" &&
            (Boolean(activeQrSauth) ||
                (payload.platform === "ios" && Boolean(payload.login_channel) && payload.login_channel !== "netease"));

        if (mode === "ios") {
            if (recentQrSauth) {
                state.lastQrSauth = null;
                saveState(state);
            }
            const needIosReset = Boolean(gameProfile.inject_platform_prop || useSimBridge);
            if (needIosReset) {
                setCtxSlot(context, "sauthPlan_" + pathGameId, {
                    kind: "ios_reset",
                    gameId: pathGameId,
                    useSimulatorBridge: useSimBridge,
                });
            }
            if (staleChannelFixed) {
                const fixedBody = JSON.stringify(payload);
                request.headers[signKeyName] = hmacSha256Hex(gameProfile.sign_key, signPrefix + fixedBody + gasSuffix);
                updateContentLength(request.headers, fixedBody);
                request.body = fixedBody;
            }
            return request;
        }

        if (mode === "official" && !isScannedThirdParty) {
            if (payload.platform !== "ios" || payload.login_channel !== "netease") {
                return request;
            }
            const rewritten = useSimBridge
                ? Object.assign({}, payload, {
                    platform: "ad",
                    app_channel: "netease",
                    source_app_channel: "netease",
                    source_platform: "ad",
                    sdk_version: "5.21.0",
                })
                : Object.assign({}, payload, { platform: "ad" });
            const officialSpoof = applyDeviceSpoofToPayload(rewritten, state, pathGameId);
            if (officialSpoof) {
                rewritten.platform = "ad";
                applyDeviceSpoofUserAgent(request.headers, officialSpoof, ensureSpoofDeviceIds(state, pathGameId, officialSpoof));
            }
            if (useSimBridge) {
                delete rewritten.channel_gameid;
                if (typeof rewritten.sdk_ext_info === "string" && rewritten.sdk_ext_info) {
                    try {
                        const ext = JSON.parse(rewritten.sdk_ext_info);
                        if (isPlainObject(ext)) {
                            ext.app_channel = "netease";
                            ext.cp = "a";
                            ext.cv = "5.21.0";
                            rewritten.sdk_ext_info = JSON.stringify(ext);
                        }
                    } catch (_) {}
                }
            }
            const rewrittenBody = JSON.stringify(rewritten);
            request.headers[signKeyName] = hmacSha256Hex(gameProfile.sign_key, signPrefix + rewrittenBody + gasSuffix);
            updateContentLength(request.headers, rewrittenBody);
            request.body = rewrittenBody;

            const seed = Object.assign({}, rewritten);
            delete seed.hostid;
            delete seed.sdklog;
            setCtxSlot(context, "sauthPlan_" + pathGameId, {
                kind: "official",
                gameId: pathGameId,
                uid: String(payload.sdkuid || ""),
                sessionToken: String(rewritten.sessionid || ""),
                seedObj: seed,
                seedJson: JSON.stringify(seed),
                injectPlatformProp: Boolean(gameProfile.inject_platform_prop),
                useSimulatorBridge: useSimBridge,
            });
            return request;
        }

        let session = null;
        let didPreRefresh = false;
        let preRefreshRejected = false;
        if (mode === "official" && isScannedThirdParty) {
            const sq = activeQrSauth ? Object.assign({}, activeQrSauth.sauth) : null;
            const ch = String((activeQrSauth && activeQrSauth.channel) || (sq && sq.login_channel) || payload.login_channel || "");
            if (recentQrSauth) {
                state.lastQrSauth = null;
                saveState(state);
            } else if (savedQrSauth && sq && savedQrSauth.refreshToken) {
                const nowSec = Math.floor(Date.now() / 1000);
                const tokExp = parseJwtExp(sq.access_token);
                const refExp = parseJwtExp(savedQrSauth.refreshToken);
                if ((!refExp || nowSec < refExp - 60) && (!tokExp || nowSec >= tokExp - 43200)) {
                    try {
                        const refRes = await refreshNeteaseQrAccessToken(gameProfile, getReqUrl(request), pathGameId, savedQrSauth.refreshToken);
                        if (refRes.ok && refRes.token) {
                            sq.access_token = refRes.token;
                            savedQrSauth.sauth = Object.assign({}, savedQrSauth.sauth, { access_token: refRes.token });
                            savedQrSauth.refreshedAt = Date.now();
                            didPreRefresh = true;
                            saveState(state);
                        } else if (refRes.rejected) {
                            preRefreshRejected = true;
                        }
                    } catch (err) {
                        log("mpay oauth2_refresh_err", formatErr(err));
                    }
                }
            }
            const extraReq = {};
            const extraSeed = {};
            const skipSauthKeys = {
                gameid: 1, platform: 1, login_channel: 1, app_channel: 1,
                source_app_channel: 1, source_platform: 1, sdkuid: 1, sessionid: 1,
                sdk_version: 1, udid: 1, sdk_udid: 1, deviceid: 1, ip: 1,
                hostid: 1, sdklog: 1, client_login_sn: 1, aim_info: 1,
                sdk_ext_info: 1, channel_gameid: 1, username: 1,
            };
            if (sq) {
                for (const ek of Object.keys(sq)) {
                    if (skipSauthKeys[ek]) continue;
                    if (sq[ek] !== undefined && sq[ek] !== null) {
                        extraReq[ek] = sq[ek];
                        if (ek !== "is_unisdk_guest") extraSeed[ek] = sq[ek];
                    }
                }
            }
            const chCfg = getChannelCfg(pathGameId, ch);
            let uid = String((sq && sq.sdkuid) || payload.sdkuid || "");
            let sess = String((sq && sq.sessionid) || payload.sessionid || "");
            let ver = String((sq && sq.sdk_version) || (chCfg && chCfg.sdk_version) || payload.sdk_version || "");
            let diag = sq ? "qr_sauth_json" : "qr_scan_passthrough_ad";
            if (!sq && sess && sess.length >= 16) {
                try {
                    const dec = base64DecodeFlexibleUtf8(sess);
                    if (dec && /^[\x20-\x7e]+$/.test(dec)) {
                        sess = dec;
                        diag = "qr_scan_b64_unwrapped";
                    }
                } catch (_) {}
            }
            const loginCh = String((sq && sq.login_channel) || ch);
            const appCh = String((sq && sq.app_channel) || loginCh);
            session = {
                channel: loginCh,
                loginChannel: loginCh,
                appChannel: appCh,
                sdkVersion: ver,
                uid,
                session: sess,
                escapeSlash: loginCh !== "huawei" && loginCh !== "honor_sdk",
                strictUrlEncodeValues: loginCh === "huawei",
                extraReq,
                extraSeed,
                diag,
            };
        } else {
            try {
                if (mode === "4399com") session = await prepare4399Session(state, pathGameId);
                else if (mode === "bilibili_sdk") session = await prepareBiliSession(state, pathGameId);
                else if (mode === "huawei") session = await prepareHuaweiSession(state, pathGameId);
                else if (mode === "honor_sdk") session = await prepareHonorSession(state, pathGameId);
                else if (mode === "nearme_vivo") session = await prepareVivoSession(state, pathGameId);
                else if (mode === "oppo") session = await prepareOppoSession(state, pathGameId);
                else if (mode === "myapp") session = await prepareMyAppSession(state, pathGameId);
                else if (mode === "myapp_qq") session = await prepareMyAppQqSession(state, pathGameId);
                else if (mode === "uc_platform") session = await prepareUcSession(state, pathGameId);
                else if (mode === "kuaishou_new") session = await prepareKuaishouSession(state, pathGameId);
                else if (mode === "m233") session = await prepareM233Session(state, pathGameId);
                else if (mode === "douyin") session = await prepareDouyinSession(state, pathGameId);
            } catch (err) {
                log("channel_prepare_err", formatErr(err));
                if (mode !== "oppo") return request;
                session = null;
            }
        }

        if (!session) {
            log("uni_sauth skip", "game=" + pathGameId + " mode=" + mode);
            if (mode !== "oppo") return request;
            const oppoGuardObj = Object.assign({}, payload, {
                    gameid: pathGameId, platform: "ad", login_channel: "oppo", app_channel: "oppo",
                    source_app_channel: "oppo", source_platform: "ad", sdkuid: "", sessionid: "",
                });
                delete oppoGuardObj.channel_gameid;
                const oppoGuardBody = JSON.stringify(oppoGuardObj).replace(/\//g, "\\/");
            request.headers[signKeyName] = hmacSha256Hex(gameProfile.sign_key, signPrefix + oppoGuardBody + gasSuffix);
            updateContentLength(request.headers, oppoGuardBody);
            request.body = oppoGuardBody;
            __notifyOppoSauthGuard(state, gameProfile, pathGameId);
            return request;
        }

        const loginCh = session.loginChannel || session.channel;
        const appCh = session.appChannel || session.channel;
        const rewritten = Object.assign({}, payload, {
            gameid: pathGameId,
            platform: "ad",
            login_channel: loginCh,
            app_channel: appCh,
            source_app_channel: appCh,
            source_platform: "ad",
            sdkuid: session.uid,
            sessionid: session.session,
            sdk_version: session.sdkVersion,
        }, session.extraReq || {});
        delete rewritten.channel_gameid;

        if (typeof rewritten.sdk_ext_info === "string" && rewritten.sdk_ext_info) {
            try {
                const ext = JSON.parse(rewritten.sdk_ext_info);
                if (isPlainObject(ext)) {
                    ext.app_channel = appCh;
                    ext.cp = "a";
                    rewritten.sdk_ext_info = JSON.stringify(ext);
                }
            } catch (_) {
                delete rewritten.sdk_ext_info;
            }
        }

        const chSpoof = applyDeviceSpoofToPayload(rewritten, state, pathGameId);
        if (chSpoof) {
            rewritten.platform = "ad";
            rewritten.login_channel = loginCh;
            rewritten.app_channel = appCh;
            rewritten.source_app_channel = appCh;
            rewritten.source_platform = "ad";
            rewritten.model = chSpoof.model;
            rewritten.brand = chSpoof.brand;
            if (typeof rewritten.sdk_ext_info === "string" && rewritten.sdk_ext_info) {
                try {
                    const ext2 = JSON.parse(rewritten.sdk_ext_info);
                    if (isPlainObject(ext2)) { ext2.app_channel = appCh; ext2.cp = "a"; rewritten.sdk_ext_info = JSON.stringify(ext2); }
                } catch (_) {}
            }
            applyDeviceSpoofUserAgent(request.headers, chSpoof, ensureSpoofDeviceIds(state, pathGameId, chSpoof));
        }
        const rawJson = JSON.stringify(rewritten);
        const rewrittenBody = session.escapeSlash ? rawJson.replace(/\//g, "\\/") : rawJson;
        request.headers[signKeyName] = hmacSha256Hex(gameProfile.sign_key, signPrefix + rewrittenBody + gasSuffix);
        updateContentLength(request.headers, rewrittenBody);
        request.body = rewrittenBody;

        const seedObj = Object.assign({}, rewritten, {
            sdk_udid: String(rewritten.udid || ""),
        }, session.extraSeed || {});
        delete seedObj.hostid;
        delete seedObj.sdklog;

        const usedSavedQrUid = (!recentQrSauth && savedQrSauth) ? String(savedQrSauth.uid || "") : "";
        setCtxSlot(context, "sauthPlan_" + pathGameId, {
            kind: "channel",
            gameId: pathGameId,
            gameName: gameProfile.name,
            channel: session.channel,
            loginCh,
            appCh,
            uid: session.uid,
            sessionToken: session.session,
            strictUrlEncodeValues: Boolean(session.strictUrlEncodeValues),
            injectPlatformProp: Boolean(gameProfile.inject_platform_prop),
            useSimulatorBridge: useSimBridge,
            diag: session.diag,
            savedQrUid: usedSavedQrUid,
            qrRefreshUid: (Boolean(state.qrRemember) && activeQrSauth && activeQrSauth.uid) ? String(activeQrSauth.uid) : "",
            savedQrReplay: usedSavedQrUid ? {
                url: getReqUrl(request),
                signPrefix,
                signKeyName,
                hasGas: Boolean(ts && nonce),
                escapeSlash: Boolean(session.escapeSlash),
                didPreRefresh,
                preRefreshRejected,
                commonSdk: getHeader(headers, "X-Common-SDK") || "",
                userAgent: getHeader(headers, "User-Agent") || "",
                rewritten,
            } : null,
            seedObj,
        });
        return request;
    }

    async function handleUniSauthResponse(context, response, match) {
        const pathGameId = match[2] || "";
        const rawPlan = takeCtxSlot(context, "sauthPlan_" + pathGameId, 30000);
        const plan = isPlainObject(rawPlan) ? rawPlan : null;
        if (!plan || plan.gameId !== pathGameId) return response;

        let statusCode = Number(response.statusCode || 0);
        const rawBody = typeof response.body === "string" ? response.body : "";
        let finalBody = rawBody;
        let replayed = false;

        if (plan.kind === "ios_reset") {
            try {
                const respObj = JSON.parse(rawBody);
                if (statusCode === 200 && isPlainObject(respObj) && (respObj.code === 200 || respObj.code === "200")) {
                    const loginObj = JSON.parse(base64DecodeUtf8(respObj.unisdk_login_json));
                    if (isPlainObject(loginObj)) {
                        let props = loginObj.props;
                        let asStr = false;
                        if (props === undefined || props === null) props = {};
                        else if (typeof props === "string") { asStr = true; props = JSON.parse(props); }
                        if (isPlainObject(props)) {
                            const resetProps = { PLATFORM: "ios" };
                            if (plan.useSimulatorBridge) {
                                resetProps.LOGIN_CHANNEL = "netease";
                                resetProps.APP_CHANNEL = "app_store";
                                resetProps.PAY_CHANNEL = "app_store";
                                resetProps.SOURCE_APP_CHANNEL = "app_store";
                                resetProps.SOURCE_PLATFORM = "ios";
                                if (typeof loginObj.sdkuid === "string" && loginObj.sdkuid) {
                                    resetProps.UID = loginObj.sdkuid;
                                    resetProps.UIN = loginObj.sdkuid;
                                }
                                if (typeof loginObj.username === "string" && loginObj.username) {
                                    resetProps.FULL_UID = loginObj.username;
                                    resetProps.FULL_UIN = loginObj.username;
                                }
                            }
                            for (const k of Object.keys(props)) {
                                if (Object.prototype.hasOwnProperty.call(resetProps, k.toUpperCase())) delete props[k];
                            }
                            Object.assign(props, resetProps);
                            loginObj.props = asStr ? JSON.stringify(props) : props;
                            respObj.unisdk_login_json = base64EncodeUtf8(JSON.stringify(loginObj));
                            finalBody = JSON.stringify(respObj);
                        }
                    }
                }
            } catch (_) {}
            return finalBody !== rawBody ? setModifiedJsonBody(response, finalBody) : response;
        }

        if (plan.kind === "official") {
            try {
                const respObj = JSON.parse(rawBody);
                if (statusCode === 200 && isPlainObject(respObj) && (respObj.code === 200 || respObj.code === "200")) {
                    const loginObj = JSON.parse(base64DecodeUtf8(respObj.unisdk_login_json));
                    if (isPlainObject(loginObj) && loginObj.sdkuid === plan.uid) {
                        let props = loginObj.props;
                        let asStr = false;
                        if (props === undefined || props === null) props = {};
                        else if (typeof props === "string") { asStr = true; props = JSON.parse(props); }
                        if (isPlainObject(props)) {
                            const backfill = { SAUTH_JSON: plan.seedJson };
                            if (plan.injectPlatformProp || plan.useSimulatorBridge) {
                                backfill.PLATFORM = "ad";
                            }
                            if (plan.useSimulatorBridge) {
                                const seedObj = isPlainObject(plan.seedObj) ? plan.seedObj : JSON.parse(plan.seedJson || "{}");
                                const uname = (typeof loginObj.username === "string" && loginObj.username) ? loginObj.username : "";
                                const finalUid = String(loginObj.sdkuid || plan.uid || "");
                                if (uname) {
                                    backfill.FULL_UID = uname;
                                    backfill.FULL_UIN = uname;
                                }
                                backfill.SAUTH_STR = buildSimulatorSauthStr(seedObj, "netease", "netease", uname, false, finalUid);
                                backfill.LOGIN_CHANNEL = "netease_simulator";
                                backfill.APP_CHANNEL = "netease";
                                backfill.PAY_CHANNEL = "netease";
                                backfill.SOURCE_APP_CHANNEL = "netease";
                                backfill.SOURCE_PLATFORM = "ad";
                                backfill.UID = finalUid;
                                backfill.UIN = finalUid;
                                backfill.SESSION = String(plan.sessionToken || "");
                            }
                            for (const k of Object.keys(props)) {
                                if (Object.prototype.hasOwnProperty.call(backfill, k.toUpperCase())) delete props[k];
                            }
                            Object.assign(props, backfill);
                            loginObj.props = asStr ? JSON.stringify(props) : props;
                            respObj.unisdk_login_json = base64EncodeUtf8(JSON.stringify(loginObj));
                            finalBody = JSON.stringify(respObj);
                        }
                    }
                }
            } catch (_) {}
            return finalBody !== rawBody ? setModifiedJsonBody(response, finalBody) : response;
        }

        try {
            let respObj = JSON.parse(rawBody);
            if (plan.savedQrUid && isPlainObject(respObj) && (respObj.code === 401 || respObj.code === "401")) {
                const st = await loadState();
                const g = getGameState(st, pathGameId);
                const rec = findSavedQrUser(g, plan.savedQrUid);
                const rp = isPlainObject(plan.savedQrReplay) ? plan.savedQrReplay : null;
                const gameProfile = getGame(pathGameId);
                const nowSec = Math.floor(Date.now() / 1000);
                const refExp = rec && rec.refreshToken ? parseJwtExp(rec.refreshToken) : 0;
                const refValid = Boolean(rec && rec.refreshToken && (!refExp || nowSec < refExp - 60));
                let shouldDelete = false;
                if (rp && gameProfile && refValid && !rp.didPreRefresh && !rp.preRefreshRejected) {
                    try {
                        const refRes = await refreshNeteaseQrAccessToken(gameProfile, rp.url, pathGameId, rec.refreshToken);
                        if (refRes.ok && refRes.token) {
                            rec.sauth = Object.assign({}, isPlainObject(rec.sauth) ? rec.sauth : {}, { access_token: refRes.token });
                            rec.refreshedAt = Date.now();
                            if (isPlainObject(g.savedQrSauth) && String(g.savedQrSauth.uid || "") === plan.savedQrUid) g.savedQrSauth = rec;
                            saveState(st);
                            const replay = await replaySavedQrUniSauth(gameProfile, rp, refRes.token);
                            if (replay && typeof replay.body === "string") {
                                let replayObj = null;
                                try { replayObj = JSON.parse(replay.body); } catch (_) {}
                                if (Number(replay.statusCode) === 200 && isPlainObject(replayObj) && (replayObj.code === 200 || replayObj.code === "200")) {
                                    respObj = replayObj;
                                    statusCode = 200;
                                    finalBody = replay.body;
                                    replayed = true;
                                    if (isPlainObject(plan.seedObj)) plan.seedObj.access_token = refRes.token;
                                    log("mpay saved_qr_401_recovered", "game=" + pathGameId + " uid=" + plan.savedQrUid);
                                } else if (isPlainObject(replayObj) && (replayObj.code === 401 || replayObj.code === "401")) {
                                    shouldDelete = true;
                                }
                            }
                        } else if (refRes.rejected) {
                            shouldDelete = true;
                        }
                    } catch (err) {
                        log("mpay saved_qr_401_retry_err", formatErr(err));
                    }
                } else if (!refValid || !rp || rp.didPreRefresh || rp.preRefreshRejected) {
                    shouldDelete = true;
                }
                if (shouldDelete) {
                    if (isPlainObject(g.savedQrUsers)) delete g.savedQrUsers[plan.savedQrUid];
                    if (isPlainObject(g.savedQrSauth) && String(g.savedQrSauth.uid || "") === plan.savedQrUid) g.savedQrSauth = null;
                    saveState(st);
                    log("mpay saved_qr_expired", "game=" + pathGameId + " uid=" + plan.savedQrUid);
                }
            }
            if (statusCode === 200 && isPlainObject(respObj) && (respObj.code === 200 || respObj.code === "200")) {
                const loginObj = JSON.parse(base64DecodeUtf8(respObj.unisdk_login_json));
                if (plan.qrRefreshUid && isPlainObject(loginObj) && isPlainObject(loginObj.oauth2)) {
                    const st = await loadState();
                    const g = getGameState(st, pathGameId);
                    if (syncSavedQrOauth2(g, pathGameId, plan.qrRefreshUid, loginObj)) {
                        saveState(st);
                    }
                }
                if (isPlainObject(loginObj) && isPlainObject(plan.seedObj)) {
                    const seedJson = JSON.stringify(plan.seedObj);
                    const finalUid = String(loginObj.sdkuid || plan.uid);
                    const strMap = Object.assign({}, plan.seedObj);
                    if (typeof loginObj.username === "string") strMap.username = loginObj.username;
                    const sauthStr = plan.useSimulatorBridge
                        ? buildSimulatorSauthStr(plan.seedObj, plan.loginCh, plan.appCh, typeof loginObj.username === "string" ? loginObj.username : "", Boolean(plan.strictUrlEncodeValues), finalUid)
                        : plan.strictUrlEncodeValues
                            ? Object.keys(strMap).map((k) => k + "=" + quoteStrict(strMap[k])).join("&")
                            : encodeUrlQueryAllowed(Object.keys(strMap).map((k) => k + "=" + String(strMap[k])).join("&"));

                    let props = loginObj.props;
                    let asStr = false;
                    if (props === undefined || props === null) props = {};
                    else if (typeof props === "string") { asStr = true; props = JSON.parse(props); }

                    if (isPlainObject(props)) {
                        const backfill = {
                            SAUTH_JSON: seedJson,
                            SAUTH_STR: sauthStr,
                            LOGIN_CHANNEL: plan.useSimulatorBridge ? "netease_simulator" : plan.loginCh,
                            APP_CHANNEL: plan.appCh,
                            SOURCE_APP_CHANNEL: plan.appCh,
                            SOURCE_PLATFORM: "ad",
                            UID: finalUid,
                            UIN: finalUid,
                            CHANNEL_UID: finalUid,
                            SDK_CHANNEL_ID: plan.loginCh,
                            SESSION: plan.sessionToken,
                            EXT_ACCESS_TOKEN: "",
                            EXT_ACCOUNT_ID: "",
                        };
                        if (plan.useSimulatorBridge) backfill.PAY_CHANNEL = plan.appCh;
                        if (typeof loginObj.username === "string" && loginObj.username) {
                            backfill.FULL_UIN = loginObj.username;
                            if (plan.useSimulatorBridge) backfill.FULL_UID = loginObj.username;
                        }
                        if (plan.injectPlatformProp || plan.useSimulatorBridge) {
                            backfill.PLATFORM = "ad";
                        }
                        for (const k of Object.keys(props)) {
                            if (Object.prototype.hasOwnProperty.call(backfill, k.toUpperCase())) delete props[k];
                        }
                        Object.assign(props, backfill);
                        loginObj.props = asStr ? JSON.stringify(props) : props;
                        respObj.unisdk_login_json = base64EncodeUtf8(JSON.stringify(loginObj));
                        finalBody = JSON.stringify(respObj);
                    }
                }
            }
        } catch (_) {}

        if (replayed) {
            response.statusCode = 200;
            return setModifiedJsonBody(response, finalBody);
        }
        return finalBody !== rawBody ? setModifiedJsonBody(response, finalBody) : response;
    }

    // ── Safari Control Panel + Inline QR SVG Encoder ──────────

    function summarizeState(state, gameId) {
        const gid = resolveGameId(gameId || state.panelGame);
        const game = getGame(gid);
        const gs = getGameState(state, gid);
        const modesForGame = getModesForGame(gid);
        const games = Object.keys(GAMES).map((id) => {
            const g = GAMES[id];
            const st = getGameState(state, id);
            const activeMeta = MODES.find((m) => m.id === st.activeMode);
            return {
                id,
                name: g.name,
                activeMode: st.activeMode,
                activeModeName: activeMeta ? (activeMeta.shortName || activeMeta.name) : st.activeMode,
                channelCount: Object.keys(g.channels || {}).length,
            };
        });
        const list = modesForGame.map((m) => {
            if (m.auth === "none") {
                return {
                    id: m.id,
                    name: m.name,
                    shortName: m.shortName || m.name,
                    desc: m.desc,
                    auth: m.auth,
                    active: gs.activeMode === m.id,
                    loggedIn: true,
                    nick: "",
                    updatedAt: 0,
                };
            }
            const bucket = getChannelBucket(gs, m.id);
            const activeEntry = bucket.list.find((e) => e.id === bucket.activeId) || bucket.list[0] || null;
            const c = activeEntry ? activeEntry.cred : null;
            const accounts = bucket.list.map((e) => {
                const ec = e.cred || {};
                const acc = {
                    id: e.id,
                    nick: ec.nick ? String(ec.nick) : e.id,
                    uid: extractChannelUid(m.id, ec),
                    updatedAt: ec.updatedAt ? Number(ec.updatedAt) : 0,
                };
                if (typeof e.note === "string" && e.note) acc.note = e.note;
                if (m.id === "nearme_vivo" && Array.isArray(ec.subAccounts)) {
                    acc.subAccounts = ec.subAccounts;
                    acc.subOpenId = ec.subOpenId || "";
                }
                if (m.id === "oppo" && Array.isArray(ec.subAccounts)) {
                    acc.subAccounts = ec.subAccounts;
                    acc.subOpenId = ec.chosenAccountId || "";
                }
                if (m.id === "uc_platform" && Array.isArray(ec.subAccounts)) {
                    acc.subAccounts = ec.subAccounts;
                    acc.subOpenId = ec.accountId || "";
                }
                return acc;
            });
            const item = {
                id: m.id,
                name: m.name,
                shortName: m.shortName || m.name,
                desc: m.desc,
                auth: m.auth,
                active: gs.activeMode === m.id,
                loggedIn: Boolean(c),
                nick: c && c.nick ? String(c.nick) : "",
                updatedAt: c && c.updatedAt ? Number(c.updatedAt) : 0,
                activeAccountId: bucket.activeId || "",
                accounts,
            };
            if (m.id === "nearme_vivo" && c && Array.isArray(c.subAccounts)) {
                item.subAccounts = c.subAccounts;
                item.subOpenId = c.subOpenId || "";
            }
            if (m.id === "oppo" && c && Array.isArray(c.subAccounts)) {
                item.subAccounts = c.subAccounts;
                item.subOpenId = c.chosenAccountId || "";
            }
            if (m.id === "uc_platform" && c && Array.isArray(c.subAccounts)) {
                item.subAccounts = c.subAccounts;
                item.subOpenId = c.accountId || "";
            }
            return item;
        });
        const appScheme = String((game && game.app_scheme) || "").trim();
        return {
            version: SCRIPT_VERSION,
            platform: PLATFORM_ID,
            platformLabel: PLATFORM_LABEL,
            gameId: gid,
            gameName: game ? game.name : gid,
            appScheme,
            qrRemember: Boolean(state.qrRemember),
            scriptTag: SCRIPT_TAG,
            deviceSpoof: normalizeDeviceSpoofMode(state.deviceSpoof),
            games,
            activeMode: gs.activeMode,
            modes: list,
        };
    }

    function renderPanelHtml() {
        return `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<title>网易多渠道 · 液态玻璃</title>

<style>
:root{color-scheme:light dark;--text:#0f172a;--muted:#5b6478;--accent:#4f46e5;--accent-2:#7c3aed;--accent-bg:rgba(79,70,229,.10);--ok:#059669;--ok-bg:rgba(5,150,105,.14);--danger:#dc2626;--danger-bg:rgba(220,38,38,.12);--border:rgba(255,255,255,.55);--soft:rgba(255,255,255,.35);--glass:rgba(255,255,255,.42);--glass-strong:rgba(255,255,255,.62);--shadow:0 24px 60px -28px rgba(49,46,129,.45),inset 0 1px 0 rgba(255,255,255,.85);--edge:inset 0 0 0 1px rgba(255,255,255,.45)}
@media (prefers-color-scheme:dark){:root{--text:#eef0ff;--muted:#aab2c8;--accent:#a5b4fc;--accent-2:#c4b5fd;--accent-bg:rgba(165,180,252,.14);--border:rgba(255,255,255,.16);--soft:rgba(255,255,255,.06);--glass:rgba(22,24,48,.45);--glass-strong:rgba(22,24,48,.7);--shadow:0 24px 60px -28px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.16);--edge:inset 0 0 0 1px rgba(255,255,255,.10)}}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;min-height:100%}
body{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Helvetica Neue",sans-serif;color:var(--text);-webkit-font-smoothing:antialiased;padding:0 0 env(safe-area-inset-bottom);background:
  radial-gradient(60% 50% at 15% 5%,rgba(99,102,241,.55),transparent 60%),
  radial-gradient(55% 45% at 90% 15%,rgba(236,72,153,.42),transparent 60%),
  radial-gradient(50% 40% at 60% 90%,rgba(34,211,238,.40),transparent 60%),
  radial-gradient(70% 60% at 20% 80%,rgba(168,85,247,.40),transparent 60%),
  linear-gradient(160deg,#eef1ff 0%,#f7f2ff 50%,#eefcff 100%);
  background-attachment:fixed}
@media (prefers-color-scheme:dark){body{background:
  radial-gradient(60% 50% at 15% 5%,rgba(99,102,241,.35),transparent 60%),
  radial-gradient(55% 45% at 90% 15%,rgba(236,72,153,.22),transparent 60%),
  radial-gradient(50% 40% at 60% 90%,rgba(34,211,238,.18),transparent 60%),
  radial-gradient(70% 60% at 20% 80%,rgba(168,85,247,.22),transparent 60%),
  linear-gradient(160deg,#0b0d1f 0%,#12102a 50%,#0a1420 100%);background-attachment:fixed}}
.wrap{max-width:480px;margin:0 auto;padding:14px 14px 30px}
.head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.head h1{font-size:24px;font-weight:800;margin:0;letter-spacing:-.4px;line-height:1.15;background:linear-gradient(90deg,var(--accent),var(--accent-2));-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{font-size:12px;color:var(--muted);margin-top:6px;line-height:1.4}
.links{display:flex;align-items:center;gap:6px;flex-shrink:0}
.gh,.bili{font-size:11px;font-weight:700;color:var(--text);text-decoration:none;background:var(--glass);backdrop-filter:blur(16px) saturate(1.5);-webkit-backdrop-filter:blur(16px) saturate(1.5);border:1px solid var(--border);padding:6px 11px;border-radius:999px;white-space:nowrap;box-shadow:var(--shadow)}
.bili{color:#db2777}.gh{color:#1d4ed8}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 12px}
.tab{appearance:none;border:1px solid var(--border);background:var(--glass);backdrop-filter:blur(18px) saturate(1.6);-webkit-backdrop-filter:blur(18px) saturate(1.6);color:var(--text);border-radius:999px;padding:8px 13px;font-size:13px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;line-height:1.2;box-shadow:var(--shadow);transition:transform .15s}
.tab:active{transform:scale(.97)}
.tab.active{background:linear-gradient(135deg,rgba(79,70,229,.92),rgba(124,58,237,.92));border-color:rgba(255,255,255,.5);color:#fff}
.tab .tmode{font-size:10px;font-weight:700;padding:2px 6px;border-radius:999px;background:var(--accent-bg);color:var(--accent)}
.tab.active .tmode{background:rgba(255,255,255,.25);color:#fff}
.card{position:relative;background:var(--glass);backdrop-filter:blur(28px) saturate(1.7);-webkit-backdrop-filter:blur(28px) saturate(1.7);border:1px solid var(--border);border-radius:22px;padding:14px;margin-bottom:12px;box-shadow:var(--shadow),var(--edge);overflow:hidden}
.card:before{content:"";position:absolute;left:8%;right:30%;top:0;height:46%;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0));pointer-events:none}
@media (prefers-color-scheme:dark){.card:before{background:linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,0))}}
.card>*{position:relative}
.sec-h{display:flex;align-items:center;justify-content:space-between;margin:0 0 10px}
.sec-t{font-size:14px;font-weight:800}.sec-m{font-size:11px;color:var(--muted)}
.off-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.off-btn{appearance:none;border:1px solid var(--border);background:var(--soft);color:var(--text);border-radius:14px;padding:10px 12px;font-size:13px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:6px;transition:transform .15s}
.off-btn:active{transform:scale(.98)}
.off-btn.active{border-color:rgba(99,102,241,.6);background:linear-gradient(135deg,rgba(79,70,229,.18),rgba(124,58,237,.16));color:var(--accent)}
.off-tag{font-size:11px;font-weight:700;color:var(--muted)}.off-btn.active .off-tag{color:var(--accent)}
.act-bar{margin-top:10px;padding:9px 12px;border-radius:14px;background:linear-gradient(135deg,rgba(79,70,229,.14),rgba(124,58,237,.12));color:var(--accent);font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;border:1px solid rgba(99,102,241,.25)}
.act-bar .ab-txt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.act-bar .ab-go{font-size:11px;opacity:.85;white-space:nowrap}
.div{height:1px;background:var(--border);margin:12px 0}
.opt{display:flex;align-items:center;justify-content:space-between;gap:10px}
.opt .ot{font-size:13px;font-weight:700}.opt .od{font-size:11px;color:var(--muted);margin-top:2px}
.sw{position:relative;display:inline-block;width:46px;height:27px;flex:0 0 46px}
.sw input{opacity:0;width:0;height:0;position:absolute}
.sw span{position:absolute;inset:0;background:rgba(120,120,140,.35);border-radius:999px;transition:.2s;cursor:pointer;box-shadow:inset 0 1px 2px rgba(0,0,0,.15)}
.sw span:before{content:"";position:absolute;width:21px;height:21px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.2s;box-shadow:0 2px 6px rgba(0,0,0,.25)}
.sw input:checked+span{background:linear-gradient(135deg,var(--accent),var(--accent-2))}
.sw input:checked+span:before{transform:translateX(19px)}
.cgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.ctile{appearance:none;border:1px solid var(--border);background:var(--soft);color:var(--text);border-radius:16px;padding:10px 6px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:58px;position:relative;text-align:center;transition:transform .15s}
.ctile:active{transform:scale(.97)}
.ctile.sel{border-color:rgba(255,255,255,.9);background:var(--glass-strong)}
.ctile.active{border-color:rgba(99,102,241,.7);background:linear-gradient(135deg,rgba(79,70,229,.2),rgba(124,58,237,.18))}
.ctile .cn{font-size:13px;font-weight:800;line-height:1.15;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ctile .cs{font-size:11px;font-weight:700;color:var(--muted);line-height:1.1}.ctile .cs.ok{color:var(--ok)}.ctile .cs.on{color:var(--accent)}
.detail{margin-top:12px;padding-top:12px;border-top:1px solid var(--border)}
.dhead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.dtitle{font-size:15px;font-weight:800;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dempty{font-size:12px;color:var(--muted);padding:6px 2px;line-height:1.5}
.abar{display:flex;align-items:center;gap:6px}
.asel{flex:1;min-width:0;height:38px;padding:0 12px;border-radius:13px;border:1px solid var(--border);background:var(--soft);color:var(--text);font-size:13px;font-weight:700}
.asel.on{border-color:rgba(99,102,241,.6);background:var(--accent-bg);color:var(--accent)}
.abar .usebtn{flex:0 0 auto;height:38px;padding:0 13px;font-size:12px;border-radius:13px;white-space:nowrap}
.abar .adel{width:36px;height:38px;flex:0 0 36px;border:1px solid var(--border);border-radius:13px;background:var(--soft)}
.subrow{margin-top:8px}
.alist{display:flex;flex-direction:column;gap:8px}
.aitem{border:1px solid var(--border);border-radius:16px;background:var(--soft);overflow:hidden}
.aitem.on{border-color:rgba(99,102,241,.6);background:linear-gradient(135deg,rgba(79,70,229,.14),rgba(124,58,237,.12))}
.arow{display:flex;align-items:center;gap:6px;padding:5px 6px 5px 12px}
.apick{appearance:none;border:0;background:transparent;color:inherit;flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;cursor:pointer;text-align:left}
.aleft{display:flex;align-items:center;gap:9px;min-width:0;flex:1}
.adot{width:8px;height:8px;border-radius:50%;background:rgba(150,160,180,.6);flex:0 0 8px;box-shadow:0 0 0 3px rgba(148,163,184,.18)}
.aitem.sel .adot{background:var(--ok);box-shadow:0 0 0 3px var(--ok-bg)}
.aitem.on .adot{background:var(--accent);box-shadow:0 0 0 3px var(--accent-bg)}
.ainfo{min-width:0;flex:1}
.anick{font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.atag{font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(100,116,139,.16);color:var(--muted);white-space:nowrap;flex:0 0 auto}
.aitem.on .atag{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:#fff}
.adel{appearance:none;border:0;background:transparent;color:var(--muted);width:30px;height:30px;border-radius:10px;font-size:17px;line-height:1;cursor:pointer;flex:0 0 30px;display:inline-flex;align-items:center;justify-content:center}
.adel:active{background:var(--danger-bg);color:var(--danger)}
.subwrap{padding:0 12px 10px 30px}
.subsel{width:100%;padding:7px 9px;border-radius:11px;border:1px solid var(--border);font-size:12px;background:var(--glass-strong);color:var(--text)}
.foot{font-size:11px;color:var(--muted);text-align:center;line-height:1.6;margin:10px 6px 0}
.btns{display:flex;flex-wrap:wrap;gap:8px}
button,a.btn{appearance:none;border:0;border-radius:13px;padding:9px 14px;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;transition:transform .15s}
button:active,a.btn:active{transform:scale(.97)}
.sm{padding:6px 11px;font-size:12px;border-radius:11px}
.primary{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:#fff;box-shadow:0 10px 24px -10px rgba(79,70,229,.8),inset 0 1px 0 rgba(255,255,255,.35)}
.ghost{background:var(--soft);color:var(--text);border:1px solid var(--border)}.danger{background:var(--danger-bg);color:var(--danger)}
select,input{padding:9px 11px;border-radius:12px;border:1px solid var(--border);font-size:14px;background:var(--glass-strong);color:var(--text);max-width:100%}
.frow{display:flex;gap:8px;margin:10px 0}.frow input{flex:1;min-width:0}
.uc-acct{width:100%;text-align:left;padding:11px 13px;margin:6px 0;border:1px solid var(--border);border-radius:14px;background:var(--soft);font-size:13px;font-weight:700;color:var(--text)}
.modal{position:fixed;inset:0;background:rgba(10,10,30,.45);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);display:none;align-items:center;justify-content:center;padding:16px;z-index:99}
.modal.open{display:flex}
.mbox{background:var(--glass-strong);backdrop-filter:blur(30px) saturate(1.6);-webkit-backdrop-filter:blur(30px) saturate(1.6);border:1px solid var(--border);border-radius:26px;padding:20px;width:100%;max-width:360px;text-align:center;box-shadow:var(--shadow)}
.title{font-size:17px;font-weight:800}
#qrBox{margin:14px auto;min-height:220px;display:flex;align-items:center;justify-content:center}
#qrBox img,#qrBox svg{width:220px;height:220px;border-radius:16px;border:1px solid var(--border);background:#fff;padding:6px}
.tip{font-size:13px;color:var(--muted);margin:8px 0 12px;line-height:1.5}.status{font-size:13px;font-weight:700;margin:6px 0}
.toast{position:fixed;bottom:calc(env(safe-area-inset-bottom) + 22px);left:50%;transform:translateX(-50%);background:rgba(15,23,42,.85);backdrop-filter:blur(12px);color:#fff;padding:9px 16px;border-radius:999px;font-size:12px;font-weight:600;display:none;z-index:120;white-space:nowrap;box-shadow:0 10px 25px -8px rgba(0,0,0,.5)}
.netinfo .ni-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ni{background:var(--soft);border:1px solid var(--border);border-radius:14px;padding:9px 11px;min-width:0}
.ni.wide{grid-column:1/-1}
.ni .k{font-size:11px;font-weight:700;color:var(--muted)}
.ni .v{font-size:14px;font-weight:800;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ni .v.ip{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;background:linear-gradient(90deg,var(--accent),var(--accent-2));-webkit-background-clip:text;background-clip:text;color:transparent}
.ni .v.err{color:var(--danger);font-size:12px}
.ni .skeleton{display:inline-block;width:70%;height:14px;border-radius:6px;background:linear-gradient(90deg,rgba(148,163,184,.25),rgba(148,163,184,.45),rgba(148,163,184,.25));background-size:200% 100%;animation:ni-shimmer 1.2s linear infinite;vertical-align:middle}
@keyframes ni-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
.netinfo .ni-refresh{margin-top:8px;width:100%;height:32px;font-size:12px;border-radius:11px}
/* 平板 */
@media (min-width:768px){
  .wrap{max-width:880px;padding:0 24px 36px}
  .head h1{font-size:30px}.sub{font-size:14px;margin-top:8px}
  .tabs{gap:10px;margin:18px 0 14px}.tab{padding:10px 16px;font-size:14px}
  #list{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:16px;align-items:start}
  #list>.card{margin:0;padding:18px}#list>.card:only-child{grid-column:1/-1}
  .off-grid{grid-template-columns:1fr;gap:10px}.off-btn{padding:13px 14px;font-size:14px}
  .cgrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.ctile{min-height:70px}.ctile .cn{font-size:14px}
  .netinfo{padding:18px}.ni{padding:11px 13px}.ni .v{font-size:15px}
  .foot{font-size:12px;margin-top:14px}
  .modal .mbox{max-width:420px;padding:24px}#qrBox img,#qrBox svg{width:240px;height:240px}
}
@media (min-width:1100px){.wrap{max-width:980px}.cgrid{grid-template-columns:repeat(4,minmax(0,1fr))}}

.mod-badge{font-size:11px;font-weight:800;color:#fff;background:linear-gradient(90deg,#5b6cff,#c084fc);padding:6px 11px;border-radius:999px;white-space:nowrap;box-shadow:var(--shadow)}

.links{flex-wrap:wrap;justify-content:flex-end}
@media (max-width:480px){.head{flex-direction:column;align-items:stretch}.links{justify-content:flex-start}}
.fb-card{padding:12px 14px;margin:10px 0 12px;border-radius:18px}
.fb-title{font-size:12px;font-weight:700;color:var(--muted);margin-bottom:8px;display:flex;justify-content:space-between;align-items:center}
.fb-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.fb-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;text-decoration:none;padding:10px 6px;border-radius:13px;background:rgba(255,255,255,.66);border:1px solid rgba(255,255,255,.85);box-shadow:0 4px 14px rgba(30,40,80,.06);color:#1d2433;font-weight:700;font-size:13px;line-height:1.3;transition:transform .12s ease,background .12s ease}
.fb-btn:active{transform:scale(.97);background:rgba(255,255,255,.92)}
.fb-btn small{font-size:10px;font-weight:500;color:#6b7280;margin-top:3px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fb-btn.fb-ask{border-color:rgba(99,102,241,.28);background:rgba(99,102,241,.09);color:#4338ca}
.fb-btn.fb-qq{border-color:rgba(14,165,233,.28);background:rgba(14,165,233,.09);color:#0369a1}
.fb-btn.fb-dy{border-color:rgba(244,63,94,.24);background:rgba(244,63,94,.07);color:#be123c}
@media (max-width:380px){.fb-btn{font-size:12px;padding:9px 4px}.fb-btn small{font-size:9px}}

@media (min-width:768px){.wrap{padding:18px 24px 36px}}
.mod-badge{font-size:11px;font-weight:800;color:#fff;background:linear-gradient(90deg,#5b6cff,#c084fc);padding:6px 11px;border-radius:999px;white-space:nowrap;box-shadow:var(--shadow)}

.links{flex-wrap:wrap;justify-content:flex-end}
@media (max-width:480px){.head{flex-direction:column;align-items:stretch}.links{justify-content:flex-start}}
.fb-card{padding:12px 14px;margin:10px 0 12px;border-radius:18px}
.fb-title{font-size:12px;font-weight:700;color:var(--muted);margin-bottom:8px;display:flex;justify-content:space-between;align-items:center}
.fb-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.fb-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;text-decoration:none;padding:10px 6px;border-radius:13px;background:rgba(255,255,255,.66);border:1px solid rgba(255,255,255,.85);box-shadow:0 4px 14px rgba(30,40,80,.06);color:#1d2433;font-weight:700;font-size:13px;line-height:1.3;transition:transform .12s ease,background .12s ease}
.fb-btn:active{transform:scale(.97);background:rgba(255,255,255,.92)}
.fb-btn small{font-size:10px;font-weight:500;color:#6b7280;margin-top:3px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fb-btn.fb-ask{border-color:rgba(99,102,241,.28);background:rgba(99,102,241,.09);color:#4338ca}
.fb-btn.fb-qq{border-color:rgba(14,165,233,.28);background:rgba(14,165,233,.09);color:#0369a1}
.fb-btn.fb-dy{border-color:rgba(244,63,94,.24);background:rgba(244,63,94,.07);color:#be123c}
@media (max-width:380px){.fb-btn{font-size:12px;padding:9px 4px}.fb-btn small{font-size:9px}}

/* 右上角打赏码蓝色入口（适配 iPhone 与 iPad） */
.head{display:flex;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 10px}
.head h1{flex:0 1 auto}
.reward-link{order:2;display:inline-flex;align-items:center;justify-content:center;gap:5px;flex-shrink:0;margin-left:auto;padding:7px 13px;border-radius:999px;font-size:12px;font-weight:700;line-height:1.2;color:#ffffff !important;text-decoration:none;white-space:nowrap;background:linear-gradient(135deg,#1677ff 0%,#2f8cff 55%,#38bdf8 100%);border:1px solid rgba(59,130,246,.45);box-shadow:0 6px 16px rgba(37,99,235,.28),inset 0 1px 0 rgba(255,255,255,.35);-webkit-tap-highlight-color:transparent}
.reward-link:active{transform:scale(.96)}
.reward-link svg{width:13px;height:13px;flex-shrink:0;display:block}
.head .links{order:3;flex:1 1 100%;justify-content:flex-start;align-items:center;flex-wrap:wrap;margin-top:2px}
@media (min-width:768px){
  .head{row-gap:10px}
  .head .links{order:2;flex:0 1 auto;margin-left:auto;margin-top:0}
  .reward-link{order:3;margin-left:2px;padding:8px 15px;font-size:13px}
}
.dacts{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.vbtn{width:32px;height:32px;border-radius:50%;border:1.5px solid var(--border,#d0d5dd);background:var(--soft,rgba(120,120,140,.1));color:var(--muted,#667085);display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;flex-shrink:0;transition:all .18s ease;vertical-align:middle}
.vbtn:active{transform:scale(.94)}
.vbtn.ok{color:var(--ok,#12a150);border-color:var(--ok,#12a150);background:var(--ok-bg,rgba(18,161,80,.1))}
.vbtn.exp{color:var(--danger,#d92d20);border-color:var(--danger,#d92d20);background:var(--danger-bg,rgba(217,45,32,.12))}
.vbtn.spin{color:var(--accent,#2f6bff);border-color:var(--accent,#2f6bff)}
.vbtn.spin svg{animation:verifySpin .85s linear infinite}
@keyframes verifySpin{to{transform:rotate(360deg)}}
.vtag{font-size:11px;font-weight:600;white-space:nowrap;color:var(--muted,#667085)}
.vtag.ok{color:var(--ok,#12a150)}
.vtag.exp{color:var(--danger,#d92d20)}
.vtag.net{color:#d97706}
.upd-bar{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
.log-btn{border:1px solid var(--border,#d0d5dd);background:var(--soft,rgba(120,120,140,.1));color:var(--text,#101828);border-radius:999px;padding:4px 12px;font-size:12px;font-weight:600;cursor:pointer;line-height:1.5}
.log-btn:active{opacity:.8}
.upd-ver-tag{font-size:11px;color:var(--muted,#667085)}
.upd-banner{margin:10px 0;padding:12px 14px;border-radius:14px;border:1.5px solid var(--accent,#2f6bff);background:var(--accent-bg,rgba(47,107,255,.08));color:var(--text,#101828);text-align:left;font-size:13px;line-height:1.5}
.upd-banner.imp{border-color:var(--danger,#d92d20);background:var(--danger-bg,rgba(217,45,32,.1))}
.ub-title{font-weight:700;font-size:14px;margin-bottom:4px}
.upd-banner.imp .ub-title{color:var(--danger,#d92d20)}
.ub-desc{color:var(--text,#101828);opacity:.9;font-size:12px;word-break:break-word}
.ub-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:9px}
.ub-btn{display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--border,#d0d5dd);background:var(--soft,#fff);color:var(--text,#101828);border-radius:9px;padding:6px 11px;font-size:12px;font-weight:600;cursor:pointer;text-decoration:none;line-height:1.3}
.ub-btn.primary{background:var(--accent,#2f6bff);border-color:var(--accent,#2f6bff);color:#fff}
.upd-banner.imp .ub-btn.primary{background:var(--danger,#d92d20);border-color:var(--danger,#d92d20);color:#fff}
.cl-body{text-align:left;max-height:56vh;overflow-y:auto;margin-top:10px;-webkit-overflow-scrolling:touch}
.cl-entry{border-bottom:1px solid var(--border,#e5e7eb);padding:10px 0}
.cl-entry:last-child{border-bottom:none}
.cl-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-weight:700;font-size:14px;color:var(--text,#101828)}
.cl-date{font-size:11px;font-weight:400;color:var(--muted,#667085)}
.cl-badge{display:inline-block;font-size:10px;padding:1px 6px;border-radius:6px;font-weight:600}
.cl-badge.new{background:var(--ok-bg,rgba(18,161,80,.12));color:var(--ok,#12a150)}
.cl-badge.cfg{background:var(--danger-bg,rgba(217,45,32,.14));color:var(--danger,#d92d20)}
.cl-list{margin:6px 0 0 18px;padding:0;font-size:12.5px;line-height:1.6;color:var(--text,#101828)}
.cl-list li{margin-bottom:2px}
.cl-note{font-size:12px;color:var(--muted,#667085);margin-top:8px;text-align:left;line-height:1.5}
.imp-link-row{display:block;margin:12px 0;padding:10px 12px;border-radius:10px;background:var(--danger,#d92d20);color:#fff;font-weight:700;font-size:14px;text-align:center;text-decoration:none}
.imp-input{width:100%;box-sizing:border-box;margin-top:6px;padding:7px 8px;border:1px solid var(--border,#d0d5dd);border-radius:8px;font-size:11px;background:var(--soft,#f5f6fa);color:var(--text,#101828)}


.cap-box{display:none;margin:10px 0 6px}
.cap-hd{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--muted);margin:0 auto 6px;max-width:310px}
.cap-stage{position:relative;width:100%;max-width:310px;margin:0 auto;overflow:hidden;border-radius:12px;background:var(--soft,rgba(120,120,140,.12));border:1px solid var(--border,rgba(140,140,170,.22));touch-action:none;user-select:none;-webkit-user-select:none}
.cap-bg{display:block;width:100%;height:auto;pointer-events:none;-webkit-user-drag:none}
.cap-piece{position:absolute;left:0;top:0;height:auto;pointer-events:none;-webkit-user-drag:none}
.cap-track{position:relative;width:100%;max-width:310px;height:40px;margin:10px auto 0;border-radius:20px;background:var(--soft,rgba(120,120,140,.12));border:1px solid var(--border,rgba(140,140,170,.25));touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden}
.cap-fill{position:absolute;left:0;top:0;bottom:0;width:0;background:rgba(99,102,241,.18);pointer-events:none}
.cap-hint{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--muted);pointer-events:none;transition:opacity .12s}
.cap-thumb{position:absolute;left:2px;top:2px;width:44px;height:34px;border-radius:17px;background:var(--accent,#6366f1);color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;cursor:grab;box-shadow:0 2px 8px rgba(79,70,229,.28);touch-action:none}
.cap-thumb.busy{opacity:.6;cursor:default}
#m233CapTip{font-size:12px;color:var(--muted);text-align:center;margin-top:5px}

</style></head><body>
<div class="wrap">
  <div class="head">
    <h1>网易多渠道</h1>
    
    <div class="links"><a class="gh" href="https://github.com/Lunaoc123/netease-android" target="_blank" rel="noopener noreferrer">GitHub ↗</a><a class="bili" href="https://space.bilibili.com/330170655" target="_blank" rel="noopener noreferrer" style="color:#ff2e63">哔哩哔哩 ↗</a><span class="mod-badge" title="面板封面为本地修改，脚本其余部分为作者原版">魔改版 封面版</span><span class="mod-badge" id="connBadge" style="margin-left:6px;font-size:11px;color:#b26a00;background:rgba(255,193,7,.16)">连接中…</span>
    </div>
  </div>
  <div class="tabs" id="gameTabs"></div><div id="updateNoticeBox"></div>
  <div class="card fb-card" id="feedbackCard">
    <div class="fb-title"><span>问题反馈与交流群</span><span style="font-weight:500">点击直达（新标签打开）</span></div>
    <div class="fb-grid">
      <a class="fb-btn fb-ask" id="fbLinkFeedback" href="https://wejot.pro/6404nazh" target="_blank" rel="noopener noreferrer"><span>反馈问题</span><small>提交 Bug / 建议</small></a>
      <a class="fb-btn fb-qq" id="fbLinkQq" href="https://qm.qq.com/q/Ndo1DG5w4M" target="_blank" rel="noopener noreferrer"><span>QQ 交流群</span><small>iOS 登录安卓群</small></a>
      <a class="fb-btn fb-dy" id="fbLinkDy" href="https://v.douyin.com/group/503373568153" target="_blank" rel="noopener noreferrer"><span>抖音交流群</span><small>群聊直达</small></a>
    </div>
  </div>
  <div id="list"><div class="card" style="text-align:center;color:var(--muted);font-size:13px">正在加载面板…（网络较慢时会自动重试）</div></div>
  <div class="card" id="skipCard" style="margin-top:10px"><div class="sec-h" id="diagHead" style="display:flex;justify-content:space-between;align-items:center;cursor:pointer"><span class="sec-t">游戏登录诊断</span><button type="button" id="diagToggleBtn" style="border:1px solid rgba(0,0,0,.12);background:rgba(255,255,255,.65);border-radius:10px;padding:4px 12px;font-size:12px;color:#333">展开</button></div><div id="skipText" style="font-size:13px;color:#444;line-height:1.6;display:none"></div></div>
  
  <div class="foot"><div class="upd-bar"><button type="button" class="log-btn" id="openChangelogBtn">更新日志</button><button type="button" class="log-btn" id="checkUpdBtn">检查更新</button><button type="button" class="log-btn" id="clearWebCacheBtn">清除网页缓存</button><span class="upd-ver-tag" id="updCurVerTag"></span></div>脚本版本 ${SCRIPT_TAG} ｜ 切换模式或账号后，划掉游戏后台重开生效；第三方渠道服可点「扫码登录」或「网页登录」。<br><span class="author-gh-line" style="font-size:11px;color:var(--muted)">原作者 GitHub：<a href="https://github.com/Naptila/netease-android" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">github.com/Naptila/netease-android ↗</a></span></div>
</div>
<div class="modal" id="changelogModal"><div class="mbox" style="max-width:440px"><div class="title">更新日志</div><div id="clCurLine" style="font-size:12px;color:var(--muted);margin-top:4px"></div><div class="cl-body" id="changelogBody"></div><div class="btns" style="margin-top:14px"><button type="button" class="btn sm" id="closeChangelogBtn">关闭</button></div></div></div>
<div class="modal" id="impUpdModal"><div class="mbox" style="max-width:440px"><div class="title" style="color:var(--danger)">重要更新通知</div><div class="cl-body" id="impUpdBody"></div><div class="btns" id="impUpdBtns" style="margin-top:14px;flex-wrap:wrap"></div></div></div>
<div class="modal" id="qrModal"><div class="mbox">
  <div class="title" id="qrTitle">扫码登录</div>
  <div id="qrBox">加载中...</div>
  <div class="status" id="qrStatus">等待扫码...</div>
  <div class="tip" id="qrTip"></div>
  <div class="btns" style="justify-content:center">
    <a class="btn primary" id="qrWebBtn" target="_blank" style="display:none">本机网页登录</a>
    <button type="button" class="primary" id="qrGrantBtn" onclick="confirmQrGrant()" style="display:none">确认授权</button>
    <button class="primary" id="qrRefreshBtn" type="button" onclick="refreshCurrentQr()">刷新二维码</button>
    <button class="ghost" onclick="closeQr()">关闭</button>
  </div>
</div></div>
<div class="modal" id="oppoModal"><iframe id="oppoFrame" title="OPPO 登录" allowtransparency="true" style="position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent"></iframe></div>
<div class="modal" id="vivoModal"><iframe id="vivoFrame" title="VIVO 登录" allowtransparency="true" style="position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent"></iframe></div>
<div class="modal" id="ucModal"><div class="mbox">
  <div class="title" id="ucTitle">短信验证码登录</div>
  <div id="ucStep1">
    <div class="frow">
      <input id="ucCc" value="86" style="flex:0 0 64px;text-align:center" placeholder="区号">
      <input id="ucPhone" type="tel" placeholder="请输入手机号">
    </div>
    <div class="frow">
      <input id="ucCode" type="tel" maxlength="6" placeholder="短信验证码">
      <button class="ghost" id="ucSendBtn" onclick="ucSend()">发送验证码</button>
    </div>
    <div id="m233CapBox" class="cap-box">
      <div class="cap-hd"><span id="m233CapTip">向右拖动滑块完成拼图</span><button type="button" class="ghost sm" onclick="m233ReloadCaptcha()">换一张</button></div>
      <div id="m233CapStage" class="cap-stage">
        <img id="m233CapBg" class="cap-bg" alt="">
        <img id="m233CapPiece" class="cap-piece" alt="">
      </div>
      <div id="m233CapTrack" class="cap-track">
        <div id="m233CapFill" class="cap-fill"></div>
        <div id="m233CapHint" class="cap-hint">向右拖动滑块对齐缺口</div>
        <div id="m233CapThumb" class="cap-thumb">&rarr;</div>
      </div>
    </div>
    <div class="btns" style="justify-content:center;margin-top:12px">
      <button class="primary" id="ucLoginBtn" onclick="ucSubmit()">登录</button>
      <button class="ghost" onclick="closeUc()">关闭</button>
    </div>
  </div>
  <div id="ucStep2" style="display:none">
    <div class="tip" id="ucStep2Tip">该手机号下有多个游戏账号，请选择一个：</div>
    <div id="ucAccts"></div>
    <div class="btns" style="justify-content:center;margin-top:10px">
      <button class="ghost" onclick="closeUc()">取消</button>
    </div>
  </div>
  <div class="status" id="ucStatus"></div>
  <div class="btns" id="ucAuthBtns" style="display:none;justify-content:center;margin-top:10px"><a class="btn primary" id="ucAuthBtn" target="_blank" rel="noopener noreferrer">去九游页面完成验证</a></div>
</div></div>
<div class="modal" id="douyinModal"><div class="mbox">
  <div class="title">抖音渠道服短信登录</div>
  <div class="tip" style="margin-bottom:10px">输入抖音服绑定的网易通行证手机号，接收短信验证码登录。登录成功后请划掉游戏后台重开进入抖音渠道服。</div>
  <div id="douyinStep1">
  <div class="frow"><input id="douyinPhone" type="tel" maxlength="11" autocomplete="tel" placeholder="请输入网易手机账号手机号"></div>
  <div class="frow">
    <input id="douyinCode" type="tel" maxlength="6" placeholder="短信验证码">
    <button class="ghost" id="douyinSendBtn" type="button" onclick="douyinSend()">发送验证码</button>
  </div>
  <div class="btns" style="justify-content:center;margin-top:12px">
    <button class="primary" id="douyinLoginBtn" type="button" onclick="douyinSubmit()">登录</button>
    <button class="ghost" type="button" onclick="closeDouyin()">关闭</button>
  </div>
  </div>
  <div id="douyinStep2" style="display:none">
    <div class="tip" style="margin-bottom:10px">该手机号下绑定了多个网易游戏账号，请选择抖音服角色所在的账号登录：</div>
    <div id="douyinAccts"></div>
    <div class="btns" style="justify-content:center;margin-top:10px">
      <button class="ghost" type="button" onclick="douyinShowStep(1);document.getElementById('douyinStatus').textContent=''">返回</button>
      <button class="ghost" type="button" onclick="closeDouyin()">取消</button>
    </div>
  </div>
  <div class="status" id="douyinStatus"></div>
  <div class="btns" id="douyinVerifyBtns" style="display:none;justify-content:center;margin-top:10px"><a class="btn primary" id="douyinVerifyBtn" target="_blank" rel="noopener noreferrer">去网易页面完成安全验证</a></div>
</div></div>
<div class="modal" id="pxNoteModal"><div class="mbox">
  <div class="title">设置账号备注</div>
  <div class="tip" id="pxNoteSub" style="margin-top:6px">备注只用于自己区分账号，不影响游戏登录</div>
  <input id="pxNoteInput" type="text" maxlength="24" placeholder="如：大号、小号1、备用号" style="width:100%;box-sizing:border-box;margin-top:10px;padding:11px 12px;border-radius:12px;border:1px solid var(--border);background:var(--soft);color:var(--text);font-size:14px">
  <div class="btns" style="justify-content:center;margin-top:14px">
    <button class="ghost" type="button" onclick="pxCloseNoteModal()">取消</button>
    <button class="primary" type="button" id="pxNoteSaveBtn" onclick="pxSaveNoteModal()">保存备注</button>
  </div>
</div></div>
<div class="toast" id="toast"></div>
<script>
var verifyingKey="";
var verifyState={};
var lastUpdInfo=null;
var autoPopupCfgVer=0;
var manualUpdBusy=false;

function vKey(ch,aid){return (curGame||"")+":"+String(ch||"")+":"+String(aid||"");}

var pxFocusAcct={};
var pxDelConfirm={key:"",until:0},pxNoteCtx={ch:"",aid:""},pxNoteSeq=0,pxNoteBusy=false;
var pxBulkBusy=false,pxBulkCancel=false,pxBulkCh="",pxBulkIdx=0,pxBulkTotal=0;
function pxSleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function pxOpenNoteModal(ch,aid,curnote,dispname){
  pxNoteSeq++;
  pxNoteCtx.ch=ch;pxNoteCtx.aid=aid;
  pxResetNoteSaveBtn();
  var sub=document.getElementById("pxNoteSub"),inp=document.getElementById("pxNoteInput"),md=document.getElementById("pxNoteModal");
  if(sub)sub.textContent="账号："+String(dispname||aid)+" · 留空保存即清除备注";
  if(inp)inp.value=curnote||"";
  if(md)md.classList.add("open");
  if(inp)setTimeout(function(){try{inp.focus();}catch(_){}},80);
}
function pxResetNoteSaveBtn(){
  pxNoteBusy=false;
  var sb=document.getElementById("pxNoteSaveBtn");
  if(sb){sb.disabled=false;sb.textContent="保存备注";}
}
function pxCloseNoteModal(){
  var md=document.getElementById("pxNoteModal");if(md)md.classList.remove("open");
  pxNoteCtx={ch:"",aid:""};pxNoteSeq++;
  pxResetNoteSaveBtn();
}
async function pxSaveNoteModal(){
  if(pxNoteBusy)return;
  var inp=document.getElementById("pxNoteInput");
  var note=inp?String(inp.value||"").trim():"";
  if(note.length>24)note=note.slice(0,24);
  var ch=pxNoteCtx.ch,aid=pxNoteCtx.aid;
  if(!ch||!aid){pxCloseNoteModal();return;}
  var mySeq=pxNoteSeq;
  pxNoteBusy=true;
  var sb=document.getElementById("pxNoteSaveBtn");
  if(sb){sb.disabled=true;sb.textContent="保存中...";}
  function stillSameSession(){
    var md=document.getElementById("pxNoteModal");
    return mySeq===pxNoteSeq&&pxNoteCtx.ch===ch&&pxNoteCtx.aid===aid&&!!(md&&md.classList.contains("open"));
  }
  try{
    var r=await api("account/note?ch="+encodeURIComponent(ch)+"&aid="+encodeURIComponent(aid)+"&note="+encodeURIComponent(note));
    if(r&&r.ok){
      if(stillSameSession()){
        toast(note?"备注已保存":"已清除备注");
        pxCloseNoteModal();
      }
      try{if(typeof refresh==="function")refresh();}catch(_){}
    }else if(stillSameSession()){
      toast("备注保存失败："+String((r&&r.error)||"请稍后重试"));
    }
  }catch(e){
    if(stillSameSession())toast("备注保存异常，请检查网络后重试");
  }finally{
    if(mySeq===pxNoteSeq)pxResetNoteSaveBtn();
  }
}
function pxConfirmRemove(btn){
  var ch=btn.dataset.ch,aid=btn.dataset.aid,nm=btn.dataset.name||aid;
  var k=(curGame||"")+":"+ch+":"+aid,now=Date.now();
  if(pxDelConfirm.key===k&&pxDelConfirm.until>now){
    pxDelConfirm.key="";pxDelConfirm.until=0;
    removeAccount(ch,aid);
    return;
  }
  pxDelConfirm.key=k;pxDelConfirm.until=now+4000;
  if(lastState)renderAll(lastState);
  toast("再点一次 × 移除「"+nm+"」");
  setTimeout(function(){if(pxDelConfirm.key===k&&Date.now()>=pxDelConfirm.until){pxDelConfirm.key="";pxDelConfirm.until=0;if(lastState)renderAll(lastState);}},4100);
}
async function pxVerifyAll(ch,name){
  if(pxBulkBusy){
    if(pxBulkCh===ch){pxBulkCancel=true;toast("正在停止剩余账号保活检查…");}
    return;
  }
  if(!lastState){toast("面板还在加载，请稍候再试");return;}
  var m=(lastState.modes||[]).find(function(x){return x.id===ch;});
  var list=(m&&m.accounts)||[];
  if(!list.length){toast("该渠道暂无已存账号");return;}
  var startGame=curGame;
  pxBulkBusy=true;pxBulkCancel=false;pxBulkCh=ch;pxBulkIdx=0;pxBulkTotal=list.length;
  renderAll(lastState);
  var cOk=0,cExp=0,cNet=0,cUnsup=0,cSkip=0;
  try{
    for(var i=0;i<list.length;i++){
      if(pxBulkCancel||curGame!==startGame){cSkip=list.length-i;break;}
      var a=list[i];pxBulkIdx=i+1;
      var key=vKey(ch,a.id);verifyingKey=key;
      renderAll(lastState);
      try{
        var r=await api("verify?ch="+encodeURIComponent(ch)+"&aid="+encodeURIComponent(a.id));
        var st=(r&&r.status)?r.status:"network_error";
        if(r&&!r.status&&/不支持/.test(String(r.error||r.message||"")))st="unsupported";
        if(st==="valid"||st==="local_ok")cOk++;
        else if(st==="expired")cExp++;
        else if(st==="unsupported")cUnsup++;
        else cNet++;
        verifyState[key]={status:st,message:(r&&(r.message||r.error))||"",ts:Date.now()};
      }catch(e){
        cNet++;
        verifyState[key]={status:"network_error",message:"网络异常",ts:Date.now()};
      }
      verifyingKey="";
      renderAll(lastState);
      if(i<list.length-1&&!pxBulkCancel&&curGame===startGame)await pxSleep(1000);
    }
  }finally{
    verifyingKey="";pxBulkBusy=false;pxBulkCh="";pxBulkIdx=0;pxBulkTotal=0;
    renderAll(lastState);
  }
  var tip="保活检查完成："+cOk+" 个有效";
  if(cExp)tip+="，"+cExp+" 个已过期";
  if(cNet)tip+="，"+cNet+" 个网络异常";
  if(cUnsup)tip+="，"+cUnsup+" 个不支持检测";
  if(cSkip)tip+="（已停止，剩余 "+cSkip+" 个未查）";
  toast(tip);
}

async function verifyChannel(ch,aid,name){
  var key=vKey(ch,aid);
  if(verifyingKey===key)return;
  verifyingKey=key;
  if(lastState)renderAll(lastState);
  var shouldRefresh=false;
  try{
    var r=await api("verify?ch="+encodeURIComponent(ch)+"&aid="+encodeURIComponent(aid||""));
    if(r&&(r.ok||r.status)){
      var resKey=vKey(ch,r.accountId||aid);
      verifyState[resKey]={status:r.status||"network_error",message:r.message||"",ts:Date.now()};
      var label=name||ch;
      if(r.status==="valid"){
        toast("「"+label+"」"+(r.nick?r.nick+"：":"")+(r.message||"凭证有效"));
        shouldRefresh=true;
      }else if(r.status==="local_ok"){
        toast("「"+label+"」"+(r.message||"本地凭据已保存"));
      }else if(r.status==="expired"){
        toast("「"+label+"」"+(r.message||"凭证已过期，请重新登录"));
      }else{
        toast("「"+label+"」"+(r.message||"网络异常，请稍后重试"));
      }
    }else{
      toast("验活失败："+String((r&&r.error)||"该渠道尚未登录"));
    }
  }catch(e){
    toast("验活请求异常，请检查网络后重试");
  }finally{
    verifyingKey="";
    if(lastState)renderAll(lastState);
    if(shouldRefresh)refresh();
  }
}

function renderChangelogHtml(items,curNum){
  if(!Array.isArray(items)||!items.length)return '<div class="cl-note">暂无更新日志。</div>';
  var h="";
  for(var i=0;i<items.length;i++){
    var it=items[i]||{};
    var vn=Number(it.version)||0;
    var badges="";
    if(curNum&&vn>curNum)badges+='<span class="cl-badge new">新版本</span>';
    if(it.configRequired)badges+='<span class="cl-badge cfg">需重新导入配置</span>';
    h+='<div class="cl-entry"><div class="cl-head"><span>版本 '+vn+'</span>'+badges+(it.date?'<span class="cl-date">'+esc(it.date)+'</span>':'')+'</div><ul class="cl-list">';
    var arr=Array.isArray(it.items)?it.items:[];
    for(var j=0;j<arr.length;j++)h+='<li>'+esc(String(arr[j]))+'</li>';
    h+='</ul></div>';
  }
  return h;
}

function openModalById(id){var m=document.getElementById(id);if(m)m.classList.add("open");}
function closeModalById(id){var m=document.getElementById(id);if(m)m.classList.remove("open");}

async function openChangelog(preloadedInfo){
  openModalById("changelogModal");
  var bodyEl=document.getElementById("changelogBody");
  var lineEl=document.getElementById("clCurLine");
  var seq=(window.__clOpenSeq||0)+1;window.__clOpenSeq=seq;
  function modalStillOpen(){
    var m=document.getElementById("changelogModal");
    return !!(m&&m.classList.contains("open")&&window.__clOpenSeq===seq);
  }
  function applyInfo(info,offlineHint){
    if(!modalStillOpen()||!info)return;
    lastUpdInfo=info;
    var curTxt=String(info.currentTag||"");
    var rt=(Number(info.remoteNum||0)>0&&info.remoteTag)?String(info.remoteTag):"";
    var label="当前版本："+curTxt;
    if(info.sourceDiverged){
      label+=rt?(" · 源版本不一致，暂显 "+rt):" · 源版本不一致";
    }else if(info.timeoutFallback){
      label+=rt?(" · 检查超时，上次结果 "+rt):" · 检查超时";
    }else if(!offlineHint&&info.remoteOk===true&&!info.fromCache&&!info.cacheHit){
      label+=rt?(" · 远端最新："+rt):"";
    }else if(rt){
      if(!offlineHint&&(info.cacheHit||(info.fromCache&&info.remoteOk))){
        label+=" · 上次检查结果："+rt;
      }else if(info.localOnly){
        label+=" · 本地缓存记录："+rt;
      }else{
        label+=" · 上次检查结果："+rt+"（未联网）";
      }
    }
    if(lineEl)lineEl.textContent=label;
    if(bodyEl)bodyEl.innerHTML=renderChangelogHtml(info.changelog,info.currentNum);
  }
  if(preloadedInfo&&preloadedInfo.ok){
    applyInfo(preloadedInfo,false);
    return;
  }
  if(lastUpdInfo){
    applyInfo(lastUpdInfo,false);
  }else{
    if(lineEl)lineEl.textContent="正在读取本地更新日志...";
    if(bodyEl)bodyEl.innerHTML="";
  }
  var localOk=false;
  try{
    var r=await api("update/changelog");
    if(r&&r.ok){localOk=true;applyInfo(r,true);}
  }catch(e){}
  if(!localOk&&!lastUpdInfo){
    if(modalStillOpen()){
      if(lineEl)lineEl.textContent="暂时无法读取更新日志，请稍后重试";
      if(bodyEl)bodyEl.innerHTML='<div class="cl-note">暂时无法读取更新日志，请检查面板连接后重试。</div><div style="margin-top:10px;text-align:center"><button type="button" class="btn sm primary" onclick="openChangelog()">重新加载</button></div>';
    }
    return;
  }
  try{
    var r2=await api("update/check");
    if(r2&&r2.ok){applyInfo(r2,!r2.remoteOk);}
    else if(lastUpdInfo){applyInfo(lastUpdInfo,true);}
  }catch(e){
    if(lastUpdInfo)applyInfo(lastUpdInfo,true);
  }
}

function jsDirectDownloadUrl(info){
  return "https://luna.2609026.xyz/netease/dl/proxypin.js";
}
function openImpUpdModal(info){
  if(!info)return;
  lastUpdInfo=info;
  var dlUrl=jsDirectDownloadUrl(info);
  var body=document.getElementById("impUpdBody");
  if(body){
    body.innerHTML='<div style="font-weight:600;margin:0 0 8px">'+esc(info.summary||"原作者改掉")+'</div>'
      +(info.needReimportBanner?'<a class="imp-link-row" id="impCfgLinkRow" href="'+esc(info.configDownloadUrl||"")+'" rel="noopener">重新获取配置文件 ↓</a><div style="font-size:12px;color:var(--muted);line-height:1.6;margin-bottom:8px">本次含拦截规则更新，请点上方按钮下载并重新导入配置文件（重新导入不会删除已保存的登录账号）。</div>':"")
      +'<a class="imp-link-row" href="'+esc(dlUrl)+'" download="netease-ios-all-channels.js" rel="noopener">直接下载 JS 脚本 ↓</a>'
      +'<div style="font-size:12px;color:var(--muted);line-height:1.6">点上方红色按钮直接保存当前端最新 .js 脚本文件（不再打开文本网页），重新导入脚本不会删除面板里已保存的登录账号。</div>'
      +'<div style="font-size:11px;color:var(--muted);margin-top:10px">脚本同步直链（便于核对脚本是否最新）：</div>'
      +'<input class="imp-input" readonly value="'+esc(info.scriptDownloadUrl||"")+'" onclick="this.select()">'
      +((info.changelog&&info.changelog.length)?'<div style="font-size:11px;color:var(--muted);margin-top:10px">本次更新内容：</div><div style="max-height:130px;overflow:auto;margin-top:4px">'+renderChangelogHtml(info.changelog.slice(0,2),info.currentNum)+'</div>':'');
  }
  var btns=document.getElementById("impUpdBtns");
  if(btns)btns.innerHTML=(info.needReimportBanner?'<button type="button" class="btn sm" data-ua="confirm_cfg">已重新导入配置</button>':"")+'<button type="button" class="btn sm" data-ua="dismiss_close">稍后提醒</button><button type="button" class="btn sm primary" data-ua="open_log">查看更新日志</button>';
  openModalById("impUpdModal");
}

function renderUpdateNotice(info,manual){
  if(!info||!info.ok)return;
  lastUpdInfo=info;
  var vt=document.getElementById("updCurVerTag");
  if(vt)vt.textContent=info.currentTag||"";
  var box=document.getElementById("updateNoticeBox");
  if(box){
    if(info.needReimportBanner){
      box.innerHTML='<div class="upd-banner imp"><div class="ub-title">⚠ 重要更新：需重新导入配置文件</div>'
        +'<div class="ub-desc">'+esc(info.summary||"原作者改掉")+'</div>'
        +'<div class="ub-btns"><a class="ub-btn primary" id="bannerCfgLink" href="'+esc(info.configDownloadUrl||"")+'" rel="noopener">重新获取配置文件 ↓</a><button type="button" class="ub-btn" data-ua="confirm_cfg">已重新导入</button><a class="ub-btn" href="'+esc(jsDirectDownloadUrl(info))+'" download="netease-ios-all-channels.js" rel="noopener">直接下载 JS 脚本 ↓</a>'
        +'<button type="button" class="ub-btn" data-ua="open_imp">查看详情</button>'
        +'<button type="button" class="ub-btn" data-ua="dismiss_close">稍后提醒</button></div></div>';
    }else if(info.hasNewVersion&&(manual||Number(info.dismissedNum||0)<Number(info.remoteNum||0))){
      box.innerHTML='<div class="upd-banner"><div class="ub-title">发现新版本 '+esc(info.remoteTag||"")+'</div>'
        +'<div class="ub-desc">当前 '+esc(info.currentTag||"")+(info.summary?(' · '+esc(info.summary)):" · 更新内容已写入更新日志，可查看详情")+'</div>'
        +'<div class="ub-btns"><a class="ub-btn primary" href="'+esc(jsDirectDownloadUrl(info))+'" download="netease-ios-all-channels.js" rel="noopener">直接下载 JS 脚本 ↓</a><button type="button" class="ub-btn" data-ua="open_imp">详情</button>'
        +'<button type="button" class="ub-btn" data-ua="open_log">查看更新日志</button>'
        +'<button type="button" class="ub-btn" data-ua="dismiss">忽略此版本</button></div></div>';
    }else{
      box.innerHTML="";
    }
  }
  if(info.showAutoPopup&&Number(info.cfgVer||0)!==autoPopupCfgVer){
    autoPopupCfgVer=Number(info.cfgVer||0);
    openImpUpdModal(info);
  }
}

async function manualCheckUpdate(){
  if(manualUpdBusy)return;
  manualUpdBusy=true;
  var btn=document.getElementById("checkUpdBtn");
  if(btn){btn.disabled=true;btn.textContent="检查中...";}
  try{
    var r=await api("update/check?force=1");
    if(r&&r.ok){
      if(r.timeoutFallback){
        if(r.hasNewVersion){toast("更新检查超时，显示上次检查结果：发现新版本 "+(r.remoteTag||""));}
        else{toast("更新检查超时，请检查网络后重试");}
        openChangelog(r);
      }else if(r.clearedDuringCheck){
        toast("缓存刚被清理，本次结果未计入，请再点一次检查更新");
        openChangelog(r);
      }else if(r.sourceDiverged){
        toast("部分更新源返回旧版本，暂时显示上次检查结果");
        openChangelog(r);
      }else if(r.remoteOk&&!r.fromCache&&!r.cacheHit){
        var prevImpOpen=(typeof window.openImpUpdModal==="function")?window.openImpUpdModal:null;
        var impOpenCalls=0;
        if(prevImpOpen){window.openImpUpdModal=function(inf){impOpenCalls++;return prevImpOpen.apply(this,arguments);};}
        try{renderUpdateNotice(r,true);}finally{if(prevImpOpen){window.openImpUpdModal=prevImpOpen;}}
        if(r.needReimportBanner){
          if(impOpenCalls===0)openImpUpdModal(r);
        }else if(r.hasNewVersion){
          toast("发现新版本 "+(r.remoteTag||"")+"，查看最新更新日志");
          openChangelog(r);
        }else{
          toast("当前已是最新版本（"+(r.currentTag||"")+"）");
        }
      }else if(r.cacheHit||(r.fromCache&&r.remoteOk)){
        if(r.hasNewVersion){toast("最近检查到新版本 "+(r.remoteTag||"")+"，可同步脚本更新");}
        else{toast("刚刚检查过，显示最近检查结果");}
        openChangelog(r);
      }else{
        if(r.hasNewVersion){toast("暂时无法连接更新服务器，显示上次发现的新版本 "+(r.remoteTag||""));}
        else if(r.fromCache||Number(r.remoteNum||0)>0){toast("暂时无法连接更新服务器，当前显示上次检查结果");}
        else{toast("检查更新失败，请检查网络后重试");}
        openChangelog(r);
      }
    }else{
      toast("检查更新失败，请稍后重试");
    }
  }catch(e){
    toast("检查更新异常：" + String((e && e.message) || e || "未知").slice(0, 36));
  }finally{
    manualUpdBusy=false;
    if(btn){btn.disabled=false;btn.textContent="检查更新";}
  }
}

async function handleUpdateAction(act){
  if(!lastUpdInfo)return;
  if(act==="open_log"){openChangelog();return;}
  if(act==="open_imp"){openImpUpdModal(lastUpdInfo);return;}
  if(act==="dismiss"){
    var v=String(lastUpdInfo.remoteNum||lastUpdInfo.notifyNum||lastUpdInfo.currentNum||"");
    try{
      var r=await api("update/dismiss?v="+encodeURIComponent(v));
      if(r&&r.ok){r.remoteOk=lastUpdInfo.remoteOk;renderUpdateNotice(r,false);toast("已忽略该版本更新提示");}
    }catch(e){toast("操作失败，请稍后重试");}
    return;
  }
  if(act==="dismiss_close"){
    closeModalById("impUpdModal");
    var v2=String(lastUpdInfo.cfgVer||lastUpdInfo.notifyNum||lastUpdInfo.remoteNum||"");
    try{await api("update/dismiss?v="+encodeURIComponent(v2));}catch(e){}
    try{var r2=await api("update/changelog");if(r2&&r2.ok){r2.remoteOk=lastUpdInfo.remoteOk;renderUpdateNotice(r2,false);}}catch(e){}
    return;
  }
  if(act==="confirm_cfg"){
    var cv=String(lastUpdInfo.cfgVer||lastUpdInfo.currentNum||"");
    try{
      var r3=await api("update/confirm_cfg?v="+encodeURIComponent(cv));
      if(r3&&r3.ok){
        r3.remoteOk=lastUpdInfo.remoteOk;
        renderUpdateNotice(r3,false);
        closeModalById("impUpdModal");
        toast("已记录重新导入确认，本次配置提醒已关闭");
      }
    }catch(e){toast("操作失败，请稍后重试");}
  }
}

async function autoCheckUpdateOnce(){
  try{
    var r=await api("update/check");
    if(r&&r.ok)renderUpdateNotice(r,false);
  }catch(e){}
}

(function bindUpdateUi(){
  var cBtn=document.getElementById("openChangelogBtn");
  if(cBtn)cBtn.addEventListener("click",function(){openChangelog();});
  var ccBtn=document.getElementById("closeChangelogBtn");
  if(ccBtn)ccBtn.addEventListener("click",function(){closeModalById("changelogModal");});
  var clM=document.getElementById("changelogModal");
  if(clM)clM.addEventListener("click",function(e){if(e.target===clM)closeModalById("changelogModal");});
  var impM=document.getElementById("impUpdModal");
  if(impM)impM.addEventListener("click",function(e){
    if(e.target===impM)closeModalById("impUpdModal");
    var b=e.target&&e.target.closest?e.target.closest("[data-ua]"):null;
    if(b)handleUpdateAction(b.getAttribute("data-ua"));
  });
  var ckBtn=document.getElementById("checkUpdBtn");
  if(ckBtn)ckBtn.addEventListener("click",function(){manualCheckUpdate();});
  var ccbBtn=document.getElementById("clearWebCacheBtn");
  if(ccbBtn)ccbBtn.addEventListener("click",function(){clearWebCacheAction();});
  var clearCacheBusy=false;
  async function clearWebCacheAction(){
    if(clearCacheBusy)return;
    clearCacheBusy=true;
    var btn=document.getElementById("clearWebCacheBtn");
    if(btn){btn.disabled=true;btn.textContent="清理中...";}
    var backendOk=false;
    try{
      var r=await api("cache/clear",{cache:"no-store"});
      backendOk=!!(r&&r.ok);
    }catch(e){backendOk=false;}
    var browserDeleted=0;
    var browserDeleteFailed=0;
    var browserScanFailed=false;
    try{
      if(window.caches&&typeof window.caches.keys==="function"&&typeof window.caches.delete==="function"){
        var ownCacheNames={"netease-ios-panel":true,"netease-panel":true,"px-update-cache":true,"px-panel-cache":true};
        var ckeys=await window.caches.keys();
        if(!Array.isArray(ckeys))ckeys=[];
        for(var ci=0;ci<ckeys.length;ci++){
          var cname=String(ckeys[ci]||"");
          if(!Object.prototype.hasOwnProperty.call(ownCacheNames,cname))continue;
          try{
            var okDel=await window.caches.delete(ckeys[ci]);
            if(okDel)browserDeleted++;else browserDeleteFailed++;
          }catch(e1){browserDeleteFailed++;}
        }
      }
    }catch(e){browserScanFailed=true;}
    try{
      if(typeof window==="object"&&window&&window.__apiInflightGet1336&&typeof window.__apiInflightGet1336==="object"){
        for(var ik in window.__apiInflightGet1336){if(Object.prototype.hasOwnProperty.call(window.__apiInflightGet1336,ik))delete window.__apiInflightGet1336[ik];}
      }
    }catch(e2){}
    try{if(typeof apiInflightGet==="object"&&apiInflightGet){for(var ck in apiInflightGet){if(Object.prototype.hasOwnProperty.call(apiInflightGet,ck))delete apiInflightGet[ck];}}}catch(e3){}
    try{fetch(location.href.split("#")[0],{cache:"reload",credentials:"same-origin"}).catch(function(){});}catch(e4){}
    try{api("update/changelog").then(function(u){if(u&&u.ok&&typeof renderUpdateNotice==="function")renderUpdateNotice(u,false);}).catch(function(){});}catch(e5){}
    try{if(typeof refresh==="function")refresh();}catch(e6){}
    var browserWorkFailed=browserScanFailed||browserDeleteFailed>0;
    var allOk=backendOk&&!browserWorkFailed;
    var partOk=!allOk&&(backendOk||browserDeleted>0);
    if(btn){btn.textContent=allOk?"已清理 ✓":(partOk?"部分清理完成":"清理失败");}
    if(allOk){toast("已清除网页缓存，已保存账号不受影响");}
    else if(partOk){toast("部分缓存未清理成功，可稍后再点一次（账号不受影响）");}
    else{toast("清理缓存失败，请检查面板连接后重试");}
    setTimeout(function(){clearCacheBusy=false;if(btn){btn.disabled=false;btn.textContent="清除网页缓存";}},1800);
  }
  var nb=document.getElementById("updateNoticeBox");
  if(nb)nb.addEventListener("click",function(e){
    var b=e.target&&e.target.closest?e.target.closest("[data-ua]"):null;
    if(b)handleUpdateAction(b.getAttribute("data-ua"));
  });
  var vt=document.getElementById("updCurVerTag");
  if(vt)vt.textContent="";
  setTimeout(function(){autoCheckUpdateOnce();},1500);
})();

// Minimal pure-JS QR Code (Byte mode, ECC-L, Versions 1..14, up to 458 UTF-8 bytes)
const QR=(()=>{
const EXP=new Uint8Array(512),LOG=new Uint8Array(256);
for(let i=0,x=1;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=285;}
for(let i=255;i<512;i++)EXP[i]=EXP[i-255];
const mul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0;
function rsGen(n){let p=[1];for(let i=0;i<n;i++){const q=new Array(p.length+1).fill(0);for(let j=0;j<p.length;j++){q[j]^=p[j];q[j+1]^=mul(p[j],EXP[i]);}p=q;}return p;}
function rsRem(data,ec){const gen=rsGen(ec),r=new Uint8Array(ec);for(const b of data){const f=b^r[0];r.copyWithin(0,1);r[ec-1]=0;if(f)for(let i=0;i<ec;i++)r[i]^=mul(gen[i+1],f);}return r;}
// [version, totalCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignPos]
const VER=[
  [1,26,7,1,19,0,0,[]],[2,44,10,1,34,0,0,[6,18]],[3,70,15,1,55,0,0,[6,22]],
  [4,100,20,1,80,0,0,[6,26]],[5,134,26,1,108,0,0,[6,30]],[6,172,18,2,68,0,0,[6,34]],
  [7,196,20,2,78,0,0,[6,22,38]],[8,242,24,2,97,0,0,[6,24,42]],[9,292,30,2,116,0,0,[6,26,46]],
  [10,346,18,2,68,2,69,[6,28,50]],[11,404,20,4,81,0,0,[6,30,54]],[12,466,24,2,92,2,93,[6,32,58]],
  [13,532,26,4,107,0,0,[6,34,62]],[14,581,30,3,115,1,116,[6,26,46,66]]
];
function bchFmt(d){let r=d<<10;for(let i=14;i>=10;i--)if((r>>i)&1)r^=0x537<<(i-10);return((d<<10)|r)^0x5412;}
function bchVer(v){let r=v<<12;for(let i=17;i>=12;i--)if((r>>i)&1)r^=0x1f25<<(i-12);return(v<<12)|r;}
function toUtf8(s){return Array.from(new TextEncoder().encode(s));}
function renderSvg(text){
  const bytes=toUtf8(text);
  let cfg=null;
  for(const v of VER){
    const cap=v[3]*v[4]+v[5]*v[6];
    const hdrBits=4+(v[0]<10?8:16);
    if(Math.ceil((hdrBits+bytes.length*8)/8)<=cap){cfg=v;break;}
  }
  if(!cfg)throw new Error("QR text too long");
  const [ver,,ec,b1,d1,b2,d2,align]=cfg,size=ver*4+17,cap=b1*d1+b2*d2;
  const bits=[];const push=(val,len)=>{for(let i=len-1;i>=0;i--)bits.push((val>>i)&1);};
  push(4,4);push(bytes.length,ver<10?8:16);for(const b of bytes)push(b,8);
  for(let i=0;i<4&&bits.length<cap*8;i++)bits.push(0);
  while(bits.length%8)bits.push(0);
  const cw=[];for(let i=0;i<bits.length;i+=8){let v=0;for(let j=0;j<8;j++)v=(v<<1)|bits[i+j];cw.push(v);}
  for(let p=0;cw.length<cap;p++)cw.push(p&1?0x11:0xec);
  const blocks=[],ecs=[];let idx=0;
  for(let i=0;i<b1;i++){const sl=cw.slice(idx,idx+d1);idx+=d1;blocks.push(sl);ecs.push(rsRem(sl,ec));}
  for(let i=0;i<b2;i++){const sl=cw.slice(idx,idx+d2);idx+=d2;blocks.push(sl);ecs.push(rsRem(sl,ec));}
  const final=[];const maxD=Math.max(d1,d2);
  for(let i=0;i<maxD;i++)for(const b of blocks)if(i<b.length)final.push(b[i]);
  for(let i=0;i<ec;i++)for(const e of ecs)final.push(e[i]);
  const mat=Array.from({length:size},()=>new Int8Array(size));
  const res=Array.from({length:size},()=>new Uint8Array(size));
  const set=(r,c,v)=>{if(r>=0&&c>=0&&r<size&&c<size){mat[r][c]=v?1:0;res[r][c]=1;}};
  const finder=(r0,c0)=>{for(let dr=-1;dr<=7;dr++)for(let dc=-1;dc<=7;dc++){
    const inb=dr>=0&&dr<=6&&dc>=0&&dc<=6;
    const on=inb&&(dr===0||dr===6||dc===0||dc===6||(dr>=2&&dr<=4&&dc>=2&&dc<=4));
    set(r0+dr,c0+dc,on);
  }};
  finder(0,0);finder(0,size-7);finder(size-7,0);
  for(const r of align)for(const c of align){
    if(res[r][c])continue;
    for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++)set(r+dr,c+dc,Math.max(Math.abs(dr),Math.abs(dc))!==1);
  }
  for(let i=8;i<size-8;i++){set(6,i,!(i&1));set(i,6,!(i&1));}
  for(let i=0;i<9;i++){if(!res[8][i])set(8,i,0);if(!res[i][8])set(i,8,0);}
  for(let i=0;i<8;i++){set(8,size-1-i,0);set(size-1-i,8,0);}
  set(size-8,8,1);
  if(ver>=7){const vb=bchVer(ver);for(let i=0;i<18;i++){const bit=(vb>>i)&1,r=Math.floor(i/3),c=size-11+(i%3);set(r,c,bit);set(c,r,bit);}}
  let bi=0,up=true;
  for(let col=size-1;col>=1;col-=2){
    if(col===6)col--;
    for(let step=0;step<size;step++){
      const r=up?size-1-step:step;
      for(let d=0;d<2;d++){
        const c=col-d;if(res[r][c])continue;
        const bit=bi<final.length*8?(final[bi>>3]>>(7-(bi&7)))&1:0;bi++;
        // Mask 0: (r+c)%2===0
        mat[r][c]=bit^(((r+c)&1)===0?1:0);
      }
    }
    up=!up;
  }
  const fmt=bchFmt((1<<3)|0); // ECC-L (01) + Mask 0 (000)
  const fbits=(i)=>(fmt>>i)&1;
  for(let i=0;i<=5;i++){mat[8][i]=fbits(14-i);mat[size-1-i][8]=fbits(14-i);}
  mat[8][7]=fbits(8);mat[8][8]=fbits(7);mat[7][8]=fbits(6);
  for(let i=0;i<6;i++)mat[5-i][8]=fbits(5-i);
  for(let i=0;i<7;i++)mat[8][size-1-i]=fbits(i);
  mat[8][size-8]=fbits(7);mat[size-7][8]=fbits(8);
  const pad=4,vb=size+pad*2;let path="";
  for(let r=0;r<size;r++)for(let c=0;c<size;c++)if(mat[r][c])path+="M"+(c+pad)+","+(r+pad)+"h1v1h-1z";
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+vb+' '+vb+'"><rect width="'+vb+'" height="'+vb+'" fill="#fff"/><path d="'+path+'" fill="#000"/></svg>';
}
return {renderSvg};
})();

const PANEL_PREFIX="${PANEL_PATH}";
let curGame=(new URLSearchParams(location.search)).get("game")||"";
let curGameName="当前游戏";
let curSelCh="",lastState=null,refreshSeq=0;
let pollTimer=null,activeQrCh=null,polling=false,toastTimer=null,qrGen=0,qrMeta=null,qrRunningGen=0;
function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function toast(m){const t=document.getElementById("toast");t.textContent=m;t.style.display="block";if(toastTimer)clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display="none",2200);}
function withGame(p){if(!curGame)return p;return p+(p.indexOf("?")>=0?"&":"?")+"game="+encodeURIComponent(curGame);}
let apiInflightGet={};
function setConnBadge(ok){
  try{
    const b=document.getElementById("connBadge");if(!b)return;
    if(ok){b.textContent="已连接";b.style.color="#1b7f4d";b.style.background="rgba(46,204,113,.14)";}
    else{b.textContent="重连中…";b.style.color="#b26a00";b.style.background="rgba(255,193,7,.16)";}
  }catch(_){}
}
function api(p,opt){
  const rel=PANEL_PREFIX+"/api/"+withGame(p);
  const method=String((opt&&opt.method)||"GET").toUpperCase();
  const isPost=method!=="GET";
  const isQrPoll=p.indexOf("qr/poll")===0;
  const key=method+" "+rel;
  if(!isPost&&!isQrPoll&&apiInflightGet[key])return apiInflightGet[key];
  const timeoutMs=isPost?24000:(isQrPoll?21000:12000);
  const maxTry=(isPost||isQrPoll)?1:2;
  const runP=(async function(){
    let lastErr=null;
    for(let attempt=0;attempt<maxTry;attempt++){
      if(attempt>0)await new Promise(function(r){setTimeout(r,600);});
      const o=Object.assign({},opt||{});let to=null,to2=null;
      try{
        let ac=null;
        if(typeof AbortController!=="undefined"){ac=new AbortController();o.signal=ac.signal;to=setTimeout(function(){try{ac.abort();}catch(e){}},timeoutMs);}
        const fetchP=fetch(rel,o);
        const guardP=new Promise(function(_,rej){to2=setTimeout(function(){rej(new Error("client_timeout"));},timeoutMs+200);});
        const r=await Promise.race([fetchP,guardP]);
        if(to)clearTimeout(to);
        const t=await Promise.race([r.text(),new Promise(function(_,rej){setTimeout(function(){rej(new Error("body_timeout"));},4000);})]);
        const parsed=JSON.parse(t);
        setConnBadge(true);
        return parsed;
      }catch(e){
        const msg=String(e&&e.message||e);
        if(e&&e.name==="AbortError"||msg==="client_timeout")lastErr=new Error("连接面板超时，正在自动重试");
        else if(msg==="body_timeout")lastErr=new Error("数据读取超时，请稍后重试");
        else if(/Load failed|NetworkError|Failed to fetch|network/i.test(msg))lastErr=new Error("网络连接波动，正在自动恢复（请确认脚本与抓包已开启）");
        else if(msg&&msg.indexOf("Unexpected")>=0||msg.indexOf("JSON")>=0)lastErr=new Error("面板响应格式异常，正在重试");
        else lastErr=new Error(msg.slice(0,48)||"请求失败，请稍后重试");
      }finally{
        if(to)clearTimeout(to);
        if(to2)clearTimeout(to2);
      }
    }
    throw lastErr||new Error("网络请求失败");
  })();
  if(!isPost&&!isQrPoll){
    apiInflightGet[key]=runP;
    const clearK=function(){if(apiInflightGet[key]===runP)delete apiInflightGet[key];};
    runP.then(clearK,clearK);
  }
  return runP;
}
function renderAll(st){
  if(!st||!st.gameId||!Array.isArray(st.modes))return;
  lastState=st;
  curGame=st.gameId||curGame;
  curGameName=st.gameName||curGame||"当前游戏";
  const tabsEl=document.getElementById("gameTabs");
  if(Array.isArray(st.games)&&st.games.length){
    tabsEl.innerHTML=st.games.map(g=>{
      const act=g.id===curGame?' active':'';
      const tag=g.activeMode&&g.activeMode!=="ios"?'<span class="tmode">'+esc(g.activeModeName)+'</span>':'';
      return '<button type="button" class="tab'+act+'" data-game="'+esc(g.id)+'"><span>'+esc(g.name)+'</span>'+tag+'</button>';
    }).join("");
  }
  const modes=Array.isArray(st.modes)?st.modes:[];
  const offModes=modes.filter(m=>m.auth==="none");
  const chModes=modes.filter(m=>m.auth!=="none");
  const activeCh=chModes.find(m=>m.active)||null;
  if(!curSelCh||!chModes.some(m=>m.id===curSelCh)){
    const firstLogged=chModes.find(m=>m.loggedIn);
    curSelCh=(activeCh&&activeCh.id)||(firstLogged&&firstLogged.id)||(chModes[0]&&chModes[0].id)||"";
  }
  const selCh=chModes.find(m=>m.id===curSelCh)||chModes[0]||null;

  let html='<div class="card">';
  html+='<div class="off-grid">'+offModes.map(m=>{
    const on=m.active?' active':'';
    return '<button type="button" class="off-btn'+on+'" data-act="mode" data-id="'+esc(m.id)+'"><span>'+esc(m.shortName||m.name)+'</span><span class="off-tag">'+(m.active?'当前':'切换')+'</span></button>';
  }).join("")+'</div>';
  if(activeCh){
    html+='<div class="act-bar" data-act="focus_ch" data-id="'+esc(activeCh.id)+'"><span class="ab-txt">当前生效：'+esc(activeCh.shortName||activeCh.name)+(activeCh.nick?' · '+esc(activeCh.nick):'')+'</span><span class="ab-go">查看</span></div>';
  }
  html+='<div class="div"></div>';
  html+='<div class="opt"><div><div class="ot">记住扫码账号</div><div class="od">通用扫码登录免重复扫码</div></div><label class="sw"><input type="checkbox" id="qrRemToggle"'+(st.qrRemember?' checked':'')+'><span></span></label></div>';
  const spCur=st.deviceSpoof||"off";
  html+='<div class="div"></div>';
  html+='<div class="opt" style="display:block"><div><div class="ot">设备伪装（安卓）</div><div class="od">改写渠道登录与网易 uni_sauth 上报的设备机型；仅作设备指纹伪装，不保证避免封号</div></div>';
  html+='<div class="off-grid" style="grid-template-columns:repeat(3,1fr);margin-top:9px">';
  [["off","关闭"],["mi15","小米 15"],["mi18","小米 18"]].forEach(function(sp){
    html+='<button type="button" class="off-btn'+(spCur===sp[0]?' active':'')+'" data-act="spoof" data-id="'+sp[0]+'" style="justify-content:center;padding:9px 6px;font-size:12px">'+sp[1]+'</button>';
  });
  html+='</div>';
  if(spCur!=="off") html+='<div class="od" style="margin-top:7px;color:var(--accent)">当前伪装：'+(spCur==="mi18"?"小米 18（安卓 17）":"小米 15（安卓 15）")+' · 重启游戏后生效</div>';
  html+='</div>';
  html+='</div>';

  if(chModes.length){
    html+='<div class="card">';
    html+='<div class="sec-h"><span class="sec-t">第三方安卓渠道</span></div>';
    html+='<div class="cgrid">'+chModes.map(m=>{
      const cnt=Array.isArray(m.accounts)?m.accounts.length:(m.loggedIn?1:0);
      const cls=(m.active?' active':'')+(selCh&&selCh.id===m.id?' sel':'');
      const stTxt=m.active?'生效中':(cnt>1?(cnt+'个号'):(cnt===1?'已存':'未登录'));
      const stCls=m.active?' on':(cnt>0?' ok':'');
      return '<button type="button" class="ctile'+cls+'" data-act="focus_ch" data-id="'+esc(m.id)+'"><span class="cn">'+esc(m.shortName||m.name)+'</span><span class="cs'+stCls+'">'+stTxt+'</span></button>';
    }).join("")+'</div>';

    if(selCh){
      const accts=Array.isArray(selCh.accounts)?selCh.accounts:[];
      const addLabel=accts.length>0?'+ 添加账号':(selCh.id==="douyin"?'短信登录':((selCh.id==="oppo"||selCh.id==="nearme_vivo")?'扫码登录':(selCh.auth==="redirect"?'网页登录':(selCh.auth==="sms"?'短信登录':'扫码登录'))));
      let addBtn="";
      if(selCh.id==="oppo"){
        addBtn='<a class="btn sm primary" href="'+PANEL_PREFIX+'/start/oppo?game='+encodeURIComponent(curGame)+'">账号登录</a> <button type="button" class="btn sm primary" data-act="qr" data-id="oppo" data-name="OPPO">扫码登录</button>';
      }else if(selCh.id==="nearme_vivo"){
        addBtn='<a class="btn sm primary" href="'+PANEL_PREFIX+'/start/nearme_vivo?game='+encodeURIComponent(curGame)+'&web=1">网页登录</a> <button type="button" class="btn sm primary" data-act="qr" data-id="nearme_vivo" data-name="VIVO">扫码登录</button>';
      }else if(selCh.id==="huawei"){
        addBtn='<button type="button" class="sm primary" data-act="qr" data-id="huawei" data-name="'+esc(selCh.name)+'">扫码登录</button> <button type="button" class="btn sm primary" data-act="huawei_web">本机密码登录</button>';
      }else if(selCh.id==="douyin"){
        addBtn='<button type="button" class="sm primary" data-act="douyin">'+addLabel+'</button>';
      }else if(selCh.auth==="redirect"){
        addBtn='<a class="btn sm primary" href="'+PANEL_PREFIX+'/start/'+encodeURIComponent(selCh.id)+'?game='+encodeURIComponent(curGame)+'">'+addLabel+'</a>';
      }else if(selCh.auth==="sms"){
        addBtn='<button type="button" class="sm primary" data-act="sms" data-id="'+esc(selCh.id)+'" data-name="'+esc(selCh.shortName||selCh.name)+'">'+addLabel+'</button>';
      }else{
        addBtn='<button type="button" class="sm primary" data-act="qr" data-id="'+esc(selCh.id)+'" data-name="'+esc(selCh.name)+'">'+addLabel+'</button>';
      }
      var __vAcct=accts.find(a=>a.id===selCh.activeAccountId)||accts[0],__vAid=__vAcct?__vAcct.id:"",__vKey=(curGame||"")+":"+selCh.id+":"+__vAid,__vSt=verifyState[__vKey],__vCls="vbtn",__vTag="";
if(__vSt&&__vSt.status==="valid"){__vCls+=" ok";__vTag='<span class="vtag ok">有效</span>';}
else if(__vSt&&__vSt.status==="local_ok"){__vCls+=" ok";__vTag='<span class="vtag ok">已保存</span>';}
else if(__vSt&&__vSt.status==="expired"){__vCls+=" exp";__vTag='<span class="vtag exp">已过期</span>';}
else if(__vSt&&__vSt.status==="network_error"){__vTag='<span class="vtag net">网络异常</span>';}
if(accts.length>0&&verifyingKey===__vKey)__vCls+=" spin";
var __vBtnHtml=accts.length>0?('<button type="button" class="'+__vCls+'" data-act="verify" data-ch="'+esc(selCh.id)+'" data-aid="'+esc(__vAid)+'" data-name="'+esc(selCh.name)+'" title="检测并刷新当前凭据是否有效" aria-label="验活"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg></button>'):"";
html+='<div class="detail"><div class="dhead"><div class="dtitle">'+esc(selCh.name)+'</div><div class="dacts">'+__vTag+__vBtnHtml+addBtn+'</div></div>';
      if(accts.length===0){
        html+='<div class="dempty">暂无已存账号 · '+esc(selCh.desc)+'</div>';
      }else{
        const curAcct=accts.find(a=>a.id===selCh.activeAccountId)||accts[0];
        const curAid=curAcct?curAcct.id:"";
        const fKey=(curGame||"")+":"+selCh.id;
        let pickAid=pxFocusAcct[fKey]||curAid;
        if(!accts.some(a=>a.id===pickAid))pickAid=curAid;
        const pickAcct=accts.find(a=>a.id===pickAid)||curAcct;
        const isPickCur=(selCh.active&&pickAid===curAid);
        const pkNote=(pickAcct&&pickAcct.note)?String(pickAcct.note):"";
        const pkName=pkNote||String((pickAcct&&pickAcct.nick)||pickAid);
        const pkVk=vKey(selCh.id,pickAid),pkVst=verifyState[pkVk];
        let pkStHtml="";
        if(verifyingKey===pkVk)pkStHtml='<span class="vtag net">检测中…</span>';
        else if(pkVst&&pkVst.status==="valid")pkStHtml='<span class="vtag ok">有效</span>';
        else if(pkVst&&pkVst.status==="local_ok")pkStHtml='<span class="vtag ok">已保存</span>';
        else if(pkVst&&pkVst.status==="expired")pkStHtml='<span class="vtag exp">已过期</span>';
        else if(pkVst&&pkVst.status==="network_error")pkStHtml='<span class="vtag net">网络异常</span>';
        else if(pkVst&&pkVst.status==="unsupported")pkStHtml='<span class="vtag">不支持检测</span>';
        const delK=(curGame||"")+":"+selCh.id+":"+pickAid;
        const isDelC=(pxDelConfirm.key===delK&&pxDelConfirm.until>Date.now());
        html+='<div class="abar"><select class="asel'+(selCh.active?' on':'')+'" data-act="acct_manage" data-ch="'+esc(selCh.id)+'">'+
          accts.map(a=>{
            const isCur=(a.id===curAid);
            const isPick=(a.id===pickAid);
            const mark=(selCh.active&&isCur)?' (生效中)':'';
            const nm=a.note?String(a.note):String(a.nick||a.id);
            return '<option value="'+esc(a.id)+'"'+(isPick?' selected':'')+'>'+esc(nm+mark)+'</option>';
          }).join("")+
          '</select>'+
          (isPickCur?'':'<button type="button" class="usebtn primary" data-act="pick_acct" data-ch="'+esc(selCh.id)+'" data-aid="'+esc(pickAid)+'">启用</button>')+
          '<button type="button" class="adel" title="'+(isDelC?'再点一次确认移除':'移除当前选中账号')+'" data-act="del_acct" data-ch="'+esc(selCh.id)+'" data-aid="'+esc(pickAid)+'" data-name="'+esc(pkName)+'"'+(isDelC?' style="background:var(--danger-bg);color:var(--danger);border-color:rgba(217,45,32,.45)"':'')+'>&times;</button></div>'+
          '<div class="btns" data-pxbar="1" style="margin-top:8px;justify-content:flex-start;gap:8px">'+
          '<button type="button" class="sm ghost" data-act="px_note" data-ch="'+esc(selCh.id)+'" data-aid="'+esc(pickAid)+'" data-curnote="'+esc(pkNote)+'" data-name="'+esc(pkName)+'">备注</button>'+
          pkStHtml+
          '<button type="button" class="sm ghost" data-act="px_verify_all" data-ch="'+esc(selCh.id)+'" data-name="'+esc(selCh.name)+'" style="margin-left:auto;color:var(--accent)">'+(pxBulkBusy&&pxBulkCh===selCh.id?'保活中 '+pxBulkIdx+'/'+pxBulkTotal+'(点停)':'批量保活')+'</button>'+
          '</div>';
        if(curAcct&&(selCh.id==="nearme_vivo"||selCh.id==="oppo"||selCh.id==="uc_platform")&&Array.isArray(curAcct.subAccounts)&&curAcct.subAccounts.length>1){
          html+='<div class="subrow"><select class="subsel" data-act="'+(selCh.id==="oppo"?"oppo_sub":(selCh.id==="nearme_vivo"?"vivo_sub":"uc_sub"))+'">'+
            curAcct.subAccounts.map(s=>'<option value="'+esc(s.subOpenId)+'"'+(s.subOpenId===curAcct.subOpenId?' selected':'')+'>小号：'+esc(s.nickName)+'</option>').join("")+
            '</select></div>';
        }
      }
      html+='</div>';
    }
    html+='</div>';
  }
  document.getElementById("list").innerHTML=html;
}
let statusRetryTimer=null,statusRetryN=0;
function scheduleStatusRetry(){
  if(statusRetryTimer)clearTimeout(statusRetryTimer);
  const n=Math.min(statusRetryN+1,8);statusRetryN=n;
  const ms=Math.min(9000,2000+n*800);
  statusRetryTimer=setTimeout(function(){statusRetryTimer=null;if(!lastState)refresh();},ms);
}
async function refresh(){
  const mySeq=++refreshSeq;
  try{
    const st=await api("status");
    if(mySeq!==refreshSeq)return;
    if(!st||!st.gameId||!Array.isArray(st.modes))throw new Error("bad_status_payload");
    statusRetryN=0;if(statusRetryTimer){clearTimeout(statusRetryTimer);statusRetryTimer=null;}
    setConnBadge(true);
    renderAll(st);
  }catch(e){
    if(mySeq!==refreshSeq)return;
    setConnBadge(false);
    const prevG=(lastState&&lastState.gameId)||"";
    if(prevG&&prevG!==curGame){curGame=prevG;try{history.replaceState(null,"",PANEL_PREFIX+"?game="+encodeURIComponent(curGame));}catch(_){}}
    if(lastState){
      renderAll(lastState);
      toast("游戏切换加载失败，请再点一次游戏标签");
    }else{
      const box=document.getElementById("list");
      if(box){
        box.innerHTML='<div class="card" style="text-align:center;padding:26px 16px;color:var(--muted)"><div style="font-size:15px;color:#333;margin-bottom:8px">面板连接较慢，正在自动重连…</div><div style="font-size:12px;margin-bottom:14px">请确认 ProxyPin 抓包开关与脚本开关已开启</div><button type="button" class="btn primary" id="statusRetryNowBtn" style="display:inline-block;width:auto">立即重试</button></div>';
        const rb=document.getElementById("statusRetryNowBtn");
        if(rb)rb.onclick=function(){if(statusRetryTimer){clearTimeout(statusRetryTimer);statusRetryTimer=null;}refresh();};
      }
      scheduleStatusRetry();
    }
  }
}
document.getElementById("gameTabs").addEventListener("click",e=>{
  const b=e.target.closest("button[data-game]");if(!b)return;
  const g=b.dataset.game;if(!g)return;
  if(g===curGame&&lastState&&lastState.gameId===g)return;
  closeQr();closeUc();closeOppo();closeVivo();closeDouyin();curGame=g;curSelCh="";
  try{history.replaceState(null,"",PANEL_PREFIX+"?game="+encodeURIComponent(g));}catch(_){}
  const tabBtns=document.querySelectorAll("#gameTabs button[data-game]");
  for(let i=0;i<tabBtns.length;i++)tabBtns[i].classList.toggle("active",tabBtns[i].getAttribute("data-game")===g);
  refresh();
});
document.getElementById("list").addEventListener("click",e=>{
  const b=e.target.closest("[data-act]");if(!b)return;
  const act=b.dataset.act,id=b.dataset.id;
  if(act==="mode")setMode(id);
  else if(act==="focus_ch"){if(id){curSelCh=id;renderAll(lastState);}}
  else if(act==="pick_acct")selectAccount(b.dataset.ch,b.dataset.aid);
  else if(act==="del_acct")pxConfirmRemove(b);
  else if(act==="px_note")pxOpenNoteModal(b.dataset.ch,b.dataset.aid,b.dataset.curnote||"",b.dataset.name||"");
  else if(act==="px_verify_all")pxVerifyAll(b.dataset.ch,b.dataset.name||b.dataset.ch);
  else if(act==="verify")verifyChannel(b.dataset.ch,b.dataset.aid,b.dataset.name||b.dataset.ch);
  else if(act==="qr")openQr(id,b.dataset.name||id);
  else if(act==="oppo")openOppo();
  else if(act==="vivo")openVivo();
  else if(act==="spoof")setSpoof(id);
  else if(act==="sms"||act==="uc")openUc(id||"uc_platform",b.dataset.name||"");
  else if(act==="douyin")openDouyin();
  else if(act==="huawei_web")openHuaweiWeb();
});
document.getElementById("list").addEventListener("change",async e=>{
  if(e.target&&e.target.id==="qrRemToggle"){
    const on=e.target.checked;
    const r=await api("qr_remember?on="+(on?"1":"0"));
    e.target.checked=Boolean(r.qrRemember);
    if(lastState)lastState.qrRemember=Boolean(r.qrRemember);
    toast(r.qrRemember?"已开启记住扫码账号":"已关闭记住扫码账号");
    return;
  }
  const s=e.target.closest("select[data-act]");if(!s)return;
  if(s.dataset.act==="acct_sel")selectAccount(s.dataset.ch,s.value);
  else if(s.dataset.act==="acct_manage"){pxFocusAcct[(curGame||"")+":"+s.dataset.ch]=s.value;if(lastState)renderAll(lastState);}
  else if(s.dataset.act==="vivo_sub")selectVivoSub(s.value);
  else if(s.dataset.act==="oppo_sub")selectOppoSub(s.value);
});
async function setMode(id){await api("mode?id="+encodeURIComponent(id));toast("已切换，请重启 "+curGameName+" 生效");refresh();}
async function setSpoof(id){const r=await api("device_spoof?mode="+encodeURIComponent(id));toast(id==="mi15"?"已切换设备伪装：小米 15（重启游戏生效）":id==="mi18"?"已切换设备伪装：小米 18（重启游戏生效）":"已关闭设备伪装");refresh();}
async function selectAccount(ch,aid){
  if(String(aid).indexOf("sub:")===0){selectUcSub(String(aid).slice(4));return;}
  const r=await api("account/select?ch="+encodeURIComponent(ch)+"&aid="+encodeURIComponent(aid));if(r.ok){curSelCh=ch;toast("已切换账号，请重启 "+curGameName+" 生效");}else toast("切换失败");refresh();
}
async function removeAccount(ch,aid){const r=await api("account/remove?ch="+encodeURIComponent(ch)+"&aid="+encodeURIComponent(aid));toast(r.ok?"已移除账号":"移除失败");refresh();}
async function selectVivoSub(sub){const r=await api("vivo_sub?sub="+encodeURIComponent(sub));toast(r.ok?"已切换 VIVO 小号":"切换失败");refresh();}
async function selectOppoSub(sub){const r=await api("oppo_sub?sub="+encodeURIComponent(sub));toast(r.ok?"已切换 OPPO 小号":"切换失败");refresh();}
async function openQr(ch,name,isAuto,webWin){
  closeQr();if(!isAuto){window.__qrAutoExp={};}activeQrCh=ch;qrMeta={ch:ch,name:name||ch};const gen=qrGen;
  const closeWin=()=>{if(webWin){try{webWin.close();}catch(e){}}};
  document.getElementById("qrTitle").textContent=curGameName+" · "+(name||ch);
  document.getElementById("qrBox").innerHTML="正在获取二维码...";
  document.getElementById("qrStatus").textContent="初始化中...";
  document.getElementById("qrTip").textContent="";
  document.getElementById("qrWebBtn").style.display="none";var _gb=document.getElementById("qrGrantBtn");if(_gb){_gb.disabled=false;_gb.style.display="none";}var _qb=document.getElementById("qrBox");if(_qb)_qb.style.display="";var _mrb=document.getElementById("qrManualRefreshBtn");if(_mrb)_mrb.style.display="";
  document.getElementById("qrModal").classList.add("open");
  try{
    const r=await api("qr/start?ch="+encodeURIComponent(ch));
    if(gen!==qrGen||activeQrCh!==ch){closeWin();return;}
    if(!r.ok){
      closeWin();
      document.getElementById("qrStatus").textContent="二维码生成失败："+(r.error||"未知错误");
      document.getElementById("qrBox").innerHTML="";
      return;
    }
    if(r.kind==="img")document.getElementById("qrBox").innerHTML='<img src="'+r.qrImg+'" alt="扫码登录二维码">';
    else document.getElementById("qrBox").innerHTML=QR.renderSvg(r.qrText);
    document.getElementById("qrTip").textContent=r.tip||"";
    document.getElementById("qrStatus").textContent="等待扫码确认...";
    if(r.webUrl){const wb=document.getElementById("qrWebBtn");wb.href=r.webUrl;wb.textContent=r.webLabel||"本机网页登录";if(r.webUrl.indexOf("http")===0)wb.setAttribute("target","_blank");else wb.removeAttribute("target");wb.style.display="inline-flex";}
    if(webWin){if(r.webUrl){try{webWin.location.href=new URL(r.webUrl,location.origin).href;}catch(e){closeWin();}}else closeWin();}
    var _mrb2=document.getElementById("qrManualRefreshBtn");if(_mrb2)_mrb2.style.display="inline-block";pollLoop(gen,ch,0);
  }catch(e){
    closeWin();
    if(gen!==qrGen||activeQrCh!==ch)return;
    document.getElementById("qrStatus").textContent="请求异常："+String(e&&e.message||e).slice(0,90);
  }
}
function openHuaweiWeb(){
  var w=null;
  try{
    w=window.open("about:blank","_blank");
    if(w){try{w.document.write('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><p style="font-family:sans-serif;padding:28px;font-size:16px">正在加载华为登录页，请稍候…</p>');w.document.close();}catch(e){}}
  }catch(e){}
  openQr("huawei","华为渠道服",false,w);
}
function refreshCurrentQr(){
  if(!activeQrCh)return;
  window.__qrAutoExp={};
  const ch=activeQrCh,nm=(qrMeta&&qrMeta.name)||ch;
  openQr(ch,nm,false);
}
async function pollLoop(gen,ch,failN){
  if(gen!==qrGen||activeQrCh!==ch)return;
  if(qrRunningGen===gen)return;
  qrRunningGen=gen;
  let delay=(ch==="bilibili_sdk"||ch==="myapp_qq")?1500:700;
  try{
    const r=await api("qr/poll?ch="+encodeURIComponent(ch));
    if(gen!==qrGen||activeQrCh!==ch)return;
    if(r.status==="need_grant"){var _qb2=document.getElementById("qrBox");if(_qb2)_qb2.style.display="none";document.getElementById("qrWebBtn").style.display="none";document.getElementById("qrStatus").textContent=r.msg||"该账号尚未授权此游戏，请点击「确认授权」继续";if(r.tip)document.getElementById("qrTip").textContent=r.tip;var _gb2=document.getElementById("qrGrantBtn");if(_gb2){_gb2.disabled=false;_gb2.style.display="inline-block";}return;}if(r.status==="ok"){
      curSelCh=ch;
      if(window.__qrAutoExp)delete window.__qrAutoExp[ch+""];
      document.getElementById("qrStatus").textContent="登录成功："+(r.nick||"");
      toast("登录成功，请重启 "+curGameName);
      const myG=gen;setTimeout(()=>{if(myG===qrGen){closeQr();refresh();}},900);
      return;
    }else if(r.status==="scanned"){
      document.getElementById("qrStatus").textContent=r.msg||"已扫码，请在手机上确认...";
      delay=900;
    }else if(r.status==="expired"){
      if(!window.__qrAutoExp)window.__qrAutoExp={};
      const key=ch+"";
      const cnt=window.__qrAutoExp[key]||0;
      if(cnt<2){
        window.__qrAutoExp[key]=cnt+1;
        document.getElementById("qrStatus").textContent=r.msg||"二维码已过期，正在刷新...";
        const myG=gen,myCh=ch,nm=(qrMeta&&qrMeta.name)||ch;
        setTimeout(()=>{if(myG===qrGen&&activeQrCh===myCh)openQr(myCh,nm,true);},800);
        return;
      }
      document.getElementById("qrStatus").textContent="二维码已过期，请点击下方「刷新二维码」重新获取";
      return;
    }else if(r.status==="error"){
      const fn=(failN||0)+1;
      document.getElementById("qrStatus").textContent=r.msg||(fn<=2?"扫码处理异常，正在重试…":"扫码失败，请点下方「刷新二维码」重试");
      if(fn<=2){
        pollTimer=setTimeout(()=>{pollLoop(gen,ch,fn);},2500);
      }
      return;
    }else{
      if(r.msg&&(r.code==="retry"||r.code==="http"||r.code==="exception"||r.code==="busy"||r.code==="timeout")){document.getElementById("qrStatus").textContent=String(r.msg).slice(0,80);}
      if(r.code==="busy"||r.code==="timeout")delay=1200;
    }
    pollTimer=setTimeout(()=>{pollLoop(gen,ch,0);},delay);
  }catch(e){
    if(gen!==qrGen||activeQrCh!==ch)return;
    const fn=(failN||0)+1;
    document.getElementById("qrStatus").textContent="连接稍慢，正在自动恢复轮询（"+Math.min(fn,99)+"）";
    pollTimer=setTimeout(()=>{pollLoop(gen,ch,fn);},Math.min(6000,1500+fn*1000));
  }finally{
    if(qrRunningGen===gen)qrRunningGen=0;
  }
}
function closeQr(){var _gb3=document.getElementById("qrGrantBtn");if(_gb3)_gb3.style.display="none";var _qb3=document.getElementById("qrBox");if(_qb3)_qb3.style.display="";qrGen++;activeQrCh=null;qrRunningGen=0;if(pollTimer){clearTimeout(pollTimer);pollTimer=null;}document.getElementById("qrModal").classList.remove("open");}
function openOppo(){closeQr();closeUc();closeVivo();const m=document.getElementById("oppoModal"),f=document.getElementById("oppoFrame");m.classList.add("open");f.src=PANEL_PREFIX+"/oppo-login?game="+encodeURIComponent(curGame)+"&t="+Date.now();}
function closeOppo(){const m=document.getElementById("oppoModal"),f=document.getElementById("oppoFrame");if(m)m.classList.remove("open");if(f)f.src="about:blank";}
function openVivo(){closeQr();closeUc();closeOppo();location.href=PANEL_PREFIX+"/start/nearme_vivo?game="+encodeURIComponent(curGame)+"&web=1";}
function closeVivo(){const m=document.getElementById("vivoModal"),f=document.getElementById("vivoFrame");if(m)m.classList.remove("open");if(f)f.src="about:blank";}
window.addEventListener("message",function(ev){const f=document.getElementById("oppoFrame");if(!f||ev.source!==f.contentWindow)return;const d=ev.data||{};if(d.__oppoPanelDone){closeOppo();toast("OPPO 登录成功，请重启 "+curGameName);setTimeout(refresh,300);}else if(d.__oppoPanelWebLogin){closeOppo();location.href=PANEL_PREFIX+"/start/oppo?game="+encodeURIComponent(curGame)+"&web=1";}else if(d.__oppoPanelClose){closeOppo();}});
window.addEventListener("message",function(ev){const f=document.getElementById("vivoFrame");if(!f||ev.source!==f.contentWindow)return;const d=ev.data||{};if(d.__vivoPanelDone){closeVivo();toast("VIVO 登录成功"+(d.nick?"："+d.nick:"")+"，请重启 "+curGameName);setTimeout(refresh,300);}else if(d.__vivoPanelWebLogin){closeVivo();location.href=PANEL_PREFIX+"/start/nearme_vivo?game="+encodeURIComponent(curGame);}else if(d.__vivoPanelClose){closeVivo();}});
let ucCdTimer=null,ucDoneTimer=null,ucPendingTicket="",activeSmsCh="uc_platform",activeSmsName="九游";
let ucRecheckOv=null,ucRecheckPollTimer=null,ucRecheckMsgFn=null;
function openUc(ch,name){
  closeUcRecheckOverlay();
  m233HideCaptcha();
  activeSmsCh=ch||"uc_platform";
  activeSmsName=name||"九游";
  ucPendingTicket="";
  if(ucCdTimer){clearInterval(ucCdTimer);ucCdTimer=null;}
  document.getElementById("ucTitle").textContent=activeSmsName+"短信登录";
  var ccEl=document.getElementById("ucCc");
  if(ccEl){ccEl.style.display=activeSmsCh==="uc_platform"?"":"none";}
  var tip2=document.getElementById("ucStep2Tip");if(tip2)tip2.textContent="该手机号下有多个"+activeSmsName+"游戏账号，请选择一个：";
  document.getElementById("ucStep1").style.display="block";
  document.getElementById("ucStep2").style.display="none";
  document.getElementById("ucStatus").textContent="";
  document.getElementById("ucCode").value="";
  var sb=document.getElementById("ucSendBtn");if(sb){sb.disabled=false;sb.textContent="发送验证码";}
  var ab=document.getElementById("ucAuthBtns");if(ab)ab.style.display="none";
  document.getElementById("ucModal").classList.add("open");
}
function closeUcRecheckOverlay(){
  if(ucRecheckPollTimer){clearInterval(ucRecheckPollTimer);ucRecheckPollTimer=null;}
  if(ucRecheckMsgFn){window.removeEventListener("message",ucRecheckMsgFn);ucRecheckMsgFn=null;}
  if(ucRecheckOv){try{ucRecheckOv.remove();}catch(_){}ucRecheckOv=null;}
}
function openUcRecheckOverlay(action,r){
  if(!r||!r.authUrl)return;
  closeUcRecheckOverlay();
  const rid=String(r.rid||"");
  const stEl=document.getElementById("ucStatus"),sendBtn=document.getElementById("ucSendBtn");
  if(stEl)stEl.textContent="触发九游安全验证，请在弹出的页面中完成验证...";
  let done=false;
  function finish(code){
    if(done||!code)return;
    done=true;
    closeUcRecheckOverlay();
    if(stEl)stEl.textContent="安全验证已通过，正在继续...";
    if(action==="send_sms")ucSend(code);
    else ucSubmit("", code);
  }
  const ov=document.createElement("div");
  ov.style.cssText="position:fixed;inset:0;z-index:2147483647;background:#fff;display:flex;flex-direction:column;";
  const bar=document.createElement("div");
  bar.style.cssText="height:46px;padding:0 12px;background:#111827;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px;flex-shrink:0;";
  const title=document.createElement("span");title.textContent="九游安全验证";
  const right=document.createElement("div");right.style.cssText="display:flex;gap:8px;";
  const extBtn=document.createElement("button");extBtn.type="button";extBtn.textContent="新窗口打开";
  extBtn.style.cssText="background:#2563eb;color:#fff;border:0;border-radius:8px;padding:6px 10px;font-size:12px;cursor:pointer;";
  extBtn.onclick=function(){window.open(r.authUrl,"_blank");};
  const cancelBtn=document.createElement("button");cancelBtn.type="button";cancelBtn.textContent="取消";
  cancelBtn.style.cssText="background:rgba(255,255,255,.16);color:#fff;border:0;border-radius:8px;padding:6px 10px;font-size:12px;cursor:pointer;";
  cancelBtn.onclick=function(){
    done=true;closeUcRecheckOverlay();
    if(stEl)stEl.textContent="已取消九游安全验证";
    if(action==="send_sms"&&sendBtn)sendBtn.disabled=false;
  };
  right.appendChild(extBtn);right.appendChild(cancelBtn);
  bar.appendChild(title);bar.appendChild(right);
  const tip=document.createElement("div");
  tip.style.cssText="padding:6px 12px;background:#eff6ff;color:#1e40af;font-size:12px;text-align:center;flex-shrink:0;";
  tip.textContent="如验证页未显示或点击无响应，请点右上角「新窗口打开」完成验证后切回本页";
  const fr=document.createElement("iframe");
  fr.style.cssText="flex:1;width:100%;border:0;background:#fff;";
  fr.setAttribute("allow","clipboard-read; clipboard-write");
  fr.src=r.authUrl;
  ov.appendChild(bar);ov.appendChild(tip);ov.appendChild(fr);
  document.body.appendChild(ov);ucRecheckOv=ov;
  ucRecheckMsgFn=function(ev){
    const d=ev&&ev.data;
    if(d&&d.type==="uc_recheck_ok"&&d.authCode&&(!rid||!d.rid||String(d.rid)===rid)){
      finish(String(d.authCode));
    }
  };
  window.addEventListener("message",ucRecheckMsgFn);
  if(rid){
    ucRecheckPollTimer=setInterval(async()=>{
      if(done)return;
      try{
        const p=await api("uc/recheck_poll?rid="+encodeURIComponent(rid));
        if(p&&p.done&&p.authCode)finish(String(p.authCode));
      }catch(_){}
    },600);
  }
}
function closeUc(){
  closeUcRecheckOverlay();
  m233HideCaptcha();
  if(ucCdTimer){clearInterval(ucCdTimer);ucCdTimer=null;}
  var sb=document.getElementById("ucSendBtn");if(sb){sb.disabled=false;sb.textContent="发送验证码";}
  document.getElementById("ucModal").classList.remove("open");
}
let ucBusy=false;
async function ucSend(authCode){
  const ac=typeof authCode==="string"?authCode.trim():"";
  const phone=document.getElementById("ucPhone").value.trim();
  const cc=document.getElementById("ucCc").value.trim()||"86";
  const st=document.getElementById("ucStatus"),btn=document.getElementById("ucSendBtn");
  if(!phone){st.textContent="请输入手机号";return;}
  if((activeSmsCh==="m233"||activeSmsCh==="douyin")&&!/^1[0-9]{10}$/.test(phone)){st.textContent="请输入正确的 11 位手机号";return;}
  btn.disabled=true;st.textContent=ac?"验证通过，正在发送验证码...":"正在发送验证码...";
  if(activeSmsCh==="m233")m233HideCaptcha();
  try{
    const ep=activeSmsCh==="m233"?"m233/send_sms":(activeSmsCh==="douyin"?"douyin/send_sms":"uc/send_sms");
    const body=activeSmsCh==="uc_platform"?{game:curGame,mobile:phone,countryCode:cc}:{game:curGame,mobile:phone};
    if(ac&&activeSmsCh==="uc_platform")body.authCode=ac;
    const r=await api(ep,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(activeSmsCh==="m233"&&r.needCaptcha){await m233ReloadCaptcha();return;}
    if(activeSmsCh==="uc_platform"&&r.needRecheck&&r.authUrl){openUcRecheckOverlay("send_sms",r);return;}
    if(!r.ok){st.innerHTML=esc(r.error||"发送失败")+(r.verifyUrl?'<br><a href="'+esc(r.verifyUrl)+'" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">点击完成安全验证 ↗</a>':"");btn.disabled=false;return;}
    ucStartCountdown(r.length);
  }catch(e){st.textContent="请求异常："+e;btn.disabled=false;}
}
async function ucSubmit(accountId, authCode){
  const ac=typeof authCode==="string"?authCode.trim():"";
  const phone=document.getElementById("ucPhone").value.trim();
  const cc=document.getElementById("ucCc").value.trim()||"86";
  const code=document.getElementById("ucCode").value.trim();
  const st=document.getElementById("ucStatus");
  if(!phone||!code){st.textContent="请输入手机号和验证码";return;}
  if((activeSmsCh==="m233"||activeSmsCh==="douyin")&&!/^1[0-9]{10}$/.test(phone)){st.textContent="请输入正确的 11 位手机号";return;}
  st.textContent=ac?"验证通过，正在登录...":"正在登录...";
  try{
    const ep=activeSmsCh==="m233"?"m233/login":(activeSmsCh==="douyin"?"douyin/login":"uc/login");
    const body=activeSmsCh==="uc_platform"?{game:curGame,mobile:phone,countryCode:cc,smsCode:code}:{game:curGame,mobile:phone,smsCode:code};
    if(accountId){if(activeSmsCh==="douyin"){body.relationId=accountId;body.ticket=ucPendingTicket;}else if(activeSmsCh==="uc_platform"){body.accountId=accountId;body.serviceTicket=ucPendingTicket;}}
    if(ac&&activeSmsCh==="uc_platform")body.authCode=ac;
    const r=await api(ep,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(activeSmsCh==="uc_platform"&&r.needRecheck&&r.authUrl){openUcRecheckOverlay("login",r);return;}
    if(!r.ok){st.textContent=r.error||"登录失败";return;}
    if(r.needSelect&&r.accounts&&r.accounts.length){
      ucPendingTicket=r.ticket||r.serviceTicket||"";
      document.getElementById("ucStep1").style.display="none";
      document.getElementById("ucStep2").style.display="block";
      st.textContent="";
      document.getElementById("ucAccts").innerHTML=r.accounts.map(function(a){return '<button type="button" class="uc-acct" data-aid="'+esc(a.accountId)+'">'+esc(a.label)+'</button>';}).join("");
      return;
    }
    curSelCh=activeSmsCh;
    if(typeof clearVerifyChannel==="function")clearVerifyChannel(activeSmsCh);
    st.textContent="登录成功："+(r.nick||"");
    toast(activeSmsName+"登录成功，请重新登录 "+curGameName);setTimeout(()=>{closeUc();refresh();},800);
  }catch(e){st.textContent="请求异常："+e;}
}
document.getElementById("ucAccts").addEventListener("click",e=>{
  const b=e.target.closest("button[data-aid]");if(b)ucSubmit(b.dataset.aid);
});
let douyinCdTimer=null,douyinDoneTimer=null,douyinBusy=false;
function openDouyin(){
  if(douyinDoneTimer){clearTimeout(douyinDoneTimer);douyinDoneTimer=null;}
  closeQr();closeUc();closeOppo();closeVivo();
  douyinPendingTicket="";douyinPendingMobile="";
  douyinShowStep(1);
  const box=document.getElementById("douyinAccts");if(box)box.innerHTML="";
  document.getElementById("douyinStatus").textContent="";
  document.getElementById("douyinCode").value="";
  douyinShowVerify("");
  document.getElementById("douyinModal").classList.add("open");
  setTimeout(function(){try{document.getElementById("douyinPhone").focus();}catch(e){}},50);
}
function closeDouyin(){
  if(douyinDoneTimer){clearTimeout(douyinDoneTimer);douyinDoneTimer=null;}
  if(douyinCdTimer){clearInterval(douyinCdTimer);douyinCdTimer=null;}
  douyinPendingTicket="";douyinPendingMobile="";
  const sb=document.getElementById("douyinSendBtn");if(sb){sb.disabled=false;sb.textContent="发送验证码";}
  const lb=document.getElementById("douyinLoginBtn");if(lb)lb.disabled=false;
  douyinBusy=false;
  douyinShowStep(1);
  const box=document.getElementById("douyinAccts");if(box)box.innerHTML="";
  const m=document.getElementById("douyinModal");if(m)m.classList.remove("open");
}

let douyinPendingTicket="",douyinPendingMobile="";
function douyinShowStep(n){
  const s1=document.getElementById("douyinStep1"),s2=document.getElementById("douyinStep2");
  if(s1)s1.style.display=n===1?"block":"none";
  if(s2)s2.style.display=n===2?"block":"none";
}
document.getElementById("douyinAccts").addEventListener("click",function(e){
  const b=e.target.closest("button[data-aid]");if(b)douyinSubmit(b.dataset.aid);
});
function douyinShowVerify(u){
  const box=document.getElementById("douyinVerifyBtns"),a=document.getElementById("douyinVerifyBtn");
  if(!box||!a)return;
  if(u){a.href=u;box.style.display="flex";}else{box.style.display="none";a.removeAttribute("href");}
}
async function douyinSend(){
  const phone=document.getElementById("douyinPhone").value.trim();
  const st=document.getElementById("douyinStatus");
  const btn=document.getElementById("douyinSendBtn");
  if(!/^[0-9]{11}$/.test(phone)){st.textContent="请输入 11 位手机号";return;}
  if(douyinCdTimer)return;
  btn.disabled=true;st.textContent="正在发送短信验证码...";douyinShowVerify("");
  try{
    const r=await api("douyin/send_sms",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({game:curGame,mobile:phone})});
    if(!r.ok){st.textContent=r.error||"发送失败";btn.disabled=false;if(r.verifyUrl)douyinShowVerify(r.verifyUrl);return;}
    st.textContent="验证码已发送，请查收短信";
    let sec=60;btn.textContent=sec+"s";
    douyinCdTimer=setInterval(()=>{sec--;if(sec<=0){clearInterval(douyinCdTimer);douyinCdTimer=null;btn.disabled=false;btn.textContent="重新发送";}else btn.textContent=sec+"s";},1000);
  }catch(e){st.textContent="请求异常："+e;btn.disabled=false;}
}
async function douyinSubmit(accId){
  if(douyinBusy)return;
  const isPick=typeof accId==="string"&&accId.length>0;
  const phone=isPick?(douyinPendingMobile||document.getElementById("douyinPhone").value.trim()):document.getElementById("douyinPhone").value.trim();
  const code=document.getElementById("douyinCode").value.trim();
  const st=document.getElementById("douyinStatus");
  const btn=document.getElementById("douyinLoginBtn");
  if(!phone){st.textContent="请输入手机号";return;}
  if(!isPick&&!code){st.textContent="请输入手机号和短信验证码";return;}
  if(isPick&&!douyinPendingTicket){douyinShowStep(1);st.textContent="登录票据已失效，请重新发送短信验证码";return;}
  douyinBusy=true;if(btn)btn.disabled=true;
  st.textContent="正在校验验证码并登录...";douyinShowVerify("");
  try{
    const payload=isPick?{game:curGame,mobile:phone,ticket:douyinPendingTicket,relationId:accId}:{game:curGame,mobile:phone,smsCode:code};
    const r=await api("douyin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    if(r&&r.needSelect){
      douyinPendingTicket=r.ticket||"";
      douyinPendingMobile=phone;
      douyinShowStep(2);
      const box=document.getElementById("douyinAccts");
      const list=Array.isArray(r.accounts)?r.accounts:[];
      box.innerHTML=list.map(a=>'<button type="button" class="uc-acct" data-aid="'+esc(a.accountId)+'">'+esc(a.label)+'</button>').join("");
      st.textContent=list.length?"请选择一个账号完成登录":"未获取到可选账号，请返回重试";
      return;
    }
    if(!r.ok){
      st.textContent=r.error||"登录失败";
      if(r.verifyUrl)douyinShowVerify(r.verifyUrl);
      if(isPick&&(Number(r.code)===1306||Number(r.code)===1311)){douyinShowStep(1);douyinPendingTicket="";}
      return;
    }
    curSelCh="douyin";
    douyinPendingTicket="";
    document.getElementById("douyinCode").value="";
    st.textContent="登录成功："+(r.nick||"");
    toast("抖音渠道服登录成功"+(r.nick?"："+r.nick:"")+"，请重启 "+curGameName);
    if(douyinDoneTimer)clearTimeout(douyinDoneTimer);douyinDoneTimer=setTimeout(function(){douyinDoneTimer=null;closeDouyin();refresh();},800);
  }catch(e){st.textContent="请求异常："+e;}
  finally{douyinBusy=false;if(btn)btn.disabled=false;}
}
refresh();
let diagOpen=false,diagBusy=false,diagTimer=null;
function scheduleDiagNext(){
  if(diagTimer){clearTimeout(diagTimer);diagTimer=null;}
  if(!diagOpen)return;
  diagTimer=setTimeout(function(){diagTimer=null;runDiagOnce();},10000);
}
async function runDiagOnce(){
  if(!diagOpen||diagBusy)return;
  if(typeof document!=="undefined"&&document.hidden){scheduleDiagNext();return;}
  diagBusy=true;
  const t=document.getElementById("skipText");
  try{
    const j=await api("diag_bundle");
    if(j&&diagOpen&&t){
      const i=j.info||null;
      const d=new Date((i&&i.t)||0),p=function(n){return (n<10?'0':'')+n;};
      const escQ=function(v){return String(v==null?'':v).replace(/</g,'&lt;');};
      const qq=Array.isArray(j.qq)?j.qq:[],qp=Array.isArray(j.qqPoll)?j.qqPoll:[];
      const pr=Array.isArray(j.probes)?j.probes:[],olog=Array.isArray(j.oppoLog)?j.oppoLog:[];
      const qph=qp.length?'<div style="margin-top:8px;color:#555">QQ 扫码轮询（最近在下）：</div>'+qp.map(function(x){return '<div style="font-size:12px;color:#666">返回 '+escQ(x.code)+(x.msg?' ｜ '+escQ(x.msg):'')+'</div>';}).join(''):'';
      const qh=qq.length?'<div style="margin-top:8px;color:#555">QQ 授权记录（最近在下）：</div>'+qq.map(function(x){return '<div style="font-size:12px;color:#666;word-break:break-all">'+escQ(x.p)+' ｜ 状态 '+escQ(x.st)+(x.r?' ｜ 已读到授权结果':'')+'</div>';}).join(''):'';
      const phtml=pr.length?'<div style="margin-top:8px;color:#555">九游验证页记录：</div>'+pr.slice(-5).map(function(x){return '<div style="font-size:12px;color:#666;word-break:break-all">'+escQ(x.v)+'</div>';}).join(''):'';
      const oph=olog.length?'<div style="margin-top:8px;color:#555">OPPO 登录页调用记录：</div>'+olog.slice(-16).map(function(x){return '<div style="font-size:12px;color:#666;word-break:break-all">'+escQ(x.m)+' ｜ '+escQ(String(x.p||'').slice(0,220))+'</div>';}).join(''):'';
      const bodyHtml=(i?'<div style="color:#c62828;font-weight:600">'+escQ(i.game)+' 的游戏登录请求未被改写</div><div>'+escQ(i.reason)+'</div><div style="color:#8a8aa8;font-size:12px">时间：'+d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())+'</div>':'')+(phtml||'')+qh+qph+oph;
      t.innerHTML=bodyHtml||'<div style="color:#888">暂无异常诊断记录，登录请求均已被正常处理。</div>';
    }
  }catch(e){
    if(t&&diagOpen)t.innerHTML='<div style="color:#888">诊断读取较慢，稍后自动刷新。</div>';
  }finally{
    diagBusy=false;
    scheduleDiagNext();
  }
}
function toggleDiag(){
  diagOpen=!diagOpen;
  const t=document.getElementById("skipText"),b=document.getElementById("diagToggleBtn");
  if(t)t.style.display=diagOpen?'block':'none';
  if(b)b.textContent=diagOpen?'收起':'展开';
  if(diagOpen){runDiagOnce();}else if(diagTimer){clearTimeout(diagTimer);diagTimer=null;}
}
(function(){
  const dh=document.getElementById("diagHead"),db=document.getElementById("diagToggleBtn");
  if(dh)dh.addEventListener("click",function(ev){ev.preventDefault();toggleDiag();});
  document.addEventListener("visibilitychange",function(){
    if(!document.hidden&&diagOpen){if(diagTimer){clearTimeout(diagTimer);diagTimer=null;}if(!diagBusy)runDiagOnce();}
  });




})();


async function selectUcSub(sub){
  try{var r=await api("uc_sub?sub="+encodeURIComponent(sub));toast(r&&r.ok?"已切换九游小号":((r&&(r.error||r.msg))||"切换失败"));}catch(e){toast("切换失败");}
  refresh();
}
async function confirmQrGrant(){
  var ch=activeQrCh;if(!ch)return;
  var gb=document.getElementById("qrGrantBtn");if(gb)gb.disabled=true;
  try{
    var r=await api("qr/poll?ch="+encodeURIComponent(ch)+"&confirm=1");
    if(r&&r.status==="ok"){
      curSelCh=ch;
      document.getElementById("qrStatus").textContent="登录成功："+(r.nick||"");
      toast("登录成功，请重新登录 "+curGameName);
      setTimeout(function(){closeQr();refresh();},900);
    }else{
      if(document.getElementById("qrStatus"))document.getElementById("qrStatus").textContent=(r&&(r.msg||r.error))||"授权未完成，请稍后重试";
      if(gb)gb.disabled=false;
    }
  }catch(e){if(gb)gb.disabled=false;document.getElementById("qrStatus").textContent="请求异常："+e;}
}
function qrManualRefresh(){if(activeQrCh)openQr(activeQrCh,curGameName);}

let m233Cap=null,m233CapBusy=false,m233CapTimer=null,m233Drag=null;
function m233SetSlider(frac){
  const f=Math.max(0,Math.min(1,Number(frac)||0));
  const track=document.getElementById("m233CapTrack"),thumb=document.getElementById("m233CapThumb"),fill=document.getElementById("m233CapFill"),piece=document.getElementById("m233CapPiece"),hint=document.getElementById("m233CapHint");
  if(!track||!thumb||!piece)return;
  const maxThumb=Math.max(1,track.clientWidth-thumb.offsetWidth-4);
  const px=f*maxThumb;
  thumb.style.left=(px+2).toFixed(1)+"px";
  if(fill)fill.style.width=(px+thumb.offsetWidth/2+2).toFixed(1)+"px";
  if(hint)hint.style.opacity=f>0.03?"0":"1";
  if(m233Cap){
    const maxPct=Math.max(0,1-m233Cap.pieceWidth/m233Cap.bgWidth)*100;
    piece.style.left=(f*maxPct).toFixed(3)+"%";
    m233Cap.frac=f;
  }
}
function m233HideCaptcha(){
  if(m233CapTimer){clearTimeout(m233CapTimer);m233CapTimer=null;}
  m233Drag=null;m233Cap=null;m233CapBusy=false;
  const box=document.getElementById("m233CapBox"),thumb=document.getElementById("m233CapThumb");
  if(box)box.style.display="none";
  if(thumb)thumb.classList.remove("busy");
  m233SetSlider(0);
}
function ucStartCountdown(len){
  const btn=document.getElementById("ucSendBtn"),st=document.getElementById("ucStatus"),ci=document.getElementById("ucCode");
  if(ci&&len)ci.maxLength=len;
  st.textContent="验证码已发送，请查收短信";
  btn.disabled=true;let sec=60;btn.textContent=sec+"s";
  if(ucCdTimer)clearInterval(ucCdTimer);
  ucCdTimer=setInterval(()=>{sec--;if(sec<=0){clearInterval(ucCdTimer);ucCdTimer=null;btn.disabled=false;btn.textContent="重新发送";}else btn.textContent=sec+"s";},1000);
}
async function m233ReloadCaptcha(){
  if(activeSmsCh!=="m233")return;
  const box=document.getElementById("m233CapBox"),bg=document.getElementById("m233CapBg"),piece=document.getElementById("m233CapPiece"),tip=document.getElementById("m233CapTip"),st=document.getElementById("ucStatus"),btn=document.getElementById("ucSendBtn");
  if(!box||!bg||!piece)return;
  m233HideCaptcha();
  st.textContent="正在获取滑块验证码...";
  try{
    const r=await api("m233/captcha/create",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({game:curGame})});
    if(activeSmsCh!=="m233")return;
    if(!r.ok){st.textContent=r.error||"获取滑块验证码失败";if(btn)btn.disabled=false;return;}
    const bgW=Number(r.bgWidth)||310,pieceW=Number(r.pieceWidth)||47;
    m233Cap={token:r.token,bgWidth:bgW,pieceWidth:pieceW,frac:0};
    bg.src=r.bg;piece.src=r.piece;
    piece.style.width=((pieceW/bgW)*100).toFixed(4)+"%";
    box.style.display="block";
    m233SetSlider(0);
    if(tip)tip.textContent="向右拖动滑块完成拼图";
    st.textContent="请完成滑块验证，通过后自动发送短信";
  }catch(e){st.textContent="请求异常："+e;if(btn)btn.disabled=false;}
}
async function m233SubmitCaptcha(){
  if(!m233Cap||m233CapBusy)return;
  const st=document.getElementById("ucStatus"),tip=document.getElementById("m233CapTip"),thumb=document.getElementById("m233CapThumb"),btn=document.getElementById("ucSendBtn");
  const phone=document.getElementById("ucPhone").value.trim();
  const x=Math.round((m233Cap.bgWidth-m233Cap.pieceWidth)*(m233Cap.frac||0)*10)/10;
  if(x<5){m233SetSlider(0);return;}
  if(!/^1[0-9]{10}$/.test(phone)){m233HideCaptcha();st.textContent="请输入正确的 11 位手机号";if(btn)btn.disabled=false;return;}
  const token=m233Cap.token;
  m233CapBusy=true;if(thumb)thumb.classList.add("busy");
  st.textContent="正在验证滑块...";
  try{
    const v=await api("m233/captcha/verify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({game:curGame,token:token,x:x})});
    if(activeSmsCh!=="m233")return;
    if(!v.ok){
      if(tip)tip.textContent=v.error||"验证失败，请重试";
      st.textContent="验证未通过，正在刷新滑块...";
      m233CapBusy=false;if(thumb)thumb.classList.remove("busy");
      m233CapTimer=setTimeout(m233ReloadCaptcha,550);
      return;
    }
    m233HideCaptcha();
    st.textContent="验证通过，正在发送短信...";
    const r=await api("m233/send_sms",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({game:curGame,mobile:phone,verificationToken:v.verificationToken})});
    if(r.ok){ucStartCountdown(r.length);return;}
    if(r.needCaptcha){await m233ReloadCaptcha();return;}
    st.textContent=r.error||"发送失败";if(btn)btn.disabled=false;
  }catch(e){m233CapBusy=false;if(thumb)thumb.classList.remove("busy");st.textContent="请求异常："+e;if(btn)btn.disabled=false;}
}

refresh();
</script></body></html>`;
    }

    async function handlePanel(context, request, response, subPath, qs) {
        const pathStr = subPath || "";
        const q = parseQuery(qs || "");
        const state = await loadState();
        const gid = resolveGameId(q.game || state.panelGame);
        if (q.game && getGame(q.game) && state.panelGame !== gid) {
            state.panelGame = gid;
            saveState(state);
        }
        const gs = getGameState(state, gid);
        const slotPanelBody = takeCtxSlot(context, "panelReqBody", 60000);
        const reqBody = (typeof slotPanelBody === "string" && slotPanelBody)
            ? slotPanelBody
            : readReqBodyText(request);

        if (pathStr === "" || pathStr === "/") {
            return setHtmlResponse(response, 200, renderPanelHtml());
        }
        if (pathStr === "/start/4399com") return start4399Login(state, gid, response);
        if (pathStr === "/start/nearme_vivo" || pathStr === "/vivo-login") {
            if (!getChannelCfg(gid, "nearme_vivo")) {
                return setHtmlResponse(response, 200, "<h3>当前游戏未配置 VIVO 渠道</h3><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
            }
            state.panelGame = gid;
            state.redirectGame = gid;
            state.pendingVivoWeb = { gameId: gid, createdAt: Date.now(), cookies: "" };
            saveState(state);
            await flushStateFile();
            return setRedirectResponse(response, CHANNEL_COMMON.vivo.loginUrl);
        }
        if (pathStr === "/start/oppo") {
            if (!getChannelCfg(gid, "oppo")) {
                return setHtmlResponse(response, 200, "<h3>当前游戏未配置 OPPO 渠道</h3><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
            }
            ensureOppoDevice(state, gid, "");
            state.panelGame = gid;
            state.redirectGame = gid;
            state.pendingOppoWeb = { gameId: gid, createdAt: Date.now() };
            saveState(state);
            return setRedirectResponse(response, CHANNEL_COMMON.oppo.loginUrl);
        }
        if (pathStr === "/start/kuaishou_new") {
            const cfg = getChannelCfg(gid, "kuaishou_new");
            if (!cfg) {
                return setHtmlResponse(response, 200, "<h3>当前游戏未配置快手渠道</h3><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
            }
            state.panelGame = gid;
            state.redirectGame = gid;
            state.pendingKuaishou = { gameId: gid, createdAt: Date.now() };
            saveState(state);
            const forceKsLogin = Boolean(gs.devices && gs.devices.kuaishou_new) || getChannelBucket(gs, "kuaishou_new").list.length > 0;
            return setRedirectResponse(response, kuaishouBuildLoginUrl(cfg, forceKsLogin));
        }
        const ksCbMatch = /^\/kuaishou\/callback(?:\/([a-z0-9_]+))?$/.exec(pathStr);
        if (ksCbMatch) {
            const pk = isPlainObject(state.pendingKuaishou) ? state.pendingKuaishou : null;
            const targetGid = resolveGameId(ksCbMatch[1] || (pk && pk.gameId) || state.redirectGame || gid);
            const res = await handleKuaishouCallback(state, targetGid, q);
            if (res.ok) {
                return setRedirectResponse(response, PANEL_BASE + "?game=" + encodeURIComponent(res.gameId) + "&msg=kuaishou_ok");
            }
            return setHtmlResponse(
                response,
                200,
                "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>快手授权</title></head>" +
                "<body style='font-family:-apple-system,sans-serif;padding:24px;line-height:1.6'><h3>快手授权未完成</h3><p>" + escapeXml(res.error || "授权失败") +
                "</p><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(res.gameId) + "'>返回控制面板</a></p></body></html>"
            );
        }

        if (pathStr === "/api/diag_bundle") {
            let lastSkip = null;
            try {
                const rawSkip = context && context.session ? context.session["netease_last_skip"] : "";
                if (rawSkip) lastSkip = typeof rawSkip === "string" ? JSON.parse(rawSkip) : rawSkip;
            } catch (_) {}
            if (!lastSkip && isPlainObject(state.lastSkipInfo)) lastSkip = state.lastSkipInfo;
            return setJsonResponse(response, 200, {
                ok: true,
                info: isPlainObject(lastSkip) ? lastSkip : null,
                qq: Array.isArray(state.diagQqLog) ? state.diagQqLog.slice(-6) : [],
                qqPoll: Array.isArray(state.diagQqPoll) ? state.diagQqPoll.slice(-6) : [],
                oppoLog: [],
                probes: []
            });
        }
        if (pathStr === "/api/status") return setJsonResponse(response, 200, summarizeState(state, gid));
        if (pathStr === "/api/qr_remember") {
            const v = String(q.on || "").toLowerCase();
            state.qrRemember = v === "1" || v === "true";
            saveState(state);
            return setJsonResponse(response, 200, { ok: true, qrRemember: state.qrRemember });
        }
        if (pathStr === "/api/mode") {
            const id = String(q.id || "");
            if (getModesForGame(gid).some((m) => m.id === id)) {
                gs.activeMode = id;
                if ((id === "official" || id === "ios") && isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId === gid) {
                    state.pendingBridgeQr = null;
                }
                saveState(state);
                return setJsonResponse(response, 200, { ok: true, gameId: gid, activeMode: id });
            }
            return setJsonResponse(response, 400, { ok: false, error: "unknown_mode" });
        }
        if (pathStr === "/api/account/select") {
            const ch = String(q.ch || "");
            const aid = String(q.aid || "");
            if (!getChannelCfg(gid, ch) || !selectChannelAccount(gs, ch, aid)) {
                return setJsonResponse(response, 400, { ok: false, error: "account_not_found" });
            }
            gs.activeMode = ch;
            if (isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId === gid) {
                state.pendingBridgeQr = null;
            }
            saveState(state);
            return setJsonResponse(response, 200, { ok: true, gameId: gid, activeMode: ch, activeAccountId: aid });
        }
        if (pathStr === "/api/check_update") {
            return setJsonResponse(response, 200, await checkScriptUpdate(state, q.force === "1", context));
        }
        if (pathStr === "/api/dismiss_update") {
            const v = String(q.v || "").trim();
            if (v) state.dismissedNotifyVersion = v;
            state.lastSeenVersion = SCRIPT_VERSION;
            saveState(state);
            return setJsonResponse(response, 200, { ok: true, dismissedNotifyVersion: state.dismissedNotifyVersion });
        }
        if (pathStr === "/api/verify") {
            const chV = String(q.ch || "");
            const aidV = q.aid !== undefined && q.aid !== null ? String(q.aid) : "";
            return setJsonResponse(response, 200, await verifyChannelAccountById(state, gid, chV, aidV));
        }
        if (pathStr === "/api/account/note") {
            const chN = String(q.ch || "");
            const aidN = String(q.aid || "").trim();
            if (!chN || !aidN) return setJsonResponse(response, 200, { ok: false, error: "missing_param" });
            const rN = setChannelAccountNote(gs, chN, aidN, q.note);
            if (!rN.ok) return setJsonResponse(response, 200, rN);
            saveState(state);
            return setJsonResponse(response, 200, rN);
        }
        if (pathStr === "/api/account/remove") {
            const ch = String(q.ch || "");
            const aid = String(q.aid || "");
            const res = removeChannelAccount(gs, ch, aid);
            if (!res.removed) return setJsonResponse(response, 400, { ok: false, error: "account_not_found" });
            if (res.remaining === 0) {
                delete gs.pendingQr[ch];
                if (gs.activeMode === ch) gs.activeMode = "ios";
            }
            if (isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId === gid && state.pendingBridgeQr.mode === ch) {
                state.pendingBridgeQr = null;
            }
            saveState(state);
            return setJsonResponse(response, 200, { ok: true, gameId: gid, remaining: res.remaining, activeMode: gs.activeMode, activeAccountId: res.activeId });
        }
        if (pathStr === "/api/clear") {
            const id = String(q.id || "");
            clearChannelCreds(gs, id);
            delete gs.pendingQr[id];
            if (gs.activeMode === id) gs.activeMode = "ios";
            if (isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId === gid && state.pendingBridgeQr.mode === id) {
                state.pendingBridgeQr = null;
            }
            saveState(state);
            return setJsonResponse(response, 200, { ok: true, gameId: gid });
        }
        if (pathStr === "/api/vivo_sub") {
            const cfg = getChannelCfg(gid, "nearme_vivo");
            const c = getChannelCred(gs, "nearme_vivo");
            const sub = String(q.sub || "");
            if (!cfg || !c || !sub) return setJsonResponse(response, 400, { ok: false });
            const found = (c.subAccounts || []).find((s) => s.subOpenId === sub);
            if (!found) return setJsonResponse(response, 400, { ok: false });
            const cred = Object.assign({}, c);
            const prefix = String(cred.nick || "").split("-")[0];
            const nextNick = (prefix ? prefix + "-" : "") + found.nickName;
            const useRes = await vivoUseSubAccount(cfg, cred.cookies || {}, found.subOpenId, cred.extraInfo || "", cred.packageName || "");
            if (!useRes || !useRes.ok || !useRes.openToken) {
                return setJsonResponse(response, 200, { ok: false, msg: (useRes && useRes.msg) || "switch_failed" });
            }
            cred.subOpenId = found.subOpenId;
            cred.nick = nextNick;
            cred.openToken = useRes.openToken;
            cred.cookies = useRes.cookies || cred.cookies;
            cred.updatedAt = Date.now();
            saveChannelCred(gs, "nearme_vivo", cred);
            saveState(state);
            return setJsonResponse(response, 200, { ok: true });
        }
        if (pathStr === "/api/uc_sub") {
            try {
                return setJsonResponse(response, 200, await ucSwitchSubAccount(state, gid, String(q.sub || "")));
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/oppo_sub") {
            const cfg = getChannelCfg(gid, "oppo");
            const c = getChannelCred(gs, "oppo");
            const sub = String(q.sub || "");
            if (!cfg || !c || !sub) return setJsonResponse(response, 400, { ok: false });
            const found = (c.subAccounts || []).find((s) => s.subOpenId === sub);
            if (!found) return setJsonResponse(response, 400, { ok: false });
            const cred = Object.assign({}, c);
            cred.chosenAccountId = found.subOpenId;
            cred.nick = found.nickName;
            cred.updatedAt = Date.now();
            saveChannelCred(gs, "oppo", cred);
            saveState(state);
            return setJsonResponse(response, 200, { ok: true });
        }
        if (pathStr === "/api/qr/start") {
            const ch = String(q.ch || "");
            try {
                if (ch === "bilibili_sdk") return setJsonResponse(response, 200, await startBiliQr(state, gid));
                if (ch === "huawei") return setJsonResponse(response, 200, await startHuaweiQr(state, gid));
                if (ch === "honor_sdk") return setJsonResponse(response, 200, await startHonorQr(state, gid));
                if (ch === "myapp") return setJsonResponse(response, 200, await startMyAppQr(state, gid));
                if (ch === "myapp_qq") return setJsonResponse(response, 200, await startMyAppQqQr(state, gid));
                if (ch === "nearme_vivo") return setJsonResponse(response, 200, await startVivoQr(state, gid));
                if (ch === "oppo") return setJsonResponse(response, 200, await startOppoQr(state, gid));
                return setJsonResponse(response, 400, { ok: false, error: "unsupported_qr_channel" });
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/uc/oppo_captcha" || pathStr === "/api/uc/oppo_ticket") {
            try {
                const body = JSON.parse(reqBody || "{}");
                if (pathStr === "/api/uc/oppo_captcha") {
                    const cc = String(body.captchaCode || "").trim();
                    if (!cc || cc.length > 8192) return setJsonResponse(response, 200, { status: "error", code: "bad_param", msg: "滑块凭证无效或缺失，请重新完成滑块验证" });
                    return setJsonResponse(response, 200, await pollOppoQr(state, gid, { captchaCode: cc }));
                }
                const tk = String(body.ticket || "").trim();
                if (!tk || tk.length > 8192) return setJsonResponse(response, 200, { status: "error", code: "bad_param", msg: "安全验证凭证缺失，请重新完成官方安全确认" });
                return setJsonResponse(response, 200, await pollOppoQr(state, gid, { identifyTicket: tk }));
            } catch (err) {
                return setJsonResponse(response, 200, { status: "error", msg: formatErr(err) });
            }
        }
        if (pathStr === "/api/qr/poll") {
            const ch = String(q.ch || "");
            try {
                if (ch === "bilibili_sdk") return setJsonResponse(response, 200, await pollBiliQr(state, gid));
                if (ch === "huawei") return setJsonResponse(response, 200, await pollHuaweiQr(state, gid));
                if (ch === "honor_sdk") return setJsonResponse(response, 200, await pollHonorQr(state, gid, q.confirm === "1"));
                if (ch === "myapp") return setJsonResponse(response, 200, await pollMyAppQr(state, gid));
                if (ch === "myapp_qq") return setJsonResponse(response, 200, await pollMyAppQqQr(state, gid));
                if (ch === "nearme_vivo") return setJsonResponse(response, 200, await pollVivoQr(state, gid));
                if (ch === "oppo") return setJsonResponse(response, 200, await pollOppoQr(state, gid));
                return setJsonResponse(response, 400, { status: "error", msg: "unsupported_qr_channel" });
            } catch (err) {
                return setJsonResponse(response, 200, { status: "error", msg: formatErr(err) });
            }
        }
        if (pathStr === "/api/uc/recheck_poll") {
            try {
                const pr = isPlainObject(state.pendingUcRecheck) ? state.pendingUcRecheck : null;
                const reqRid = String(q.rid || "");
                if (pr && pr.authCode && (!reqRid || !pr.rid || pr.rid === reqRid) && Date.now() - Number(pr.createdAt || 0) < 900000) {
                    const ac = String(pr.authCode);
                    state.pendingUcRecheck = null;
                    saveState(state);
                    return setJsonResponse(response, 200, { ok: true, done: true, authCode: ac });
                }
                return setJsonResponse(response, 200, { ok: true, done: false });
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/uc/send_sms") {
            try {
                const body = JSON.parse(reqBody || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return setJsonResponse(response, 200, await ucSendSms(state, targetGid, body.mobile, body.countryCode, body.authCode));
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/uc/login") {
            try {
                const body = JSON.parse(reqBody || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return setJsonResponse(response, 200, await ucLoginBySms(state, targetGid, body.mobile, body.smsCode, body.countryCode, body.authCode));
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/m233/captcha/create") {
            try {
                const body = JSON.parse(reqBody || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return setJsonResponse(response, 200, await m233CaptchaCreate(state, targetGid));
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/m233/captcha/verify") {
            try {
                const body = JSON.parse(reqBody || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return setJsonResponse(response, 200, await m233CaptchaVerify(state, targetGid, body.token, body.x));
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/m233/send_sms") {
            try {
                const body = JSON.parse(reqBody || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return setJsonResponse(response, 200, await m233AppSendSms(state, targetGid, body.mobile, body.verificationToken));
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/m233/login") {
            try {
                const body = JSON.parse(reqBody || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return setJsonResponse(response, 200, await m233AppLoginBySms(state, targetGid, body.mobile, body.smsCode));
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }

        if (pathStr === "/api/douyin/send_sms") {
            try {
                const body = JSON.parse(reqBody || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return setJsonResponse(response, 200, await douyinSendSms(state, targetGid, body.mobile));
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/douyin/login") {
            try {
                const body = JSON.parse(reqBody || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return setJsonResponse(response, 200, await douyinLoginBySms(state, targetGid, body.mobile, body.smsCode, body.ticket, body.relationId));
            } catch (err) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
            }
        }
        if (pathStr === "/api/device_spoof") {
            const mode = normalizeDeviceSpoofMode(q.mode || q.on || "");
            state.deviceSpoof = mode;
            saveState(state);
            return setJsonResponse(response, 200, { ok: true, deviceSpoof: mode });
        }
        if (pathStr === "/api/cache/clear") {
            try {
                return setJsonResponse(response, 200, clearWebCacheData(state));
            } catch (errC) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(errC) });
            }
        }
        if (pathStr === "/api/update/check" || pathStr === "/api/update/dismiss" || pathStr === "/api/update/confirm_cfg" || pathStr === "/api/update/changelog") {
            try {
                const subUpd = pathStr.slice("/api/update/".length);
                let updOuterTo = null;
                const ur = await Promise.race([handleUpdateApi(state, subUpd, q), new Promise(function(resolveUpd){ updOuterTo = setTimeout(async function(){ try { const stFb = await loadState(); const cm = stFb && stFb.updateCheckCache && stFb.updateCheckCache.manifest ? stFb.updateCheckCache.manifest : null; resolveUpd(Object.assign({ ok: true, remoteOk: false, fromCache: Boolean(cm), timeoutFallback: true, cacheHit: false, checkedAt: Number(stFb && stFb.updateCheckCache && stFb.updateCheckCache.at || 0) }, computeUpdateNotice(cm, stFb || state || {}))); } catch (eFb) { resolveUpd({ ok: false, error: String(eFb && eFb.message || eFb) }); } }, 5000); })])
                if (updOuterTo) clearTimeout(updOuterTo);
                return setJsonResponse(response, 200, ur);
            } catch (errU) {
                return setJsonResponse(response, 200, { ok: false, error: formatErr(errU) });
            }
        }

        return setHtmlResponse(response, 404, "<h3>Not Found</h3>");
    }

    // ── Two-Stage Router (ProxyPin onRequest / onResponse) ───

    async function handleOnRequest(context, request) {
        _activeContext = context || null;
        try {
            const url = getReqUrl(request);

            const ucRecheckMatch = UC_RECHECK_CB_RE.exec(url) || UC_RECHECK_CB_LOCAL_RE.exec(url);
            if (ucRecheckMatch) {
                const q = parseQuery(ucRecheckMatch[1] || "");
                const ac = String(q.auth_code || q.authCode || q.token || q.st || q.code || "").trim();
                if (ac) {
                    const state = await loadState();
                    const pr = isPlainObject(state.pendingUcRecheck) ? state.pendingUcRecheck : null;
                    state.pendingUcRecheck = Object.assign(pr || {}, {
                        authCode: ac,
                        createdAt: Date.now(),
                    });
                    saveState(state);
                    log("uc recheck_cb", "mikasa codeLen=" + ac.length);
                }
                return null;
            }

            if (PANEL_RE.test(url)) {
                if (String(request.method || "").toUpperCase() === "POST") {
                    setCtxSlot(context, "panelReqBody", readReqBodyText(request));
                    return setJsonRequestBody(request, "{}");
                }
                return request;
            }

            if (OPPO_BRIDGE_RE.test(url)) {
                if (String(request.method || "").toUpperCase() === "POST") {
                    setCtxSlot(context, "oppoBridgeBody", readReqBodyText(request));
                    return setJsonRequestBody(request, "{}");
                }
                return request;
            }

            if (OPPO_WEB_RE.test(url)) {
                const state = await loadState();
                if (isOppoWebActive(state, url) && !OPPO_STATIC_RE.test(url)) {
                    if (!isPlainObject(request.headers)) request.headers = {};
                    for (const k of Object.keys(request.headers)) {
                        if (/^(?:user-agent|if-none-match|if-modified-since)$/i.test(k)) {
                            delete request.headers[k];
                        }
                    }
                    request.headers["User-Agent"] = CHANNEL_COMMON.oppo.webviewUa;
                }
                return request;
            }

            if (VIVO_CB_RE.test(url)) {
                            try {
                                const vivoCk = getHeader(request && request.headers, "Cookie") || "";
                                if (vivoCk) {
                                    setCtxSlot(context, "vivoCbCookie", vivoCk);
                                    try { globalThis.__vivoLastCb = { ck: String(vivoCk), ts: Date.now() }; } catch (_) {}
                                    const stV = await loadState();
                                    if (isPlainObject(stV.pendingVivoWeb)) { stV.pendingVivoWeb.cookies = String(vivoCk); stV.pendingVivoWeb.ckTs = Date.now(); saveState(stV); }
                                }
                            } catch (_) {}
                        }
            
                        if (MPAY_CREATE_LOGIN_RE.test(url)) return handleMpayCreateLoginRequest(request);
            if (MPAY_EXCHANGE_TOKEN_RE.test(url)) return await handleMpayExchangeTokenRequest(context || {}, request);

            const mpayUsersMatch = MPAY_USERS_API_RE.exec(url);
            if (mpayUsersMatch) {
                return await handleMpayUsersApiRequest(context || {}, request, mpayUsersMatch[1] || "", mpayUsersMatch[2] || "");
            }

            const sauthMatch = SAUTH_RE.exec(url);
            if (sauthMatch) return await handleUniSauthRequest(context || {}, request, sauthMatch);

            return request;
        } finally {
            await flushStateFile();
            _activeContext = null;
        }
    }

    async function handleOnResponse(context, request, response) {
        _activeContext = context || null;
        try {
            const url = getReqUrl(request);

            const panelMatch = PANEL_RE.exec(url);
            if (panelMatch) {
                return await handlePanel(context || {}, request, response, panelMatch[1] || "", panelMatch[2] || "");
            }

            const m4399Match = M4399_CB_RE.exec(url);
            if (m4399Match) return await handle4399CallbackResponse(m4399Match[1] || "", response);

            const vivoMatch = VIVO_CB_RE.exec(url);
            if (vivoMatch) return await handleVivoCallbackResponse(vivoMatch[1] || "", request, response);

            const oppoBridgeMatch = OPPO_BRIDGE_RE.exec(url);
            if (oppoBridgeMatch) return await handleOppoBridgeResponse(context || {}, request, response, oppoBridgeMatch[1] || "");

            if (OPPO_WEB_RE.test(url)) return await handleOppoWebResponse(url, response);

            if (KUAISHOU_OAUTH_RE.test(url)) return await handleKuaishouOauthResponse(response);

            const mpayLmMatch = MPAY_LOGIN_METHODS_RE.exec(url);
            if (mpayLmMatch) return await handleMpayLoginMethodsResponse(mpayLmMatch[1] || "", response);

            const mpayCfgMatch = MPAY_CONFIG_RE.exec(url);
            if (mpayCfgMatch) return await handleMpayConfigResponse(mpayCfgMatch[1] || "", response);

            if (MPAY_CREATE_LOGIN_RE.test(url)) return await handleMpayCreateLoginResponse(request, response);
            if (MPAY_QUERY_RE.test(url)) return await handleMpayQrQueryResponse(request, response);
            if (MPAY_EXCHANGE_TOKEN_RE.test(url)) return await handleMpayExchangeTokenResponse(context || {}, request, response);

            if (MPAY_USERS_API_RE.test(url)) return await handleMpayUsersApiResponse(context || {}, response);

            const mpayGameUserMatch = MPAY_GAME_USER_RE.exec(url);
            if (mpayGameUserMatch) return await handleMpayGameUserResponse(mpayGameUserMatch[1] || "", mpayGameUserMatch[2] || "", mpayGameUserMatch[3] || "", response);

            const sauthMatch = SAUTH_RE.exec(url);
            if (sauthMatch) return await handleUniSauthResponse(context || {}, response, sauthMatch);

            return response;
        } finally {
            await flushStateFile();
            _activeContext = null;
        }
    }

    
    // ===== 二改扩展模块（国密 / 伪装 / 抖音 / 更新与清缓存） =====
const DEVICE_SPOOF_PROFILES = {
        mi15: {
            id: "mi15", label: "小米 15",
            brand: "Xiaomi", manufacturer: "Xiaomi",
            model: "Xiaomi 15", modelCode: "24129PN74C",
            device: "dada", product: "dada", board: "sun", hardware: "qcom",
            androidVersion: "15", sdkInt: 35, buildId: "AQ3A.250101.001",
            width: 1200, height: 2670, density: 3,
            romVersion: "HyperOS 2.0.101.0.VOCCNXM",
            ua: "Mozilla/5.0 (Linux; Android 15; Xiaomi 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
        },
        mi18: {
            id: "mi18", label: "小米 18",
            brand: "Xiaomi", manufacturer: "Xiaomi",
            model: "Xiaomi 18", modelCode: "26128PN74C",
            device: "dada2", product: "dada2", board: "sun2", hardware: "qcom",
            androidVersion: "17", sdkInt: 37, buildId: "CP2A.260801.001",
            width: 1200, height: 2670, density: 3,
            romVersion: "HyperOS 4.0.101.0.VOCCNXM",
            ua: "Mozilla/5.0 (Linux; Android 17; Xiaomi 18) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
        },
    };
    const DOUYIN_MPay_PKG = {
        ma75: "com.netease.sky",
        g66: "com.netease.mrzh",
        h55: "com.netease.dwrg",
        g37: "com.netease.onmyoji",
        u5: "com.netease.party",
        ma78: "com.netease.pes",
    };
    const QQ_UA_SM_KEY_PARTS = ["nt-sm4-7c2e", "b9a4-5d10", "Qm#2pL8x"];
    const SM3_IV = [0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600, 0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e];
    const SM4_CK = [0x00070e15, 0x1c232a31, 0x383f464d, 0x545b6269, 0x70777e85, 0x8c939aa1, 0xa8afb6bd, 0xc4cbd2d9, 0xe0e7eef5, 0xfc030a11, 0x181f262d, 0x343b4249, 0x50575e65, 0x6c737a81, 0x888f969d, 0xa4abb2b9, 0xc0c7ced5, 0xdce3eaf1, 0xf8ff060d, 0x141b2229, 0x30373e45, 0x4c535a61, 0x686f767d, 0x848b9299, 0xa0a7aeb5, 0xbcc3cad1, 0xd8dfe6ed, 0xf4fb0209, 0x10171e25, 0x2c333a41, 0x484f565d, 0x646b7279];
    const SM4_FK = [0xa3b1bac6, 0x56aa3350, 0x677d9197, 0xb27022dc];
    const SM4_SBOX = [
        0xd6,0x90,0xe9,0xfe,0xcc,0xe1,0x3d,0xb7,0x16,0xb6,0x14,0xc2,0x28,0xfb,0x2c,0x05,
        0x2b,0x67,0x9a,0x76,0x2a,0xbe,0x04,0xc3,0xaa,0x44,0x13,0x26,0x49,0x86,0x06,0x99,
        0x9c,0x42,0x50,0xf4,0x91,0xef,0x98,0x7a,0x33,0x54,0x0b,0x43,0xed,0xcf,0xac,0x62,
        0xe4,0xb3,0x1c,0xa9,0xc9,0x08,0xe8,0x95,0x80,0xdf,0x94,0xfa,0x75,0x8f,0x3f,0xa6,
        0x47,0x07,0xa7,0xfc,0xf3,0x73,0x17,0xba,0x83,0x59,0x3c,0x19,0xe6,0x85,0x4f,0xa8,
        0x68,0x6b,0x81,0xb2,0x71,0x64,0xda,0x8b,0xf8,0xeb,0x0f,0x4b,0x70,0x56,0x9d,0x35,
        0x1e,0x24,0x0e,0x5e,0x63,0x58,0xd1,0xa2,0x25,0x22,0x7c,0x3b,0x01,0x21,0x78,0x87,
        0xd4,0x00,0x46,0x57,0x9f,0xd3,0x27,0x52,0x4c,0x36,0x02,0xe7,0xa0,0xc4,0xc8,0x9e,
        0xea,0xbf,0x8a,0xd2,0x40,0xc7,0x38,0xb5,0xa3,0xf7,0xf2,0xce,0xf9,0x61,0x15,0xa1,
        0xe0,0xae,0x5d,0xa4,0x9b,0x34,0x1a,0x55,0xad,0x93,0x32,0x30,0xf5,0x8c,0xb1,0xe3,
        0x1d,0xf6,0xe2,0x2e,0x82,0x66,0xca,0x60,0xc0,0x29,0x23,0xab,0x0d,0x53,0x4e,0x6f,
        0xd5,0xdb,0x37,0x45,0xde,0xfd,0x8e,0x2f,0x03,0xff,0x6a,0x72,0x6d,0x6c,0x5b,0x51,
        0x8d,0x1b,0xaf,0x92,0xbb,0xdd,0xbc,0x7f,0x11,0xd9,0x5c,0x41,0x1f,0x10,0x5a,0xd8,
        0x0a,0xc1,0x31,0x88,0xa5,0xcd,0x7b,0xbd,0x2d,0x74,0xd0,0x12,0xb8,0xe5,0xb4,0xb0,
        0x89,0x69,0x97,0x4a,0x0c,0x96,0x77,0x7e,0x65,0xb9,0xf1,0x09,0xc5,0x6e,0xc6,0x84,
        0x18,0xf0,0x7d,0xec,0x3a,0xdc,0x4d,0x20,0x79,0xee,0x5f,0x3e,0xd7,0xcb,0x39,0x48,
    ];
    const OUR_PLATFORM_ID = "proxypin";
    const SCRIPT_TAG = "QQ-1360";
    const SCRIPT_PREFIX = "QQ";
    const RELEASE_CONFIG_REQUIRED = false;
    const NAS_REMOTE_UPDATE_URL = "https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js";
    const GITHUB_FALLBACK_SCRIPT_URL = "https://raw.githubusercontent.com/Lunaoc123/netease-android/main/proxypin/netease-ios-all-channels.js";
    const SCRIPT_DOWNLOAD_URL = "https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.js";
    const CONFIG_DOWNLOAD_URL = "https://luna.2609026.xyz/netease/proxypin/netease-ios-all-channels.json";
    const REMOTE_MANIFEST_RAW_URL = "https://raw.githubusercontent.com/Lunaoc123/netease-android/main/version.json";
    const REMOTE_MANIFEST_API_URL = "https://api.github.com/repos/Lunaoc123/netease-android/contents/version.json?ref=main";
    const SCRIPT_CHANGELOG = [
  {
    "version": "1360",
    "date": "2027-01-02",
    "configRequired": false,
    "items": [
      "修复部分线路较慢时漏掉新版本、提前报旧版本的问题",
      "清理缓存后不再被旧检查回填，旧存档也不会盖掉新结果",
      "断网与缓存命中不再误报远端最新，检查失败只查一轮",
      "网页缓存清理范围更精确，清理失败与部分成功如实提示",
      "补回 1347～1357 各版本独立更新日志，记录完整可查",
      "本次只更新脚本，1354起不用重导配置文件"
    ]
  },
  {
    "version": "1359",
    "date": "2027-01-02",
    "configRequired": false,
    "items": [
      "修复部分线路较慢时漏掉新版本的问题",
      "修复断网或超时时误报已是最新版本",
      "修复更新日志读取失败一直卡住不显示",
      "修复备注弹窗误关闭并防止重复保存",
      "网页缓存清理范围更准结果提示更真实",
      "本次只更新脚本，1354起不用重导配置"
    ]
  },
  {
    "version": "1358",
    "date": "2027-01-02",
    "configRequired": false,
    "items": [
      "检查更新多线路同时测速取最新，告别转圈和网络异常报错",
      "合入作者九游二次安全验证与扫码续期，修复验证回跳卡死",
      "修复华为荣耀扫码超时中断，优化已存账号下拉与备注保活",
      "恢复各端网页标题后缀，网页登录按钮与扫码登录同款",
      "去掉 OPPO 页面的参考来源小字，面板界面更干净清爽",
      "本次只更新脚本，1354起不用重导配置，更早版本建议补导一次"
    ]
  },
  {
    "version": "1357",
    "date": "2027-01-02",
    "configRequired": false,
    "items": [
      "QX、SR、Loon 面板统一升级液态玻璃效果",
      "三端顶部徽章统一并补齐已连接状态显示",
      "三端恢复三列反馈卡片并移除多余订阅卡片",
      "优化手机和平板横竖屏及深色模式显示效果",
      "本次只更新脚本，面板点同步脚本即可生效，不用重导配置"
    ]
  },
  {
    "version": "1356",
    "date": "2027-01-01",
    "configRequired": false,
    "items": [
      "检查更新新增国内高速镜像源，查询新版本更快更稳",
      "GitHub 直链被运营商 DNS 污染时自动走镜像兜底查询",
      "镜像缓存旧版本不会盖过新结果，始终以最新版本为准",
      "本次只更新脚本，面板点同步脚本即可生效，不用重导配置"
    ]
  },
  {
    "version": "1355",
    "date": "2027-01-01",
    "configRequired": false,
    "items": [
      "修复九游安全验证完成后回不去、提示找不到网页",
      "修复验证跳转网址被国内运营商拦截或跳广告页",
      "检查更新优先走自家更新源，慢网络下不再轻易超时",
      "遇到线路污染或异常返回会自动跳过，不卡着干等",
      "多线路改为同时检测取最优结果，五秒内给出结论",
      "本次只更新脚本，面板点同步脚本即可生效，不用重导配置"
    ]
  },
  {
    "version": "1354",
    "date": "2027-01-01",
    "configRequired": true,
    "items": [
      "九游短信登录触发风控时，自动弹出官方安全验证页",
      "验证通过后自动接着发短信或登录，不用手动重来",
      "修复扫码缓存偶发提前失效或被误清理的问题",
      "扫码凭证失效时会先自动续期重试，尽量不让你重扫",
      "明日之后九游渠道补齐安卓平台标识，进服更稳",
      "本次新增九游验证拦截规则，请点通知重新导入配置"
    ]
  },
  {
    "version": "1353",
    "date": "2026-12-31",
    "configRequired": false,
    "items": [
      "去掉重复的验活按钮，只保留右上角原版刷新按钮",
      "下拉选号不顶当前号，点启用才会切换登录账号",
      "已存账号换回原版下拉框样式，保留液态玻璃质感",
      "备注功能照旧保留，填好的备注直接显示在下拉框里",
      "保活验活和批量保活继续保留，选中旧号也不会顶号",
      "本次只更新脚本，面板点同步脚本即可生效，不用重导配置"
    ]
  },
  {
    "version": "1352",
    "date": "2026-12-31",
    "configRequired": false,
    "items": [
      "已存账号换回原版下拉框样式，看着跟原来一样清爽",
      "保留液态玻璃质感，去掉之前占地方的账号大卡片",
      "备注功能还在，填好的备注直接显示在下拉框里",
      "保活验活保留，选中旧号验活不会顶掉当前用的号",
      "批量保活检查继续保留，点启用才切号防误触",
      "本次只更新脚本，面板点同步脚本即可生效，不用重导配置"
    ]
  },
  {
    "version": "1351",
    "date": "2026-12-31",
    "configRequired": false,
    "items": [
      "已存账号可以写备注了，大号小号一眼就能分清",
      "每个已存账号独立按钮，启用、备注、验活、删除互不干扰",
      "删除账号前需连点两次确认，避免手滑误删辛苦存的号",
      "检查某个旧号是否过期不会顶掉当前正在用的账号",
      "新增检查全部状态，逐个排查本渠道账号只标记不删号",
      "本次只更新脚本，面板点同步脚本即可生效，不用重导配置"
    ]
  },
  {
    "version": "1350",
    "date": "2026-12-31",
    "configRequired": true,
    "items": [
      "修复华为扫码登录等待一会儿就报超时错误、自动中断的问题",
      "合入作者新版，修复荣耀扫码偶发卡死与九游风控提示",
      "新增第三方扫码记住账号和自动续期，扫码后不用反复扫",
      "修复 VIVO 网页登录授权后回不到面板或提示登录成功却进不去",
      "明日之后新增九游渠道入口并更新 VIVO 适配，OPPO 保持不变",
      "本次拦截规则有更新，请重新下载并导入配置文件"
    ]
  },
  {
    "version": "1349",
    "date": "2026-12-31",
    "configRequired": false,
    "items": [
      "修复检查更新一直提示网络异常的问题",
      "更新结果不再死等本地文件写入，避免被卡住",
      "查更新不再重复读取账号存档，响应更快更稳",
      "保留多源加速与防连点，五秒内必有明确结果",
      "本次直接点同步脚本即可升级，不用重导配置"
    ]
  },
  {
    "version": "1348",
    "date": "2026-12-31",
    "configRequired": false,
    "items": [
      "修复部分手机点检查更新提示网络异常的问题",
      "检查更新等待时间大幅缩短，慢网络下快速返回结果",
      "重复点击或后台重试只跑一组请求，不再堆积卡死",
      "改回脚本原生请求通道，兼顾兼容性与多源加速",
      "本次直接点同步脚本即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1347",
    "date": "2026-12-31",
    "configRequired": false,
    "items": [
      "修复部分用户检查更新拉不到远端版本的问题",
      "检查更新改读轻量版本清单，不再下载整份大脚本",
      "超时后自动断开未完成请求，避免堆积卡死需重启",
      "移除已限流失效源并加入加速源，多源取最新结果",
      "本次直接点同步脚本即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1346",
    "date": "2026-12-30",
    "configRequired": false,
    "items": [
      "修复 vivo 登录后拉不到小号、报错显示英文乱码的问题",
      "对齐 vivo 官方加密传输与回包解密方式，小号列表正常拉取",
      "修复切换 vivo 小号未成功却提示已切换、令牌没更新的问题",
      "拉不到小号时直接显示真实原因，方便看清该重登还是重试",
      "本次直接点同步脚本即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1345",
    "date": "2026-12-30",
    "configRequired": false,
    "items": [
      "合入作者最新修复，华为和荣耀扫码不再容易超时中断",
      "扫码成功后切到后台再回来，不会再把登录状态弄丢",
      "补齐已扫码和二维码过期提示，荣耀授权按钮会保留",
      "OPPO 扫码修复和简约弹窗保持原样，其他渠道没改动",
      "本次直接点同步脚本即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1344",
    "date": "2026-12-30",
    "configRequired": false,
    "items": [
      "修复 OPPO 扫码显示成功、进游戏却进官服的问题",
      "扫码登录改为直接申请当前游戏的渠道凭证，贴合官方方式",
      "没拿到有效游戏角色前不再假报成功，失败会明确提示重扫",
      "渠道登录失效时不再自动退回官服，会提醒回面板重新登录",
      "扫码弹窗和原来的扫码验证流程不变，直接同步脚本即可"
    ]
  },
  {
    "version": "1343",
    "date": "2026-12-30",
    "configRequired": false,
    "items": [
      "修复 OPPO 扫码登录提示 code=200052 报错、登不上的问题",
      "登录方式恢复为稳定好用的 1341 版本，需要滑块时直接滑动验证",
      "OPPO 扫码弹窗改成简约清爽的样式，只改这个弹窗，主面板外观不变",
      "扫完二维码后二维码立即消失，收短信验证码再切回来也不会被打断",
      "脚本体积更小，加载和同步更快",
      "本次直接点「同步脚本」即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1341",
    "date": "2026-12-30",
    "configRequired": false,
    "items": [
      "修复 OPPO 扫码确认后一直转圈、卡在自动重试的问题",
      "需要滑块验证时会自动弹出滑块，验证不过可马上重新滑",
      "支持 OPPO 官方二次安全验证，切去收短信再切回不会中断",
      "修复部分账号验证通过后提示登录失败（code=100007）的问题",
      "本次直接点「同步脚本」即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1340",
    "date": "2026-12-30",
    "configRequired": false,
    "items": [
      "更新华为、荣耀扫码登录，准确区分「已扫码」和「二维码已过期」",
      "修复登录成功提示一闪而过的问题，提示保留更久更清楚",
      "切回页面不再打断华为、荣耀正在进行的查询（直接同步脚本即可）"
    ]
  },
  {
    "version": "1339",
    "date": "2026-12-29",
    "configRequired": false,
    "items": [
      "右上角「抖音群」按钮改回作者的「哔哩哔哩 ↗」，直达作者 B 站主页",
      "自有 GitHub、「魔改版 封面版」徽章和下方抖音交流群按钮保持原样",
      "本次直接点「同步脚本」即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1338",
    "date": "2026-12-29",
    "configRequired": false,
    "items": [
      "底部删掉多余的说明文字，面板看起来更干净",
      "底部加回小字原作者 GitHub 链接，方便找到原作者项目",
      "本次直接点「同步脚本」即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1337",
    "date": "2026-12-29",
    "configRequired": false,
    "items": [
      "修复「检查更新」时切换游戏或渠道，面板内容被旧结果覆盖的问题",
      "点「忽略更新」后，不会再反复弹出已忽略的更新提醒",
      "保留液态玻璃面板外观和全部 OPPO、vivo 扫码修复",
      "本次直接点「同步脚本」即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1336",
    "date": "2026-12-29",
    "configRequired": false,
    "items": [
      "修复 OPPO、vivo 扫码登录容易卡住、报错中断或反复重扫的问题",
      "网络波动会自动重试，中途失败可接着完成登录，不用重扫",
      "切去手机设置扫码再切回面板，会自动继续查询扫码结果",
      "保留液态玻璃外观、设备伪装和国密安全保护",
      "本次直接点「同步脚本」即可升级，不用重新导入配置文件"
    ]
  },
  {
    "version": "1335",
    "date": "2026-12-28",
    "configRequired": false,
    "items": [
      "恢复 QQ-1333 液态玻璃面板外观与结构（含问题反馈交流群卡、内嵌设备伪装三按钮、游戏登录诊断卡、封面版徽章、三端远程更新订阅卡），保留作者 v2.1.4 完整未改动的 OPPO/vivo 原版二维码与协议。",
      "重要更新弹窗下方红色按钮改为直接下载当前端最新 .js 脚本附件（走 NAS 强制附件下载，不再打开文本网页），顶部更新横幅按钮同步改为直接下载 JS。",
      "保留国密 SM3/SM4、小米设备伪装、抖音渠道、验活小圆钮、清除网页缓存、更新日志，并补齐荣耀授权确认、233乐园滑块验证与九游小号下拉切换。"
    ]
  },
  {
    "version": "1334",
    "date": "2026-12-28",
    "configRequired": true,
    "items": [
      "升级到作者原版 v2.1.4，OPPO、vivo 恢复官方完整扫码登录",
      "新增九游免短信切小号、233乐园滑块登录、账号在线验活和荣耀授权确认",
      "保留液态玻璃界面、设备伪装和「清除网页缓存」按钮",
      "本次拦截规则有更新，请点「重新获取配置文件」下载并重新导入配置"
    ]
  },
  {
    "version": "1333",
    "date": "2026-12-28",
    "configRequired": false,
    "items": [
      "新增面板底部「清除网页缓存」按钮，一键清理缓存",
      "只清缓存，已保存的账号、登录状态和设置全部保留"
    ]
  },
  {
    "version": "1331",
    "date": "2026-12-28",
    "configRequired": false,
    "items": [
      "恢复账号验活小圆钮、面板内「更新日志」和重要更新提醒",
      "接入自有 NAS 和 GitHub 远程更新通道，更新更稳定"
    ]
  }
];

    function applyDeviceSpoofToPayload(payload, state, gameId) {
        const profile = getDeviceSpoofProfile(state);
        if (!profile || !isPlainObject(payload)) return null;
        const ids = ensureSpoofDeviceIds(state, gameId, profile);
        const keepIds = {};
        for (const dk of ["udid", "sdk_udid", "deviceid", "device_id", "deviceId"]) {
            if (Object.prototype.hasOwnProperty.call(payload, dk) && payload[dk] !== undefined && payload[dk] !== null && payload[dk] !== "") keepIds[dk] = payload[dk];
        }
        applySpoofFields(payload, profile, ids, false);
        if (isPlainObject(payload.aim_info)) {
            applySpoofFields(payload.aim_info, profile, ids, true);
        } else if (typeof payload.aim_info === "string" && payload.aim_info) {
            let aimObj = null, encoded = false, b64 = false;
            try { aimObj = JSON.parse(payload.aim_info); } catch (_) {}
            if (!isPlainObject(aimObj)) {
                try {
                    const dec = decodeURIComponent(payload.aim_info);
                    if (dec.trim().charAt(0) === "{") { aimObj = JSON.parse(dec); encoded = true; }
                } catch (_) {}
            }
            if (!isPlainObject(aimObj) && /^[A-Za-z0-9+/]{20,}={0,2}$/.test(payload.aim_info)) {
                try {
                    const dec = base64DecodeUtf8(payload.aim_info);
                    if (dec.trim().charAt(0) === "{") { aimObj = JSON.parse(dec); b64 = true; }
                } catch (_) {}
            }
            if (isPlainObject(aimObj)) {
                applySpoofFields(aimObj, profile, ids, true);
                const aimJson = JSON.stringify(aimObj);
                payload.aim_info = b64 ? base64EncodeUtf8(aimJson) : (encoded ? encodeURIComponent(aimJson) : aimJson);
            }
        }
        applySpoofDeep(payload, profile, ids, 0, new WeakSet());
        for (const dk of Object.keys(keepIds)) payload[dk] = keepIds[dk];
        if (typeof payload.sdklog === "string") payload.sdklog = sanitizeSpoofText(payload.sdklog, profile);
        if (typeof payload.sdk_log === "string") payload.sdk_log = sanitizeSpoofText(payload.sdk_log, profile);
        if (!Object.prototype.hasOwnProperty.call(payload, "os_version") && !Object.prototype.hasOwnProperty.call(payload, "android_version")) {
            payload.os_version = profile.androidVersion;
        }
        return profile;
    }

    function applyDeviceSpoofUserAgent(headers, profile, ids) {
        if (!isPlainObject(headers) || !profile) return;
        const safeIds = ids || { udid: "", deviceid: "", oaid: "", vaid: "", imei: "", mac: "", serial: "" };
        const k = findHeaderKey(headers, "User-Agent");
        if (k) headers[k] = profile.ua;
        else headers["User-Agent"] = profile.ua;
        for (const hn of ["Sec-CH-UA-Platform", "sec-ch-ua-platform"]) {
            const hk = findHeaderKey(headers, hn);
            if (hk) headers[hk] = '"Android"';
        }
        const hm = findHeaderKey(headers, "Sec-CH-UA-Model");
        if (hm) headers[hm] = '"' + profile.model + '"';
        for (const k2 of Object.keys(headers)) {
            const low = k2.toLowerCase();
            if (low === "content-length" || low === "x-client-sign" || low === "x-gas-timestamp" || low === "x-gas-nonce" || low === "host" || low === "authorization") continue;
            let v = headers[k2];
            if (typeof v !== "string") continue;
            if (low === "x-device-model" || low === "x-phone-model") { headers[k2] = profile.model; continue; }
            if (low === "x-device-brand") { headers[k2] = profile.brand; continue; }
            const trimmed = v.trim();
            if ((trimmed.charAt(0) === "{" && trimmed.charAt(trimmed.length - 1) === "}") || (trimmed.charAt(0) === "[" && trimmed.charAt(trimmed.length - 1) === "]")) {
                try {
                    const j = JSON.parse(v);
                    applySpoofDeep(j, profile, safeIds, 0, new WeakSet());
                    headers[k2] = JSON.stringify(j);
                    continue;
                } catch (_) {}
            }
            headers[k2] = sanitizeSpoofText(v, profile);
        }
    }

    function applySpoofDeep(obj, profile, ids, depth, seen) {
        if (!obj || typeof obj !== "object" || depth > 6) return obj;
        if (seen.has(obj)) return obj;
        seen.add(obj);
        if (Array.isArray(obj)) {
            for (let i = 0; i < obj.length; i++) {
                if (obj[i] && typeof obj[i] === "object") applySpoofDeep(obj[i], profile, ids, depth + 1, seen);
                else if (typeof obj[i] === "string") obj[i] = sanitizeSpoofValue(obj[i], profile, ids, depth + 1, seen);
            }
            return obj;
        }
        if (isPlainObject(obj)) applySpoofFields(obj, profile, ids, false);
        const skip = { aim_info: 1, hostid: 1, sessionid: 1, sdkuid: 1, username: 1, sdk_version: 1, sign: 1, signature: 1, session: 1, token: 1, atk: 1, openid: 1, access_key: 1 };
        for (const k of Object.keys(obj)) {
            if (skip[k] || k === "aim_info") continue;
            const v = obj[k];
            if (v && typeof v === "object") {
                if (!isPlainObject(v) && !Array.isArray(v)) continue;
                applySpoofDeep(v, profile, ids, depth + 1, seen);
            } else if (typeof v === "string") {
                obj[k] = sanitizeSpoofValue(v, profile, ids, depth + 1, seen);
            }
        }
        return obj;
    }

    function applySpoofFields(obj, profile, ids, force) {
        if (!isPlainObject(obj)) return obj;
        const setExisting = (keys, value) => {
            for (const k of keys) {
                if (Object.prototype.hasOwnProperty.call(obj, k)) obj[k] = value;
            }
        };
        setExisting(["brand", "deviceBrand", "device_brand", "deviceManufacturer", "device_manufacturer", "devicevendor", "brandName", "brand_name"], profile.brand);
        setExisting(["manufacturer"], profile.manufacturer);
        setExisting(["model", "deviceModel", "device_model", "phoneType", "phone_type", "phoneModel", "phone_model", "devicemodel", "marketName", "market_name", "modelName", "model_name"], profile.model);
        setExisting(["androidVersion", "android_version", "osVersion", "os_version", "osversion", "systemVersion"], profile.androidVersion);
        setExisting(["os", "osType", "os_type", "os_name", "osName"], "android");
        setExisting(["sdkInt", "sdk_int", "apiLevel", "api_level", "osVersionCode"], profile.sdkInt);
        setExisting(["buildId", "build_id", "romBuildDisplay"], profile.buildId);
        setExisting(["product", "deviceProduct", "device_product"], profile.product);
        setExisting(["device", "deviceName", "device_name", "codename"], profile.device);
        setExisting(["board"], profile.board);
        setExisting(["hardware"], profile.hardware);
        for (const dk of ["deviceType", "device_type"]) {
            if (Object.prototype.hasOwnProperty.call(obj, dk) && /iphone|ipad|ipod|apple|ios/i.test(String(obj[dk] || ""))) obj[dk] = "phone";
        }
        setExisting(["udid", "sdk_udid", "android_id", "androidId"], ids.udid);
        setExisting(["deviceid", "device_id", "deviceId"], ids.deviceid);
        setExisting(["oaid"], ids.oaid);
        setExisting(["vaid"], ids.vaid);
        setExisting(["imei"], ids.imei);
        setExisting(["mac"], ids.mac);
        setExisting(["serial", "serialNum"], ids.serial);
        setExisting(["width", "wd", "displayWidth", "screenWidth"], profile.width);
        setExisting(["height", "ht", "displayHeight", "screenHeight"], profile.height);
        setExisting(["density", "dpi"], profile.density);
        if (force) {
            obj.brand = profile.brand;
            obj.manufacturer = profile.manufacturer;
            obj.model = profile.model;
            obj.os = "android";
            obj.osType = "android";
            obj.platform = "ad";
            obj.os_version = profile.androidVersion;
            obj.android_version = profile.androidVersion;
            obj.sdkInt = profile.sdkInt;
            obj.buildId = profile.buildId;
            obj.deviceid = ids.deviceid;
            obj.udid = ids.udid;
            obj.sdk_udid = ids.udid;
            obj.mac = ids.mac;
            obj.imei = ids.imei;
            obj.oaid = ids.oaid;
            obj.vaid = ids.vaid;
            obj.resolution = profile.width + "*" + profile.height;
            obj.density = String(profile.density);
            obj.product = profile.product;
            obj.device = profile.device;
            obj.board = profile.board;
            obj.hardware = profile.hardware;
        }
        return obj;
    }

    function clearWebCacheData(state) {
    const cleared = [];
    const G = (typeof globalThis !== "undefined" ? globalThis : null) || {};
    let prevClearAt = Number(state && state.cacheClearedAt) || 0;
    try { if (typeof __loadStateRaw === "function") { const l0 = __loadStateRaw(); if (l0 && Number(l0.cacheClearedAt) > prevClearAt) prevClearAt = Number(l0.cacheClearedAt); } } catch (_) {}
    const newClearAt = Math.max(Date.now(), prevClearAt + 1);
    state.cacheClearedAt = newClearAt;
    try {
        const nextGen = Math.max(Number(G.__npUpdCacheGen || 0) || 0, newClearAt) + 1;
        G.__npUpdCacheGen = nextGen;
        G.__npUpdLastDone = null;
        G.__npUpdInflightP = null;
        G.__npUpdInflightGen = -1;
    } catch (_) {}
    if (state.updateCheckCache) {
        state.updateCheckCache = null;
        cleared.push("update_cache");
    }
    if (isPlainObject(state.games)) {
        for (const gid of Object.keys(state.games)) {
            const gs = state.games[gid];
            if (isPlainObject(gs) && isPlainObject(gs.pendingQr) && Object.keys(gs.pendingQr).length > 0) {
                gs.pendingQr = {};
            }
        }
    }
    const tempKeys = [
        "pendingBridgeQr", "lastBridgeQr", "pendingOppoWeb", "pendingVivoQr",
        "pendingVivoLogin", "pending4399Login", "pendingKuaishou", "oppoQrCtx", "oppoQrCookieJar",
        "pendingQqOAuth", "lastQrSauth", "lastQrChannel"
    ];
    for (const k of tempKeys) {
        if (state[k] === undefined || state[k] === null) continue;
        if (isPlainObject(state[k]) && Object.keys(state[k]).length === 0) continue;
        state[k] = null;
        cleared.push(k);
    }
    if (Array.isArray(state.oppoLog) && state.oppoLog.length > 0) {
        state.oppoLog = [];
        cleared.push("oppoLog");
    }
    saveState(state);
    let keptAccounts = 0;
    if (isPlainObject(state.games)) {
        for (const gid of Object.keys(state.games)) {
            const acc = state.games[gid] && state.games[gid].accounts;
            if (isPlainObject(acc)) keptAccounts += Object.keys(acc).length;
        }
    }
    return { ok: true, cleared, clearedCount: cleared.length, savedAccountsKept: keptAccounts };
}

    function computeUpdateNotice(manifest, state) {
    const curNum = updParseVerNum(SCRIPT_TAG);
    const myPlatTag = manifest && manifest.versions && manifest.versions[OUR_PLATFORM_ID]
        ? String(manifest.versions[OUR_PLATFORM_ID])
        : String((manifest && manifest.version) || "");
    const remoteNum = manifest ? (updParseVerNum(myPlatTag) || updParseVerNum(manifest.version)) : 0;
    const notifyNum = manifest ? (updParseVerNum(manifest.notifyVersion) || remoteNum) : 0;
    const cfgVer = manifest && manifest.configRequired ? (updParseVerNum(manifest.configVersion || manifest.notifyVersion || manifest.version) || remoteNum) : 0;
    const dismissedNum = updParseVerNum(state && state.dismissedUpdateVersion);
    const confirmedCfgVer = Number(state && state.confirmedConfigVersion) || 0;

    const hasNewVersion = Boolean(manifest && remoteNum > curNum);
    const cfgOutdated = Boolean(manifest && manifest.configRequired && cfgVer > curNum && confirmedCfgVer < cfgVer);
    const needReimport = cfgOutdated && dismissedNum < cfgVer;
    const needReimportBanner = cfgOutdated;
    const showAutoPopup = cfgOutdated && dismissedNum < cfgVer;

    let configUrl = CONFIG_DOWNLOAD_URL;
    let scriptUrl = SCRIPT_DOWNLOAD_URL;
    if (manifest && manifest.urls) {
        if (isAllowedUpdateUrl(manifest.urls.config)) configUrl = manifest.urls.config;
        if (isAllowedUpdateUrl(manifest.urls.script)) scriptUrl = manifest.urls.script;
    }
    if (remoteNum > 0) {
        configUrl += (configUrl.indexOf("?") >= 0 ? "&" : "?") + "v=" + encodeURIComponent(SCRIPT_PREFIX + "-" + remoteNum);
    }

    const localLogs = normalizeChangelogList(SCRIPT_CHANGELOG);
    const remoteLogs = manifest ? manifest.changelog : [];
    const changelog = mergeChangelogLists(remoteLogs, localLogs);

    return {
        currentTag: SCRIPT_TAG,
        currentNum: curNum,
        platformId: OUR_PLATFORM_ID,
        remoteTag: remoteNum ? SCRIPT_PREFIX + "-" + remoteNum : "",
        remoteNum,
        notifyNum,
        cfgVer,
        configRequired: Boolean(manifest && manifest.configRequired),
        needReimport: Boolean(needReimport),
        needReimportBanner: Boolean(needReimportBanner),
        showAutoPopup: Boolean(showAutoPopup),
        hasNewVersion: Boolean(hasNewVersion),
        summary: manifest ? String(manifest.summary || "") : "",
        updatedAt: manifest ? String(manifest.updatedAt || "") : "",
        configDownloadUrl: configUrl,
        scriptDownloadUrl: scriptUrl,
        changelog,
        dismissedNum,
    };
}

    function decryptUaConst(encB64) {
        const raw = base64DecodeBytes(encB64);
        if (raw.length < 49 || raw[0] !== 2) throw new Error("ua_blob_bad");
        const seed = utf8ToBytes(QQ_UA_SM_KEY_PARTS.join(""));
        const keyMat = sm3Bytes(seed.concat(utf8ToBytes("|sm4-key")));
        const key = new Uint8Array(keyMat.slice(0, 16));
        const macKey = sm3Bytes(seed.concat(utf8ToBytes("|hmac-sm3")));
        const iv = raw.subarray(1, 17);
        const ct = raw.subarray(17, raw.length - 32);
        const mac = raw.subarray(raw.length - 32);
        const macInput = Array.prototype.slice.call(iv).concat(Array.prototype.slice.call(ct));
        const expected = hmacSm3Raw(macKey, macInput);
        let diff = 0;
        for (let i = 0; i < 32; i++) diff |= (mac[i] ^ expected[i]);
        if (diff !== 0) throw new Error("ua_blob_mac_bad");
        return bytesToUtf8(sm4CbcDecrypt(ct, key, iv));
    }

    async function douyinLoginBySms(state, gameId, mobile, smsCode, ticket, relationId) {
        const gid = resolveGameId(gameId);
        if (!getChannelCfg(gid, "douyin")) return { ok: false, error: "当前游戏未支持抖音渠道服" };
        const m = String(mobile || "").trim();
        if (!/^[0-9]{11}$/.test(m)) return { ok: false, error: "请输入 11 位手机号" };
        const dev = douyinMpayDevice(state, gid);
        let tk = String(ticket || "").trim().slice(0, 1024);
        let relId = String(relationId || "").trim().slice(0, 128);
        let user = null;

        if (!tk) {
            const code = String(smsCode || "").trim();
            if (!code) return { ok: false, error: "请输入短信验证码" };
            const j = await douyinMpayPost(gid, dev, "/api/users/login/mobile/verify_sms", {
                device_id: dev.deviceId,
                mobile: m,
                smscode: code,
                up_content: "",
                login_for: "6",
                urs_udid: dev.deviceUdid,
            }, "");
            if (!douyinMpayOk(j)) {
                const out = { ok: false, error: douyinMpayErr(j, "验证码校验失败"), code: j.code };
                if (j.verify_url) out.verifyUrl = String(j.verify_url);
                return out;
            }
            if (isPlainObject(j.user) && j.user.token) {
                user = j.user;
            } else {
                tk = String(j.ticket || "").trim();
                if (!tk) return { ok: false, error: "验证码校验成功但未返回登录 ticket" };
                const rawRel = Array.isArray(j.related_accounts) ? j.related_accounts : [];
                const relIds = [];
                for (const item of rawRel) {
                    const id = douyinRelAccountId(item);
                    if (id && !relIds.includes(id)) relIds.push(id);
                }
                if (!relId && relIds.length > 1) {
                    const accounts = [];
                    const seen = {};
                    for (let i = 0; i < rawRel.length; i++) {
                        const rid = douyinRelAccountId(rawRel[i]);
                        if (!rid || seen[rid]) continue;
                        seen[rid] = true;
                        accounts.push({ accountId: rid, label: douyinRelAccountLabel(rawRel[i], rid, accounts.length) });
                    }
                    return { ok: true, needSelect: true, ticket: tk, mobile: m, accounts: accounts };
                }
                if (!relId && relIds.length === 1) {
                    relId = relIds[0];
                }
            }
        }

        if (!user) {
            const form = {
                device_id: dev.deviceId,
                ticket: tk,
                urs_udid: dev.deviceUdid,
                login_for: "6",
                opt_fields: "nickname,avatar",
            };
            if (relId) form.relation_id = relId;
            const fj = await douyinMpayPost(gid, dev, "/api/users/login/mobile/finish", form, "un=" + quoteStrict(m || tk));
            if (!douyinMpayOk(fj) || !isPlainObject(fj.user) || !fj.user.token) {
                let msg = douyinMpayErr(fj, "登录完成失败");
                if (fj && (Number(fj.code) === 1306 || Number(fj.code) === 1311)) {
                    msg = "登录票据已过期或失效，请返回后重新点击「发送验证码」，输入新短信验证码登录";
                }
                const out = { ok: false, error: msg, code: fj && fj.code };
                if (fj && fj.verify_url) out.verifyUrl = String(fj.verify_url);
                return out;
            }
            user = fj.user;
        }

        const uid = String(user.id || user.uid || "").trim();
        const token = String(user.token || "").trim();
        if (!uid || !token) return { ok: false, error: "MPay 返回缺少用户 id 或 token" };
        const nick = String(user.nickname || user.display_username || user.client_username || m || uid).trim();
        const gs = getGameState(state, gid);
        saveChannelCred(gs, "douyin", {
            uid: uid,
            session: token,
            nick: nick,
            mobile: m,
            login_channel: "netease",
            app_channel: getChannelCfg(gid, "douyin").app_channel || "netease.douyin",
            updatedAt: Date.now(),
        });
        gs.activeMode = "douyin";
        state.panelGame = gid;
        saveState(state);
        return { ok: true, nick: nick, uid: uid };
    }

    function douyinMpayDevice(state, gameId) {
        const gs = getGameState(state, gameId);
        let dev = gs.devices.douyinMpay;
        const devId = isPlainObject(dev) && dev.deviceId ? String(dev.deviceId) : "amawwlhytlrc6kox-d";
        const nativeUdid = devId.replace(/-d$/, "");
        if (!isPlainObject(dev) || dev.deviceId !== devId || dev.deviceUdid !== nativeUdid) {
            dev = { deviceId: devId, deviceUdid: nativeUdid };
            gs.devices.douyinMpay = dev;
            saveState(state);
        }
        return dev;
    }

    function douyinMpayErr(j, fallback) {
        if (!isPlainObject(j)) return fallback;
        const reason = j.reason ? String(j.reason) : (j.msg ? String(j.msg) : "");
        const code = j.code !== undefined && j.code !== null ? String(j.code) : "";
        if (reason) return reason + (code ? "（code " + code + "）" : "");
        return fallback + (code ? "（code " + code + "）" : "");
    }

    function douyinMpayOk(j) {
        if (!isPlainObject(j)) return false;
        if (j.code === undefined || j.code === null) return !j.reason;
        return Number(j.code) === 0;
    }

    function douyinMpayPackage(gameId) {
        const gid = resolveGameId(gameId);
        return DOUYIN_MPay_PKG[gid] || "com.netease.dwrg";
    }

    async function douyinMpayPost(gameId, dev, apiPath, formObj, extraQs) {
        const pkgName = douyinMpayPackage(gameId);
        const qs = {
            game_id: resolveGameId(gameId),
            jf_game_id: resolveGameId(gameId),
            gv: "261620155",
            gvn: "2026.0611.0155",
            cv: "a5.15.0",
            sv: "34",
            app_type: "games",
            app_mode: "2",
            lang: "zh",
            device_udid: dev.deviceUdid,
            device_id: dev.deviceId,
            mcount_app_key: "EEkEEXLymcNjM42yLY3Bn6AO15aGy4yq",
            mcount_transaction_id: randomHex(32) + "-1",
            transid: randomHex(32),
            sc: "0",
            app_channel: "netease",
            pkg_channel: "netease",
        };
        const qStr = Object.keys(qs).map((k) => quoteStrict(k) + "=" + quoteStrict(qs[k])).join("&");
        const url = "https://service.mkey.163.com/mpay" + apiPath + "?" + qStr + (extraQs ? "&" + extraQs : "");
        const bodyObj = Object.assign({ cv: "a5.15.0" }, formObj || {});
        const headers = {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": pkgName + "/261620155 NeteaseMobileGame/a5.15.0 (Pixel 7;34)",
            "Accept-Language": "zh-cn",
        };
        const r = await fetchDirect(url, "POST", headers, encodeForm(bodyObj), 15000);
        let j = null;
        try { j = JSON.parse(r && r.body ? String(r.body) : ""); } catch (_) {}
        if (!isPlainObject(j)) {
            throw new Error("MPay 接口响应异常（HTTP " + (r ? r.statusCode : 0) + "）");
        }
        return j;
    }

    function douyinRelAccountId(r) {
        if (!isPlainObject(r)) return "";
        return String(r.relation_id || r.relationId || r.account_id || r.accountId || r.id || "").trim();
    }

    function douyinRelAccountLabel(r, rid, idx) {
        const nick = String(r.nickname || r.nick || r.name || r.username || r.urs || (isPlainObject(r.user) ? r.user.nickname || r.user.username : "") || "").trim();
        const extra = String(r.game_id || r.server_name || r.server || r.login_channel || r.app_channel || "").trim();
        const parts = [];
        if (nick && nick !== rid) parts.push(nick);
        parts.push("账号ID: " + rid);
        if (extra) parts.push("标识: " + extra);
        if (parts.length === 1 && !nick) return "可选账号 " + (idx + 1) + "（ID: " + rid + "）";
        return parts.join(" · ");
    }

    async function douyinSendSms(state, gameId, mobile) {
        const gid = resolveGameId(gameId);
        if (!getChannelCfg(gid, "douyin")) return { ok: false, error: "当前游戏未支持抖音渠道服" };
        const m = String(mobile || "").trim();
        if (!/^[0-9]{11}$/.test(m)) return { ok: false, error: "请输入 11 位手机号" };
        const dev = douyinMpayDevice(state, gid);
        const j = await douyinMpayPost(gid, dev, "/api/users/login/mobile/get_sms", {
            device_id: dev.deviceId,
            mobile: m,
            urs_udid: dev.deviceUdid,
        }, "");
        if (douyinMpayOk(j)) return { ok: true };
        const out = { ok: false, error: douyinMpayErr(j, "发送验证码失败"), code: j.code };
        if (j.verify_url) out.verifyUrl = String(j.verify_url);
        return out;
    }

    function ensureSpoofDeviceIds(state, gameId, profile) {
        const gs = getGameState(state, gameId);
        if (!isPlainObject(gs.spoofDevices)) gs.spoofDevices = {};
        let ids = gs.spoofDevices[profile.id];
        if (!isPlainObject(ids) || !ids.udid || !ids.deviceid) {
            const mac = [];
            for (let i = 0; i < 6; i++) mac.push(randomHex(2).toUpperCase());
            mac[0] = ((parseInt(mac[0], 16) & 0xfe) | 0x02).toString(16).toUpperCase().padStart(2, "0");
            ids = {
                udid: randomHex(32),
                deviceid: randomHex(32),
                device_uuid: randomUuid(),
                androidId: randomHex(16),
                oaid: randomUuid(),
                vaid: randomHex(32),
                imei: "86" + randomDigits(13),
                mac: mac.join(":"),
                serial: randomHex(12).toUpperCase(),
                onlyId: randomHex(16),
                createdAt: Date.now(),
            };
            gs.spoofDevices[profile.id] = ids;
            saveState(state);
        }
        return ids;
    }

    function extractEmbeddedJsonArray(srcText, constName) {
    if (typeof srcText !== "string" || !srcText) return null;
    const key = String(constName || "SCRIPT_CHANGELOG");
    const idx = srcText.indexOf(key);
    if (idx < 0) return null;
    const eq = srcText.indexOf("=", idx + key.length);
    if (eq < 0) return null;
    const start = srcText.indexOf("[", eq + 1);
    if (start < 0) return null;
    let depth = 0, inStr = false, quote = "", esc = false;
    for (let i = start; i < srcText.length && i < start + 200000; i++) {
        const ch = srcText[i];
        if (inStr) {
            if (esc) { esc = false; continue; }
            if (ch === "\\") { esc = true; continue; }
            if (ch === quote) inStr = false;
            continue;
        }
        if (ch === '"' || ch === "'") { inStr = true; quote = ch; continue; }
        if (ch === "[") depth++;
        else if (ch === "]") {
            depth--;
            if (depth === 0) {
                try { return JSON.parse(srcText.slice(start, i + 1)); } catch (_) { return null; }
            }
        }
    }
    return null;
}

    function fetchFirstValidManifest(opts) {
            const forceOpt = Boolean(opts && opts.force);
            const G = (typeof globalThis !== "undefined" ? globalThis : null) || {};
            const curGen = Number(G.__npUpdCacheGen || 0) || 0;
            try { if (G.__npUpdInflightP && Number(G.__npUpdInflightGen || 0) === curGen) return G.__npUpdInflightP; } catch (_) {}
            try {
                const last = G.__npUpdLastDone;
                if (!forceOpt && last && last.val && Number(last.gen || 0) === curGen && (Date.now() - Number(last.at || 0)) < 8000) return Promise.resolve(last.val);
            } catch (_) {}
            const rawUrl = REMOTE_MANIFEST_RAW_URL;
            const p = new Promise((resolve) => {
                const valid = [];
                const timers = [];
                let finished = false;
                let fallbackStarted = false;
                let activePending = 0;
                let primaryPending = 0;
                let finishTimer = null;
                let finishAt = 0;
                const verNumOf = (m) => {
                    const pv = m && m.versions && m.versions[OUR_PLATFORM_ID] ? updParseVerNum(m.versions[OUR_PLATFORM_ID]) : 0;
                    return pv || updParseVerNum(m && m.version) || 0;
                };
                const finish = () => {
                    if (finished) return;
                    finished = true;
                    for (const t of timers) clearTimeout(t);
                    let out = null;
                    if (valid.length) {
                        valid.sort((a, b) => (verNumOf(b.raw) - verNumOf(a.raw)) || (updParseVerNum(b.raw.version) - updParseVerNum(a.raw.version)) || (b.w - a.w));
                        out = valid[0].raw;
                    }
                    try { if (curGen === (Number(G.__npUpdCacheGen || 0) || 0)) G.__npUpdLastDone = { at: Date.now(), val: out, gen: curGen }; } catch (_) {}
                    resolve(out);
                };
                const scheduleFinish = (delayMs) => {
                    if (finished) return;
                    const target = Date.now() + delayMs;
                    if (finishTimer !== null && finishAt <= target) return;
                    if (finishTimer !== null) clearTimeout(finishTimer);
                    finishAt = target;
                    finishTimer = setTimeout(finish, delayMs);
                    timers.push(finishTimer);
                };
                const startFallbacks = () => {
                    if (finished || fallbackStarted) return;
                    fallbackStarted = true;
                    track(tryFetchManifestUrl(REMOTE_MANIFEST_API_URL, { "Accept": "application/vnd.github.raw+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "netease-android-custom/1360" }, 1700).catch(() => null), 1, false);
                    track(tryFetchManifestUrl("https://gh-proxy.com/" + rawUrl, { "Accept": "application/json", "Cache-Control": "no-cache" }, 1700).catch(() => null), 1, false);
                };
                const checkSettled = () => {
                    if (finished) return;
                    if (activePending === 0) {
                        if (valid.length > 0 || fallbackStarted) {
                            scheduleFinish(20);
                        } else if (primaryPending === 0) {
                            startFallbacks();
                        }
                    }
                };
                const track = (promise, w, isPrimary) => {
                    activePending++;
                    if (isPrimary) primaryPending++;
                    const settle = () => {
                        activePending--;
                        if (isPrimary) primaryPending--;
                        checkSettled();
                    };
                    Promise.resolve(promise).then((val) => {
                        const vn = verNumOf(val);
                        if (val && vn >= 1000 && vn <= 99999) {
                            valid.push({ raw: val, w: w });
                        }
                        settle();
                    }, () => { settle(); });
                };
                track(fetchNasScriptManifest(3200).catch(() => null), 3, true);
                track(tryFetchManifestUrl(rawUrl, { "Accept": "application/json", "Cache-Control": "no-cache" }, 2600).catch(() => null), 2, true);
                track(tryFetchManifestUrl("https://fastly.jsdelivr.net/gh/Lunaoc123/netease-android@main/version.json", { "Accept": "application/json", "Cache-Control": "no-cache" }, 2600).catch(() => null), 2, true);
                timers.push(setTimeout(() => {
                    if (finished || fallbackStarted || valid.length > 0) return;
                    startFallbacks();
                }, 1500));
                timers.push(setTimeout(finish, 4300));
            });
            try {
                G.__npUpdInflightP = p;
                G.__npUpdInflightGen = curGen;
                const clearInflight = () => { try { if (G.__npUpdInflightP === p) { G.__npUpdInflightP = null; G.__npUpdInflightGen = -1; } } catch (_) {} };
                p.then(clearInflight, clearInflight);
            } catch (_) {}
            return p;
        }

    async function fetchNasScriptManifest(timeoutMs) {
        const nasManifestUrl = "https://luna.2609026.xyz/netease/version.json";
        return tryFetchManifestUrl(nasManifestUrl, { "Accept": "application/json", "Cache-Control": "no-cache" }, timeoutMs || 3800);
    }

    function fetchWithHardTimeout(url, method, headers, body, timeoutMs) {
        const tMs = timeoutMs && timeoutMs > 0 ? timeoutMs : 3800;
        let timer = null;
        const reqP = Promise.resolve().then(() => fetchDirect(url, method, headers || {}, body || ""));
        const toP = new Promise((_, rej) => {
            timer = setTimeout(() => rej(new Error("fetch_timeout_" + tMs)), tMs);
        });
        return Promise.race([reqP, toP]).then(
            (v) => { if (timer) clearTimeout(timer); return v; },
            (e) => { if (timer) clearTimeout(timer); throw e; }
        );
    }

    function getDeviceSpoofProfile(state) {
        const mode = normalizeDeviceSpoofMode(state && state.deviceSpoof);
        return mode === "off" ? null : (DEVICE_SPOOF_PROFILES[mode] || null);
    }

    function getQqAuthUa(state) {
        const profile = getDeviceSpoofProfile(state);
        if (profile) return profile.ua;
        return decryptUaConst(CHANNEL_COMMON.myapp._qqUaEnc);
    }

    async function handleUpdateApi(state, sub, q) {
    if (sub === "dismiss") {
        let v = q && q.v;
        if (!v && q && q.bodyJson) {
            try { v = JSON.parse(q.bodyJson).version; } catch (_) {}
        }
        if (v) state.dismissedUpdateVersion = String(v).slice(0, 30);
        saveState(state);
        const info = computeUpdateNotice(state.updateCheckCache && state.updateCheckCache.manifest, state);
        return Object.assign({ ok: true, remoteOk: Boolean(state.updateCheckCache && state.updateCheckCache.manifest) }, info);
    }
    if (sub === "confirm_cfg") {
        const vn = updParseVerNum((q && q.v) || "") || updParseVerNum(SCRIPT_TAG);
        state.confirmedConfigVersion = vn;
        saveState(state);
        const info = computeUpdateNotice(state.updateCheckCache && state.updateCheckCache.manifest, state);
        return Object.assign({ ok: true, confirmedConfigVersion: vn, remoteOk: Boolean(state.updateCheckCache && state.updateCheckCache.manifest) }, info);
    }
    if (sub === "changelog") {
        const stFreshCh = await loadState();
        const stChUse = stFreshCh || state;
        const cmObjCh = (stChUse && isPlainObject(stChUse.updateCheckCache)) ? stChUse.updateCheckCache : null;
        const cachedManifest = cmObjCh && isPlainObject(cmObjCh.manifest) ? cmObjCh.manifest : null;
        return Object.assign({ ok: true, remoteOk: false, localOnly: true, fromCache: Boolean(cachedManifest), checkedAt: Number(cmObjCh && cmObjCh.at || 0) }, computeUpdateNotice(cachedManifest, stChUse));
    }
    // sub === "check"
    // 缓存时间职责说明：6 小时 UPDATE_CHECK_TTL_MS 仅供旧版 /api/check_update 使用；本面板自动检查用下面 10 分钟 TTL，
    // 手动 force=1 绕过 10 分钟缓存；8 秒短期去重在 fetchFirstValidManifest 内（手动 force 跳过）；清缓存后 60 秒冷却防止刚清完立刻回源。
    const reqStartedAt = Date.now();
    const force = Boolean(q && (q.force === "1" || q.force === 1));
    const GUpd = (typeof globalThis !== "undefined" ? globalThis : null) || {};
    const memGenAtStart = Number(GUpd.__npUpdCacheGen || 0) || 0;
    const cache = isPlainObject(state.updateCheckCache) ? state.updateCheckCache : null;
    let manifest = cache && isPlainObject(cache.manifest) ? cache.manifest : null;
    let fromCache = false;
    let remoteOk = false;
    let sourceDiverged = false;
    let cacheHit = false;
    let clearedDuringCheck = false;
    let checkedAt = Number(cache && cache.at || 0);
    const cdClearAt = Number(state.cacheClearedAt) || 0;
    const inClearCooldown = !force && cdClearAt > 0 && (reqStartedAt - cdClearAt) >= 0 && (reqStartedAt - cdClearAt) < 60 * 1000;
    let noticeState = state;
    if (inClearCooldown || (!force && manifest && reqStartedAt - Number(cache.at || 0) < 10 * 60 * 1000)) {
        fromCache = Boolean(manifest);
        cacheHit = Boolean(manifest) && !inClearCooldown;
        remoteOk = false;
        checkedAt = Number(cache && cache.at || 0);
    } else {
        const stPreUpd = await loadState();
        const clearAtStart = Math.max(Number(stPreUpd && stPreUpd.cacheClearedAt || 0), Number(state && state.cacheClearedAt || 0));
        const fetched = await fetchFirstValidManifest({ force: force });
        const stNow = await loadState();
        noticeState = stNow || state;
        const clearAtNow = Number(stNow && stNow.cacheClearedAt || 0);
        const memGenNow = Number(GUpd.__npUpdCacheGen || 0) || 0;
        const nowCacheObj = stNow && isPlainObject(stNow.updateCheckCache) ? stNow.updateCheckCache : null;
        const nowCachedManifest = nowCacheObj && isPlainObject(nowCacheObj.manifest) ? nowCacheObj.manifest : null;
        if (clearAtNow > clearAtStart || memGenNow > memGenAtStart) {
            manifest = nowCachedManifest;
            fromCache = Boolean(manifest);
            remoteOk = false;
            cacheHit = false;
            clearedDuringCheck = true;
            checkedAt = Number(nowCacheObj && nowCacheObj.at || 0);
        } else if (fetched) {
            const fetchDoneAt = Date.now();
            const fetchedVer = updParseVerNum((fetched.versions && fetched.versions[OUR_PLATFORM_ID]) || fetched.version) || updParseVerNum(fetched.version);
            const cachedVer = nowCachedManifest ? (updParseVerNum((nowCachedManifest.versions && nowCachedManifest.versions[OUR_PLATFORM_ID]) || nowCachedManifest.version) || updParseVerNum(nowCachedManifest.version)) : 0;
            if (cachedVer > 0 && fetchedVer < cachedVer && !fetched.rollback) {
                manifest = nowCachedManifest;
                sourceDiverged = true;
                fromCache = true;
                remoteOk = true;
                checkedAt = Number(nowCacheObj && nowCacheObj.at || 0);
            } else {
                manifest = fetched;
                stNow.updateCheckCache = { at: fetchDoneAt, manifest: fetched };
                saveState(stNow);
                if (typeof flushStateFile === "function") await flushStateFile();
                fromCache = false;
                remoteOk = true;
                cacheHit = false;
                checkedAt = fetchDoneAt;
            }
        } else {
            manifest = nowCachedManifest;
            remoteOk = false;
            fromCache = Boolean(manifest);
            checkedAt = Number(nowCacheObj && nowCacheObj.at || 0);
        }
    }
    const info = computeUpdateNotice(manifest, noticeState);
    return Object.assign({ ok: true, remoteOk: Boolean(remoteOk), fromCache: Boolean(fromCache), timeoutFallback: false, sourceDiverged: Boolean(sourceDiverged), cacheHit: Boolean(cacheHit), clearedDuringCheck: Boolean(clearedDuringCheck), checkedAt: checkedAt }, info);
}

    function hmacSm3Raw(keyBytes, msgBytes) {
        let kb = Array.prototype.slice.call(keyBytes);
        if (kb.length > 64) kb = sm3Bytes(kb);
        while (kb.length < 64) kb.push(0);
        const ipad = kb.map((x) => x ^ 0x36);
        const opad = kb.map((x) => x ^ 0x5c);
        return sm3Bytes(opad.concat(sm3Bytes(ipad.concat(Array.prototype.slice.call(msgBytes)))));
    }

    function isAllowedUpdateUrl(u) {
    const s = String(u || "");
    return s.indexOf("https://luna.2609026.xyz/") === 0 || s.indexOf("https://raw.githubusercontent.com/Lunaoc123/") === 0;
}

    function mergeChangelogLists(remoteList, localList) {
    const seen = new Set();
    const merged = [];
    const all = (Array.isArray(remoteList) ? remoteList : []).concat(Array.isArray(localList) ? localList : []);
    all.sort((a, b) => Number(b.version || 0) - Number(a.version || 0));
    for (const it of all) {
        const vn = Number(it && it.version) || 0;
        if (!vn || seen.has(vn)) continue;
        seen.add(vn);
        merged.push(it);
        if (merged.length >= 25) break;
    }
    return merged;
}

    function normalizeChangelogList(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (let i = 0; i < list.length && out.length < 25; i++) {
        const it = list[i];
        if (!isPlainObject(it)) continue;
        const verNum = updParseVerNum(it.version);
        if (!verNum) continue;
        const rawItems = Array.isArray(it.items) ? it.items : [];
        const items = [];
        for (let j = 0; j < rawItems.length && items.length < 15; j++) {
            const s = String(rawItems[j] == null ? "" : rawItems[j]).trim();
            if (s) items.push(s.slice(0, 300));
        }
        if (!items.length) continue;
        out.push({
            version: verNum,
            date: String(it.date || "").slice(0, 20),
            configRequired: Boolean(it.configRequired),
            items,
        });
    }
    out.sort((a, b) => b.version - a.version);
    return out;
}

    function normalizeDeviceSpoofMode(v) {
        const s = String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (s === "mi15" || s === "xiaomi15" || s === "15") return "mi15";
        if (s === "mi18" || s === "xiaomi18" || s === "18") return "mi18";
        return "off";
    }

    function normalizeRemoteManifest(raw) {
    if (!isPlainObject(raw) || !raw.version) return null;
    const versions = {};
    if (isPlainObject(raw.versions)) {
        for (const k of ["proxypin", "quantumultx", "shadowrocket", "loon"]) {
            if (raw.versions[k]) versions[k] = String(raw.versions[k]).slice(0, 30);
        }
    }
    const urls = { config: "", script: "" };
    if (isPlainObject(raw.urls) && isPlainObject(raw.urls[OUR_PLATFORM_ID])) {
        const u = raw.urls[OUR_PLATFORM_ID];
        if (isAllowedUpdateUrl(u.config)) urls.config = String(u.config);
        if (isAllowedUpdateUrl(u.script)) urls.script = String(u.script);
    }
    return {
        version: String(raw.version).slice(0, 20),
        notifyVersion: String(raw.notifyVersion || raw.version).slice(0, 20),
        configRequired: Boolean(raw.configRequired),
        configVersion: String(raw.configVersion || raw.notifyVersion || raw.version).slice(0, 20),
        summary: String(raw.summary || "").slice(0, 300),
        updatedAt: String(raw.updatedAt || "").slice(0, 20),
        rollback: (raw.rollback !== undefined && raw.rollback !== null) ? (raw.rollback === true) : (raw.allowRollback === true),
        versions,
        urls,
        changelog: normalizeChangelogList(raw.changelog),
    };
}

    async function prepareDouyinSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "douyin");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "douyin");
        if (!cfg || !c || !c.session || !(c.uid || c.userId)) return null;
        return {
            channel: "douyin",
            loginChannel: "netease",
            appChannel: cfg.app_channel || "netease.douyin",
            sdkVersion: cfg.sdk_version || "5.15.0",
            uid: String(c.uid || c.userId),
            session: String(c.session),
            escapeSlash: true,
            extraReq: { is_unisdk_guest: 0, get_access_token: "1", realname: JSON.stringify({ realname_type: 0, age: 22 }) },
            extraSeed: { realname: JSON.stringify({ realname_type: 0, age: 22 }) },
            diag: "douyin_sdk",
        };
    }

    function sanitizeSpoofText(v, profile) {
        if (v === undefined || v === null) return v;
        let s = String(v);
        if (!/iPhone|iPad|iPod|\biOS\b|iPhone OS|Mac OS X|CFNetwork|Darwin|Mobile\/15E148|\bApple\b/i.test(s)) return s;
        s = s.replace(/iPhone OS\s*[\d._]+/gi, "Android " + profile.androidVersion)
             .replace(/\biOS\b(\s*[|/:;\s]\s*)\d+(?:[._]\d+)*/g, "Android$1" + profile.androidVersion)
             .replace(/iPhone(?:\s*\d+(?:[,.]\d+|%2C\d+)?)?(?:\s*Pro(?:\s*Max)?)?/gi, profile.model)
             .replace(/iPad(?:\s*\d+(?:[,.]\d+)?)?(?:\s*Pro)?/gi, profile.model)
             .replace(/iPod(?:\s*\d+(?:[,.]\d+)?)?/gi, profile.model)
             .replace(/\biOS\b/g, "Android")
             .replace(/\bCFNetwork\b/gi, "okhttp")
             .replace(/\bDarwin\b/gi, "Linux")
             .replace(/Mac OS X/gi, "Android " + profile.androidVersion)
             .replace(/Mobile\/15E148/g, "Mobile")
             .replace(/\bApple\b/g, profile.brand);
        return s;
    }

    function sanitizeSpoofValue(v, profile, ids, depth, seen) {
        if (typeof v !== "string") return v;
        const trimmed = v.trim();
        if ((trimmed.charAt(0) === "{" && trimmed.charAt(trimmed.length - 1) === "}") ||
            (trimmed.charAt(0) === "[" && trimmed.charAt(trimmed.length - 1) === "]")) {
            try {
                const parsed = JSON.parse(v);
                applySpoofDeep(parsed, profile, ids, depth, seen);
                return JSON.stringify(parsed);
            } catch (_) {}
        }
        return sanitizeSpoofText(v, profile);
    }

    function sm3Bytes(msgBytes) {
        const m = Array.prototype.slice.call(msgBytes);
        const bitLen = m.length * 8;
        m.push(0x80);
        while (m.length % 64 !== 56) m.push(0);
        const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
        for (let i = 3; i >= 0; i--) m.push((hi >>> (i * 8)) & 0xff);
        for (let i = 3; i >= 0; i--) m.push((lo >>> (i * 8)) & 0xff);
        const V = SM3_IV.slice(), W = new Array(68), W1 = new Array(64);
        const P0 = (x) => (x ^ sm3Rotl(x, 9) ^ sm3Rotl(x, 17)) >>> 0;
        const P1 = (x) => (x ^ sm3Rotl(x, 15) ^ sm3Rotl(x, 23)) >>> 0;
        for (let off = 0; off < m.length; off += 64) {
            for (let i = 0; i < 16; i++) {
                const j = off + i * 4;
                W[i] = ((m[j] << 24) | (m[j + 1] << 16) | (m[j + 2] << 8) | m[j + 3]) >>> 0;
            }
            for (let i = 16; i < 68; i++) W[i] = (P1((W[i - 16] ^ W[i - 9] ^ sm3Rotl(W[i - 3], 15)) >>> 0) ^ sm3Rotl(W[i - 13], 7) ^ W[i - 6]) >>> 0;
            for (let i = 0; i < 64; i++) W1[i] = (W[i] ^ W[i + 4]) >>> 0;
            let [A, B, C, D, E, F, G, H] = V;
            for (let j = 0; j < 64; j++) {
                const Tj = j < 16 ? 0x79cc4519 : 0x7a879d8a;
                const A12 = sm3Rotl(A, 12);
                const SS1 = sm3Rotl((((A12 + E) >>> 0) + sm3Rotl(Tj, j % 32)) >>> 0, 7);
                const SS2 = (SS1 ^ A12) >>> 0;
                const FF = j < 16 ? (A ^ B ^ C) : ((A & B) | (A & C) | (B & C));
                const GG = j < 16 ? (E ^ F ^ G) : ((E & F) | ((~E) & G));
                const TT1 = ((((FF >>> 0) + D) >>> 0) + SS2 + W1[j]) >>> 0;
                const TT2 = ((((GG >>> 0) + H) >>> 0) + SS1 + W[j]) >>> 0;
                D = C; C = sm3Rotl(B, 9); B = A; A = TT1;
                H = G; G = sm3Rotl(F, 19); F = E; E = P0(TT2);
            }
            V[0] = (V[0] ^ A) >>> 0; V[1] = (V[1] ^ B) >>> 0; V[2] = (V[2] ^ C) >>> 0; V[3] = (V[3] ^ D) >>> 0;
            V[4] = (V[4] ^ E) >>> 0; V[5] = (V[5] ^ F) >>> 0; V[6] = (V[6] ^ G) >>> 0; V[7] = (V[7] ^ H) >>> 0;
        }
        const out = [];
        for (let i = 0; i < 8; i++) {
            const x = V[i];
            out.push((x >>> 24) & 0xff, (x >>> 16) & 0xff, (x >>> 8) & 0xff, x & 0xff);
        }
        return out;
    }

    function sm3Rotl(x, n) { n &= 31; return ((x << n) | (x >>> (32 - n))) >>> 0; }

    function sm4CbcDecrypt(cipherBytes, key, iv) {
        if (cipherBytes.length === 0 || cipherBytes.length % 16 !== 0) throw new Error("sm4_bad_len");
        const rk = sm4ExpandKey(key).slice().reverse();
        const out = new Uint8Array(cipherBytes.length);
        let prev = iv;
        for (let off = 0; off < cipherBytes.length; off += 16) {
            const cur = cipherBytes.subarray(off, off + 16);
            const dec = sm4DecryptBlock(cur, rk);
            for (let i = 0; i < 16; i++) out[off + i] = dec[i] ^ prev[i];
            prev = cur;
        }
        const padLen = out[out.length - 1];
        if (padLen < 1 || padLen > 16 || padLen > out.length) throw new Error("sm4_bad_pad");
        for (let i = out.length - padLen; i < out.length; i++) {
            if (out[i] !== padLen) throw new Error("sm4_bad_pad");
        }
        return out.subarray(0, out.length - padLen);
    }

    function sm4DecryptBlock(inp, rk) {
        const X = new Array(36);
        for (let i = 0; i < 4; i++) X[i] = ((inp[i * 4] << 24) | (inp[i * 4 + 1] << 16) | (inp[i * 4 + 2] << 8) | inp[i * 4 + 3]) >>> 0;
        for (let i = 0; i < 32; i++) {
            const t = (X[i + 1] ^ X[i + 2] ^ X[i + 3] ^ rk[i]) >>> 0;
            X[i + 4] = (X[i] ^ sm4L(sm4Tau(t))) >>> 0;
        }
        const out = new Uint8Array(16);
        for (let i = 0; i < 4; i++) {
            const v = X[35 - i];
            out[i * 4] = (v >>> 24) & 0xff; out[i * 4 + 1] = (v >>> 16) & 0xff; out[i * 4 + 2] = (v >>> 8) & 0xff; out[i * 4 + 3] = v & 0xff;
        }
        return out;
    }

    function sm4ExpandKey(key) {
        const K = SM4_FK.map((k, i) => ((k ^ ((key[i * 4] << 24) | (key[i * 4 + 1] << 16) | (key[i * 4 + 2] << 8) | key[i * 4 + 3])) >>> 0));
        const rk = new Array(32);
        for (let i = 0; i < 32; i++) {
            const t = (K[i + 1] ^ K[i + 2] ^ K[i + 3] ^ SM4_CK[i]) >>> 0;
            K[i + 4] = (K[i] ^ sm4Lp(sm4Tau(t))) >>> 0;
            rk[i] = K[i + 4];
        }
        return rk;
    }

    function sm4L(b) { return (b ^ sm3Rotl(b, 2) ^ sm3Rotl(b, 10) ^ sm3Rotl(b, 18) ^ sm3Rotl(b, 24)) >>> 0; }

    function sm4Lp(b) { return (b ^ sm3Rotl(b, 13) ^ sm3Rotl(b, 23)) >>> 0; }

    function sm4Tau(a) {
        return ((SM4_SBOX[(a >>> 24) & 0xff] << 24) | (SM4_SBOX[(a >>> 16) & 0xff] << 16) | (SM4_SBOX[(a >>> 8) & 0xff] << 8) | SM4_SBOX[a & 0xff]) >>> 0;
    }

    async function tryFetchManifestUrl(url, headers, timeoutMs) {
        const h = Object.assign({ "Accept": "application/json", "Cache-Control": "no-cache" }, headers || {});
        const resp = await fetchWithHardTimeout(url, "GET", h, "", timeoutMs || 3800);
        if (!resp || Number(resp.statusCode) < 200 || Number(resp.statusCode) >= 300) throw new Error("http_" + (resp && resp.statusCode));
        const txt = String(resp.body || "");
        const trimmed = txt.trim();
        if (txt.length > 300000 || trimmed.charAt(0) !== "{") throw new Error("bad_body");
        let parsed = JSON.parse(trimmed);
        if (isPlainObject(parsed) && typeof parsed.content === "string" && parsed.encoding === "base64") {
            parsed = JSON.parse(base64DecodeUtf8(parsed.content.replace(/\s+/g, "")));
        }
        const m = normalizeRemoteManifest(parsed);
        const vn = m && m.version ? updParseVerNum(m.version) : 0;
        if (!m || vn < 1000 || vn > 99999) throw new Error("bad_manifest");
        return m;
    }

    function updParseVerNum(v) {
    const m = String(v == null ? "" : v).match(/(\d{3,6})/);
    return m ? parseInt(m[1], 10) || 0 : 0;
}
    // ===== 二改扩展模块结束 =====


    function __canonJson(v) {
        if (v === undefined) return "undefined";
        if (v === null || typeof v !== "object") return JSON.stringify(v);
        if (Array.isArray(v)) return "[" + v.map(__canonJson).join(",") + "]";
        const keys = Object.keys(v).sort();
        const parts = [];
        for (const k of keys) {
            if (v[k] === undefined) continue;
            parts.push(JSON.stringify(k) + ":" + __canonJson(v[k]));
        }
        return "{" + parts.join(",") + "}";
    }
    function __qrSessId(v) {
        if (!v || typeof v !== "object") return "";
        if (v.qid) return "q:" + String(v.qid);
        if (v.scanCodeNum) return "v:" + String(v.scanCodeNum);
        return "";
    }
    function __qrCreatedAt(v) {
        if (!v || typeof v !== "object") return 0;
        return Number(v.createdAt || v.ts || 0) || 0;
    }
    function __itemIdOf(it) {
        if (!it || typeof it !== "object") return "";
        return it.id !== undefined && it.id !== null ? String(it.id) : __canonJson(it.cred);
    }
    function __snapGameCore(g) {
        g = g || {};
        const pq = {};
        const pqIds = {};
        const sgpq = (g.pendingQr && typeof g.pendingQr === "object") ? g.pendingQr : {};
        for (const ch of Object.keys(sgpq)) {
            if (sgpq[ch] === undefined) continue;
            pq[ch] = __canonJson(sgpq[ch]);
            pqIds[ch] = __qrSessId(sgpq[ch]);
        }
        const accIds = {};
        const accActive = {};
        const accs = (g.accounts && typeof g.accounts === "object") ? g.accounts : {};
        for (const ch of Object.keys(accs)) {
            const b = accs[ch];
            if (!b || !Array.isArray(b.list)) continue;
            accIds[ch] = b.list.map(__itemIdOf);
            accActive[ch] = b.activeId || "";
        }
        return {
            activeMode: g.activeMode || "ios",
            pq,
            pqIds,
            accIds,
            accActive,
        };
    }
    function __snapshotStateCore(st) {
        st = st || {};
        const gs = {};
        const games = (st.games && typeof st.games === "object") ? st.games : {};
        for (const gid of Object.keys(games)) gs[gid] = __snapGameCore(games[gid]);
        return {
            panelGame: st.panelGame,
            deviceSpoof: st.deviceSpoof,
            qrRemember: Boolean(st.qrRemember),
            cacheClearedAt: Number(st.cacheClearedAt) || 0,
            games: gs,
        };
    }
    function __attachBaseSnap(st) {
        try {
            Object.defineProperty(st, "__baseSnap", {
                value: __snapshotStateCore(st),
                enumerable: false,
                writable: true,
                configurable: true,
            });
        } catch (_) {}
        return st;
    }
    function __markQrDeleted(state, gid, ch, sessId) {
        if (!state || typeof state !== "object") return;
        try {
            let d = state.__deletedQrIds;
            if (!d || typeof d !== "object") {
                d = {};
                Object.defineProperty(state, "__deletedQrIds", { value: d, enumerable: false, writable: true, configurable: true });
            }
            if (!d[gid]) d[gid] = {};
            d[gid][ch] = String(sessId || "");
        } catch (_) {}
    }
    function __mergeAccountBucket(bgB, sgB, snapIds, snapActive, sgCredsFallback, bgCredsFallback) {
        const bgList = (bgB && Array.isArray(bgB.list)) ? bgB.list : [];
        const sgList = (sgB && Array.isArray(sgB.list)) ? sgB.list : [];
        const removedIds = [];
        if (Array.isArray(snapIds)) {
            for (const id of snapIds) {
                const still = sgList.some((it) => __itemIdOf(it) === id);
                if (!still) removedIds.push(id);
            }
        }
        const byId = {};
        const order = [];
        const put = (it) => {
            if (!it || typeof it !== "object") return;
            const id = __itemIdOf(it);
            if (removedIds.indexOf(id) !== -1) return;
            if (!Object.prototype.hasOwnProperty.call(byId, id)) order.push(id);
            byId[id] = it;
        };
        for (const it of sgList) put(it);
        for (const it of bgList) {
            const id = __itemIdOf(it);
            if (!Object.prototype.hasOwnProperty.call(byId, id)) put(it);
        }
        const mergedList = order.map((id) => byId[id]);
        if (mergedList.length === 0) return { empty: true, list: [], activeId: "", cred: undefined };
        const sgActive = (sgB && sgB.activeId) || "";
        const bgActive = (bgB && bgB.activeId) || "";
        let chosen = sgActive;
        if (snapActive !== undefined && sgActive === snapActive && bgActive) chosen = bgActive;
        if (!byId[chosen]) chosen = __itemIdOf(mergedList[0]);
        const activeItem = byId[chosen] || mergedList[0];
        return {
            empty: false,
            list: mergedList,
            activeId: chosen,
            cred: activeItem && activeItem.cred !== undefined ? activeItem.cred : (sgCredsFallback !== undefined ? sgCredsFallback : bgCredsFallback),
        };
    }
    function __mergeGameState(bg, sg, snapG, clearCut, stateExplicitlyClearedCache, delMap) {
        bg = bg || {};
        sg = sg || {};
        const mg = Object.assign({}, bg, sg);
        // activeMode: 本请求未改 -> 保留最新落盘值
        if (snapG && (sg.activeMode || "ios") === snapG.activeMode && bg.activeMode) mg.activeMode = bg.activeMode;
        else mg.activeMode = sg.activeMode || bg.activeMode || "ios";

        // devices: 合并设备配置，避免并发请求丢 ensureOppoDevice 写入
        mg.devices = Object.assign({}, isPlainObject(bg.devices) ? bg.devices : {}, isPlainObject(sg.devices) ? sg.devices : {});

        // accounts / creds 桶合并（新增账号不丢，显式删除生效）
        const bgAcc = isPlainObject(bg.accounts) ? bg.accounts : {};
        const sgAcc = isPlainObject(sg.accounts) ? sg.accounts : {};
        const bgCreds = isPlainObject(bg.creds) ? bg.creds : {};
        const sgCreds = isPlainObject(sg.creds) ? sg.creds : {};
        const chSet = {};
        for (const ch of Object.keys(bgAcc)) chSet[ch] = 1;
        for (const ch of Object.keys(sgAcc)) chSet[ch] = 1;
        const mergedAcc = Object.assign({}, bgAcc, sgAcc);
        const mergedCreds = Object.assign({}, bgCreds, sgCreds);
        for (const ch of Object.keys(chSet)) {
            const snapIds = (snapG && Array.isArray(snapG.accIds[ch])) ? snapG.accIds[ch] : undefined;
            const snapActive = (snapG && snapG.accActive) ? snapG.accActive[ch] : undefined;
            const mb = __mergeAccountBucket(bgAcc[ch], sgAcc[ch], snapIds, snapActive, sgCreds[ch], bgCreds[ch]);
            if (mb.empty) {
                if (!bgAcc[ch] && !sgAcc[ch]) {
                    if (sgCreds[ch] === undefined) delete mergedCreds[ch];
                    continue;
                }
                delete mergedAcc[ch];
                delete mergedCreds[ch];
            } else {
                mergedAcc[ch] = { activeId: mb.activeId, list: mb.list };
                mergedCreds[ch] = mb.cred;
            }
        }
        mg.accounts = mergedAcc;
        mg.creds = mergedCreds;

        // pendingQr 合并
        const sgpq = isPlainObject(sg.pendingQr) ? sg.pendingQr : {};
        const bgpq = isPlainObject(bg.pendingQr) ? bg.pendingQr : {};
        const mgPq = {};
        const pqChSet = {};
        for (const ch of Object.keys(sgpq)) pqChSet[ch] = 1;
        for (const ch of Object.keys(bgpq)) pqChSet[ch] = 1;
        if (stateExplicitlyClearedCache) {
            // 本请求主动清缓存：仅保留清缓存动作发生之后由并发请求新建、且未超过 clearCut 的会话
            for (const ch of Object.keys(bgpq)) {
                const bgV = bgpq[ch];
                const createdAt = __qrCreatedAt(bgV);
                const wasInSnap = snapG && Object.prototype.hasOwnProperty.call(snapG.pq, ch);
                if (!wasInSnap && (clearCut <= 0 || createdAt > clearCut)) mgPq[ch] = bgV;
            }
        } else {
            for (const ch of Object.keys(pqChSet)) {
                const sgV = sgpq[ch];
                const bgV = bgpq[ch];
                const delEntry = delMap && Object.prototype.hasOwnProperty.call(delMap, ch) ? delMap[ch] : undefined;
                const hasDelMark = delEntry !== undefined;
                const hasSnapCh = Boolean(snapG && Object.prototype.hasOwnProperty.call(snapG.pq, ch));
                const stateTouched = snapG ? (__canonJson(sgV) !== (hasSnapCh ? snapG.pq[ch] : "undefined")) : true;

                if (hasDelMark) {
                    // 显式删除：若落盘里已经是另一个新二维码会话，则不删新会话
                    const bgId = __qrSessId(bgV);
                    if (bgV !== undefined && bgId && delEntry && bgId !== delEntry) {
                        mgPq[ch] = bgV;
                    }
                    continue;
                }
                if (!stateTouched) {
                    // 本请求未改：完全采用最新落盘（新二维码不丢、已删除不复活）
                    if (bgV !== undefined) mgPq[ch] = bgV;
                    else if (!bg || !Object.keys(bg).length) mgPq[ch] = sgV;
                    continue;
                }
                if (sgV === undefined) {
                    if (bgV === undefined) continue;
                    // 代码路径直接 delete 但未打标：仅当落盘仍是加载时的同一会话才删，否则保留新会话
                    if (!snapG || !hasSnapCh || (__qrSessId(bgV) && __qrSessId(bgV) === snapG.pqIds[ch])) continue;
                    mgPq[ch] = bgV;
                    continue;
                }
                // state 主动写入/更新了该会话
                if (clearCut > 0) {
                    const ca = __qrCreatedAt(sgV);
                    if (ca > 0 && ca <= clearCut) continue; // 清缓存前的旧会话不复活
                }
                mgPq[ch] = sgV;
            }
        }
        mg.pendingQr = mgPq;
        return mg;
    }
    function __mergeStateOnSave(state, latest) {
        const st = (state && typeof state === "object") ? state : {};
        const base = (latest && typeof latest === "object") ? latest : null;
        const out = base ? Object.assign({}, base, st) : Object.assign({}, st);
        try { delete out.__baseSnap; delete out.__deletedQrIds; } catch (_) {}

        const snap = st.__baseSnap && typeof st.__baseSnap === "object" ? st.__baseSnap : null;
        const baseClearAt = base ? (Number(base.cacheClearedAt) || 0) : 0;
        const stateClearAt = Number(st.cacheClearedAt) || 0;
        const snapClearAt = snap ? (Number(snap.cacheClearedAt) || 0) : 0;
        const stateExplicitlyClearedCache = stateClearAt > snapClearAt;
        const clearCut = Math.max(baseClearAt, stateExplicitlyClearedCache ? stateClearAt : 0);
        out.cacheClearedAt = Math.max(baseClearAt, stateClearAt);
        const verOfCacheM = (m) => {
            if (!m || typeof m !== "object") return 0;
            const rawV = (m.versions && OUR_PLATFORM_ID && m.versions[OUR_PLATFORM_ID]) ? m.versions[OUR_PLATFORM_ID] : m.version;
            const mt = /(\d+)\s*$/.exec(String(rawV || ""));
            return mt ? parseInt(mt[1], 10) : 0;
        };
        const baseUcc = base && base.updateCheckCache ? base.updateCheckCache : null;
        const stUcc = st.updateCheckCache ? st.updateCheckCache : null;
        const selfJustCleared = (stateClearAt > baseClearAt);
        const stalePreClearSave = (stateClearAt < baseClearAt);
        if (selfJustCleared) {
            out.updateCheckCache = null;
        } else if (stalePreClearSave) {
            out.updateCheckCache = baseUcc;
        } else if (baseUcc && !stUcc) {
            out.updateCheckCache = baseUcc;
        } else if (baseUcc && stUcc) {
            const bAt = Number(baseUcc.at || 0) || 0;
            const sAt = Number(stUcc.at || 0) || 0;
            const bVer = verOfCacheM(baseUcc.manifest);
            const sVer = verOfCacheM(stUcc.manifest);
            const stAllowRb = Boolean(stUcc.manifest && stUcc.manifest.rollback === true);
            if (bAt > sAt || (bVer > sVer && !stAllowRb)) out.updateCheckCache = baseUcc;
            else out.updateCheckCache = stUcc;
        } else {
            out.updateCheckCache = stUcc || null;
        }

        if (snap) {
            if (state.panelGame === snap.panelGame && base && base.panelGame) out.panelGame = base.panelGame;
            if (state.deviceSpoof === snap.deviceSpoof && base && base.deviceSpoof !== undefined) out.deviceSpoof = base.deviceSpoof;
            if (Boolean(state.qrRemember) === snap.qrRemember && base) out.qrRemember = Boolean(base.qrRemember);
        }

        const bgGames = (base && isPlainObject(base.games)) ? base.games : {};
        const sgGames = isPlainObject(st.games) ? st.games : {};
        const mergedGames = Object.assign({}, bgGames, sgGames);
        const gids = {};
        for (const g of Object.keys(bgGames)) gids[g] = 1;
        for (const g of Object.keys(sgGames)) gids[g] = 1;
        for (const gid of Object.keys(gids)) {
            const bg = bgGames[gid];
            const sg = sgGames[gid];
            if (sg && !bg) {
                if (clearCut > 0) {
                    // 清缓存后新建的游戏桶也过滤掉清缓存前的残留二维码
                    mergedGames[gid] = __mergeGameState(null, sg, null, clearCut, false, (st.__deletedQrIds && st.__deletedQrIds[gid]) || null);
                } else {
                    mergedGames[gid] = sg;
                }
            } else if (!sg && bg) {
                mergedGames[gid] = bg;
            } else if (sg && bg) {
                const snapG = snap && snap.games ? snap.games[gid] : undefined;
                const delMap = st.__deletedQrIds && st.__deletedQrIds[gid] ? st.__deletedQrIds[gid] : null;
                mergedGames[gid] = __mergeGameState(bg, sg, snapG || null, clearCut, stateExplicitlyClearedCache, delMap);
            }
        }
        out.games = mergedGames;
        return out;
    }
    // 原子会话操作：仅在落盘最新状态中该渠道 pendingQr 仍是 sessId 对应会话时执行 fn 并立即落盘。
    // QX/SR/LN 同步 KV 读-改-写无 await 交错；PP 串入 _pendingFileWrite 队列（task 内部严禁调用 loadState/saveState/flushStateFile 防自锁）。
    async function __atomicQrMutate(state, gid, ch, sessId, fn) {
        if (typeof __loadStateRaw === "function" && typeof __saveStateRaw === "function") {
            let latest = null;
            try { latest = __loadStateRaw(); } catch (_) {}
            if (!latest || typeof latest !== "object") latest = JSON.parse(JSON.stringify(state || {}));
            const curP = latest.games && latest.games[gid] && latest.games[gid].pendingQr && latest.games[gid].pendingQr[ch];
            if (!curP || __qrSessId(curP) !== sessId) return { ok: false, mismatch: true };
            const r = fn(curP, latest);
            if (r === false) return { ok: false, kept: true };
            try { __saveStateRaw(latest); } catch (_) {}
            try {
                if (state && state.games && state.games[gid] && state.games[gid].pendingQr) {
                    state.games[gid].pendingQr = (latest.games[gid] && latest.games[gid].pendingQr) ? latest.games[gid].pendingQr : state.games[gid].pendingQr;
                }
            } catch (_) {}
            return Object.assign({ ok: true }, (r && typeof r === "object") ? r : {});
        }
        let out = { ok: false };
        const task = async () => {
            try {
                const raw = await __readPpStateFileRaw();
                let latest = null;
                if (raw) { try { latest = parseState(raw); } catch (_) {} }
                if (!latest || typeof latest !== "object") latest = JSON.parse(JSON.stringify(state || {}));
                const curP = latest.games && latest.games[gid] && latest.games[gid].pendingQr && latest.games[gid].pendingQr[ch];
                if (!curP || __qrSessId(curP) !== sessId) { out = { ok: false, mismatch: true }; return; }
                const r = fn(curP, latest);
                if (r === false) { out = { ok: false, kept: true }; return; }
                const outRaw = JSON.stringify(latest);
                try { globalThis.__NETEASE_LAST_STATE_RAW = outRaw; } catch (_) {}
                await writeStateFile(outRaw);
                try {
                    if (state && state.games && state.games[gid]) {
                        state.games[gid].pendingQr = (latest.games[gid] && latest.games[gid].pendingQr) ? latest.games[gid].pendingQr : {};
                    }
                } catch (_) {}
                out = Object.assign({ ok: true }, (r && typeof r === "object") ? r : {});
            } catch (e) {
                out = { ok: false, err: String((e && e.message) || e) };
            }
        };
        _pendingFileWrite = (_pendingFileWrite || Promise.resolve()).then(task, task);
        await flushStateFile();
        return out;
    }


    async function __readPpStateFileRaw() {
        const filePath = await getStateFilePath();
        if (!filePath || typeof File !== "function") return null;
        try {
            const f = File(filePath);
            const exists = typeof f.existsSync === "function" ? await f.existsSync() : await f.exists();
            if (!exists) return null;
            const raw = typeof f.readAsStringSync === "function" ? await f.readAsStringSync() : await f.readAsString();
            return (typeof raw === "string" && raw.length > 0) ? raw : null;
        } catch (_) { return null; }
    }
    async function flushStateFile() {
        const G = (typeof globalThis !== "undefined" ? globalThis : null) || {};
        try { if (G.__npFlushStuckUntil && Date.now() < G.__npFlushStuckUntil) return; } catch (_) {}
        const p = _pendingFileWrite;
        if (!p) return;
        let tm = null;
        let finished = false;
        try {
            await Promise.race([
                Promise.resolve(p).then(() => { finished = true; }, () => { finished = true; }),
                new Promise((res) => { tm = setTimeout(res, 500); }),
            ]);
        } catch (_) { finished = true; }
        if (tm) clearTimeout(tm);
        try { if (!finished) G.__npFlushStuckUntil = Date.now() + 10000; } catch (_) {}
    }
    async function loadState(context) {
        const ctx = context || _activeContext;
        try {
            if (ctx && isPlainObject(ctx.session) && Object.prototype.hasOwnProperty.call(ctx.session, SESSION_KEY)) {
                delete ctx.session[SESSION_KEY];
            }
        } catch (_) {}
        await flushStateFile();
        let st = null;
        const raw = await __readPpStateFileRaw();
        if (raw) {
            try { st = parseState(raw); } catch (_) { st = null; }
        }
        if (!st) {
            try {
                const cached = globalThis.__NETEASE_LAST_STATE_RAW;
                if (typeof cached === "string" && cached.length > 0) st = parseState(cached);
            } catch (_) {}
        }
        if (!st) st = makeDefaultState();
        return __attachBaseSnap(st);
    }
    function saveState(state) {
        try {
            const ctx = _activeContext;
            if (ctx && isPlainObject(ctx.session) && Object.prototype.hasOwnProperty.call(ctx.session, SESSION_KEY)) {
                delete ctx.session[SESSION_KEY];
            }
        } catch (_) {}
        const task = async () => {
            const latestRaw = await __readPpStateFileRaw();
            let latest = null;
            if (latestRaw) {
                try { latest = parseState(latestRaw); } catch (_) { latest = null; }
            }
            const merged = __mergeStateOnSave(state, latest);
            const outRaw = JSON.stringify(merged);
            try { globalThis.__NETEASE_LAST_STATE_RAW = outRaw; } catch (_) {}
            await writeStateFile(outRaw);
        };
        _pendingFileWrite = (_pendingFileWrite || Promise.resolve()).then(task, task);
        return true;
    }


    function __qrAnchorCount1336(h, a) {
        var c = 0, i = 0;
        while ((i = h.indexOf(a, i)) !== -1) { c++; i += a.length; }
        return c;
    }
    function __qrSliceBetween1336(h, startA, endA, newCode) {
        var sc = __qrAnchorCount1336(h, startA);
        var ec = __qrAnchorCount1336(h, endA);
        if (sc !== 1 || ec !== 1) throw new Error("1336 front anchor count mismatch: " + startA + " (" + sc + ") / " + endA + " (" + ec + ")");
        var s = h.indexOf(startA);
        var e = h.indexOf(endA, s + startA.length);
        if (e <= s) throw new Error("1336 front anchor order mismatch: " + startA);
        var body = newCode.endsWith("\n") ? newCode : (newCode + "\n");
        return h.slice(0, s) + body + h.slice(e);
    }
    function __patchFrontHtml1336(html) {
        var h = String(html || "");
        var hasAsyncApi = __qrAnchorCount1336(h, "async function api(p,opt){") === 1;
        var hasFnApi = !hasAsyncApi && __qrAnchorCount1336(h, "function api(p,opt){") === 1;
        if (hasFnApi === hasAsyncApi) throw new Error("1336 api anchor missing or ambiguous");
        h = __qrSliceBetween1336(h, hasFnApi ? "function api(p,opt){" : "async function api(p,opt){", "function renderAll(st){", "async function api(p,opt){\n  const rel=PANEL_PREFIX+\"/api/\"+withGame(p);\n  const method=String((opt&&opt.method)||\"GET\").toUpperCase();\n  const isQr=p.indexOf(\"qr/\")===0;\n  const isPost=method!==\"GET\";\n  const timeoutMs=isQr?48000:(isPost?25000:15000);\n  const inflight=window.__apiInflightGet1336||(window.__apiInflightGet1336={});\n  const key=method+\" \"+rel;\n  if(!isPost&&!isQr&&inflight[key])return inflight[key];\n  const runP=(async function(){\n    let ac=null,timer=null;\n    try{\n      const o=Object.assign({},opt||{});\n      if(typeof AbortController!==\"undefined\"){\n        ac=new AbortController();\n        o.signal=ac.signal;\n        if(opt&&opt.signal){try{opt.signal.addEventListener(\"abort\",function(){try{ac.abort();}catch(e){}});}catch(e){}}\n      }\n      const work=(async function(){\n        const r=await fetch(rel,o);\n        const t=await r.text();\n        let parsed=null;\n        try{parsed=JSON.parse(t);}catch(e){throw new Error(\"面板响应格式异常，请稍后重试\");}\n        return parsed;\n      })();\n      work.catch(function(){});\n      const guard=new Promise(function(_,rej){\n        timer=setTimeout(function(){\n          if(ac){try{ac.abort();}catch(e){}}\n          const err=new Error(\"连接面板超时，请稍后重试\");err.clientTimeout=true;rej(err);\n        },timeoutMs);\n      });\n      const parsed=await Promise.race([work,guard]);\n      if(typeof setConnBadge===\"function\"){try{setConnBadge(true);}catch(e){}}\n      return parsed;\n    }catch(e){\n      if(e&&e.clientTimeout)throw new Error(\"连接面板超时，正在自动恢复\");\n      const msg=String(e&&e.message||e||\"\");\n      if(e&&e.name===\"AbortError\")throw new Error(\"请求已取消或超时，正在重试\");\n      if(/Load failed|NetworkError|Failed to fetch|network/i.test(msg))throw new Error(\"网络连接波动，正在自动恢复\");\n      throw new Error(msg?msg.slice(0,60):\"请求失败，请稍后重试\");\n    }finally{\n      if(timer)clearTimeout(timer);\n    }\n  })();\n  if(!isPost&&!isQr){\n    inflight[key]=runP;\n    const clearK=function(){if(inflight[key]===runP)delete inflight[key];};\n    runP.then(clearK,clearK);\n  }\n  return runP;\n}\n");
        var openEnd = __qrAnchorCount1336(h, "function openHuaweiWeb(){") === 1 ? "function openHuaweiWeb(){" : "async function pollLoop(";
        h = __qrSliceBetween1336(h, "async function openQr(ch,name", openEnd, "async function openQr(ch,name,isAuto,webWin){\n  var prevExp=isAuto?(qrS1336().expCnt||0):0;\n  closeQr();\n  var st=qrS1336();\n  st.expCnt=prevExp;st.recFail=0;st.netFail=0;st.done=false;st.ch=ch;st.name=name||ch;st.lastResume=0;\n  window.__qrAutoExp={};\n  activeQrCh=ch;try{qrMeta={ch:ch,name:name||ch};}catch(e){}try{qrGen=st.gen;}catch(e){}\n  var gen=st.gen;\n  const closeWin=function(){if(webWin){try{webWin.close();}catch(e){}}};\n  document.getElementById(\"qrTitle\").textContent=curGameName+\" · \"+(name||ch);\n  document.getElementById(\"qrBox\").innerHTML=\"正在获取二维码...\";\n  document.getElementById(\"qrBox\").style.display=\"\";\n  document.getElementById(\"qrStatus\").textContent=\"初始化中...\";\n  document.getElementById(\"qrTip\").textContent=\"\";\n  document.getElementById(\"qrWebBtn\").style.display=\"none\";\n  var _gb=document.getElementById(\"qrGrantBtn\");if(_gb){_gb.disabled=false;_gb.style.display=\"none\";}\n  var _mrb0=document.getElementById(\"qrManualRefreshBtn\");if(_mrb0)_mrb0.style.display=\"\";\n  document.getElementById(\"qrModal\").classList.add(\"open\");\n  try{\n    const r=await api(\"qr/start?ch=\"+encodeURIComponent(ch));\n    if(gen!==qrS1336().gen||activeQrCh!==ch){closeWin();return;}\n    if(!r||!r.ok){\n      closeWin();\n      document.getElementById(\"qrStatus\").textContent=\"二维码生成失败：\"+((r&&(r.error||r.msg))||\"未知错误\");\n      document.getElementById(\"qrBox\").innerHTML=\"\";\n      if(r&&r.webUrl){const wb=document.getElementById(\"qrWebBtn\");if(wb){wb.href=r.webUrl;wb.textContent=r.webLabel||\"网页登录\";if(String(r.webUrl).indexOf(\"http\")===0)wb.setAttribute(\"target\",\"_blank\");else wb.removeAttribute(\"target\");wb.style.display=\"inline-flex\";}}\n      var _mrbE=document.getElementById(\"qrManualRefreshBtn\");if(_mrbE)_mrbE.style.display=\"inline-block\";\n      st.done=true;\n      return;\n    }\n    if(r.kind===\"img\")document.getElementById(\"qrBox\").innerHTML='<img src=\"'+r.qrImg+'\" alt=\"扫码登录二维码\">';\n    else document.getElementById(\"qrBox\").innerHTML=QR.renderSvg(r.qrText);\n    document.getElementById(\"qrTip\").textContent=r.tip||\"\";\n    document.getElementById(\"qrStatus\").textContent=\"等待扫码确认...\";\n    if(r.webUrl){const wb=document.getElementById(\"qrWebBtn\");wb.href=r.webUrl;wb.textContent=r.webLabel||\"本机网页登录\";if(String(r.webUrl).indexOf(\"http\")===0)wb.setAttribute(\"target\",\"_blank\");else wb.removeAttribute(\"target\");wb.style.display=\"inline-flex\";}\n    if(webWin){if(r.webUrl){try{webWin.location.href=new URL(r.webUrl,location.origin).href;}catch(e){closeWin();}}else closeWin();}\n    var _mrb2=document.getElementById(\"qrManualRefreshBtn\");if(_mrb2)_mrb2.style.display=\"inline-block\";\n    pollLoop();\n  }catch(e){\n    closeWin();\n    if(gen!==qrS1336().gen||activeQrCh!==ch)return;\n    document.getElementById(\"qrStatus\").textContent=\"获取二维码异常：\"+String(e&&e.message||e).slice(0,60)+\"，请点击「刷新二维码」重试\";\n    var _mrbC=document.getElementById(\"qrManualRefreshBtn\");if(_mrbC)_mrbC.style.display=\"inline-block\";\n    st.done=true;\n  }\n}\n");
        var pollEnd = __qrAnchorCount1336(h, "function openOppo(){") === 1 ? "function openOppo(){" : "let ucCdTimer=";
        h = __qrSliceBetween1336(h, "async function pollLoop(", pollEnd, "function qrS1336(){\n  if(!window.__qrS1336)window.__qrS1336={gen:0,seq:0,done:false,running:false,timer:null,expCnt:0,recFail:0,netFail:0,lastResume:0,ch:null,name:\"\"};\n  return window.__qrS1336;\n}\nfunction __qrSched1336(fn,ms,gen,ch){\n  var st=qrS1336();\n  if(st.timer)clearTimeout(st.timer);\n  var t=setTimeout(function(){\n    if(st.timer===t)st.timer=null;\n    if(pollTimer===t)pollTimer=null;\n    var cur=qrS1336();\n    if(cur.gen!==gen||activeQrCh!==ch)return;\n    try{fn();}catch(e){}\n  },ms);\n  st.timer=t;pollTimer=t;\n  return t;\n}\nasync function pollLoop(){\n  if(!activeQrCh)return;\n  var st=qrS1336();\n  if(st.done||st.running)return;\n  const ch=activeQrCh;\n  const gen=st.gen;\n  const seq=++st.seq;\n  st.running=true;polling=true;st.pollStart=Date.now();\n  try{\n    const r=await api(\"qr/poll?ch=\"+encodeURIComponent(ch));\n    if(activeQrCh!==ch||st.gen!==gen||st.seq!==seq||st.done)return;\n    if(r&&r.status===\"need_grant\"){\n      st.done=true;\n      var _qb2=document.getElementById(\"qrBox\");if(_qb2)_qb2.style.display=\"none\";\n      document.getElementById(\"qrWebBtn\").style.display=\"none\";\n      document.getElementById(\"qrStatus\").textContent=r.msg||\"该账号尚未授权此游戏，请点击「确认授权」继续\";\n      if(r.tip)document.getElementById(\"qrTip\").textContent=r.tip;\n      var _gb2=document.getElementById(\"qrGrantBtn\");if(_gb2){_gb2.disabled=false;_gb2.style.display=\"inline-block\";}\n      return;\n    }\n    if(r&&r.status===\"ok\"){\n      st.done=true;\n      try{curSelCh=ch;}catch(e){}\n      document.getElementById(\"qrStatus\").textContent=\"登录成功：\"+(r.nick||\"\");\n      if(typeof toast===\"function\"){try{toast(\"登录成功，请重新登录 \"+curGameName);}catch(e){}}\n      setTimeout(function(){if(qrS1336().gen===gen&&activeQrCh===ch){closeQr();if(typeof refresh===\"function\")refresh();}},900);\n      return;\n    }\n    if(r&&r.status===\"expired\"){\n      var mExp=String(r.msg||\"\");\n      var isCancel=r.code===\"canceled\"||mExp.indexOf(\"取消\")>=0;\n      if(!isCancel&&(st.expCnt||0)<1){\n        st.expCnt=(st.expCnt||0)+1;\n        document.getElementById(\"qrStatus\").textContent=\"二维码已过期，正在自动换新…\";\n        __qrSched1336(function(){openQr(ch,st.name||ch,true);},800,gen,ch);\n        return;\n      }\n      st.done=true;\n      document.getElementById(\"qrStatus\").textContent=(mExp||\"二维码已过期\")+(mExp.indexOf(\"刷新二维码\")>=0?\"\":\"（请点击「刷新二维码」）\");\n      var _mrbe=document.getElementById(\"qrManualRefreshBtn\");if(_mrbe)_mrbe.style.display=\"inline-block\";\n      return;\n    }\n    if(r&&r.status===\"error\"){\n      var isRetry=(r.code===\"retry\"||r.recoverable===true);\n      if(isRetry){\n        st.recFail=(st.recFail||0)+1;\n        if(st.recFail<=12){\n          document.getElementById(\"qrStatus\").textContent=r.msg||\"正在自动恢复登录…\";\n          __qrSched1336(pollLoop,2200,gen,ch);\n          return;\n        }\n      }\n      st.done=true;\n      document.getElementById(\"qrStatus\").textContent=(r.msg||r.error||\"登录失败\")+\"（请点击「刷新二维码」重试）\";\n      var _mrber=document.getElementById(\"qrManualRefreshBtn\");if(_mrber)_mrber.style.display=\"inline-block\";\n      return;\n    }\n    if(r&&r.status===\"scanned\"){\n      st.recFail=0;st.netFail=0;\n      document.getElementById(\"qrStatus\").textContent=r.msg||\"已扫码，请在手机上确认...\";\n      __qrSched1336(pollLoop,1500,gen,ch);\n      return;\n    }\n    st.recFail=0;st.netFail=0;\n    if(r&&r.msg)document.getElementById(\"qrStatus\").textContent=r.msg;\n    else{\n      var curTxt=document.getElementById(\"qrStatus\").textContent||\"\";\n      if(curTxt.indexOf(\"等待扫码\")!==0&&curTxt.indexOf(\"已扫码\")!==0&&curTxt.indexOf(\"登录成功\")!==0)document.getElementById(\"qrStatus\").textContent=\"等待扫码确认...\";\n    }\n    __qrSched1336(pollLoop,(ch===\"myapp\"||ch===\"myapp_qq\")?1200:((ch===\"huawei\"||ch===\"honor_sdk\")?600:1500),gen,ch);\n  }catch(e){\n    if(activeQrCh!==ch||st.gen!==gen||st.seq!==seq||st.done)return;\n    st.netFail=(st.netFail||0)+1;\n    document.getElementById(\"qrStatus\").textContent=String(e&&e.message||\"网络波动\").slice(0,36)+\"（自动重试中，第\"+st.netFail+\"次）\";\n    __qrSched1336(pollLoop,Math.min(4000,1500+st.netFail*400),gen,ch);\n  }finally{\n    if(st.seq===seq){st.running=false;polling=false;}\n  }\n}\nfunction closeQr(){\n  var _gb3=document.getElementById(\"qrGrantBtn\");if(_gb3)_gb3.style.display=\"none\";\n  var _qb3=document.getElementById(\"qrBox\");if(_qb3)_qb3.style.display=\"\";\n  var st=qrS1336();\n  st.gen++;try{qrGen=st.gen;}catch(e){}\n  st.seq++;st.done=true;st.active=null;st.ch=null;st.running=false;\n  if(st.timer){clearTimeout(st.timer);st.timer=null;}\n  activeQrCh=null;polling=false;\n  if(pollTimer){clearTimeout(pollTimer);pollTimer=null;}\n  document.getElementById(\"qrModal\").classList.remove(\"open\");\n}\nfunction resumeQrPoll(){\n  if(!activeQrCh)return;\n  if(typeof document!==\"undefined\"&&document.hidden)return;\n  var st=qrS1336();\n  if(st.done)return;\n  var now=Date.now();\n  var isLongResume=(activeQrCh==='huawei'||activeQrCh==='honor_sdk');\n  if(isLongResume&&st.running&&st.pollStart&&(now-st.pollStart)<12000)return;\n  if(now-st.lastResume<400)return;\n  st.lastResume=now;\n  if(st.timer){clearTimeout(st.timer);st.timer=null;}\n  if(pollTimer){clearTimeout(pollTimer);pollTimer=null;}\n  st.seq++;st.running=false;polling=false;\n  pollLoop();\n}\nif(typeof window!==\"undefined\"&&!window.__qrResumeBound1336){\n  window.__qrResumeBound1336=true;\n  var __qrResumeEvt1336=function(){setTimeout(function(){try{resumeQrPoll();}catch(e){}},250);};\n  if(typeof document!==\"undefined\")document.addEventListener(\"visibilitychange\",function(){if(!document.hidden)__qrResumeEvt1336();});\n  window.addEventListener(\"pageshow\",__qrResumeEvt1336);\n  window.addEventListener(\"focus\",__qrResumeEvt1336);\n}\n");
        h = __qrSliceBetween1336(h, "async function confirmQrGrant(){", "function qrManualRefresh(){", "async function confirmQrGrant(){\n  var ch=activeQrCh;if(!ch)return;\n  var st=qrS1336();var gen=st.gen;\n  var gb=document.getElementById(\"qrGrantBtn\");if(gb)gb.disabled=true;\n  try{\n    var r=await api(\"qr/poll?ch=\"+encodeURIComponent(ch)+\"&confirm=1\");\n    if(activeQrCh!==ch||st.gen!==gen)return;\n    if(r&&r.status===\"ok\"){\n      st.done=true;\n      try{curSelCh=ch;}catch(e){}\n      document.getElementById(\"qrStatus\").textContent=\"登录成功：\"+(r.nick||\"\");\n      if(typeof toast===\"function\")toast(\"登录成功，请重新登录 \"+curGameName);\n      setTimeout(function(){if(st.gen===gen){closeQr();if(typeof refresh===\"function\")refresh();}},900);\n    }else if(r&&r.status===\"expired\"){\n      st.done=true;\n      document.getElementById(\"qrStatus\").textContent=(r.msg||\"登录已过期\")+\"（请点击「刷新二维码」）\";\n      if(gb){gb.disabled=true;gb.style.display=\"none\";}\n      var _mrbG=document.getElementById(\"qrManualRefreshBtn\");if(_mrbG)_mrbG.style.display=\"inline-block\";\n    }else{\n      document.getElementById(\"qrStatus\").textContent=(r&&(r.msg||r.error))||\"授权未完成，正在重试…\";\n      if(gb)gb.disabled=false;\n      st.done=false;st.running=false;polling=false;\n      __qrSched1336(pollLoop,2000,gen,ch);\n    }\n  }catch(e){\n    if(activeQrCh!==ch||st.gen!==gen)return;\n    if(gb)gb.disabled=false;\n    document.getElementById(\"qrStatus\").textContent=\"请求异常：\"+String(e&&e.message||e).slice(0,40);\n    st.done=false;st.running=false;polling=false;\n    __qrSched1336(pollLoop,2500,gen,ch);\n  }\n}\n");
        h = __qrSliceBetween1336(h, "function qrManualRefresh(){", "let m233Cap=null", "function qrManualRefresh(){if(activeQrCh){window.__qrAutoExp={};openQr(activeQrCh,curGameName||activeQrCh,false);}}\n");
        var ucOld = '  else if(s.dataset.act==="oppo_sub")selectOppoSub(s.value);\n});';
        var ucNew = '  else if(s.dataset.act==="oppo_sub")selectOppoSub(s.value);\n  else if(s.dataset.act==="uc_sub"){if(typeof selectUcSub==="function")selectUcSub(s.value);}\n});';
        if (__qrAnchorCount1336(h, ucOld) !== 1) throw new Error("1336 uc_sub change anchor not found uniquely");
        h = h.replace(ucOld, ucNew);
        function __patchOppoQrFront1343(src) {
            var code = "!function(){if(\"undefined\"!=typeof window&&!window.__oppoQr1343Installed){window.__oppoQr1343Installed=!0;var e=\"4060aaa7cc8011b8664cb83cf655c3c0\",t=\"https://cap-sec-gl.heytapmobi.com\",o=[\"https://id.heytap.com\",\"https://id.oppo.com\"],n={gen:-1,mode:\"\",afterScan:!1,submitting:!1,capAppId:\"\",capMounted:!1,capInst:null,capLoadingPromise:null,idUrl:\"\",idMountedGen:-1,mcPort:null,pendRetryCnt:0};window.addEventListener(\"message\",function(e){if(\"oppo\"===activeQrCh&&\"identify\"===n.mode&&-1!==o.indexOf(e.origin)){var t=el(\"oppoIdFrame1343\");if(t&&t.contentWindow&&e.source===t.contentWindow)if(\"[MessageChannelDelegator-name]: identify$$channel_loaded$$\"===e.data)try{var i=new MessageChannel;t.contentWindow.postMessage(\"[MessageChannelDelegator-name]: identify$$message_channel_port_passed$$\",e.origin,[i.port2]),closeMcPort(),n.mcPort=i.port1,n.submitting||setStatus(\"完成账号安全验证\"),i.port1.onmessage=function(e){onPortMessage(e.data)},i.port1.start&&i.port1.start()}catch(e){setStatus(\"安全组件连接异常，请点下方「重新加载」重试\")}else e.data&&\"object\"==typeof e.data&&onPortMessage(e.data)}});var i=window.pollLoop,r=window.closeQr,a=window.resumeQrPoll,s=window.openQr;window.__oppoQr1343Debug={ui:n,handleResult:handleResult},pollLoop=pollLoop1343,window.pollLoop=pollLoop1343,closeQr=closeQr1343,window.closeQr=closeQr1343,resumeQrPoll=resumeQrPoll1343,window.resumeQrPoll=resumeQrPoll1343,\"function\"==typeof s&&(openQr=openQr1343,window.openQr=openQr1343)}function st(){return qrS1336()}function el(e){return document.getElementById(e)}function setStatus(e){var t=el(\"qrStatus\");if(t){var o=String(e||\"\");t.textContent=o,t.style.display=o?\"\":\"none\"}}function setTip(e){var t=el(\"qrTip\");if(t){var o=String(e||\"\");t.textContent=o,t.style.display=o?\"\":\"none\"}}function escHtml(e){return String(null==e?\"\":e).replace(/&/g,\"&amp;\").replace(/<\/g,\"&lt;\").replace(/>/g,\"&gt;\").replace(/\"/g,\"&quot;\")}function ensureModalClass(e){var t=el(\"qrModal\");if(t)if(e&&\"oppo\"===activeQrCh)ensureStyle(),-1===t.className.indexOf(\"oppo-qr-min\")&&(t.className=(t.className+\" oppo-qr-min\").trim());else{-1!==t.className.indexOf(\"oppo-qr-min\")&&(t.className=t.className.replace(/\\s*oppo-qr-min\\b/g,\"\"));var o=el(\"qrStatus\");o&&\"none\"===o.style.display&&(o.style.display=\"\");var n=el(\"qrTip\");n&&\"none\"===n.style.display&&(n.style.display=\"\")}}function ensureStyle(){if(!el(\"oppoQrMinCss1343\")){var e=document.createElement(\"style\");e.id=\"oppoQrMinCss1343\",e.textContent=\"#qrModal.oppo-qr-min #qrBox{display:flex;justify-content:center;align-items:center;padding:0;margin:8px auto 2px auto;min-height:0}#qrModal.oppo-qr-min #qrBox>img,#qrModal.oppo-qr-min #qrBox>svg{width:206px!important;height:206px!important;display:block;border-radius:16px;background:#fff;padding:12px;border:1px solid rgba(15,23,42,0.07);box-shadow:0 6px 22px rgba(15,23,42,0.05);box-sizing:content-box}#qrModal.oppo-qr-min #qrStatus{font-size:15px;font-weight:600;color:#1e293b;line-height:1.5;margin-top:10px}#qrModal.oppo-qr-min #qrTip{font-size:12px;color:#64748b;line-height:1.6;margin-top:5px;min-height:0}#qrModal.oppo-qr-min .btns{gap:10px;margin-top:14px}@keyframes oppoSpin1343{to{transform:rotate(360deg)}}.oppo-spin1343{width:28px;height:28px;border-radius:50%;border:3px solid #e0e7ff;border-top-color:#6366f1;animation:oppoSpin1343 0.8s linear infinite;margin:0 auto 12px auto}\",(document.head||document.documentElement).appendChild(e)}}function stopPollTimer(){var e=st();e.timer&&(clearTimeout(e.timer),e.timer=null),\"undefined\"!=typeof pollTimer&&pollTimer&&(clearTimeout(pollTimer),pollTimer=null)}function ensureBox(){ensureModalClass(!0),ensureStyle();var e=el(\"oppoExtraBox1343\");if(!e){var t=el(\"qrTip\");if(!t||!t.parentNode)return null;(e=document.createElement(\"div\")).id=\"oppoExtraBox1343\",e.style.display=\"none\",e.style.width=\"100%\",e.style.maxWidth=\"392px\",e.style.margin=\"6px auto 0 auto\",t.parentNode.insertBefore(e,t.nextSibling)}return e}function closeMcPort(){if(n.mcPort){try{n.mcPort.close&&n.mcPort.close()}catch(e){}n.mcPort=null}}function hideQr(){var e=el(\"qrBox\");e&&(e.style.display=\"none\")}function showQr(){var e=el(\"qrBox\");e&&\"oppo\"===activeQrCh&&(e.style.display=\"\")}function clearBox(){var e=el(\"oppoExtraBox1343\");e&&(e.style.display=\"none\",e.innerHTML=\"\")}function cleanupExtra(){closeMcPort(),n.mode=\"\",n.submitting=!1,n.capMounted=!1,n.capInst=null,n.idMountedGen=-1,n.idUrl=\"\",n.pendRetryCnt=0,clearBox(),showQr()}function renderStatusCard(e,t,o){var n=ensureBox();if(n){hideQr(),n.style.display=\"block\";var i=\"check\"===e?'<div style=\"width:48px;height:48px;border-radius:50%;background:#ecfdf3;display:flex;align-items:center;justify-content:center;margin:0 auto 14px auto\"><svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#16a34a\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><polyline points=\"20 6 9 17 4 12\"><\/polyline><\/svg><\/div>':'<div class=\"oppo-spin1343\"><\/div>';n.innerHTML='<div data-min-card=\"'+e+'\" style=\"background:#f8f9fc;border:1px solid rgba(15,23,42,0.05);border-radius:20px;padding:34px 18px;text-align:center\">'+i+'<div id=\"oppoProgText1343\" style=\"font-size:14px;font-weight:500;color:#334155;line-height:1.5\">'+escHtml(t)+\"<\/div>\"+(o?'<div style=\"font-size:12px;color:#64748b;margin-top:6px;line-height:1.5\">'+escHtml(o)+\"<\/div>\":\"\")+\"<\/div>\"}}function mountCaptcha(o,i){n.afterScan=!0,hideQr();var r=ensureBox();if(r&&(r.style.display=\"block\",i||!n.capMounted||n.gen!==o||!el(\"oppoCapTarget1343\"))){n.capMounted=!0,n.capInst=null,r.innerHTML='<div data-min-captcha=\"1\" style=\"background:#f8f9fc;border:1px solid rgba(15,23,42,0.05);border-radius:20px;padding:16px 12px 10px;text-align:center\"><div id=\"oppoCapTarget1343\" style=\"width:280px;margin:0 auto;min-height:40px\"><\/div><div id=\"oppoCapHint1343\" style=\"font-size:12px;color:#64748b;margin-top:10px;line-height:1.5\">拖动滑块完成验证后自动登录<\/div><button type=\"button\" id=\"oppoCapReload1343\" style=\"background:none;border:none;color:#6366f1;font-size:12px;padding:8px 10px 2px;cursor:pointer\">重新加载滑块<\/button><\/div>';var a=el(\"oppoCapReload1343\");a&&(a.onclick=function(){\"oppo\"===activeQrCh&&(setStatus(\"正在重新加载人机验证…\"),mountCaptcha(o,!0))}),(window._dx&&\"function\"==typeof window._dx.Captcha?Promise.resolve(!0):(n.capLoadingPromise||(n.capLoadingPromise=new Promise(function(e,t){var o=document.createElement(\"script\");o.src=\"https://cap-sec-gl.heytapmobi.com/dx-captcha/index.js\",o.async=!0;var i=setTimeout(function(){n.capLoadingPromise=null,t(new Error(\"加载人机验证组件超时\"))},2e4);o.onload=function(){clearTimeout(i),n.capLoadingPromise=null,window._dx&&\"function\"==typeof window._dx.Captcha?e(!0):t(new Error(\"人机验证组件未就绪\"))},o.onerror=function(){clearTimeout(i),n.capLoadingPromise=null,t(new Error(\"人机验证脚本加载失败\"))},(document.head||document.body||document.documentElement).appendChild(o)})),n.capLoadingPromise)).then(function(){if(\"oppo\"===activeQrCh&&st().gen===o&&\"captcha\"===n.mode){var i=el(\"oppoCapTarget1343\");if(i){i.innerHTML=\"\";try{n.capInst=window._dx.Captcha(i,{appId:n.capAppId||e,language:\"zh_CN\",width:280,isSaaS:!1,apiServer:t,constIDServer:t+\"/udid/c1\",constID_js:t+\"/dx-captcha/libs/const-id.js\",ua_js:t+\"/dx-captcha/libs/greenseer.js\",publicPath:t+\"/dx-captcha/\",style:\"embed\",constID_options:{iframeUrl:!1},de:null,voiceLanguage:\"cn\",showVoice:!1,success:function(e){!function(e,t){if(!n.submitting&&\"oppo\"===activeQrCh&&st().gen===t){n.submitting=!0,n.mode=\"progress\",stopPollTimer(),setStatus(\"人机验证已通过，正在确认登录…\"),setTip(\"\"),renderStatusCard(\"spin\",\"正在提交验证并确认授权…\",\"\");var o=JSON.stringify({success:!0,provider:\"DINGXIANG\",result:JSON.stringify({ret:0,ticket:e})});api(\"uc/oppo_captcha\",{method:\"POST\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify({captchaCode:o})}).then(function(e){\"oppo\"===activeQrCh&&st().gen===t&&(n.submitting=!1,e&&\"need_captcha\"===e.status?n.capMounted=!1:!e||\"pending\"!==e.status&&\"resume\"!==e.code||(n.mode=\"\"),handleResult(e,t))},function(e){if(\"oppo\"===activeQrCh&&st().gen===t){n.submitting=!1,n.mode=\"captcha\",n.capMounted=!1,mountCaptcha(t,!0),setStatus(\"网络波动，请重新完成验证\");var o=el(\"oppoCapHint1343\");o&&(o.textContent=\"网络异常：\"+String(e&&e.message||e).slice(0,24)+\"，请重新完成滑块\")}})}}(e,o)},fail:function(){var e=el(\"oppoCapHint1343\");e&&(e.textContent=\"未通过验证，请拖动拼图对准缺口后再试一次\")}})}catch(e){var r=el(\"oppoCapHint1343\");r&&(r.textContent=\"滑块初始化失败，请点击下方「重新加载滑块」\")}}}}).catch(function(e){if(\"oppo\"===activeQrCh&&st().gen===o){var t=el(\"oppoCapHint1343\");t&&(t.textContent=\"验证组件加载失败（\"+String(e&&e.message||e).slice(0,20)+\"），请检查网络后重试\")}})}}function onPortMessage(e){if(\"oppo\"===activeQrCh&&\"identify\"===n.mode)if(\"validate_success\"===(e=e||{}).type){if(!e.ticket)return void setStatus(\"验证结果未包含登录凭证，请点下方「重新加载」重试\");if(n.submitting)return;n.submitting=!0,stopPollTimer(),closeMcPort();var t=st().gen;n.mode=\"progress\",setStatus(\"安全验证已通过，正在登录游戏…\"),setTip(\"\"),renderStatusCard(\"spin\",\"安全验证已通过，正在登录游戏…\",\"\"),api(\"uc/oppo_ticket\",{method:\"POST\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify({ticket:String(e.ticket)})}).then(function(e){\"oppo\"===activeQrCh&&st().gen===t&&(n.submitting=!1,e&&\"pending\"===e.status&&(n.mode=\"\"),handleResult(e,t))},function(e){\"oppo\"===activeQrCh&&st().gen===t&&(n.submitting=!1,n.mode=\"\",clearBox(),showQr(),setStatus(\"网络波动（\"+String(e&&e.message||e).slice(0,20)+\"），正在自动恢复…\"),st().running=!1,polling=!1,__qrSched1336(function(){pollLoop()},2e3,t,\"oppo\"))})}else\"close\"===e.type&&setStatus(\"验证窗口已关闭，如未完成验证请点下方「重新加载」\")}function handleResult(t,o){if(\"oppo\"===activeQrCh&&st().gen===o&&!st().done){var i=st(),r=\"oppo\";if(t&&\"need_captcha\"===t.status)return n.gen=o,n.mode=\"captcha\",n.afterScan=!0,n.capAppId=t.captchaAppId||e,i.running=!1,polling=!1,stopPollTimer(),setStatus(\"请完成安全验证\"),setTip(\"\"),void mountCaptcha(o,!1);if(t&&\"need_identify\"===t.status)return n.gen=o,n.mode=\"identify\",n.afterScan=!0,i.running=!1,polling=!1,stopPollTimer(),setStatus(\"完成账号安全验证\"),setTip(\"\"),void function(e,t){n.afterScan=!0,hideQr();var o=ensureBox();if(o){var i=String(e.identifyUrl||\"\");if(!i)return o.style.display=\"block\",o.innerHTML=\"\",void setStatus(\"未获取到安全验证地址，请点击「刷新二维码」重试\");if(o.style.display=\"block\",n.idMountedGen!==t||n.idUrl!==i||!el(\"oppoIdFrame1343\")){n.idMountedGen=t,n.idUrl=i,closeMcPort(),o.innerHTML='<div data-min-identify=\"1\" style=\"background:#ffffff;border:1px solid rgba(15,23,42,0.08);border-radius:18px;overflow:hidden;box-shadow:0 4px 18px rgba(15,23,42,0.04)\"><iframe id=\"oppoIdFrame1343\" title=\"OPPO 安全验证\" style=\"width:100%;height:492px;border:0;background:#fff;display:block;margin:0;padding:0\" allow=\"camera; microphone; fullscreen\"><\/iframe><div style=\"display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-top:1px solid rgba(15,23,42,0.05);background:#fcfcfd\"><button type=\"button\" id=\"oppoIdReload1343\" style=\"background:none;border:none;color:#64748b;font-size:12px;padding:2px 0;cursor:pointer\">重新加载<\/button><a id=\"oppoIdOpenExt1343\" target=\"_blank\" rel=\"noopener noreferrer\" style=\"color:#64748b;font-size:12px;text-decoration:none;padding:2px 0\">浏览器打开 ↗<\/a><\/div><\/div>';var r=el(\"oppoIdFrame1343\");r&&(r.src=i);var a=el(\"oppoIdOpenExt1343\");a&&(a.href=i);var s=el(\"oppoIdReload1343\");s&&(s.onclick=function(){closeMcPort(),n.idMountedGen=-1;var e=el(\"oppoIdFrame1343\");e&&n.idUrl&&(e.src=n.idUrl,n.idMountedGen=st().gen,setStatus(\"正在重新加载安全验证…\"))})}}}(t,o);if(t&&\"scanned\"===t.status)return n.afterScan=!0,n.mode=\"scanned\",i.recFail=0,i.netFail=0,n.pendRetryCnt=0,i.running=!1,polling=!1,stopPollTimer(),setStatus(\"\"),setTip(\"\"),renderStatusCard(\"check\",\"扫码成功，请在手机上确认\",\"确认后将自动继续登录，无需重复扫码\"),void __qrSched1336(function(){pollLoop()},1500,o,r);if(t&&\"pending\"===t.status&&!t.code)return n.afterScan=!1,cleanupExtra(),setStatus(t.msg||\"等待扫码确认...\"),setTip(t.tip||\"请使用手机，进入「设置-账号」扫码登录\"),void __qrSched1336(function(){pollLoop()},1500,o,r);if(t&&\"need_grant\"===t.status){i.done=!0,cleanupExtra();var a=el(\"qrBox\");a&&(a.style.display=\"none\");var s=el(\"qrWebBtn\");s&&(s.style.display=\"none\"),setStatus(t.msg||\"该账号尚未授权此游戏，请点击「确认授权」继续\"),t.tip&&setTip(t.tip);var p=el(\"qrGrantBtn\");p&&(p.disabled=!1,p.style.display=\"inline-block\")}else if(t&&\"ok\"===t.status){i.done=!0;try{curSelCh=r}catch(e){}hideQr(),clearBox(),setStatus(\"登录成功：\"+(t.nick||\"\")),setTip(\"\");var l=ensureBox();if(l&&(l.style.display=\"block\",l.innerHTML='<div style=\"padding:22px 16px;text-align:center;background:#f8f9fc;border:1px solid rgba(15,23,42,0.05);border-radius:20px\"><div style=\"width:48px;height:48px;border-radius:50%;background:#ecfdf3;display:flex;align-items:center;justify-content:center;margin:0 auto 10px auto\"><svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#16a34a\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><polyline points=\"20 6 9 17 4 12\"><\/polyline><\/svg><\/div><div style=\"font-size:14px;font-weight:600;color:#15803d\">登录成功<\/div><\/div>'),\"function\"==typeof toast)try{toast(\"登录成功，请重新登录 \"+curGameName)}catch(e){}setTimeout(function(){st().gen===o&&activeQrCh===r&&(closeQr(),\"function\"==typeof refresh&&refresh())},900)}else if(t&&\"expired\"===t.status){var d=String(t.msg||\"\"),c=\"canceled\"===t.code||d.indexOf(\"取消\")>=0;if(n.afterScan=!1,cleanupExtra(),!c&&(i.expCnt||0)<1)return i.expCnt=(i.expCnt||0)+1,setStatus(\"二维码已过期，正在自动换新…\"),void __qrSched1336(function(){openQr(r,i.name||r,!0)},800,o,r);i.done=!0,setStatus((d||\"二维码已过期\")+(d.indexOf(\"刷新二维码\")>=0?\"\":\"（请点击「刷新二维码」）\"));var u=el(\"qrManualRefreshBtn\");u&&(u.style.display=\"inline-block\");var f=el(\"qrRefreshBtn\");f&&(f.disabled=!1)}else if(t&&\"error\"===t.status){if((\"retry\"===t.code||!0===t.recoverable)&&(i.recFail=(i.recFail||0)+1,i.recFail<=12))return setStatus(t.msg||\"正在自动恢复登录…\"),void __qrSched1336(function(){pollLoop()},2200,o,r);i.done=!0,n.mode=\"\",closeMcPort(),clearBox(),setStatus((t.msg||t.error||\"登录失败\")+(String(t.msg||t.error||\"\").indexOf(\"刷新二维码\")>=0?\"\":\"（请点击「刷新二维码」重试）\")),setTip(\"\"),hideQr(),ensureModalClass(!0);var g=ensureBox();g&&(g.style.display=\"block\",g.innerHTML='<div style=\"background:#fef2f2;border:1px solid rgba(239,68,68,0.12);border-radius:18px;padding:18px 14px;text-align:center;font-size:13px;color:#b91c1c;line-height:1.6\">'+escHtml(t.msg||t.error||\"登录失败，请刷新二维码重试\")+\"<\/div>\");var m=el(\"qrManualRefreshBtn\");m&&(m.style.display=\"inline-block\")}else{i.recFail=0,i.netFail=0;var h=String(t&&t.msg||\"\");if(n.afterScan||\"scanned\"===n.mode||t&&(\"busy\"===t.code||\"resume\"===t.code))return n.afterScan=!0,\"scanned\"!==n.mode&&(n.mode=\"progress\"),setStatus(h||\"正在确认登录…\"),setTip(\"\"),renderStatusCard(\"spin\",h||\"正在确认登录，请稍候…\",\"\"),void __qrSched1336(function(){pollLoop()},1500,o,r);if(cleanupExtra(),t&&\"retry\"===t.code){if(n.pendRetryCnt=(n.pendRetryCnt||0)+1,n.pendRetryCnt>20)return i.done=!0,void setStatus(\"自动恢复多次未成功\"+(t.msg?\"：\"+t.msg:\"\")+\"，请点击「刷新二维码」重新扫码\")}else n.pendRetryCnt=0;setStatus(h||\"等待扫码确认...\"),__qrSched1336(function(){pollLoop()},1500,o,r)}}}function openQr1343(e){return cleanupExtra(),ensureModalClass(!1),\"oppo\"===e&&(n.afterScan=!1),s.apply(this,arguments)}function pollLoop1343(){if(\"oppo\"!==activeQrCh)return i.apply(this,arguments);ensureModalClass(!0);var e=st();if(!e.done&&!e.running&&\"captcha\"!==n.mode&&\"identify\"!==n.mode){var t=\"oppo\",o=e.gen,r=++e.seq;return e.running=!0,polling=!0,e.pollStart=Date.now(),api(\"qr/poll?ch=\"+encodeURIComponent(t)).then(function(e){activeQrCh!==t||st().gen!==o||st().seq!==r||st().done||handleResult(e,o)},function(e){activeQrCh!==t||st().gen!==o||st().seq!==r||st().done||(st().netFail=(st().netFail||0)+1,setStatus(String(e&&e.message||\"网络波动\").slice(0,32)+\"（自动重试中）\"),__qrSched1336(function(){pollLoop()},Math.min(4e3,1500+400*st().netFail),o,t))}).then(function(){st().seq===r&&(st().running=!1,polling=!1)})}}function closeQr1343(){return cleanupExtra(),ensureModalClass(!1),r.apply(this,arguments)}function resumeQrPoll1343(){if(\"oppo\"!==activeQrCh||\"captcha\"!==n.mode&&\"identify\"!==n.mode)return a.apply(this,arguments)}}();";
            var tag = "<scr" + "ipt>\n" + code + "\n</scr" + "ipt>\n";
            var closeTag = "</body></html>";
            var idx = src.lastIndexOf(closeTag);
            if (idx < 0) throw new Error("1343 body close anchor missing");
            return src.slice(0, idx) + tag + src.slice(idx);
        }
        return __patchOppoQrFront1343(h);
    }
    const __renderPanelHtmlOrig1336 = renderPanelHtml;
    renderPanelHtml = function() {
        return __patchFrontHtml1336(__renderPanelHtmlOrig1336.apply(this, arguments));
    };



    return { handleOnRequest, handleOnResponse };
})();

async function onRequest(context, request) {
    return _NETEASE_ALL.handleOnRequest(context, request);
}

async function onResponse(context, request, response) {
    return _NETEASE_ALL.handleOnResponse(context, request, response);
}
