// ============================================================================
// 原样代码提取归档（仅作扫码项目源码与来源查阅，不单独运行）
// 提取来源：proxypin/netease-ios-all-channels.js（版本 QQ-1322）中 16 个 vivo 扫码/桥接/换票/小号核心完整函数声明
// 说明：通过 JS 语法树（AST）按完整语法单元原样切出，未改动任何业务逻辑。
// 完整可直接导入使用的正式运行脚本见仓库根目录 proxypin/ 文件夹。
// 许可协议：GPL-3.0-only（与原项目一致）。
// ============================================================================

function vivoSleep(ms) {
            if (typeof setTimeout !== "function") return Promise.resolve();
            return new Promise((resolve) => setTimeout(resolve, ms));
        }

async function vivoFetchHop(url, jar, method, headers, body, timeoutMs) {
        const h = Object.assign({}, headers || {});
        const ck = serializeCookies(jar || {});
        if (ck) h.Cookie = ck;
        const upper = String(method || "GET").toUpperCase();
        const opts = { method: upper, headers: h };
        if (upper === "POST" || upper === "PUT" || upper === "PATCH") opts.body = typeof body === "string" ? body : "";
        const tMs = (timeoutMs && timeoutMs > 0) ? timeoutMs : 8000;
        const run = () => Promise.race([
            fetch(url, opts),
            new Promise((_, rej) => setTimeout(() => rej(new Error("fetch_timeout_" + tMs)), tMs)),
        ]);
        const resp = await run();
        let text = "";
        try {
            if (resp && typeof resp.text === "function") {
                const t = await Promise.race([
                    Promise.resolve().then(() => resp.text()),
                    new Promise((_, rej) => setTimeout(() => rej(new Error("body_timeout")), 5000)),
                ]);
                if (typeof t === "string") text = t;
            }
        } catch (_) {}
        if (!text && resp && Array.isArray(resp.body) && resp.body.length > 0) {
            try { text = bytesToUtf8(resp.body); } catch (_) {}
        }
        const outHeaders = extractFetchHeaders(resp && resp.headers);
        const newJar = mergeSetCookies(jar || {}, outHeaders);
        let respUrl = "";
        try { respUrl = String(resp && resp.url || ""); } catch (_) {}
        return { statusCode: Number(resp && resp.status || 0), headers: outHeaders, body: text, jar: newJar, url: respUrl };
    }

async function vivoHandleQrApi(state, gid, body) {
        const path = String(body.path || "");
        if (!/^\/pass\/QRCode\/login\/(?:generateQRCode|checkQRCodeState|checkUserConfirm)$/.test(path)) {
            return { ok: false, error: "bad_path", __status: 400 };
        }
        const pq = isPlainObject(state.pendingVivoQr) ? state.pendingVivoQr : {};
        const jar = isPlainObject(pq.cookies) ? pq.cookies : {};
        const h = {
            "Accept": "application/json, text/plain, */*",
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
            "User-Agent": CHANNEL_COMMON.vivo.ua,
            "Origin": "https://passport.vivo.com.cn",
            "Referer": "https://passport.vivo.com.cn/",
        };
        const ck = serializeCookies(jar);
        if (ck) h.Cookie = ck;
        const out = await vivoFetchHop("https://passport.vivo.com.cn" + path, jar, "POST", h, String(body.body || ""), 5500);
        state.pendingVivoQr = Object.assign({ gameId: gid, createdAt: Date.now() }, pq, { gameId: gid, cookies: out.jar });
        saveState(state);
        if (Number(out.statusCode) !== 200 || !out.body) {
            return { ok: false, error: "VIVO接口请求失败(status=" + Number(out.statusCode) + ")", status: out.statusCode, body: out.body || "" };
        }
        return { ok: true, status: out.statusCode, body: out.body };
    }

function vivoCbOpenId(query) {
        const q = query || {};
        return String(q.openid || q.openId || q.open_id || q.openID || q.uid || "").trim();
    }

async function vivoFetchSubAccounts(cfg, cookies) {
        const url = CHANNEL_COMMON.vivo.getBaseUrl + "?gamePackage=" + quoteStrict(cfg.package_name);
        const resp = await fetchDirect(url, "GET", {
            Cookie: serializeCookies(cookies),
            "User-Agent": CHANNEL_COMMON.vivo.ua,
        }, null, 6500);
        const newCookies = mergeSetCookies(cookies, resp.headers);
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

async function vivoUseSubAccount(cfg, cookies, subOpenId) {
        const resp = await fetchDirect(CHANNEL_COMMON.vivo.useUrl, "POST", {
            "Content-Type": "application/x-www-form-urlencoded",
            Cookie: serializeCookies(cookies),
            "User-Agent": CHANNEL_COMMON.vivo.ua,
        }, encodeForm({
            noLoading: "true",
            subOpenId,
            gamePackage: cfg.package_name,
        }), 6500);
        const newCookies = mergeSetCookies(cookies, resp.headers);
        let d = {};
        try { d = JSON.parse(resp.body || "{}"); } catch (_) {}
        if (d.code !== 0 || !d.data) {
            return { ok: false, cookies: newCookies, code: d.code, msg: String((d.msg && typeof d.msg === "object") ? (d.msg.showMsg || d.msg.stat || "") : (d.msg || d.message || "")), raw: String(resp.body || "").slice(0, 400), http: resp.statusCode };
        }
        return { ok: true, openToken: String(d.data), cookies: newCookies };
    }

async function vivoFinalizeLogin(state, gid, query, cookies) {
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "nearme_vivo");
        if (!cfg) return { ok: false, error: "当前游戏未配置 VIVO 渠道" };
        let info = null;
        for (let vAttempt = 0; vAttempt < 2; vAttempt++) {
            if (vAttempt > 0) await vivoSleep(500);
            info = await vivoFetchSubAccounts(cfg, (vAttempt > 0 && info && info.cookies) ? info.cookies : cookies);
            if (info && info.ok && isPlainObject(info.data)) break;
        }
        if (!info || !info.ok || !isPlainObject(info.data)) {
            const detail = "HTTP " + (info.http === undefined ? "?" : info.http)
                + " code=" + (info.code === undefined ? "?" : info.code)
                + (info.msg ? " msg=" + info.msg : "")
                + (info.raw ? " raw=" + String(info.raw).slice(0, 180) : "");
            return { ok: false, error: "VIVO 登录成功但拉取小号失败", detail };
        }
        cookies = info.cookies || cookies;
        const rawSubs = Array.isArray(info.data.subAccounts) ? info.data.subAccounts
            : (Array.isArray(info.data.subAccountList) ? info.data.subAccountList
            : (Array.isArray(info.data.subList) ? info.data.subList
            : (Array.isArray(info.data.list) ? info.data.list : [])));
        let subs = rawSubs.map((s) => ({
            subOpenId: String(s.subOpenId || s.openId || s.subOpenid || ""),
            nickName: String(s.nickName || s.nick || "默认帐号"),
        })).filter((s) => s.subOpenId);
        const openId = String(info.data.openId || vivoCbOpenId(query) || "").trim();
        if (!openId) {
            return { ok: false, error: "VIVO 未返回 openid", detail: String(info.raw || "").slice(0, 240) };
        }
        const fallbackToken = String(info.data.openToken || info.data.token || "");
        if (subs.length === 0) {
            if (fallbackToken) {
                subs = [{ subOpenId: openId, nickName: String(info.data.nickName || "默认帐号") }];
            } else {
                return { ok: false, error: "未找到可用的 VIVO 小号", detail: String(info.raw || "").slice(0, 240) };
            }
        }

        const gs = getGameState(state, gid);
        const prev = findChannelCredById(gs, "nearme_vivo", openId) || {};
        const chosen = subs.find((s) => s.subOpenId === prev.subOpenId) || subs[0];
        let useRes = { ok: false, cookies };
        if (!(subs.length === 1 && chosen.subOpenId === openId && fallbackToken)) {
            try {
                useRes = await vivoUseSubAccount(cfg, cookies, chosen.subOpenId);
                if (!useRes.ok) {
                    await vivoSleep(300);
                    useRes = await vivoUseSubAccount(cfg, useRes.cookies || cookies, chosen.subOpenId);
                }
            } catch (_) {}
            cookies = useRes.cookies || cookies;
        }
        const openToken = useRes.ok ? useRes.openToken : fallbackToken;
        if (!openToken) {
            const detail = "HTTP " + (useRes.http === undefined ? "?" : useRes.http)
                + " code=" + (useRes.code === undefined ? "?" : useRes.code)
                + (useRes.msg ? " msg=" + useRes.msg : "")
                + (useRes.raw ? " raw=" + String(useRes.raw).slice(0, 180) : "");
            return { ok: false, error: "VIVO 获取游戏票据失败", detail };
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
        saveState(state);
        notify((game ? game.name : gid) + " VIVO 登录成功", cred.nick, "共 " + subs.length + " 个小号，可在面板切换");
        return { ok: true, gid, nick: cred.nick, count: subs.length, gameName: game ? game.name : gid };
    }

async function vivoHandleComplete(state, gid, body) {
        const t0 = Date.now();
        const cfg = getChannelCfg(gid, "nearme_vivo");
        if (!cfg) return { ok: false, error: "当前游戏未配置 VIVO 渠道" };
        const pq = isPlainObject(state.pendingVivoQr) ? state.pendingVivoQr : {};
        if (!isPlainObject(pq.cookies) && !(Array.isArray(body.multiDomain) && body.multiDomain.length)) {
            return { ok: false, error: "VIVO 会话已失效，请刷新二维码重新扫码" };
        }
        let jar = isPlainObject(pq.cookies) ? Object.assign({}, pq.cookies) : {};
        let domains = Array.isArray(body.multiDomain) ? body.multiDomain.slice(0, 8) : [];
        // 优先投递 joint.vivo.com.cn（决定小号接口 Cookie 是否就绪）
        domains.sort((a, b) => {
            const sa = String(a && a.reqPath || "").indexOf("joint.vivo.com.cn") >= 0 ? 0 : 1;
            const sb = String(b && b.reqPath || "").indexOf("joint.vivo.com.cn") >= 0 ? 0 : 1;
            return sa - sb;
        });
        for (const d of domains) {
            if (!isPlainObject(d) || !d.reqPath || !d.ticket) continue;
            if (Date.now() - t0 > 8000) break;
            try {
                const reqUrl = vivoResolveUrl("https://passport.vivo.com.cn/", d.reqPath);
                const form = encodeForm({ ticket: String(d.ticket) });
                const r = await vivoFetchHop(reqUrl, jar, "POST", {
                    "Accept": "application/json, text/plain, */*",
                    "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                    "X-Requested-With": "XMLHttpRequest",
                    "User-Agent": CHANNEL_COMMON.vivo.ua,
                    "Origin": "https://passport.vivo.com.cn",
                    "Referer": "https://passport.vivo.com.cn/",
                }, form, 4500);
                jar = r.jar;
            } catch (_) {}
        }
        state.pendingVivoQr = Object.assign({}, pq, { gameId: gid, cookies: jar });
        saveState(state);

        let param = String(body.parameter || "").trim();
        if (!param || param.indexOf("client_id=") < 0) {
            const idx = CHANNEL_COMMON.vivo.loginUrl.indexOf("?");
            param = idx >= 0 ? CHANNEL_COMMON.vivo.loginUrl.slice(idx + 1) : "client_id=67&redirect_uri=https%3A%2F%2Fjoint.vivo.com.cn%2Fgame-subaccount-login%3Ffrom%3Dlogin";
        }
        let url = "https://passport.vivo.com.cn/v3/web/login/authorize?" + param;
        let callbackUrl = "";
        let lastDetail = "";
        for (let hop = 0; hop < 3; hop++) {
            if (Date.now() - t0 > 13000) break;
            if (/^https:\/\/joint\.vivo\.com\.cn\/game-subaccount-login/i.test(url)) { callbackUrl = url; break; }
            let res;
            try {
                res = await vivoFetchHop(url, jar, "GET", {
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                    "User-Agent": CHANNEL_COMMON.vivo.ua,
                    "Referer": "https://passport.vivo.com.cn/",
                }, null, 5000);
            } catch (e) {
                lastDetail = "authorize: " + formatErr(e).slice(0, 80);
                break;
            }
            jar = res.jar;
            const loc = getHeader(res.headers, "Location");
            let next = "";
            if (loc) next = vivoResolveUrl(url, loc);
            else if (res.url && res.url !== url) next = res.url;
            const bodyStr = String(res.body || "");
            const bm = /https:\/\/joint\.vivo\.com\.cn\/game-subaccount-login[^\s"'<>\\]*/.exec(bodyStr);
            if (bm && bm[0]) callbackUrl = bm[0].replace(/&amp;/g, "&");
            else if (next && /^https:\/\/joint\.vivo\.com\.cn\/game-subaccount-login/i.test(next)) callbackUrl = next;
            if (callbackUrl) break;
            if (next && next !== url && !/^https:\/\/joint\.vivo\.com\.cn/i.test(next)) { url = next; continue; }
            lastDetail = "authorize HTTP " + res.statusCode;
            break;
        }

        state.pendingVivoQr = Object.assign({}, pq, { gameId: gid, cookies: jar });
        saveState(state);

        const q = callbackUrl ? vivoQueryFromUrl(callbackUrl) : {};
        if (!vivoCbOpenId(q)) {
            const fallbackOid = String(body.openId || jar.openid || jar.openId || jar.open_id || "").trim();
            if (fallbackOid) q.openid = fallbackOid;
        }
        const out = await vivoFinalizeLogin(state, gid, q, jar);
        if (out.ok) {
            out.redirectUrl = PANEL_BASE + "?game=" + encodeURIComponent(gid) + "&msg=vivo_ok";
            state.pendingVivoQr = null;
            saveState(state);
        } else {
            out.detail = String(out.detail || "") + (lastDetail ? " | " + lastDetail : "");
            out.detail = String(out.detail || "").slice(0, 220);
        }
        return out;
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

async function runVivoBridge(state, q, fallbackGid, response) {
        let body = {};
        try { body = JSON.parse(q.__vivo_bridge || "{}"); } catch (_) {}
        const sub = String(q.sub || "");
        const bridgeGid = resolveGameId((body && body.gameId) || (isPlainObject(state.pendingVivoQr) && state.pendingVivoQr.gameId) || fallbackGid);
        let out;
        try {
            if (sub === "/qr_api") out = await vivoHandleQrApi(state, bridgeGid, body);
            else if (sub === "/complete") out = await Promise.race([vivoHandleComplete(state, bridgeGid, body), new Promise((_, rej) => setTimeout(() => rej(new Error("VIVO完成登录超时，请重新扫码")), 28000))]);
            else out = { ok: false, error: "not_found", __status: 404 };
        } catch (err) {
            out = { ok: false, error: "VIVO桥接异常: " + formatErr(err).slice(0, 100), __status: 200 };
        }
        const code = out && out.__status ? out.__status : 200;
        if (out) delete out.__status;
        return setJsonResponse(response, code, out);
    }

async function handleVivoCallbackResponse(qs, request, response) {
        const query = parseQuery(qs || "");
        if (!query.openid) query.openid = String(query.openId || query.open_id || "").trim();
        if (!query.openid) return response;

        const reqCookie = getHeader(request.headers, "Cookie");
        const state = await loadState();
        const pvNow = Date.now();
        const pvLoginG = (isPlainObject(state.pendingVivoLogin) && pvNow - Number(state.pendingVivoLogin.createdAt || 0) < 15 * 60 * 1000) ? state.pendingVivoLogin.gameId : "";
        const pvQrG = (isPlainObject(state.pendingVivoQr) && pvNow - Number(state.pendingVivoQr.createdAt || 0) < 15 * 60 * 1000) ? state.pendingVivoQr.gameId : "";
        const gid = resolveGameId(query.game || pvLoginG || pvQrG || state.redirectGame || state.panelGame);
        const game = getGame(gid);
        const cfg = getChannelCfg(gid, "nearme_vivo");
        if (!cfg) {
            return setHtmlResponse(response, 200, "<h3>当前游戏未配置 VIVO 渠道</h3><p><a href='" + PANEL_BASE + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
        }
        let cookies = mergeSetCookies(parseCookieString(reqCookie), response.headers || {});
        const retryCount = parseInt(query._vretry || "0", 10) || 0;
        const info = await vivoFetchSubAccountsWithRetry(cfg, cookies);
        if (!info.ok || !Array.isArray(info.data.subAccounts) || info.data.subAccounts.length === 0) {
            log("vivo_subaccounts_fail", "gid=" + gid + " retry=" + retryCount + " http=" + info.http + " code=" + info.code + " cookies=" + Object.keys(cookies).length);
            if (retryCount < 2) return setHtmlResponse(response, 200, vivoRetryHtml(retryCount + 1));
            return setHtmlResponse(response, 200, vivoFailHtml(gid, info));
        }
        cookies = info.cookies;
        const subs = info.data.subAccounts.map((s) => ({
            subOpenId: String(s.subOpenId || ""),
            nickName: String(s.nickName || "默认帐号"),
        })).filter((s) => s.subOpenId);
        if (subs.length === 0) {
            return setHtmlResponse(response, 200, "<h3>未找到可用的 VIVO 小号</h3><p><a href='" + PANEL_BASE + "?game=" + encodeURIComponent(gid) + "'>返回控制面板</a></p>");
        }

        const gs = getGameState(state, gid);
        const openId = String(info.data.openId || query.openid);
        const prev = findChannelCredById(gs, "nearme_vivo", openId) || {};
        const chosen = subs.find((s) => s.subOpenId === prev.subOpenId) || subs[0];
        let useRes = { ok: false, openToken: "", cookies };
        try {
            useRes = await vivoUseSubAccount(cfg, cookies, chosen.subOpenId);
            if (!useRes.ok) {
                await vivoSleep(300);
                useRes = await vivoUseSubAccount(cfg, useRes.cookies || cookies, chosen.subOpenId);
            }
        } catch (_) {}
        cookies = useRes.cookies || cookies;

        const cred = {
            openId,
            nick: String(info.data.nickName || "") + "-" + chosen.nickName,
            subOpenId: chosen.subOpenId,
            openToken: useRes.ok ? useRes.openToken : "",
            subAccounts: subs,
            cookies,
            updatedAt: Date.now(),
        };
        saveChannelCred(gs, "nearme_vivo", cred);
        gs.activeMode = "nearme_vivo";
        state.panelGame = gid;
        state.pendingVivoLogin = null;
        saveState(state);
        notify((game ? game.name : gid) + " VIVO 登录成功", cred.nick, "共 " + subs.length + " 个小号，可在面板切换");
        return setRedirectResponse(response, PANEL_BASE + "?game=" + encodeURIComponent(gid) + "&msg=vivo_ok");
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
