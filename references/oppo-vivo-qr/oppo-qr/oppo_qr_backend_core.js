// ============================================================================
// 原样代码提取归档（仅作扫码项目源码与来源查阅，不单独运行）
// 提取来源：proxypin/netease-ios-all-channels.js（版本 QQ-1322）中 22 个 OPPO 扫码/登录/签名与桥接完整函数声明
// 说明：通过 JS 语法树（AST）按完整语法单元原样切出，未改动任何业务逻辑。
// 完整可直接导入使用的正式运行脚本见仓库根目录 proxypin/ 文件夹。
// 许可协议：GPL-3.0-only（与原项目一致）。
// ============================================================================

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

        let roleRes = { accounts: [] };
        try { roleRes = await oppoCallGameSdkLatestRole(cfg.package_name, secondaryToken, dev, sdkVer); } catch (_) {}
        if (!isPlainObject(roleRes)) roleRes = { accounts: [] };
        if (!Array.isArray(roleRes.accounts)) roleRes.accounts = [];
        let acctList = roleRes.accounts.length > 0 ? roleRes.accounts : (Array.isArray(loginRes.fallbackAccounts) ? loginRes.fallbackAccounts : []);
        if (acctList.length === 0 && Array.isArray(cred.subAccounts) && cred.subAccounts.length > 0) {
            acctList = cred.subAccounts.filter((x) => isPlainObject(x) && x.subOpenId).map((x, idx) => ({
                accountId: String(x.subOpenId),
                roleName: String(x.nickName || ""),
                loginTime: Date.now() - idx,
            }));
            diag += "+cached_roles";
        }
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
            "if(window.__neteaseOppoBridge)return;window.__neteaseOppoBridge=1;" +
            "window.__oppoBizPkg=" + safeJson(oppoBizPkg) + ";" + "var UA=" + safeJson(jsUa) + ";" +
            "try{Object.defineProperty(Navigator.prototype,'userAgent',{get:function(){return UA;},configurable:true});}catch(e){try{Object.defineProperty(navigator,'userAgent',{get:function(){return UA;},configurable:true});}catch(e2){}}" +
            "var RES=" + safeJson(methodResults) + ";" +
            "var PANEL=" + safeJson(PANEL_BASE + "?game=" + encodeURIComponent(gameId)) + ";" +
            "var isTop=(window===window.top)||!!window.__oppoPanelFrame;" + "var OBRIDGE=(window.__oppoPanelFrame&&window.__oppoPanelBridge)?window.__oppoPanelBridge:'/__oppo_bridge';" +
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
            "function finishLogin(loginResp){if(submitting){return Promise.resolve({ok:false,error:'正在保存中，请勿重复提交'});}submitting=true;toast('正在保存 OPPO 账号与角色...');return new Promise(function(resolve){var done=false;function failSave(msg){submitting=false;try{if(window.__oppoBridgeStatus)window.__oppoBridgeStatus(msg,true);}catch(x){}toast('登录保存失败，详情见下方提示');resolve({ok:false,error:msg});}var ft=setTimeout(function(){if(done)return;done=true;failSave('OPPO 登录保存超时（27秒未完成），请点击刷新二维码重试');},27000);fetch(OBRIDGE+'/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({loginResp:loginResp,gameId:" +
            JSON.stringify(String(gameId || "")) +
            "})}).then(function(r){return r.text();}).then(function(t){if(done)return;done=true;clearTimeout(ft);var d=null;try{d=JSON.parse(t);}catch(x){}if(d&&d.ok){toast('OPPO 登录成功');if(window.__oppoPanelFrame){try{window.parent.postMessage({__oppoPanelDone:true,ok:true,redirectUrl:d.redirectUrl||PANEL},'*');}catch(e){}resolve({ok:true});return;}location.replace(d.redirectUrl||PANEL);resolve({ok:true});}else{failSave('OPPO 登录保存失败：'+((d&&d.error)||('HTTP 响应异常 '+t.slice(0,60))));}}).catch(function(e){if(done)return;done=true;clearTimeout(ft);failSave('保存请求异常：'+(e&&e.message||e));});});}" +
            "if(isTop){window.addEventListener('message',function(ev){var d=ev&&ev.data;if(typeof d==='string'&&d.indexOf('$$channel_loaded$$')>=0){if(!ovFrame||!ev.source||ev.source!==ovFrame.contentWindow)return;var origin='https://id.heytap.com';try{origin=new URL(ovFrame.src,location.href).origin;}catch(e){}if(ovPort){try{ovPort.close();}catch(e){}ovPort=null;}var mc=new MessageChannel();ovPort=mc.port1;ovPort.onmessage=function(pm){var vd=pm&&pm.data;if(!vd||typeof vd!=='object')return;if(vd.type==='validate_success'){webVerifySuccess(vd);}else if(vd.type==='close'){cancelOv();}};try{ev.source.postMessage('[MessageChannelDelegator-name]: identify$$message_channel_port_passed$$',origin,[mc.port2]);}catch(e){}return;}if(!d||typeof d!=='object')return;if(d.__oppoVerifyCancel){cancelOv();return;}if(!d.__oppoPopupFinish&&!d.__oppoSecondDone&&!d.__oppoVerifyResult)return;var p=(d.__oppoVerifyResult&&typeof d.__oppoVerifyResult==='object')?d.__oppoVerifyResult:(d.param||{});function deepTicket(o,d,seen){if(!o||d>5)return '';if(typeof o==='string'){return (o.length>=8&&o.length<600&&o.indexOf(' ')<0&&o.indexOf(String.fromCharCode(10))<0)?o:'';}if(typeof o!=='object')return '';seen=seen||[];if(seen.indexOf(o)>=0)return '';seen.push(o);for(var k in o){try{if(/ticket/i.test(k)&&typeof o[k]==='string'&&o[k])return o[k];var r=deepTicket(o[k],d+1,seen);if(r)return r;}catch(e){}}return '';}if(d.__oppoSecondDone){var tk2=deepTicket(p,0)||'';if(execCb){var ec0=execCb,eb0=execBiz;execCb=null;execBiz='';sendCb(ec0,{code:0,msg:'success!',data:{businessId:eb0,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk2}});}closeOv(true);return;}if(obsCb){var c=obsCb;obsCb=null;sendCb(c,{code:0,msg:'success!',data:p});closeOv(false);return;}var tk=(p&&p.data&&p.data.ticket)||(p&&p.ticket)||deepTicket(p,0)||'';if(execCb&&(tk||String(p.code)==='200'||String(p.code)==='0')){var ec=execCb,eb=execBiz;execCb=null;execBiz='';sendCb(ec,{code:0,msg:'success!',data:{businessId:eb,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk}});closeOv(true);return;}var op=p&&p.data&&p.data.operate;if(op&&op.operateType==='loginVerify'&&op.operateSuccess&&p.data&&p.data.needResult){closeOv(true);return;}if(execCb){var ec2=execCb,eb2=execBiz;execCb=null;execBiz='';sendCb(ec2,{code:0,msg:'success!',data:{businessId:eb2,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk}});closeOv(true);return;}});}" +
            "function oppoLog(method,p){try{var s;try{s=JSON.stringify(p);}catch(e){s=String(p);}if(s&&s.length>1600)s=s.slice(0,1600)+'…';fetch(OBRIDGE+'/log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({m:String(method||''),p:s||''})});}catch(e){}}" +
            "function findResp(p){try{var cs=[p&&p.loginResp,p&&p.data&&p.data.loginResp,p&&p.data,p&&p.result,p&&p.response,p];for(var i=0;i<cs.length;i++){var c=cs[i];if(c&&typeof c==='object'&&c.accountToken){var at=c.accountToken;if(typeof at==='string'){try{at=JSON.parse(at);}catch(e){at=null;}}if(at&&(at.idToken||at.accessToken)){c.accountToken=at;return c;}}}var seen=[];function walk(o,d){if(!o||typeof o!=='object'||d>4||seen.indexOf(o)>=0)return null;seen.push(o);var at=o.accountToken;if(at){if(typeof at==='string'){try{at=JSON.parse(at);}catch(e){at=null;}}if(at&&(at.idToken||at.accessToken)){o.accountToken=at;return o;}}for(var k in o){try{var r=walk(o[k],d+1);if(r)return r;}catch(e){}}return null;}return walk(p,0);}catch(e){return null;}}" +
            "window.__oppoFinishLogin=finishLogin;window.__oppoLog=oppoLog;window.HeytapNativeApi={getNavBarType:function(){return 0;},invoke:function(method,paramStr,cb){" +
            "var p={};try{if(typeof paramStr==='string'&&paramStr)p=JSON.parse(paramStr);else if(paramStr&&typeof paramStr==='object')p=paramStr;}catch(e){}" +
            "oppoLog(method,p);" +
            "if(method==='vip.makeToast'){toast(p.content||'');sendCb(cb,{code:0,msg:'success!',data:{}});return true;}" +
            "if(method==='vip.openAndObserveWebview'){if(!p.content){sendCb(cb,{code:5999,msg:'content is empty',data:{}});return true;}obsCb=cb;openOv(p.content,'OPPO 验证');return true;}" +
            "if(method==='account.CallMethodExecutor'){execCb=cb;execBiz=String(p.businessId||'');function failAuth(msg){if(execCb){var ec=execCb,eb=execBiz;execCb=null;execBiz='';sendCb(ec,{code:5999,msg:String(msg||'安全校验初始化失败'),data:{}});}toast(String(msg||'安全校验初始化失败'));}toast('正在拉起安全校验...');(function tryAuth(n){fetch(OBRIDGE+'/auth_verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)}).then(function(r){return r.json();}).then(function(d){if(d&&d.ok&&d.verifyUrl){openOv(d.verifyUrl,'OPPO 安全校验');}else{failAuth((d&&d.error)||'安全校验初始化失败');}}).catch(function(e){if(n<3){oppoLog('AUTH_RETRY',{n:n,e:String(e)});setTimeout(function(){tryAuth(n+1);},500);}else{oppoLog('AUTH_FAIL',{e:String(e)});failAuth('安全校验异常：'+e);}});})(1);return true;}" +
            "if(method==='account.closeWebContainerPullLogin'){if(isTop){var tk3=deepTicket(p,0)||'';if(execCb){var ec3=execCb,eb3=execBiz;execCb=null;execBiz='';sendCb(ec3,{code:0,msg:'success!',data:{businessId:eb3,code:'VERIFY_RESULT_CODE_SUCCESS',msg:'success',requestCode:'',ticket:tk3}});}sendCb(cb,{code:0,msg:'success!',data:{}});closeOv(true);}else{try{window.top.postMessage({__oppoSecondDone:true,param:p},'*');}catch(e){}sendCb(cb,{code:0,msg:'success!',data:{}});}return true;}" +
            "if(method==='vip.onFinish'&&!isTop){try{window.top.postMessage({__oppoPopupFinish:true,param:p},'*');}catch(e){}return true;}" +
            "if((method==='vip.onFinish'||method==='accountExternalSdk.setToken')&&isTop){var lr=findResp(p);if(lr){finishLogin(lr);}else{oppoLog('NO_TOKEN_'+(p&&p.loginResp?'loginResp':'p'),p);}sendCb(cb,{code:0,msg:'success!',data:{}});return true;}" +
            "sendCb(cb,RES[method]||{code:-1,msg:'unknown method',data:{}});return true;}};" +
            "})();";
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
            "account.get_duid": ok({ duid: dev.udid || "" }),
            "account.get_ouid": ok({ ouid: dev.udid || "" }),
            "account.getEnvInfo": ok({ envInfo: JSON.stringify({ appId: oc.appId, deviceId: dev.deviceId || "", envParam: "", pkgName: oc.pkgAccountSdk, pkgNameSign: oc.pkgNameSign }) }),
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
            "function toast(msg){if(!msg)return;try{var olds=document.querySelectorAll('[data-oppo-tst]');for(var oi=0;oi<olds.length;oi++){if(olds[oi].parentNode)olds[oi].parentNode.removeChild(olds[oi]);}var d=document.createElement('div');d.setAttribute('data-oppo-tst','1');d.textContent=msg;d.style.cssText='position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#111827;color:#fff;padding:8px 14px;border-radius:999px;font-size:13px;z-index:2147483647;max-width:85vw;text-align:center;max-height:40vh;overflow:hidden;';document.body.appendChild(d);if(window.__oppoTstT)clearTimeout(window.__oppoTstT);window.__oppoTstT=setTimeout(function(){window.__oppoTstT=null;if(d.parentNode)d.parentNode.removeChild(d);},3000);}catch(e){}}" +
            "function closeOv(doRefresh){if(ov&&ov.parentNode)ov.parentNode.removeChild(ov);ov=null;if(doRefresh){try{if(typeof window.onRefresh==='function')window.onRefresh();}catch(e){}}}" +
            "function openOv(url,title){closeOv(false);var w=document.createElement('div');w.style.cssText='position:fixed;inset:0;z-index:2147483646;background:#fff;display:flex;flex-direction:column;';" +
            "var bar=document.createElement('div');bar.style.cssText='height:44px;background:#1d4ed8;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-size:14px;font-family:-apple-system,sans-serif;';" +
            "var sp=document.createElement('span');sp.textContent=title||'OPPO 安全校验';" +
            "var bt=document.createElement('button');bt.textContent='返回';bt.style.cssText='background:rgba(255,255,255,.2);color:#fff;border:0;border-radius:6px;padding:5px 10px;font-size:13px;';" +
            "bt.onclick=function(){if(obsCb){var c=obsCb;obsCb=null;sendCb(c,{code:0,msg:'success!',data:{}});closeOv(false);}else{closeOv(true);}};" +
            "var fr=document.createElement('iframe');fr.src=url;fr.style.cssText='flex:1;width:100%;border:0;';" +
            "bar.appendChild(sp);bar.appendChild(bt);w.appendChild(bar);w.appendChild(fr);document.body.appendChild(w);ov=w;}" +
            "function finishLogin(loginResp){if(submitting)return;submitting=true;toast('正在保存 OPPO 账号与角色...');" +
            "fetch('/__oppo_bridge/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({loginResp:loginResp,gameId:" + safeJson(String(gameId || "")) + "})})" +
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
            "function findWebResp(root){var seen=[];function walk(x,d){if(!x||typeof x!=='object'||d>7||seen.indexOf(x)>=0)return null;seen.push(x);" +
            "var at=null;try{if(typeof x.accountToken==='string')at=JSON.parse(x.accountToken);else if(x.accountToken&&typeof x.accountToken==='object')at=x.accountToken;}catch(e){}" +
            "var hasAt=at&&(at.idToken||at.id_token||at.accessToken);" +
            "if(!hasAt&&(x.idToken||x.id_token||x.accessToken)){at={idToken:x.idToken||x.id_token||x.accessToken,accessToken:x.accessToken||x.idToken||''};hasAt=true;}" +
            "var sec=x.secondaryTokenMap;if(typeof sec==='string'){try{sec=JSON.parse(sec);}catch(e){sec=null;}}" +
            "var hasSec=sec&&typeof sec==='object'&&Object.keys(sec).length>0;" +
            "if(hasAt||(hasSec&&(x.ssoid||x.ssoId))){var o={};for(var kk in x){if(Object.prototype.hasOwnProperty.call(x,kk))o[kk]=x[kk];}o.accountToken=Object.assign({},at||{});if(sec)o.secondaryTokenMap=sec;if(!o.ssoid&&o.ssoId)o.ssoid=o.ssoId;" +
            "if(!o.accountToken.idToken&&o.accountToken.id_token)o.accountToken.idToken=o.accountToken.id_token;if(!o.accountToken.idToken&&o.accountToken.accessToken)o.accountToken.idToken=o.accountToken.accessToken;" +
            "return o;}for(var k in x){try{if(k==='accountToken'||k==='secondaryTokenMap')continue;var r=walk(x[k],d+1);if(r)return r;}catch(e){}}return null;}return walk(root,0);}" +
            "if((method==='vip.onFinish'||method==='accountExternalSdk.setToken')&&isTop){var lr=(p&&p.loginResp)?findWebResp(p.loginResp):null;if(!lr)lr=findWebResp(p);if(lr){finishLogin(lr);sendCb(cb,{code:0,msg:'success!',data:{}});}else{toast('未获取到有效 OPPO 登录凭证，请重试或改用其他登录方式');try{fetch('/__oppo_bridge/log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({m:'NO_TOKEN_PAGE',p:String(method).slice(0,60)})});}catch(e){}sendCb(cb,{code:5999,msg:'未获取到有效登录凭证',data:{}});}return true;}" +
            "sendCb(cb,RES[method]||{code:-1,msg:'unknown method',data:{}});return true;}};" +
            "})();";
    }

async function handleOppoBridgeAction(state, gid, subPath, body) {
        try {
            if (subPath === "/auth_verify") {
                const dev = ensureOppoDevice(state, gid, "");
                const verifyUrl = await oppoBuildVerifyUrl(dev, body);
                return { ok: true, verifyUrl };
            }
            if (subPath === "/qr_api") {
                const pathStr = String(body.path || "");
                if (!/^\/(?:identity|completion)\//.test(pathStr)) return { ok: false, error: "bad_path", __status: 400 };
                if (body.native === true) {
                    const baseHost = body.host === "client-uc" ? "https://client-uc.heytapmobi.com" : "https://id-cn.heytap.com";
                    const devN = ensureOppoDevice(state, gid, "");
                    const fwdN = {};
                    const baseVipN = oppoBuildVipHeaders(devN);
                    const skipN = /^(?:x-app|x-biz-package|x-biz-appkey|x-app-acappkey|x-app-deviceid|x-biz-version|x-sdk-type|x-sdk-version|x-protocol-version|x-device-clienttype|x-device-brand)$/i;
                    for (const bkN of Object.keys(baseVipN)) { if (!skipN.test(bkN) && !/^content-type$/i.test(bkN)) fwdN[bkN] = String(baseVipN[bkN]); }
                    fwdN["X-Device-Brand"] = "OPPO";
                    const allowH = /^(?:x-requesttime|x-sign-key|x-sign|x-envelope-version|x-app-traceid|x-validation-method|x-biz-package|x-biz-appkey|x-app-acappkey|x-app-deviceid|x-biz-version|x-sdk-type|x-sdk-version|x-protocol-version|x-device-clienttype)$/i;
                    const inH = isPlainObject(body.headers) ? body.headers : {};
                    for (const hk of Object.keys(inH)) {
                        if (allowH.test(hk)) fwdN[hk] = String(inH[hk]);
                    }
                    fwdN["Content-Type"] = "application/json;charset=UTF-8";
                    fwdN["Accept"] = "application/json, text/plain, */*";
                    fwdN["User-Agent"] = CHANNEL_COMMON.oppo.webviewUa;
                    fwdN["Origin"] = "https://muc.heytap.com";
                    let outN = null, errN = null;
                    try {
                        outN = await Promise.race([fetchDirect(baseHost + pathStr, "POST", fwdN, String(body.body || ""), 6800), new Promise((_, rej) => setTimeout(() => rej(new Error("native_upstream_timeout")), 7200))]);
                    } catch (eN) { errN = eN; }
                    if (!outN) return { ok: false, error: formatErr(errN || "native_upstream_empty") };
                    return { ok: true, status: outN.statusCode, body: outN.body };
                }
                const fwdHeaders = Object.assign({}, isPlainObject(body.headers) ? body.headers : {});
                if (!findHeaderKey(fwdHeaders, "User-Agent")) fwdHeaders["User-Agent"] = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
                if (!findHeaderKey(fwdHeaders, "Origin")) fwdHeaders["Origin"] = "https://muc.heytap.com";
                if (!findHeaderKey(fwdHeaders, "Referer")) fwdHeaders["Referer"] = "https://muc.heytap.com/";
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
                    out2 = await Promise.race([fetchDirect("https://id-cn.heytap.com" + pathStr, "POST", fwdHeaders, String(body.body || ""), 7000), new Promise((_, rej) => setTimeout(() => rej(new Error("upstream_timeout")), 7600))]);
                } catch (e1) { err2 = e1; }
                if (!out2) return { ok: false, error: formatErr(err2 || "upstream_empty") };
                return { ok: true, status: out2.statusCode, body: out2.body };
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
            if (subPath === "/complete") {
                const targetGid = (body && typeof body.gameId === "string" && getGame(body.gameId)) ? resolveGameId(body.gameId) : gid;
                let lrQ = body.loginResp || body;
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
            return { ok: false, error: "not_found", __status: 404 };
        } catch (err) {
            return { ok: false, error: formatErr(err) };
        }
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

function oppoBuildVerifyBridgeJs(dev, qrCtx) {
        const oc = CHANNEL_COMMON.oppo;
        const spV = isPlainObject(dev && dev.spoof) ? dev.spoof : null;
        const vModel = spV ? spV.model : "MI";
        const vAndroid = spV ? spV.androidVersion : "12";
        const vSdk = spV ? spV.sdkInt : 31;
        const vRom = spV ? spV.romVersion : "V417IR release-keys";
        const vUa = spV ? spV.ua : oc.webviewUa;
        const guid = String((dev && dev.guid) || "");
        const duid = String((qrCtx && qrCtx.deviceId) || guid || "");
        const trId = String((qrCtx && qrCtx.traceId) || "");
        const vipH = oppoBuildVipHeaders(dev);
        const cliH = {
            "X-Device-Model": vModel,
            "X-Sys-DUID": duid,
            "X-Sys-OUID": "",
            "X-Sys-RomVersion": "0",
            "X-Sys-AndroidVersion": String(vSdk),
            "X-Sys-OsVersion": vAndroid + ".0.0",
            "X-App-AcPackage": oc.pkgAccountSdk,
            "X-App-AcVersion": "200202"
        };
        if (trId) cliH["X-App-TraceId"] = trId;
        const ctxObj = {
            ColorOsVersion: "0", GUID: guid, appVersion: 0, buzRegion: "", deviceId: guid, deviceRegion: "CN",
            fromPackageName: oc.pkgHost, isHTExp: false, language: "zh", languageTag: "zh-CN", locale: "zh_CN",
            model: vModel, openId: guid, packagename: oc.pkgHost, payApkVersionCode: 0, romBuildDisplay: vRom,
            timeZone: "Asia/Shanghai"
        };
        const tokObj = { accountName: "", classifyByAge: "", country: "", ssoid: "", ssoid_s: "", token: "", token_s: "" };
        const duidObj = { "X-Client-DUID": duid, duid: duid };
        const ouidObj = { "X-Client-OUID": "", ouid: "" };
        const sdkCfg = {
            bizk: oc.bizk,
            brand: "other",
            business: oc.pkgHost,
            country: "CN",
            envInfo: JSON.stringify({
                appId: oc.appId,
                deviceId: String((dev && dev.deviceId) || ""),
                envParam: "",
                pkgName: oc.pkgAccountSdk,
                pkgNameSign: oc.pkgNameSign
            })
        };
        const RES = {
            "accountExternalSdk.getSDKConfig": { code: 0, msg: "success!", data: sdkCfg },
            "vip.getClientContext": { code: 0, msg: "success!", data: ctxObj },
            "account.getCurrentDomain": { code: 0, msg: "success!", data: { domain: oc.openAccountBase } },
            "account.updateDomainByRegion": { code: 0, msg: "success!", data: { domain: oc.openAccountBase } },
            "vip.reportWebLog": { code: 0, msg: "success!", data: {} },
            "vip.setClientTitle": { code: 0, msg: "success!", data: {} },
            "vip.setTitle": { code: 1, msg: "unsupported operation!", data: {} },
            "vip.forbidScreenShot": { code: 0, msg: "success!", data: {} },
            "vip.makeToast": { code: 0, msg: "success!", data: {} },
            "common.toast": { code: 0, msg: "success!", data: {} },
            "accountExternalSdk.getSupportThirdLoginTypes": { code: 0, msg: "success!", data: { loginTypes: "[]" } },
            "accountExternalSdk.isOpLogin": { code: 5999, msg: "handleJsApi failed! exception", data: {} },
            "account.getClientHeader": { code: 1, msg: "unsupported operation!", data: cliH },
            "vip.getToken": { code: 0, msg: "success!", data: tokObj },
            "vip.getHeaderJson": { code: 0, msg: "success!", data: vipH },
            "account.get_duid": { code: 0, msg: "success!", data: duidObj },
            "account.get_diuid": { code: 0, msg: "success!", data: duidObj },
            "account.get_ouid": { code: 0, msg: "success!", data: ouidObj },
            "account.get_sim_info": { code: 0, msg: "success!", data: "" },
            "account.getPackageBizk": { code: 0, msg: "success!", data: { bizk: oc.bizk } },
            "account.getDeviceInfo": { code: 0, msg: "success!", data: cliH },
            "vip.isPackageInstalled": { code: 0, msg: "success!", data: { versionCode: 0, versionName: "", packageName: "" } },
            "account.checkAppVerifyIdentityAbility": { code: 0, msg: "success!", data: { enableFinger: false, enablePin: false } }
        };
        const D = { UA: vUa.replace("isThird/1", "isThird/0"), GUID: guid, DUID: duid, TRACE: trId, CTX: ctxObj, TOK: tokObj, DUIDO: duidObj, OUIDO: ouidObj, RES: RES };
        const lit = JSON.stringify(D).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
        return "(function(){" +
            "if(window.__oppoVerifyHooked)return;window.__oppoVerifyHooked=1;window.__oppoHooked=1;" +
            "var D=" + lit + ";" + "try{window.parent.postMessage({__oppoQrDebug:{kind:'bridgectx',p:'trace='+String(D.TRACE||'')+' duid='+String(D.DUID||'')}},'*');}catch(e){}" +
            "try{Object.defineProperty(navigator,'userAgent',{get:function(){return D.UA;},configurable:true});}catch(e){try{Object.defineProperty(Navigator.prototype,'userAgent',{get:function(){return D.UA;},configurable:true});}catch(e2){}}" +
            "function send(cb,res){setTimeout(function(){try{if(window.HeytapJsApi&&typeof window.HeytapJsApi.callback==='function'){window.HeytapJsApi.callback(String(cb),JSON.stringify(res));return;}}catch(e){}try{if(typeof cb==='function')cb(res);}catch(e){}},0);}" +
            "window.HeytapNativeApi={getNavBarType:function(){return 0;},invoke:function(method,paramStr,cb){" +
            "var p={};try{p=JSON.parse(paramStr||'{}');}catch(e){}var m=String(method||'');" +
            "if(/onFinish/i.test(m)){send(cb,{code:0,msg:'success!',data:{}});try{window.parent.postMessage({__oppoVerifyResult:p},'*');}catch(e){}return true;}" +
            "if(/common\\.close/i.test(m)||m==='vip.close'){send(cb,{code:0,msg:'success!',data:{}});try{window.parent.postMessage({__oppoVerifyCancel:true},'*');}catch(e){}return true;}" +
            "var res=D.RES[m]||{code:-1,msg:'unknown method',data:{}};" +
            "try{window.parent.postMessage({__oppoQrDebug:{kind:'br',p:m+' '+JSON.stringify(res.data||{})}},'*');}catch(e){}" +
            "send(cb,res);return true;}};" +
            "})()";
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

async function handleOppoBridgeResponse(context, request, response, subPath) {
        try {
        const state = await loadState();
        const gid = resolveGameId((isPlainObject(state.pendingOppoWeb) && state.pendingOppoWeb.gameId) || state.redirectGame || state.panelGame);
        const slotBody = takeCtxSlot(context, "oppoBridgeBody", 60000);
        const rawBody = (typeof slotBody === "string" && slotBody)
            ? slotBody
            : ((context && typeof context.__fakeOrigBody === "string" && context.__fakeOrigBody) ? context.__fakeOrigBody : readReqBodyText(request));
        let body = {};
        try { body = JSON.parse(rawBody || "{}"); } catch (_) {}
            if (subPath === "/qr_api" || subPath === "/log") {
                const outB = await handleOppoBridgeAction(state, gid, subPath, body);
                if (outB && outB.__status) delete outB.__status;
                return setJsonResponse(response, 200, outB);
            }
            if (subPath === "/auth_verify") {
                const dev = ensureOppoDevice(state, gid, "");
                const verifyUrl = await oppoBuildVerifyUrl(dev, body);
                return setJsonResponse(response, 200, { ok: true, verifyUrl });
            }
            if (subPath === "/complete") {
                const res = await Promise.race([
                    completeOppoWebLogin(state, (body && typeof body.gameId === "string" && getGame(body.gameId)) ? resolveGameId(body.gameId) : gid, body.loginResp || body),
                    new Promise((_, rej) => setTimeout(() => rej(new Error("OPPO 登录保存超时（24秒），请点刷新二维码重试或改用页面登录")), 24000)),
                ]);
                return setJsonResponse(response, 200, res);
            }
            return setJsonResponse(response, 404, { ok: false, error: "not_found" });
        } catch (err) {
            return setJsonResponse(response, 200, { ok: false, error: formatErr(err) });
        }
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

async function handleOppoWebResponse(url, response) {
        if (/^https:\/\/id\.heytap\.com\/identify-engine-web(?:[/?#]|$)/i.test(url)) return handleOppoIdentifyHtmlResponse(response);
        if (!/^https:\/\/muc\.heytap\.com\/account-external-sdk\/login(?:\/|[?#]|$)/i.test(url)) return response;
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

let oppoBizPkg = String(oc.pkgHost || "com.heytap.htms");
