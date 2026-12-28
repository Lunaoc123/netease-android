/**
 * NetEase iOS Multi-Game & Multi-Channel Switcher + Universal MPay QR Login (Shadowrocket)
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
 *        7. nearme_vivo   - VIVO 渠道服 (Safari 登录捕获 Cookie + 小号选择)
 *        8. oppo          - OPPO 渠道服 (Safari 登录 OPPO 欢太账号 + 小号选择)
 *        9. myapp         - 应用宝（微信）渠道服 (微信扫码 + refresh_token 续期)
 *       10. myapp_qq      - 应用宝（QQ）渠道服 (QQ 扫码/一键授权)
 *       11. uc_platform   - 九游渠道服 (控制台短信验证码登录 + refreshLogin 自动续期 + 多账号选择)
 *       12. kuaishou_new  - 快手渠道服 (Safari 网页授权 + 自动续期)
 *       13. m233          - 233 乐园渠道服 (Safari 网页授权 + 自动续期)
 *   B. Zero-Official-Account QR Auto-Bridge:
 *      - Active automatically for any game whose current mode is a logged-in third-party channel;
 *        automatically disabled in `official` and `ios` modes (normal QR scan).
 *   C. Universal NetEase iOS MPay QR Login:
 *      - Forces native MPay QR login (`cv=c3.15.0`) for all NetEase games, with an optional
 *        persistent QR account toggle (`qrRemember`) in the control panel.
 *
 * Safari Panel URL:
 *   https://mgbsdk.matrix.netease.com/netease-panel
 *
 * MitM Hostnames (10):
 *   mgbsdk.matrix.netease.com, mgb-g37.unisdk.netease.com, service.mkey.163.com, m.4399api.com, joint.vivo.com.cn, muc.heytap.com, safe.heytap.com, id.heytap.com, titan.heytap.com, open.kuaishou.com
 *
 * Shadowrocket Script Rules (bind BOTH `http-request` and `http-response`, both `requires-body=1`, `timeout=20`):
 *   Pattern:
 *     ^https://(?:mgbsdk\.matrix\.netease\.com/(?:[a-z0-9_]+/sdk/uni_sauth|netease-panel(?:/.*)?)|mgb-[a-z0-9_]+\.unisdk\.netease\.com/[a-z0-9_]+/sdk/uni_sauth|service\.mkey\.163\.com/mpay/(?:games/[^/]+/(?:login_methods|config)|api/qrcode/(?:create_login|query)|api/users/(?:login/qrcode/exchange_token|.*))|m\.4399api\.com/openapi/oauth-callback\.html|joint\.vivo\.com\.cn/game-subaccount-login|open\.kuaishou\.com/oauth2/(?:authorize|web/api/(?:grant|redirect))|(?:muc|safe|id|titan)\.heytap\.com/(?!.*\.(?:js|css|png|jpg|jpeg|gif|webp|svg|ico|woff2?|ttf|eot|map|mp4|webm)(?:\?|$)).*)(?:\?.*)?$
 */
(() => {
    "use strict";

    const DEBUG = true;
    const STATE_KEY = "netease_ios_all_channels";
    const SAUTH_PLAN_PREFIX = "netease_ios_all_channels_plan_";
    const SAUTH_PLAN_TTL_MS = 30000;
    const OPPO_BRIDGE_SLOT_KEY = "netease_ios_all_channels_oppo_bridge";
    const PANEL_PATH = "/netease-panel";
    const PANEL_BASE = "https://mgbsdk.matrix.netease.com" + PANEL_PATH;
    const DEFAULT_GAME_ID = "ma75";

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
            authPageUrl: "https://app-external.233she.cn/proxy/authorization",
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
                    sdk_version: "4.7.2.0",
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
        { id: "huawei", name: "华为渠道服", shortName: "华为", desc: "华为扫码或本机网页登录", auth: "qr_web" },
        { id: "honor_sdk", name: "荣耀渠道服", shortName: "荣耀", desc: "荣耀扫码或本机网页登录", auth: "qr_web" },
        { id: "nearme_vivo", name: "VIVO 渠道服", shortName: "VIVO", desc: "Safari 登录 VIVO 账号 + 支持切换小号", auth: "redirect" },
        { id: "oppo", name: "OPPO 渠道服", shortName: "OPPO", desc: "Safari 登录 OPPO 欢太账号 + 支持切换小号", auth: "redirect" },
        { id: "myapp", name: "应用宝（微信）", shortName: "微信", desc: "微信扫码授权", auth: "qr_img" },
        { id: "myapp_qq", name: "应用宝（QQ）", shortName: "QQ", desc: "QQ 扫码或本机 QQ 授权", auth: "qr_web" },
        { id: "uc_platform", name: "九游渠道服", shortName: "九游", desc: "手机号短信验证码登录", auth: "sms" },
        { id: "kuaishou_new", name: "快手渠道服", shortName: "快手", desc: "Safari 网页授权登录", auth: "redirect" },
        { id: "m233", name: "233 乐园渠道服", shortName: "233乐园", desc: "Safari 网页授权登录", auth: "redirect" },
            { id: "douyin", name: "抖音渠道服", shortName: "抖音", desc: "抖音服绑定的网易手机账号短信验证码登录", auth: "douyin_sms" },
    ];

    const MPAY_QR_CV = "c3.15.0";
    const BRIDGE_UID = "9900112233445566";
    const BRIDGE_TOKEN = "netease_qr_bridge_token";
    const BRIDGE_CODE_PREFIX = "netease_qr_bridge_";

    const SAUTH_RE = /^https:\/\/(?:mgbsdk\.matrix\.netease\.com|mgb-[a-z0-9_]+\.unisdk\.netease\.com)(\/([a-z0-9_]+)\/sdk\/uni_sauth)(\?[^#]*)?$/;
    const PANEL_RE = /^https:\/\/mgbsdk\.matrix\.netease\.com\/netease-panel(\/[^?#]*)?(?:\?([^#]*))?$/;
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

    let settled = false;

    function doneOnce(payload) {
        if (settled) return;
        settled = true;
        $done(payload);
    }

    function log(tag, detail) {
        if (!DEBUG) return;
        if (typeof console === "object" && console && typeof console.log === "function") {
            console.log("[netease-all] " + tag + (detail ? " | " + detail : ""));
        }
    }

    function notify(title, sub, detail) {
        log(title + " " + sub, detail);
        if (DEBUG && typeof $notification === "object" && $notification && typeof $notification.post === "function") {
            try {
                $notification.post(title, sub || "", detail || "");
            } catch (_) {}
        }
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
        return k ? headers[k] : "";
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
        return m ? m[1].trim() : "";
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

    // ── Multi-Game Registry & Persistent State ($persistentStore) ──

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

    // ── QQ-1321 魔改移植：国密 SM3/SM4、设备伪装、抖音渠道服（基于 Naptila 原版扩展，GPL-3.0-only） ──
const QQ_UA_SM_KEY_PARTS = ["nt-sm4-7c2e", "b9a4-5d10", "Qm#2pL8x"];
    const SM3_IV = [0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600, 0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e];
    function sm3Rotl(x, n) { n &= 31; return ((x << n) | (x >>> (32 - n))) >>> 0; }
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
    function hmacSm3Raw(keyBytes, msgBytes) {
        let kb = Array.prototype.slice.call(keyBytes);
        if (kb.length > 64) kb = sm3Bytes(kb);
        while (kb.length < 64) kb.push(0);
        const ipad = kb.map((x) => x ^ 0x36);
        const opad = kb.map((x) => x ^ 0x5c);
        return sm3Bytes(opad.concat(sm3Bytes(ipad.concat(Array.prototype.slice.call(msgBytes)))));
    }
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
    const SM4_FK = [0xa3b1bac6, 0x56aa3350, 0x677d9197, 0xb27022dc];
    const SM4_CK = [];
    for (let i = 0; i < 32; i++) {
        let w = 0;
        for (let j = 0; j < 4; j++) w = (w << 8) | (((4 * i + j) * 7) & 0xff);
        SM4_CK.push(w >>> 0);
    }
    function sm4Tau(a) {
        return ((SM4_SBOX[(a >>> 24) & 0xff] << 24) | (SM4_SBOX[(a >>> 16) & 0xff] << 16) | (SM4_SBOX[(a >>> 8) & 0xff] << 8) | SM4_SBOX[a & 0xff]) >>> 0;
    }
    function sm4L(b) { return (b ^ sm3Rotl(b, 2) ^ sm3Rotl(b, 10) ^ sm3Rotl(b, 18) ^ sm3Rotl(b, 24)) >>> 0; }
    function sm4Lp(b) { return (b ^ sm3Rotl(b, 13) ^ sm3Rotl(b, 23)) >>> 0; }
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

    function normalizeDeviceSpoofMode(v) {
        const s = String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (s === "mi15" || s === "xiaomi15" || s === "15") return "mi15";
        if (s === "mi18" || s === "xiaomi18" || s === "18") return "mi18";
        return "off";
    }

    function getDeviceSpoofProfile(state) {
        const mode = normalizeDeviceSpoofMode(state && state.deviceSpoof);
        return mode === "off" ? null : (DEVICE_SPOOF_PROFILES[mode] || null);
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

    function getQqAuthUa(state) {
        const profile = getDeviceSpoofProfile(state);
        if (profile) return profile.ua;
        return decryptUaConst(CHANNEL_COMMON.myapp._qqUaEnc);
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

    const DOUYIN_MPay_PKG = {
        ma75: "com.netease.sky",
        g66: "com.netease.mrzh",
        h55: "com.netease.dwrg",
        g37: "com.netease.onmyoji",
        u5: "com.netease.party",
        ma78: "com.netease.pes",
    };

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
            throw new Error("MPay 接口响应异常（HTTP " + (r ? (r.statusCode || r.status || 0) : 0) + "）");
        }
        return j;
    }

    function douyinMpayOk(j) {
        if (!isPlainObject(j)) return false;
        if (j.code === undefined || j.code === null) return !j.reason;
        return Number(j.code) === 0;
    }

    function douyinMpayErr(j, fallback) {
        if (!isPlainObject(j)) return fallback;
        const reason = j.reason ? String(j.reason) : (j.msg ? String(j.msg) : "");
        const code = j.code !== undefined && j.code !== null ? String(j.code) : "";
        if (reason) return reason + (code ? "（code " + code + "）" : "");
        return fallback + (code ? "（code " + code + "）" : "");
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
        return { activeMode: "ios", creds: {}, accounts: {}, pendingQr: {}, devices: {}, spoofDevices: {} };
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
        else if (channelId === "uc_platform") raw = cred.accountId;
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
        if (idx >= 0) bucket.list[idx] = { id, cred: copy };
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

    function hasPersistentStore() {
        return (
            typeof $persistentStore === "object" &&
            $persistentStore !== null &&
            typeof $persistentStore.read === "function" &&
            typeof $persistentStore.write === "function"
        );
    }

    function loadState() {
        const def = {
            dismissedUpdateVersion: "", confirmedConfigVersion: 0, updateCheckCache: null, cacheClearedAt: 0, panelGame: DEFAULT_GAME_ID,
            redirectGame: DEFAULT_GAME_ID,
            qrRemember: false,
            deviceSpoof: "off",
            games: {},
            pendingBridgeQr: null,
            lastBridgeQr: null,
            oppoQrCookieJar: null,
            oppoQrCtx: null,
            oppoLog: [],
            pendingOppoWeb: null,
            lastQrSauth: null,
            lastQrChannel: null,
            pendingVivoQr: null,
            pendingVivoLogin: null,
        };
        if (!hasPersistentStore()) return def;
        try {
            const raw = $persistentStore.read(STATE_KEY);
            if (!raw) return def;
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
                        spoofDevices: isPlainObject(g.spoofDevices) ? g.spoofDevices : {},
                    };
                }
            } else if (parsed.activeMode || isPlainObject(parsed.creds)) {
                // Migrate legacy flat layout into games[DEFAULT_GAME_ID]
                games[DEFAULT_GAME_ID] = {
                    activeMode: typeof parsed.activeMode === "string" ? parsed.activeMode : "ios",
                    creds: isPlainObject(parsed.creds) ? parsed.creds : {},
                    accounts: isPlainObject(parsed.accounts) ? parsed.accounts : {},
                    pendingQr: isPlainObject(parsed.pendingQr) ? parsed.pendingQr : {},
                    devices: isPlainObject(parsed.devices) ? parsed.devices : {},
                        spoofDevices: isPlainObject(parsed.spoofDevices) ? parsed.spoofDevices : {},
                };
            }
            return {
                dismissedUpdateVersion: typeof parsed.dismissedUpdateVersion === "string" ? parsed.dismissedUpdateVersion : "", confirmedConfigVersion: Number(parsed.confirmedConfigVersion) || 0, updateCheckCache: (parsed.updateCheckCache && typeof parsed.updateCheckCache === "object") ? parsed.updateCheckCache : null, cacheClearedAt: Number(parsed.cacheClearedAt) || 0, panelGame: resolveGameId(parsed.panelGame),
                redirectGame: resolveGameId(parsed.redirectGame),
                qrRemember: Boolean(parsed.qrRemember),
                deviceSpoof: normalizeDeviceSpoofMode(parsed.deviceSpoof),
                games,
                pendingBridgeQr: isPlainObject(parsed.pendingBridgeQr) ? parsed.pendingBridgeQr : null,
                lastBridgeQr: isPlainObject(parsed.lastBridgeQr) ? parsed.lastBridgeQr : null,
                oppoQrCookieJar: isPlainObject(parsed.oppoQrCookieJar) ? parsed.oppoQrCookieJar : null,
                oppoQrCtx: isPlainObject(parsed.oppoQrCtx) ? parsed.oppoQrCtx : null,
                oppoLog: Array.isArray(parsed.oppoLog) ? parsed.oppoLog : [],
                pendingOppoWeb: isPlainObject(parsed.pendingOppoWeb) ? parsed.pendingOppoWeb : null,
                lastQrSauth: isPlainObject(parsed.lastQrSauth) ? parsed.lastQrSauth : null,
                lastQrChannel: isPlainObject(parsed.lastQrChannel) ? parsed.lastQrChannel : null,
                pendingVivoQr: isPlainObject(parsed.pendingVivoQr) ? parsed.pendingVivoQr : null,
                pendingVivoLogin: isPlainObject(parsed.pendingVivoLogin) ? parsed.pendingVivoLogin : null,
            };
        } catch (_) {
            return def;
        }
    }

    function saveState(state) {
        if (!hasPersistentStore()) return false;
        try {
            return Boolean($persistentStore.write(JSON.stringify(state), STATE_KEY));
        } catch (_) {
            return false;
        }
    }

    function writeTransientSlot(key, valueObj) {
        if (!hasPersistentStore()) return;
        try {
            $persistentStore.write(JSON.stringify(valueObj), key);
        } catch (_) {}
    }

    function clearTransientSlot(key) {
        if (!hasPersistentStore()) return;
        try {
            const removed = $persistentStore.write(null, key);
            if (!removed) $persistentStore.write("", key);
        } catch (_) {
            try { $persistentStore.write("", key); } catch (__) {}
        }
    }

    function consumeTransientSlot(key) {
        if (!hasPersistentStore()) return null;
        let raw = null;
        try { raw = $persistentStore.read(key); } catch (_) { raw = null; }
        if (raw !== null && raw !== undefined && raw !== "") {
            clearTransientSlot(key);
        }
        return typeof raw === "string" && raw.length > 0 ? raw : null;
    }

    // ── HTTP Helpers (Shadowrocket $httpClient / $done) ───────

    function getResponseStatus(resp) {
        if (!resp) return 0;
        if (resp.status !== undefined && resp.status !== null) return Number(resp.status);
        if (resp.statusCode !== undefined && resp.statusCode !== null) return Number(resp.statusCode);
        return 0;
    }

    function parseHttpStatusCode(status) {
        if (typeof status === "number") return status;
        const m = /(\d{3})/.exec(String(status || ""));
        return m ? parseInt(m[1], 10) : 200;
    }

    function formatErr(err) {
        if (!err) return "unknown_error";
        if (typeof err === "string") return err;
        if (typeof err.message === "string" && err.message) return err.message;
        if (typeof err.error === "string" && err.error) return err.error;
        try { return JSON.stringify(err); } catch (_) { return String(err); }
    }

    function fetchDirect(url, method, headers, body) {
        return new Promise((resolve, reject) => {
            if (typeof $httpClient !== "object" || !$httpClient) {
                reject(new Error("httpClient_unavailable"));
                return;
            }
            const h = Object.assign({}, headers || {});
            for (const k of Object.keys(h)) {
                if (FORWARD_STRIP_RE.test(k)) delete h[k];
            }
            const upper = String(method || "GET").toUpperCase();
            const opts = {
                url,
                headers: h,
                timeout: 15,
                "auto-redirect": false,
            };
            if (upper === "POST" || upper === "PUT" || upper === "PATCH") {
                opts.body = typeof body === "string" ? body : "";
            }
            const onResp = (error, response, data) => {
                if (error) {
                    const hm = /^https?:\/\/([^/?#]+)/i.exec(String(url || ""));
                    const host = hm ? hm[1] : "";
                    reject(new Error(formatErr(error) + (host ? " (" + host + ")" : "")));
                    return;
                }
                const r = response || {};
                resolve({
                    statusCode: getResponseStatus(r),
                    headers: r.headers || {},
                    body: typeof data === "string" ? data : (data === undefined || data === null ? "" : String(data)),
                });
            };
            // IMPORTANT: Always invoke methods directly on $httpClient (never detach),
            // otherwise iOS JavaScriptCore throws "self type check failed for Objective-C instance method".
            try {
                if (upper === "POST") {
                    $httpClient.post(opts, onResp);
                } else if (upper === "PUT") {
                    if (typeof $httpClient.put === "function") $httpClient.put(opts, onResp);
                    else $httpClient.post(opts, onResp);
                } else if (upper === "DELETE") {
                    if (typeof $httpClient.delete === "function") $httpClient.delete(opts, onResp);
                    else $httpClient.get(opts, onResp);
                } else {
                    $httpClient.get(opts, onResp);
                }
            } catch (e) {
                reject(e);
            }
        });
    }

    function srResponse(statusCode, headers, body) {
        const bodyStr = body === undefined || body === null ? "" : String(body);
        const h = Object.assign({}, headers || {});
        if (!findHeaderKey(h, "Content-Length")) {
            h["Content-Length"] = String(utf8ToBytes(bodyStr).length);
        }
        doneOnce({
            response: {
                status: Number(statusCode),
                headers: h,
                body: bodyStr,
            },
        });
    }

    function jsonReply(statusCode, obj) {
        srResponse(
            statusCode,
            { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
            JSON.stringify(obj)
        );
    }

    function htmlReply(status, html) {
        srResponse(
            parseHttpStatusCode(status),
            { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
            html
        );
    }

    function redirectReply(location) {
        srResponse(
            302,
            { Location: location, "Cache-Control": "no-store" },
            ""
        );
    }

    function htmlResponseReply(html) {
        const bodyStr = String(html || "");
        doneOnce({
            status: 200,
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
                "Content-Length": String(utf8ToBytes(bodyStr).length),
            },
            body: bodyStr,
        });
    }

    function jsonResponseReply(statusCode, obj) {
        const bodyStr = JSON.stringify(obj);
        doneOnce({
            status: Number(statusCode) || 200,
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
                "Content-Length": String(utf8ToBytes(bodyStr).length),
            },
            body: bodyStr,
        });
    }

    function htmlRedirectInResponse(location, title) {
        const safeUrl = String(location || PANEL_BASE);
        const escUrl = escapeXml(safeUrl);
        const html =
            '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
            '<meta http-equiv="refresh" content="0;url=' + escUrl + '">' +
            '<title>' + escapeXml(title || "正在返回控制台") + '</title></head><body>' +
            '<p>登录成功，正在返回控制台... <a href="' + escUrl + '">点击继续</a></p>' +
            '<script>location.replace(' + JSON.stringify(safeUrl) + ');</script></body></html>';
        htmlResponseReply(html);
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

    async function start4399Login(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "4399com");
        if (!cfg) return htmlReply("HTTP/1.1 200 OK", "<h3>当前游戏未配置 4399 渠道</h3><p><a href='" + PANEL_PATH + "'>返回控制面板</a></p>");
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
            return htmlReply("HTTP/1.1 200 OK", "<h3>获取 4399 登录链接失败</h3><p>code=" + res.code + "</p><p><a href='" + PANEL_PATH + "'>返回控制面板</a></p>");
        }
        return redirectReply(loginUrl);
    }

    async function handle4399CallbackResponse(qs) {
        const query = parseQuery(qs || "");
        const rawBody = typeof $response.body === "string" ? $response.body : "";
        let data = null;
        try { data = JSON.parse(rawBody); } catch (_) {}
        if (is4399Ok(data)) {
            const state = loadState();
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
            return htmlRedirectInResponse(PANEL_BASE + "?game=" + encodeURIComponent(gid) + "&msg=4399_ok", "4399 登录成功");
        }
        return doneOnce({});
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
        return { ok: true, kind: "text", qrText: qrContent, tip: "请使用哔哩哔哩 App 扫码并确认登录" };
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

    async function hwPost(url, body, ctype, jar) {
        const headers = {
            "Content-Type": ctype,
            Authorization: String(Date.now()),
            "User-Agent": CHANNEL_COMMON.huawei.ua,
        };
        const ck = serializeCookies(jar);
        if (ck) headers.Cookie = ck;
        const resp = await fetchDirect(url + "&ctrID=" + hwCtrId(), "POST", headers, body);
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
        const res = await hwPost(url, body, "application/x-www-form-urlencoded; charset=UTF-8", {});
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
            tip: "用华为手机扫码，或点击下方「本机网页登录」在 Safari 新标签登录华为账号",
        };
    }

    async function pollHuaweiQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const gs = getGameState(state, gid);
        const p = gs.pendingQr.huawei;
        if (!p || !p.qrToken) return { status: "expired", msg: "请先生成二维码" };
        const url = CHANNEL_COMMON.huawei.qrHost + "/DimensionalCode/async?Version=" + CHANNEL_COMMON.huawei.ver +
            "&cVersion=HwID_5.3.0.312&blackScreen=0&appBrand=HUAWEI";
        const res = await hwPost(url, "qrToken=" + quoteStrict(p.qrToken), "application/x-www-form-urlencoded; charset=UTF-8", p.cookies);
        p.cookies = res.cookies;
        let scan = {};
        try { scan = JSON.parse(res.body || "{}"); } catch (_) {}
        if (!scan.userID) {
            gs.pendingQr.huawei = p;
            saveState(state);
            return { status: "pending", code: scan.resultCode };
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
        const ex = await hwPost(exUrl, xml, "text/html; charset=UTF-8", p.cookies);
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
        delete gs.pendingQr.huawei;
        gs.activeMode = "huawei";
        saveState(state);
        notify((game ? game.name : gid) + " 华为 登录成功", nick, "已切换当前模式为华为");
        return { status: "ok", nick };
    }

    async function ensureHuaweiGameToken(cfg, cred, dev, needOpenId) {
        const now = Math.floor(Date.now() / 1000);
        if (cred.accessToken && cred.expiredTime && now < cred.expiredTime - 60 && (!needOpenId || cred.openId)) {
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

    async function prepareHuaweiSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "huawei");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "huawei");
        if (!cfg || !c || !c.serviceToken) return null;
        const dev = ensureHuaweiDevice(state, gid);
        const cred = Object.assign({}, c);

        if (cfg.openid_auth) {
            const at = await ensureHuaweiGameToken(cfg, cred, dev, true);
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
            const at = await ensureHuaweiGameToken(cfg, cred, dev);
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
        return gs.devices.honor;
    }

    async function honorAccountPost(site, svcIdx, path, body, ctype, dev, jar, extraQuery, gameHeaders) {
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
        }, gameHeaders ? gameHeaders : { Authorization: String(Date.now()) });
        const ck = serializeCookies(jar);
        if (ck) headers.Cookie = ck;
        const url = "https://" + hosts[svcIdx] + path + "?" + encodeForm(q);
        const resp = await fetchDirect(url, "POST", headers, body);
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

    async function honorExchangeOAuthCode(cfg, cred, dev) {
        const st = cred.serviceToken;
        if (!st || st.length < 20) return "";
        const transformed = st.slice(0, 20) + sha256Hex(st + ":" + cfg.package_name);
        const res = await honorAccountPost(
            cred.siteId || "1", 2, "/oauth2/v3/silent_token",
            encodeForm({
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
            }),
            "application/x-www-form-urlencoded; charset=UTF-8",
            dev, {},
            { client_id: cfg.app_id },
            { PKG: cfg.package_name, APPID: cfg.app_id, UID: cred.userId || "" }
        );
        let d = {};
        try { d = JSON.parse(res.body || "{}"); } catch (_) {}
        return String(d.code || "");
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
        const res = await honorAccountPost("1", 0, "/DimensionalCode/getqrInfo", encodeForm({
            version: hc.ifaceVer,
            appID: hc.accountAppId,
            loginChannel: "7000700",
            reqClientType: "701",
            confirmFlag: "1",
            lang: "zh_CN",
        }), "application/x-www-form-urlencoded; charset=UTF-8", dev, {});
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
            tip: "用荣耀手机扫码，或点击下方「本机网页登录」在 Safari 新标签登录荣耀账号",
        };
    }

    async function pollHonorQr(state, gameId) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "honor_sdk");
        const gs = getGameState(state, gid);
        const p = gs.pendingQr.honor_sdk;
        if (!cfg || !p || !p.qrToken) return { status: "expired", msg: "请先生成二维码" };
        const dev = ensureHonorDevice(state, gid);
        const hc = CHANNEL_COMMON.honor;
        const res = await honorAccountPost(
            p.qrSiteID || "1", 0, "/DimensionalCode/async",
            encodeForm({ qrToken: p.qrToken }),
            "application/x-www-form-urlencoded; charset=UTF-8", dev, p.cookies
        );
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
        const oauthCode = await honorExchangeOAuthCode(cfg, cred, dev);
        if (!oauthCode) return { status: "error", msg: "荣耀静默换授权码失败" };
        const sessionData = await honorAggregateLogin(cfg, oauthCode, dev);
        if (!sessionData) return { status: "error", msg: "荣耀游戏中心登录失败" };

        cred.unionToken = sessionData.unionToken;
        if (sessionData.displayName) cred.nick = sessionData.displayName;
        saveChannelCred(gs, "honor_sdk", cred);
        delete gs.pendingQr.honor_sdk;
        gs.activeMode = "honor_sdk";
        saveState(state);
        notify((game ? game.name : gid) + " 荣耀 登录成功", cred.nick, "已切换当前模式为荣耀");
        return { status: "ok", nick: cred.nick };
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

    async function vivoFetchSubAccounts(cfg, cookies, timeoutMs) {
    const url = CHANNEL_COMMON.vivo.getBaseUrl + "?gamePackage=" + quoteStrict(cfg.package_name);
    const tMs = (timeoutMs && timeoutMs > 0) ? Math.floor(timeoutMs) : 6500;
    let resp;
    try {
        resp = await Promise.race([
            fetchDirect(url, "GET", {
                Cookie: serializeCookies(cookies),
                "User-Agent": CHANNEL_COMMON.vivo.ua,
            }, null, tMs),
            new Promise((_, rej) => { setTimeout(() => rej(new Error("get_timeout_" + tMs)), tMs); }),
        ]);
    } catch (e) {
        return { ok: false, cookies: cookies, code: "TIMEOUT", msg: String((e && e.message) || e || ""), raw: "", http: 0 };
    }
    const newCookies = mergeSetCookies(cookies, resp.headers || {});
    let d = {};
    try { d = JSON.parse(resp.body || "{}"); } catch (_) {}
    if (d.code !== 0 || !isPlainObject(d.data)) {
        return { ok: false, cookies: newCookies, code: d.code, msg: String((d.msg && typeof d.msg === "object") ? (d.msg.showMsg || d.msg.stat || "") : (d.msg || d.message || "")), raw: String(resp.body || "").slice(0, 400), http: resp.statusCode };
    }
    return { ok: true, data: d.data, cookies: newCookies };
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

    async function vivoUseSubAccount(cfg, cookies, subOpenId, timeoutMs) {
    const tMs = (timeoutMs && timeoutMs > 0) ? Math.floor(timeoutMs) : 6500;
    let resp;
    try {
        resp = await Promise.race([
            fetchDirect(CHANNEL_COMMON.vivo.useUrl, "POST", {
                "Content-Type": "application/x-www-form-urlencoded",
                Cookie: serializeCookies(cookies),
                "User-Agent": CHANNEL_COMMON.vivo.ua,
            }, encodeForm({
                noLoading: "true",
                subOpenId,
                gamePackage: cfg.package_name,
            }), tMs),
            new Promise((_, rej) => { setTimeout(() => rej(new Error("use_timeout_" + tMs)), tMs); }),
        ]);
    } catch (e) {
        return { ok: false, cookies: cookies, openToken: "", code: "TIMEOUT", msg: String((e && e.message) || e || ""), raw: "", http: 0 };
    }
    const newCookies = mergeSetCookies(cookies, resp.headers || {});
    let d = {};
    try { d = JSON.parse(resp.body || "{}"); } catch (_) {}
    if (d.code !== 0 || !d.data) {
        return { ok: false, cookies: newCookies, openToken: "", code: d.code, msg: String((d.msg && typeof d.msg === "object") ? (d.msg.showMsg || d.msg.stat || "") : (d.msg || d.message || "")), raw: String(resp.body || "").slice(0, 400), http: resp.statusCode };
    }
    return { ok: true, openToken: String(d.data), cookies: newCookies };
}

const VIVO_QR_LIB_JS = "var qrcode=function(){var t=function(t,r){var e=t,n=g[r],o=null,i=0,a=null,u=[],f={},c=function(t,r){o=function(t){for(var r=new Array(t),e=0;e<t;e+=1){r[e]=new Array(t);for(var n=0;n<t;n+=1)r[e][n]=null}return r}(i=4*e+17),l(0,0),l(i-7,0),l(0,i-7),s(),h(),d(t,r),e>=7&&v(t),null==a&&(a=p(e,n,u)),w(a,r)},l=function(t,r){for(var e=-1;e<=7;e+=1)if(!(t+e<=-1||i<=t+e))for(var n=-1;n<=7;n+=1)r+n<=-1||i<=r+n||(o[t+e][r+n]=0<=e&&e<=6&&(0==n||6==n)||0<=n&&n<=6&&(0==e||6==e)||2<=e&&e<=4&&2<=n&&n<=4)},h=function(){for(var t=8;t<i-8;t+=1)null==o[t][6]&&(o[t][6]=t%2==0);for(var r=8;r<i-8;r+=1)null==o[6][r]&&(o[6][r]=r%2==0)},s=function(){for(var t=B.getPatternPosition(e),r=0;r<t.length;r+=1)for(var n=0;n<t.length;n+=1){var i=t[r],a=t[n];if(null==o[i][a])for(var u=-2;u<=2;u+=1)for(var f=-2;f<=2;f+=1)o[i+u][a+f]=-2==u||2==u||-2==f||2==f||0==u&&0==f}},v=function(t){for(var r=B.getBCHTypeNumber(e),n=0;n<18;n+=1){var a=!t&&1==(r>>n&1);o[Math.floor(n/3)][n%3+i-8-3]=a}for(n=0;n<18;n+=1){a=!t&&1==(r>>n&1);o[n%3+i-8-3][Math.floor(n/3)]=a}},d=function(t,r){for(var e=n<<3|r,a=B.getBCHTypeInfo(e),u=0;u<15;u+=1){var f=!t&&1==(a>>u&1);u<6?o[u][8]=f:u<8?o[u+1][8]=f:o[i-15+u][8]=f}for(u=0;u<15;u+=1){f=!t&&1==(a>>u&1);u<8?o[8][i-u-1]=f:u<9?o[8][15-u-1+1]=f:o[8][15-u-1]=f}o[i-8][8]=!t},w=function(t,r){for(var e=-1,n=i-1,a=7,u=0,f=B.getMaskFunction(r),c=i-1;c>0;c-=2)for(6==c&&(c-=1);;){for(var g=0;g<2;g+=1)if(null==o[n][c-g]){var l=!1;u<t.length&&(l=1==(t[u]>>>a&1)),f(n,c-g)&&(l=!l),o[n][c-g]=l,-1==(a-=1)&&(u+=1,a=7)}if((n+=e)<0||i<=n){n-=e,e=-e;break}}},p=function(t,r,e){for(var n=A.getRSBlocks(t,r),o=b(),i=0;i<e.length;i+=1){var a=e[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var u=0;for(i=0;i<n.length;i+=1)u+=n[i].dataCount;if(o.getLengthInBits()>8*u)throw\"code length overflow. (\"+o.getLengthInBits()+\">\"+8*u+\")\";for(o.getLengthInBits()+4<=8*u&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=8*u||(o.put(236,8),o.getLengthInBits()>=8*u));)o.put(17,8);return function(t,r){for(var e=0,n=0,o=0,i=new Array(r.length),a=new Array(r.length),u=0;u<r.length;u+=1){var f=r[u].dataCount,c=r[u].totalCount-f;n=Math.max(n,f),o=Math.max(o,c),i[u]=new Array(f);for(var g=0;g<i[u].length;g+=1)i[u][g]=255&t.getBuffer()[g+e];e+=f;var l=B.getErrorCorrectPolynomial(c),h=k(i[u],l.getLength()-1).mod(l);for(a[u]=new Array(l.getLength()-1),g=0;g<a[u].length;g+=1){var s=g+h.getLength()-a[u].length;a[u][g]=s>=0?h.getAt(s):0}}var v=0;for(g=0;g<r.length;g+=1)v+=r[g].totalCount;var d=new Array(v),w=0;for(g=0;g<n;g+=1)for(u=0;u<r.length;u+=1)g<i[u].length&&(d[w]=i[u][g],w+=1);for(g=0;g<o;g+=1)for(u=0;u<r.length;u+=1)g<a[u].length&&(d[w]=a[u][g],w+=1);return d}(o,n)};f.addData=function(t,r){var e=null;switch(r=r||\"Byte\"){case\"Numeric\":e=M(t);break;case\"Alphanumeric\":e=x(t);break;case\"Byte\":e=m(t);break;case\"Kanji\":e=L(t);break;default:throw\"mode:\"+r}u.push(e),a=null},f.isDark=function(t,r){if(t<0||i<=t||r<0||i<=r)throw t+\",\"+r;return o[t][r]},f.getModuleCount=function(){return i},f.make=function(){if(e<1){for(var t=1;t<40;t++){for(var r=A.getRSBlocks(t,n),o=b(),i=0;i<u.length;i++){var a=u[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var g=0;for(i=0;i<r.length;i++)g+=r[i].dataCount;if(o.getLengthInBits()<=8*g)break}e=t}c(!1,function(){for(var t=0,r=0,e=0;e<8;e+=1){c(!0,e);var n=B.getLostPoint(f);(0==e||t>n)&&(t=n,r=e)}return r}())},f.createTableTag=function(t,r){t=t||2;var e=\"\";e+='<table style=\"',e+=\" border-width: 0px; border-style: none;\",e+=\" border-collapse: collapse;\",e+=\" padding: 0px; margin: \"+(r=void 0===r?4*t:r)+\"px;\",e+='\">',e+=\"<tbody>\";for(var n=0;n<f.getModuleCount();n+=1){e+=\"<tr>\";for(var o=0;o<f.getModuleCount();o+=1)e+='<td style=\"',e+=\" border-width: 0px; border-style: none;\",e+=\" border-collapse: collapse;\",e+=\" padding: 0px; margin: 0px;\",e+=\" width: \"+t+\"px;\",e+=\" height: \"+t+\"px;\",e+=\" background-color: \",e+=f.isDark(n,o)?\"#000000\":\"#ffffff\",e+=\";\",e+='\"/>';e+=\"</tr>\"}return e+=\"</tbody>\",e+=\"</table>\"},f.createSvgTag=function(t,r,e,n){var o={};\"object\"==typeof arguments[0]&&(t=(o=arguments[0]).cellSize,r=o.margin,e=o.alt,n=o.title),t=t||2,r=void 0===r?4*t:r,(e=\"string\"==typeof e?{text:e}:e||{}).text=e.text||null,e.id=e.text?e.id||\"qrcode-description\":null,(n=\"string\"==typeof n?{text:n}:n||{}).text=n.text||null,n.id=n.text?n.id||\"qrcode-title\":null;var i,a,u,c,g=f.getModuleCount()*t+2*r,l=\"\";for(c=\"l\"+t+\",0 0,\"+t+\" -\"+t+\",0 0,-\"+t+\"z \",l+='<svg version=\"1.1\" xmlns=\"http://www.w3.org/2000/svg\"',l+=o.scalable?\"\":' width=\"'+g+'px\" height=\"'+g+'px\"',l+=' viewBox=\"0 0 '+g+\" \"+g+'\" ',l+=' preserveAspectRatio=\"xMinYMin meet\"',l+=n.text||e.text?' role=\"img\" aria-labelledby=\"'+y([n.id,e.id].join(\" \").trim())+'\"':\"\",l+=\">\",l+=n.text?'<title id=\"'+y(n.id)+'\">'+y(n.text)+\"</title>\":\"\",l+=e.text?'<description id=\"'+y(e.id)+'\">'+y(e.text)+\"</description>\":\"\",l+='<rect width=\"100%\" height=\"100%\" fill=\"white\" cx=\"0\" cy=\"0\"/>',l+='<path d=\"',a=0;a<f.getModuleCount();a+=1)for(u=a*t+r,i=0;i<f.getModuleCount();i+=1)f.isDark(a,i)&&(l+=\"M\"+(i*t+r)+\",\"+u+c);return l+='\" stroke=\"transparent\" fill=\"black\"/>',l+=\"</svg>\"},f.createDataURL=function(t,r){t=t||2,r=void 0===r?4*t:r;var e=f.getModuleCount()*t+2*r,n=r,o=e-r;return I(e,e,function(r,e){if(n<=r&&r<o&&n<=e&&e<o){var i=Math.floor((r-n)/t),a=Math.floor((e-n)/t);return f.isDark(a,i)?0:1}return 1})},f.createImgTag=function(t,r,e){t=t||2,r=void 0===r?4*t:r;var n=f.getModuleCount()*t+2*r,o=\"\";return o+=\"<img\",o+=' src=\"',o+=f.createDataURL(t,r),o+='\"',o+=' width=\"',o+=n,o+='\"',o+=' height=\"',o+=n,o+='\"',e&&(o+=' alt=\"',o+=y(e),o+='\"'),o+=\"/>\"};var y=function(t){for(var r=\"\",e=0;e<t.length;e+=1){var n=t.charAt(e);switch(n){case\"<\":r+=\"&lt;\";break;case\">\":r+=\"&gt;\";break;case\"&\":r+=\"&amp;\";break;case'\"':r+=\"&quot;\";break;default:r+=n}}return r};return f.createASCII=function(t,r){if((t=t||1)<2)return function(t){t=void 0===t?2:t;var r,e,n,o,i,a=1*f.getModuleCount()+2*t,u=t,c=a-t,g={\"██\":\"█\",\"█ \":\"▀\",\" █\":\"▄\",\"  \":\" \"},l={\"██\":\"▀\",\"█ \":\"▀\",\" █\":\" \",\"  \":\" \"},h=\"\";for(r=0;r<a;r+=2){for(n=Math.floor((r-u)/1),o=Math.floor((r+1-u)/1),e=0;e<a;e+=1)i=\"█\",u<=e&&e<c&&u<=r&&r<c&&f.isDark(n,Math.floor((e-u)/1))&&(i=\" \"),u<=e&&e<c&&u<=r+1&&r+1<c&&f.isDark(o,Math.floor((e-u)/1))?i+=\" \":i+=\"█\",h+=t<1&&r+1>=c?l[i]:g[i];h+=\"\\n\"}return a%2&&t>0?h.substring(0,h.length-a-1)+Array(a+1).join(\"▀\"):h.substring(0,h.length-1)}(r);t-=1,r=void 0===r?2*t:r;var e,n,o,i,a=f.getModuleCount()*t+2*r,u=r,c=a-r,g=Array(t+1).join(\"██\"),l=Array(t+1).join(\"  \"),h=\"\",s=\"\";for(e=0;e<a;e+=1){for(o=Math.floor((e-u)/t),s=\"\",n=0;n<a;n+=1)i=1,u<=n&&n<c&&u<=e&&e<c&&f.isDark(o,Math.floor((n-u)/t))&&(i=0),s+=i?g:l;for(o=0;o<t;o+=1)h+=s+\"\\n\"}return h.substring(0,h.length-1)},f.renderTo2dContext=function(t,r){r=r||2;for(var e=f.getModuleCount(),n=0;n<e;n++)for(var o=0;o<e;o++)t.fillStyle=f.isDark(n,o)?\"black\":\"white\",t.fillRect(o*r,n*r,r,r)},f};t.stringToBytes=(t.stringToBytesFuncs={default:function(t){for(var r=[],e=0;e<t.length;e+=1){var n=t.charCodeAt(e);r.push(255&n)}return r}}).default,t.createStringToBytes=function(t,r){var e=function(){for(var e=S(t),n=function(){var t=e.read();if(-1==t)throw\"eof\";return t},o=0,i={};;){var a=e.read();if(-1==a)break;var u=n(),f=n()<<8|n();i[String.fromCharCode(a<<8|u)]=f,o+=1}if(o!=r)throw o+\" != \"+r;return i}(),n=\"?\".charCodeAt(0);return function(t){for(var r=[],o=0;o<t.length;o+=1){var i=t.charCodeAt(o);if(i<128)r.push(i);else{var a=e[t.charAt(o)];\"number\"==typeof a?(255&a)==a?r.push(a):(r.push(a>>>8),r.push(255&a)):r.push(n)}}return r}};var r,e,n,o,i,a=1,u=2,f=4,c=8,g={L:1,M:0,Q:3,H:2},l=0,h=1,s=2,v=3,d=4,w=5,p=6,y=7,B=(r=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],e=1335,n=7973,i=function(t){for(var r=0;0!=t;)r+=1,t>>>=1;return r},(o={}).getBCHTypeInfo=function(t){for(var r=t<<10;i(r)-i(e)>=0;)r^=e<<i(r)-i(e);return 21522^(t<<10|r)},o.getBCHTypeNumber=function(t){for(var r=t<<12;i(r)-i(n)>=0;)r^=n<<i(r)-i(n);return t<<12|r},o.getPatternPosition=function(t){return r[t-1]},o.getMaskFunction=function(t){switch(t){case l:return function(t,r){return(t+r)%2==0};case h:return function(t,r){return t%2==0};case s:return function(t,r){return r%3==0};case v:return function(t,r){return(t+r)%3==0};case d:return function(t,r){return(Math.floor(t/2)+Math.floor(r/3))%2==0};case w:return function(t,r){return t*r%2+t*r%3==0};case p:return function(t,r){return(t*r%2+t*r%3)%2==0};case y:return function(t,r){return(t*r%3+(t+r)%2)%2==0};default:throw\"bad maskPattern:\"+t}},o.getErrorCorrectPolynomial=function(t){for(var r=k([1],0),e=0;e<t;e+=1)r=r.multiply(k([1,C.gexp(e)],0));return r},o.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case a:return 10;case u:return 9;case f:case c:return 8;default:throw\"mode:\"+t}else if(r<27)switch(t){case a:return 12;case u:return 11;case f:return 16;case c:return 10;default:throw\"mode:\"+t}else{if(!(r<41))throw\"type:\"+r;switch(t){case a:return 14;case u:return 13;case f:return 16;case c:return 12;default:throw\"mode:\"+t}}},o.getLostPoint=function(t){for(var r=t.getModuleCount(),e=0,n=0;n<r;n+=1)for(var o=0;o<r;o+=1){for(var i=0,a=t.isDark(n,o),u=-1;u<=1;u+=1)if(!(n+u<0||r<=n+u))for(var f=-1;f<=1;f+=1)o+f<0||r<=o+f||0==u&&0==f||a==t.isDark(n+u,o+f)&&(i+=1);i>5&&(e+=3+i-5)}for(n=0;n<r-1;n+=1)for(o=0;o<r-1;o+=1){var c=0;t.isDark(n,o)&&(c+=1),t.isDark(n+1,o)&&(c+=1),t.isDark(n,o+1)&&(c+=1),t.isDark(n+1,o+1)&&(c+=1),0!=c&&4!=c||(e+=3)}for(n=0;n<r;n+=1)for(o=0;o<r-6;o+=1)t.isDark(n,o)&&!t.isDark(n,o+1)&&t.isDark(n,o+2)&&t.isDark(n,o+3)&&t.isDark(n,o+4)&&!t.isDark(n,o+5)&&t.isDark(n,o+6)&&(e+=40);for(o=0;o<r;o+=1)for(n=0;n<r-6;n+=1)t.isDark(n,o)&&!t.isDark(n+1,o)&&t.isDark(n+2,o)&&t.isDark(n+3,o)&&t.isDark(n+4,o)&&!t.isDark(n+5,o)&&t.isDark(n+6,o)&&(e+=40);var g=0;for(o=0;o<r;o+=1)for(n=0;n<r;n+=1)t.isDark(n,o)&&(g+=1);return e+=Math.abs(100*g/r/r-50)/5*10},o),C=function(){for(var t=new Array(256),r=new Array(256),e=0;e<8;e+=1)t[e]=1<<e;for(e=8;e<256;e+=1)t[e]=t[e-4]^t[e-5]^t[e-6]^t[e-8];for(e=0;e<255;e+=1)r[t[e]]=e;var n={glog:function(t){if(t<1)throw\"glog(\"+t+\")\";return r[t]},gexp:function(r){for(;r<0;)r+=255;for(;r>=256;)r-=255;return t[r]}};return n}();function k(t,r){if(void 0===t.length)throw t.length+\"/\"+r;var e=function(){for(var e=0;e<t.length&&0==t[e];)e+=1;for(var n=new Array(t.length-e+r),o=0;o<t.length-e;o+=1)n[o]=t[o+e];return n}(),n={getAt:function(t){return e[t]},getLength:function(){return e.length},multiply:function(t){for(var r=new Array(n.getLength()+t.getLength()-1),e=0;e<n.getLength();e+=1)for(var o=0;o<t.getLength();o+=1)r[e+o]^=C.gexp(C.glog(n.getAt(e))+C.glog(t.getAt(o)));return k(r,0)},mod:function(t){if(n.getLength()-t.getLength()<0)return n;for(var r=C.glog(n.getAt(0))-C.glog(t.getAt(0)),e=new Array(n.getLength()),o=0;o<n.getLength();o+=1)e[o]=n.getAt(o);for(o=0;o<t.getLength();o+=1)e[o]^=C.gexp(C.glog(t.getAt(o))+r);return k(e,0).mod(t)}};return n}var A=function(){var t=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],r=function(t,r){var e={};return e.totalCount=t,e.dataCount=r,e},e={};return e.getRSBlocks=function(e,n){var o=function(r,e){switch(e){case g.L:return t[4*(r-1)+0];case g.M:return t[4*(r-1)+1];case g.Q:return t[4*(r-1)+2];case g.H:return t[4*(r-1)+3];default:return}}(e,n);if(void 0===o)throw\"bad rs block @ typeNumber:\"+e+\"/errorCorrectionLevel:\"+n;for(var i=o.length/3,a=[],u=0;u<i;u+=1)for(var f=o[3*u+0],c=o[3*u+1],l=o[3*u+2],h=0;h<f;h+=1)a.push(r(c,l));return a},e}(),b=function(){var t=[],r=0,e={getBuffer:function(){return t},getAt:function(r){var e=Math.floor(r/8);return 1==(t[e]>>>7-r%8&1)},put:function(t,r){for(var n=0;n<r;n+=1)e.putBit(1==(t>>>r-n-1&1))},getLengthInBits:function(){return r},putBit:function(e){var n=Math.floor(r/8);t.length<=n&&t.push(0),e&&(t[n]|=128>>>r%8),r+=1}};return e},M=function(t){var r=a,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+2<r.length;)t.put(o(r.substring(n,n+3)),10),n+=3;n<r.length&&(r.length-n==1?t.put(o(r.substring(n,n+1)),4):r.length-n==2&&t.put(o(r.substring(n,n+2)),7))}},o=function(t){for(var r=0,e=0;e<t.length;e+=1)r=10*r+i(t.charAt(e));return r},i=function(t){if(\"0\"<=t&&t<=\"9\")return t.charCodeAt(0)-\"0\".charCodeAt(0);throw\"illegal char :\"+t};return n},x=function(t){var r=u,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+1<r.length;)t.put(45*o(r.charAt(n))+o(r.charAt(n+1)),11),n+=2;n<r.length&&t.put(o(r.charAt(n)),6)}},o=function(t){if(\"0\"<=t&&t<=\"9\")return t.charCodeAt(0)-\"0\".charCodeAt(0);if(\"A\"<=t&&t<=\"Z\")return t.charCodeAt(0)-\"A\".charCodeAt(0)+10;switch(t){case\" \":return 36;case\"$\":return 37;case\"%\":return 38;case\"*\":return 39;case\"+\":return 40;case\"-\":return 41;case\".\":return 42;case\"/\":return 43;case\":\":return 44;default:throw\"illegal char :\"+t}};return n},m=function(r){var e=f,n=t.stringToBytes(r),o={getMode:function(){return e},getLength:function(t){return n.length},write:function(t){for(var r=0;r<n.length;r+=1)t.put(n[r],8)}};return o},L=function(r){var e=c,n=t.stringToBytesFuncs.SJIS;if(!n)throw\"sjis not supported.\";!function(){var t=n(\"友\");if(2!=t.length||38726!=(t[0]<<8|t[1]))throw\"sjis not supported.\"}();var o=n(r),i={getMode:function(){return e},getLength:function(t){return~~(o.length/2)},write:function(t){for(var r=o,e=0;e+1<r.length;){var n=(255&r[e])<<8|255&r[e+1];if(33088<=n&&n<=40956)n-=33088;else{if(!(57408<=n&&n<=60351))throw\"illegal char at \"+(e+1)+\"/\"+n;n-=49472}n=192*(n>>>8&255)+(255&n),t.put(n,13),e+=2}if(e<r.length)throw\"illegal char at \"+(e+1)}};return i},D=function(){var t=[],r={writeByte:function(r){t.push(255&r)},writeShort:function(t){r.writeByte(t),r.writeByte(t>>>8)},writeBytes:function(t,e,n){e=e||0,n=n||t.length;for(var o=0;o<n;o+=1)r.writeByte(t[o+e])},writeString:function(t){for(var e=0;e<t.length;e+=1)r.writeByte(t.charCodeAt(e))},toByteArray:function(){return t},toString:function(){var r=\"\";r+=\"[\";for(var e=0;e<t.length;e+=1)e>0&&(r+=\",\"),r+=t[e];return r+=\"]\"}};return r},S=function(t){var r=t,e=0,n=0,o=0,i={read:function(){for(;o<8;){if(e>=r.length){if(0==o)return-1;throw\"unexpected end of file./\"+o}var t=r.charAt(e);if(e+=1,\"=\"==t)return o=0,-1;t.match(/^\\s$/)||(n=n<<6|a(t.charCodeAt(0)),o+=6)}var i=n>>>o-8&255;return o-=8,i}},a=function(t){if(65<=t&&t<=90)return t-65;if(97<=t&&t<=122)return t-97+26;if(48<=t&&t<=57)return t-48+52;if(43==t)return 62;if(47==t)return 63;throw\"c:\"+t};return i},I=function(t,r,e){for(var n=function(t,r){var e=t,n=r,o=new Array(t*r),i={setPixel:function(t,r,n){o[r*e+t]=n},write:function(t){t.writeString(\"GIF87a\"),t.writeShort(e),t.writeShort(n),t.writeByte(128),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(255),t.writeByte(255),t.writeByte(255),t.writeString(\",\"),t.writeShort(0),t.writeShort(0),t.writeShort(e),t.writeShort(n),t.writeByte(0);var r=a(2);t.writeByte(2);for(var o=0;r.length-o>255;)t.writeByte(255),t.writeBytes(r,o,255),o+=255;t.writeByte(r.length-o),t.writeBytes(r,o,r.length-o),t.writeByte(0),t.writeString(\";\")}},a=function(t){for(var r=1<<t,e=1+(1<<t),n=t+1,i=u(),a=0;a<r;a+=1)i.add(String.fromCharCode(a));i.add(String.fromCharCode(r)),i.add(String.fromCharCode(e));var f,c,g,l=D(),h=(f=l,c=0,g=0,{write:function(t,r){if(t>>>r!=0)throw\"length over\";for(;c+r>=8;)f.writeByte(255&(t<<c|g)),r-=8-c,t>>>=8-c,g=0,c=0;g|=t<<c,c+=r},flush:function(){c>0&&f.writeByte(g)}});h.write(r,n);var s=0,v=String.fromCharCode(o[s]);for(s+=1;s<o.length;){var d=String.fromCharCode(o[s]);s+=1,i.contains(v+d)?v+=d:(h.write(i.indexOf(v),n),i.size()<4095&&(i.size()==1<<n&&(n+=1),i.add(v+d)),v=d)}return h.write(i.indexOf(v),n),h.write(e,n),h.flush(),l.toByteArray()},u=function(){var t={},r=0,e={add:function(n){if(e.contains(n))throw\"dup key:\"+n;t[n]=r,r+=1},size:function(){return r},indexOf:function(r){return t[r]},contains:function(r){return void 0!==t[r]}};return e};return i}(t,r),o=0;o<r;o+=1)for(var i=0;i<t;i+=1)n.setPixel(i,o,e(i,o));var a=D();n.write(a);for(var u=function(){var t=0,r=0,e=0,n=\"\",o={},i=function(t){n+=String.fromCharCode(a(63&t))},a=function(t){if(t<0);else{if(t<26)return 65+t;if(t<52)return t-26+97;if(t<62)return t-52+48;if(62==t)return 43;if(63==t)return 47}throw\"n:\"+t};return o.writeByte=function(n){for(t=t<<8|255&n,r+=8,e+=1;r>=6;)i(t>>>r-6),r-=6},o.flush=function(){if(r>0&&(i(t<<6-r),t=0,r=0),e%3!=0)for(var o=3-e%3,a=0;a<o;a+=1)n+=\"=\"},o.toString=function(){return n},o}(),f=a.toByteArray(),c=0;c<f.length;c+=1)u.writeByte(f[c]);return u.flush(),\"data:image/gif;base64,\"+u};return t}();qrcode.stringToBytesFuncs[\"UTF-8\"]=function(t){return function(t){for(var r=[],e=0;e<t.length;e++){var n=t.charCodeAt(e);n<128?r.push(n):n<2048?r.push(192|n>>6,128|63&n):n<55296||n>=57344?r.push(224|n>>12,128|n>>6&63,128|63&n):(e++,n=65536+((1023&n)<<10|1023&t.charCodeAt(e)),r.push(240|n>>18,128|n>>12&63,128|n>>6&63,128|63&n))}return r}(t)},function(t){\"function\"==typeof define&&define.amd?define([],t):\"object\"==typeof exports&&(module.exports=t())}(function(){return qrcode});";

const VIVO_QR_PAGE_JS = "(function(){\n  if (window.__vivoQrUi) return;\n  window.__vivoQrUi = 1;\n  var enc = new TextEncoder();\n  var dec = new TextDecoder();\n  var BRIDGE = window.__vivoPanelBridge || '/netease-panel/api/vivo_bridge';\n  var LOGIN_PARAM = window.__vivoLoginParam || 'client_id=67&redirect_uri=https%3A%2F%2Fjoint.vivo.com.cn%2Fgame-subaccount-login%3Ffrom%3Dlogin';\n  var VIVO_ORIGIN = 'https://passport.vivo.com.cn';\n  var BRIDGE_BASE = (String(BRIDGE).indexOf('http') === 0 ? String(BRIDGE) : ((location.origin || VIVO_ORIGIN) + (String(BRIDGE).indexOf('/') === 0 ? BRIDGE : '/' + BRIDGE))).replace(/\\/+$/, '');\n  var CLIENT_ID = (String(LOGIN_PARAM).match(/(?:^|[?&])client_id=([^&]+)/) || [])[1] || '67';\n  var MOD_HEX = '805db57ee970019b3797aaeef0cd9f2cf0cef58e3ed33385d036e5cfb9ce9ab19818322970fc1e80d60bbe942b705ab66237c2cd517e9f5c5dfa4f21898c5dc20829f68881f5408de0c2ebfaa3995ed58ac412434003a7df0fadbb44b01b02ac38d23e0831ad179979c9f8c0ba74d8c0b76e7376aa6633e6a365176c6746aab19bc4f4b9958dff919ca471efa2fadc4eeef61f25ebc763283979a3867e98cdf3febae8beb49aff97a6a776ef673755c6e36d85b96490a58e16671d1f9c3de0329fa3f97a771bd1a7d0868cb3d0b9c046244fe750bd36fe1abc6fd16c6803da8e1ab1b6845c9eb33e00f1444e1edf8124846338e97726989790480e782d2278dd';\n  var MOD = BigInt('0x' + MOD_HEX);\n  var EXP = BigInt(65537);\n  var IV = enc.encode('16-Bytes--String');\n\n  function md5hex(str){\n    function rl(n,c){ return (n<<c)|(n>>>(32-c)); }\n    function au(x,y){ var l=(x&0xFFFF)+(y&0xFFFF), m=(x>>16)+(y>>16)+(l>>16); return (m<<16)|(l&0xFFFF); }\n    function cmn(q,a,b,x,s,t){ return au(rl(au(au(a,q),au(x,t)),s),b); }\n    function ff(a,b,c,d,x,s,t){ return cmn((b&c)|((~b)&d),a,b,x,s,t); }\n    function gg(a,b,c,d,x,s,t){ return cmn((b&d)|(c&(~d)),a,b,x,s,t); }\n    function hh(a,b,c,d,x,s,t){ return cmn(b^c^d,a,b,x,s,t); }\n    function ii(a,b,c,d,x,s,t){ return cmn(c^(b|(~d)),a,b,x,s,t); }\n    var bytes = enc.encode(str), len = bytes.length, nblk = ((len+8)>>6)+1, blks = new Array(nblk*16);\n    for (var i=0;i<nblk*16;i++) blks[i]=0;\n    for (i=0;i<len;i++) blks[i>>2] |= bytes[i] << ((i%4)*8);\n    blks[len>>2] |= 0x80 << ((len%4)*8);\n    blks[nblk*16-2] = len*8;\n    var a=1732584193,b=-271733879,c=-1732584194,d=271733878;\n    for (i=0;i<blks.length;i+=16){\n      var oa=a,ob=b,oc=c,od=d;\n      a=ff(a,b,c,d,blks[i],7,-680876936); d=ff(d,a,b,c,blks[i+1],12,-389564586); c=ff(c,d,a,b,blks[i+2],17,606105819); b=ff(b,c,d,a,blks[i+3],22,-1044525330);\n      a=ff(a,b,c,d,blks[i+4],7,-176418897); d=ff(d,a,b,c,blks[i+5],12,1200080426); c=ff(c,d,a,b,blks[i+6],17,-1473231341); b=ff(b,c,d,a,blks[i+7],22,-45705983);\n      a=ff(a,b,c,d,blks[i+8],7,1770035416); d=ff(d,a,b,c,blks[i+9],12,-1958414417); c=ff(c,d,a,b,blks[i+10],17,-42063); b=ff(b,c,d,a,blks[i+11],22,-1990404162);\n      a=ff(a,b,c,d,blks[i+12],7,1804603682); d=ff(d,a,b,c,blks[i+13],12,-40341101); c=ff(c,d,a,b,blks[i+14],17,-1502002290); b=ff(b,c,d,a,blks[i+15],22,1236535329);\n      a=gg(a,b,c,d,blks[i+1],5,-165796510); d=gg(d,a,b,c,blks[i+6],9,-1069501632); c=gg(c,d,a,b,blks[i+11],14,643717713); b=gg(b,c,d,a,blks[i],20,-373897302);\n      a=gg(a,b,c,d,blks[i+5],5,-701558691); d=gg(d,a,b,c,blks[i+10],9,38016083); c=gg(c,d,a,b,blks[i+15],14,-660478335); b=gg(b,c,d,a,blks[i+4],20,-405537848);\n      a=gg(a,b,c,d,blks[i+9],5,568446438); d=gg(d,a,b,c,blks[i+14],9,-1019803690); c=gg(c,d,a,b,blks[i+3],14,-187363961); b=gg(b,c,d,a,blks[i+8],20,1163531501);\n      a=gg(a,b,c,d,blks[i+13],5,-1444681467); d=gg(d,a,b,c,blks[i+2],9,-51403784); c=gg(c,d,a,b,blks[i+7],14,1735328473); b=gg(b,c,d,a,blks[i+12],20,-1926607734);\n      a=hh(a,b,c,d,blks[i+5],4,-378558); d=hh(d,a,b,c,blks[i+8],11,-2022574463); c=hh(c,d,a,b,blks[i+11],16,1839030562); b=hh(b,c,d,a,blks[i+14],23,-35309556);\n      a=hh(a,b,c,d,blks[i+1],4,-1530992060); d=hh(d,a,b,c,blks[i+4],11,1272893353); c=hh(c,d,a,b,blks[i+7],16,-155497632); b=hh(b,c,d,a,blks[i+10],23,-1094730640);\n      a=hh(a,b,c,d,blks[i+13],4,681279174); d=hh(d,a,b,c,blks[i],11,-358537222); c=hh(c,d,a,b,blks[i+3],16,-722521979); b=hh(b,c,d,a,blks[i+6],23,76029189);\n      a=hh(a,b,c,d,blks[i+9],4,-640364487); d=hh(d,a,b,c,blks[i+12],11,-421815835); c=hh(c,d,a,b,blks[i+15],16,530742520); b=hh(b,c,d,a,blks[i+2],23,-995338651);\n      a=ii(a,b,c,d,blks[i],6,-198630844); d=ii(d,a,b,c,blks[i+7],10,1126891415); c=ii(c,d,a,b,blks[i+14],15,-1416354905); b=ii(b,c,d,a,blks[i+5],21,-57434055);\n      a=ii(a,b,c,d,blks[i+12],6,1700485571); d=ii(d,a,b,c,blks[i+3],10,-1894986606); c=ii(c,d,a,b,blks[i+10],15,-1051523); b=ii(b,c,d,a,blks[i+1],21,-2054922799);\n      a=ii(a,b,c,d,blks[i+8],6,1873313359); d=ii(d,a,b,c,blks[i+15],10,-30611744); c=ii(c,d,a,b,blks[i+6],15,-1560198380); b=ii(b,c,d,a,blks[i+13],21,1309151649);\n      a=ii(a,b,c,d,blks[i+4],6,-145523070); d=ii(d,a,b,c,blks[i+11],10,-1120210379); c=ii(c,d,a,b,blks[i+2],15,718787259); b=ii(b,c,d,a,blks[i+9],21,-343485551);\n      a=au(a,oa); b=au(b,ob); c=au(c,oc); d=au(d,od);\n    }\n    function hex(v){ var s=''; for (var i=0;i<4;i++) s += ('0'+((v>>(i*8))&0xFF).toString(16)).slice(-2); return s; }\n    return hex(a)+hex(b)+hex(c)+hex(d);\n  }\n  \n\n  function b64enc(buf){\n    var u = new Uint8Array(buf), s = '';\n    for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);\n    return btoa(s);\n  }\n  function bytesToHex(u){\n    var s = '';\n    for (var i = 0; i < u.length; i++) s += ('0' + u[i].toString(16)).slice(-2);\n    return s;\n  }\n  function hexToBytes(h){\n    var u = new Uint8Array(h.length / 2);\n    for (var i = 0; i < u.length; i++) u[i] = parseInt(h.substr(i * 2, 2), 16);\n    return u;\n  }\n  function randHex(n){\n    var u = new Uint8Array(n), h = '';\n    crypto.getRandomValues(u);\n    for (var i = 0; i < u.length; i++) h += ('0' + u[i].toString(16)).slice(-2);\n    return h;\n  }\n  function modPow(base, exp, mod){\n    var res = BigInt(1), b = base % mod, e = exp;\n    while (e > 0n) {\n      if (e & BigInt(1)) res = (res * b) % mod;\n      b = (b * b) % mod;\n      e >>= BigInt(1);\n    }\n    return res;\n  }\n  function rsaEncrypt(text){\n    var msg = enc.encode(text);\n    var k = 256;\n    var psLen = k - msg.length - 3;\n    if (psLen < 8) throw new Error('rsa_plain_too_long');\n    var rnd = new Uint8Array(psLen), ps = new Uint8Array(psLen);\n    crypto.getRandomValues(rnd);\n    for (var i = 0; i < psLen; i++) ps[i] = 1 + (rnd[i] % 255);\n    var em = new Uint8Array(k);\n    em[0] = 0; em[1] = 2;\n    em.set(ps, 2);\n    em[2 + psLen] = 0;\n    em.set(msg, 3 + psLen);\n    var m = BigInt('0x' + bytesToHex(em));\n    var c = modPow(m, EXP, MOD);\n    var ch = c.toString(16);\n    while (ch.length < 512) ch = '0' + ch;\n    return b64enc(hexToBytes(ch));\n  }\n  async function aesEncryptHex(plain, keyStr){\n    var k = await crypto.subtle.importKey('raw', enc.encode(keyStr), {name:'AES-CBC'}, false, ['encrypt']);\n    var ct = await crypto.subtle.encrypt({name:'AES-CBC', iv:IV}, k, enc.encode(plain));\n    return bytesToHex(new Uint8Array(ct));\n  }\n  async function aesDecryptHex(hex, keyStr){\n    var k = await crypto.subtle.importKey('raw', enc.encode(keyStr), {name:'AES-CBC'}, false, ['decrypt']);\n    var pt = await crypto.subtle.decrypt({name:'AES-CBC', iv:IV}, k, hexToBytes(hex));\n    return dec.decode(pt);\n  }\n  function serializeParams(o){\n    var out = [];\n    Object.keys(o || {}).forEach(function(k){\n      var v = (o[k] === undefined || o[k] === null) ? '' : o[k];\n      out.push(k + '=' + encodeURIComponent(String(v)));\n    });\n    return out.join('&');\n  }\n  async function doBridgeQrPost(path, form, timeoutMs){\n    var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;\n    var to = setTimeout(function(){ try { if (ac) ac.abort(); } catch(e){} }, timeoutMs || 9000);\n    var brBase = BRIDGE_BASE;\n    var brUrl = brBase + '/qr_api?game=' + encodeURIComponent(window.__vivoGameId || '') + '&t=' + Date.now();\n    var opts = { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gameId: window.__vivoGameId || '', path: path, body: form }) };\n    if (ac) opts.signal = ac.signal;\n    try {\n      var br = await fetch(brUrl, opts);\n      var txt0 = await br.text();\n      var j = null;\n      try { j = JSON.parse(txt0); } catch(pe){ j = null; }\n      if (!j || j.ok !== true) throw new Error((j && j.error) ? String(j.error) : ('bridge_bad ' + String(txt0 || '').slice(0, 60)));\n      return String(j.body || '');\n    } finally { clearTimeout(to); }\n  }\n  async function encPost(path, params){\n    var lastErr = null;\n    for (var attempt = 0; attempt < 3; attempt++) {\n      if (attempt > 0) { await new Promise(function(res){ setTimeout(res, 400); }); }\n      var keyStr = randHex(16);\n      var ts = Date.now();\n      var full = {};\n      Object.keys(params || {}).forEach(function(k){ full[k] = params[k]; });\n      full.timeStamp = ts;\n      full.nounce = md5hex(String(ts) + Math.floor(1000 * Math.random()));\n      full.locale = 'zh_CN';\n      full.authcookie = '1';\n      full.e = '3';\n      full.msminv = '26060500';\n      var plain = serializeParams(full);\n      var encData = await aesEncryptHex(plain, keyStr);\n      var encKey = rsaEncrypt(keyStr);\n      var form = 'encData=' + encData + '&encKey=' + encodeURIComponent(encKey) + '&encVer=1_1_2';\n      var txt = '';\n      try {\n        if (String(location.origin || '') === VIVO_ORIGIN) {\n          var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;\n          var to = setTimeout(function(){ try { if (ac) ac.abort(); } catch(e){} }, 8500);\n          var opts = {\n            method: 'POST',\n            cache: 'no-store',\n            credentials: 'same-origin',\n            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'Accept': 'application/json, text/plain, */*', 'X-Requested-With': 'XMLHttpRequest' },\n            body: form\n          };\n          if (ac) opts.signal = ac.signal;\n          var resp;\n          try { resp = await fetch(VIVO_ORIGIN + path, opts); } finally { clearTimeout(to); }\n          if (!resp.ok) throw new Error('http_status_' + resp.status);\n          txt = await resp.text();\n        } else {\n          txt = await doBridgeQrPost(path, form, 9500);\n        }\n      } catch (fe) {\n        lastErr = fe instanceof Error ? fe : new Error(String(fe || 'Load failed'));\n        continue;\n      }\n      if (txt.indexOf('enc:') === 0) txt = await aesDecryptHex(txt.slice(4), keyStr);\n      try { return JSON.parse(txt); } catch(e){ lastErr = new Error('bad_response ' + String(txt || '').slice(0, 120)); }\n    }\n    throw (lastErr || new Error('Load failed'));\n  }\n\n  function el(tag, css, text){\n    var e = document.createElement(tag);\n    if (css) e.style.cssText = css;\n    if (text !== undefined && text !== null) e.textContent = text;\n    return e;\n  }\n  var overlay, imgEl, statusEl, subEl, refreshBtn, webBtn, closeBtn, retryCompleteBtn;\n  var lastCompleteData = null, completing = false;\n  var timer = null, gen = 0, closed = false, busy = false, qrVal = '', polling = false;\n  function setStatus(t, sub){\n    if (statusEl) statusEl.textContent = t || '';\n    if (subEl && sub !== undefined) subEl.textContent = sub || '';\n  }\n  function clearTimer(){ if (timer) { clearTimeout(timer); timer = null; } }\n  function post(msg){ try { if (window.parent && window.parent !== window) window.parent.postMessage(msg, '*'); } catch(e){} }\n  function closeUi(){ closed = true; clearTimer(); gen++; var back = window.__vivoBackUrl || ('/netease-panel?game=' + encodeURIComponent(window.__vivoGameId || '')); if (window.parent === window) { try { location.replace(back); } catch(e) {} return; } post({__vivoPanelClose:true}); try { location.replace(back); } catch(e) {} }\n  function buildUi(){\n    if (overlay) return;\n    overlay = el('div', 'position:fixed;inset:0;z-index:2147483645;background:linear-gradient(160deg,#edf4ff 0%,#f8fbff 52%,#eef7ff 100%);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;');\n    var card = el('div', 'position:relative;width:100%;max-width:330px;background:rgba(255,255,255,.84);backdrop-filter:blur(30px) saturate(1.6);-webkit-backdrop-filter:blur(30px) saturate(1.6);border:1px solid rgba(255,255,255,.62);border-radius:22px;padding:20px 18px 16px;box-sizing:border-box;box-shadow:0 18px 50px rgba(44,72,140,.18);text-align:center;');\n    closeBtn = el('button', 'position:absolute;top:10px;right:12px;width:28px;height:28px;border:0;border-radius:50%;background:#eef3fb;color:#64748b;font-size:18px;line-height:28px;padding:0;', '×');\n    closeBtn.onclick = closeUi;\n    var title = el('div', 'font-size:18px;font-weight:700;color:#0f172a;margin:2px 0 4px;', 'VIVO 扫码登录');\n    subEl = el('div', 'font-size:12px;color:#64748b;line-height:1.5;margin-bottom:12px;', '用 VIVO 手机扫一扫，在手机上确认登录');\n    var qrBox = el('div', 'width:232px;height:232px;margin:0 auto 12px;border-radius:14px;background:#f8fafc;border:1px solid #e2e8f0;display:flex;align-items:center;justify-content:center;overflow:hidden;');\n    imgEl = el('img', 'width:224px;height:224px;display:block;');\n    imgEl.alt = 'VIVO 登录二维码';\n    qrBox.appendChild(imgEl);\n    statusEl = el('div', 'font-size:13px;color:#1d4ed8;font-weight:600;min-height:20px;line-height:1.5;', '正在生成二维码…');\n    refreshBtn = el('button', 'margin-top:12px;width:100%;height:40px;border:0;border-radius:12px;background:#2563eb;color:#fff;font-size:14px;font-weight:600;', '刷新二维码');\n    refreshBtn.onclick = function(){ closed = false; refreshQr(); };\n    retryCompleteBtn = el('button', 'display:none;margin-top:8px;width:100%;height:38px;border:0;border-radius:12px;background:#16a34a;color:#fff;font-size:13px;font-weight:600;', '重试完成登录（无需重扫）');\n    retryCompleteBtn.onclick = function(){ retryComplete(); };\n    var tip = el('div', 'margin-top:10px;font-size:11px;color:#94a3b8;line-height:1.5;', '扫码确认后会自动完成登录，无需输入密码');\n    webBtn = el('button', 'margin-top:10px;width:100%;height:38px;border:1px solid rgba(37,99,235,.28);border-radius:12px;background:rgba(255,255,255,.72);color:#2563eb;font-size:13px;font-weight:600;', '页面登录（手机号 / 密码）');\n    webBtn.onclick = function(){ var wu = window.__vivoWebLoginUrl || 'https://passport.vivo.com.cn/#/login?client_id=67&redirect_uri=https%3A%2F%2Fjoint.vivo.com.cn%2Fgame-subaccount-login%3Ffrom%3Dlogin'; if (window.parent === window) { location.href = wu; return; } post({__vivoPanelWebLogin:true}); try { window.top.location.href = wu; } catch(e) {} };\n    card.appendChild(closeBtn);\n    card.appendChild(title);\n    card.appendChild(subEl);\n    card.appendChild(qrBox);\n    card.appendChild(statusEl);\n    card.appendChild(refreshBtn);\n    card.appendChild(retryCompleteBtn);\n    card.appendChild(tip);\n    card.appendChild(webBtn);\n    var srcBox = el('div', 'margin-top:10px;font-size:10px;color:#94a3b8;line-height:1.5;word-break:break-word;', '参考来源：KKeygen/idv-login（vivo 登录与小号参数）、Naptila/netease-android · ');\n    var srcLink = el('a', 'color:#64748b;text-decoration:underline;', '查看扫码来源与源码 ↗');\n    srcLink.href = 'https://github.com/Lunaoc123/netease-android/tree/main/references/oppo-vivo-qr/vivo-qr';\n    srcLink.target = '_blank';\n    srcLink.rel = 'noopener noreferrer';\n    srcBox.appendChild(srcLink);\n    card.appendChild(srcBox);\n    overlay.appendChild(card);\n    overlay.addEventListener('click', function(ev){ if (ev.target === overlay) closeUi(); });\n    document.body.appendChild(overlay);\n  }\n\n  async function refreshQr(){\n    clearTimer();\n    var my = ++gen;\n    closed = false; busy = true; qrVal = ''; polling = false;\n    lastCompleteData = null;\n    if (retryCompleteBtn) retryCompleteBtn.style.display = 'none';\n    if (refreshBtn) refreshBtn.textContent = '刷新二维码';\n    if (imgEl) imgEl.removeAttribute('src');\n    setStatus('正在生成二维码…', '用 VIVO 手机扫一扫，在手机上确认登录');\n    if (refreshBtn) refreshBtn.disabled = true;\n    try {\n      var r = await encPost('/pass/QRCode/login/generateQRCode', {QRCodeScene:'pcLogin'});\n      if (my !== gen || closed) return;\n      if (!r || r.code !== 0 || !r.data || r.data.scanCodeNum === undefined || r.data.scanCodeNum === null) {\n        throw new Error((r && r.msg) ? r.msg : ('generate_failed code=' + (r && r.code)));\n      }\n      qrVal = String(r.data.scanCodeNum);\n      try {\n        var qrObj = window.qrcode(0, 'M');\n        qrObj.addData(qrVal);\n        qrObj.make();\n        imgEl.src = qrObj.createDataURL(4, 2);\n      } catch(qe) {\n        throw new Error('qr_render_failed ' + String(qe && qe.message || qe));\n      }\n      setStatus('请用 VIVO 手机扫一扫');\n      busy = false;\n      if (refreshBtn) refreshBtn.disabled = false;\n      pollState(my, 0);\n    } catch(e) {\n      if (my !== gen) return;\n      busy = false;\n      if (refreshBtn) refreshBtn.disabled = false;\n      setStatus('二维码获取失败', String(e && e.message || e));\n    }\n  }\n\n  function pollState(my, fails){\n    if (my !== gen || closed || polling) return;\n    timer = setTimeout(async function(){\n      if (my !== gen || closed) return;\n      polling = true;\n      try {\n        var r = await encPost('/pass/QRCode/login/checkQRCodeState', {scanCodeNum:qrVal});\n        polling = false;\n        if (my !== gen || closed) return;\n        if (r && r.code === 0) {\n          var d = r.data || {};\n          setStatus('已扫码，请在手机上确认登录', d.nickName ? ('账号：' + d.nickName) : '请在手机上点“确认登录”');\n          pollConfirm(my, 0);\n        } else if (r && r.code === 15015) {\n          pollState(my, fails);\n        } else if (r && r.code === 15016) {\n          setStatus('二维码已过期，正在刷新…');\n          refreshQr();\n        } else if (r && r.code === 15022) {\n          refreshQr();\n        } else {\n          setStatus('二维码状态异常，请点击刷新', 'code=' + (r && r.code) + ' ' + (r && r.msg || ''));\n        }\n      } catch(e) {\n        polling = false;\n        if (fails < 3 && my === gen && !closed) { pollState(my, fails + 1); }\n        else { setStatus('网络异常，请点击刷新二维码', String(e && e.message || e)); }\n      }\n    }, 2000);\n  }\n\n  function pollConfirm(my, fails){\n    if (my !== gen || closed) return;\n    timer = setTimeout(async function(){\n      if (my !== gen || closed) return;\n      setStatus('已扫码，正在等待手机确认…');\n      try {\n        var r = await encPost('/pass/QRCode/login/checkUserConfirm', {scanCodeNum:qrVal, rememberMe:false, clientId:CLIENT_ID});\n        if (my !== gen || closed) return;\n        if (r && r.code === 0) {\n          completeFlow(my, r.data || {});\n        } else if (r && r.code === 15021) {\n          pollConfirm(my, fails);\n        } else if (r && (r.code === 15016 || r.code === 15022)) {\n          setStatus('二维码已过期，正在刷新…');\n          refreshQr();\n        } else {\n          setStatus('确认登录失败，请点击刷新', 'code=' + (r && r.code) + ' ' + (r && r.msg || ''));\n        }\n      } catch(e) {\n        if (fails < 3 && my === gen && !closed) { pollConfirm(my, fails + 1); }\n        else { setStatus('网络异常，请点击刷新二维码', String(e && e.message || e)); }\n      }\n    }, 2000);\n  }\n\n  async function setDomainsCookie(list){\n    var arr = Array.isArray(list) ? list.slice(0, 8) : [];\n    var jobs = arr.map(function(o){\n      return new Promise(function(resolve){\n        if (!o || !o.reqPath || !o.ticket) { resolve(false); return; }\n        var u;\n        try { u = new URL(String(o.reqPath), VIVO_ORIGIN).href; } catch(e){ resolve(false); return; }\n        var ts = Date.now();\n        var params = { ticket: String(o.ticket), timeStamp: ts, nounce: md5hex(String(ts) + Math.floor(1000*Math.random())), locale: 'zh_CN', authcookie: '1', e: '3', msminv: '26060500' };\n        var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;\n        var to = setTimeout(function(){ try { if (ac) ac.abort(); } catch(e){} }, 2500);\n        var cross = false;\n        try { cross = new URL(u).origin !== location.origin; } catch(e){}\n        var opts = { method: 'POST', credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: serializeParams(params) };\n        if (cross) opts.mode = 'no-cors';\n        if (ac) opts.signal = ac.signal;\n        fetch(u, opts).then(function(){ clearTimeout(to); resolve(true); }, function(){ clearTimeout(to); resolve(false); });\n      });\n    });\n    await Promise.all(jobs);\n  }\n  async function callCompleteApi(data){\n    var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;\n    var to = setTimeout(function(){ try { if (ac) ac.abort(); } catch(e){} }, 30000);\n    var opts = { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gameId: window.__vivoGameId || '', multiDomain: (data && data.multiDomain) || [], parameter: LOGIN_PARAM, openId: (data && (data.openId || data.openid)) || '' }) };\n    if (ac) opts.signal = ac.signal;\n    try {\n      var r = await fetch(BRIDGE_BASE + '/complete?game=' + encodeURIComponent(window.__vivoGameId || '') + '&t=' + Date.now(), opts);\n      var txt = await r.text();\n      try { return JSON.parse(txt); } catch(e) { return { ok: false, error: '完成登录响应格式异常', detail: String(txt || '').slice(0, 80) }; }\n    } finally { clearTimeout(to); }\n  }\n  async function runCompleteNow(my, data){\n    completing = true;\n    setStatus('正在完成 VIVO 登录…', '正在同步登录票据并拉取小号');\n    if (refreshBtn) refreshBtn.disabled = true;\n    if (retryCompleteBtn) retryCompleteBtn.style.display = 'none';\n    try {\n      var out = await callCompleteApi(data);\n      completing = false;\n      if (my !== gen || closed) return;\n      if (out && out.ok) {\n        setStatus('VIVO 登录成功', '已切换 ' + (out.gameName || '当前游戏') + ' 渠道服，正在返回面板…');\n        var dest = out.redirectUrl || (window.__vivoBackUrl || ('/netease-panel?game=' + encodeURIComponent(window.__vivoGameId || '')));\n        setTimeout(function(){\n          if (my !== gen || closed) return;\n          try { if (window.top && window.top !== window) { window.top.location.href = dest; return; } } catch(e) {}\n          try { location.replace(dest); } catch(e) { location.href = dest; }\n        }, 500);\n        return;\n      }\n      if (refreshBtn) { refreshBtn.disabled = false; refreshBtn.textContent = '刷新二维码'; }\n      if (retryCompleteBtn) retryCompleteBtn.style.display = 'block';\n      var msg = String((out && out.error) || '票据同步未完成') + (out && out.detail ? '（' + String(out.detail).slice(0, 90) + '）' : '');\n      setStatus('登录未完成 · 未切换当前模式', msg);\n      return;\n    } catch (e) {\n      completing = false;\n      if (my !== gen) return;\n      if (refreshBtn) { refreshBtn.disabled = false; refreshBtn.textContent = '刷新二维码'; }\n      if (retryCompleteBtn) retryCompleteBtn.style.display = 'block';\n      setStatus('登录请求异常 · 未切换当前模式', String(e && e.message || e));\n    }\n  }\n  async function retryComplete(){\n    if (completing || !lastCompleteData) return;\n    await runCompleteNow(gen, lastCompleteData);\n  }\n  async function completeFlow(my, data){\n    clearTimer();\n    lastCompleteData = data || {};\n    await runCompleteNow(my, lastCompleteData);\n  }\n\n  function boot(){\n    if (!document.body) { setTimeout(boot, 100); return; }\n    buildUi();\n    setTimeout(refreshQr, 50);\n  }\n  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);\n  else boot();\n})();\n";

async function vivoFetchHop(url, jar, method, headers, body, timeoutMs) {
    const tMs = (timeoutMs && timeoutMs > 0) ? Math.floor(timeoutMs) : 6000;
    const jar0 = (jar && typeof jar === "object") ? jar : {};
    const h = Object.assign({}, headers || {});
    const ck = serializeCookies(jar0);
    if (ck) h["Cookie"] = ck;
    const upper = String(method || "GET").toUpperCase();
    const extra = { redirection: false, "auto-redirect": false, timeout: Math.max(2, Math.ceil(tMs / 1000)) };
    let timer = null;
    try {
        const resp = await Promise.race([
            fetchDirect(url, upper, h, (upper === "POST" || upper === "PUT" || upper === "PATCH") ? (body || "") : null, extra),
            new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("hop_timeout_" + tMs)), tMs); }),
        ]);
        const newJar = mergeSetCookies(jar0, (resp && resp.headers) || {});
        return {
            statusCode: Number((resp && resp.statusCode) || 0),
            headers: (resp && resp.headers) || {},
            body: String((resp && resp.body) || ""),
            jar: newJar,
            url: String((resp && (resp.url || resp.finalUrl)) || url || ""),
        };
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function vivoCbOpenId(query) {
    const q = query || {};
    return String(q.openid || q.openId || q.open_id || q.openID || q.uid || "").trim();
}

function vivoQueryFromUrl(url) {
    const raw = String(url || "");
    const qi = raw.indexOf("?");
    if (qi < 0) return {};
    let qs = raw.slice(qi + 1);
    const hi = qs.indexOf("#");
    if (hi >= 0) qs = qs.slice(0, hi);
    return parseQuery(qs);
}

function vivoResolveUrl(base, loc) {
    const l = String(loc || "").trim();
    if (!l) return "";
    if (/^https?:\/\//i.test(l)) return l;
    if (l.indexOf("//") === 0) return "https:" + l;
    if (l.charAt(0) === "/") return "https://passport.vivo.com.cn" + l;
    if (l.charAt(0) === "?") return base.split("?")[0].split("#")[0] + l;
    const basePath = base.split("?")[0].split("#")[0];
    const dir = basePath.slice(0, basePath.lastIndexOf("/") + 1);
    return dir + l;
}

function vivoEscHtml(s) {
    return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function vivoManualFailHtml(gid, out) {
    const backUrl = "https://mgbsdk.matrix.netease.com" + PANEL_PATH + "?game=" + encodeURIComponent(gid);
    const qrUrl = "https://mgbsdk.matrix.netease.com" + PANEL_PATH + "/vivo-login?game=" + encodeURIComponent(gid);
    const errText = String((out && out.error) || "VIVO 登录未完成") + (out && out.detail ? " · " + String(out.detail) : "");
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>VIVO 登录未完成</title>' +
        '<style>body{margin:0;padding:44px 20px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;background:linear-gradient(160deg,#eef4ff,#f8fbff);color:#1e293b;text-align:center}' +
        '.card{max-width:380px;margin:0 auto;background:rgba(255,255,255,.88);border-radius:20px;padding:24px 20px;box-shadow:0 12px 36px rgba(37,99,235,.12)}' +
        'h3{margin:0 0 10px;font-size:18px;color:#b91c1c}p{font-size:13px;color:#475569;line-height:1.6;word-break:break-all}' +
        'a.btn{display:block;margin-top:12px;padding:12px;border-radius:12px;background:#2563eb;color:#fff;text-decoration:none;font-weight:600;font-size:14px}' +
        'a.sub{background:#eef2ff;color:#1d4ed8}</style></head><body><div class="card">' +
        '<h3>VIVO 登录未完成</h3>' +
        '<p>当前游戏模式<b>未切换</b>（保持原登录方式），不会误入官服。请重试扫码或返回面板。</p>' +
        '<p>' + vivoEscHtml(errText) + '</p>' +
        '<a class="btn" href="' + vivoEscHtml(qrUrl) + '">重新扫码登录</a>' +
        '<a class="btn sub" href="' + vivoEscHtml(backUrl) + '">返回控制面板</a>' +
        '</div></body></html>';
}

async function vivoHandleQrApi(state, gid, body) {
    const path = String((body && body.path) || "");
    if (!/^\/pass\/QRCode\/login\/(?:generateQRCode|checkQRCodeState|checkUserConfirm)$/.test(path)) {
        return { ok: false, error: "bad_path", __status: 400 };
    }
    const pq = isPlainObject(state.pendingVivoQr) ? state.pendingVivoQr : {};
    const jar = isPlainObject(pq.cookies) ? pq.cookies : {};
    const h = {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        "User-Agent": CHANNEL_COMMON.vivo.ua,
        "Origin": "https://passport.vivo.com.cn",
        "Referer": "https://passport.vivo.com.cn/",
    };
    const ck = serializeCookies(jar);
    if (ck) h.Cookie = ck;
    const out = await vivoFetchHop("https://passport.vivo.com.cn" + path, jar, "POST", h, String(body.body || ""), 5500);
    state.pendingVivoQr = { gameId: gid, createdAt: pq.createdAt || Date.now(), cookies: (out && out.jar) ? out.jar : jar };
    saveState(state);
    if (!out || Number(out.statusCode) !== 200 || !out.body) {
        return { ok: false, error: "VIVO接口请求失败(status=" + Number(out && out.statusCode || 0) + ")", status: out ? out.statusCode : 0, body: out && out.body ? out.body : "" };
    }
    return { ok: true, status: out.statusCode, body: out.body };
}

// ── OPPO / VIVO official QR scan endpoints (synced from upstream build, hardened closed-loop) ──
const OPPO_ID_V1 = {
        baseUrl: "https://id-cn.heytap.com",
        signKey: "4iAEb620alQ8s8c8ss8o0K8sS",
        signSecret: "80620774fE983aab1E8C564e3f213b62",
        acAppKey: "CuGsbe6HdAe6vDBHFew2Di",
        rsaPubSpki: "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDpgSW5VkZ6/xvh+wMXezrOokNdiupuvuMj4RVJy44byWDupl4H37z907A26RVdFzMeyLUQB4rsDIaXdxCODlljWW+/K96uF5MsDtOFUBw7VlOclIjcYTv/YDQEul8JoXoOuy1Yf3b5sbTpTuVTcl97tAuLJ8PoGe2K7N3B1eUQqQIDAQAB",
        sceneWeb: "7ZnczV5V9PmYBpMCKTiL",
        sceneAndroidSdk: "99m1eE15MAUPz7pEtMUw",
    };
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

function qrHexToBytes(hexStr) {
    const str = String(hexStr || "");
    const out = new Uint8Array(str.length >> 1);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(str.substr(i * 2, 2), 16);
    return out;
}

function fetchWithHardTimeout(url, method, headers, body, timeoutMs) {
    const tMs = timeoutMs && timeoutMs > 0 ? timeoutMs : 6000;
    let timer = null;
    const reqP = Promise.resolve().then(() => fetchDirect(url, method, headers, body));
    const toP = new Promise((_, rej) => {
        timer = setTimeout(() => rej(new Error("fetch_timeout_" + tMs)), tMs);
    });
    return Promise.race([reqP, toP]).then(
        (v) => { if (timer) clearTimeout(timer); return v; },
        (e) => { if (timer) clearTimeout(timer); throw e; }
    );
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

function bytesToHexLower(bytes) {
        let s = "";
        for (let i = 0; i < bytes.length; i++) s += hex2(bytes[i]);
        return s;
    }
function getOppoIdRsaPub() {
    return parseDerRsaSpki(OPPO_ID_V1.rsaPubSpki);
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

async function oppoIdentityV1Post(ctx, pathStr, bodyObj, extraHeaders, timeoutMs) {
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
        const resp = await fetchWithHardTimeout(OPPO_ID_V1.baseUrl + pathStr, "POST", headers, payload, timeoutMs || 6000);
        const raw = String(resp.body || "").trim();
        if (!raw) throw new Error("OPPO 扫码接口空响应 HTTP " + resp.statusCode);
        if (raw.charAt(0) === "{") {
            return JSON.parse(raw);
        }
        const decBytes = aes128CtrCrypt(base64DecodeBytes(raw), keyBytes, ivBytes);
        return JSON.parse(bytesToUtf8(decBytes));
    }

function getVivoQrRsaPub() {
    return parseDerRsaSpki(VIVO_QR.rsaSpki);
}

function vivoEncodeParams(obj) {
        const parts = [];
        for (const k of Object.keys(obj || {})) {
            const v = obj[k];
            parts.push(k + "=" + encodeURIComponent(v === null || v === undefined ? "" : String(v)));
        }
        return parts.join("&");
    }

async function vivoPassportSafePost(pathStr, paramsObj, cookies, timeoutMs) {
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
        const resp = await fetchWithHardTimeout(VIVO_QR.baseUrl + pathStr, "POST", headers, body, timeoutMs || 6000);
        const newCookies = mergeSetCookies(cookies, resp.headers);
        const raw = String(resp.body || "").trim();
        let data = {};
        if (raw.indexOf("enc:") === 0) {
            const dec = aes128CbcDecrypt(qrHexToBytes(raw.slice(4)), aesKey, aesIv);
            data = JSON.parse(bytesToUtf8(dec));
        } else if (raw.charAt(0) === "{") {
            data = JSON.parse(raw);
        }
        return { data, cookies: newCookies, statusCode: resp.statusCode };
    }

function oppoExtractErr(res, fallback) {
        const m = res && res.error && res.error.message;
        const c = res && res.code !== undefined ? String(res.code) : "";
        return (m ? String(m) : fallback) + (c ? " (code=" + c + ")" : "");
    }

function qrCleanVivoPending(state, gid) {
    const gs = getGameState(state, gid);
    if (gs.pendingQr && gs.pendingQr.nearme_vivo) delete gs.pendingQr.nearme_vivo;
    if (state.pendingVivoQr) state.pendingVivoQr = null;
    saveState(state);
}

async function startOppoQr(state, gameId) {
    const gid = resolveGameId(gameId);
    const cfg = getChannelCfg(gid, "oppo");
    const webFallback = PANEL_PATH + "/start/oppo?game=" + encodeURIComponent(gid);
    if (!cfg) return { ok: false, error: "当前游戏未配置 OPPO 渠道" };
    try {
        const ctx = createOppoQrSessionCtx();
        const res = await oppoIdentityV1Post(ctx, "/identity/v1/authn/scan-code/generate-qrcode", { appId: "usercenter-web" }, null, 6500);
        const d = res && res.data;
        if (!res || Number(res.code) !== 200 || !isPlainObject(d) || !d.qid || !d.qrcodeUrl) {
            const msg = oppoExtractErr(res, "二维码接口返回异常");
            return { ok: false, error: "OPPO 二维码获取失败：" + msg, webUrl: webFallback, webLabel: "网页登录" };
        }
        const gs = getGameState(state, gid);
        gs.pendingQr.oppo = Object.assign({}, ctx, {
            qid: String(d.qid),
            qrImg: String(d.qrcodeUrl),
            stage: "scan",
            createdAt: Date.now(),
            checkRetry: 0,
            loginRetry: 0,
        });
        saveState(state);
        return {
            ok: true,
            kind: "img",
            qrImg: String(d.qrcodeUrl),
            webUrl: webFallback,
            webLabel: "网页登录",
            tip: "请用手机“设置-账号”扫码登录",
        };
    } catch (e) {
        return { ok: false, error: "OPPO 二维码获取失败：" + formatErr(e), webUrl: webFallback, webLabel: "网页登录" };
    }
}

async function pollOppoQr(state, gameId) {
    const gid = resolveGameId(gameId);
    const gs = getGameState(state, gid);
    const p = gs.pendingQr && gs.pendingQr.oppo;
    if (p && p.stage === "done_ok") return { status: "ok", nick: p.resultNick || "OPPO" };
    if (!p || !p.qid) return { status: "expired", msg: "请先生成二维码" };
    if (Date.now() - (p.createdAt || 0) > 300000) {
        delete gs.pendingQr.oppo;
        saveState(state);
        return { status: "expired", msg: "二维码已过期，正在刷新..." };
    }
    const oc = getChannelCfg(gid, "oppo") || (CHANNEL_COMMON.oppo || {});
    const sdkHeaders = oc.sdkHeaders || {};

    if (p.stage === "to_sdk" && gs.activeMode === "oppo") {
        const curCred = getChannelCred(gs, "oppo");
        if (curCred && curCred.openToken && curCred.loginResp && curCred.updatedAt >= (p.createdAt || 0) && (!p.lr || curCred.ssoid === p.lr.ssoid)) {
            p.stage = "done_ok";
            p.resultNick = curCred.nick || curCred.ssoid || "OPPO";
            saveState(state);
            return { status: "ok", nick: p.resultNick };
        }
    }

    if (p.stage === "scan") {
        let r;
        try {
            r = await oppoIdentityV1Post(p, "/identity/v1/authn/scan-code/check-qrcode", { qid: p.qid }, null, 5000);
        } catch (e) {
            return { status: "pending", code: "retry", msg: "网络波动，正在继续等待扫码…" };
        }
        const st = (r && r.data && r.data.qrCodeStatus) || "";
        if (st === "INITIAL") return { status: "pending" };
        if (st === "SCANNED") return { status: "scanned", msg: "已扫码，请在手机上确认..." };
        if (st === "EXPIRED" || st === "INVALID") {
            delete gs.pendingQr.oppo;
            saveState(state);
            return { status: "expired", msg: "二维码已失效" };
        }
        if (st === "CANCELED_LOGIN" || st === "CANCELED_AUTHORIZE") {
            delete gs.pendingQr.oppo;
            saveState(state);
            return { status: "expired", msg: "已取消登录" };
        }
        if (st !== "CONFIRMED") {
            p.unknownCnt = (p.unknownCnt || 0) + 1;
            if (p.unknownCnt >= 8) {
                delete gs.pendingQr.oppo;
                saveState(state);
                return { status: "error", msg: "扫码状态异常：" + (oppoExtractErr(r, st || "未知")) };
            }
            saveState(state);
            return { status: "pending", code: "retry" };
        }
        p.cookies = r.cookies || {};
        p.stage = "to_check";
        p.stageAt = Date.now();
        saveState(state);
    }

    if (p.stage === "to_check") {
        try {
            if (!p.ticket) {
                let checkRes = await oppoIdentityV1Post(p, "/identity/v1/authn/check", {
                    accountId: p.qid,
                    sceneId: OPPO_ID_V1.sceneWeb,
                    fromRegisterPage: false,
                    deviceToken: "{}",
                }, { "X-Validation-Method": "scan" }, 4000);
                let pt = checkRes && checkRes.data && checkRes.data.processToken;
                if (!pt) {
                    checkRes = await oppoIdentityV1Post(p, "/identity/v1/authn/check", {
                        accountId: p.qid,
                        sceneId: OPPO_ID_V1.sceneAndroidSdk,
                        fromRegisterPage: false,
                        deviceToken: "{}",
                    }, Object.assign({ "X-Validation-Method": "scan" }, sdkHeaders), 4000);
                    pt = checkRes && checkRes.data && checkRes.data.processToken;
                }
                if (!pt) throw new Error("check 未返回 processToken（" + oppoExtractErr(checkRes, "") + "）");
                p.processToken = pt;
                const valRes = await oppoIdentityV1Post(p, "/identity/v1/authn/validate", {
                    validateParam: {},
                    processToken: pt,
                }, sdkHeaders, 4000);
                const tk = valRes && valRes.data && valRes.data.ticket;
                if (!tk) throw new Error("validate 未返回 ticket（" + oppoExtractErr(valRes, "") + "）");
                p.ticket = tk;
                saveState(state);
            }
            const loginRes = await oppoIdentityV1Post(p, "/identity/v1/authn/login", {
                packages: [oc.pkgHost],
                processToken: p.processToken,
                ticket: p.ticket,
            }, sdkHeaders, 5000);
            if (!loginRes || Number(loginRes.code) !== 200 || !isPlainObject(loginRes.data) || !loginRes.data.accountToken || !loginRes.data.accountToken.idToken) {
                throw new Error("login 返回异常：" + oppoExtractErr(loginRes, "缺少 accountToken"));
            }
            p.lr = loginRes.data;
            p.cookies = Object.assign({}, p.cookies || {}, loginRes.cookies || {});
            p.stage = "to_sdk";
            p.stageAt = Date.now();
            p.loginRetry = 0;
            saveState(state);
        } catch (e) {
            p.checkRetry = (p.checkRetry || 0) + 1;
            const errMsg = formatErr(e).slice(0, 120);
            if (p.checkRetry <= 2 && Date.now() - (p.stageAt || 0) < 25000) {
                saveState(state);
                return { status: "pending", code: "busy", msg: "正在换取 OPPO 登录凭证…" };
            }
            delete gs.pendingQr.oppo;
            saveState(state);
            return { status: "error", msg: "OPPO 扫码票据校验失败：" + errMsg };
        }
    }

    if (p.stage === "to_sdk" && p.lr) {
        try {
            const done = await completeOppoWebLogin(state, gid, p.lr);
            const credNow = getChannelCred(getGameState(state, gid), "oppo") || {};
            const nick = (done && done.nick) || credNow.nick || p.lr.nick || p.lr.ssoid || "OPPO";
            p.stage = "done_ok";
            p.resultNick = nick;
            delete p.lr;
            saveState(state);
            return { status: "ok", nick: nick };
        } catch (e) {
            p.loginRetry = (p.loginRetry || 0) + 1;
            const errMsg = formatErr(e).slice(0, 130);
            if (p.loginRetry <= 2 && Date.now() - (p.stageAt || 0) < 45000) {
                saveState(state);
                return { status: "pending", code: "busy", msg: "正在完成游戏登录（重试 " + p.loginRetry + "）…" };
            }
            delete gs.pendingQr.oppo;
            saveState(state);
            return { status: "error", msg: errMsg || "OPPO 游戏登录未完成（未切换模式）" };
        }
    }
    return { status: "pending", code: "busy", msg: "正在处理扫码登录…" };
}

async function startVivoQr(state, gameId) {
    const gid = resolveGameId(gameId);
    const cfg = getChannelCfg(gid, "nearme_vivo");
    const webFallback = PANEL_PATH + "/start/nearme_vivo?game=" + encodeURIComponent(gid) + "&web=1";
    if (!cfg) return { ok: false, error: "当前游戏未配置 vivo 渠道" };
    try {
        const res = await vivoPassportSafePost("/pass/QRCode/login/generateQRCode", { QRCodeScene: "pcLogin" }, {}, 6500);
        const d = res && res.data;
        if (!d || Number(d.code) !== 0 || !d.data || !d.data.scanCodeNum) {
            return { ok: false, error: "VIVO 二维码获取失败：" + String((d && (d.msg || d.message)) || "未知错误").slice(0, 80), webUrl: webFallback, webLabel: "网页登录" };
        }
        const scanCodeNum = String(d.data.scanCodeNum);
        const jar = res.cookies || {};
        const gs = getGameState(state, gid);
        gs.pendingQr.nearme_vivo = {
            scanCodeNum: scanCodeNum,
            stage: "scan",
            cookies: jar,
            nickName: "",
            openId: String(d.data.openId || d.data.openid || ""),
            createdAt: Date.now(),
            confirmAt: 0,
            retryCount: 0,
        };
        state.pendingVivoQr = {
            gameId: gid,
            createdAt: Date.now(),
            cookies: jar,
            parameter: "client_id=67&redirect_uri=" + encodeURIComponent("https://joint.vivo.com.cn/game-subaccount-login?from=login"),
        };
        saveState(state);
        return {
            ok: true,
            kind: "text",
            qrText: scanCodeNum,
            webUrl: webFallback,
            webLabel: "网页登录",
            tip: "请打开“设置”>“vivo账号”扫码登录",
        };
    } catch (e) {
        return { ok: false, error: "VIVO 二维码获取失败：" + formatErr(e), webUrl: webFallback, webLabel: "网页登录" };
    }
}

async function pollVivoDoComplete(state, gid, p) {
    const t0 = Date.now();
    const BUDGET = 11500;
    let jar = Object.assign({}, (state.pendingVivoQr && state.pendingVivoQr.cookies) || {}, p.cookies || {});
    const ua = CHANNEL_COMMON.vivo.ua;
    const pickH = (h, name) => {
        if (!h) return "";
        const low = String(name).toLowerCase();
        for (const k of Object.keys(h)) {
            if (k.toLowerCase() === low) {
                const v = h[k];
                return Array.isArray(v) ? String(v[0] || "") : String(v || "");
            }
        }
        return "";
    };
    const rawDomains = Array.isArray(p.multiDomain) ? p.multiDomain : [];
    const seen = {};
    const sorted = rawDomains.filter((d) => {
        if (!d || typeof d !== "object" || !d.ticket) return false;
        const rp = d.reqPath || d.domain || d.url || "";
        if (!rp) return false;
        const k = String(rp) + "|" + String(d.ticket);
        if (seen[k]) return false;
        seen[k] = true;
        return true;
    }).sort((a, b) => {
        const ra = String(a.reqPath || a.domain || a.url || "");
        const rb = String(b.reqPath || b.domain || b.url || "");
        return (ra.indexOf("joint.vivo.com.cn") >= 0 ? 0 : 1) - (rb.indexOf("joint.vivo.com.cn") >= 0 ? 0 : 1);
    });

    const targets = sorted.slice(0, 4);
    if (targets.length) {
        const delivered = await Promise.all(targets.map(async (d) => {
            try {
                const reqUrl = vivoResolveUrl("https://passport.vivo.com.cn/", d.reqPath || d.domain || d.url);
                if (!/^https:\/\//i.test(reqUrl)) return null;
                const ts = Date.now();
                const formObj = {};
                for (const k of Object.keys(d)) {
                    if (k === "reqPath" || k === "domain" || k === "url") continue;
                    if (d[k] !== undefined && d[k] !== null && d[k] !== "") formObj[k] = String(d[k]);
                }
                formObj.ticket = String(d.ticket);
                if (!formObj.timeStamp) formObj.timeStamp = String(ts);
                if (!formObj.nounce) formObj.nounce = md5Hex(String(ts) + Math.floor(1000 * Math.random()));
                if (!formObj.locale) formObj.locale = "zh_CN";
                if (!formObj.authcookie) formObj.authcookie = "1";
                if (!formObj.e) formObj.e = "3";
                if (!formObj.msminv) formObj.msminv = "26060500";
                const r = await vivoFetchHop(reqUrl, jar, "POST", {
                    "Accept": "application/json, text/plain, */*",
                    "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                    "User-Agent": ua,
                    "Origin": "https://passport.vivo.com.cn",
                    "Referer": "https://passport.vivo.com.cn/",
                }, encodeForm(formObj), 3300);
                return r && r.jar ? r.jar : null;
            } catch (_) { return null; }
        }));
        for (const dj of delivered) {
            if (dj) for (const ck of Object.keys(dj)) jar[ck] = dj[ck];
        }
    }
    state.pendingVivoQr = { gameId: gid, createdAt: (p.createdAt || Date.now()), cookies: jar };
    p.cookies = jar;
    saveState(state);

    const openIdBody = String(p.openId || "").trim();
    const fastBudget = Math.max(1800, Math.min(3800, 5900 - (Date.now() - t0)));
    if (Date.now() - t0 < 6600) {
        let out = null;
        try {
            out = await vivoFinalizeLogin(state, gid, openIdBody ? { openid: openIdBody } : {}, jar, fastBudget);
        } catch (_) {}
        if (out && out.cookies) jar = out.cookies;
        if (out && out.ok) {
            const c = getChannelCred(getGameState(state, gid), "nearme_vivo");
            return { ok: true, nick: (c && c.nick) || p.nickName || "vivo" };
        }
    }

    let param = String(p.parameter || "").trim();
    if (!param || param.indexOf("client_id=") < 0) {
        const idx = CHANNEL_COMMON.vivo.loginUrl.indexOf("?");
        param = idx >= 0 ? CHANNEL_COMMON.vivo.loginUrl.slice(idx + 1) : "client_id=67&redirect_uri=https%3A%2F%2Fjoint.vivo.com.cn%2Fgame-subaccount-login%3Ffrom%3Dlogin";
    }
    param = param.split("&").filter((s) => s && s !== "cha=1").join("&");
    let hopUrl = "https://passport.vivo.com.cn/v3/web/login/authorize?" + param;
    let callbackUrl = "";
    const visited = {};
    const authDeadline = t0 + 8600;
    for (let hop = 0; hop < 5 && hopUrl && Date.now() < authDeadline; hop++) {
        if (visited[hopUrl]) break;
        visited[hopUrl] = true;
        try {
            const r = await vivoFetchHop(hopUrl, jar, "GET", {
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "User-Agent": ua,
            }, null, Math.max(1200, Math.min(2300, authDeadline - Date.now())));
            if (r && r.jar) jar = r.jar;
            const loc = pickH(r && r.headers, "location");
            const txt = String((r && r.body) || "");
            const cand = loc || ((r && r.url && String(r.url).indexOf("game-subaccount-login") >= 0) ? r.url : "")
                || (txt.match(/https?:\/\/[^\s"'<>]*game-subaccount-login[^\s"'<>]*/) || [""])[0];
            const resolved = cand ? vivoResolveUrl(hopUrl, cand) : "";
            if (resolved && resolved.indexOf("game-subaccount-login") >= 0) {
                callbackUrl = resolved;
                break;
            }
            if (r && r.statusCode >= 300 && r.statusCode < 400 && loc) {
                hopUrl = vivoResolveUrl(hopUrl, loc);
            } else {
                break;
            }
        } catch (_) { break; }
    }

    if (callbackUrl && Date.now() - t0 < 9600) {
        try {
            const cbR = await vivoFetchHop(callbackUrl, jar, "GET", {
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "User-Agent": ua,
                "Referer": "https://passport.vivo.com.cn/",
            }, null, Math.max(1000, Math.min(1800, 9800 - (Date.now() - t0))));
            if (cbR && cbR.jar) jar = cbR.jar;
        } catch (_) {}
        try {
            const parsedCb = parseQuery(callbackUrl.split("?")[1] || "");
            if (!parsedCb.openid && p.openId) parsedCb.openid = p.openId;
            if (parsedCb.ticket || parsedCb.openid || parsedCb.openId || parsedCb.token) {
                const leftMs = Math.max(1200, 11400 - (Date.now() - t0));
                if (Date.now() - t0 < 10300) {
                    const slow = await vivoFinalizeLogin(state, gid, parsedCb, jar, leftMs);
                    if (slow && slow.ok) {
                        const c = getChannelCred(getGameState(state, gid), "nearme_vivo");
                        return { ok: true, nick: (c && c.nick) || p.nickName || "vivo" };
                    }
                    if (slow && slow.cookies) jar = slow.cookies;
                }
            }
        } catch (_) {}
    }
    p.cookies = jar;
    state.pendingVivoQr = { gameId: gid, createdAt: (p.createdAt || Date.now()), cookies: jar };
    saveState(state);
    return { ok: false, detail: "渠道票据暂未就绪" };
}

async function pollVivoQr(state, gameId) {
    const gid = resolveGameId(gameId);
    const gs = getGameState(state, gid);
    const p = gs.pendingQr && gs.pendingQr.nearme_vivo;
    if (p && p.stage === "done_ok") return { status: "ok", nick: p.resultNick || "vivo" };
    if (!p || !p.scanCodeNum) return { status: "expired", msg: "请先生成二维码" };
    if (Date.now() - (p.createdAt || 0) > 300000) {
        qrCleanVivoPending(state, gid);
        return { status: "expired", msg: "二维码已过期" };
    }

    if (p.stage === "exchange" && gs.activeMode === "nearme_vivo") {
        const c0 = getChannelCred(gs, "nearme_vivo");
        if (c0 && c0.openToken && c0.updatedAt >= (p.confirmAt || p.createdAt || 0) - 2000) {
            p.stage = "done_ok";
            p.resultNick = c0.nick || p.nickName || "vivo";
            saveState(state);
            return { status: "ok", nick: p.resultNick };
        }
    }

    if (p.stage === "scan") {
        let res;
        try {
            res = await vivoPassportSafePost("/pass/QRCode/login/checkQRCodeState", { scanCodeNum: p.scanCodeNum }, p.cookies || {}, 4500);
        } catch (e) {
            return { status: "pending", code: "retry", msg: "网络波动，继续等待扫码…" };
        }
        p.cookies = res.cookies || p.cookies || {};
        const d = res.data || {};
        const code = Number(d.code);
        if (code === 15015) {
            saveState(state);
            return { status: "pending" };
        }
        if (code === 15016 || code === 15022 || code === 15017) {
            qrCleanVivoPending(state, gid);
            return { status: "expired", msg: "二维码已失效，请刷新" };
        }
        if (code === 0) {
            p.stage = "confirm";
            p.confirmAt = Date.now();
            if (d.data) {
                p.nickName = d.data.nickName || p.nickName || "";
                p.openId = d.data.openid || d.data.openId || p.openId || "";
            }
            saveState(state);
            return { status: "scanned", msg: "已扫码，请在手机上确认..." };
        }
        p.otherCodeCnt = (p.otherCodeCnt || 0) + 1;
        saveState(state);
        if (p.otherCodeCnt >= 8) {
            qrCleanVivoPending(state, gid);
            return { status: "error", msg: "扫码状态异常：" + String(d.msg || d.message || code || "未知").slice(0, 60) };
        }
        return { status: "pending", code: "retry", msg: "等待扫码（" + (d.msg || code || "处理中") + "）" };
    }

    if (p.stage === "confirm") {
        let cRes;
        try {
            cRes = await vivoPassportSafePost("/pass/QRCode/login/checkUserConfirm", {
                scanCodeNum: p.scanCodeNum,
                rememberMe: true,
                clientId: "67",
            }, p.cookies || {}, 4500);
        } catch (e) {
            return { status: "scanned", msg: "已扫码，正在同步手机端状态…" };
        }
        p.cookies = cRes.cookies || p.cookies || {};
        const cd = (cRes.data && cRes.data.data) || {};
        const cCode = Number(cRes.data && cRes.data.code);
        if (cCode === 15021) {
            saveState(state);
            return { status: "scanned", msg: "已扫码，请在手机上点击确认登录..." };
        }
        if (cCode === 15016 || cCode === 15022 || cCode === 15017) {
            qrCleanVivoPending(state, gid);
            return { status: "expired", msg: "扫码已取消或已过期" };
        }
        if (cCode !== 0) {
            p.confirmErrCnt = (p.confirmErrCnt || 0) + 1;
            saveState(state);
            if (p.confirmErrCnt >= 6) {
                const msg = String((cRes.data && (cRes.data.msg || cRes.data.message)) || ("code=" + cCode)).slice(0, 60);
                qrCleanVivoPending(state, gid);
                return { status: "error", msg: "VIVO 确认失败：" + msg };
            }
            return { status: "scanned", msg: "已扫码，等待确认完成…" };
        }
        p.multiDomain = Array.isArray(cd.multiDomain) ? cd.multiDomain : (p.multiDomain || []);
        p.openId = cd.openId || cd.openid || p.openId || "";
        p.nickName = cd.nickName || p.nickName || "";
        p.parameter = cd.parameter || p.parameter || ("client_id=67&redirect_uri=" + encodeURIComponent("https://joint.vivo.com.cn/game-subaccount-login?from=login"));
        p.stage = "exchange";
        p.exchangeAt = Date.now();
        p.retryCount = 0;
        saveState(state);
    }

    if (p.stage === "exchange") {
        try {
            const r = await pollVivoDoComplete(state, gid, p);
            if (r && r.ok) {
                p.stage = "done_ok";
                p.resultNick = r.nick || p.nickName || "vivo";
                saveState(state);
                return { status: "ok", nick: p.resultNick };
            }
        } catch (e) {
            p.lastExchangeErr = formatErr(e).slice(0, 100);
        }
        p.retryCount = (p.retryCount || 0) + 1;
        const winStart = p.confirmAt || p.exchangeAt || Date.now();
        if (p.retryCount <= 5 && Date.now() - winStart < 90000) {
            saveState(state);
            return { status: "scanned", msg: "已确认，正在拉取渠道服票据（重试 " + p.retryCount + "）…" };
        }
        qrCleanVivoPending(state, gid);
        return { status: "error", msg: "VIVO 已确认但未拿到渠道票据（当前登录方式未切换，可重扫或点「网页登录」）" };
    }

    return { status: "scanned", msg: "正在处理扫码登录…" };
}


const OUR_PLATFORM_ID = "shadowrocket";
const SCRIPT_TAG = "SR-1333";
const SCRIPT_PREFIX = "SR";
const RELEASE_CONFIG_REQUIRED = false;
const SCRIPT_DOWNLOAD_URL = "https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js";
const CONFIG_DOWNLOAD_URL = "https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule";
const REMOTE_MANIFEST_RAW_URL = "https://raw.githubusercontent.com/Lunaoc123/netease-android/main/version.json";
const REMOTE_MANIFEST_API_URL = "https://api.github.com/repos/Lunaoc123/netease-android/contents/version.json?ref=main";
const SCRIPT_CHANGELOG = [
    {
        version: "1333",
        date: "2026-12-28",
        configRequired: false,
        items: [
            "新增面板底部「清除网页缓存」按钮：一键清理浏览器网页缓存（Cache Storage）、远程更新检查缓存与临时扫码会话残留",
            "清除缓存只清临时缓存，已保存的账号、登录凭据、当前登录模式、设备伪装设置和已忽略更新记录全部保留，清理后自动刷新面板数据",
            "同步上线两个独立的网络工具网页（各自独立文件与链接，不合并）：NAS 网络查询面板、CDN 网络面板（含 IP 归属查询）",
            "本次为纯脚本功能更新，未改动拦截规则与三端配置文件，直接在面板点「同步脚本」即可生效"
        ]
    },
    {
        version: "1331",
        date: "2026-12-28",
        configRequired: false,
        items: [
            "补回原版型号的账号验活小圆钮：点一下即可刷新并在线检测当前渠道凭据是否有效，失效自动标红",
            "验活覆盖 4399、哔哩哔哩、华为、荣耀、vivo、OPPO、应用宝(微信/QQ)、九游、快手、233乐园、抖音全部现有渠道，且不会切换你当前选择的登录模式",
            "新增面板「更新日志」：在页面底部点「更新日志」可随时查看每个版本改了什么",
            "新增「重要更新通知」：当以后某次更新更换了拦截规则或模块配置、仅靠同步脚本无法生效时，旧面板会自动弹出提醒并提供「重新获取配置文件」直达按钮",
            "更新检查优先读取 GitHub 更新清单，网络不通时自动改用 NAS 线上脚本核对版本，兼容国内移动网络"
        ]
    },
    {
        version: "1330",
        date: "2026-12-28",
        configRequired: false,
        items: [
            "合入作者新版 OPPO 官方出码与四步换票协议，确认后自动换取渠道服票据",
            "合入作者新版 vivo 加密扫码参数，保留换票重试与失败绝不切官服保护",
            "保留账号登录（网页）与扫码登录双入口"
        ]
    },
    {
        version: "1329",
        date: "2026-12-28",
        configRequired: false,
        items: [
            "四端 vivo 扫码闭环与 Cookie 连续性修复，避免误登官服"
        ]
    }
];

function updParseVerNum(v) {
    const m = String(v == null ? "" : v).match(/(\d{3,6})/);
    return m ? parseInt(m[1], 10) || 0 : 0;
}

function isAllowedUpdateUrl(u) {
    const s = String(u || "");
    return s.indexOf("https://luna.2609026.xyz/") === 0 || s.indexOf("https://raw.githubusercontent.com/Lunaoc123/") === 0;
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
        versions,
        urls,
        changelog: normalizeChangelogList(raw.changelog),
    };
}

async function tryFetchManifestUrl(url, headers, timeoutMs) {
    const sep = url.indexOf("?") >= 0 ? "&" : "?";
    const full = url + sep + "_t=" + Date.now();
    const resp = await fetchWithHardTimeout(full, "GET", headers || {}, "", timeoutMs || 4500);
    if (!resp || Number(resp.statusCode) < 200 || Number(resp.statusCode) >= 300) throw new Error("http_" + (resp && resp.statusCode));
    const txt = String(resp.body || "");
    if (txt.length > 300000) throw new Error("too_large");
    return normalizeRemoteManifest(JSON.parse(txt));
}

async function fetchNasScriptManifest(timeoutMs) {
    const url = SCRIPT_DOWNLOAD_URL;
    const full = url + (url.indexOf("?") >= 0 ? "&" : "?") + "_t=" + Date.now();
    const resp = await fetchWithHardTimeout(full, "GET", { "Cache-Control": "no-cache", "User-Agent": "Mozilla/5.0 (iPhone) netease-panel-check" }, "", timeoutMs || 6000);
    if (!resp || Number(resp.statusCode) < 200 || Number(resp.statusCode) >= 300) throw new Error("nas_http");
    const body = String(resp.body || "");
    if (body.length < 100000 || body.indexOf("SCRIPT_CHANGELOG") < 0) throw new Error("nas_bad_body");
    const verRe = new RegExp("脚本版本\\s+" + SCRIPT_PREFIX + "-(\\d+)");
    const m = verRe.exec(body);
    if (!m) throw new Error("nas_no_ver");
    const verNum = parseInt(m[1], 10) || 0;
    const rcMatch = /const RELEASE_CONFIG_REQUIRED\s*=\s*(true|false)\s*;/.exec(body);
    const cfgReq = rcMatch ? rcMatch[1] === "true" : false;
    const logs = normalizeChangelogList(extractEmbeddedJsonArray(body, "SCRIPT_CHANGELOG") || []);
    const versions = {};
    versions[OUR_PLATFORM_ID] = SCRIPT_PREFIX + "-" + verNum;
    return {
        version: String(verNum),
        notifyVersion: String(verNum),
        configRequired: cfgReq,
        configVersion: String(verNum),
        summary: "已从 NAS 线上脚本核对到最新版本信息",
        updatedAt: "",
        versions,
        urls: { config: CONFIG_DOWNLOAD_URL, script: SCRIPT_DOWNLOAD_URL },
        changelog: logs,
        fromNasScript: true,
    };
}

function fetchFirstValidManifest() {
    const candidates = [
        tryFetchManifestUrl(REMOTE_MANIFEST_RAW_URL, { "Accept": "application/json", "Cache-Control": "no-cache" }, 4500),
        tryFetchManifestUrl(REMOTE_MANIFEST_API_URL, { "Accept": "application/vnd.github.raw+json", "User-Agent": "netease-panel-update-check", "Cache-Control": "no-cache" }, 4500),
        fetchNasScriptManifest(6000),
    ];
    return new Promise((resolve) => {
        let pending = candidates.length;
        let done = false;
        for (const p of candidates) {
            Promise.resolve(p).then((val) => {
                if (!done && val && val.version) { done = true; resolve(val); }
            }).catch(() => {}).finally(() => {
                pending--;
                if (!done && pending === 0) { done = true; resolve(null); }
            });
        }
    });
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
    const cfgOutdated = Boolean(manifest && manifest.configRequired && cfgVer > 0 && confirmedCfgVer < cfgVer);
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

function clearWebCacheData(state) {
    const cleared = [];
    state.cacheClearedAt = Date.now();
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
        const cachedManifest = state.updateCheckCache && state.updateCheckCache.manifest;
        return Object.assign({ ok: true, remoteOk: Boolean(cachedManifest) }, computeUpdateNotice(cachedManifest, state));
    }
    // sub === "check"
    const reqStartedAt = Date.now();
    const force = Boolean(q && (q.force === "1" || q.force === 1));
    const cache = isPlainObject(state.updateCheckCache) ? state.updateCheckCache : null;
    let manifest = cache && isPlainObject(cache.manifest) ? cache.manifest : null;
    let fromCache = false;
    const cdClearAt = Number(state.cacheClearedAt) || 0;
    const inClearCooldown = !force && cdClearAt > 0 && (reqStartedAt - cdClearAt) >= 0 && (reqStartedAt - cdClearAt) < 60 * 1000;
    if (inClearCooldown || (!force && manifest && Date.now() - Number(cache.at || 0) < 10 * 60 * 1000)) {
        fromCache = true;
    } else {
        const fetched = await fetchFirstValidManifest();
        if (fetched) {
            manifest = fetched;
            let clearedAtNow = Number(state.cacheClearedAt) || 0;
            try {
                const freshSt = await loadState();
                if (freshSt && Number(freshSt.cacheClearedAt)) clearedAtNow = Number(freshSt.cacheClearedAt);
            } catch (_) {}
            if (reqStartedAt >= clearedAtNow) {
                state.updateCheckCache = { at: Date.now(), manifest: fetched };
                saveState(state);
            } else {
                manifest = null;
            }
        } else {
            // Keep old cache as fallback display if present, and back off briefly to avoid hammering.
            if (cache && isPlainObject(cache.manifest)) state.updateCheckCache = { at: Date.now() - 8 * 60 * 1000, manifest: cache.manifest };
        }
    }
    const info = computeUpdateNotice(manifest, state);
    return Object.assign({ ok: true, remoteOk: Boolean(manifest), fromCache, checkedAt: Date.now() }, info);
}

function isNetworkErrMessage(msg) {
    return /timeout|timed out|fetch_timeout|network|socket|ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|abort|SSL|TLS|dns|连接超时/i.test(String(msg || ""));
}

function runWithVerifyTimeout(fn, ms) {
    const tMs = ms || 9500;
    let timer = null;
    const reqP = Promise.resolve().then(fn);
    const toP = new Promise((_, rej) => {
        timer = setTimeout(() => rej(new Error("__verify_timeout__")), tMs);
    });
    return Promise.race([reqP, toP]).then(
        (v) => { if (timer) clearTimeout(timer); return v; },
        (e) => { if (timer) clearTimeout(timer); throw e; }
    );
}

async function verifyMyAppQqOnline(state, gs, gid, cred, accountId) {
    const cfg = getChannelCfg(gid, "myapp_qq");
    const openid = String(cred.openid || "").trim();
    const qqAppId = String((cfg && cfg.offer_id) || "").trim();
    if (!cfg || !openid || !cred.atk || !qqAppId) {
        return { ok: true, status: "expired", channel: "myapp_qq", accountId, message: "QQ 登录凭据不完整，请重新登录" };
    }
    const queryOnce = async (atk) => {
        try {
            const resp = await fetchWithHardTimeout(
                "https://graph.qq.com/user/get_user_info?" + encodeForm({
                    access_token: atk,
                    oauth_consumer_key: qqAppId,
                    openid,
                }),
                "GET", {}, "", 8000
            );
            let json = null;
            try { json = JSON.parse(resp.body || "{}"); } catch (_) { json = null; }
            if (resp && Number(resp.statusCode) >= 200 && Number(resp.statusCode) < 300 && json && Number(json.ret) === 0) {
                return { ok: true, json };
            }
            return { ok: false, json, statusCode: resp ? Number(resp.statusCode) : 0 };
        } catch (e) {
            return { ok: false, networkError: true, err: e };
        }
    };
    let r1 = await queryOnce(cred.atk);
    if (!r1.ok && !r1.networkError && cred.rtk && typeof refreshMyAppQqCred === "function") {
        try {
            const nr = await runWithVerifyTimeout(() => refreshMyAppQqCred(cfg, cred, state), 9000);
            if (nr && nr.atk) {
                r1 = await queryOnce(nr.atk);
            }
        } catch (_) {}
    }
    if (r1.ok) {
        const c2 = Object.assign({}, getChannelCred(gs, "myapp_qq") || cred);
        c2.nick = String(r1.json.nickname || "").trim() || String(c2.nick || "").trim() || openid;
        c2.updatedAt = Date.now();
        saveChannelCred(gs, "myapp_qq", c2);
        saveState(state);
        return { ok: true, status: "valid", channel: "myapp_qq", accountId: accountId || bucketActiveIdSafe(gs, "myapp_qq"), nick: c2.nick, message: "凭证有效" };
    }
    if (r1.networkError) {
        return { ok: true, status: "network_error", channel: "myapp_qq", accountId, message: "网络连接异常或超时，请检查网络后重试" };
    }
    return { ok: true, status: "expired", channel: "myapp_qq", accountId, message: "QQ 授权已过期或失效，请重新登录" };
}

function bucketActiveIdSafe(gs, ch) {
    try { return getChannelBucket(gs, ch).activeId || ""; } catch (_) { return ""; }
}

async function verifyMyAppWxOnline(state, gs, gid, cred, accountId) {
    const c = String(cred.openid || "").trim();
    const atk = String(cred.atk || "").trim();
    if (!c || !atk) return { ok: true, status: "expired", channel: "myapp", accountId, message: "微信登录凭据不完整，请重新登录" };
    try {
        const resp = await fetchWithHardTimeout(
            "https://api.weixin.qq.com/sns/userinfo?" + encodeForm({ access_token: atk, openid: c }),
            "GET", {}, "", 8000
        );
        let json = null;
        try { json = JSON.parse(resp.body || "{}"); } catch (_) { json = null; }
        if (resp && Number(resp.statusCode) >= 200 && Number(resp.statusCode) < 300 && json && json.openid && (!json.errcode || Number(json.errcode) === 0)) {
            const c2 = Object.assign({}, getChannelCred(gs, "myapp") || cred);
            if (json.nickname) c2.nick = String(json.nickname);
            c2.updatedAt = Date.now();
            saveChannelCred(gs, "myapp", c2);
            saveState(state);
            return { ok: true, status: "valid", channel: "myapp", accountId, nick: c2.nick || "", message: "凭证有效" };
        }
        if (json && json.errcode) {
            return { ok: true, status: "expired", channel: "myapp", accountId, message: "微信授权已过期（errcode=" + json.errcode + "），请重新登录" };
        }
        return { ok: true, status: "network_error", channel: "myapp", accountId, message: "检测服务响应异常（HTTP " + (resp ? resp.statusCode : 0) + "），请稍后重试" };
    } catch (e) {
        return { ok: true, status: "network_error", channel: "myapp", accountId, message: "网络连接异常或超时，请稍后重试" };
    }
}

async function verifyBiliOnline(state, gs, gid, cred, accountId) {
    const cfg = getChannelCfg(gid, "bilibili_sdk");
    if (!cfg || !cred || !cred.accessKey) {
        return makeVerifyResult("expired", "bilibili_sdk", accountId, "B站登录凭据不完整，请重新登录");
    }
    const params = {
        access_key: String(cred.accessKey),
        game_id: cfg.bili_game_id,
        is_gov_ver: "1",
        timestamp: String(Math.floor(Date.now() / 1000)),
    };
    params.sign = biliSign(params, cfg.app_key);
    let resp;
    try {
        resp = await fetchWithHardTimeout(CHANNEL_COMMON.bilibili.autoLoginUrl, "POST", {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "Mozilla/5.0 PCGameSDK",
        }, encodeForm(params), 8000);
    } catch (_) {
        return makeVerifyResult("network_error", "bilibili_sdk", accountId, "哔哩哔哩接口网络异常或超时，请稍后重试");
    }
    if (Number(resp && resp.statusCode) >= 500) {
        return makeVerifyResult("network_error", "bilibili_sdk", accountId, "哔哩哔哩服务繁忙（HTTP " + resp.statusCode + "），请稍后重试");
    }
    let raw = null;
    try { raw = JSON.parse(String((resp && resp.body) || "")); } catch (_) { raw = null; }
    if (!raw || typeof raw !== "object") {
        return makeVerifyResult("network_error", "bilibili_sdk", accountId, "哔哩哔哩接口响应异常，请稍后重试");
    }
    const dataObj = raw.data && typeof raw.data === "object" ? raw.data : raw;
    const rawCode = raw.code !== undefined ? raw.code : (dataObj.code !== undefined ? dataObj.code : -1);
    const code = Number(rawCode);
    if (code === 0 && (raw.uid || dataObj.uid || raw.mid || dataObj.mid || raw.access_key || dataObj.access_key || Object.keys(dataObj).length > 0)) {
        const c2 = Object.assign({}, getChannelCred(gs, "bilibili_sdk") || cred);
        const ak2 = dataObj.access_key || dataObj.accessKey || raw.access_key;
        const uid2 = dataObj.uid || dataObj.mid || raw.uid || raw.mid;
        const nk2 = dataObj.uname || dataObj.nickname || raw.uname;
        if (ak2) c2.accessKey = String(ak2);
        if (uid2) c2.uid = String(uid2);
        if (!c2.uid && c2.openId) c2.uid = String(c2.openId);
        if (nk2) c2.nick = String(nk2);
        c2.updatedAt = Date.now();
        saveChannelCred(gs, "bilibili_sdk", c2);
        saveState(state);
        return makeVerifyResult("valid", "bilibili_sdk", accountId, "凭证有效，已通过在线检测", c2.nick || "");
    }
    return makeVerifyResult("expired", "bilibili_sdk", accountId, "B站登录凭证已过期或失效，请重新登录");
}

function makeVerifyResult(status, channel, accountId, message, nick, extra) {
    const base = { ok: true, status, channel, accountId: String(accountId || ""), nick: String(nick || ""), message: String(message || "") };
    return extra ? Object.assign(base, extra) : base;
}

async function verifyChannelSession(state, gameId, channelId, aidHint) {
    const gid = resolveGameId(gameId);
    const ch = String(channelId || "").trim();
    const cfg = getChannelCfg(gid, ch);
    if (!cfg) return { ok: false, error: "当前游戏未配置该渠道", channel: ch };
    const gs = getGameState(state, gid);
    const bucket = getChannelBucket(gs, ch);
    const cred = getChannelCred(gs, ch);
    if (!cred) return { ok: false, error: "该渠道尚未登录", channel: ch };
    const aidOut = String(bucket.activeId || aidHint || "");

    if (ch === "douyin") {
        if (cred.session && (cred.uid || cred.userId)) {
            return makeVerifyResult("local_ok", ch, aidOut, "本地登录凭据已保存（抖音票据在游戏登录时实时验证）", cred.nick);
        }
        return makeVerifyResult("expired", ch, aidOut, "本地登录凭据不完整，请重新登录抖音渠道");
    }

    const runnerMap = {
        "myapp_qq": () => verifyMyAppQqOnline(state, gs, gid, cred, aidOut),
        "myapp": () => verifyMyAppWxOnline(state, gs, gid, cred, aidOut),
        "4399com": () => prepare4399Session(state, gid),
        "bilibili_sdk": () => verifyBiliOnline(state, gs, gid, cred, aidOut),
        "huawei": () => prepareHuaweiSession(state, gid, true),
        "honor_sdk": () => prepareHonorSession(state, gid),
        "nearme_vivo": () => prepareVivoSession(state, gid),
        "oppo": () => prepareOppoSession(state, gid),
        "uc_platform": () => prepareUcSession(state, gid, true),
        "kuaishou_new": () => prepareKuaishouSession(state, gid, true),
        "m233": () => prepareM233Session(state, gid, { silent: true }),
    };
    const runner = runnerMap[ch];
    if (!runner) {
        return makeVerifyResult("local_ok", ch, aidOut, "该渠道暂不支持在线预检，请在游戏中实测", cred.nick);
    }

    let session = null;
    try {
        session = await runWithVerifyTimeout(runner, 9500);
    } catch (e) {
        const em = String((e && e.message) || e || "");
        if (em.indexOf("__verify_timeout__") >= 0 || isNetworkErrMessage(em)) {
            return makeVerifyResult("network_error", ch, aidOut, "检测超时或网络异常，请检查网络后重试", cred.nick);
        }
        return makeVerifyResult("network_error", ch, aidOut, "检测请求异常，请稍后重试", cred.nick);
    }

    if (ch === "myapp_qq" || ch === "myapp" || ch === "bilibili_sdk") {
        if (session && session.status) {
            if (!session.accountId) session.accountId = aidOut;
            return session;
        }
        return makeVerifyResult("network_error", ch, aidOut, "检测未返回有效结果，请稍后重试", cred.nick);
    }
    const diag = String((session && session.diag) || "");
    const latest = getChannelCred(gs, ch) || cred;
    const nick = String((latest && latest.nick) || cred.nick || "");
    const liveMap = {
        "oppo": (d, s) => Boolean(s),
        "4399com": (d) => d === "rt_ok" || d === "state_ok",
        "bilibili_sdk": (d) => d === "auto_ok",
        "huawei": (d) => d === "hw_openid_ok" || d === "hw_sign_ok",
        "honor_sdk": (d) => d === "cfg_ok" || d === "st_ok",
        "nearme_vivo": (d) => d === "use_ok",
        "uc_platform": (d) => d === "rt_ok",
        "kuaishou_new": (d) => d === "kuaishou_refreshed",
        "m233": (d) => d === "m233_direct_refresh_ok",
    };
    const checker = liveMap[ch];
    const liveOk = Boolean(session) && Boolean(checker) && checker(diag, session);
    if (liveOk) {
        return makeVerifyResult("valid", ch, aidOut, "凭证有效，已通过在线检测", nick, { diag });
    }
    if (ch === "bilibili_sdk" && diag === "auto_err") {
        return makeVerifyResult("network_error", ch, aidOut, "哔哩哔哩接口网络异常，请稍后重试", nick, { diag });
    }
    if (ch === "uc_platform" && session && diag === "cached") {
        const nowSec = Math.floor(Date.now() / 1000);
        if (latest && Number(latest.sidExpireTime || 0) > nowSec + 60) {
            return makeVerifyResult("local_ok", ch, aidOut, "本地会话有效期未到期（无需刷新）", nick, { diag });
        }
        return makeVerifyResult("expired", ch, aidOut, "会话已到期且在线续期未成功，请重新登录", nick, { diag });
    }
    if (ch === "kuaishou_new" && session && diag === "kuaishou_cached" && !cred.refreshToken) {
        return makeVerifyResult("local_ok", ch, aidOut, "本地凭据已保存（无自动刷新凭据，请进游戏实测）", nick, { diag });
    }
    return makeVerifyResult("expired", ch, aidOut, "凭证已过期或在线续期失败，请重新登录", nick, { diag });
}

async function vivoHandleComplete(state, gid, body) {
    const t0 = Date.now();
    const cfg = getChannelCfg(gid, "nearme_vivo");
    if (!cfg) return { ok: false, error: "当前游戏未配置 VIVO 渠道" };
    const pq = isPlainObject(state.pendingVivoQr) ? state.pendingVivoQr : {};
    let jar = isPlainObject(pq.cookies) ? Object.assign({}, pq.cookies) : {};
    const rawDomains = Array.isArray(body && body.multiDomain) ? body.multiDomain : (Array.isArray(pq.multiDomain) ? pq.multiDomain : []);
    const seen = {};
    const sorted = rawDomains.filter((d) => {
        if (!d || typeof d !== "object" || !d.ticket) return false;
        const rp = d.reqPath || d.domain || d.url || "";
        if (!rp) return false;
        const k = String(rp) + "|" + String(d.ticket);
        if (seen[k]) return false;
        seen[k] = true;
        return true;
    }).sort((a, b) => {
        const ra = String(a.reqPath || a.domain || a.url || "");
        const rb = String(b.reqPath || b.domain || b.url || "");
        return (ra.indexOf("joint.vivo.com.cn") >= 0 ? 0 : 1) - (rb.indexOf("joint.vivo.com.cn") >= 0 ? 0 : 1);
    });
    if (!Object.keys(jar).length && !sorted.length) {
        return { ok: false, error: "扫码会话已失效，请重新扫码" };
    }
    const ua = CHANNEL_COMMON.vivo.ua;
    let lastDetail = "";
    const pickHeader = (h, name) => {
        if (!h) return "";
        const low = String(name).toLowerCase();
        for (const k of Object.keys(h)) {
            if (k.toLowerCase() === low) {
                const v = h[k];
                return Array.isArray(v) ? String(v[0] || "") : String(v || "");
            }
        }
        return "";
    };

    // 1) Deliver tickets to each domain's setCookie endpoint (joint.vivo.com.cn first). Budget <= 6s.
    for (let di = 0; di < sorted.length && di < 8; di++) {
        if (di > 0 && (Date.now() - t0) > 6000) break;
        const rem = 6000 - (Date.now() - t0);
        if (rem < 1400) break;
        const d = sorted[di];
        const reqUrl = vivoResolveUrl("https://passport.vivo.com.cn/", d.reqPath || d.domain || d.url);
        if (!/^https:\/\//i.test(reqUrl)) continue;
        let host = "joint.vivo.com.cn";
        try { host = new URL(reqUrl).host || host; } catch (_) {}
        const ts = Date.now();
        const formObj = {};
        for (const k of Object.keys(d)) {
            if (k === "reqPath" || k === "domain" || k === "url") continue;
            if (d[k] !== undefined && d[k] !== null && d[k] !== "") formObj[k] = String(d[k]);
        }
        formObj.ticket = String(d.ticket);
        if (!formObj.timeStamp) formObj.timeStamp = String(ts);
        if (!formObj.nounce) formObj.nounce = md5Hex(String(ts) + Math.floor(1000 * Math.random()));
        if (!formObj.locale) formObj.locale = "zh_CN";
        if (!formObj.authcookie) formObj.authcookie = "1";
        if (!formObj.e) formObj.e = "3";
        if (!formObj.msminv) formObj.msminv = "26060500";
        try {
            const r = await vivoFetchHop(reqUrl, jar, "POST", {
                "Accept": "application/json, text/plain, */*",
                "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                "User-Agent": ua,
                "Origin": "https://passport.vivo.com.cn",
                "Referer": "https://passport.vivo.com.cn/",
            }, encodeForm(formObj), Math.max(1500, Math.min(3500, rem)));
            if (r && r.jar) jar = r.jar;
            let hd = {};
            try { hd = JSON.parse(String(r && r.body || "{}")); } catch (_) {}
            lastDetail = "投递" + host + " HTTP " + (r && r.statusCode) + " code=" + (hd.code !== undefined ? hd.code : "?");
            log("vivo_md_deliver", gid + " " + host + " http=" + (r && r.statusCode) + " code=" + (hd.code !== undefined ? hd.code : "?"));
        } catch (e) {
            lastDetail = "投递" + host + "异常 " + String((e && e.message) || e || "");
        }
    }
    state.pendingVivoQr = { gameId: gid, createdAt: pq.createdAt || Date.now(), cookies: jar };
    saveState(state);

    const openIdBody = String((body && (body.openId || body.openid)) || "").trim();
    const cleanOut = (o) => { if (o && o.cookies) delete o.cookies; return o; };

    // 2) Fast path: try union/get + union/use directly with the backend jar first (normally 3-5s total).
    let out = await vivoFinalizeLogin(state, gid, openIdBody ? { openid: openIdBody } : {}, jar, 7000);
    if (out && out.cookies) jar = out.cookies;
    if (out && out.ok) {
        cleanOut(out);
        out.redirectUrl = PANEL_PATH + "?game=" + encodeURIComponent(gid) + "&msg=vivo_ok";
        return out;
    }
    if (Date.now() - t0 > 16500) {
        if (out) out.detail = (String(out.detail || "") + (lastDetail ? " | " + lastDetail : "")).slice(0, 240);
        return cleanOut(out || { ok: false, error: "VIVO 登录未完成", detail: lastDetail });
    }

    // 3) Slow path fallback: passport authorize redirect chain -> game-subaccount-login landing to enrich cookies -> finalize again.
    let param = String((body && body.parameter) || (pq && pq.parameter) || "").trim();
    if (!param || param.indexOf("client_id=") < 0) {
        const idx = CHANNEL_COMMON.vivo.loginUrl.indexOf("?");
        param = idx >= 0 ? CHANNEL_COMMON.vivo.loginUrl.slice(idx + 1) : "client_id=67&redirect_uri=https%3A%2F%2Fjoint.vivo.com.cn%2Fgame-subaccount-login%3Ffrom%3Dlogin";
    }
    param = param.split("&").filter((s) => s && s !== "cha=1").join("&");
    let hopUrl = "https://passport.vivo.com.cn/v3/web/login/authorize?" + param;
    let callbackUrl = "";
    const visited = {};
    const authDeadline = t0 + 16500;
    for (let hop = 0; hop < 6 && hopUrl; hop++) {
        if (Date.now() > authDeadline) { lastDetail = "authorize 跳转预算耗尽"; break; }
        if (visited[hopUrl]) break;
        visited[hopUrl] = true;
        try {
            const r = await vivoFetchHop(hopUrl, jar, "GET", {
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "User-Agent": ua,
            }, null, Math.max(1500, Math.min(4000, authDeadline - Date.now())));
            if (r && r.jar) jar = r.jar;
            lastDetail = "authorize HTTP " + (r && r.statusCode);
            const loc = pickHeader(r && r.headers, "location");
            const txt = String(r && r.body || "");
            const cand = loc || (r && r.url && String(r.url).indexOf("game-subaccount-login") >= 0 ? r.url : "")
                || (txt.match(/https?:\/\/[^\s"'<>]*game-subaccount-login[^\s"'<>]*/) || [""])[0];
            const resolved = cand ? vivoResolveUrl(hopUrl, cand) : "";
            if (resolved && resolved.indexOf("game-subaccount-login") >= 0) {
                callbackUrl = resolved;
                break;
            }
            if (r && r.statusCode >= 300 && r.statusCode < 400 && loc) {
                hopUrl = vivoResolveUrl(hopUrl, loc);
            } else {
                break;
            }
        } catch (e) {
            lastDetail = "authorize 异常 " + String((e && e.message) || e || "");
            break;
        }
    }

    if (callbackUrl && Date.now() < t0 + 20500) {
        try {
            const r = await vivoFetchHop(callbackUrl, jar, "GET", {
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "User-Agent": ua,
                "Referer": "https://passport.vivo.com.cn/",
            }, null, Math.max(1500, Math.min(3500, t0 + 21000 - Date.now())));
            if (r && r.jar) jar = r.jar;
            const extraLoc = (r && r.url && String(r.url).indexOf("game-subaccount-login") >= 0) ? r.url : pickHeader(r && r.headers, "location");
            if (extraLoc && String(extraLoc).indexOf("game-subaccount-login") >= 0) {
                const ex = vivoResolveUrl(callbackUrl, extraLoc);
                if (ex.indexOf("game-subaccount-login") >= 0) callbackUrl = ex;
            }
        } catch (e) {
            lastDetail += " | 回调落地异常 " + String((e && e.message) || e || "");
        }
    }

    const q = callbackUrl ? vivoQueryFromUrl(callbackUrl) : {};
    if (!vivoCbOpenId(q)) {
        const fallbackOid = openIdBody || (pq && pq.openId) || "";
        if (fallbackOid) q.openid = fallbackOid;
    }
    const leftMs = 25500 - (Date.now() - t0);
    if (leftMs < 1800) {
        if (out) out.detail = (String(out.detail || "") + " | " + lastDetail).slice(0, 240);
        return cleanOut(out || { ok: false, error: "VIVO 登录未完成", detail: lastDetail || "登录超时" });
    }
    out = await vivoFinalizeLogin(state, gid, q, jar, Math.max(4000, Math.min(10000, leftMs)));
    cleanOut(out);
    if (out && !out.ok) {
        out.detail = (String(out.detail || "") + " | " + lastDetail).slice(0, 240);
        return out;
    }
    out.redirectUrl = PANEL_PATH + "?game=" + encodeURIComponent(gid) + "&msg=vivo_ok";
    return out;
}

async function vivoFinalizeLogin(state, gid, query, cookies, budgetMs) {
    const game = getGame(gid);
    const cfg = getChannelCfg(gid, "nearme_vivo");
    if (!cfg) return { ok: false, error: "当前游戏未配置 VIVO 渠道", cookies };
    const bMs = (budgetMs && budgetMs > 0) ? Math.floor(budgetMs) : 14000;
    const tFin = Date.now();
    let info = null;
    for (let vAttempt = 0; vAttempt < 3; vAttempt++) {
        if (vAttempt > 0) {
            const leftGet = Math.floor(bMs * 0.5) - (Date.now() - tFin);
            if (leftGet < 1700) break;
            await vivoSleep(350);
        }
        const remGet = Math.floor(bMs * 0.5) - (Date.now() - tFin);
        const perGet = Math.max(1600, Math.min(4500, remGet));
        try {
            info = await vivoFetchSubAccounts(cfg, (info && info.cookies) ? info.cookies : cookies, perGet);
        } catch (e) {
            info = { ok: false, cookies: cookies, http: 0, code: "ERR", msg: String((e && e.message) || e || ""), raw: "" };
        }
        const d = (info && info.data && isPlainObject(info.data)) ? info.data : {};
        const arr = Array.isArray(d.subAccounts) ? d.subAccounts : (Array.isArray(d.subAccountList) ? d.subAccountList : (Array.isArray(d.subList) ? d.subList : (Array.isArray(d.list) ? d.list : [])));
        if (info && info.ok && (arr.length > 0 || d.openToken || d.token)) break;
    }
    if (info && info.cookies) cookies = info.cookies;
    if (!info || !info.ok || !isPlainObject(info.data)) {
        const detail = "HTTP " + (info && info.http !== undefined ? info.http : "?")
            + " code=" + (info && info.code !== undefined ? info.code : "?")
            + (info && info.msg ? " " + info.msg : "");
        return { ok: false, error: "VIVO 拉取小号失败", detail: detail.slice(0, 180), cookies };
    }
    const rawSubs = Array.isArray(info.data.subAccounts) ? info.data.subAccounts
        : (Array.isArray(info.data.subAccountList) ? info.data.subAccountList
        : (Array.isArray(info.data.subList) ? info.data.subList
        : (Array.isArray(info.data.list) ? info.data.list : [])));
    let subs = rawSubs.map((s) => ({
        subOpenId: String((s && (s.subOpenId || s.openId || s.subOpenid)) || ""),
        nickName: String((s && (s.nickName || s.nick)) || "默认帐号"),
    })).filter((s) => s.subOpenId);
    const openId = String(info.data.openId || vivoCbOpenId(query) || "").trim();
    if (!openId) {
        return { ok: false, error: "VIVO 未返回 openid", cookies };
    }
    const fallbackToken = String(info.data.openToken || info.data.token || "");
    if (subs.length === 0) {
        if (fallbackToken) {
            subs = [{ subOpenId: openId, nickName: String(info.data.nickName || "默认帐号") }];
        } else {
            return { ok: false, error: "未找到可用的 VIVO 小号", cookies };
        }
    }

    const gs = getGameState(state, gid);
    const prev = findChannelCredById(gs, "nearme_vivo", openId) || {};
    const chosen = subs.find((s) => s.subOpenId === prev.subOpenId) || subs[0];
    let useRes = { ok: false, openToken: "", cookies: cookies, code: null, msg: "", http: 0 };
    if (!(subs.length === 1 && chosen.subOpenId === openId && fallbackToken)) {
        for (let uAttempt = 0; uAttempt < 2; uAttempt++) {
            if (uAttempt > 0) {
                if ((bMs - (Date.now() - tFin)) < 2200) break;
                await vivoSleep(300);
            }
            const remUse = bMs - (Date.now() - tFin);
            if (remUse < 1800) break;
            try {
                useRes = await vivoUseSubAccount(cfg, cookies, chosen.subOpenId, Math.max(1600, Math.min(4500, remUse - 300)));
            } catch (e) {
                useRes = { ok: false, openToken: "", cookies: cookies, http: 0, code: "ERR", msg: String((e && e.message) || e || "") };
            }
            if (useRes && useRes.cookies) cookies = useRes.cookies;
            if (useRes && useRes.ok && useRes.openToken) break;
        }
    }
    const openToken = (useRes && useRes.ok && useRes.openToken) ? String(useRes.openToken) : fallbackToken;
    if (!openToken) {
        const detail = "HTTP " + (useRes && useRes.http !== undefined ? useRes.http : "?")
            + " code=" + (useRes && useRes.code !== undefined ? useRes.code : "?")
            + (useRes && useRes.msg ? " " + useRes.msg : "");
        return { ok: false, error: "VIVO 获取游戏票据失败", detail: detail.slice(0, 180), cookies };
    }

    const cred = {
        openId,
        nick: String(info.data.nickName || "") + "-" + chosen.nickName,
        subOpenId: chosen.subOpenId,
        openToken,
        subAccounts: subs,
        cookies,
        updatedAt: Date.now(),
    };
    saveChannelCred(gs, "nearme_vivo", cred);
    gs.activeMode = "nearme_vivo";
    state.panelGame = gid;
    state.redirectGame = gid;
    state.pendingVivoQr = null;
    state.pendingVivoLogin = null;
    saveState(state);
    notify((game ? game.name : gid) + " VIVO 登录成功", cred.nick, "共 " + subs.length + " 个小号，可在面板切换");
    return { ok: true, gid, nick: cred.nick, count: subs.length, gameName: game ? game.name : gid, cookies };
}

async function handleVivoBridgeAction(state, gid, sub, body) {
    try {
        if (sub === "/qr_api") return await vivoHandleQrApi(state, gid, body);
        if (sub === "/complete") {
            return await Promise.race([
                vivoHandleComplete(state, gid, body || {}),
                new Promise((_, rej) => setTimeout(() => rej(new Error("VIVO完成登录超时，请点击重试（无需重扫）")), 45000)),
            ]);
        }
        return { ok: false, error: "not_found", __status: 404 };
    } catch (err) {
        return { ok: false, error: "VIVO桥接异常: " + formatErr(err).slice(0, 100) };
    }
}

function buildVivoQrLoginHtml(gameId) {
    const safeJson = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    const qIdx = CHANNEL_COMMON.vivo.loginUrl.indexOf("?");
    const loginParam = qIdx >= 0 ? CHANNEL_COMMON.vivo.loginUrl.slice(qIdx + 1) : "client_id=67&redirect_uri=https%3A%2F%2Fjoint.vivo.com.cn%2Fgame-subaccount-login%3Ffrom%3Dlogin";
    const panelBridge = PANEL_PATH + "/api/vivo_bridge";
    const backUrl = PANEL_PATH + "?game=" + encodeURIComponent(gameId) + "&msg=vivo_ok";
    const webLoginUrl = PANEL_PATH + "/start/nearme_vivo?game=" + encodeURIComponent(gameId) + "&web=1";
    const libInline = VIVO_QR_LIB_JS.replace(/<\/script/gi, "<\\/script");
    const qrInline = VIVO_QR_PAGE_JS.replace(/<\/script/gi, "<\\/script");
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">' +
        '<title>VIVO 扫码登录</title>' +
        '<style>html,body{margin:0;padding:0;width:100%;height:100%;background:linear-gradient(160deg,#edf4ff 0%,#f8fbff 52%,#eef7ff 100%);color:#334155;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;}</style>' +
        '</head><body>' +
        '<script>window.__vivoGameId=' + safeJson(gameId) + ';window.__vivoPanelBridge=' + safeJson(panelBridge) + ';window.__vivoLoginParam=' + safeJson(loginParam) + ';window.__vivoBackUrl=' + safeJson(backUrl) + ';window.__vivoWebLoginUrl=' + safeJson(webLoginUrl) + ';</script>' +
        '<script>' + libInline + '</script>' +
        '<script>' + qrInline + '</script>' +
        '</body></html>';
}

    async function handleVivoCallbackResponse(qs) {
        const query = parseQuery(qs || "");
        if (!query.openid && !query.openId && !query.open_id) return doneOnce({});

        const reqCookie = getHeader($request.headers, "Cookie");
        const state = loadState();
        const pvNow = Date.now();
        const pvLoginG = (isPlainObject(state.pendingVivoLogin) && pvNow - Number(state.pendingVivoLogin.createdAt || 0) < 15 * 60 * 1000) ? state.pendingVivoLogin.gameId : "";
        const pvQrObj = (isPlainObject(state.pendingVivoQr) && pvNow - Number(state.pendingVivoQr.createdAt || 0) < 15 * 60 * 1000) ? state.pendingVivoQr : null;
        const pvQrG = pvQrObj ? pvQrObj.gameId : "";
        const gid = resolveGameId(query.game || pvLoginG || pvQrG || state.redirectGame || state.panelGame);
        if (!getChannelCfg(gid, "nearme_vivo")) {
            return htmlResponseReply("<h3>当前游戏未配置 VIVO 渠道</h3><p><a href='" + PANEL_BASE + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
        }
        let cookies = Object.assign({}, (pvQrObj && pvQrObj.cookies) || {});
        cookies = mergeSetCookies(cookies, parseCookieString(reqCookie));
        cookies = mergeSetCookies(cookies, $response.headers || {});
        const out = await vivoFinalizeLogin(state, gid, query, cookies, 8000);
        if (out && out.ok) {
            state.redirectGame = gid;
            saveState(state);
            return htmlRedirectInResponse("https://mgbsdk.matrix.netease.com" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "&msg=vivo_ok", "VIVO 登录成功");
        }
        log("vivo_cb_fail", "gid=" + gid + " err=" + (out && out.error));
        return htmlResponseReply(vivoManualFailHtml(gid, out || {}));
    }

    async function prepareVivoSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "nearme_vivo");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "nearme_vivo");
        if (!cfg || !c || !c.subOpenId || !c.cookies) return null;
        const cred = Object.assign({}, c);
        let diag = "cached";
        try {
            const useRes = await vivoUseSubAccount(cfg, cred.cookies, cred.subOpenId);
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
        if (!cfg) throw new Error("当前游戏未配置 OPPO 渠道");
        if (!isPlainObject(loginResp) && typeof loginResp !== "string") throw new Error("登录响应格式不正确");
        if (typeof loginResp === "string") {
            try { const pj = JSON.parse(loginResp); if (isPlainObject(pj)) loginResp = pj; } catch (_) {}
        }
        if (isPlainObject(loginResp) && isPlainObject(loginResp.loginResp)) loginResp = loginResp.loginResp;
        if (isPlainObject(loginResp) && isPlainObject(loginResp.data)) {
            const d0 = loginResp.data;
            if ((!loginResp.accountToken && !loginResp.secondaryTokenMap && !loginResp.ssoid) || isPlainObject(d0.loginResp)) {
                loginResp = isPlainObject(d0.loginResp) ? d0.loginResp : d0;
            }
        }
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
        const withTimeout = (p, ms, label) => Promise.race([
            p,
            new Promise((_, rej) => setTimeout(() => rej(new Error(label + "_timeout")), ms)),
        ]);

        let lr = Object.assign({}, isPlainObject(loginResp) ? loginResp : {});
        let at = parseObj(lr.accountToken || lr.account_token) || {};
        if (!at.idToken && lr.idToken) at.idToken = String(lr.idToken);
        if (!at.idToken && lr.id_token) at.idToken = String(lr.id_token);
        if (!at.accessToken && lr.accessToken) at.accessToken = String(lr.accessToken);
        if (!at.refreshToken && lr.refreshToken) at.refreshToken = String(lr.refreshToken);
        if (at.accessToken && !at.idToken) at.idToken = String(at.accessToken);
        lr.accountToken = at;
        let secMap = mergeSecMap(lr.secondaryTokenMap, null);
        if (!Object.keys(secMap).length) secMap = mergeSecMap(parseObj(lr.secondaryTokenMap), null);
        if (!lr.ssoid && (lr.ssoId || lr.sso_id)) lr.ssoid = String(lr.ssoId || lr.sso_id);
        if (!lr.ssoid && at.ssoid) lr.ssoid = String(at.ssoid);

        try {
            const poCk = (isPlainObject(state.pendingOppoWeb) && state.pendingOppoWeb.gameId === gid && isPlainObject(state.pendingOppoWeb.openAccountResp) && (Date.now() - Number(state.pendingOppoWeb.checkpointAt || 0) < 1800000)) ? state.pendingOppoWeb : null;
            if (poCk) {
                const cLr = poCk.openAccountResp;
                if (!lr.secondaryTokenMap || !Object.keys(lr.secondaryTokenMap || {}).length) {
                    const cs = mergeSecMap(cLr.secondaryTokenMap || poCk.secondaryTokenMap, null);
                    if (Object.keys(cs).length) lr.secondaryTokenMap = cs;
                }
                if (!isPlainObject(lr.accountToken)) lr.accountToken = {};
                if (!lr.accountToken.refreshToken && cLr.accountToken && cLr.accountToken.refreshToken) lr.accountToken.refreshToken = String(cLr.accountToken.refreshToken);
                if (!lr.ssoid && cLr.ssoid) lr.ssoid = String(cLr.ssoid);
            }
        } catch (_) {}

        const t0Oppo = Date.now();
        const budgetOppoMs = 20000;
        const remOppo = (ms) => Math.max(800, Math.min(Number(ms) || 8000, budgetOppoMs - (Date.now() - t0Oppo)));

        let dev = ensureOppoDevice(state, gid, String(lr.deviceId || ""));
        const gs = getGameState(state, gid);
        const prevCred = getChannelCred(gs, "oppo");
        const idToken = String((lr.accountToken && lr.accountToken.idToken) || "");
        let authorizeErr = "";
        if (idToken) {
            try {
                const authResp = await withTimeout(oppoAuthorizeOpenAccount(dev, idToken), remOppo(8500), "authorize");
                if (authResp && authResp.success === true && isPlainObject(authResp.data)) {
                    const ad = authResp.data;
                    secMap = mergeSecMap(parseObj(ad.secondaryTokenMap), secMap);
                    const refreshTok = String(ad.refreshToken || ad.refresh_token || "");
                    if (refreshTok && !lr.accountToken.refreshToken) lr.accountToken.refreshToken = refreshTok;
                    if (ad.accessToken && !lr.accountToken.accessToken) lr.accountToken.accessToken = String(ad.accessToken);
                    for (const k of ["primaryToken", "refreshTicket"]) if (ad[k] && !lr[k]) lr[k] = String(ad[k]);
                    if (!lr.ssoid && ad.ssoid) lr.ssoid = String(ad.ssoid);
                    const serverDevId = String(ad.deviceId || "");
                    if (serverDevId) { lr.deviceId = serverDevId; dev = ensureOppoDevice(state, gid, serverDevId); }
                } else {
                    authorizeErr = String((authResp && authResp.error && (authResp.error.code || authResp.error.message)) || (authResp && authResp.code) || "unknown");
                }
            } catch (eA) {
                authorizeErr = String(eA && eA.message || eA || "err").slice(0, 80);
            }
        }
        if (Object.keys(secMap).length) lr.secondaryTokenMap = secMap;

        let secondaryToken = oppoPickSecondaryToken({ loginResp: lr });
        let refreshErr = "";
        if (!secondaryToken && lr.accountToken && lr.accountToken.refreshToken) {
            try {
                const refreshResp = await withTimeout(oppoRefreshOpenAccount(dev, lr), remOppo(6500), "refresh");
                if (refreshResp && refreshResp.success === true && isPlainObject(refreshResp.data)) {
                    const d = refreshResp.data;
                    const rm = parseObj(d.secondaryTokenMap);
                    if (rm) {
                        secMap = mergeSecMap(secMap, rm);
                        lr.secondaryTokenMap = mergeSecMap(lr.secondaryTokenMap, secMap);
                    }
                    if (d.refreshToken) lr.accountToken.refreshToken = String(d.refreshToken);
                    if (d.accessToken) lr.accountToken.accessToken = String(d.accessToken);
                    if (d.deviceId) { lr.deviceId = String(d.deviceId); dev = ensureOppoDevice(state, gid, lr.deviceId); }
                    secondaryToken = oppoPickSecondaryToken({ loginResp: lr });
                } else {
                    refreshErr = String((refreshResp && refreshResp.code) || (refreshResp && refreshResp.msg) || "refresh_fail");
                }
            } catch (eR) { refreshErr = String(eR && eR.message || eR || "refresh_err").slice(0, 80); }
        }
        if (!secondaryToken) {
            throw new Error("OPPO 未取得游戏登录令牌" + (authorizeErr ? "（授权:" + authorizeErr + "）" : (refreshErr ? "（刷新:" + refreshErr + "）" : "")) + "，请重试");
        }

        try {
            const prevPo = (isPlainObject(state.pendingOppoWeb) && state.pendingOppoWeb.gameId === gid) ? state.pendingOppoWeb : {};
            state.pendingOppoWeb = {
                gameId: gid,
                createdAt: Number(prevPo.createdAt || Date.now()),
                mode: prevPo.mode || "qr",
                openAccountResp: Object.assign({}, lr, { secondaryTokenMap: mergeSecMap(secMap, lr.secondaryTokenMap) }),
                secondaryTokenMap: mergeSecMap(secMap, lr.secondaryTokenMap),
                ssoid: lr.ssoid || "",
                deviceId: String(lr.deviceId || (dev && dev.deviceId) || ""),
                checkpointAt: Date.now(),
            };
            saveState(state);
        } catch (_) {}

        const sdkVer = parseInt(cfg.sdk_version, 10) || 6070105;
        const tryGameLogin = async (tok) => {
            try {
                const r = await withTimeout(oppoCallGameSdkLogin(cfg.package_name, tok, dev, sdkVer), remOppo(8500), "game_login");
                const okRes = r && (r.code === undefined || r.code === null || String(r.code) === "200") && r.ticket;
                return { ok: !!okRes, r, err: okRes ? "" : ("code=" + (r && r.code) + " " + String((r && (r.msg || r.message)) || "")).trim() };
            } catch (e) { return { ok: false, r: null, err: String(e && e.message || e || "err").slice(0, 90) }; }
        };
        const startRoleList = (tokR) => withTimeout(oppoCallGameSdkLatestRole(cfg.package_name, tokR, dev, sdkVer), Math.max(1500, Math.min(5000, budgetOppoMs - (Date.now() - t0Oppo))), "role_list").catch(() => ({ accounts: [] }));
        let rolePromise = startRoleList(secondaryToken);
        let attempt = await tryGameLogin(secondaryToken);
        if (!attempt.ok && lr.accountToken && lr.accountToken.refreshToken && (budgetOppoMs - (Date.now() - t0Oppo)) > 5500) {
            try {
                const r2 = await withTimeout(oppoRefreshOpenAccount(dev, lr), remOppo(4500), "refresh2");
                if (r2 && r2.success === true && isPlainObject(r2.data)) {
                    const rm2 = parseObj(r2.data.secondaryTokenMap);
                    if (rm2) {
                        secMap = mergeSecMap(secMap, rm2);
                        lr.secondaryTokenMap = mergeSecMap(lr.secondaryTokenMap, secMap);
                    }
                    if (r2.data.refreshToken) lr.accountToken.refreshToken = String(r2.data.refreshToken);
                    if (r2.data.deviceId) { lr.deviceId = String(r2.data.deviceId); dev = ensureOppoDevice(state, gid, lr.deviceId); }
                    const sec2 = oppoPickSecondaryToken({ loginResp: lr });
                    if (sec2 && sec2 !== secondaryToken) {
                        secondaryToken = sec2;
                        rolePromise = startRoleList(secondaryToken);
                        attempt = await tryGameLogin(secondaryToken);
                    }
                }
            } catch (_) {}
        }
        const loginRes = attempt.r;
        if (!attempt.ok || !loginRes || !loginRes.ticket) {
            throw new Error("OPPO 游戏登录换票失败（" + (attempt.err || "无游戏票据") + "），请重新登录");
        }

        let roleRes = { accounts: [] };
        try {
            const rr = await withTimeout(Promise.resolve(rolePromise), remOppo(4500), "role_list_wait");
            if (isPlainObject(rr) && Array.isArray(rr.accounts)) roleRes = rr;
        } catch (_) {}
        let acctList = roleRes.accounts.length > 0 ? roleRes.accounts : (Array.isArray(loginRes.fallbackAccounts) ? loginRes.fallbackAccounts : []);
        if (acctList.length === 0 && isPlainObject(prevCred) && prevCred.ssoid && lr.ssoid && prevCred.ssoid === lr.ssoid && Array.isArray(prevCred.subAccounts) && prevCred.subAccounts.length > 0) {
            acctList = prevCred.subAccounts.map((x, idx) => ({ accountId: String(x.subOpenId || ""), accountName: "", roleName: String(x.nickName || ""), loginTime: Date.now() - idx })).filter((x) => x.accountId);
        }
        if (acctList.length === 0) throw new Error("OPPO 已换得票据但未获取到游戏角色，请确认该账号已在当前游戏创建角色后再登录");

        const cred = {
            loginResp: lr,
            ssoid: lr.ssoid || "",
            authorized: true,
            updatedAt: Date.now(),
        };
        cred.secondaryTokenMap = mergeSecMap(secMap, lr.secondaryTokenMap);
        const fmt = oppoFormatRoleAccounts(acctList);
        cred.subAccounts = fmt.subAccounts;
        const sorted = acctList.slice().sort((a, b) => (b.loginTime || 0) - (a.loginTime || 0));
        const best = sorted[0];
        cred.chosenAccountId = best.accountId;
        cred.nick = fmt.labelMap[best.accountId] || loginRes.userName || lr.nick || lr.accountName || lr.ssoid || best.accountId;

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

    async function prepareOppoSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "oppo");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "oppo");
        if (!cfg || !c || !isPlainObject(c.loginResp) || !cfg.package_name) return null;

        const cred = Object.assign({}, c);
        const loginResp = Object.assign({}, c.loginResp);
        cred.loginResp = loginResp;
        const sdkVer = parseInt(cfg.sdk_version, 10) || 6070105;
        let dev = ensureOppoDevice(state, gid, String(loginResp.deviceId || ""));
        let secondaryToken = oppoPickSecondaryToken(cred);
        let diag = "cached";

        let loginRes = null;
        if (secondaryToken) {
            try { loginRes = await oppoCallGameSdkLogin(cfg.package_name, secondaryToken, dev, sdkVer); } catch (_) {}
        }
        if (!loginRes || (loginRes.code && loginRes.code !== "200") || !loginRes.ticket) {
            let refreshResp = null;
            try { refreshResp = await oppoRefreshOpenAccount(dev, loginResp); } catch (_) {}
            if (!refreshResp || refreshResp.success !== true || !isPlainObject(refreshResp.data)) return null;
            const d = refreshResp.data;
            if (isPlainObject(d.secondaryTokenMap) && Object.keys(d.secondaryTokenMap).length > 0) {
                cred.secondaryTokenMap = Object.assign({}, d.secondaryTokenMap);
                loginResp.secondaryTokenMap = Object.assign({}, loginResp.secondaryTokenMap || {}, d.secondaryTokenMap);
            }
            if (d.deviceId) {
                loginResp.deviceId = String(d.deviceId);
                dev = ensureOppoDevice(state, gid, loginResp.deviceId);
            }
            secondaryToken = oppoPickSecondaryToken(cred);
            if (!secondaryToken) return null;
            loginRes = await oppoCallGameSdkLogin(cfg.package_name, secondaryToken, dev, sdkVer);
            diag = "rt_ok";
        }
        if (!loginRes || (loginRes.code && loginRes.code !== "200") || !loginRes.ticket) return null;

        const roleRes = await oppoCallGameSdkLatestRole(cfg.package_name, secondaryToken, dev, sdkVer);
        const acctList = roleRes.accounts.length > 0 ? roleRes.accounts : loginRes.fallbackAccounts;
        if (acctList.length === 0) return null;

        const fmt = oppoFormatRoleAccounts(acctList);
        cred.subAccounts = fmt.subAccounts;
        const preferred = String(cred.chosenAccountId || "");
        const sorted = acctList.slice().sort((a, b) => (b.loginTime || 0) - (a.loginTime || 0));
        const chosen = acctList.find((a) => a.accountId === preferred) || sorted[0];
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

    // ── Channel 5b: OPPO Handlers (Shadowrocket) ──────────────

    function handleOppoBridgeRequest(subPath) {
        const rawBody = typeof $request.body === "string" ? $request.body : "";
        writeTransientSlot(OPPO_BRIDGE_SLOT_KEY, {
            subPath: String(subPath || ""),
            body: rawBody,
            ts: Date.now(),
        });
        const reqHdrs = Object.assign({}, $request.headers || {});
        for (const k of Object.keys(reqHdrs)) {
            if (/^(?:content-length|content-type)$/i.test(k)) delete reqHdrs[k];
        }
        reqHdrs["Content-Type"] = "application/json; charset=utf-8";
        reqHdrs["Content-Length"] = "2";
        return doneOnce({ headers: reqHdrs, body: "{}" });
    }

    async function handleOppoBridgeResponse(subPath) {
        const state = loadState();
        const gid = resolveGameId((isPlainObject(state.pendingOppoWeb) && state.pendingOppoWeb.gameId) || state.redirectGame || state.panelGame);
        let rawBody = "";
        const slotRaw = consumeTransientSlot(OPPO_BRIDGE_SLOT_KEY);
        if (slotRaw) {
            try {
                const slot = JSON.parse(slotRaw);
                if (isPlainObject(slot) && Date.now() - Number(slot.ts || 0) < 60000 && typeof slot.body === "string") {
                    rawBody = slot.body;
                }
            } catch (_) {}
        }
        if (!rawBody && typeof $request.body === "string") rawBody = $request.body;
        let body = {};
        try { body = JSON.parse(rawBody || "{}"); } catch (_) {}
        try {
            if (subPath === "/auth_verify") {
                const dev = ensureOppoDevice(state, gid, "");
                const verifyUrl = await oppoBuildVerifyUrl(dev, body);
                return jsonResponseReply(200, { ok: true, verifyUrl });
            }
            if (subPath === "/complete") {
                const res = await completeOppoWebLogin(state, gid, body.loginResp || body);
                return jsonResponseReply(200, res);
            }
            return jsonResponseReply(404, { ok: false, error: "not_found" });
        } catch (err) {
            return jsonResponseReply(200, { ok: false, error: formatErr(err) });
        }
    }

    function handleOppoWebRequest(url) {
        const state = loadState();
        if (!isOppoWebActive(state, url) || OPPO_STATIC_RE.test(url)) {
            return doneOnce({});
        }
        const reqHdrs = Object.assign({}, $request.headers || {});
        for (const k of Object.keys(reqHdrs)) {
            if (/^(?:user-agent|if-none-match|if-modified-since)$/i.test(k)) delete reqHdrs[k];
        }
        reqHdrs["User-Agent"] = CHANNEL_COMMON.oppo.webviewUa;
        return doneOnce({ headers: reqHdrs });
    }

    function handleOppoWebResponse(url) {
        const state = loadState();
        if (!isOppoWebActive(state, url) || OPPO_STATIC_RE.test(url)) {
            return doneOnce({});
        }
        const status = getResponseStatus($response);
        const ct = String(getHeader($response.headers, "Content-Type") || "").toLowerCase();
        if (status !== 200 || ct.indexOf("text/html") === -1 || typeof $response.body !== "string") {
            return doneOnce({});
        }
        const po = state.pendingOppoWeb;
        const gid = resolveGameId((isPlainObject(po) && po.gameId) || state.redirectGame || state.panelGame);
        const dev = ensureOppoDevice(state, gid, "");
        const cleanedHdrs = Object.assign({}, $response.headers || {});
        for (const k of Object.keys(cleanedHdrs)) {
            if (/^(?:x-frame-options|content-security-policy|content-security-policy-report-only|content-length|content-encoding|transfer-encoding)$/i.test(k)) {
                delete cleanedHdrs[k];
            }
        }
        const injected = oppoInjectHtml($response.body, dev, gid);
        cleanedHdrs["Content-Length"] = String(utf8ToBytes(injected).length);
        return doneOnce({ headers: cleanedHdrs, body: injected });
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
            tip: "请使用另一台设备的微信扫码确认（应用宝微信渠道）",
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

    async function prepareMyAppSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "myapp");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "myapp");
        if (!cfg || !c || !c.openid || !c.atk) return null;
        const cred = Object.assign({}, c);
        const now = Math.floor(Date.now() / 1000);
        let diag = "cached";

        let valid = cred.issuedAt + cred.atkExpire > now + 120;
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
            h = (h + (h << 5) + s.charCodeAt(i)) | 0;
        }
        return h & 0x7fffffff;
    }

    function decodeJsEscapes(str) {
        return String(str || "")
            .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/\\\//g, "/");
    }

    function qqMergeCookies(jar, headers) {
        const out = Object.assign({}, jar || {});
        if (!headers) return out;
        for (const k of Object.keys(headers)) {
            if (k.toLowerCase() !== "set-cookie") continue;
            const raw = headers[k];
            const items = Array.isArray(raw) ? raw : String(raw).split(/,\s*(?=[^;,=\s]+=)/);
            for (const item of items) {
                const first = String(item).split(";")[0];
                const eq = first.indexOf("=");
                if (eq <= 0) continue;
                const name = first.slice(0, eq).trim();
                const val = first.slice(eq + 1).trim();
                if (name && val) out[name] = val;
            }
        }
        return out;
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

    function extractQqOAuthResult(text) {
        const s = decodeJsEscapes(String(text || "")).replace(/&amp;/g, "&");
        const codeMatch = /(?:auth|https?):\/\/[^\s"'<>]*tauth\.qq\.com[^\s"'<>]*[?&]code=[^\s"'<>]+/i.exec(s);
        if (codeMatch) {
            const url = codeMatch[0];
            const qIdx = url.indexOf("?");
            const q = parseQuery(qIdx >= 0 ? url.slice(qIdx + 1).split("#")[0] : "");
            if (q.code) {
                return {
                    flow: "code",
                    code: String(q.code),
                    pf: String(q.pf || ""),
                    pfkey: String(q.pfkey || ""),
                };
            }
        }
        const impMatch = /https?:\/\/imgcache\.qq\.com\/open\/connect\/widget\/mobile\/login\/proxy\.htm#[^\s"'<>]+/i.exec(s);
        if (impMatch) {
            const url = impMatch[0];
            const hIdx = url.indexOf("#");
            const frag = parseQuery(hIdx >= 0 ? url.slice(hIdx + 1) : "");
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
        return null;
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

    function extractHtmlRedirectUrl(body, baseUrl) {
        const s = decodeJsEscapes(String(body || "")).replace(/&amp;/g, "&");
        const patterns = [
            /(?:window\.|top\.|self\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/i,
            /(?:window\.|top\.|self\.)?location\.replace\s*\(\s*["']([^"']+)["']\s*\)/i,
            /<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]+url\s*=\s*([^"'>\s]+)/i,
        ];
        for (const re of patterns) {
            const m = re.exec(s);
            if (m && m[1]) {
                const u = resolveRelativeUrl(baseUrl, m[1]);
                if (u && u !== baseUrl) return u;
            }
        }
        return "";
    }

    async function resolveQqOAuthFromRedirect(sigUrl, initCookies, cfg, pending) {
        const ua = getQqAuthUa(loadState());
        let jar = Object.assign({}, initCookies || {});
        let curUrl = String(sigUrl || "").trim();
        let prevUrl = String((pending && pending.xloginUrl) || "https://xui.ptlogin2.qq.com/");

        for (let hop = 0; hop < 6 && curUrl; hop++) {
            const direct = extractQqOAuthResult(curUrl);
            if (direct) return direct;
            if (!/^https?:\/\//i.test(curUrl)) break;
            if ((jar.p_skey || jar.skey) && /^https?:\/\/connect\.qq\.com(?:\/|$|\?)/i.test(curUrl)) break;

            let resp;
            try {
                resp = await fetchDirect(curUrl, "GET", {
                    "User-Agent": ua,
                    Referer: prevUrl,
                    Cookie: serializeCookies(jar),
                });
            } catch (err) {
                if (jar.p_skey || jar.skey) break;
                throw err;
            }
            jar = qqMergeCookies(jar, resp.headers);

            const loc = getHeader(resp.headers, "Location");
            if (loc) {
                const resolvedLoc = resolveRelativeUrl(curUrl, loc);
                const locRes = extractQqOAuthResult(resolvedLoc);
                if (locRes) return locRes;
                prevUrl = curUrl;
                curUrl = resolvedLoc;
                continue;
            }

            const body = String(resp.body || "");
            const bodyRes = extractQqOAuthResult(body);
            if (bodyRes) return bodyRes;

            const nextUrl = extractHtmlRedirectUrl(body, curUrl);
            if (nextUrl) {
                const nextRes = extractQqOAuthResult(nextUrl);
                if (nextRes) return nextRes;
                prevUrl = curUrl;
                curUrl = nextUrl;
                continue;
            }

            const formMatch = /<form[^>]+action\s*=\s*["']([^"']*authorize[^"']*)["'][^>]*>([\s\S]*?)<\/form>/i.exec(body);
            if (formMatch) {
                const actionUrl = resolveRelativeUrl(curUrl, formMatch[1].replace(/&amp;/g, "&"));
                const fields = {};
                const inpRe = /<input[^>]+>/gi;
                let inp;
                while ((inp = inpRe.exec(formMatch[2])) !== null) {
                    const nm = /name\s*=\s*["']([^"']+)["']/i.exec(inp[0]);
                    const vm = /value\s*=\s*["']([^"']*)["']/i.exec(inp[0]);
                    if (nm && nm[1]) fields[nm[1]] = vm ? vm[1] : "";
                }
                if (!fields.g_tk && (jar.p_skey || jar.skey)) fields.g_tk = String(qqGtk(jar.p_skey || jar.skey));
                const postResp = await fetchDirect(actionUrl, "POST", {
                    "User-Agent": ua,
                    "Content-Type": "application/x-www-form-urlencoded",
                    Referer: curUrl,
                    Cookie: serializeCookies(jar),
                }, encodeForm(fields));
                jar = qqMergeCookies(jar, postResp.headers);
                const pLoc = getHeader(postResp.headers, "Location");
                const pRes = extractQqOAuthResult(pLoc || "") || extractQqOAuthResult(postResp.body || "");
                if (pRes) return pRes;
                if (pLoc && /^https?:\/\//i.test(pLoc)) {
                    prevUrl = actionUrl;
                    curUrl = pLoc;
                    continue;
                }
            }
            break;
        }

        if (jar.p_skey || jar.skey) {
            const postResp = await fetchDirect("https://graph.qq.com/oauth2.0/authorize", "POST", {
                "User-Agent": ua,
                "Content-Type": "application/x-www-form-urlencoded",
                Referer: (pending && pending.mAuthUrl) || "https://openmobile.qq.com/",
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
                g_tk: String(qqGtk(jar.p_skey || jar.skey)),
                auth_time: String(Date.now()),
                ui: randomUuid(),
            }));
            const fLoc = getHeader(postResp.headers, "Location");
            const fRes = extractQqOAuthResult(fLoc || "") || extractQqOAuthResult(postResp.body || "");
            if (fRes) return fRes;
        }
        return null;
    }

    async function exchangeMyAppQqCode(cfg, code, pf, pfkey) {
        const timestamp = String(Math.floor(Date.now() / 1000));
        const body = JSON.stringify({ appID: String(cfg.offer_id), loginCode: String(code) });
        const signStr = "POST\n/cmd/QQCodeLogin\njson\nysdk\n" + timestamp + "\n" + body;
        const digest = hmacSha256Base64(CHANNEL_COMMON.myapp.qqCodeKey, signStr);
        const resp = await fetchDirect("https://ysdk.qq.com/cmd/QQCodeLogin?", "POST", {
            "Content-Type": "json",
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
        const ua = getQqAuthUa(loadState());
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
            webLabel: "本机 QQ 一键授权",
            tip: "用另一台设备的 QQ 扫码，或点击下方「本机 QQ 一键授权」；在 QQ 内确认后若提示二维码过期属正常现象，直接切回本页即可",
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

        const ua = getQqAuthUa(loadState());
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
        const cookies = qqMergeCookies(p.cookies, resp.headers);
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
        const oauthRes = await resolveQqOAuthFromRedirect(sigUrl, cookies, cfg, p);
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
        const host = ucCommon.hostMap[service] || ucCommon.defaultHost;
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

    async function ucSendSms(state, gameId, mobile, countryCode) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "uc_platform");
        if (!cfg) return { ok: false, error: "当前游戏未配置九游渠道" };
        const m = String(mobile || "").trim();
        const cc = String(countryCode || "86").trim() || "86";
        if (!m) return { ok: false, error: "请输入手机号" };
        const dev = await ucInitConfig(state, gid, false);
        const res = await ucCallApi(cfg, dev, "unifiedAccount.sendSmsCode", { mobile: m, countryCode: cc });
        const st = (res && res.state) || {};
        if (Number(st.code) === 1) return { ok: true };
        // If SI or key expired, re-init once and retry
        if (Number(st.code) !== 1 && dev.si) {
            dev.rsaVer = CHANNEL_COMMON.uc.initRsaVer;
            dev.rsaPubKeyB64 = CHANNEL_COMMON.uc.initRsaPubKeyB64;
            dev.si = "";
            await ucInitConfig(state, gid, true);
            const retry = await ucCallApi(cfg, dev, "unifiedAccount.sendSmsCode", { mobile: m, countryCode: cc });
            const st2 = (retry && retry.state) || {};
            if (Number(st2.code) === 1) return { ok: true };
            return { ok: false, error: String(st2.msg || ("发送失败 code=" + st2.code)) };
        }
        return { ok: false, error: String(st.msg || ("发送失败 code=" + st.code)) };
    }

    async function ucLoginBySms(state, gameId, mobile, smsCode, countryCode, serviceTicket, accountId) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "uc_platform");
        if (!cfg) return { ok: false, error: "当前游戏未配置九游渠道" };
        const m = String(mobile || "").trim();
        const code = String(smsCode || "").trim();
        const cc = String(countryCode || "86").trim() || "86";
        if (!m || !code) return { ok: false, error: "请输入手机号和验证码" };
        const dev = await ucInitConfig(state, gid, false);
        const reqData = { mobile: m, countryCode: cc, smsCode: code, loginType: 1 };
        if (serviceTicket) reqData.serviceTicket = String(serviceTicket);
        if (accountId) reqData.accountId = String(accountId);
        const res = await ucCallApi(cfg, dev, "unifiedAccount.loginBySmsCode", reqData);
        const st = (res && res.state) || {};
        const sc = Number(st.code);
        if (sc === 214) {
            const d = isPlainObject(res.data) ? res.data : {};
            const rawList = Array.isArray(d.accountList) ? d.accountList : [];
            const accounts = rawList.map((a, i) => {
                const desc = String(a.description || "").trim();
                const rem = String(a.accountRemark || "").trim();
                const label = desc && rem ? (desc + " (" + rem + ")") : (desc || rem || ("账号 " + (i + 1)));
                return { accountId: String(a.accountId || ""), label };
            }).filter((a) => a.accountId);
            return {
                ok: true,
                needSelect: true,
                accounts,
                serviceTicket: String(d.serviceTicket || ""),
                mobile: String(d.mobile || m),
            };
        }
        if (sc === 1) {
            const d = isPlainObject(res.data) ? res.data : {};
            const sid = String(d.sid || "").trim();
            const aid = String(d.accountId || d.ucid || "").trim();
            if (!sid || !aid) return { ok: false, error: "九游未返回 sid 或 accountId" };
            const timeout = Number(d.timeout || 86400);
            const nick = String(d.mobile || d.nickName || d.userName || aid);
            const gs = getGameState(state, gid);
            saveChannelCred(gs, "uc_platform", {
                sid,
                accountId: aid,
                refreshToken: String(d.refreshToken || ""),
                sidExpireTime: Math.floor(Date.now() / 1000) + timeout,
                nick,
                updatedAt: Date.now(),
            });
            gs.activeMode = "uc_platform";
            saveState(state);
            notify((game ? game.name : gid) + " 九游 登录成功", nick, "已切换当前模式为九游");
            return { ok: true, nick };
        }
        return { ok: false, error: String(st.msg || ("登录失败 code=" + st.code)) };
    }

    async function prepareUcSession(state, gameId) {
        const gid = resolveGameId(gameId);
        const cfg = getChannelCfg(gid, "uc_platform");
        const gs = getGameState(state, gid);
        const c = getChannelCred(gs, "uc_platform");
        if (!cfg || !c || (!c.sid && !c.refreshToken)) return null;
        const cred = Object.assign({}, c);
        const now = Math.floor(Date.now() / 1000);
        let diag = "cached";

        const needRefresh = !cred.sid || !cred.accountId || (cred.sidExpireTime > 0 && now >= cred.sidExpireTime - 300);
        if (needRefresh && cred.refreshToken && cred.sid) {
            try {
                const dev = await ucInitConfig(state, gid, false);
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
                    cred.sidExpireTime = now + Number(d.timeout || 86400);
                    cred.updatedAt = Date.now();
                    saveChannelCred(gs, "uc_platform", cred);
                    saveState(state);
                    diag = "rt_ok";
                }
            } catch (_) {}
        }

        if (!cred.sid || !cred.accountId) return null;
        return {
            channel: "uc_platform",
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

    async function prepareKuaishouSession(state, gameId) {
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

    function handleKuaishouOauthResponse() {
        const state = loadState();
        const loc = getHeader($response.headers, "Location");
        if (loc) {
            const cbUrl = kuaishouMatchCallbackLocation(state, loc);
            if (cbUrl) {
                const hdrs = Object.assign({}, $response.headers || {});
                const locKey = findHeaderKey(hdrs, "Location") || "Location";
                hdrs[locKey] = cbUrl;
                return doneOnce({ headers: hdrs });
            }
        }
        if (typeof $response.body === "string" && $response.body.trim().startsWith("{")) {
            try {
                const obj = JSON.parse($response.body);
                if (isPlainObject(obj) && typeof obj.location === "string") {
                    const cbUrl = kuaishouMatchCallbackLocation(state, obj.location);
                    if (cbUrl) {
                        obj.location = cbUrl;
                        const out = JSON.stringify(obj);
                        const hdrs = Object.assign({}, $response.headers || {});
                        for (const k of Object.keys(hdrs)) {
                            if (/^(?:content-length|content-encoding|transfer-encoding)$/i.test(k)) delete hdrs[k];
                        }
                        hdrs["Content-Length"] = String(utf8ToBytes(out).length);
                        return doneOnce({ headers: hdrs, body: out });
                    }
                }
            } catch (_) {}
        }
        return doneOnce({});
    }

    // ── Channel 9: 233 乐园 (AES-128-ECB + Direct 233leyuan) ──

    function ensureM233Device(state, gameId) {
        const gs = getGameState(state, gameId);
        const prev = isPlainObject(gs.devices.m233) ? gs.devices.m233 : null;
        if (prev && prev.udid && prev.imei && String(prev.onlyId || "").length >= 16) return prev;
        const dev = {
            udid: randomUuid(),
            imei: "86" + randomDigits(13),
            onlyId: randomHex(16),
            model: "ALN-AL00",
            brand: "huawei",
        };
        gs.devices.m233 = dev;
        saveState(state);
        return dev;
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

    async function m233RefreshAccount(cfg, dev, uuid, combineToken) {
        const data = await m233CombinePost(cfg, dev, CHANNEL_COMMON.m233.pathAccountCheck, {}, {
            uuid,
            Authorization: combineToken,
        });
        return m233ParseAccount(data, combineToken);
    }

    function m233BuildLoginUrl(cfg, gameId) {
        const cbUrl = PANEL_BASE + "/m233/callback/" + encodeURIComponent(gameId);
        return (
            CHANNEL_COMMON.m233.authPageUrl +
            "?appKey=" + encodeURIComponent(String(cfg.app_key || "").trim()) +
            "&packageName=" + encodeURIComponent(String(cfg.package_name || "").trim()) +
            "&biz=game" +
            "&redirectUrl=" + encodeURIComponent(encodeURIComponent(cbUrl)) +
            "&orientation=vertical"
        );
    }

    async function handleM233Callback(state, gameId, q) {
        const gid = resolveGameId(gameId);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "m233");
        if (!cfg) return { ok: false, gameId: gid, error: "当前游戏未配置 233 乐园渠道" };
        const authToken = String((q && q.token) || "").trim();
        const errCode = q && q.errCode !== undefined ? parseInt(String(q.errCode), 10) : NaN;
        const errMsg = String((q && q.errMsg) || "").trim();
        if (!authToken) {
            const msg = errMsg || ((errCode === -4 || errCode === -3) ? "已取消 233 乐园授权" : ("233 乐园授权失败 (code=" + (Number.isFinite(errCode) ? errCode : "unknown") + ")"));
            return { ok: false, gameId: gid, error: msg };
        }
        const appKey = String(cfg.app_key || "").trim();
        if (!appKey) return { ok: false, gameId: gid, error: "缺少 233 乐园 App Key" };

        try {
            const dev = ensureM233Device(state, gid);
            const account = await m233ExchangeSsoToken(cfg, dev, authToken);
            const nick = account.nickname || account.uuid;
            const gs = getGameState(state, gid);
            saveChannelCred(gs, "m233", {
                m233Uuid: account.uuid,
                m233CombineToken: account.combineToken,
                m233SessionId: account.sessionId,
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
        } catch (err) {
            return { ok: false, gameId: gid, error: formatErr(err) };
        }
    }

    async function prepareM233Session(state, gameId) {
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
        if (uuid && combineToken) {
            try {
                const refreshed = await m233RefreshAccount(cfg, dev, uuid, combineToken);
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
                diag = "m233_direct_refresh_ok";
            } catch (_) {}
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

    function replaceUrlQueryParam(url, key, value) {
        const s = String(url || "");
        const qIdx = s.indexOf("?");
        if (qIdx === -1) return s + "?" + quoteStrict(key) + "=" + quoteStrict(value);
        const base = s.slice(0, qIdx);
        const parts = s.slice(qIdx + 1).split("&");
        let replaced = false;
        for (let i = 0; i < parts.length; i++) {
            const eq = parts[i].indexOf("=");
            const k = eq >= 0 ? parts[i].slice(0, eq) : parts[i];
            if (k === key) {
                parts[i] = key + "=" + quoteStrict(value);
                replaced = true;
            }
        }
        if (!replaced) parts.push(key + "=" + quoteStrict(value));
        return base + "?" + parts.join("&");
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

    function handleMpayLoginMethodsResponse(rawGameId) {
        const sid = shortMpayGameId(rawGameId);
        const game = getGame(sid);
        const state = loadState();
        const bridgeActive = Boolean(game) && isQrBridgeReady(state, sid);
        const statusCode = getResponseStatus($response);
        const rawBody = typeof $response.body === "string" ? $response.body : "";
        let diag = "http=" + statusCode + " game=" + (sid || "?");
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
                    diag += " bridge=" + bridgeActive;
                    log("mpay login_methods", diag);
                    return doneOnce({ body: JSON.stringify(data) });
                }
            } catch (e) {
                diag += " err=" + String(e && e.message ? e.message : e);
            }
        }
        log("mpay login_methods", diag);
        return doneOnce({});
    }

    function handleMpayConfigResponse(rawGameId) {
        const sid = shortMpayGameId(rawGameId);
        const qrRemember = Boolean(loadState().qrRemember);
        const statusCode = getResponseStatus($response);
        const rawBody = typeof $response.body === "string" ? $response.body : "";
        let diag = "http=" + statusCode + " game=" + (sid || "?");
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
                    diag += " patched=ok" + (qrRemember ? " qrRem=1" : "");
                    log("mpay config", diag);
                    return doneOnce({ body: JSON.stringify(data) });
                }
            } catch (e) {
                diag += " err=" + String(e && e.message ? e.message : e);
            }
        }
        log("mpay config", diag);
        return doneOnce({});
    }

    function handleMpayCreateLoginRequest() {
        const url = String($request.url || "");
        const rawGameId = getUrlQueryParam(url, "jf_game_id") || getUrlQueryParam(url, "game_id");
        const sid = shortMpayGameId(rawGameId);
        const game = getGame(sid);
        const overrides = (game && isPlainObject(game.qr_code_params)) ? game.qr_code_params : { cv: MPAY_QR_CV };
        let newUrl = url;
        for (const k of Object.keys(overrides)) {
            newUrl = replaceUrlQueryParam(newUrl, k, overrides[k]);
        }
        if (newUrl !== url) {
            return doneOnce({ url: newUrl });
        }
        return doneOnce({});
    }

    function handleMpayCreateLoginResponse() {
        const url = String($request.url || "");
        const rawGameId = getUrlQueryParam(url, "jf_game_id") || getUrlQueryParam(url, "game_id");
        const sid = shortMpayGameId(rawGameId);
        const statusCode = getResponseStatus($response);
        const rawBody = typeof $response.body === "string" ? $response.body : "";
        let diag = "http=" + statusCode + " game=" + (sid || "?") + " cv=" + MPAY_QR_CV;

        const state = loadState();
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
                        state.lastBridgeQr = Object.assign({}, state.pendingBridgeQr);
                        saveState(state);
                        obj.query_interval = 1;
                        obj.scanner_guide_text = "正在自动注入安卓渠道服 (" + gs.activeMode + ")，无需扫码...";
                        diag += " autoBridge=armed(" + sid + ":" + gs.activeMode + ")";
                        log("mpay create_login", diag);
                        return doneOnce({ body: JSON.stringify(obj) });
                    } else if (state.pendingBridgeQr) {
                        state.pendingBridgeQr = null;
                        saveState(state);
                    }
                }
            } catch (_) {}
        }
        log("mpay create_login", diag);
        return doneOnce({});
    }

    function handleMpayQrQueryResponse() {
        const url = String($request.url || "");
        const reqUuid = extractMpayBridgeUuid($request, url);
        const state = loadState();
        const pb = state.pendingBridgeQr;
        let pbGameId = isPlainObject(pb) ? String(pb.gameId || "") : "";
        const pbCreatedAt = isPlainObject(pb) ? Number(pb.createdAt || 0) : 0;
        const pbValid = isPlainObject(pb) && Boolean(pbGameId) && Date.now() - pbCreatedAt < 120000 && isQrBridgeReady(state, pbGameId);
        const lb = isPlainObject(state.lastBridgeQr) ? state.lastBridgeQr : null;
        const lbGameId = lb ? String(lb.gameId || "") : "";
        const lbValid = Boolean(lb && lbGameId) && Date.now() - Number(lb.createdAt || 0) < 120000 && isQrBridgeReady(state, lbGameId);

        const uuid = reqUuid || (pbValid ? String(pb.uuid || "") : (lbValid ? String(lb.uuid || "") : ""));
        if (!pbValid && lbValid && lbGameId) pbGameId = lbGameId;

        const reqGameRaw = getUrlQueryParam(url, "jf_game_id") || getUrlQueryParam(url, "game_id");
        const reqSid = reqGameRaw ? shortMpayGameId(reqGameRaw) : "";
        if (reqSid && getGame(reqSid) && pbGameId && reqSid !== pbGameId) return doneOnce({});

        const uuidMatched =
            pbValid ? (String(pb.uuid || "") === uuid || !reqUuid) :
            (lbValid ? (String(lb.uuid || "") === uuid || !reqUuid) : false);
        const isArmed = Boolean(uuid) && Boolean(pbGameId) && uuidMatched && (pbValid || lbValid);
        if (!isArmed) return doneOnce({});

        const statusCode = getResponseStatus($response);
        const rawBody = typeof $response.body === "string" ? $response.body : "";
        try {
            let obj = null;
            if (statusCode === 200 && rawBody) {
                try { const parsed = JSON.parse(rawBody); if (isPlainObject(parsed)) obj = parsed; } catch (_) {}
            }
            if (!obj) obj = {};
            const origKeys = Object.keys(obj).join(",");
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
            if (isPlainObject(state.pendingBridgeQr) && String(state.pendingBridgeQr.uuid || "") === uuid) {
                state.pendingBridgeQr = Object.assign({}, state.pendingBridgeQr, { confirmedAt: Date.now() });
            } else if (!isPlainObject(state.pendingBridgeQr)) {
                const srcRec = (pbValid ? pb : lb) || {};
                state.pendingBridgeQr = {
                    uuid: uuid,
                    gameId: pbGameId,
                    mode: String(srcRec.mode || getGameState(state, pbGameId).activeMode || ""),
                    createdAt: Date.now(),
                    confirmedAt: Date.now(),
                };
            }
            state.lastBridgeQr = Object.assign({}, lb || {}, { uuid, gameId: pbGameId, createdAt: (lb && lb.createdAt) || Date.now(), confirmedAt: Date.now() });
            saveState(state);
            log("mpay qr_query", "autoBridge=confirmed game=" + pbGameId + " origKeys=" + origKeys + (statusCode === 200 ? "" : " (http=" + statusCode + ")"));
            const bodyOut = JSON.stringify(obj);
            if (statusCode !== 200) {
                return doneOnce({ status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, body: bodyOut });
            }
            return doneOnce({ body: bodyOut });
        } catch (e) {
            log("mpay qr_query err", String(e && e.message ? e.message : e));
        }
        return doneOnce({});
    }

    function handleMpayExchangeTokenRequest() {
        // Defer auto-bridge substitution to http-response so Shadowrocket uses
        // the proven `script http response sends data to client` path on keep-alive streams.
        return doneOnce({});
    }

    function handleMpayExchangeTokenResponse() {
        const url = String($request.url || "");
        const bodyStr = typeof $request.body === "string" ? $request.body : "";
        const reqGameId = shortMpayGameId(getUrlQueryParam(url, "jf_game_id") || getUrlQueryParam(url, "game_id"));
        const statusCode = getResponseStatus($response);
        const rawBody = typeof $response.body === "string" ? $response.body : "";
        const respHdrs = ($response && $response.headers) || {};

        const state = loadState();
        const pb = state.pendingBridgeQr;
        const pbGameId = isPlainObject(pb) ? String(pb.gameId || "") : "";
        const lbEx = isPlainObject(state.lastBridgeQr) ? state.lastBridgeQr : null;
        const lbExGameId = lbEx ? String(lbEx.gameId || "") : "";
        const bridgeGameId = (reqGameId && getGame(reqGameId)) ? reqGameId : (pbGameId || lbExGameId);
        const hasPlainBridge = url.indexOf(BRIDGE_CODE_PREFIX) !== -1 || bodyStr.indexOf(BRIDGE_CODE_PREFIX) !== -1;
        const hasArmedBridge =
            (isPlainObject(pb) &&
                Number(pb.confirmedAt || 0) > 0 &&
                Date.now() - Number(pb.confirmedAt) < 90000 &&
                Boolean(bridgeGameId) &&
                (!reqGameId || !pbGameId || reqGameId === pbGameId) &&
                isQrBridgeReady(state, bridgeGameId)) ||
            (Boolean(lbEx) &&
                Number(lbEx.confirmedAt || 0) > 0 &&
                Date.now() - Number(lbEx.confirmedAt) < 90000 &&
                Boolean(lbExGameId) &&
                (!reqGameId || reqGameId === lbExGameId) &&
                isQrBridgeReady(state, lbExGameId));

        if ((hasPlainBridge || hasArmedBridge) && bridgeGameId && isQrBridgeReady(state, bridgeGameId)) {
            const gs = getGameState(state, bridgeGameId);
            state.pendingBridgeQr = null;
            saveState(state);
            const resp = buildBridgeUserResp(state, bridgeGameId);
            const outBody = JSON.stringify(resp);
            const outHeaders = Object.assign({}, respHdrs);
            for (const k of Object.keys(outHeaders)) {
                const lk = k.toLowerCase();
                if (HOP_HEADER_RE.test(k) || lk === "x-uni-encryption") delete outHeaders[k];
            }
            outHeaders["Content-Type"] = "application/json; charset=utf-8";
            outHeaders["Cache-Control"] = "no-store";
            outHeaders["Content-Length"] = String(utf8ToBytes(outBody).length);
            const origEnc = getHeader(respHdrs, "x-uni-encryption") || "none";
            log(
                "mpay exchange_token",
                "autoBridge=virtual_user_resp game=" + bridgeGameId + " mode=" + gs.activeMode +
                " via=" + (hasPlainBridge ? "plain" : "armed") +
                " origHttp=" + statusCode + " origEnc=" + origEnc
            );
            return doneOnce({
                status: 200,
                headers: outHeaders,
                body: outBody,
            });
        }

        let diag = "passthrough http=" + statusCode + (reqGameId ? " game=" + reqGameId : "");
        let modifiedBody = null;
        if (statusCode === 200 && rawBody) {
            try {
                const obj = JSON.parse(rawBody);
                const u = isPlainObject(obj && obj.user) ? obj.user : null;
                const ch = u ? String(u.login_channel || "") : "";
                const reqGs = reqGameId && getGame(reqGameId) ? getGameState(state, reqGameId) : null;
                const allowQrCapture = !reqGs || reqGs.activeMode !== "ios";
                if (ch) {
                    diag += " ch=" + ch;
                    state.lastQrChannel = { gameId: reqGameId || "", channel: ch, createdAt: Date.now() };
                    if (ch === "netease") state.lastQrSauth = null;
                    saveState(state);
                }
                if (ch && ch !== "netease" && allowQrCapture) {
                    const pcExt = isPlainObject(u.pc_ext_info) ? u.pc_ext_info : {};
                    const topExt = isPlainObject(obj.ext_info) ? obj.ext_info : {};
                    let rawExtra = pcExt.extra_unisdk_data || topExt.extra_unisdk_data || "";
                    if (typeof rawExtra === "string" && rawExtra) {
                        try { rawExtra = JSON.parse(rawExtra); } catch (_) {}
                    }
                    let sauthObj = null;
                    let fmt = "none";
                    if (isPlainObject(rawExtra) && rawExtra.SAUTH_JSON !== undefined && rawExtra.SAUTH_JSON !== null) {
                        const dec = decodeSauthJsonFlexible(rawExtra.SAUTH_JSON);
                        sauthObj = dec.obj;
                        fmt = dec.fmt;
                    }
                    if (sauthObj) {
                        state.lastQrSauth = { gameId: reqGameId || "", channel: ch, sauth: sauthObj, createdAt: Date.now() };
                        saveState(state);
                        diag += " capturedSauth(" + fmt + ",ver=" + String(sauthObj.sdk_version || "") + ",sLen=" + String(sauthObj.sessionid || "").length + ")";
                    } else {
                        const extraKeys = isPlainObject(rawExtra) ? Object.keys(rawExtra).join(",") : typeof rawExtra;
                        diag += " noSauth(fmt=" + fmt + ",extKeys=" + extraKeys + ")";
                    }
                }
                if (u && Boolean(state.qrRemember)) {
                    if (!isPlainObject(obj.ext_info)) obj.ext_info = {};
                    obj.ext_info.is_remember = true;
                    if (isPlainObject(u.pc_ext_info)) {
                        u.pc_ext_info.is_remember = true;
                    }
                    modifiedBody = JSON.stringify(obj);
                    diag += " qrRem=1";
                }
            } catch (e) {
                diag += " parseErr=" + String(e && e.message ? e.message : e);
            }
        }
        log("mpay exchange_token", diag);
        if (modifiedBody !== null) return doneOnce({ body: modifiedBody });
        return doneOnce({});
    }

    function handleMpayUsersApiRequest(path, qs) {
        const bodyStr = typeof $request.body === "string" ? $request.body : "";
        const hitsBridge =
            path.indexOf(BRIDGE_UID) !== -1 ||
            (qs && qs.indexOf(BRIDGE_UID) !== -1) ||
            bodyStr.indexOf(BRIDGE_UID) !== -1 ||
            bodyStr.indexOf(BRIDGE_TOKEN) !== -1;

        if (hitsBridge) {
            const state = loadState();
            const reqGameId = shortMpayGameId(getUrlQueryParam($request.url, "jf_game_id") || getUrlQueryParam($request.url, "game_id"));
            const bridgeGid =
                (reqGameId && getGame(reqGameId))
                    ? reqGameId
                    : ((isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId) || state.panelGame || DEFAULT_GAME_ID);
            log("mpay bridge_followup", ($request.method || "GET") + " " + path + " game=" + bridgeGid);
            if (/realname|aas|anti/i.test(path)) {
                return jsonReply(200, {
                    code: 0,
                    status: 2,
                    realname_status: 2,
                    need_aas: 0,
                    verify_status: 0,
                    user: buildBridgeUserResp(state, bridgeGid).user,
                });
            }
            return jsonReply(200, buildBridgeUserResp(state, bridgeGid));
        }

        return doneOnce({});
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

    async function handleUniSauthRequest(match) {
        const pathGameId = match[2] || "";
        const planKey = SAUTH_PLAN_PREFIX + pathGameId;
        const headers = Object.assign({}, $request.headers || {});
        const passthrough = (reason) => {
            clearTransientSlot(planKey);
            log("uni_sauth passthrough", reason);
            return doneOnce({});
        };

        const method = String($request.method || "").toUpperCase();
        if (method !== "POST" || typeof $request.body !== "string" || !$request.body) {
            return passthrough("not_post");
        }
        let payload;
        try { payload = JSON.parse($request.body); } catch (_) { return passthrough("not_json"); }
        const gameProfile = getGame(pathGameId);
        if (!isPlainObject(payload) || !gameProfile || payload.gameid !== pathGameId) {
            return passthrough("gameid_unconfigured(" + pathGameId + ")");
        }

        const signKeyName = findHeaderKey(headers, "X-Client-Sign");
        const timeKeyName = findHeaderKey(headers, "X-Gas-Timestamp");
        const nonceKeyName = findHeaderKey(headers, "X-Gas-Nonce");
        const origSign = signKeyName ? String(headers[signKeyName]) : "";
        const ts = timeKeyName ? String(headers[timeKeyName]) : "";
        const nonce = nonceKeyName ? String(headers[nonceKeyName]) : "";
        const gasSuffix = ts && nonce ? "\n" + ts + "\n" + nonce : "";
        const signPrefix = method + match[1] + (match[3] || "");

        if (!signKeyName || !HEX_SHA256_RE.test(origSign) ||
            hmacSha256Hex(gameProfile.sign_key, signPrefix + $request.body + gasSuffix) !== origSign.toLowerCase()) {
            return passthrough("sign_check_failed");
        }

        const state = loadState();
        const gs = getGameState(state, pathGameId);
        let mode = gs.activeMode || "ios";
        if (mode === "official" || mode === "ios") {
            const brRec = getActiveBridgeRecord(state, pathGameId);
            if (brRec && isBridgeSauthPayload(payload)) {
                const brMode = String(brRec.mode || "");
                if (brMode && brMode !== "official" && brMode !== "ios" &&
                    getChannelCfg(pathGameId, brMode) && getChannelCred(gs, brMode)) {
                    mode = brMode;
                }
            }
        }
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
        const recentNeteaseQr = recentQrCh === "netease";
        const useSimBridge = Boolean(gameProfile.use_simulator_bridge) && mode !== "douyin";
        const staleSimulator = useSimBridge && payload.login_channel === "netease_simulator";
        let staleChannelFixed = false;
        if ((mode === "official" || mode === "ios") && ((recentNeteaseQr && payload.login_channel !== "netease") || staleSimulator)) {
            // Clear stale in-memory 3rd-party / simulator login_channel left over from an earlier session
            payload = Object.assign({}, payload, {
                login_channel: "netease",
                app_channel: "app_store",
                source_app_channel: "app_store",
            });
            staleChannelFixed = true;
            log("uni_sauth fix_stale_channel", "restored netease (" + pathGameId + ")");
        }
        const isScannedThirdParty =
            mode === "official" &&
            (Boolean(recentQrSauth) ||
                (payload.platform === "ios" && Boolean(payload.login_channel) && payload.login_channel !== "netease"));

        // Mode: 网易官服iOS (keep native iOS, do not rewrite to Android)
        if (mode === "ios") {
            if (recentQrSauth) {
                state.lastQrSauth = null;
                saveState(state);
            }
            const needIosReset = Boolean(gameProfile.inject_platform_prop || useSimBridge);
            if (needIosReset) {
                writeTransientSlot(planKey, {
                    ts: Date.now(),
                    kind: "ios_reset",
                    gameId: pathGameId,
                    useSimulatorBridge: useSimBridge,
                });
            } else {
                clearTransientSlot(planKey);
            }
            if (staleChannelFixed) {
                const fixedBody = JSON.stringify(payload);
                headers[signKeyName] = hmacSha256Hex(gameProfile.sign_key, signPrefix + fixedBody + gasSuffix);
                updateContentLength(headers, fixedBody);
                return doneOnce({ headers, body: fixedBody });
            }
            if (needIosReset) {
                log("uni_sauth ios_reset_plan", pathGameId);
                return doneOnce({});
            }
            return passthrough("ios_native(" + pathGameId + ":" + payload.platform + "/" + payload.login_channel + ")");
        }

        // Mode: Official Android (pure platform ios -> ad for netease)
        if (mode === "official" && !isScannedThirdParty) {
            if (payload.platform !== "ios" || payload.login_channel !== "netease") {
                return passthrough("official_skip(" + pathGameId + ":" + payload.platform + "/" + payload.login_channel + ")");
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
            const officialSpoof = applyDeviceSpoofToPayload(rewritten, state, pathGameId);
            if (officialSpoof) {
                rewritten.platform = "ad";
                rewritten.app_channel = "netease";
                rewritten.source_app_channel = "netease";
                rewritten.source_platform = "ad";
                if (rewritten.sdk_ext_info === undefined) rewritten.sdk_ext_info = "";
                if (typeof rewritten.sdk_ext_info === "string" && rewritten.sdk_ext_info) {
                    try {
                        const ext = JSON.parse(rewritten.sdk_ext_info);
                        if (isPlainObject(ext)) {
                            ext.app_channel = "netease";
                            ext.cp = "a";
                            rewritten.sdk_ext_info = JSON.stringify(ext);
                        }
                    } catch (_) {}
                }
                applyDeviceSpoofUserAgent(headers, officialSpoof, ensureSpoofDeviceIds(state, pathGameId, officialSpoof));
            }
            const rewrittenBody = JSON.stringify(rewritten);
            const newSign = hmacSha256Hex(gameProfile.sign_key, signPrefix + rewrittenBody + gasSuffix);
            headers[signKeyName] = newSign;
            updateContentLength(headers, rewrittenBody);

            const seed = Object.assign({}, rewritten);
            delete seed.hostid;
            delete seed.sdklog;
            writeTransientSlot(planKey, {
                ts: Date.now(),
                kind: "official",
                gameId: pathGameId,
                uid: String(payload.sdkuid || ""),
                sessionToken: String(rewritten.sessionid || ""),
                seedObj: seed,
                seedJson: JSON.stringify(seed),
                injectPlatformProp: Boolean(gameProfile.inject_platform_prop),
                useSimulatorBridge: useSimBridge,
            });
            return doneOnce({ headers, body: rewrittenBody });
        }

        // Channel Modes (either panel-managed channel, OR normal QR scan of a 3rd-party Android channel in official mode)
        let session = null;
        if (mode === "official" && isScannedThirdParty) {
            const sq = recentQrSauth ? recentQrSauth.sauth : null;
            const ch = String((recentQrSauth && recentQrSauth.channel) || (sq && sq.login_channel) || payload.login_channel || "");
            if (recentQrSauth) {
                state.lastQrSauth = null;
                saveState(state);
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
            // Fallback: if no SAUTH_JSON captured and sessionid looks like base64-wrapped token, try decoding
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
                diag: diag + "(origSLen=" + String(payload.sessionid || "").length + ",useSLen=" + sess.length + ",ver=" + ver + ",appCh=" + appCh + ")",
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
                notify(gameProfile.name + " 渠道取票异常", mode, formatErr(err));
                if (mode === "nearme_vivo") {
                    notify("VIVO 登录票据失效", "为避免误入官服已拦截本次登录，请回面板重新扫码", "");
                    return jsonReply(200, { code: 401, msg: "VIVO 渠道票据已失效，请回面板重新扫码登录" });
                }
                return passthrough("channel_prepare_err");
            }
        }

        if (!session) {
            if (mode === "nearme_vivo") {
                notify("VIVO 登录票据失效", "为避免误入官服已拦截本次登录，请回面板重新扫码", "");
                return jsonReply(200, { code: 401, msg: "VIVO 渠道票据已失效，请回面板重新扫码登录" });
            }
            notify(gameProfile.name + " 未登录渠道账号", mode, "请先在 Safari 打开 " + PANEL_BASE + " 登录");
            return passthrough("no_cred_" + mode);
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
            applyDeviceSpoofUserAgent(headers, chSpoof, ensureSpoofDeviceIds(state, pathGameId, chSpoof));
        }
        const rawJson = JSON.stringify(rewritten);
        const rewrittenBody = session.escapeSlash ? rawJson.replace(/\//g, "\\/") : rawJson;
        headers[signKeyName] = hmacSha256Hex(gameProfile.sign_key, signPrefix + rewrittenBody + gasSuffix);
        updateContentLength(headers, rewrittenBody);

        const seedObj = Object.assign({}, rewritten, {
            sdk_udid: String(rewritten.udid || ""),
        }, session.extraSeed || {});
        delete seedObj.hostid;
        delete seedObj.sdklog;

        writeTransientSlot(planKey, {
            ts: Date.now(),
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
            seedObj,
        });

        return doneOnce({ headers, body: rewrittenBody });
    }

    function handleUniSauthResponse(match) {
        const pathGameId = match[2] || "";
        const planKey = SAUTH_PLAN_PREFIX + pathGameId;
        const rawSlot = consumeTransientSlot(planKey);
        if (!rawSlot) return doneOnce({});

        let plan = null;
        try { plan = JSON.parse(rawSlot); } catch (_) { plan = null; }
        if (!isPlainObject(plan) || plan.gameId !== pathGameId || Math.abs(Date.now() - Number(plan.ts || 0)) > SAUTH_PLAN_TTL_MS) {
            return doneOnce({});
        }

        const statusCode = getResponseStatus($response);
        const rawBody = typeof $response.body === "string" ? $response.body : "";
        let finalBody = rawBody;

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
            log("uni_sauth ios_reset [" + pathGameId + "]", "http=" + statusCode);
            return finalBody !== rawBody ? doneOnce({ body: finalBody }) : doneOnce({});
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
            log("uni_sauth official [" + pathGameId + "]", "http=" + statusCode);
            return finalBody !== rawBody ? doneOnce({ body: finalBody }) : doneOnce({});
        }

        let resInfo = "http=" + statusCode;
        try {
            const respObj = JSON.parse(rawBody);
            resInfo += ",code=" + String(respObj && respObj.code);
            if (isPlainObject(respObj) && respObj.code !== 200 && respObj.code !== "200") {
                const errMsg = respObj.status || respObj.msg || respObj.message || respObj.reason || "";
                if (errMsg) resInfo += ",msg=" + String(errMsg);
            }
            if (statusCode === 200 && isPlainObject(respObj) && (respObj.code === 200 || respObj.code === "200")) {
                const loginObj = JSON.parse(base64DecodeUtf8(respObj.unisdk_login_json));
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
                        const dom = typeof loginObj.username === "string" && loginObj.username.indexOf("@") !== -1
                            ? loginObj.username.slice(loginObj.username.indexOf("@"))
                            : "none";
                        resInfo += ",dom=" + dom;
                    }
                }
            }
        } catch (err) {
            resInfo += ",err=" + formatErr(err);
        }

        notify((plan.gameName || pathGameId) + " " + plan.channel, "ref=" + plan.diag, resInfo);
        return finalBody !== rawBody ? doneOnce({ body: finalBody }) : doneOnce({});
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
                if (m.id === "nearme_vivo" && Array.isArray(ec.subAccounts)) {
                    acc.subAccounts = ec.subAccounts;
                    acc.subOpenId = ec.subOpenId || "";
                }
                if (m.id === "oppo" && Array.isArray(ec.subAccounts)) {
                    acc.subAccounts = ec.subAccounts;
                    acc.subOpenId = ec.chosenAccountId || "";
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
            return item;
        });
        const appScheme = String((game && game.app_scheme) || "").trim();
        return {
            gameId: gid,
            gameName: game ? game.name : gid,
            appScheme,
            qrRemember: Boolean(state.qrRemember),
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
<title>网易多渠道 · 液态玻璃（Shadowrocket）</title>
<style>
:root{--bg:#f2f4f8;--card:#fff;--text:#111827;--muted:#6b7280;--accent:#2563eb;--accent-bg:#eff6ff;--ok:#16a34a;--ok-bg:#dcfce7;--danger:#dc2626;--danger-bg:#fee2e2;--border:#e5e7eb;--soft:#f8fafc}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;padding:12px 12px 24px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;background:var(--bg);color:var(--text)}
.wrap{max-width:480px;margin:0 auto}
.head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 10px}
.head h1{font-size:18px;font-weight:700;margin:0;letter-spacing:-.2px}
.links{display:flex;align-items:center;gap:6px;flex-shrink:0}
.gh{font-size:12px;font-weight:600;color:var(--accent);text-decoration:none;background:#e8efff;padding:4px 10px;border-radius:999px;white-space:nowrap}
.bili{font-size:12px;font-weight:600;color:#e85382;text-decoration:none;background:#ffeef3;padding:4px 10px;border-radius:999px;white-space:nowrap}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.tab{appearance:none;border:1px solid var(--border);background:var(--card);color:var(--text);border-radius:999px;padding:6px 11px;font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:5px;line-height:1.2}
.tab.active{background:var(--accent);border-color:var(--accent);color:#fff}
.tab .tmode{font-size:10px;font-weight:600;padding:1px 5px;border-radius:999px;background:#eef2ff;color:var(--accent)}
.tab.active .tmode{background:rgba(255,255,255,.22);color:#fff}
.card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:12px;margin-bottom:10px;box-shadow:0 1px 2px rgba(0,0,0,.03)}
.sec-h{display:flex;align-items:center;justify-content:space-between;margin:0 0 8px}
.sec-t{font-size:13px;font-weight:700;color:#374151}
.sec-m{font-size:11px;color:var(--muted)}
.off-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.off-btn{appearance:none;border:1px solid var(--border);background:var(--soft);color:var(--text);border-radius:10px;padding:9px 10px;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:6px}
.off-btn.active{border-color:var(--accent);background:var(--accent-bg);color:var(--accent)}
.off-tag{font-size:11px;font-weight:600;color:var(--muted)}
.off-btn.active .off-tag{color:var(--accent)}
.act-bar{margin-top:8px;padding:7px 10px;border-radius:10px;background:var(--accent-bg);color:var(--accent);font-size:12px;font-weight:600;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer}
.act-bar .ab-txt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.act-bar .ab-go{font-size:11px;opacity:.85;white-space:nowrap}
.div{height:1px;background:var(--border);margin:10px 0}
.opt{display:flex;align-items:center;justify-content:space-between;gap:10px}
.opt .ot{font-size:13px;font-weight:600}.opt .od{font-size:11px;color:var(--muted);margin-top:1px}
.sw{position:relative;display:inline-block;width:40px;height:24px;flex:0 0 40px}
.sw input{opacity:0;width:0;height:0;position:absolute}
.sw span{position:absolute;inset:0;background:#d1d5db;border-radius:999px;transition:.2s;cursor:pointer}
.sw span:before{content:"";position:absolute;width:20px;height:20px;left:2px;top:2px;background:#fff;border-radius:50%;transition:.2s;box-shadow:0 1px 2px rgba(0,0,0,.2)}
.sw input:checked+span{background:var(--accent)}
.sw input:checked+span:before{transform:translateX(16px)}
.cgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.ctile{appearance:none;border:1px solid var(--border);background:var(--soft);color:var(--text);border-radius:10px;padding:8px 6px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:52px;position:relative;text-align:center}
.ctile.sel{border-color:#111827;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.06)}
.ctile.active{border-color:var(--accent);background:var(--accent-bg)}
.ctile .cn{font-size:13px;font-weight:700;line-height:1.15;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ctile .cs{font-size:11px;font-weight:600;color:var(--muted);line-height:1.1}
.ctile .cs.ok{color:var(--ok)}.ctile .cs.on{color:var(--accent)}
.detail{margin-top:10px;padding-top:10px;border-top:1px solid var(--border)}
.dhead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.dtitle{font-size:14px;font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dempty{font-size:12px;color:var(--muted);padding:4px 2px}
.abar{display:flex;align-items:center;gap:6px}
.asel{flex:1;min-width:0;height:36px;padding:0 10px;border-radius:10px;border:1px solid var(--border);background:var(--soft);color:var(--text);font-size:13px;font-weight:600}
.asel.on{border-color:var(--accent);background:var(--accent-bg);color:var(--accent)}
.abar .usebtn{flex:0 0 auto;height:36px;padding:0 11px;font-size:12px;border-radius:10px;white-space:nowrap}
.abar .adel{width:34px;height:36px;flex:0 0 34px;border:1px solid var(--border);border-radius:10px;background:var(--soft)}
.subrow{margin-top:7px}
.alist{display:flex;flex-direction:column;gap:6px}
.aitem{border:1px solid var(--border);border-radius:10px;background:var(--soft);overflow:hidden}
.aitem.on{border-color:var(--accent);background:var(--accent-bg)}
.arow{display:flex;align-items:center;gap:6px;padding:4px 6px 4px 10px}
.apick{appearance:none;border:0;background:transparent;color:inherit;flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 0;cursor:pointer;text-align:left}
.aleft{display:flex;align-items:center;gap:8px;min-width:0;flex:1}
.adot{width:8px;height:8px;border-radius:50%;background:#cbd5e1;flex:0 0 8px}
.aitem.sel .adot{background:var(--ok)}
.aitem.on .adot{background:var(--accent)}
.ainfo{min-width:0;flex:1}
.anick{font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.atag{font-size:11px;font-weight:600;padding:2px 7px;border-radius:999px;background:#e5e7eb;color:#4b5563;white-space:nowrap;flex:0 0 auto}
.aitem.on .atag{background:var(--accent);color:#fff}
.adel{appearance:none;border:0;background:transparent;color:var(--muted);width:28px;height:28px;border-radius:8px;font-size:16px;line-height:1;cursor:pointer;flex:0 0 28px;display:inline-flex;align-items:center;justify-content:center}
.adel:active{background:var(--danger-bg);color:var(--danger)}
.subwrap{padding:0 10px 8px 26px}
.subsel{width:100%;padding:6px 8px;border-radius:8px;border:1px solid var(--border);font-size:12px;background:#fff;color:var(--text)}
.foot{font-size:11px;color:var(--muted);text-align:center;line-height:1.5;margin:6px 4px 0}
.btns{display:flex;flex-wrap:wrap;gap:8px}
button,a.btn{appearance:none;border:0;border-radius:9px;padding:7px 12px;font-size:13px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.sm{padding:5px 10px;font-size:12px;border-radius:8px}
.primary{background:var(--accent);color:#fff}.ghost{background:#f3f4f6;color:var(--text)}.danger{background:var(--danger-bg);color:var(--danger)}
select,input{padding:8px 10px;border-radius:8px;border:1px solid var(--border);font-size:14px;background:#fff;max-width:100%}
.frow{display:flex;gap:8px;margin:10px 0}.frow input{flex:1;min-width:0}
.uc-acct{width:100%;text-align:left;padding:10px 12px;margin:6px 0;border:1px solid var(--border);border-radius:10px;background:#f9fafb;font-size:13px;font-weight:600;color:var(--text)}
.modal{position:fixed;inset:0;background:rgba(0,0,0,.5);display:none;align-items:center;justify-content:center;padding:16px;z-index:99}
.modal.open{display:flex}.mbox{background:#fff;border-radius:16px;padding:18px;width:100%;max-width:360px;text-align:center}
.title{font-size:16px;font-weight:700}
#qrBox{margin:12px auto;min-height:220px;display:flex;align-items:center;justify-content:center}
#qrBox img,#qrBox svg{width:220px;height:220px;border-radius:8px;border:1px solid var(--border);background:#fff}
.tip{font-size:13px;color:var(--muted);margin:8px 0 12px;line-height:1.5}.status{font-size:13px;font-weight:600;margin:6px 0}
.toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:#111827;color:#fff;padding:8px 14px;border-radius:999px;font-size:12px;display:none;z-index:120;white-space:nowrap}
body{background:linear-gradient(155deg,#eef2ff 0%,#f5f3ff 38%,#ecfeff 100%) fixed;color:#111827}.card{background:rgba(255,255,255,.66);backdrop-filter:blur(22px) saturate(1.6);-webkit-backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.72);box-shadow:0 18px 42px -24px rgba(79,70,229,.28),inset 0 1px 0 rgba(255,255,255,.8)}.tab{background:rgba(255,255,255,.66);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}.off-btn{background:rgba(248,250,255,.72);backdrop-filter:blur(8px)}.act-bar{background:rgba(79,70,229,.1)}.fb-bar{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:10px 0 6px}.fb-btn{font-size:12px;font-weight:600;text-decoration:none;padding:5px 11px;border-radius:999px;background:rgba(255,255,255,.7);border:1px solid rgba(255,255,255,.85);color:#374151;backdrop-filter:blur(10px)}.foot{font-size:11px;color:#6b7280;text-align:center;line-height:1.7;margin-top:6px;padding:0 6px}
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

</style></head><body>
<div class="wrap">
  <div class="head">
    <h1>网易多渠道</h1>
    <div class="links">
      <a class="bili" href="https://space.bilibili.com/330170655" target="_blank" rel="noopener noreferrer">Bilibili ↗</a>
      <a class="gh" href="https://github.com/Naptila/netease-android" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
    </div>
  </div>
  <div class="tabs" id="gameTabs"></div><div id="updateNoticeBox"></div>
  <div id="list"><div class="card" style="text-align:center;color:var(--muted);font-size:13px">加载中...</div></div>
  <div class="fb-bar"><a class="fb-btn" href="https://wejot.pro/6404nazh" target="_blank" rel="noopener noreferrer">问题反馈</a><a class="fb-btn" href="https://qm.qq.com/q/Ndo1DG5w4M" target="_blank" rel="noopener noreferrer">QQ 交流群</a><a class="fb-btn" href="https://v.douyin.com/group/503373568153" target="_blank" rel="noopener noreferrer">抖音交流群</a></div>
  <div class="card remote-update-card" id="remoteUpdateCard" style="margin-top:10px;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.68);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,.85);box-shadow:0 4px 18px rgba(0,0,0,.04)"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><span style="font-size:13px;font-weight:600;color:#1f2937">远程更新与订阅</span><a href="https://luna.2609026.xyz/" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#1677ff;text-decoration:none">NAS 更新中心 ↗</a></div><div style="margin-top:6px"><div style="font-size:11px;color:#5b6472;margin-bottom:3px">模块订阅地址（.sgmodule）</div><div style="display:flex;gap:6px;align-items:stretch;flex-wrap:wrap"><input type="text" readonly="readonly" value="https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule" onclick="this.select()" style="flex:1 1 180px;min-width:0;font-size:11px;padding:6px 8px;border-radius:8px;border:1px solid rgba(0,0,0,.08);background:rgba(255,255,255,.8);color:#1f2937;box-sizing:border-box"><button type="button" data-url="https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.sgmodule" onclick="var u=this.getAttribute('data-url');var self=this;if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(function(){self.textContent='已复制 ✓'},function(){prompt('请复制地址',u)})}else{prompt('请复制地址',u)}" style="flex:0 0 auto;padding:6px 12px;font-size:12px;border:none;border-radius:8px;background:#1677ff;color:#fff;cursor:pointer">复制</button></div></div><div style="margin-top:6px"><div style="font-size:11px;color:#5b6472;margin-bottom:3px">远程更新脚本地址（script-path）</div><div style="display:flex;gap:6px;align-items:stretch;flex-wrap:wrap"><input type="text" readonly="readonly" value="https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js" onclick="this.select()" style="flex:1 1 180px;min-width:0;font-size:11px;padding:6px 8px;border-radius:8px;border:1px solid rgba(0,0,0,.08);background:rgba(255,255,255,.8);color:#1f2937;box-sizing:border-box"><button type="button" data-url="https://luna.2609026.xyz/netease/shadowrocket/netease-ios-all-channels.js" onclick="var u=this.getAttribute('data-url');var self=this;if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(function(){self.textContent='已复制 ✓'},function(){prompt('请复制地址',u)})}else{prompt('请复制地址',u)}" style="flex:0 0 auto;padding:6px 12px;font-size:12px;border:none;border-radius:8px;background:#1677ff;color:#fff;cursor:pointer">复制</button></div></div><div style="font-size:11px;color:#6b7280;margin-top:7px">由香港服务器 NAS 分发 · 远程更新已接入新域名 https://luna.2609026.xyz/</div><div style="margin-top:8px;padding-top:7px;border-top:1px dashed rgba(0,0,0,.08)"><div style="font-size:11px;color:#5b6472;margin-bottom:3px">GitHub 备用脚本下载直链（NAS 断线时备用）</div><div style="display:flex;gap:6px;align-items:stretch;flex-wrap:wrap"><input type="text" readonly="readonly" value="https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.js" onclick="this.select()" style="flex:1 1 180px;min-width:0;font-size:11px;padding:6px 8px;border-radius:8px;border:1px solid rgba(0,0,0,.08);background:rgba(255,255,255,.8);color:#1f2937;box-sizing:border-box"><button type="button" data-url="https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.js" onclick="var u=this.getAttribute('data-url');var self=this;if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(function(){self.textContent='已复制 ✓'},function(){prompt('请复制地址',u)})}else{prompt('请复制地址',u)}" style="flex:0 0 auto;padding:6px 12px;font-size:12px;border:none;border-radius:8px;background:#1677ff;color:#fff;cursor:pointer">复制</button></div><div style="font-size:10px;color:#6b7280;margin-top:5px;line-height:1.5">NAS 断线时可先用上方 .js 直链下载脚本备用；订阅更新仍以上方 NAS 地址为准，NAS 恢复后切回主线路即可。 <a href="https://raw.githubusercontent.com/Lunaoc123/netease-android/main/other-clients/shadowrocket/netease-ios-all-channels.js" target="_blank" rel="noopener noreferrer" style="color:#1677ff;text-decoration:none">打开备用直链 ↗</a></div></div></div>
  <div class="foot"><div class="upd-bar"><button type="button" class="log-btn" id="openChangelogBtn">更新日志</button><button type="button" class="log-btn" id="checkUpdBtn">检查更新</button><button type="button" class="log-btn" id="clearWebCacheBtn">清除网页缓存</button><span class="upd-ver-tag" id="updCurVerTag"></span></div>脚本版本 SR-1333（部分功能由 AI 生成存在版本不稳定因素） ｜ 切换模式或账号后，划掉游戏后台重开生效；第三方渠道服请点「渠道服秒登(扫码)」。<br>此版本为原作者修改版本 ｜ 原作者：<a href="https://github.com/Naptila/netease-android" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">Naptila</a></div>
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
    <button class="ghost" onclick="closeQr()">关闭</button>
  </div>
</div></div>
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
</div></div>
<div class="toast" id="toast"></div>
<script>
var verifyingKey="";
var verifyState={};
var lastUpdInfo=null;
var autoPopupCfgVer=0;
var manualUpdBusy=false;

function vKey(ch,aid){return (curGame||"")+":"+String(ch||"")+":"+String(aid||"");}

async function verifyChannel(ch,aid,name){
  var key=vKey(ch,aid);
  if(verifyingKey===key)return;
  verifyingKey=key;
  if(lastState)renderAll(lastState);
  var shouldRefresh=false;
  try{
    var r=await api("verify?ch="+encodeURIComponent(ch)+"&aid="+encodeURIComponent(aid||""));
    if(r&&r.ok){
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

async function openChangelog(){
  openModalById("changelogModal");
  var bodyEl=document.getElementById("changelogBody");
  var lineEl=document.getElementById("clCurLine");
  if(lastUpdInfo){
    if(lineEl)lineEl.textContent="当前版本："+lastUpdInfo.currentTag+(lastUpdInfo.remoteTag?(" · 远端最新："+lastUpdInfo.remoteTag):"");
    if(bodyEl)bodyEl.innerHTML=renderChangelogHtml(lastUpdInfo.changelog,lastUpdInfo.currentNum);
  }else{
    if(lineEl)lineEl.textContent="正在读取本地更新日志...";
  }
  try{
    var r=await api("update/changelog");
    if(r&&r.ok){
      lastUpdInfo=r;
      if(lineEl)lineEl.textContent="当前版本："+r.currentTag+(r.remoteTag?(" · 远端最新："+r.remoteTag):"");
      if(bodyEl)bodyEl.innerHTML=renderChangelogHtml(r.changelog,r.currentNum);
    }
  }catch(e){}
  try{
    var r2=await api("update/check");
    if(r2&&r2.ok){
      lastUpdInfo=r2;
      if(document.getElementById("changelogModal")&&document.getElementById("changelogModal").classList.contains("open")){
        if(lineEl)lineEl.textContent="当前版本："+r2.currentTag+(r2.remoteTag?(" · 远端最新："+r2.remoteTag):"")+(r2.remoteOk?"":"（离线缓存/本地日志）");
        if(bodyEl)bodyEl.innerHTML=renderChangelogHtml(r2.changelog,r2.currentNum);
      }
    }
  }catch(e){}
}

function openImpUpdModal(info){
  info=info||lastUpdInfo;
  if(!info)return;
  lastUpdInfo=info;
  var bodyEl=document.getElementById("impUpdBody");
  var btnsEl=document.getElementById("impUpdBtns");
  var desc=info.summary||"本次更新更换了拦截规则或三端模块配置，仅点「同步脚本」不会完全生效，必须重新获取并导入最新配置文件。";
  var bh='<div style="font-size:13px;line-height:1.6;color:var(--text)">'+esc(desc)+'</div>'
    +'<div style="font-size:12px;line-height:1.6;color:var(--muted);margin-top:8px">重新导入配置文件不会删除面板里已保存的登录账号。导入后点下方「我已重新导入」即可关闭提醒。</div>'
    +'<a class="imp-link-row" href="'+esc(info.configDownloadUrl)+'" target="_blank" rel="noopener noreferrer">重新获取配置文件 ↗</a>'
    +'<div style="font-size:12px;color:var(--muted);margin-top:10px">脚本同步直链（便于核对脚本是否最新）：</div>'
    +'<input class="imp-input" readonly value="'+esc(info.scriptDownloadUrl)+'" onclick="this.select()"/>';
  var recentLogs=(info.changelog||[]).slice(0,2);
  if(recentLogs.length)bh+='<div style="margin-top:10px;font-size:12px;font-weight:700;color:var(--text)">本次更新内容：</div>'+renderChangelogHtml(recentLogs,info.currentNum);
  if(bodyEl)bodyEl.innerHTML=bh;
  if(btnsEl){
    btnsEl.innerHTML='<button type="button" class="btn sm primary" data-ua="confirm_cfg">我已重新导入，不再提醒</button>'
      +'<button type="button" class="btn sm" data-ua="dismiss_close">稍后提醒</button>';
  }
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
      box.innerHTML='<div class="upd-banner imp"><div class="ub-title">⚠ 重要更新：需重新获取并导入配置文件</div>'
        +'<div class="ub-desc">'+esc(info.summary||"当前版本包含配置变更，仅同步脚本不会完全生效，请重新获取并导入配置文件。")+'</div>'
        +'<div class="ub-btns"><a class="ub-btn primary" href="'+esc(info.configDownloadUrl)+'" target="_blank" rel="noopener noreferrer">重新获取配置文件 ↗</a>'
        +'<button type="button" class="ub-btn" data-ua="confirm_cfg">我已重新导入</button>'
        +'<button type="button" class="ub-btn" data-ua="open_imp">查看详情</button></div></div>';
    }else if(info.hasNewVersion&&(manual||Number(info.dismissedNum||0)<Number(info.remoteNum||0))){
      box.innerHTML='<div class="upd-banner"><div class="ub-title">发现新版本 '+esc(info.remoteTag||"")+'</div>'
        +'<div class="ub-desc">当前 '+esc(info.currentTag||"")+(info.summary?(' · '+esc(info.summary)):" · 更新内容已写入更新日志，可查看详情")+'</div>'
        +'<div class="ub-btns"><button type="button" class="ub-btn primary" data-ua="open_log">查看更新日志</button>'
        +'<a class="ub-btn" href="'+esc(info.configDownloadUrl)+'" target="_blank" rel="noopener noreferrer">获取配置文件</a>'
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
      if(r.remoteOk){
        renderUpdateNotice(r,true);
        if(r.needReimportBanner){
          openImpUpdModal(r);
        }else if(r.hasNewVersion){
          toast("发现新版本 "+(r.remoteTag||"")+"，查看最新更新日志");
          openChangelog();
        }else{
          toast("当前已是最新版本（"+(r.currentTag||"")+"）");
        }
      }else{
        toast("暂时连不上更新服务器，已打开本地更新日志");
        openChangelog();
      }
    }else{
      toast("检查更新失败，请稍后重试");
    }
  }catch(e){
    toast("检查更新网络异常，请稍后重试");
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
    try{
      if(window.caches&&typeof window.caches.keys==="function"){
        var ckeys=await window.caches.keys();
        for(var ci=0;ci<ckeys.length;ci++){try{await window.caches.delete(ckeys[ci]);}catch(e1){}}
      }
    }catch(e){}
    try{if(typeof apiInflightGet==="object"&&apiInflightGet){for(var ck in apiInflightGet){if(Object.prototype.hasOwnProperty.call(apiInflightGet,ck))delete apiInflightGet[ck];}}}catch(e){}
    try{fetch(location.href.split("#")[0],{cache:"reload",credentials:"same-origin"}).catch(function(){});}catch(e){}
    try{api("update/changelog").then(function(u){if(u&&u.ok&&typeof renderUpdateNotice==="function")renderUpdateNotice(u,false);}).catch(function(){});}catch(e){}
    try{if(typeof refresh==="function")refresh();}catch(e){}
    if(btn){btn.disabled=false;btn.textContent="已清理 ✓";}
    if(backendOk){toast("已清除网页缓存，已保存账号不受影响");}
    else{toast("网页缓存已清理，面板缓存稍后自动重试");}
    setTimeout(function(){if(btn){btn.textContent="清除网页缓存";}clearCacheBusy=false;},1800);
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
let curSelCh="",lastState=null;
let pollTimer=null,activeQrCh=null,polling=false,toastTimer=null;
function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function toast(m){const t=document.getElementById("toast");t.textContent=m;t.style.display="block";if(toastTimer)clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display="none",2200);}
function withGame(p){if(!curGame)return p;return p+(p.indexOf("?")>=0?"&":"?")+"game="+encodeURIComponent(curGame);}
async function api(p,opt){const r=await fetch(PANEL_PREFIX+"/api/"+withGame(p),opt);return r.json();}
function renderAll(st){
  if(!st)return;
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
  if(st.appScheme){
    html+='<div class="div"></div>';
    html+='<div class="opt"><div class="ot">启动 '+esc(curGameName)+'</div><a class="btn sm primary" style="white-space:nowrap" href="'+esc(st.appScheme)+'://">打开游戏 ↗</a></div>';
  }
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
      const addLabel=accts.length>0?'+ 添加账号':(selCh.id==="douyin"?'短信登录':(selCh.auth==="redirect"?'网页登录':(selCh.auth==="sms"?'短信登录':'扫码登录')));
      let addBtn="";
      if(selCh.id==="nearme_vivo"){
        addBtn='<span style="display:inline-flex;gap:8px;align-items:center"><a class="btn sm" href="'+PANEL_PREFIX+'/start/nearme_vivo?game='+encodeURIComponent(curGame)+'&web=1">网页登录</a><button type="button" class="sm primary" data-act="qr" data-id="nearme_vivo" data-name="VIVO">扫码登录</button></span>';
      }else if(selCh.id==="oppo"){
        addBtn='<span style="display:inline-flex;gap:8px;align-items:center"><a class="btn sm" href="'+PANEL_PREFIX+'/start/oppo?game='+encodeURIComponent(curGame)+'">网页登录</a><button type="button" class="sm primary" data-act="qr" data-id="oppo" data-name="OPPO">扫码登录</button></span>';
      }else if(selCh.id==="douyin"){
        addBtn='<button type="button" class="sm primary" data-act="sms" data-id="douyin" data-name="抖音">'+addLabel+'</button>';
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
      if(selCh.id==="oppo"||selCh.id==="nearme_vivo"){const _srcDoc=selCh.id==="oppo"?"https://github.com/Lunaoc123/netease-android/tree/main/references/oppo-vivo-qr/oppo-qr":"https://github.com/Lunaoc123/netease-android/tree/main/references/oppo-vivo-qr/vivo-qr";html+='<div style="margin:4px 0 6px;font-size:10px;color:#6b7280;line-height:1.5">参考来源：KKeygen/idv-login 等开源实现 <a href="'+_srcDoc+'" target="_blank" rel="noopener noreferrer" style="color:#1677ff;text-decoration:underline">查看来源与说明 ↗</a></div>';}
      if(accts.length===0){
        html+='<div class="dempty">暂无已存账号 · '+esc(selCh.desc)+'</div>';
      }else{
        const curAcct=accts.find(a=>a.id===selCh.activeAccountId)||accts[0];
        const curAid=curAcct?curAcct.id:"";
        html+='<div class="abar"><select class="asel'+(selCh.active?' on':'')+'" data-act="acct_sel" data-ch="'+esc(selCh.id)+'">'+
          accts.map(a=>{
            const isSel=a.id===curAid;
            const mark=(selCh.active&&isSel)?' (生效中)':'';
            return '<option value="'+esc(a.id)+'"'+(isSel?' selected':'')+'>'+esc(a.nick||a.id)+mark+'</option>';
          }).join("")+'</select>'+
          (selCh.active?'':'<button type="button" class="usebtn primary" data-act="pick_acct" data-ch="'+esc(selCh.id)+'" data-aid="'+esc(curAid)+'">启用</button>')+
          '<button type="button" class="adel" title="移除当前账号" data-act="del_acct" data-ch="'+esc(selCh.id)+'" data-aid="'+esc(curAid)+'">&times;</button></div>';
        if(curAcct&&(selCh.id==="nearme_vivo"||selCh.id==="oppo")&&Array.isArray(curAcct.subAccounts)&&curAcct.subAccounts.length>1){
          html+='<div class="subrow"><select class="subsel" data-act="'+(selCh.id==="oppo"?"oppo_sub":"vivo_sub")+'">'+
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
async function refresh(){
  const st=await api("status");
  renderAll(st);
}
document.getElementById("gameTabs").addEventListener("click",e=>{
  const b=e.target.closest("button[data-game]");if(!b)return;
  const g=b.dataset.game;if(!g||g===curGame)return;
  closeQr();closeUc();curGame=g;curSelCh="";
  try{history.replaceState(null,"",PANEL_PREFIX+"?game="+encodeURIComponent(g));}catch(_){}
  refresh();
});
document.getElementById("list").addEventListener("click",e=>{
  const b=e.target.closest("[data-act]");if(!b)return;
  const act=b.dataset.act,id=b.dataset.id;
  if(act==="mode")setMode(id);
  else if(act==="focus_ch"){if(id){curSelCh=id;renderAll(lastState);}}
  else if(act==="pick_acct")selectAccount(b.dataset.ch,b.dataset.aid);
  else if(act==="del_acct")removeAccount(b.dataset.ch,b.dataset.aid);
  else if(act==="verify")verifyChannel(b.dataset.ch,b.dataset.aid,b.dataset.name||b.dataset.ch);
  else if(act==="qr")openQr(id,b.dataset.name||id);
  else if(act==="spoof")setSpoof(id);
  else if(act==="sms"||act==="uc")openUc(id||"uc_platform",b.dataset.name||"");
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
  else if(s.dataset.act==="vivo_sub")selectVivoSub(s.value);
  else if(s.dataset.act==="oppo_sub")selectOppoSub(s.value);
});
async function setMode(id){await api("mode?id="+encodeURIComponent(id));toast("已切换，请重新登录 "+curGameName);refresh();}
async function setSpoof(id){const r=await api("device_spoof?mode="+encodeURIComponent(id));toast(r&&r.ok?(id==="mi15"?"已切换设备伪装：小米 15（重启游戏生效）":id==="mi18"?"已切换设备伪装：小米 18（重启游戏生效）":"已关闭设备伪装"):"设备伪装设置失败");refresh();}
async function selectAccount(ch,aid){const r=await api("account/select?ch="+encodeURIComponent(ch)+"&aid="+encodeURIComponent(aid));if(r.ok){curSelCh=ch;toast("已切换账号，请重新登录 "+curGameName);}else toast("切换失败");refresh();}
async function removeAccount(ch,aid){const r=await api("account/remove?ch="+encodeURIComponent(ch)+"&aid="+encodeURIComponent(aid));toast(r.ok?"已移除账号":"移除失败");refresh();}
async function selectVivoSub(sub){const r=await api("vivo_sub?sub="+encodeURIComponent(sub));toast(r.ok?"已切换 VIVO 小号":"切换失败");refresh();}
async function selectOppoSub(sub){const r=await api("oppo_sub?sub="+encodeURIComponent(sub));toast(r.ok?"已切换 OPPO 小号":"切换失败");refresh();}
async function openQr(ch,name){
  closeQr();activeQrCh=ch;
  document.getElementById("qrTitle").textContent=curGameName+" · "+name;
  document.getElementById("qrBox").innerHTML="正在获取二维码...";
  document.getElementById("qrStatus").textContent="初始化中...";
  document.getElementById("qrTip").textContent="";
  document.getElementById("qrWebBtn").style.display="none";
  document.getElementById("qrModal").classList.add("open");
  try{
    const r=await api("qr/start?ch="+encodeURIComponent(ch));
    if(!r.ok){document.getElementById("qrStatus").textContent=r.error||"获取失败";document.getElementById("qrBox").innerHTML="";return;}
    if(r.kind==="img")document.getElementById("qrBox").innerHTML='<img src="'+r.qrImg+'">';
    else document.getElementById("qrBox").innerHTML=QR.renderSvg(r.qrText);
    document.getElementById("qrTip").textContent=r.tip||"";
    document.getElementById("qrStatus").textContent="等待扫码确认...";
    if(r.webUrl){const wb=document.getElementById("qrWebBtn");wb.href=r.webUrl;wb.textContent=r.webLabel||"本机网页登录";if(r.webUrl.indexOf("http")===0)wb.setAttribute("target","_blank");else wb.removeAttribute("target");wb.style.display="inline-flex";}
    pollLoop();
  }catch(e){document.getElementById("qrStatus").textContent="请求异常："+e;}
}
async function pollLoop(){
  if(!activeQrCh||polling)return;
  polling=true;
  try{
    const ch=activeQrCh;
    const r=await api("qr/poll?ch="+encodeURIComponent(ch));
    if(activeQrCh!==ch)return;
    if(r.status==="ok"){
      curSelCh=ch;
      document.getElementById("qrStatus").textContent="登录成功："+(r.nick||"");
      toast("登录成功，请重新登录 "+curGameName);setTimeout(()=>{closeQr();refresh();},900);return;
    }else if(r.status==="scanned"){
      document.getElementById("qrStatus").textContent="已扫码，请在手机上确认...";
    }else if(r.status==="expired"||r.status==="error"){
      document.getElementById("qrStatus").textContent=r.msg||"登录失败或已过期";return;
    }
    pollTimer=setTimeout(pollLoop,(ch==="myapp"||ch==="myapp_qq")?1200:1800);
  }catch(e){
    if(activeQrCh)pollTimer=setTimeout(pollLoop,2500);
  }finally{polling=false;}
}
function closeQr(){activeQrCh=null;if(pollTimer){clearTimeout(pollTimer);pollTimer=null;}document.getElementById("qrModal").classList.remove("open");}
let ucCdTimer=null,ucPendingTicket="",activeSmsCh="uc_platform",activeSmsName="九游";
function openUc(ch,name){
  activeSmsCh=ch||"uc_platform";
  activeSmsName=name||"九游";
  ucPendingTicket="";
  document.getElementById("ucTitle").textContent=activeSmsName+"短信登录";
  document.getElementById("ucCc").style.display=activeSmsCh==="uc_platform"?"":"none";
  document.getElementById("ucStep2Tip").textContent="该手机号下有多个"+activeSmsName+"游戏账号，请选择一个：";
  document.getElementById("ucStep1").style.display="block";
  document.getElementById("ucStep2").style.display="none";
  document.getElementById("ucStatus").textContent="";
  document.getElementById("ucCode").value="";
  document.getElementById("ucModal").classList.add("open");
}
function closeUc(){
  if(ucCdTimer){clearInterval(ucCdTimer);ucCdTimer=null;}
  document.getElementById("ucSendBtn").disabled=false;
  document.getElementById("ucSendBtn").textContent="发送验证码";
  document.getElementById("ucModal").classList.remove("open");
}
async function ucSend(){
  const phone=document.getElementById("ucPhone").value.trim();
  const cc=document.getElementById("ucCc").value.trim()||"86";
  if(!phone){document.getElementById("ucStatus").textContent="请输入手机号";return;}
  const btn=document.getElementById("ucSendBtn");
  btn.disabled=true;document.getElementById("ucStatus").textContent="正在发送验证码...";
  try{
    const ep=activeSmsCh==="douyin"?"douyin/send_sms":"uc/send_sms";
    const r=await api(ep,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({game:curGame,mobile:phone,countryCode:cc})});
    if(!r.ok){document.getElementById("ucStatus").innerHTML=esc(r.error||"发送失败")+(r.verifyUrl?'<br><a href="'+esc(r.verifyUrl)+'" target="_blank" rel="noopener noreferrer">点击完成安全验证 ↗</a>':"");btn.disabled=false;return;}
    document.getElementById("ucStatus").textContent="验证码已发送，请查收短信";
    let sec=60;btn.textContent=sec+"s";
    ucCdTimer=setInterval(()=>{sec--;if(sec<=0){clearInterval(ucCdTimer);ucCdTimer=null;btn.disabled=false;btn.textContent="重新发送";}else btn.textContent=sec+"s";},1000);
  }catch(e){document.getElementById("ucStatus").textContent="请求异常："+e;btn.disabled=false;}
}
async function ucSubmit(accountId){
  const phone=document.getElementById("ucPhone").value.trim();
  const cc=document.getElementById("ucCc").value.trim()||"86";
  const code=document.getElementById("ucCode").value.trim();
  if(!phone||!code){document.getElementById("ucStatus").textContent="请输入手机号和验证码";return;}
  document.getElementById("ucStatus").textContent="正在登录...";
  try{
    const ep=activeSmsCh==="douyin"?"douyin/login":"uc/login";
    const body=activeSmsCh==="douyin"?{game:curGame,mobile:phone,smsCode:code}:{game:curGame,mobile:phone,countryCode:cc,smsCode:code};
    if(accountId){if(activeSmsCh==="douyin"){body.relationId=accountId;body.ticket=ucPendingTicket;}else{body.accountId=accountId;body.serviceTicket=ucPendingTicket;}}
    const r=await api(ep,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(!r.ok){document.getElementById("ucStatus").textContent=r.error||"登录失败";return;}
    if(r.needSelect&&r.accounts&&r.accounts.length){
      ucPendingTicket=r.ticket||r.serviceTicket||"";
      document.getElementById("ucStep1").style.display="none";
      document.getElementById("ucStep2").style.display="block";
      document.getElementById("ucStatus").textContent="";
      const box=document.getElementById("ucAccts");
      box.innerHTML=r.accounts.map(a=>'<button type="button" class="uc-acct" data-aid="'+esc(a.accountId)+'">'+esc(a.label)+'</button>').join("");
      return;
    }
    curSelCh=activeSmsCh;
    document.getElementById("ucStatus").textContent="登录成功："+(r.nick||"");
    toast(activeSmsName+"登录成功，请重新登录 "+curGameName);setTimeout(()=>{closeUc();refresh();},800);
  }catch(e){document.getElementById("ucStatus").textContent="请求异常："+e;}
}
document.getElementById("ucAccts").addEventListener("click",e=>{
  const b=e.target.closest("button[data-aid]");if(b)ucSubmit(b.dataset.aid);
});
refresh();




</script></body></html>`;
    }

    // OPPO QR login (usercenter-sdk scheme, same-origin panel host)
    const OPPO_QR_PAGE_JS = "var qrcode=function(){var t=function(t,r){var e=t,n=g[r],o=null,i=0,a=null,u=[],f={},c=function(t,r){o=function(t){for(var r=new Array(t),e=0;e<t;e+=1){r[e]=new Array(t);for(var n=0;n<t;n+=1)r[e][n]=null}return r}(i=4*e+17),l(0,0),l(i-7,0),l(0,i-7),s(),h(),d(t,r),e>=7&&v(t),null==a&&(a=p(e,n,u)),w(a,r)},l=function(t,r){for(var e=-1;e<=7;e+=1)if(!(t+e<=-1||i<=t+e))for(var n=-1;n<=7;n+=1)r+n<=-1||i<=r+n||(o[t+e][r+n]=0<=e&&e<=6&&(0==n||6==n)||0<=n&&n<=6&&(0==e||6==e)||2<=e&&e<=4&&2<=n&&n<=4)},h=function(){for(var t=8;t<i-8;t+=1)null==o[t][6]&&(o[t][6]=t%2==0);for(var r=8;r<i-8;r+=1)null==o[6][r]&&(o[6][r]=r%2==0)},s=function(){for(var t=B.getPatternPosition(e),r=0;r<t.length;r+=1)for(var n=0;n<t.length;n+=1){var i=t[r],a=t[n];if(null==o[i][a])for(var u=-2;u<=2;u+=1)for(var f=-2;f<=2;f+=1)o[i+u][a+f]=-2==u||2==u||-2==f||2==f||0==u&&0==f}},v=function(t){for(var r=B.getBCHTypeNumber(e),n=0;n<18;n+=1){var a=!t&&1==(r>>n&1);o[Math.floor(n/3)][n%3+i-8-3]=a}for(n=0;n<18;n+=1){a=!t&&1==(r>>n&1);o[n%3+i-8-3][Math.floor(n/3)]=a}},d=function(t,r){for(var e=n<<3|r,a=B.getBCHTypeInfo(e),u=0;u<15;u+=1){var f=!t&&1==(a>>u&1);u<6?o[u][8]=f:u<8?o[u+1][8]=f:o[i-15+u][8]=f}for(u=0;u<15;u+=1){f=!t&&1==(a>>u&1);u<8?o[8][i-u-1]=f:u<9?o[8][15-u-1+1]=f:o[8][15-u-1]=f}o[i-8][8]=!t},w=function(t,r){for(var e=-1,n=i-1,a=7,u=0,f=B.getMaskFunction(r),c=i-1;c>0;c-=2)for(6==c&&(c-=1);;){for(var g=0;g<2;g+=1)if(null==o[n][c-g]){var l=!1;u<t.length&&(l=1==(t[u]>>>a&1)),f(n,c-g)&&(l=!l),o[n][c-g]=l,-1==(a-=1)&&(u+=1,a=7)}if((n+=e)<0||i<=n){n-=e,e=-e;break}}},p=function(t,r,e){for(var n=A.getRSBlocks(t,r),o=b(),i=0;i<e.length;i+=1){var a=e[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var u=0;for(i=0;i<n.length;i+=1)u+=n[i].dataCount;if(o.getLengthInBits()>8*u)throw\"code length overflow. (\"+o.getLengthInBits()+\">\"+8*u+\")\";for(o.getLengthInBits()+4<=8*u&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=8*u||(o.put(236,8),o.getLengthInBits()>=8*u));)o.put(17,8);return function(t,r){for(var e=0,n=0,o=0,i=new Array(r.length),a=new Array(r.length),u=0;u<r.length;u+=1){var f=r[u].dataCount,c=r[u].totalCount-f;n=Math.max(n,f),o=Math.max(o,c),i[u]=new Array(f);for(var g=0;g<i[u].length;g+=1)i[u][g]=255&t.getBuffer()[g+e];e+=f;var l=B.getErrorCorrectPolynomial(c),h=k(i[u],l.getLength()-1).mod(l);for(a[u]=new Array(l.getLength()-1),g=0;g<a[u].length;g+=1){var s=g+h.getLength()-a[u].length;a[u][g]=s>=0?h.getAt(s):0}}var v=0;for(g=0;g<r.length;g+=1)v+=r[g].totalCount;var d=new Array(v),w=0;for(g=0;g<n;g+=1)for(u=0;u<r.length;u+=1)g<i[u].length&&(d[w]=i[u][g],w+=1);for(g=0;g<o;g+=1)for(u=0;u<r.length;u+=1)g<a[u].length&&(d[w]=a[u][g],w+=1);return d}(o,n)};f.addData=function(t,r){var e=null;switch(r=r||\"Byte\"){case\"Numeric\":e=M(t);break;case\"Alphanumeric\":e=x(t);break;case\"Byte\":e=m(t);break;case\"Kanji\":e=L(t);break;default:throw\"mode:\"+r}u.push(e),a=null},f.isDark=function(t,r){if(t<0||i<=t||r<0||i<=r)throw t+\",\"+r;return o[t][r]},f.getModuleCount=function(){return i},f.make=function(){if(e<1){for(var t=1;t<40;t++){for(var r=A.getRSBlocks(t,n),o=b(),i=0;i<u.length;i++){var a=u[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var g=0;for(i=0;i<r.length;i++)g+=r[i].dataCount;if(o.getLengthInBits()<=8*g)break}e=t}c(!1,function(){for(var t=0,r=0,e=0;e<8;e+=1){c(!0,e);var n=B.getLostPoint(f);(0==e||t>n)&&(t=n,r=e)}return r}())},f.createTableTag=function(t,r){t=t||2;var e=\"\";e+='<table style=\"',e+=\" border-width: 0px; border-style: none;\",e+=\" border-collapse: collapse;\",e+=\" padding: 0px; margin: \"+(r=void 0===r?4*t:r)+\"px;\",e+='\">',e+=\"<tbody>\";for(var n=0;n<f.getModuleCount();n+=1){e+=\"<tr>\";for(var o=0;o<f.getModuleCount();o+=1)e+='<td style=\"',e+=\" border-width: 0px; border-style: none;\",e+=\" border-collapse: collapse;\",e+=\" padding: 0px; margin: 0px;\",e+=\" width: \"+t+\"px;\",e+=\" height: \"+t+\"px;\",e+=\" background-color: \",e+=f.isDark(n,o)?\"#000000\":\"#ffffff\",e+=\";\",e+='\"/>';e+=\"</tr>\"}return e+=\"</tbody>\",e+=\"</table>\"},f.createSvgTag=function(t,r,e,n){var o={};\"object\"==typeof arguments[0]&&(t=(o=arguments[0]).cellSize,r=o.margin,e=o.alt,n=o.title),t=t||2,r=void 0===r?4*t:r,(e=\"string\"==typeof e?{text:e}:e||{}).text=e.text||null,e.id=e.text?e.id||\"qrcode-description\":null,(n=\"string\"==typeof n?{text:n}:n||{}).text=n.text||null,n.id=n.text?n.id||\"qrcode-title\":null;var i,a,u,c,g=f.getModuleCount()*t+2*r,l=\"\";for(c=\"l\"+t+\",0 0,\"+t+\" -\"+t+\",0 0,-\"+t+\"z \",l+='<svg version=\"1.1\" xmlns=\"http://www.w3.org/2000/svg\"',l+=o.scalable?\"\":' width=\"'+g+'px\" height=\"'+g+'px\"',l+=' viewBox=\"0 0 '+g+\" \"+g+'\" ',l+=' preserveAspectRatio=\"xMinYMin meet\"',l+=n.text||e.text?' role=\"img\" aria-labelledby=\"'+y([n.id,e.id].join(\" \").trim())+'\"':\"\",l+=\">\",l+=n.text?'<title id=\"'+y(n.id)+'\">'+y(n.text)+\"</title>\":\"\",l+=e.text?'<description id=\"'+y(e.id)+'\">'+y(e.text)+\"</description>\":\"\",l+='<rect width=\"100%\" height=\"100%\" fill=\"white\" cx=\"0\" cy=\"0\"/>',l+='<path d=\"',a=0;a<f.getModuleCount();a+=1)for(u=a*t+r,i=0;i<f.getModuleCount();i+=1)f.isDark(a,i)&&(l+=\"M\"+(i*t+r)+\",\"+u+c);return l+='\" stroke=\"transparent\" fill=\"black\"/>',l+=\"</svg>\"},f.createDataURL=function(t,r){t=t||2,r=void 0===r?4*t:r;var e=f.getModuleCount()*t+2*r,n=r,o=e-r;return I(e,e,function(r,e){if(n<=r&&r<o&&n<=e&&e<o){var i=Math.floor((r-n)/t),a=Math.floor((e-n)/t);return f.isDark(a,i)?0:1}return 1})},f.createImgTag=function(t,r,e){t=t||2,r=void 0===r?4*t:r;var n=f.getModuleCount()*t+2*r,o=\"\";return o+=\"<img\",o+=' src=\"',o+=f.createDataURL(t,r),o+='\"',o+=' width=\"',o+=n,o+='\"',o+=' height=\"',o+=n,o+='\"',e&&(o+=' alt=\"',o+=y(e),o+='\"'),o+=\"/>\"};var y=function(t){for(var r=\"\",e=0;e<t.length;e+=1){var n=t.charAt(e);switch(n){case\"<\":r+=\"&lt;\";break;case\">\":r+=\"&gt;\";break;case\"&\":r+=\"&amp;\";break;case'\"':r+=\"&quot;\";break;default:r+=n}}return r};return f.createASCII=function(t,r){if((t=t||1)<2)return function(t){t=void 0===t?2:t;var r,e,n,o,i,a=1*f.getModuleCount()+2*t,u=t,c=a-t,g={\"██\":\"█\",\"█ \":\"▀\",\" █\":\"▄\",\"  \":\" \"},l={\"██\":\"▀\",\"█ \":\"▀\",\" █\":\" \",\"  \":\" \"},h=\"\";for(r=0;r<a;r+=2){for(n=Math.floor((r-u)/1),o=Math.floor((r+1-u)/1),e=0;e<a;e+=1)i=\"█\",u<=e&&e<c&&u<=r&&r<c&&f.isDark(n,Math.floor((e-u)/1))&&(i=\" \"),u<=e&&e<c&&u<=r+1&&r+1<c&&f.isDark(o,Math.floor((e-u)/1))?i+=\" \":i+=\"█\",h+=t<1&&r+1>=c?l[i]:g[i];h+=\"\\n\"}return a%2&&t>0?h.substring(0,h.length-a-1)+Array(a+1).join(\"▀\"):h.substring(0,h.length-1)}(r);t-=1,r=void 0===r?2*t:r;var e,n,o,i,a=f.getModuleCount()*t+2*r,u=r,c=a-r,g=Array(t+1).join(\"██\"),l=Array(t+1).join(\"  \"),h=\"\",s=\"\";for(e=0;e<a;e+=1){for(o=Math.floor((e-u)/t),s=\"\",n=0;n<a;n+=1)i=1,u<=n&&n<c&&u<=e&&e<c&&f.isDark(o,Math.floor((n-u)/t))&&(i=0),s+=i?g:l;for(o=0;o<t;o+=1)h+=s+\"\\n\"}return h.substring(0,h.length-1)},f.renderTo2dContext=function(t,r){r=r||2;for(var e=f.getModuleCount(),n=0;n<e;n++)for(var o=0;o<e;o++)t.fillStyle=f.isDark(n,o)?\"black\":\"white\",t.fillRect(o*r,n*r,r,r)},f};t.stringToBytes=(t.stringToBytesFuncs={default:function(t){for(var r=[],e=0;e<t.length;e+=1){var n=t.charCodeAt(e);r.push(255&n)}return r}}).default,t.createStringToBytes=function(t,r){var e=function(){for(var e=S(t),n=function(){var t=e.read();if(-1==t)throw\"eof\";return t},o=0,i={};;){var a=e.read();if(-1==a)break;var u=n(),f=n()<<8|n();i[String.fromCharCode(a<<8|u)]=f,o+=1}if(o!=r)throw o+\" != \"+r;return i}(),n=\"?\".charCodeAt(0);return function(t){for(var r=[],o=0;o<t.length;o+=1){var i=t.charCodeAt(o);if(i<128)r.push(i);else{var a=e[t.charAt(o)];\"number\"==typeof a?(255&a)==a?r.push(a):(r.push(a>>>8),r.push(255&a)):r.push(n)}}return r}};var r,e,n,o,i,a=1,u=2,f=4,c=8,g={L:1,M:0,Q:3,H:2},l=0,h=1,s=2,v=3,d=4,w=5,p=6,y=7,B=(r=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],e=1335,n=7973,i=function(t){for(var r=0;0!=t;)r+=1,t>>>=1;return r},(o={}).getBCHTypeInfo=function(t){for(var r=t<<10;i(r)-i(e)>=0;)r^=e<<i(r)-i(e);return 21522^(t<<10|r)},o.getBCHTypeNumber=function(t){for(var r=t<<12;i(r)-i(n)>=0;)r^=n<<i(r)-i(n);return t<<12|r},o.getPatternPosition=function(t){return r[t-1]},o.getMaskFunction=function(t){switch(t){case l:return function(t,r){return(t+r)%2==0};case h:return function(t,r){return t%2==0};case s:return function(t,r){return r%3==0};case v:return function(t,r){return(t+r)%3==0};case d:return function(t,r){return(Math.floor(t/2)+Math.floor(r/3))%2==0};case w:return function(t,r){return t*r%2+t*r%3==0};case p:return function(t,r){return(t*r%2+t*r%3)%2==0};case y:return function(t,r){return(t*r%3+(t+r)%2)%2==0};default:throw\"bad maskPattern:\"+t}},o.getErrorCorrectPolynomial=function(t){for(var r=k([1],0),e=0;e<t;e+=1)r=r.multiply(k([1,C.gexp(e)],0));return r},o.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case a:return 10;case u:return 9;case f:case c:return 8;default:throw\"mode:\"+t}else if(r<27)switch(t){case a:return 12;case u:return 11;case f:return 16;case c:return 10;default:throw\"mode:\"+t}else{if(!(r<41))throw\"type:\"+r;switch(t){case a:return 14;case u:return 13;case f:return 16;case c:return 12;default:throw\"mode:\"+t}}},o.getLostPoint=function(t){for(var r=t.getModuleCount(),e=0,n=0;n<r;n+=1)for(var o=0;o<r;o+=1){for(var i=0,a=t.isDark(n,o),u=-1;u<=1;u+=1)if(!(n+u<0||r<=n+u))for(var f=-1;f<=1;f+=1)o+f<0||r<=o+f||0==u&&0==f||a==t.isDark(n+u,o+f)&&(i+=1);i>5&&(e+=3+i-5)}for(n=0;n<r-1;n+=1)for(o=0;o<r-1;o+=1){var c=0;t.isDark(n,o)&&(c+=1),t.isDark(n+1,o)&&(c+=1),t.isDark(n,o+1)&&(c+=1),t.isDark(n+1,o+1)&&(c+=1),0!=c&&4!=c||(e+=3)}for(n=0;n<r;n+=1)for(o=0;o<r-6;o+=1)t.isDark(n,o)&&!t.isDark(n,o+1)&&t.isDark(n,o+2)&&t.isDark(n,o+3)&&t.isDark(n,o+4)&&!t.isDark(n,o+5)&&t.isDark(n,o+6)&&(e+=40);for(o=0;o<r;o+=1)for(n=0;n<r-6;n+=1)t.isDark(n,o)&&!t.isDark(n+1,o)&&t.isDark(n+2,o)&&t.isDark(n+3,o)&&t.isDark(n+4,o)&&!t.isDark(n+5,o)&&t.isDark(n+6,o)&&(e+=40);var g=0;for(o=0;o<r;o+=1)for(n=0;n<r;n+=1)t.isDark(n,o)&&(g+=1);return e+=Math.abs(100*g/r/r-50)/5*10},o),C=function(){for(var t=new Array(256),r=new Array(256),e=0;e<8;e+=1)t[e]=1<<e;for(e=8;e<256;e+=1)t[e]=t[e-4]^t[e-5]^t[e-6]^t[e-8];for(e=0;e<255;e+=1)r[t[e]]=e;var n={glog:function(t){if(t<1)throw\"glog(\"+t+\")\";return r[t]},gexp:function(r){for(;r<0;)r+=255;for(;r>=256;)r-=255;return t[r]}};return n}();function k(t,r){if(void 0===t.length)throw t.length+\"/\"+r;var e=function(){for(var e=0;e<t.length&&0==t[e];)e+=1;for(var n=new Array(t.length-e+r),o=0;o<t.length-e;o+=1)n[o]=t[o+e];return n}(),n={getAt:function(t){return e[t]},getLength:function(){return e.length},multiply:function(t){for(var r=new Array(n.getLength()+t.getLength()-1),e=0;e<n.getLength();e+=1)for(var o=0;o<t.getLength();o+=1)r[e+o]^=C.gexp(C.glog(n.getAt(e))+C.glog(t.getAt(o)));return k(r,0)},mod:function(t){if(n.getLength()-t.getLength()<0)return n;for(var r=C.glog(n.getAt(0))-C.glog(t.getAt(0)),e=new Array(n.getLength()),o=0;o<n.getLength();o+=1)e[o]=n.getAt(o);for(o=0;o<t.getLength();o+=1)e[o]^=C.gexp(C.glog(t.getAt(o))+r);return k(e,0).mod(t)}};return n}var A=function(){var t=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],r=function(t,r){var e={};return e.totalCount=t,e.dataCount=r,e},e={};return e.getRSBlocks=function(e,n){var o=function(r,e){switch(e){case g.L:return t[4*(r-1)+0];case g.M:return t[4*(r-1)+1];case g.Q:return t[4*(r-1)+2];case g.H:return t[4*(r-1)+3];default:return}}(e,n);if(void 0===o)throw\"bad rs block @ typeNumber:\"+e+\"/errorCorrectionLevel:\"+n;for(var i=o.length/3,a=[],u=0;u<i;u+=1)for(var f=o[3*u+0],c=o[3*u+1],l=o[3*u+2],h=0;h<f;h+=1)a.push(r(c,l));return a},e}(),b=function(){var t=[],r=0,e={getBuffer:function(){return t},getAt:function(r){var e=Math.floor(r/8);return 1==(t[e]>>>7-r%8&1)},put:function(t,r){for(var n=0;n<r;n+=1)e.putBit(1==(t>>>r-n-1&1))},getLengthInBits:function(){return r},putBit:function(e){var n=Math.floor(r/8);t.length<=n&&t.push(0),e&&(t[n]|=128>>>r%8),r+=1}};return e},M=function(t){var r=a,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+2<r.length;)t.put(o(r.substring(n,n+3)),10),n+=3;n<r.length&&(r.length-n==1?t.put(o(r.substring(n,n+1)),4):r.length-n==2&&t.put(o(r.substring(n,n+2)),7))}},o=function(t){for(var r=0,e=0;e<t.length;e+=1)r=10*r+i(t.charAt(e));return r},i=function(t){if(\"0\"<=t&&t<=\"9\")return t.charCodeAt(0)-\"0\".charCodeAt(0);throw\"illegal char :\"+t};return n},x=function(t){var r=u,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+1<r.length;)t.put(45*o(r.charAt(n))+o(r.charAt(n+1)),11),n+=2;n<r.length&&t.put(o(r.charAt(n)),6)}},o=function(t){if(\"0\"<=t&&t<=\"9\")return t.charCodeAt(0)-\"0\".charCodeAt(0);if(\"A\"<=t&&t<=\"Z\")return t.charCodeAt(0)-\"A\".charCodeAt(0)+10;switch(t){case\" \":return 36;case\"$\":return 37;case\"%\":return 38;case\"*\":return 39;case\"+\":return 40;case\"-\":return 41;case\".\":return 42;case\"/\":return 43;case\":\":return 44;default:throw\"illegal char :\"+t}};return n},m=function(r){var e=f,n=t.stringToBytes(r),o={getMode:function(){return e},getLength:function(t){return n.length},write:function(t){for(var r=0;r<n.length;r+=1)t.put(n[r],8)}};return o},L=function(r){var e=c,n=t.stringToBytesFuncs.SJIS;if(!n)throw\"sjis not supported.\";!function(){var t=n(\"友\");if(2!=t.length||38726!=(t[0]<<8|t[1]))throw\"sjis not supported.\"}();var o=n(r),i={getMode:function(){return e},getLength:function(t){return~~(o.length/2)},write:function(t){for(var r=o,e=0;e+1<r.length;){var n=(255&r[e])<<8|255&r[e+1];if(33088<=n&&n<=40956)n-=33088;else{if(!(57408<=n&&n<=60351))throw\"illegal char at \"+(e+1)+\"/\"+n;n-=49472}n=192*(n>>>8&255)+(255&n),t.put(n,13),e+=2}if(e<r.length)throw\"illegal char at \"+(e+1)}};return i},D=function(){var t=[],r={writeByte:function(r){t.push(255&r)},writeShort:function(t){r.writeByte(t),r.writeByte(t>>>8)},writeBytes:function(t,e,n){e=e||0,n=n||t.length;for(var o=0;o<n;o+=1)r.writeByte(t[o+e])},writeString:function(t){for(var e=0;e<t.length;e+=1)r.writeByte(t.charCodeAt(e))},toByteArray:function(){return t},toString:function(){var r=\"\";r+=\"[\";for(var e=0;e<t.length;e+=1)e>0&&(r+=\",\"),r+=t[e];return r+=\"]\"}};return r},S=function(t){var r=t,e=0,n=0,o=0,i={read:function(){for(;o<8;){if(e>=r.length){if(0==o)return-1;throw\"unexpected end of file./\"+o}var t=r.charAt(e);if(e+=1,\"=\"==t)return o=0,-1;t.match(/^\\s$/)||(n=n<<6|a(t.charCodeAt(0)),o+=6)}var i=n>>>o-8&255;return o-=8,i}},a=function(t){if(65<=t&&t<=90)return t-65;if(97<=t&&t<=122)return t-97+26;if(48<=t&&t<=57)return t-48+52;if(43==t)return 62;if(47==t)return 63;throw\"c:\"+t};return i},I=function(t,r,e){for(var n=function(t,r){var e=t,n=r,o=new Array(t*r),i={setPixel:function(t,r,n){o[r*e+t]=n},write:function(t){t.writeString(\"GIF87a\"),t.writeShort(e),t.writeShort(n),t.writeByte(128),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(255),t.writeByte(255),t.writeByte(255),t.writeString(\",\"),t.writeShort(0),t.writeShort(0),t.writeShort(e),t.writeShort(n),t.writeByte(0);var r=a(2);t.writeByte(2);for(var o=0;r.length-o>255;)t.writeByte(255),t.writeBytes(r,o,255),o+=255;t.writeByte(r.length-o),t.writeBytes(r,o,r.length-o),t.writeByte(0),t.writeString(\";\")}},a=function(t){for(var r=1<<t,e=1+(1<<t),n=t+1,i=u(),a=0;a<r;a+=1)i.add(String.fromCharCode(a));i.add(String.fromCharCode(r)),i.add(String.fromCharCode(e));var f,c,g,l=D(),h=(f=l,c=0,g=0,{write:function(t,r){if(t>>>r!=0)throw\"length over\";for(;c+r>=8;)f.writeByte(255&(t<<c|g)),r-=8-c,t>>>=8-c,g=0,c=0;g|=t<<c,c+=r},flush:function(){c>0&&f.writeByte(g)}});h.write(r,n);var s=0,v=String.fromCharCode(o[s]);for(s+=1;s<o.length;){var d=String.fromCharCode(o[s]);s+=1,i.contains(v+d)?v+=d:(h.write(i.indexOf(v),n),i.size()<4095&&(i.size()==1<<n&&(n+=1),i.add(v+d)),v=d)}return h.write(i.indexOf(v),n),h.write(e,n),h.flush(),l.toByteArray()},u=function(){var t={},r=0,e={add:function(n){if(e.contains(n))throw\"dup key:\"+n;t[n]=r,r+=1},size:function(){return r},indexOf:function(r){return t[r]},contains:function(r){return void 0!==t[r]}};return e};return i}(t,r),o=0;o<r;o+=1)for(var i=0;i<t;i+=1)n.setPixel(i,o,e(i,o));var a=D();n.write(a);for(var u=function(){var t=0,r=0,e=0,n=\"\",o={},i=function(t){n+=String.fromCharCode(a(63&t))},a=function(t){if(t<0);else{if(t<26)return 65+t;if(t<52)return t-26+97;if(t<62)return t-52+48;if(62==t)return 43;if(63==t)return 47}throw\"n:\"+t};return o.writeByte=function(n){for(t=t<<8|255&n,r+=8,e+=1;r>=6;)i(t>>>r-6),r-=6},o.flush=function(){if(r>0&&(i(t<<6-r),t=0,r=0),e%3!=0)for(var o=3-e%3,a=0;a<o;a+=1)n+=\"=\"},o.toString=function(){return n},o}(),f=a.toByteArray(),c=0;c<f.length;c+=1)u.writeByte(f[c]);return u.flush(),\"data:image/gif;base64,\"+u};return t}();qrcode.stringToBytesFuncs[\"UTF-8\"]=function(t){return function(t){for(var r=[],e=0;e<t.length;e++){var n=t.charCodeAt(e);n<128?r.push(n):n<2048?r.push(192|n>>6,128|63&n):n<55296||n>=57344?r.push(224|n>>12,128|n>>6&63,128|63&n):(e++,n=65536+((1023&n)<<10|1023&t.charCodeAt(e)),r.push(240|n>>18,128|n>>12&63,128|n>>6&63,128|63&n))}return r}(t)},function(t){\"function\"==typeof define&&define.amd?define([],t):\"object\"==typeof exports&&(module.exports=t())}(function(){return qrcode});\n(function(){\n  if (window.__oppoQrClient) return;\n  var BASE = 'https://id-cn.heytap.com';\n  var RSA_PUB = 'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDpgSW5VkZ6/xvh+wMXezrOokNdiupuvuMj4RVJy44byWDupl4H37z907A26RVdFzMeyLUQB4rsDIaXdxCODlljWW+/K96uF5MsDtOFUBw7VlOclIjcYTv/YDQEul8JoXoOuy1Yf3b5sbTpTuVTcl97tAuLJ8PoGe2K7N3B1eUQqQIDAQAB';\n  var CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz123456789';\n  var APPKEY = '4iAEb620alQ8s8c8ss8o0K8sS';\n  var SECRET = '80620774fE983aab1E8C564e3f213b62';\n  var enc = new TextEncoder();\n  var dec = new TextDecoder();\n\n  function b64enc(buf){ var u = new Uint8Array(buf), s = ''; for (var i=0;i<u.length;i++) s += String.fromCharCode(u[i]); return btoa(s); }\n  function b64dec(s){ var bin = atob(s), u = new Uint8Array(bin.length); for (var i=0;i<bin.length;i++) u[i] = bin.charCodeAt(i); return u; }\n  function randHex(n){ var u = new Uint8Array(n), h=''; crypto.getRandomValues(u); for (var i=0;i<u.length;i++) h += ('0'+u[i].toString(16)).slice(-2); return h; }\n  function randChars(n){ var u = new Uint8Array(n), s=''; crypto.getRandomValues(u); for (var i=0;i<n;i++) s += CHARS[u[i]%CHARS.length]; return s; }\n  function traceId(){ return 'LG_' + randChars(33); }\n  function md5hex(str){\n    function rl(n,c){ return (n<<c)|(n>>>(32-c)); }\n    function au(x,y){ var l=(x&0xFFFF)+(y&0xFFFF), m=(x>>16)+(y>>16)+(l>>16); return (m<<16)|(l&0xFFFF); }\n    function cmn(q,a,b,x,s,t){ return au(rl(au(au(a,q),au(x,t)),s),b); }\n    function ff(a,b,c,d,x,s,t){ return cmn((b&c)|((~b)&d),a,b,x,s,t); }\n    function gg(a,b,c,d,x,s,t){ return cmn((b&d)|(c&(~d)),a,b,x,s,t); }\n    function hh(a,b,c,d,x,s,t){ return cmn(b^c^d,a,b,x,s,t); }\n    function ii(a,b,c,d,x,s,t){ return cmn(c^(b|(~d)),a,b,x,s,t); }\n    var bytes = enc.encode(str), len = bytes.length, nblk = ((len+8)>>6)+1, blks = new Array(nblk*16);\n    for (var i=0;i<nblk*16;i++) blks[i]=0;\n    for (i=0;i<len;i++) blks[i>>2] |= bytes[i] << ((i%4)*8);\n    blks[len>>2] |= 0x80 << ((len%4)*8);\n    blks[nblk*16-2] = len*8;\n    var a=1732584193,b=-271733879,c=-1732584194,d=271733878;\n    for (i=0;i<blks.length;i+=16){\n      var oa=a,ob=b,oc=c,od=d;\n      a=ff(a,b,c,d,blks[i],7,-680876936); d=ff(d,a,b,c,blks[i+1],12,-389564586); c=ff(c,d,a,b,blks[i+2],17,606105819); b=ff(b,c,d,a,blks[i+3],22,-1044525330);\n      a=ff(a,b,c,d,blks[i+4],7,-176418897); d=ff(d,a,b,c,blks[i+5],12,1200080426); c=ff(c,d,a,b,blks[i+6],17,-1473231341); b=ff(b,c,d,a,blks[i+7],22,-45705983);\n      a=ff(a,b,c,d,blks[i+8],7,1770035416); d=ff(d,a,b,c,blks[i+9],12,-1958414417); c=ff(c,d,a,b,blks[i+10],17,-42063); b=ff(b,c,d,a,blks[i+11],22,-1990404162);\n      a=ff(a,b,c,d,blks[i+12],7,1804603682); d=ff(d,a,b,c,blks[i+13],12,-40341101); c=ff(c,d,a,b,blks[i+14],17,-1502002290); b=ff(b,c,d,a,blks[i+15],22,1236535329);\n      a=gg(a,b,c,d,blks[i+1],5,-165796510); d=gg(d,a,b,c,blks[i+6],9,-1069501632); c=gg(c,d,a,b,blks[i+11],14,643717713); b=gg(b,c,d,a,blks[i],20,-373897302);\n      a=gg(a,b,c,d,blks[i+5],5,-701558691); d=gg(d,a,b,c,blks[i+10],9,38016083); c=gg(c,d,a,b,blks[i+15],14,-660478335); b=gg(b,c,d,a,blks[i+4],20,-405537848);\n      a=gg(a,b,c,d,blks[i+9],5,568446438); d=gg(d,a,b,c,blks[i+14],9,-1019803690); c=gg(c,d,a,b,blks[i+3],14,-187363961); b=gg(b,c,d,a,blks[i+8],20,1163531501);\n      a=gg(a,b,c,d,blks[i+13],5,-1444681467); d=gg(d,a,b,c,blks[i+2],9,-51403784); c=gg(c,d,a,b,blks[i+7],14,1735328473); b=gg(b,c,d,a,blks[i+12],20,-1926607734);\n      a=hh(a,b,c,d,blks[i+5],4,-378558); d=hh(d,a,b,c,blks[i+8],11,-2022574463); c=hh(c,d,a,b,blks[i+11],16,1839030562); b=hh(b,c,d,a,blks[i+14],23,-35309556);\n      a=hh(a,b,c,d,blks[i+1],4,-1530992060); d=hh(d,a,b,c,blks[i+4],11,1272893353); c=hh(c,d,a,b,blks[i+7],16,-155497632); b=hh(b,c,d,a,blks[i+10],23,-1094730640);\n      a=hh(a,b,c,d,blks[i+13],4,681279174); d=hh(d,a,b,c,blks[i],11,-358537222); c=hh(c,d,a,b,blks[i+3],16,-722521979); b=hh(b,c,d,a,blks[i+6],23,76029189);\n      a=hh(a,b,c,d,blks[i+9],4,-640364487); d=hh(d,a,b,c,blks[i+12],11,-421815835); c=hh(c,d,a,b,blks[i+15],16,530742520); b=hh(b,c,d,a,blks[i+2],23,-995338651);\n      a=ii(a,b,c,d,blks[i],6,-198630844); d=ii(d,a,b,c,blks[i+7],10,1126891415); c=ii(c,d,a,b,blks[i+14],15,-1416354905); b=ii(b,c,d,a,blks[i+5],21,-57434055);\n      a=ii(a,b,c,d,blks[i+12],6,1700485571); d=ii(d,a,b,c,blks[i+3],10,-1894986606); c=ii(c,d,a,b,blks[i+10],15,-1051523); b=ii(b,c,d,a,blks[i+1],21,-2054922799);\n      a=ii(a,b,c,d,blks[i+8],6,1873313359); d=ii(d,a,b,c,blks[i+15],10,-30611744); c=ii(c,d,a,b,blks[i+6],15,-1560198380); b=ii(b,c,d,a,blks[i+13],21,1309151649);\n      a=ii(a,b,c,d,blks[i+4],6,-145523070); d=ii(d,a,b,c,blks[i+11],10,-1120210379); c=ii(c,d,a,b,blks[i+2],15,718787259); b=ii(b,c,d,a,blks[i+9],21,-343485551);\n      a=au(a,oa); b=au(b,ob); c=au(c,oc); d=au(d,od);\n    }\n    function hex(v){ var s=''; for (var i=0;i<4;i++) s += ('0'+((v>>(i*8))&0xFF).toString(16)).slice(-2); return s; }\n    return hex(a)+hex(b)+hex(c)+hex(d);\n  }\n  function sortedObj(o){ var r={}; Object.keys(o||{}).sort().forEach(function(k){ r[k]=o[k]; }); return r; }\n\n  function getStableDeviceId(){\n    try {\n      var k = '_oppo_qr_device_id';\n      var v = localStorage.getItem(k) || '';\n      if (!/^[0-9a-f]{32}$/.test(v)) { v = randHex(16); localStorage.setItem(k, v); }\n      return v;\n    } catch (e) { return randHex(16); }\n  }\n  function makeCtx(){\n    return { key: randChars(16), iv: randChars(16), deviceId: getStableDeviceId(), traceId: traceId(), encKey: '', encIv: '', pubPromise: null };\n  }\n  async function ensureKeys(ctx){\n    if (ctx.encKey && ctx.encIv) return;\n    if (!ctx.pubPromise){\n      var der = b64dec(RSA_PUB);\n      ctx.pubPromise = crypto.subtle.importKey('spki', der, {name:'RSA-OAEP', hash:'SHA-1'}, false, ['encrypt']);\n    }\n    var pub = await ctx.pubPromise;\n    var ek = await crypto.subtle.encrypt({name:'RSA-OAEP'}, pub, enc.encode(ctx.key));\n    var eiv = await crypto.subtle.encrypt({name:'RSA-OAEP'}, pub, enc.encode(ctx.iv));\n    ctx.encKey = b64enc(ek); ctx.encIv = b64enc(eiv);\n  }\n  async function encryptBody(ctx, plain){\n    await ensureKeys(ctx);\n    var k = await crypto.subtle.importKey('raw', enc.encode(ctx.key), {name:'AES-CTR'}, false, ['encrypt']);\n    var ct = await crypto.subtle.encrypt({name:'AES-CTR', counter: enc.encode(ctx.iv), length: 64}, k, enc.encode(plain));\n    return ctx.encKey + '.' + ctx.encIv + '.' + b64enc(ct);\n  }\n  async function decryptResp(ctx, b64){\n    var k = await crypto.subtle.importKey('raw', enc.encode(ctx.key), {name:'AES-CTR'}, false, ['decrypt']);\n    var pt = await crypto.subtle.decrypt({name:'AES-CTR', counter: enc.encode(ctx.iv), length: 64}, k, b64dec(b64));\n    return dec.decode(pt);\n  }\n  async function hmacSign(plain, t){\n    var str = 'requestBody=' + md5hex(plain) + '&requestTime=' + t + '&signAlgorithm=HMAC1_SK' + APPKEY;\n    var k = await crypto.subtle.importKey('raw', enc.encode(SECRET), {name:'HMAC', hash:'SHA-1'}, false, ['sign']);\n    var sig = await crypto.subtle.sign('HMAC', k, enc.encode(str));\n    return b64enc(sig);\n  }\n\n  async function api(ctx, path, data, extraHeaders, opts){\n    var plain = JSON.stringify(data);\n    var t = String(Date.now());\n    var body = await encryptBody(ctx, plain);\n    var headers = {\n      'accept': 'application/json, text/plain, */*',\n      'content-type': 'application/json;charset=UTF-8',\n      'x-web-client-type': 'pc',\n      'x-app-traceid': ctx.traceId || (ctx.traceId = traceId()),\n      'x-timezone': 'GMT+8',\n      'x-requesttime': t,\n      'x-sign-key': APPKEY,\n      'x-biz-appkey': 'TZeSXfQXxrCyjhvARaVrmw',\n      'x-app-fromht': 'true',\n      'x-envelope-version': 'V1',\n      'x-app-deviceid': ctx.deviceId,\n      'x-device-brand': 'HEYTAP',\n      'x-app-overseaclient': 'false',\n      'x-app-acappkey': 'CuGsbe6HdAe6vDBHFew2Di',\n      'x-device-clienttype': 'WEB',\n      'x-sign': await hmacSign(plain, t)\n    };\n    if (extraHeaders) Object.keys(extraHeaders).forEach(function(k){ headers[k.toLowerCase()] = extraHeaders[k]; });\n\n    // Official interceptor order: HMAC sign computed first, then bspWwas.random receives FULL headers and plain data object\n    var eulerMark = '';\n    if (path === '/identity/v1/authn/check' && !(opts && opts.noBsp)) {\n      try {\n        var eh = await bspRandomSafe('POST', sortedObj(data), BASE + path, Object.assign({}, headers));\n        if (eh && typeof eh === 'object') {\n          Object.keys(eh).forEach(function(k){ if (eh[k] !== undefined && eh[k] !== null) headers[k] = String(eh[k]); });\n          eulerMark = eh['x-euler-const'] ? 'ok' : 'partial';\n        } else {\n          eulerMark = 'raw';\n        }\n      } catch (ee) { eulerMark = { _eulerErr: String(ee) }; }\n    }\n\n    var canDirect = (typeof location !== 'undefined' && (location.origin === BASE || location.hostname === 'muc.heytap.com'));\n    var lastErr = null;\n    if (canDirect && !(ctx && ctx._preferBridge)) {\n      var directHeaders = Object.assign({}, headers);\n      try { delete directHeaders['x-app']; } catch (e) {}\n      var directFailed = false;\n      for (var dAttempt = 0; dAttempt < 2; dAttempt++) {\n        var acD = (typeof AbortController !== 'undefined') ? new AbortController() : null;\n        var toD = setTimeout(function(){ try { if (acD) acD.abort(); } catch(e){} }, 10000);\n        try {\n          var dopts = { method:'POST', credentials:'include', cache:'no-store', headers: directHeaders, body: body };\n          if (acD) dopts.signal = acD.signal;\n          var rD = await fetch(BASE + path, dopts);\n          var txtD = await rD.text();\n          if (!txtD && rD.status !== 204) txtD = '';\n          clearTimeout(toD);\n          if (txtD.charAt(0) === '{') {\n            try {\n              var jo = JSON.parse(txtD);\n              if (jo && typeof jo === 'object' && path === '/identity/v1/authn/check') jo._euler = eulerMark;\n              return jo;\n            } catch (pe) {}\n          }\n          if (txtD) {\n            try {\n              var jd = JSON.parse(await decryptResp(ctx, txtD));\n              if (jd && typeof jd === 'object' && path === '/identity/v1/authn/check') jd._euler = eulerMark;\n              return jd;\n            } catch (de) { return { _http: rD.status, _raw: txtD.slice(0, 200) }; }\n          }\n          return { _http: rD.status, _empty: true };\n        } catch (eD) {\n          clearTimeout(toD);\n          lastErr = eD;\n          directFailed = true;\n          if (dAttempt === 0) await new Promise(function(r){ setTimeout(r, 250); });\n        }\n      }\n      if (directFailed) {\n        if (ctx) ctx._preferBridge = true;\n        try { if (window.__oppoLog) window.__oppoLog('QR_direct_failed_use_bridge', String(lastErr && lastErr.message || lastErr).slice(0, 90)); } catch(e){}\n      }\n    }\n\n    var onMuc = (typeof location !== 'undefined' && location.hostname === 'muc.heytap.com');\n    var canBridge = !!window.__oppoPanelFrame || onMuc || (typeof location !== 'undefined' && location.pathname.indexOf('/netease-panel') === 0);\n    var status = 200, txt = '';\n    if (canBridge) {\n      var payload = JSON.stringify({ path:path, headers:headers, body:body });\n      var bj = null;\n      var bridgeBase = (typeof window !== 'undefined' && typeof window.__oppoBridgeBase === 'string' && window.__oppoBridgeBase) ? window.__oppoBridgeBase : 'https://safe.heytap.com/__np_oppo_bridge';\n      if (bridgeBase.charAt(0) !== '/') bridgeBase = 'https://safe.heytap.com/__np_oppo_bridge';\n      var bUrl = bridgeBase + '/qr_api';\n      for (var attempt = 0; attempt < 3 && !bj; attempt++) {\n        var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;\n        var to = setTimeout(function(){ try { if (ac) ac.abort(); } catch(e){} }, 9000);\n        try {\n          var bopts = { method:'POST', cache:'no-store', headers:{'Content-Type':'text/plain'}, body: payload };\n          if (ac) bopts.signal = ac.signal;\n          var br = await fetch(bUrl + '?t=' + Date.now() + '_' + attempt, bopts);\n          var bt = await br.text();\n          var tmp = null;\n          try { tmp = JSON.parse(bt); } catch(e){}\n          if (!tmp) throw new Error('桥接响应异常 HTTP ' + (br.status || '?'));\n          if (tmp.ok !== true) throw new Error(String(tmp.error || 'bridge failed').slice(0, 100));\n          bj = tmp;\n        } catch (fe) {\n          lastErr = fe;\n          if (attempt < 2) await new Promise(function(r){ setTimeout(r, 400); });\n        } finally { clearTimeout(to); }\n      }\n      if (bj) { status = Number(bj.status || 200); txt = String(bj.body || ''); }\n    }\n    if (!txt) {\n      if (lastErr) throw (lastErr instanceof Error ? lastErr : new Error(String(lastErr)));\n      return { _http: status, _empty: true };\n    }\n    if (txt.charAt(0) === '{') { try { return JSON.parse(txt); } catch(e){} }\n    try { return JSON.parse(await decryptResp(ctx, txt)); } catch(e) { return { _http: status, _raw: txt.slice(0,200) }; }\n  }\n\n  var bspPromise = null;\n  function withBspTimeout(p, ms, tag){\n    return Promise.race([\n      Promise.resolve(p),\n      new Promise(function(_, rej){ setTimeout(function(){ rej(new Error(tag || 'bsp_timeout')); }, ms); })\n    ]);\n  }\n  async function ensureBsp(){\n    if (!window.bspWwas || typeof window.bspWwas.random !== 'function'){\n      await withBspTimeout(new Promise(function(res, rej){\n        var s = document.createElement('script');\n        s.src = 'https://id.heytap.com/assets/js/bspWwas.js';\n        s.onload = res; s.onerror = function(){ rej(new Error('bspWwas load failed')); };\n        document.head.appendChild(s);\n      }), 12000, 'bspWwas script timeout');\n    }\n    if (!window.bspWwas) throw new Error('bspWwas missing');\n    if (!bspPromise){\n      bspPromise = withBspTimeout(Promise.resolve().then(function(){ return window.bspWwas.init({}); }), 10000, 'bspWwas init timeout')\n        .then(function(v){ return v; }, function(err){ bspPromise = null; throw err; });\n    }\n    await bspPromise;\n  }\n  async function bspRandomSafe(method, data, url, headers){\n    await ensureBsp();\n    return await withBspTimeout(Promise.resolve().then(function(){ return window.bspWwas.random(method, data, url, headers); }), 12000, 'bspWwas random timeout');\n  }\n  async function eulerFor(path, data, method, headers){\n    try {\n      var res = await bspRandomSafe((method||'POST').toUpperCase(), sortedObj(data), BASE + path, headers || {});\n      if (res && typeof res === 'object') return res;\n      return { _eulerRaw: res };\n    } catch(e) { return { _eulerErr: String(e) }; }\n  }\n\n  async function apiNative(ctx, path, data, hostKey){\n    ctx = ctx || makeCtx();\n    var plain = JSON.stringify(data || {});\n    var directBase = 'https://id-cn.heytap.com';\n    var pkg0 = (data && data.packages && data.packages[0]) ? String(data.packages[0]) : 'com.heytap.htms';\n    async function buildReq(){\n      var t = String(Date.now());\n      var b = await encryptBody(ctx, plain);\n      var sg = await hmacSign(plain, t);\n      if (!ctx.traceId) ctx.traceId = traceId();\n      return {\n        headers: {\n          'accept': 'application/json, text/plain, */*',\n          'content-type': 'application/json;charset=UTF-8',\n          'x-requesttime': t,\n          'x-sign-key': APPKEY,\n          'x-sign': sg,\n          'x-envelope-version': 'V1',\n          'x-app-traceid': ctx.traceId,\n          'x-biz-appkey': 'TZeSXfQXxrCyjhvARaVrmw',\n          'x-app-acappkey': 'CuGsbe6HdAe6vDBHFew2Di',\n          'x-app-deviceid': ctx.deviceId,\n          'x-biz-package': pkg0,\n          'x-biz-version': '2.1.27_efe796d_250819_outgoing_dom',\n          'x-sdk-type': 'open',\n          'x-sdk-version': '2.2.2',\n          'x-protocol-version': '3.0',\n          'x-device-brand': 'HEYTAP',\n          'x-device-clienttype': 'MOBILE'\n        },\n        body: b\n      };\n    }\n    async function parseTxt(txt){\n      var s = String(txt || '').trim();\n      if (!s) return null;\n      try {\n        if (s.charAt(0) === '{') {\n          var j = JSON.parse(s);\n          return (j && typeof j === 'object') ? j : null;\n        }\n        var plainText = await decryptResp(ctx, s);\n        if (typeof plainText === 'string') {\n          var ptTrim = plainText.trim();\n          if (ptTrim.charAt(0) === '{') { var pj = JSON.parse(ptTrim); return (pj && typeof pj === 'object') ? pj : null; }\n        }\n        return null;\n      } catch(e) { return null; }\n    }\n    async function fetchOnce(url, hdrs, bdy, ms, cred){\n      var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;\n      var timer = ctrl ? setTimeout(function(){ try { ctrl.abort(); } catch(e){} }, ms) : null;\n      try {\n        var opts = { method: 'POST', headers: hdrs, body: bdy, cache: 'no-store' };\n        if (cred) opts.credentials = cred;\n        if (ctrl) opts.signal = ctrl.signal;\n        var r = await fetch(url, opts);\n        var txt = await r.text();\n        if (timer) clearTimeout(timer);\n        return { status: r.status, text: txt };\n      } catch(e) {\n        if (timer) clearTimeout(timer);\n        throw e;\n      }\n    }\n    var startApi = Date.now();\n    var lastErr = '';\n    for (var attempt = 0; attempt < 2; attempt++) {\n      if (attempt > 0 && (Date.now() - startApi) > 10000) break;\n      try {\n        var p0 = await buildReq();\n        var r0 = await fetchOnce(directBase + path, p0.headers, p0.body, 8500, 'include');\n        var o0 = await parseTxt(r0.text);\n        if (o0) return o0;\n        lastErr = 'HTTP_' + r0.status + '_non_json';\n      } catch(eD) {\n        lastErr = String(eD && eD.message || eD || 'net_err').slice(0, 80);\n      }\n      if (attempt === 0) await new Promise(function(res){ setTimeout(res, 300); });\n    }\n    if ((Date.now() - startApi) < 13000) {\n      try {\n        var p1 = await buildReq();\n        var bBaseN = 'https://safe.heytap.com/__np_oppo_bridge'; var bUrl = bBaseN + '/qr_api';\n        var rB = await fetchOnce(bUrl, { 'Content-Type': 'text/plain', 'Accept': 'application/json' },\n          JSON.stringify({ path: path, host: 'id-cn', native: true, headers: p1.headers, body: p1.body }), 7000, 'omit');\n        var tmp = null;\n        try { tmp = JSON.parse(rB.text); } catch(e){}\n        if (tmp && tmp.ok && tmp.body) {\n          var oB = await parseTxt(String(tmp.body));\n          if (oB) return oB;\n        }\n        if (!lastErr) lastErr = 'bridge_status_' + (rB && rB.status);\n      } catch(eB) {\n        if (!lastErr) lastErr = String(eB && eB.message || eB || 'bridge_err').slice(0, 80);\n      }\n    }\n    return { code: -1, _netErr: lastErr || 'native_network_unavailable' };\n  }\n  async function generate(ctx){\n    return api(ctx, '/identity/v1/authn/scan-code/generate-qrcode', { appId: 'usercenter-sdk' });\n  }\n  async function checkQr(ctx, qid){\n    return api(ctx, '/identity/v1/authn/scan-code/check-qrcode', { qid: qid });\n  }\n  async function checkAuth(ctx, qid, sceneId, captchaCode){\n    qid = String(qid || '').trim();\n    if (!qid) return { code: -100, error: { message: '二维码凭证为空，请刷新二维码重新扫码' } };\n    var data = { accountId: qid, sceneId: String(sceneId || '99m1eE15MAUPz7pEtMUw'), fromRegisterPage: false, deviceToken: '{}', captchaAppId: '4060aaa7cc8011b8664cb83cf655c3c0' };\n    if (captchaCode) data.captchaCode = String(captchaCode);\n    return api(ctx, '/identity/v1/authn/check', data, { 'x-validation-method': 'scan' }, { noBsp: true });\n  }\n  async function validate(ctx, processToken){\n    return api(ctx, '/identity/v1/authn/validate', { validateParam: {}, processToken: processToken }, { 'x-validation-method': 'scan' });\n  }\n  async function redirectJudge(ctx, processToken, ticket){\n    return api(ctx, '/completion/v1/redirect-judge', { reRegister:false, processToken: processToken, ticket: ticket });\n  }\n  function oppoBizPkg(){\n    var p = '';\n    try { p = String(window.__oppoBizPkg || ''); } catch(e){}\n    return p || 'com.heytap.htms';\n  }\n  function oppoPkgList(packages){\n    var bp = oppoBizPkg() || 'com.heytap.htms';\n    var list = ['com.heytap.htms'];\n    if (bp !== 'com.heytap.htms') list.push(bp);\n    (packages || []).forEach(function(p){ if (p && list.indexOf(p) < 0) list.push(String(p)); });\n    return { pkg: 'com.heytap.htms', list: list };\n  }\n  function oppoNativeHeaders(pkg){\n    var app = { appPackage: pkg, hostPackage: pkg, appVersion: 1, ucPackage: 'com.oplus.account.open.sdk', fromHT: 'true' };\n    return {\n      'x-biz-package': pkg,\n      'x-biz-version': '2.1.27_efe796d_250819_outgoing_dom',\n      'x-sdk-type': 'open',\n      'x-sdk-version': '2.2.2',\n      'x-protocol-version': '3.0',\n      'x-app': JSON.stringify(app)\n    };\n  }\n  function normLoginResp(lr){\n    if (!lr || typeof lr !== 'object') return lr;\n    var out = Object.assign({}, lr);\n    if (lr.data && typeof lr.data === 'object' && !Array.isArray(lr.data)) {\n      var d = lr.data;\n      var keys = ['ssoid', 'accountToken', 'secondaryTokenMap', 'deviceId', 'idToken', 'accessToken', 'refreshToken', 'nick', 'accountName'];\n      for (var i = 0; i < keys.length; i++) { if (!out[keys[i]] && d[keys[i]]) out[keys[i]] = d[keys[i]]; }\n    }\n    var at = {};\n    var cand = out.accountToken || out.account_token;\n    if (typeof cand === 'string') { try { cand = JSON.parse(cand); } catch(e){} }\n    if (cand && typeof cand === 'object') {\n      for (var k in cand) { if (Object.prototype.hasOwnProperty.call(cand, k)) at[k] = cand[k]; }\n    }\n    if (!at.idToken) at.idToken = out.idToken || out.id_token || at.id_token || '';\n    if (!at.accessToken) at.accessToken = out.accessToken || out.access_token || at.access_token || '';\n    if (!at.refreshToken) at.refreshToken = out.refreshToken || out.refresh_token || at.refresh_token || '';\n    if (!at.idToken && at.accessToken) at.idToken = String(at.accessToken);\n    if (at.idToken || at.accessToken || at.refreshToken) out.accountToken = at;\n    if (!out.ssoid && (out.ssoId || out.sso_id)) out.ssoid = String(out.ssoId || out.sso_id);\n    var mergeSecObj = function(base, extra){\n      var dst = {};\n      if (base && typeof base === 'string') { try { base = JSON.parse(base); } catch(e){ base = null; } }\n      if (extra && typeof extra === 'string') { try { extra = JSON.parse(extra); } catch(e){ extra = null; } }\n      if (extra && typeof extra === 'object') { for (var k2 in extra) { if (extra[k2] && typeof extra[k2] === 'string') dst[k2] = extra[k2]; } }\n      if (base && typeof base === 'object') { for (var k1 in base) { if (base[k1] && typeof base[k1] === 'string' && !dst[k1]) dst[k1] = base[k1]; } }\n      return dst;\n    };\n    var secM = mergeSecObj(out.secondaryTokenMap, lr.data && lr.data.secondaryTokenMap);\n    if (Object.keys(secM).length) out.secondaryTokenMap = secM;\n    return out;\n  }\n  async function loginNative(ctx, processToken, ticket, packages, hostKey){\n    var pk = (packages && packages.length) ? packages.slice() : ['com.heytap.htms'];\n    var body = { packages: pk, processToken: processToken, ticket: ticket };\n    var lr = await apiNative(ctx, '/identity/v1/authn/login', body, 'id-cn');\n    return normLoginResp(lr);\n  }\n  async function loginSdk(ctx, processToken, ticket, packages){\n    var gamePkg = '';\n    if (packages && packages.length && packages[0]) gamePkg = String(packages[0]);\n    if (!gamePkg) gamePkg = oppoBizPkg() || 'com.heytap.htms';\n    var cands = [gamePkg];\n    if (gamePkg !== 'com.heytap.htms') cands.push('com.heytap.htms');\n    var lastLr = null;\n    for (var idx = 0; idx < cands.length; idx++) {\n      var pkg = cands[idx];\n      var body = { packages: [pkg], processToken: processToken, ticket: ticket };\n      var lr = null;\n      try {\n        lr = await api(ctx, '/identity/v1/authn/login', body, { 'x-biz-package': pkg }, { noBsp: true });\n      } catch (eL) {\n        lr = { code: -1, _netErr: String(eL && eL.message || eL || 'login_err').slice(0, 90) };\n      }\n      lastLr = lr;\n      var nd = normLoginResp(lr) || {};\n      var at = nd.accountToken || {};\n      var hasTok = !!(at.idToken || at.accessToken || at.refreshToken);\n      var hasSec = !!(nd.secondaryTokenMap && Object.keys(nd.secondaryTokenMap).length);\n      if ((lr && Number(lr.code) === 200) && (hasTok || hasSec)) {\n        return lr;\n      }\n      var cd = (lr && lr.code !== undefined && lr.code !== null) ? Number(lr.code) : -1;\n      if (idx === 0 && cd === 100001 && cands.length > 1) {\n        try { if (window.__oppoLog) window.__oppoLog('QR_login_pkg_retry', pkg + '->' + cands[1] + ' 100001'); } catch(e){}\n        await new Promise(function(r){ setTimeout(r, 300); });\n        continue;\n      }\n      break;\n    }\n    return lastLr || { code: -1, _netErr: 'login_empty_response' };\n  }\n  async function loginWeb(ctx, processToken, ticket){\n    var body = { callback:'', codeChallenge:'', processToken: processToken, ticket: ticket };\n    return api(ctx, '/identity/web/v1/authn/login', body, null);\n  }\n\n  window.__oppoQrClient = {\n    makeCtx: makeCtx, md5hex: md5hex, api: api, generate: generate, checkQr: checkQr,\n    checkAuth: checkAuth, validate: validate, redirectJudge: redirectJudge, loginSdk: loginSdk, loginNative: loginNative, apiNative: apiNative, loginWeb: loginWeb, normLoginResp: normLoginResp,\n    _debug: { encryptBody: encryptBody, decryptResp: decryptResp, hmacSign: hmacSign }\n  };\n})();\n(function(){\n  if (window.__oppoQrUi) return;\n  window.__oppoQrUi = 1;\n  if (window !== window.top && !window.__oppoPanelFrame) return;\n  if (location.pathname.indexOf('/account-external-sdk/login') !== 0 && !window.__oppoPanelFrame) return;\n\n  var C = window.__oppoQrClient;\n  if (!C) return;\n  var __logBuf = [], __logTimer = null;\n  function __flushLogs(){\n    if (__logTimer) { clearTimeout(__logTimer); __logTimer = null; }\n    if (!__logBuf.length || !window.__oppoLog) return;\n    var lines = __logBuf.slice(0, 30); __logBuf = [];\n    var txt = lines.join(' | ').slice(0, 1500);\n    try { window.__oppoLog('QR_flow', txt); } catch(e) {}\n  }\n  function log(m, p){\n    try {\n      if (m === 'qr_poll') return;\n      var s = '';\n      try { s = (typeof p === 'string') ? p : JSON.stringify(p); } catch(e) { s = String(p || ''); }\n      if (m === 'script_ver') { if (window.__oppoLog) window.__oppoLog('QR_' + m, p); return; }\n      __logBuf.push(m + ':' + String(s || '').slice(0, 180));\n      if (__logBuf.length >= 12) { __flushLogs(); return; }\n      if (!__logTimer) __logTimer = setTimeout(__flushLogs, 900);\n    } catch(e) {}\n  }\n  log('script_ver', 'QQ-1328');\n\nwindow.addEventListener('message', function(ev){\n  var d = ev && ev.data && ev.data.__oppoQrDebug;\n  if (!d) return;\n  var text = '';\n  try { text = typeof d.p === 'string' ? d.p : JSON.stringify(d.p); } catch(e) { text = String(d.p); }\n  text = String(text || '');\n  for (var i = 0; i < text.length; i += 180) {\n    log('v_' + d.kind + '_' + Math.floor(i / 180), text.slice(i, i + 180));\n  }\n});\n\n  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }\n  function short(o){ try { var s = typeof o === 'string' ? o : JSON.stringify(o); return (s || '').slice(0, 180); } catch(e){ return String(o); } }\n  function findKey(o, key, depth, seen){\n    depth = depth || 0; seen = seen || [];\n    if (!o || depth > 6 || seen.indexOf(o) >= 0) return '';\n    if (typeof o === 'string') {\n      if (o.charAt(0) === '{' || o.charAt(0) === '[') { try { return findKey(JSON.parse(o), key, depth + 1, seen); } catch(e){} }\n      return '';\n    }\n    if (typeof o !== 'object') return '';\n    seen.push(o);\n    if (typeof o[key] === 'string' && o[key]) return o[key];\n    if (typeof o[key] === 'number' && key === 'processToken') return String(o[key]);\n    for (var k in o) {\n      try { var r = findKey(o[k], key, depth + 1, seen); if (r) return r; } catch(e){}\n    }\n    return '';\n  }\n  function findTicket(o){\n    var t = findKey(o, 'ticket', 0, []);\n    if (t) return t;\n    return findKey(o, 'ticketNo', 0, []);\n  }\n  function findLoginResp(o){\n    var seen = [];\n    function isJwt(v){ return typeof v === 'string' && v.length > 0; }\n    function tokenObj(x){\n      var cand = x.accountToken || x.account_token || x.accountInfoToken || x.tokenInfo || x.tokens;\n      if (typeof cand === 'string') {\n        try { cand = JSON.parse(cand); } catch(e){ return null; }\n      }\n      var idt = '', act = '', rft = '';\n      if (cand && typeof cand === 'object' && !Array.isArray(cand)) {\n        idt = cand.idToken || cand.id_token || cand.idtoken || cand.tokenId || '';\n        act = cand.accessToken || cand.access_token || cand.accesstoken || '';\n        rft = cand.refreshToken || cand.refresh_token || cand.refreshtoken || '';\n      } else if (!cand) {\n        idt = x.idToken || x.id_token || x.idtoken || '';\n        act = x.accessToken || x.access_token || x.accesstoken || '';\n        rft = x.refreshToken || x.refresh_token || x.refreshtoken || '';\n      }\n      if (!idt && isJwt(act)) idt = act;\n      if (isJwt(idt)) { var atBase = (cand && typeof cand === 'object' && !Array.isArray(cand)) ? cand : {}; return Object.assign({}, atBase, { idToken: String(idt), accessToken: String(act || idt), refreshToken: String(rft || '') }); }\n      return null;\n    }\n    function inheritChild(r, from){\n      if (!r || !from) return r;\n      if (!r.ssoid) { if (from.ssoid) r.ssoid = from.ssoid; else if (typeof from.ssoId === 'string') r.ssoid = from.ssoId; else if (typeof from.sso_id === 'string') r.ssoid = from.sso_id; }\n      if (!r.deviceId && from.deviceId) r.deviceId = from.deviceId;\n      if (!r.secondaryTokenMap && from.secondaryTokenMap) r.secondaryTokenMap = from.secondaryTokenMap;\n      return r;\n    }\n    function walk(x, d, parent){\n      if (!x || typeof x !== 'object' || d > 6 || seen.indexOf(x) >= 0) return null;\n      seen.push(x);\n      var at = tokenObj(x);\n      if (at) {\n        var out = Object.assign({}, x, { accountToken: at });\n        return inheritChild(out, parent);\n      }\n      for (var k in x) {\n        try { var r = walk(x[k], d + 1, x); if (r) return inheritChild(r, x); } catch(e){}\n      }\n      return null;\n    }\n    return walk(o, 0, null);\n  }\n  function findSecondaryMap(o){\n    var out = {}, seen = [];\n    function merge(v){\n      if (!v) return;\n      if (typeof v === 'string') { if (v.charAt(0) === '{') { try { v = JSON.parse(v); } catch(e){ return; } } else return; }\n      if (!v || typeof v !== 'object') return;\n      var ks = Object.keys(v);\n      for (var i=0;i<ks.length;i++){ if (typeof v[ks[i]] === 'string' && v[ks[i]] && !out[ks[i]]) out[ks[i]] = v[ks[i]]; }\n    }\n    function walk(x, d){\n      if (!x || typeof x !== 'object' || d > 7 || seen.indexOf(x) >= 0) return;\n      seen.push(x);\n      for (var k in x){\n        try {\n          var v = x[k];\n          if (/secondary.*token.*map/i.test(k)) merge(v);\n          else if (/^com\\.[a-z0-9_.]+$/i.test(k) && typeof v === 'string' && v) { if (!out[k]) out[k] = v; }\n          else if (v && typeof v === 'object') walk(v, d + 1);\n        } catch(e){}\n      }\n    }\n    walk(o, 0);\n    return out;\n  }\n  function el(tag, css, text){\n    var e = document.createElement(tag);\n    if (css) e.style.cssText = css;\n    if (text !== undefined && text !== null) e.textContent = text;\n    return e;\n  }\n\n  var ctx = null, qid = '', timer = null, gen = 0, busy = false, closed = false, finishing = false, qrBornAt = 0, lastQrSt = '', initFirstLogged = false, lastWaitLogSec = 0, non200Count = 0, lastStatusTextAt = 0, wasReconnecting = false;\n  var overlay = null, imgEl = null, statusEl = null, subEl = null, refreshBtn = null, openBtn = null;\n\n  window.__oppoBridgeStatus = function(msg, force){\n    if (force || window.__oppoQrPhase === 'gen') {\n      window.__oppoQrPhase = 'save_fail';\n      if (refreshBtn) refreshBtn.disabled = false;\n      setStatus(msg, '可点击下方「刷新二维码」重试，或点下方「页面登录」用密码登录');\n    }\n  };\n  function setStatus(t, sub){ if (statusEl) statusEl.textContent = t || ''; if (subEl && sub !== undefined) subEl.textContent = sub || ''; }\n  function showOverlay(){ if (overlay) { overlay.style.display = 'flex'; } if (openBtn) openBtn.style.display = 'none'; }\n  function hideOverlay(){ closed = true; clearTimer(); gen++; if (overlay) overlay.style.display = 'none'; if (openBtn) openBtn.style.display = 'block'; if (window.__oppoPanelFrame) { try { window.parent.postMessage({__oppoPanelClose:true},'*'); } catch(e){} } }\n\n  function buildUi(){\n    if (overlay) return;\n    openBtn = el('button', 'position:fixed;top:10px;right:10px;z-index:2147483645;background:#2563eb;color:#fff;border:0;border-radius:999px;padding:8px 14px;font-size:13px;font-weight:600;box-shadow:0 4px 14px rgba(37,99,235,.35);font-family:-apple-system,sans-serif;', '扫码登录');\n    openBtn.onclick = function(){ closed = false; showOverlay(); refreshQr(); };\n    if(!window.__oppoPanelFrame) document.body.appendChild(openBtn);\n\n    overlay = el('div', 'position:fixed;inset:0;z-index:2147483645;background:'+(window.__oppoPanelFrame?'transparent':'rgba(15,23,42,.55)')+';display:none;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;');\n    var card = el('div', 'position:relative;width:100%;max-width:330px;background:#fff;border-radius:22px;padding:20px 18px 16px;box-sizing:border-box;box-shadow:0 18px 50px rgba(0,0,0,.28);text-align:center;font-family:-apple-system,BlinkMacSystemFont,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;');\n    if(window.__oppoPanelFrame){card.style.background='rgba(255,255,255,.82)';card.style.backdropFilter='blur(30px) saturate(1.6)';card.style.webkitBackdropFilter='blur(30px) saturate(1.6)';card.style.border='1px solid rgba(255,255,255,.55)';}\n    var close = el('button', 'position:absolute;top:10px;right:12px;width:28px;height:28px;border:0;border-radius:50%;background:#f1f5f9;color:#64748b;font-size:18px;line-height:28px;padding:0;', '×');\n    close.onclick = hideOverlay;\n    var title = el('div', 'font-size:18px;font-weight:700;color:#0f172a;margin:2px 0 4px;', 'OPPO 扫码登录');\n    subEl = el('div', 'font-size:12px;color:#475569;line-height:1.5;margin-bottom:12px;padding:0 4px;word-break:break-word;max-width:100%;box-sizing:border-box;', 'OPPO「设置-账号」里扫码（勿用微信）');\n    var qrBox = el('div', 'width:256px;height:256px;max-width:100%;margin:0 auto 12px;border-radius:14px;background:#ffffff;border:1px solid #e2e8f0;padding:4px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;overflow:hidden;');\n    imgEl = el('div', 'width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#ffffff;');\n    imgEl.setAttribute('data-qr-holder', '1');\n    qrBox.appendChild(imgEl);\n    statusEl = el('div', 'font-size:13px;color:#1d4ed8;font-weight:600;min-height:20px;line-height:1.5;padding:0 4px;word-break:break-word;max-width:100%;box-sizing:border-box;', '正在生成二维码…');\n    refreshBtn = el('button', 'margin-top:12px;width:100%;height:40px;border:0;border-radius:12px;background:#2563eb;color:#fff;font-size:14px;font-weight:600;', '刷新二维码');\n    refreshBtn.onclick = function(){ closed = false; refreshQr(); };\n    var tip = el('div', 'margin-top:10px;font-size:11px;color:#94a3b8;line-height:1.5;', '请扫屏幕当前这张码（刷新后旧码失效），确认后自动登录');\n    var webLoginBtn = el('button', 'margin-top:10px;width:100%;height:38px;border:1px solid rgba(37,99,235,.28);border-radius:12px;background:rgba(255,255,255,.72);color:#2563eb;font-size:13px;font-weight:600;', '页面登录（账号密码 / 验证码）');\n    webLoginBtn.onclick = function(){ if (window.__oppoWebLoginUrl) { try { location.href = window.__oppoWebLoginUrl; } catch(e) { location.href = window.__oppoWebLoginUrl; } return; } if (window.__oppoPanelFrame) { try { window.parent.postMessage({__oppoPanelWebLogin:true}, '*'); } catch(e){} } };\n    card.appendChild(close);\n    card.appendChild(title);\n    card.appendChild(subEl);\n    card.appendChild(qrBox);\n    card.appendChild(statusEl);\n    card.appendChild(refreshBtn);\n    card.appendChild(tip);\n    if(window.__oppoPanelFrame || window.__oppoWebLoginUrl) card.appendChild(webLoginBtn);\n    var srcBox = el('div', 'margin-top:10px;font-size:10px;color:#94a3b8;line-height:1.5;word-break:break-word;', '参考来源：KKeygen/idv-login（OPPO 参数与签名体系）、Naptila/netease-android · ');\n    var srcLink = el('a', 'color:#64748b;text-decoration:underline;', '查看扫码来源与源码 ↗');\n    srcLink.href = 'https://github.com/Lunaoc123/netease-android/tree/main/references/oppo-vivo-qr/oppo-qr';\n    srcLink.target = '_blank';\n    srcLink.rel = 'noopener noreferrer';\n    srcBox.appendChild(srcLink);\n    card.appendChild(srcBox);\n    overlay.appendChild(card);\n    overlay.addEventListener('click', function(ev){ if (ev.target === overlay) hideOverlay(); });\n    document.body.appendChild(overlay);\n  }\n  function clearTimer(){ if (timer) { clearTimeout(timer); timer = null; } }\n\n  function buildQrSvgHtml(qrObj){\n    var n = qrObj.getModuleCount();\n    var m = 6, cell = 4;\n    var total = (n + m * 2) * cell;\n    var d = [];\n    for (var r = 0; r < n; r++) {\n      for (var c = 0; c < n; c++) {\n        if (qrObj.isDark(r, c)) {\n          var x = (c + m) * cell, y = (r + m) * cell;\n          d.push('M' + x + ' ' + y + 'h' + cell + 'v' + cell + 'h-' + cell + 'z');\n        }\n      }\n    }\n    return '<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 ' + total + ' ' + total + '\" width=\"100%\" height=\"100%\" style=\"width:100%;height:100%;display:block;background:#fff\" shape-rendering=\"crispEdges\">' +\n      '<rect width=\"' + total + '\" height=\"' + total + '\" fill=\"#ffffff\"/>' +\n      '<path d=\"' + d.join('') + '\" fill=\"#000000\" shape-rendering=\"crispEdges\"/></svg>';\n  }\n\n  document.addEventListener('visibilitychange', function(){\n    try {\n      if (document.visibilityState === 'visible' && !closed && !finishing && window.__oppoQrPhase === 'poll' && qid) {\n        clearTimer();\n        poll(gen, 0, 300);\n      }\n    } catch (e) {}\n  });\n\n  async function refreshQr(){\n    clearTimer();\n    var my = ++gen;\n    closed = false;\n    busy = true;\n    finishing = false;\n    qid = '';\n    qrBornAt = 0;\n    lastQrSt = '';\n    initFirstLogged = false;\n    lastWaitLogSec = 0;\n    non200Count = 0;\n    lastStatusTextAt = 0;\n    wasReconnecting = false;\n    if (imgEl) imgEl.innerHTML = '';\n    setStatus('正在生成二维码…', 'OPPO「设置-账号」里扫码（勿用微信）');\n    if (refreshBtn) refreshBtn.disabled = true;\n    ctx = C.makeCtx();\n    window.__oppoQrPhase = 'gen';\n    try {\n      var g = await C.generate(ctx);\n      window.__oppoQrPhase = 'poll';\n      if (my !== gen) return;\n      var d = g && g.data;\n      if (!g || g.code !== 200 || !d || !d.qid) throw new Error('生成二维码失败 ' + short(g));\n      qid = String(d.qid);\n      var qrText = 'https://muc.heytap.com/v3/user-center/scancode-login?isTranslucentBar=false&interruptbackkey=false&nativeType=account://platform.usercenter.com/accountScanLogin&intercept=true&language=&src=usercenter-sdk&qid=' + encodeURIComponent(qid);\n      var drewFallback = false;\n      var drawLocalFallback = function(){\n        if (drewFallback || my !== gen || closed || !imgEl) return;\n        drewFallback = true;\n        try {\n          var qrObj = window.qrcode(0, 'M');\n          qrObj.addData(qrText);\n          qrObj.make();\n          imgEl.innerHTML = buildQrSvgHtml(qrObj);\n          log('qr_local_svg_fallback', 'ok');\n        } catch (qe) {\n          log('qr_local_fail', String(qe && qe.message || qe).slice(0, 90));\n        }\n      };\n      if (d.qrcodeUrl) {\n        imgEl.innerHTML = '';\n        var officialImg = document.createElement('img');\n        officialImg.alt = 'OPPO 登录二维码';\n        officialImg.referrerPolicy = 'no-referrer';\n        officialImg.style.cssText = 'width:100%;height:100%;display:block;background:#fff;object-fit:contain;';\n        officialImg.onerror = function(){ log('qr_img_err', 'fallback_svg'); drawLocalFallback(); };\n        officialImg.onload = function(){\n          if (officialImg.complete && officialImg.naturalWidth === 0) { log('qr_img_zero', 'fallback_svg'); drawLocalFallback(); }\n        };\n        officialImg.src = String(d.qrcodeUrl);\n        imgEl.appendChild(officialImg);\n        setTimeout(function(){\n          if (!drewFallback && officialImg && (!officialImg.complete || officialImg.naturalWidth === 0)) drawLocalFallback();\n        }, 6000);\n      } else {\n        drawLocalFallback();\n      }\n      qrBornAt = Date.now();\n      setStatus('等待 OPPO 手机扫码确认');\n      log('gen_ok', { qid: qid.slice(0, 26), d: String(ctx.deviceId || '').slice(0, 8) });\n      busy = false;\n      if (refreshBtn) refreshBtn.disabled = false;\n      poll(my, 0, 3000);\n    } catch (e) {\n      if (my !== gen) return;\n      busy = false;\n      if (refreshBtn) refreshBtn.disabled = false;\n      window.__oppoQrPhase = 'fail';\n      setStatus('二维码生成失败', String(e && e.message || e).slice(0, 120));\n      log('gen_fail', String(e && e.message || e).slice(0, 120));\n    }\n  }\n\n  function poll(my, fails, delayMs){\n    if (my !== gen || closed) return;\n    timer = setTimeout(async function(){\n      if (my !== gen || closed) return;\n      try {\n        var r = await C.checkQr(ctx, qid);\n        if (my !== gen || closed) return;\n        var st = r && r.data && r.data.qrCodeStatus;\n        if (r && r.code === 200 && st === 'INITIAL') {\n          non200Count = 0;\n          if (wasReconnecting) { wasReconnecting = false; setStatus('等待 OPPO 手机扫码确认', 'OPPO「设置-账号」里扫码（勿用微信）'); }\n          if (!initFirstLogged) { initFirstLogged = true; log('poll_init', 'INITIAL'); }\n          var elapsed = qrBornAt ? Math.floor((Date.now() - qrBornAt) / 1000) : 0;\n          if (elapsed - lastWaitLogSec >= 30) { lastWaitLogSec = elapsed; log('poll_wait', elapsed + 's'); }\n          if (elapsed >= 60 && Date.now() - lastStatusTextAt >= 5000) {\n            lastStatusTextAt = Date.now();\n            setStatus('仍在等待扫码（已等 ' + elapsed + ' 秒）');\n          }\n          timer = null; poll(my, 0, 3000); return;\n        }\n        if (r && r.code === 200 && st === 'SCANNED') {\n          non200Count = 0;\n          setStatus('已扫码，请在手机上确认登录');\n          if (lastQrSt !== 'SCANNED') log('scanned', { name: (r.data && r.data.accountName) || '' });\n          lastQrSt = st;\n          timer = null; poll(my, 0, 2000); return;\n        }\n        if (r && r.code === 200 && st === 'CONFIRMED') {\n          if (finishing) return;\n          finishing = true;\n          setStatus('已确认，正在完成登录…');\n          clearTimer();\n          finishFlow(my).catch(function(e){\n            if (my !== gen) return;\n            finishing = false;\n            window.__oppoQrPhase = 'fail';\n            setStatus('登录失败', String(e && e.message || e).slice(0, 140));\n            log('finish_fail', String(e && e.message || e).slice(0, 150));\n            if (refreshBtn) refreshBtn.disabled = false;\n          });\n          return;\n        }\n        if (st === 'CANCELED_LOGIN' || st === 'CANCELED_AUTHORIZE' || st === 'EXPIRED') {\n          setStatus('二维码已取消/过期，正在刷新…');\n          log('canceled', st);\n          timer = setTimeout(function(){ if (my === gen && !closed) refreshQr(); }, 900);\n          return;\n        }\n        non200Count++;\n        var codeNum = Number(r && r.code);\n        var msg = (r && r.error && r.error.message) ? String(r.error.message) : ((r && r.message) ? String(r.message) : '');\n        if (codeNum === 4052 || non200Count >= 3) {\n          log('check_stop', { code: (r && r.code !== undefined ? r.code : '?'), msg: msg.slice(0, 60) });\n          window.__oppoQrPhase = 'fail';\n          setStatus(codeNum === 4052 ? '账号触发安全提示' : '扫码状态查询失败', (msg || ('返回码 ' + (r && r.code))) .slice(0, 90) + '（可点刷新二维码重试）');\n          if (refreshBtn) refreshBtn.disabled = false;\n          return;\n        }\n        log('check_non200', String(r && r.code) + ':' + msg.slice(0, 40));\n        timer = null; poll(my, non200Count, 3000); return;\n      } catch (e) {\n        fails = (fails || 0) + 1;\n        if (fails === 1 || fails === 3 || fails % 5 === 0) log('poll_err', String(e && e.message || e).slice(0, 80));\n        if (fails < 3) {\n          timer = null; poll(my, fails, 1500);\n        } else {\n          wasReconnecting = true;\n          setStatus('网络波动，正在自动重连…', '保持本页打开，恢复网络后自动继续扫码');\n          timer = null; poll(my, fails, Math.min(8000, 2000 * Math.min(fails, 4)));\n        }\n      }\n    }, (typeof delayMs === 'number' ? delayMs : 3000));\n  }\n\n  function buildWebVerifyUrl(url, token){\n    var scene = window.__oppoCheckScene || '99m1eE15MAUPz7pEtMUw', pt = String(token || ''), region = 'CN', appKey = 'TZeSXfQXxrCyjhvARaVrmw';\n    try {\n      var u = new URL(String(url || ''), location.href);\n      if (!pt) pt = u.searchParams.get('processToken') || '';\n      region = u.searchParams.get('region') || region;\n      scene = u.searchParams.get('sceneId') || scene;\n      appKey = u.searchParams.get('bizAppKey') || appKey;\n    } catch(e){}\n    return 'https://id.heytap.com/identify-engine-web?sceneId=' + encodeURIComponent(scene)\n      + '&bizAppKey=' + encodeURIComponent(appKey) + '&region=' + encodeURIComponent(region || 'CN')\n      + '&processToken=' + encodeURIComponent(pt);\n  }\n\n  function isHybridVerifyUrl(url){\n    return /muc\\.heytap\\.com\\/identify-engine-hybrid/i.test(String(url || ''));\n  }\n\n  function openVerify(url, token){\n    var myGenAtOpen = gen;\n    return new Promise(function(resolve, reject){\n      var webUrl = buildWebVerifyUrl(url, token);\n      var channelLoaded = '[MessageChannelDelegator-name]: identify$$channel_loaded$$';\n      var passPortMsg = '[MessageChannelDelegator-name]: identify$$message_channel_port_passed$$';\n      var wrap = el('div', 'position:fixed;inset:0;z-index:2147483647;background:#fff;display:flex;flex-direction:column;');\n      var bar = el('div', 'height:46px;flex:0 0 46px;background:#1d4ed8;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-size:14px;font-family:-apple-system,sans-serif;');\n      var title = el('span', '', 'OPPO 安全验证');\n      var back = el('button', 'background:rgba(255,255,255,.22);color:#fff;border:0;border-radius:8px;padding:5px 12px;font-size:13px;', '取消');\n      bar.appendChild(title); bar.appendChild(back);\n      var ifr = document.createElement('iframe');\n      ifr.style.cssText = 'flex:1;width:100%;border:0;background:#fff;';\n      var port = null, done = false, timer = null, watchTimer = null;\n      function cleanup(){\n        if (done) return;\n        done = true;\n        if (timer) { clearTimeout(timer); timer = null; }\n        if (watchTimer) { clearInterval(watchTimer); watchTimer = null; }\n        try { window.removeEventListener('message', onWinMsg, false); } catch(e){}\n        try { if (port) port.close(); } catch(e){}\n        port = null;\n        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);\n      }\n      function cancel(msg){\n        if (done) return;\n        cleanup();\n        var er = new Error(msg || '已取消安全验证');\n        er.__cancelled = true;\n        reject(er);\n      }\n      function onSuccessPayload(vd){\n        if (done) return;\n        var out = { type: 'validate_success', ticket: String(vd.ticket || ''), processToken: String(vd.processToken || ''), id: String(vd.id || '') };\n        cleanup();\n        resolve(out);\n      }\n      function onWinMsg(ev){\n        if (done || !ev) return;\n        var d = ev.data;\n        if (ev.origin === 'https://id.heytap.com' && ev.source === ifr.contentWindow && typeof d === 'string' && d.indexOf('identify$$channel_loaded$$') >= 0) {\n          try {\n            if (port) { try { port.close(); } catch(e){} port = null; }\n            var mc = new MessageChannel();\n            port = mc.port1;\n            if (port.start) { try { port.start(); } catch(e){} }\n            port.onmessage = function(pm){\n              if (done) return;\n              var vd = pm && pm.data;\n              if (!vd || typeof vd !== 'object') return;\n              log('v_web_msg', String(vd.type || ''));\n              if (vd.type === 'validate_success') onSuccessPayload(vd);\n              else if (vd.type === 'close') cancel('安全验证已关闭');\n            };\n            ifr.contentWindow.postMessage(passPortMsg, 'https://id.heytap.com', [mc.port2]);\n            log('v_web_channel', 'connected');\n          } catch(e) { log('v_web_channel_err', String(e && e.message || e)); }\n          return;\n        }\n        if (ev.source === ifr.contentWindow && d && typeof d === 'object') {\n          if (d.type === 'validate_success') { onSuccessPayload(d); return; }\n          if (d.type === 'close') { cancel('安全验证已关闭'); return; }\n          if (d.__oppoVerifyResult) {\n            var p = d.__oppoVerifyResult || {};\n            var tk0 = findKey(p, 'ticket', 0, []) || '';\n            onSuccessPayload({ ticket: tk0, processToken: findKey(p, 'processToken', 0, []) || token || '' });\n          }\n        }\n      }\n      window.addEventListener('message', onWinMsg, false);\n      back.onclick = function(){ cancel('已取消安全验证'); };\n      wrap.appendChild(bar); wrap.appendChild(ifr);\n      document.body.appendChild(wrap);\n      log('v_web_open', String(webUrl).slice(0, 140));\n      ifr.src = webUrl;\n      timer = setTimeout(function(){ cancel('安全验证加载超时，请点刷新二维码重试'); }, 90000);\n      watchTimer = setInterval(function(){ if (myGenAtOpen !== gen || closed) cancel('二维码已刷新，验证已取消'); }, 800);\n    });\n  }\n\n  function openSliderCaptcha(appId){\n    var myGenAtOpen = gen;\n    var parentOrigin = 'https://muc.heytap.com';\n    try { if (location.origin && location.origin !== 'null') parentOrigin = location.origin; } catch(e){}\n    return new Promise(function(resolve){\n      var settled = false, timer = null, watchTimer = null, wrap = null;\n      function finish(res){\n        if (settled) return;\n        settled = true;\n        if (timer) clearTimeout(timer);\n        if (watchTimer) clearInterval(watchTimer);\n        try { window.removeEventListener('message', onMsg, false); } catch(e){}\n        try { if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap); } catch(e){}\n        resolve(res || { code: '', reason: '已取消滑块验证' });\n      }\n      function onMsg(ev){\n        try {\n          if (!ev) return;\n          var okOrigin = (ev.origin === 'https://id.heytap.com') || (ev.origin === location.origin);\n          if (!okOrigin) return;\n          var d = ev.data;\n          if (!d || d.__oppoQrCap !== 1) return;\n          if (d.type === 'success' && d.captchaCode) {\n            log('cap_101001_pass', { len: String(d.captchaCode).length });\n            finish({ code: String(d.captchaCode), reason: '' });\n          } else if (d.type === 'cancel') {\n            finish({ code: '', reason: '用户取消了滑动验证' });\n          } else if (d.type === 'error') {\n            finish({ code: '', reason: String(d.message || '验证码加载失败').slice(0, 60) });\n          } else if (d.type === 'status' && d.text) {\n            setStatus('滑块验证中：' + String(d.text).slice(0, 40));\n          }\n        } catch(e){}\n      }\n      window.addEventListener('message', onMsg, false);\n      wrap = el('div', 'position:fixed;inset:0;z-index:2147483647;background:#f8fafc;display:flex;flex-direction:column;font-family:-apple-system,BlinkMacSystemFont,\"PingFang SC\",sans-serif;');\n      var bar = el('div', 'height:48px;flex:0 0 48px;background:#1d4ed8;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 14px;font-size:15px;font-weight:600;');\n      var title = el('span', '', 'OPPO 滑块安全验证');\n      var cancelBtn = el('button', 'background:rgba(255,255,255,.22);color:#fff;border:0;border-radius:8px;padding:6px 14px;font-size:14px;', '取消');\n      cancelBtn.onclick = function(){ finish({ code: '', reason: '用户取消了滑动验证' }); };\n      bar.appendChild(title); bar.appendChild(cancelBtn);\n      var tipBar = el('div', 'flex:0 0 auto;padding:10px 14px;background:#eff6ff;color:#1e40af;font-size:13px;line-height:1.5;border-bottom:1px solid #dbeafe;', 'OPPO 触发了滑动验证码保护，完成滑块后将自动继续登录（无需重新扫码）');\n      var bodyBox = el('div', 'flex:1;width:100%;position:relative;overflow:hidden;background:#f8fafc;');\n      var ifr = document.createElement('iframe');\n      ifr.style.cssText = 'width:100%;height:100%;border:0;background:#f8fafc;';\n      ifr.src = 'https://id.heytap.com/oppo-cap-frame?appId=' + encodeURIComponent(appId || '4060aaa7cc8011b8664cb83cf655c3c0') + '&origin=' + encodeURIComponent(parentOrigin) + '&t=' + Date.now();\n      bodyBox.appendChild(ifr);\n      wrap.appendChild(bar); wrap.appendChild(tipBar); wrap.appendChild(bodyBox);\n      (document.body || document.documentElement).appendChild(wrap);\n      timer = setTimeout(function(){ finish({ code: '', reason: '滑块验证超时' }); }, 120000);\n      watchTimer = setInterval(function(){ if (myGenAtOpen !== gen || closed) finish({ code: '', reason: '二维码已刷新' }); }, 800);\n    });\n  }\n\n  async function finishFlow(my){\n    if (refreshBtn) refreshBtn.disabled = true;\n    setStatus('已确认，正在验证身份…');\n    var qidSnap = String(qid || '').trim();\n    if (!qidSnap) throw new Error('二维码凭证为空，请点击「刷新二维码」重新扫码');\n    var ca = null, pt = '', lastThrown = '', capCancelInfo = '';\n    var sceneId = '99m1eE15MAUPz7pEtMUw';\n    window.__oppoCheckScene = sceneId;\n    var capTries = 0, captchaCodeNext = '', badParamTries = 0, netTries = 0;\n    for (var iterGuard = 0; iterGuard < 8 && !pt; ) {\n      iterGuard++;\n      if (my !== gen || closed) return;\n      if (captchaCodeNext) setStatus('滑块验证已通过，正在继续身份校验…');\n      try {\n        ca = await C.checkAuth(ctx, qidSnap, sceneId, captchaCodeNext || undefined);\n        lastThrown = '';\n      } catch (eC) {\n        lastThrown = String(eC && eC.message || eC || '网络异常').slice(0, 90);\n        ca = { code: -1 };\n      }\n      captchaCodeNext = '';\n      pt = (ca && ca.data && ca.data.processToken) ? String(ca.data.processToken) : (findKey(ca, 'processToken', 0, []) || '');\n      log('check_auth', { g: iterGuard, code: (ca && ca.code), hasPt: !!pt, cap: capTries });\n      if (pt) break;\n      var cc = (ca && ca.code !== undefined && ca.code !== null) ? Number(ca.code) : NaN;\n      if (cc === 101001) {\n        if (capTries >= 2) { lastThrown = '滑块验证后仍触发保护'; break; }\n        capTries++;\n        setStatus('需要完成滑动验证码，请在弹出的窗口中操作…');\n        var capR = null;\n        try { capR = await openSliderCaptcha('4060aaa7cc8011b8664cb83cf655c3c0'); }\n        catch (eCap) { capR = { code: '', reason: String(eCap && eCap.message || '滑块弹窗异常').slice(0, 40) }; }\n        if (my !== gen || closed) return;\n        if (capR && capR.code) {\n          captchaCodeNext = capR.code;\n          continue;\n        }\n        capCancelInfo = String(capR && capR.reason || '滑块验证未完成');\n        lastThrown = capCancelInfo;\n        break;\n      }\n      if (cc === 100001 && badParamTries < 1) {\n        badParamTries++;\n        await sleep(800);\n        continue;\n      }\n      if ((isNaN(cc) || cc === -1 || cc === 100000) && netTries < 2) {\n        netTries++;\n        await sleep(1000);\n        continue;\n      }\n      break;\n    }\n    if (!pt) {\n      var caMsg = (ca && ca.error && ca.error.message) ? String(ca.error.message) : (ca && ca.message ? String(ca.message) : (lastThrown || short(ca)));\n      var cc0 = (ca && ca.code !== undefined && ca.code !== null && ca.code !== -1) ? String(ca.code) : (lastThrown ? '网络异常' : String(ca && ca.code));\n      var tip = '';\n      if (cc0 === '101001') tip = capCancelInfo ? ('（滑块验证未完成：' + capCancelInfo.slice(0, 40) + '。可点「刷新二维码」重试）') : '（滑动验证未通过，请点击「刷新二维码」重新扫码确认）';\n      else if (cc0 === '100001') tip = '（二维码确认态已失效或未被认可，请点击「刷新二维码」重新扫码并在手机弹窗内点确认）';\n      else if (cc0 === '100000') tip = '（OPPO 校验服务繁忙，请点击「刷新二维码」重试）';\n      else if (cc0 === '网络异常' || cc0 === '-1') { cc0 = '网络异常'; tip = '（网络连接失败，请确认抓包开启后点「刷新二维码」重试）'; }\n      throw new Error('身份校验未通过（code=' + cc0 + '）：' + caMsg.slice(0, 80) + tip);\n    }\n    if (my !== gen || closed) return;\n    setStatus('正在获取登录票据…');\n    var v = null;\n    try { v = await C.validate(ctx, pt); } catch (eV) { throw new Error('获取登录票据网络异常：' + String(eV && eV.message || eV).slice(0, 60)); }\n    log('validate_code', v && v.code);\n    var accSt = (v && v.data && v.data.accountStatus) ? String(v.data.accountStatus) : '';\n    if (accSt === 'DENIED' || accSt === 'SELF_FREEZE') throw new Error('该 OPPO 账号当前处于冻结状态，请先在官方渠道解冻后再登录');\n    if (accSt === 'AUDITING') throw new Error('该 OPPO 账号正在审核中，请稍后再试');\n    var ticket = findTicket(v);\n    if (!ticket && v && v.data && v.data.verificationUrl) {\n      if (my !== gen || closed) return;\n      setStatus('需要安全验证，请在下方完成验证…', '完成验证后会自动继续登录');\n      var vr = null;\n      try { vr = await openVerify(v.data.verificationUrl, pt); }\n      catch (eO) { throw new Error(String(eO && eO.message || '安全验证未完成')); }\n      if (my !== gen || closed) return;\n      log('verify_done', { type: String(vr && vr.type || ''), hasTicket: !!(vr && vr.ticket) });\n      if (vr && vr.processToken) pt = String(vr.processToken);\n      ticket = (vr && vr.ticket) || findTicket(vr) || findKey(vr, 'ticket', 0, []);\n      if (!ticket) {\n        try {\n          var v2 = await C.validate(ctx, pt);\n          log('validate2_code', v2 && v2.code);\n          ticket = findTicket(v2);\n        } catch (eV2) {}\n      }\n      if (!ticket) throw new Error('验证完成但未返回登录票据，请点「刷新二维码」重试');\n    }\n    if (!ticket) {\n      var vMsg = (v && v.error && v.error.message) ? String(v.error.message) : (v && v.message ? String(v.message) : short(v));\n      var vCode = (v && v.code !== undefined) ? v.code : '?';\n      throw new Error('登录票据获取失败（code=' + vCode + '）：' + vMsg.slice(0, 80));\n    }\n    var rj = null;\n    try { rj = await C.redirectJudge(ctx, pt, ticket); } catch (eR) { rj = { code: -1 }; }\n    log('redirect', rj && rj.code);\n    if (rj && rj.data && rj.data.loginInterceptGuide) throw new Error('该账号需要额外的迁移/登录引导，请先完成官方引导后再扫码');\n    setStatus('正在获取游戏登录凭证…');\n    window.__oppoQrPhase = 'login';\n    var lr = null;\n    try { lr = await C.loginSdk(ctx, pt, ticket); } catch (eLs) { lr = { code: -1, _netErr: String(eLs && eLs.message || eLs).slice(0, 60) }; }\n    log('loginSdk_result', { code: (lr && lr.code), keys: (lr && lr.data && typeof lr.data === 'object') ? Object.keys(lr.data).slice(0, 8).join(',') : typeof (lr && lr.data) });\n    var resp = findLoginResp(lr);\n    if (!resp || !(resp.accountToken && (resp.accountToken.idToken || resp.accountToken.accessToken || resp.accountToken.refreshToken))) {\n      var nd2 = (typeof C.normLoginResp === 'function') ? C.normLoginResp((lr && lr.data && typeof lr.data === 'object') ? Object.assign({}, lr, { data: lr.data }) : lr) : null;\n      if (nd2 && (nd2.accountToken || nd2.secondaryTokenMap)) resp = nd2;\n    }\n    if (!resp) {\n      var ldW = (lr && lr.data && typeof lr.data === 'object') ? lr.data : {};\n      var ssoW = findKey(lr, 'ssoid', 0, []);\n      resp = Object.assign({}, ldW);\n      if (ssoW && !resp.ssoid) resp.ssoid = ssoW;\n      var secW2 = findSecondaryMap(lr);\n      if (secW2 && Object.keys(secW2).length) resp.secondaryTokenMap = secW2;\n      var atW = findKey(lr, 'accountToken', 0, []);\n      if (atW && !resp.accountToken) resp.accountToken = atW;\n    }\n    if (resp) {\n      if (!resp.ssoid) { var sso = findKey(lr, 'ssoid', 0, []); if (sso) resp.ssoid = String(sso); }\n      if (!resp.secondaryTokenMap || !Object.keys(resp.secondaryTokenMap).length) {\n        var secMap = findSecondaryMap(lr);\n        if (secMap && Object.keys(secMap).length) resp.secondaryTokenMap = secMap;\n      }\n      if (!resp.deviceId) {\n        var dvid = findKey(lr, 'deviceId', 0, []);\n        if (dvid) resp.deviceId = dvid;\n      }\n    }\n    var hasAt = !!(resp && resp.accountToken && (resp.accountToken.idToken || resp.accountToken.accessToken || resp.accountToken.refreshToken));\n    var hasSecTok = !!(resp && resp.secondaryTokenMap && Object.keys(resp.secondaryTokenMap).length);\n    if (!hasAt && !hasSecTok) {\n      var lCode = (lr && lr.code !== undefined && lr.code !== null && lr.code !== -1) ? String(lr.code) : '网络异常';\n      var lMsg = (lr && lr.error && lr.error.message) ? String(lr.error.message) : (lr && lr.message ? String(lr.message) : (lr && lr._netErr ? String(lr._netErr) : short(lr)));\n      throw new Error('登录换票未返回凭证（code=' + lCode + '）：' + lMsg.slice(0, 80) + '；请点「刷新二维码」重新扫码确认');\n    }\n    if (!resp.accountToken) resp.accountToken = { idToken: '', accessToken: '', refreshToken: '' };\n    log('login_ok', { ssoid: String(resp.ssoid || '').slice(0, 12), hasIdToken: !!(resp.accountToken.idToken || resp.accountToken.accessToken), hasRefresh: !!resp.accountToken.refreshToken, hasSecTok: hasSecTok });\n    setStatus('正在保存 OPPO 登录凭证…');\n    window.__oppoQrPhase = 'save';\n    if (typeof window.__oppoFinishLogin === 'function') {\n      var saveRes = await window.__oppoFinishLogin(resp);\n      if (!saveRes || !saveRes.ok) throw new Error(String((saveRes && saveRes.error) || '登录凭证保存失败'));\n    } else {\n      throw new Error('保存入口不可用');\n    }\n  }\n\n  function boot(){\n    if (!document.body) { setTimeout(boot, 200); return; }\n    buildUi();\n    var autoOpen = location.pathname.indexOf('/account-external-sdk/login') === 0 || location.pathname.indexOf('/oppo-login') !== -1 || !!window.__oppoPanelFrame;\n    if (autoOpen) setTimeout(function(){ if (!closed) { showOverlay(); refreshQr(); } }, window.__oppoPanelFrame ? 0 : 600);\n  }\n  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);\n  else boot();\n})();";

    function oppoBuildQrInjectScript(dev, gameId) {
        const oc = CHANNEL_COMMON.oppo;
        const spoofJs = isPlainObject(dev && dev.spoof) ? dev.spoof : null;
        const jsModel = spoofJs ? spoofJs.model : "MI";
        const jsUa = spoofJs ? spoofJs.ua : oc.webviewUa;
        const jsRom = spoofJs ? spoofJs.romVersion : "V417IR release-keys";
        const ok = (data) => ({ code: 0, msg: "success!", data });
        let oppoBizPkg = String(oc.pkgHost || "com.heytap.htms");
        try { const _gcfg = getChannelCfg(gameId, "oppo"); if (_gcfg && _gcfg.package_name) oppoBizPkg = String(_gcfg.package_name); } catch (_) {}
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
                model: jsModel,
                openId: dev.guid,
                packagename: oc.pkgHost,
                payApkVersionCode: 0,
                romBuildDisplay: jsRom,
                timeZone: "Asia/Shanghai",
            }),
            "account.getCurrentDomain": ok({ domain: oc.openAccountBase }),
            "vip.reportWebLog": ok({}),
            "vip.setClientTitle": ok({}),
            "accountExternalSdk.getSupportThirdLoginTypes": ok({ loginTypes: "[]" }),
            "accountExternalSdk.isOpLogin": { code: 5999, msg: "handleJsApi failed! exception", data: {} },
            "account.getClientHeader": { code: 1, msg: "unsupported operation!", data: {} },
            "vip.setTitle": ok({}),
            "vip.setPageConfig": ok({}),
            "vip.operateVisitNode": ok({}),
            "vip.getVisitSessionInfo": ok({}),
            "vip.statisticsDCS": ok({}),
            "account.get_duid": ok({ "X-Client-DUID": dev.guid, duid: dev.guid }),
            "account.get_diuid": ok({ "X-Client-DUID": dev.guid, diuid: dev.guid, duid: dev.guid }),
            "account.get_ouid": ok({ "X-Client-OUID": "" }),
            "account.getPackageBizk": ok({ bizk: oc.bizk }),
            "account.get_sim_info": ok(""),
            "account.scanSecurityResult": ok({}),
            "account.updateDomainByRegion": ok({ domain: oc.openAccountBase }),
            "account.getEnvInfo": ok({ envInfo: JSON.stringify({ appId: oc.appId, deviceId: dev.deviceId, envParam: "", pkgName: oc.pkgAccountSdk, pkgNameSign: oc.pkgNameSign }) }),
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
            "if(window.__npOppoQrBridge1327)return;window.__npOppoQrBridge1327=1;window.__neteaseOppoBridge=1;" +
            "window.__oppoBizPkg=" + safeJson(oppoBizPkg) + ";" + "var UA=" + safeJson(jsUa) + ";" +
            "try{Object.defineProperty(Navigator.prototype,'userAgent',{get:function(){return UA;},configurable:true});}catch(e){try{Object.defineProperty(navigator,'userAgent',{get:function(){return UA;},configurable:true});}catch(e2){}}" +
            "var RES=" + safeJson(methodResults) + ";" +
            "var PANEL=" + safeJson(PANEL_BASE + "?game=" + encodeURIComponent(gameId)) + ";" +
            "var isTop=(window===window.top)||!!window.__oppoPanelFrame;" + "var OBRIDGE=" + safeJson(PANEL_BASE + '/oppo_bridge') + ";" +
            "var obsCb=null,execCb=null,execBiz='',submitting=false,ov=null,ovFrame=null,ovPort=null;" +
            "function sendCb(cb,obj){if(cb===undefined||cb===null||cb===''||cb==='null'||cb==='undefined')return;var s=JSON.stringify(obj);setTimeout(function(){try{if(window.HeytapJsApi&&typeof window.HeytapJsApi.callback==='function')window.HeytapJsApi.callback(String(cb),s);}catch(e){}},0);}" +
            "function toast(msg){if(!msg)return;try{var olds=document.querySelectorAll('[data-oppo-tst]');for(var oi=0;oi<olds.length;oi++){if(olds[oi].parentNode)olds[oi].parentNode.removeChild(olds[oi]);}var d=document.createElement('div');d.setAttribute('data-oppo-tst','1');d.textContent=msg;d.style.cssText='position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#111827;color:#fff;padding:8px 14px;border-radius:999px;font-size:13px;z-index:2147483647;max-width:85vw;text-align:center;max-height:40vh;overflow:hidden;';document.body.appendChild(d);if(window.__oppoTstT)clearTimeout(window.__oppoTstT);window.__oppoTstT=setTimeout(function(){window.__oppoTstT=null;if(d.parentNode)d.parentNode.removeChild(d);},3000);}catch(e){}}" +
            "function closeOv(doRefresh){if(ovPort){try{ovPort.close();}catch(e){}ovPort=null;}ovFrame=null;if(ov&&ov.parentNode)ov.parentNode.removeChild(ov);ov=null;if(doRefresh){try{if(typeof window.onRefresh==='function')window.onRefresh();}catch(e){}}}" +
            "function cancelOv(){if(obsCb){var c=obsCb;obsCb=null;sendCb(c,{code:0,msg:'success!',data:{}});closeOv(false);}else if(execCb){var ec=execCb;execCb=null;execBiz='';sendCb(ec,{code:5999,msg:'已取消安全校验',data:{}});closeOv(true);}else{closeOv(true);}}function webVerifySuccess(vd){var tk=String((vd&&vd.ticket)||'');var pt=String((vd&&vd.processToken)||'');var vid=String((vd&&vd.id)||'');if(execCb){var ec=execCb,eb=execBiz;execCb=null;execBiz='';sendCb(ec,{code:0,msg:'success!',data:{businessId:eb,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk}});closeOv(true);return true;}if(obsCb){var c=obsCb;obsCb=null;sendCb(c,{code:0,msg:'success!',data:{code:200,data:{ticket:tk,processToken:pt,id:vid}}});closeOv(false);return true;}closeOv(false);return false;}function openOv(url,title){try{oppoLog('openOv',{url:url,title:title});}catch(e){}closeOv(false);var w=document.createElement('div');w.style.cssText='position:fixed;inset:0;z-index:2147483646;background:#fff;display:flex;flex-direction:column;';" +
            "var bar=document.createElement('div');bar.style.cssText='height:44px;background:#1d4ed8;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-size:14px;font-family:-apple-system,sans-serif;';" +
            "var sp=document.createElement('span');sp.textContent=title||'OPPO 安全校验';" +
            "var bt=document.createElement('button');bt.textContent='返回';bt.style.cssText='background:rgba(255,255,255,.2);color:#fff;border:0;border-radius:6px;padding:5px 10px;font-size:13px;';" +
            "bt.onclick=function(){cancelOv();};" +
            "var fr=document.createElement('iframe');fr.src=url;fr.style.cssText='flex:1;width:100%;border:0;';ovFrame=fr;" +
            "bar.appendChild(sp);bar.appendChild(bt);w.appendChild(bar);w.appendChild(fr);document.body.appendChild(w);ov=w;}" +
            "function finishLogin(loginResp){if(submitting){return Promise.resolve({ok:false,error:'正在保存中，请勿重复提交'});}submitting=true;toast('正在保存 OPPO 账号与角色...');return new Promise(function(resolve){var done=false;function failSave(msg){submitting=false;try{if(window.__oppoBridgeStatus)window.__oppoBridgeStatus(msg,true);}catch(x){}toast('登录保存失败，详情见下方提示');resolve({ok:false,error:msg});}var ft=setTimeout(function(){if(done)return;done=true;failSave('OPPO 登录保存超时（27秒未完成），请点击刷新二维码重试');},27000);fetch(OBRIDGE+'/complete',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({loginResp:loginResp,gameId:" +
            JSON.stringify(String(gameId || "")) +
            "})}).then(function(r){return r.text();}).then(function(t){if(done)return;done=true;clearTimeout(ft);var d=null;try{d=JSON.parse(t);}catch(x){}if(d&&d.ok){toast('OPPO 登录成功');if(window.__oppoPanelFrame){try{window.parent.postMessage({__oppoPanelDone:true,ok:true,redirectUrl:d.redirectUrl||PANEL},'*');}catch(e){}resolve({ok:true});return;}location.replace(d.redirectUrl||PANEL);resolve({ok:true});}else{failSave('OPPO 登录保存失败：'+((d&&d.error)||('HTTP 响应异常 '+t.slice(0,60))));}}).catch(function(e){if(done)return;done=true;clearTimeout(ft);failSave('保存请求异常：'+(e&&e.message||e));});});}" +
            "if(isTop){window.addEventListener('message',function(ev){var d=ev&&ev.data;if(typeof d==='string'&&d.indexOf('$$channel_loaded$$')>=0){if(!ovFrame||!ev.source||ev.source!==ovFrame.contentWindow)return;var origin='https://id.heytap.com';try{origin=new URL(ovFrame.src,location.href).origin;}catch(e){}if(ovPort){try{ovPort.close();}catch(e){}ovPort=null;}var mc=new MessageChannel();ovPort=mc.port1;ovPort.onmessage=function(pm){var vd=pm&&pm.data;if(!vd||typeof vd!=='object')return;if(vd.type==='validate_success'){webVerifySuccess(vd);}else if(vd.type==='close'){cancelOv();}};try{ev.source.postMessage('[MessageChannelDelegator-name]: identify$$message_channel_port_passed$$',origin,[mc.port2]);}catch(e){}return;}if(!d||typeof d!=='object')return;if(d.__oppoVerifyCancel){cancelOv();return;}if(!d.__oppoPopupFinish&&!d.__oppoSecondDone&&!d.__oppoVerifyResult)return;var p=(d.__oppoVerifyResult&&typeof d.__oppoVerifyResult==='object')?d.__oppoVerifyResult:(d.param||{});function deepTicket(o,d,seen){if(!o||d>5)return '';if(typeof o==='string'){return (o.length>=8&&o.length<600&&o.indexOf(' ')<0&&o.indexOf(String.fromCharCode(10))<0)?o:'';}if(typeof o!=='object')return '';seen=seen||[];if(seen.indexOf(o)>=0)return '';seen.push(o);for(var k in o){try{if(/ticket/i.test(k)&&typeof o[k]==='string'&&o[k])return o[k];var r=deepTicket(o[k],d+1,seen);if(r)return r;}catch(e){}}return '';}if(d.__oppoSecondDone){var tk2=deepTicket(p,0)||'';if(execCb){var ec0=execCb,eb0=execBiz;execCb=null;execBiz='';sendCb(ec0,{code:0,msg:'success!',data:{businessId:eb0,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk2}});}closeOv(true);return;}if(obsCb){var c=obsCb;obsCb=null;sendCb(c,{code:0,msg:'success!',data:p});closeOv(false);return;}var tk=(p&&p.data&&p.data.ticket)||(p&&p.ticket)||deepTicket(p,0)||'';if(execCb&&(tk||String(p.code)==='200'||String(p.code)==='0')){var ec=execCb,eb=execBiz;execCb=null;execBiz='';sendCb(ec,{code:0,msg:'success!',data:{businessId:eb,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk}});closeOv(true);return;}var op=p&&p.data&&p.data.operate;if(op&&op.operateType==='loginVerify'&&op.operateSuccess&&p.data&&p.data.needResult){closeOv(true);return;}if(execCb){var ec2=execCb,eb2=execBiz;execCb=null;execBiz='';sendCb(ec2,{code:0,msg:'success!',data:{businessId:eb2,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk}});closeOv(true);return;}});}" +
            "function oppoLog(method,p){try{var s;try{s=JSON.stringify(p);}catch(e){s=String(p);}if(s&&s.length>1600)s=s.slice(0,1600)+'…';fetch(OBRIDGE+'/log',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({m:String(method||''),p:s||''})});}catch(e){}}" +
            "function findResp(p){try{var cs=[p&&p.loginResp,p&&p.data&&p.data.loginResp,p&&p.data,p&&p.result,p&&p.response,p];for(var i=0;i<cs.length;i++){var c=cs[i];if(c&&typeof c==='object'&&c.accountToken){var at=c.accountToken;if(typeof at==='string'){try{at=JSON.parse(at);}catch(e){at=null;}}if(at&&(at.idToken||at.accessToken)){c.accountToken=at;return c;}}}var seen=[];function walk(o,d){if(!o||typeof o!=='object'||d>4||seen.indexOf(o)>=0)return null;seen.push(o);var at=o.accountToken;if(at){if(typeof at==='string'){try{at=JSON.parse(at);}catch(e){at=null;}}if(at&&(at.idToken||at.accessToken)){o.accountToken=at;return o;}}for(var k in o){try{var r=walk(o[k],d+1);if(r)return r;}catch(e){}}return null;}return walk(p,0);}catch(e){return null;}}" +
            "window.__oppoFinishLogin=finishLogin;window.__oppoLog=oppoLog;window.HeytapNativeApi={getNavBarType:function(){return 0;},invoke:function(method,paramStr,cb){" +
            "var p={};try{if(typeof paramStr==='string'&&paramStr)p=JSON.parse(paramStr);else if(paramStr&&typeof paramStr==='object')p=paramStr;}catch(e){}" +
            "oppoLog(method,p);" +
            "if(method==='vip.makeToast'){toast(p.content||'');sendCb(cb,{code:0,msg:'success!',data:{}});return true;}" +
            "if(method==='vip.openAndObserveWebview'){if(!p.content){sendCb(cb,{code:5999,msg:'content is empty',data:{}});return true;}obsCb=cb;openOv(p.content,'OPPO 验证');return true;}" +
            "if(method==='account.CallMethodExecutor'){execCb=cb;execBiz=String(p.businessId||'');function failAuth(msg){if(execCb){var ec=execCb,eb=execBiz;execCb=null;execBiz='';sendCb(ec,{code:5999,msg:String(msg||'安全校验初始化失败'),data:{}});}toast(String(msg||'安全校验初始化失败'));}toast('正在拉起安全校验...');(function tryAuth(n){fetch(OBRIDGE+'/auth_verify',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(p)}).then(function(r){return r.json();}).then(function(d){if(d&&d.ok&&d.verifyUrl){openOv(d.verifyUrl,'OPPO 安全校验');}else{failAuth((d&&d.error)||'安全校验初始化失败');}}).catch(function(e){if(n<3){oppoLog('AUTH_RETRY',{n:n,e:String(e)});setTimeout(function(){tryAuth(n+1);},500);}else{oppoLog('AUTH_FAIL',{e:String(e)});failAuth('安全校验异常：'+e);}});})(1);return true;}" +
            "if(method==='account.closeWebContainerPullLogin'){if(isTop){var tk3=deepTicket(p,0)||'';if(execCb){var ec3=execCb,eb3=execBiz;execCb=null;execBiz='';sendCb(ec3,{code:0,msg:'success!',data:{businessId:eb3,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk3}});}sendCb(cb,{code:0,msg:'success!',data:{}});closeOv(true);}else{try{window.top.postMessage({__oppoSecondDone:true,param:p},'*');}catch(e){}sendCb(cb,{code:0,msg:'success!',data:{}});}return true;}" +
            "if(method==='vip.onFinish'&&!isTop){try{window.top.postMessage({__oppoPopupFinish:true,param:p},'*');}catch(e){}return true;}" +
            "if((method==='vip.onFinish'||method==='accountExternalSdk.setToken')&&isTop){var lr=findResp(p);if(lr){finishLogin(lr);}else{oppoLog('NO_TOKEN_'+(p&&p.loginResp?'loginResp':'p'),p);}sendCb(cb,{code:0,msg:'success!',data:{}});return true;}" +
            "sendCb(cb,RES[method]||{code:-1,msg:'unknown method',data:{}});return true;}};" +
            "})();";
    }

    async function handleOppoQrBridge(state, gid, subPath, body) {
        try {
            body = isPlainObject(body) ? body : {};
            if (subPath === "/qr_api") {
                const pathStr = String(body.path || "");
                if (!/^\/(?:identity|completion)\//.test(pathStr)) return { ok: false, error: "bad_path" };
                const fwdHeaders = Object.assign({}, isPlainObject(body.headers) ? body.headers : {});
                if (!findHeaderKey(fwdHeaders, "User-Agent")) fwdHeaders["User-Agent"] = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
                if (!findHeaderKey(fwdHeaders, "Origin")) fwdHeaders["Origin"] = "https://id.heytap.com";
                if (!findHeaderKey(fwdHeaders, "Referer")) fwdHeaders["Referer"] = "https://id.heytap.com/v3/auth/login";
                const jarState = isPlainObject(state.oppoQrCookieJar) && (Date.now() - Number(state.oppoQrCookieJar.at || 0) < 600000) ? state.oppoQrCookieJar.map : null;
                if (isPlainObject(jarState)) {
                    const ckParts = Object.keys(jarState).filter((ck) => jarState[ck]).map((ck) => ck + "=" + jarState[ck]);
                    if (ckParts.length && !findHeaderKey(fwdHeaders, "Cookie")) fwdHeaders["Cookie"] = ckParts.join("; ");
                }
                try {
                    let th = "", dv = "";
                    for (const hk of Object.keys(fwdHeaders)) {
                        const lk = hk.toLowerCase();
                        if (lk === "x-app-traceid") th = String(fwdHeaders[hk] || "");
                        else if (lk === "x-app-deviceid") dv = String(fwdHeaders[hk] || "");
                    }
                    if (th || dv) { state.oppoQrCtx = { traceId: th, deviceId: dv, at: Date.now() }; saveState(state); }
                } catch (_) {}
                let out2 = null, err2 = null;
                try {
                    out2 = await Promise.race([
                        fetchDirect("https://id-cn.heytap.com" + pathStr, "POST", fwdHeaders, String(body.body || "")),
                        new Promise((_, rej) => setTimeout(() => rej(new Error("upstream_timeout")), 7600)),
                    ]);
                } catch (e1) { err2 = e1; }
                if (!out2) return { ok: false, error: formatErr(err2 || "upstream_empty") };
                try {
                    const hdrsOut = out2.headers || {};
                    let setCk = null;
                    for (const hk of Object.keys(hdrsOut)) { if (hk.toLowerCase() === "set-cookie") { setCk = hdrsOut[hk]; break; } }
                    if (setCk) {
                        const arrCk = Array.isArray(setCk) ? setCk : [setCk];
                        const prevMap = (isPlainObject(state.oppoQrCookieJar) && (Date.now() - Number(state.oppoQrCookieJar.at || 0) < 600000) && isPlainObject(state.oppoQrCookieJar.map)) ? state.oppoQrCookieJar.map : {};
                        const jarMap = Object.assign({}, prevMap);
                        for (const line of arrCk) {
                            const pair = String(line || "").split(";")[0];
                            const eq = pair.indexOf("=");
                            if (eq > 0) {
                                const k = pair.slice(0, eq).trim();
                                const v = pair.slice(eq + 1).trim();
                                if (k) jarMap[k] = v;
                            }
                        }
                        state.oppoQrCookieJar = { map: jarMap, at: Date.now() };
                        saveState(state);
                    }
                } catch (_) {}
                return { ok: true, status: out2.statusCode, body: out2.body };
            }
            if (subPath === "/auth_verify") {
                const dev = ensureOppoDevice(state, gid, "");
                const verifyUrl = await oppoBuildVerifyUrl(dev, body);
                return { ok: true, verifyUrl };
            }
            if (subPath === "/complete") {
                const targetGid = (typeof body.gameId === "string" && getGame(body.gameId)) ? resolveGameId(body.gameId) : gid;
                let lrQ = body.loginResp || body;
                if (typeof lrQ === "string") { try { const pj = JSON.parse(lrQ); if (isPlainObject(pj)) lrQ = pj; } catch (_) {} }
                if (isPlainObject(lrQ)) {
                    lrQ = Object.assign({}, lrQ);
                    let atQ = isPlainObject(lrQ.accountToken) ? Object.assign({}, lrQ.accountToken) : null;
                    if (!atQ && typeof lrQ.accountToken === "string") { try { const pj = JSON.parse(lrQ.accountToken); if (isPlainObject(pj)) atQ = pj; } catch (_) {} }
                    if (atQ) { if (!atQ.idToken && atQ.accessToken) atQ.idToken = String(atQ.accessToken); lrQ.accountToken = atQ; }
                }
                const res = await Promise.race([
                    completeOppoWebLogin(state, targetGid, lrQ),
                    new Promise((_, rej) => setTimeout(() => rej(new Error("OPPO 登录保存超时（24秒），请点刷新二维码重试或改用页面登录")), 24000)),
                ]);
                return res;
            }
            if (subPath === "/log") {
                try {
                    const arr = Array.isArray(state.oppoLog) ? state.oppoLog : [];
                    arr.push({ t: Date.now(), m: String(body.m || ""), p: String(body.p || "").slice(0, 1600) });
                    state.oppoLog = arr.slice(-48);
                    saveState(state);
                } catch (_) {}
                return { ok: true };
            }
            return { ok: false, error: "not_found" };
        } catch (err) {
            return { ok: false, error: formatErr(err) };
        }
    }

function buildOppoQrLoginHtml(dev, gameId) {
    const safeJson = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    const webLoginUrl = PANEL_BASE + "/start/oppo?game=" + encodeURIComponent(gameId) + "&web=1";
    const backUrl = PANEL_BASE + "?game=" + encodeURIComponent(gameId);
    const panelBridge = PANEL_BASE + "/oppo_bridge";
    const qrInline = OPPO_QR_PAGE_JS.replace(/<\/script/gi, "<\\/script");
    const injectInline = oppoBuildQrInjectScript(dev, gameId).replace(/<\/script/gi, "<\\/script");
    const hostGlue = "(function(){var BACK=" + safeJson(backUrl) + ";window.addEventListener('message',function(ev){try{var d=ev&&ev.data;if(!d||typeof d!=='object')return;if(d.__oppoPanelDone){location.replace(d.redirectUrl||BACK);return;}if(d.__oppoPanelClose){location.replace(BACK);return;}if(d.__oppoPanelWebLogin){location.href=" + safeJson(webLoginUrl) + ";return;}}catch(e){}});})();";
    return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">' +
        '<title>OPPO 扫码登录</title>' +
        '<style>html,body{margin:0;padding:0;width:100%;height:100%;background:linear-gradient(180deg,#e6eefc 0%,#f8fafc 100%)!important;color:#334155;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;}</style>' +
        '</head><body>' +
        '<script>window.__oppoPanelFrame=true;window.__oppoPanelBridge=' + safeJson(panelBridge) + ';window.__oppoBridgeBase=' + safeJson(PANEL_PATH + "/oppo_bridge") + ';window.__oppoWebLoginUrl=' + safeJson(webLoginUrl) + ';</script>' +
        '<script>' + injectInline + '</script>' +
        '<script>' + hostGlue + '</script>' +
        '<script>' + qrInline + '</script>' +
        '</body></html>';
}

    function extractMpayBridgeUuid(request, url) {
        const uq = getUrlQueryParam(url, "uuid") || getUrlQueryParam(url, "qr_uuid") || getUrlQueryParam(url, "qrcode_uuid");
        if (uq) return uq;
        const bodyStr = typeof (request && request.body) === "string" ? request.body : "";
        if (bodyStr) {
            try {
                const bj = JSON.parse(bodyStr);
                if (isPlainObject(bj)) {
                    const ju = bj.uuid || bj.qr_uuid || bj.qrcode_uuid;
                    if (ju) return String(ju);
                }
            } catch (_) {}
            try {
                const bf = parseQuery(bodyStr);
                if (isPlainObject(bf) && (bf.uuid || bf.qr_uuid || bf.qrcode_uuid)) {
                    return String(bf.uuid || bf.qr_uuid || bf.qrcode_uuid);
                }
            } catch (_) {}
        }
        return "";
    }

    function getActiveBridgeRecord(state, gameId) {
        if (!state) return null;
        const now = Date.now();
        const pb = isPlainObject(state.pendingBridgeQr) ? state.pendingBridgeQr : null;
        if (pb && String(pb.gameId || "") === gameId && now - Number(pb.createdAt || 0) < 180000) {
            return pb;
        }
        const lb = isPlainObject(state.lastBridgeQr) ? state.lastBridgeQr : null;
        if (lb && String(lb.gameId || "") === gameId && now - Number(lb.createdAt || 0) < 180000) {
            return lb;
        }
        return null;
    }

    function isBridgeSauthPayload(payload) {
        if (!isPlainObject(payload)) return false;
        const sess = String(payload.sessionid || "");
        const uid = String(payload.sdkuid || "");
        return (sess && sess.indexOf(BRIDGE_TOKEN) !== -1) || (uid && uid === BRIDGE_UID);
    }

    async function handlePanel(subPath, qs) {
        const path = subPath || "";
        const q = parseQuery(qs || "");
        const state = loadState();
        const gid = resolveGameId(q.game || state.panelGame);
        if (q.game && getGame(q.game) && state.panelGame !== gid) {
            state.panelGame = gid;
            saveState(state);
        }
        const gs = getGameState(state, gid);

        if (path === "" || path === "/") {
            return htmlReply("HTTP/1.1 200 OK", renderPanelHtml());
        }
        if (path === "/start/4399com") return start4399Login(state, gid);
        if (path === "/start/nearme_vivo") {
            if (!getChannelCfg(gid, "nearme_vivo")) {
                return htmlReply("HTTP/1.1 200 OK", "<h3>当前游戏未配置 VIVO 渠道</h3><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
            }
            state.panelGame = gid;
            state.redirectGame = gid;
            state.pendingVivoLogin = { gameId: gid, createdAt: Date.now() };
            if (q.web === "1") {
                state.pendingVivoQr = { gameId: gid, createdAt: Date.now(), cookies: {} };
                saveState(state);
                return redirectReply(CHANNEL_COMMON.vivo.loginUrl);
            }
            saveState(state);
            return redirectReply(PANEL_BASE + "/vivo-login?game=" + encodeURIComponent(gid));
        }
        if (path === "/vivo-login") {
            if (!getChannelCfg(gid, "nearme_vivo")) {
                return htmlReply("HTTP/1.1 200 OK", "<h3>当前游戏未配置 VIVO 渠道</h3><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
            }
            state.panelGame = gid;
            state.redirectGame = gid;
            state.pendingVivoLogin = { gameId: gid, createdAt: Date.now() };
            state.pendingVivoQr = { gameId: gid, createdAt: Date.now(), cookies: {} };
            saveState(state);
            return htmlReply("HTTP/1.1 200 OK", buildVivoQrLoginHtml(gid));
        }
        if (path.indexOf("/api/vivo_bridge/") === 0 || path.indexOf("/vivo_bridge/") === 0) {
            const subVb = path.indexOf("/api/vivo_bridge/") === 0 ? path.slice("/api/vivo_bridge".length) : path.slice("/vivo_bridge".length);
            const rawVb = typeof $request !== "undefined" && $request && typeof $request.body === "string" ? $request.body : "";
            let bodyVb = {};
            try { bodyVb = JSON.parse(rawVb || "{}"); } catch (_) { bodyVb = {}; }
            const stateVb = loadState();
            const bodyGidVb = (typeof bodyVb.gameId === "string" && bodyVb.gameId && getGame(bodyVb.gameId)) ? bodyVb.gameId : "";
            const brGidVb = resolveGameId(bodyGidVb || q.game || (isPlainObject(stateVb.pendingVivoQr) && stateVb.pendingVivoQr.gameId) || stateVb.panelGame || gid);
            const outVb = await handleVivoBridgeAction(stateVb, brGidVb, subVb, bodyVb);
            return jsonReply(outVb && outVb.__status ? outVb.__status : 200, outVb || { ok: false, error: "empty" });
        }
        if (path === "/oppo-login") {
            if (!getChannelCfg(gid, "oppo")) {
                return htmlReply("HTTP/1.1 200 OK", "<h3>当前游戏未配置 OPPO 渠道</h3><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
            }
            const devQr = ensureOppoDevice(state, gid, "");
            state.panelGame = gid;
            state.redirectGame = gid;
            state.pendingOppoWeb = { gameId: gid, createdAt: Date.now(), mode: "qr" };
            saveState(state);
            return htmlReply("HTTP/1.1 200 OK", buildOppoQrLoginHtml(devQr, gid));
        }
        if (path.indexOf("/oppo_bridge/") === 0) {
            const subBr = path.slice("/oppo_bridge".length);
            const rawBr = typeof $request !== "undefined" && $request && typeof $request.body === "string" ? $request.body : "";
            let bodyBr = {};
            try { bodyBr = JSON.parse(rawBr || "{}"); } catch (_) { bodyBr = {}; }
            const stateBr = loadState();
            const bodyGid = (typeof bodyBr.gameId === "string" && bodyBr.gameId && getGame(bodyBr.gameId)) ? bodyBr.gameId : "";
            const brGid = resolveGameId(bodyGid || (isPlainObject(stateBr.pendingOppoWeb) && stateBr.pendingOppoWeb.gameId) || q.game || stateBr.panelGame || gid);
            const outBr = await handleOppoQrBridge(stateBr, brGid, subBr, bodyBr);
            return jsonReply(outBr && outBr.__status ? outBr.__status : 200, outBr || { ok: false, error: "empty" });
        }
        if (path === "/start/oppo") {
            if (!getChannelCfg(gid, "oppo")) {
                return htmlReply("HTTP/1.1 200 OK", "<h3>当前游戏未配置 OPPO 渠道</h3><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
            }
            ensureOppoDevice(state, gid, "");
            state.panelGame = gid;
            state.redirectGame = gid;
            state.pendingOppoWeb = { gameId: gid, createdAt: Date.now(), mode: "web" };
            saveState(state);
            if (q.web === "1") {
                return redirectReply(CHANNEL_COMMON.oppo.loginUrl);
            }
            return redirectReply(PANEL_BASE + "/oppo-login?game=" + encodeURIComponent(gid));
        }
        if (path === "/start/m233") {
            const cfg = getChannelCfg(gid, "m233");
            if (!cfg) {
                return htmlReply("HTTP/1.1 200 OK", "<h3>当前游戏未配置 233 乐园渠道</h3><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
            }
            state.panelGame = gid;
            state.redirectGame = gid;
            saveState(state);
            return redirectReply(m233BuildLoginUrl(cfg, gid));
        }
        const m233CbMatch = /^\/m233\/callback(?:\/([a-z0-9_]+))?$/.exec(path);
        if (m233CbMatch) {
            const targetGid = resolveGameId(m233CbMatch[1] || state.redirectGame || gid);
            const res = await handleM233Callback(state, targetGid, q);
            if (res.ok) {
                return redirectReply(PANEL_BASE + "?game=" + encodeURIComponent(res.gameId) + "&msg=m233_ok");
            }
            return htmlReply(
                "HTTP/1.1 200 OK",
                "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>233 乐园授权</title></head>" +
                "<body style='font-family:-apple-system,sans-serif;padding:24px;line-height:1.6'><h3>233 乐园授权未完成</h3><p>" + escapeXml(res.error || "授权失败") +
                "</p><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(res.gameId) + "'>返回控制面板</a></p></body></html>"
            );
        }
        if (path === "/start/kuaishou_new") {
            const cfg = getChannelCfg(gid, "kuaishou_new");
            if (!cfg) {
                return htmlReply("HTTP/1.1 200 OK", "<h3>当前游戏未配置快手渠道</h3><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
            }
            state.panelGame = gid;
            state.redirectGame = gid;
            state.pendingKuaishou = { gameId: gid, createdAt: Date.now() };
            saveState(state);
            const forceKsLogin = Boolean(gs.devices && gs.devices.kuaishou_new) || getChannelBucket(gs, "kuaishou_new").list.length > 0;
            return redirectReply(kuaishouBuildLoginUrl(cfg, forceKsLogin));
        }
        const ksCbMatch = /^\/kuaishou\/callback(?:\/([a-z0-9_]+))?$/.exec(path);
        if (ksCbMatch) {
            const pk = isPlainObject(state.pendingKuaishou) ? state.pendingKuaishou : null;
            const targetGid = resolveGameId(ksCbMatch[1] || (pk && pk.gameId) || state.redirectGame || gid);
            const res = await handleKuaishouCallback(state, targetGid, q);
            if (res.ok) {
                return redirectReply(PANEL_BASE + "?game=" + encodeURIComponent(res.gameId) + "&msg=kuaishou_ok");
            }
            return htmlReply(
                "HTTP/1.1 200 OK",
                "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>快手授权</title></head>" +
                "<body style='font-family:-apple-system,sans-serif;padding:24px;line-height:1.6'><h3>快手授权未完成</h3><p>" + escapeXml(res.error || "授权失败") +
                "</p><p><a href='" + PANEL_PATH + "?game=" + encodeURIComponent(res.gameId) + "'>返回控制面板</a></p></body></html>"
            );
        }

        if (path === "/api/status") return jsonReply(200, summarizeState(state, gid));
        if (path === "/api/qr_remember") {
            const v = String(q.on || "").toLowerCase();
            state.qrRemember = v === "1" || v === "true";
            saveState(state);
            return jsonReply(200, { ok: true, qrRemember: state.qrRemember });
        }
        if (path === "/api/device_spoof") {
            const mode = normalizeDeviceSpoofMode(q.mode || q.on || "");
            state.deviceSpoof = mode;
            saveState(state);
            return jsonReply(200, { ok: true, deviceSpoof: mode });
        }
        if (path === "/api/mode") {
            const id = String(q.id || "");
            if (getModesForGame(gid).some((m) => m.id === id)) {
                gs.activeMode = id;
                if ((id === "official" || id === "ios") && isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId === gid) {
                    state.pendingBridgeQr = null;
                }
                saveState(state);
                return jsonReply(200, { ok: true, gameId: gid, activeMode: id });
            }
            return jsonReply(400, { ok: false, error: "unknown_mode" });
        }
        if (path === "/api/account/select") {
            const ch = String(q.ch || "");
            const aid = String(q.aid || "");
            if (!getChannelCfg(gid, ch) || !selectChannelAccount(gs, ch, aid)) {
                return jsonReply(400, { ok: false, error: "account_not_found" });
            }
            gs.activeMode = ch;
            if (isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId === gid) {
                state.pendingBridgeQr = null;
            }
            saveState(state);
            return jsonReply(200, { ok: true, gameId: gid, activeMode: ch, activeAccountId: aid });
        }
        if (path === "/api/account/remove") {
            const ch = String(q.ch || "");
            const aid = String(q.aid || "");
            const res = removeChannelAccount(gs, ch, aid);
            if (!res.removed) return jsonReply(400, { ok: false, error: "account_not_found" });
            if (res.remaining === 0) {
                delete gs.pendingQr[ch];
                if (gs.activeMode === ch) gs.activeMode = "ios";
            }
            if (isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId === gid && state.pendingBridgeQr.mode === ch) {
                state.pendingBridgeQr = null;
            }
            saveState(state);
            return jsonReply(200, { ok: true, gameId: gid, remaining: res.remaining, activeMode: gs.activeMode, activeAccountId: res.activeId });
        }
        if (path === "/api/clear") {
            const id = String(q.id || "");
            clearChannelCreds(gs, id);
            delete gs.pendingQr[id];
            if (gs.activeMode === id) gs.activeMode = "ios";
            if (isPlainObject(state.pendingBridgeQr) && state.pendingBridgeQr.gameId === gid && state.pendingBridgeQr.mode === id) {
                state.pendingBridgeQr = null;
            }
            saveState(state);
            return jsonReply(200, { ok: true, gameId: gid });
        }
        if (path === "/api/vivo_sub") {
            const cfg = getChannelCfg(gid, "nearme_vivo");
            const c = getChannelCred(gs, "nearme_vivo");
            const sub = String(q.sub || "");
            if (!cfg || !c || !sub) return jsonReply(400, { ok: false });
            const found = (c.subAccounts || []).find((s) => s.subOpenId === sub);
            if (!found) return jsonReply(400, { ok: false });
            const cred = Object.assign({}, c);
            cred.subOpenId = found.subOpenId;
            const prefix = String(cred.nick || "").split("-")[0];
            cred.nick = (prefix ? prefix + "-" : "") + found.nickName;
            const useRes = await vivoUseSubAccount(cfg, cred.cookies || {}, found.subOpenId);
            if (useRes.ok) { cred.openToken = useRes.openToken; cred.cookies = useRes.cookies; }
            saveChannelCred(gs, "nearme_vivo", cred);
            saveState(state);
            return jsonReply(200, { ok: true });
        }
        if (path === "/api/oppo_sub") {
            const cfg = getChannelCfg(gid, "oppo");
            const c = getChannelCred(gs, "oppo");
            const sub = String(q.sub || "");
            if (!cfg || !c || !sub) return jsonReply(400, { ok: false });
            const found = (c.subAccounts || []).find((s) => s.subOpenId === sub);
            if (!found) return jsonReply(400, { ok: false });
            const cred = Object.assign({}, c);
            cred.chosenAccountId = found.subOpenId;
            cred.nick = found.nickName;
            cred.updatedAt = Date.now();
            saveChannelCred(gs, "oppo", cred);
            saveState(state);
            return jsonReply(200, { ok: true });
        }
        if (path === "/api/qr/start") {
            const ch = String(q.ch || "");
            try {
                if (ch === "bilibili_sdk") return jsonReply(200, await startBiliQr(state, gid));
                if (ch === "huawei") return jsonReply(200, await startHuaweiQr(state, gid));
                if (ch === "honor_sdk") return jsonReply(200, await startHonorQr(state, gid));
                if (ch === "myapp") return jsonReply(200, await startMyAppQr(state, gid));
                if (ch === "myapp_qq") return jsonReply(200, await startMyAppQqQr(state, gid));
                if (ch === "nearme_vivo") return jsonReply(200, await startVivoQr(state, gid));
                if (ch === "oppo") return jsonReply(200, await startOppoQr(state, gid));
                return jsonReply(400, { ok: false, error: "unsupported_qr_channel" });
            } catch (err) {
                return jsonReply(200, { ok: false, error: formatErr(err) });
            }
        }
        if (path === "/api/qr/poll") {
            const ch = String(q.ch || "");
            try {
                if (ch === "bilibili_sdk") return jsonReply(200, await pollBiliQr(state, gid));
                if (ch === "huawei") return jsonReply(200, await pollHuaweiQr(state, gid));
                if (ch === "honor_sdk") return jsonReply(200, await pollHonorQr(state, gid));
                if (ch === "myapp") return jsonReply(200, await pollMyAppQr(state, gid));
                if (ch === "myapp_qq") return jsonReply(200, await pollMyAppQqQr(state, gid));
                if (ch === "nearme_vivo") return jsonReply(200, await pollVivoQr(state, gid));
                if (ch === "oppo") return jsonReply(200, await pollOppoQr(state, gid));
                return jsonReply(400, { status: "error", msg: "unsupported_qr_channel" });
            } catch (err) {
                return jsonReply(200, { status: "error", msg: formatErr(err) });
            }
        }
        if (path === "/api/uc/send_sms") {
            try {
                const body = JSON.parse($request.body || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return jsonReply(200, await ucSendSms(state, targetGid, body.mobile, body.countryCode));
            } catch (err) {
                return jsonReply(200, { ok: false, error: formatErr(err) });
            }
        }
        if (path === "/api/uc/login") {
            try {
                const body = JSON.parse($request.body || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return jsonReply(200, await ucLoginBySms(state, targetGid, body.mobile, body.smsCode, body.countryCode, body.serviceTicket, body.accountId));
            } catch (err) {
                return jsonReply(200, { ok: false, error: formatErr(err) });
            }
        }

        if (path === "/api/douyin/send_sms") {
            try {
                const body = JSON.parse($request.body || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return jsonReply(200, await douyinSendSms(state, targetGid, body.mobile));
            } catch (err) {
                return jsonReply(200, { ok: false, error: formatErr(err) });
            }
        }
        if (path === "/api/douyin/login") {
            try {
                const body = JSON.parse($request.body || "{}");
                const targetGid = resolveGameId(body.game || gid);
                return jsonReply(200, await douyinLoginBySms(state, targetGid, body.mobile, body.smsCode, body.ticket, body.relationId));
            } catch (err) {
                return jsonReply(200, { ok: false, error: formatErr(err) });
            }
        }

        if (path === "/api/verify") {
            try {
                return jsonReply(200, await verifyChannelSession(state, gid, q.ch || "", q.aid || ""));
            } catch (errV) {
                return jsonReply(200, { ok: false, error: formatErr(errV) });
            }
        }
        if (path === "/api/cache/clear") {
            try {
                return jsonReply(200, clearWebCacheData(state));
            } catch (errC) {
                return jsonReply(200, { ok: false, error: formatErr(errC) });
            }
        }
        if (path === "/api/update/check" || path === "/api/update/dismiss" || path === "/api/update/confirm_cfg" || path === "/api/update/changelog") {
            try {
                return jsonReply(200, await handleUpdateApi(state, path.slice("/api/update/".length), q));
            } catch (errU) {
                return jsonReply(200, { ok: false, error: formatErr(errU) });
            }
        }

        return htmlReply("HTTP/1.1 404 Not Found", "<h3>Not Found</h3>");
    }

    // ── Two-Stage Router (Shadowrocket http-request / http-response) ──

    async function handleRequest() {
        if (typeof $request !== "object" || !$request) return doneOnce({});
        if (getHeader($request.headers, "X-Netease-Bypass") === "1") return doneOnce({});
        const url = String($request.url || "");

        const panelMatch = PANEL_RE.exec(url);
        if (panelMatch) return handlePanel(panelMatch[1] || "", panelMatch[2] || "");

        const oppoBridgeMatch = OPPO_BRIDGE_RE.exec(url);
        if (oppoBridgeMatch) return handleOppoBridgeRequest(oppoBridgeMatch[1] || "");

        if (OPPO_WEB_RE.test(url)) return handleOppoWebRequest(url);

        if (MPAY_CREATE_LOGIN_RE.test(url)) return handleMpayCreateLoginRequest();
        if (MPAY_EXCHANGE_TOKEN_RE.test(url)) return handleMpayExchangeTokenRequest();

        const mpayUsersMatch = MPAY_USERS_API_RE.exec(url);
        if (mpayUsersMatch) return handleMpayUsersApiRequest(mpayUsersMatch[1] || "", mpayUsersMatch[2] || "");

        const sauthMatch = SAUTH_RE.exec(url);
        if (sauthMatch) return handleUniSauthRequest(sauthMatch);

        return doneOnce({});
    }

    async function handleResponse() {
        if (typeof $request !== "object" || !$request || typeof $response !== "object" || !$response) {
            return doneOnce({});
        }
        if (getHeader($request.headers, "X-Netease-Bypass") === "1") return doneOnce({});
        const url = String($request.url || "");

        const m4399Match = M4399_CB_RE.exec(url);
        if (m4399Match) return handle4399CallbackResponse(m4399Match[1] || "");

        const vivoMatch = VIVO_CB_RE.exec(url);
        if (vivoMatch) return handleVivoCallbackResponse(vivoMatch[1] || "");

        const oppoBridgeMatch = OPPO_BRIDGE_RE.exec(url);
        if (oppoBridgeMatch) return handleOppoBridgeResponse(oppoBridgeMatch[1] || "");

        if (OPPO_WEB_RE.test(url)) return handleOppoWebResponse(url);

        if (KUAISHOU_OAUTH_RE.test(url)) return handleKuaishouOauthResponse();

        const mpayLmMatch = MPAY_LOGIN_METHODS_RE.exec(url);
        if (mpayLmMatch) return handleMpayLoginMethodsResponse(mpayLmMatch[1] || "");

        const mpayCfgMatch = MPAY_CONFIG_RE.exec(url);
        if (mpayCfgMatch) return handleMpayConfigResponse(mpayCfgMatch[1] || "");

        if (MPAY_CREATE_LOGIN_RE.test(url)) return handleMpayCreateLoginResponse();
        if (MPAY_QUERY_RE.test(url)) return handleMpayQrQueryResponse();
        if (MPAY_EXCHANGE_TOKEN_RE.test(url)) return handleMpayExchangeTokenResponse();

        const sauthMatch = SAUTH_RE.exec(url);
        if (sauthMatch) return handleUniSauthResponse(sauthMatch);

        return doneOnce({});
    }

    async function main() {
        if (typeof $response === "object" && $response !== null) {
            return handleResponse();
        }
        return handleRequest();
    }

    main().catch((err) => {
        const msg = formatErr(err);
        log("UNHANDLED", msg);
        const url = typeof $request === "object" && $request ? String($request.url || "") : "";
        if (!(typeof $response === "object" && $response !== null) && PANEL_RE.test(url)) {
            if (url.indexOf(PANEL_PATH + "/api/") !== -1) {
                return jsonReply(500, { ok: false, error: msg });
            }
            return htmlReply(200, "<h3>控制台请求异常</h3><pre>" + escapeXml(msg) + "</pre><p><a href='" + PANEL_PATH + "'>返回控制面板</a></p>");
        }
        doneOnce({});
    });
})();
