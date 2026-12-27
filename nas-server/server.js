#!/usr/bin/env node
"use strict";

/**
 * ProxyPin 网易脚本 NAS 同款远程更新与镜像服务（零第三方依赖，Node 20+）
 * 对标作者 publish-r2.mjs 的镜像分发逻辑 + 本地自动备份/恢复/语法校验/原子发布。
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const vm = require("node:vm");

const PORT = Number(process.env.PORT || 8899);
const MODE = String(process.env.MODE || "custom").trim().toLowerCase() === "mirror" ? "mirror" : "custom";
const SYNC_UPSTREAM_DEFAULT = MODE === "mirror" ? "true" : "false";
const SYNC_UPSTREAM = String(process.env.SYNC_UPSTREAM || SYNC_UPSTREAM_DEFAULT).trim().toLowerCase() === "true";
const SYNC_INTERVAL_MINUTES = Math.max(2, Number(process.env.SYNC_INTERVAL_MINUTES || 10) || 10);
const PUBLIC_BASE_URL = String(process.env.PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");
const ADMIN_TOKEN = String(process.env.ADMIN_TOKEN || "").trim();
const BACKUP_KEEP = Math.max(3, Number(process.env.BACKUP_KEEP || 20) || 20);

const UPSTREAM_URLS = [
  process.env.UPSTREAM_JSON_URL || "https://raw.githubusercontent.com/Naptila/netease-android/main/proxypin/netease-ios-all-channels.json",
  process.env.UPSTREAM_MIRROR_JSON_URL || "https://dl.naptila.cc/netease/proxypin/netease-ios-all-channels.json",
];

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const ACTIVE_DIR = path.join(DATA_DIR, "active");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const SEED_DIR = path.join(__dirname, "seed");

const MOUNT_PREFIX = "/netease/proxypin";
const JS_FILENAME = "netease-ios-all-channels.js";
const JSON_FILENAME = "netease-ios-all-channels.json";

let syncInProgress = false;
let syncTimer = null;

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function sha256(textOrBuf) {
  return crypto.createHash("sha256").update(textOrBuf).digest("hex");
}

function atomicWrite(filePath, content) {
  const tmp = filePath + ".tmp-" + process.pid + "-" + Date.now();
  fs.writeFileSync(tmp, content, "utf8");
  fs.renameSync(tmp, filePath);
}

function defaultState() {
  return {
    createdAt: new Date().toISOString(),
    lastSyncAt: null,
    lastSource: null,
    lastResult: "initialized",
    upstreamRemoteUrl: null,
    logs: [],
  };
}

function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    if (!s || typeof s !== "object" || !Array.isArray(s.logs)) return defaultState();
    return s;
  } catch (_) {
    return defaultState();
  }
}

function saveState(s) {
  atomicWrite(STATE_FILE, JSON.stringify(s, null, 2));
}

function logEvent(msg, extra) {
  const s = loadState();
  const entry = { time: new Date().toISOString(), msg: String(msg) };
  if (extra !== undefined) entry.extra = extra;
  s.logs.unshift(entry);
  if (s.logs.length > 80) s.logs.length = 80;
  saveState(s);
}

function validateScript(code) {
  if (typeof code !== "string" || code.trim().length < 1000) {
    throw new Error("脚本内容过短或为空，拒绝发布（可能是下载到了错误页）");
  }
  if (/<html[\s>]/i.test(code.slice(0, 500))) {
    throw new Error("脚本内容像 HTML 网页而不是 JS 代码，拒绝发布");
  }
  if (!code.includes("onRequest") || !code.includes("onResponse")) {
    throw new Error("脚本缺少 onRequest / onResponse 入口函数，拒绝发布");
  }
  new vm.Script(code, { filename: "netease-ios-all-channels.js" });
  return true;
}

function metaFile() {
  return path.join(ACTIVE_DIR, "meta.json");
}

function scriptFile() {
  return path.join(ACTIVE_DIR, "script.js");
}

function readMeta() {
  try {
    const m = JSON.parse(fs.readFileSync(metaFile(), "utf8"));
    if (m && typeof m === "object" && typeof m.url === "string") return m;
  } catch (_) {}
  // fallback to seed meta
  try {
    const arr = JSON.parse(fs.readFileSync(path.join(SEED_DIR, "custom.json"), "utf8"));
    return arr[0];
  } catch (_) {
    return null;
  }
}

function currentScript() {
  return fs.readFileSync(scriptFile(), "utf8");
}

function currentInfo() {
  const code = currentScript();
  const meta = readMeta();
  let versionLabel = extractVersionLabel(code, "", /QQ-\d+/);
  if (versionLabel === "未标注") {
    const vm2 = /脚本版本[^\n<]{0,40}/.exec(code);
    if (vm2) versionLabel = vm2[0];
  }
  return {
    mode: MODE,
    syncUpstream: SYNC_UPSTREAM,
    bytes: Buffer.byteLength(code, "utf8"),
    sha256: sha256(code),
    sha256Short: sha256(code).slice(0, 12),
    versionLabel,
    name: meta ? meta.name : "ProxyPin Script",
    state: loadState(),
  };
}

function backupCurrent(reason) {
  if (!fs.existsSync(scriptFile())) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  let dir = path.join(BACKUP_DIR, stamp);
  let i = 1;
  while (fs.existsSync(dir)) {
    dir = path.join(BACKUP_DIR, stamp + "-" + i++);
  }
  ensureDir(dir);
  fs.copyFileSync(scriptFile(), path.join(dir, "script.js"));
  fs.copyFileSync(metaFile(), path.join(dir, "meta.json"));
  const meta = readMeta();
  const code = fs.readFileSync(path.join(dir, "script.js"), "utf8");
  fs.writeFileSync(path.join(dir, "info.json"), JSON.stringify({
    time: new Date().toISOString(),
    reason: String(reason || "backup"),
    sha256: sha256(code),
    bytes: Buffer.byteLength(code, "utf8"),
    name: meta ? meta.name : "",
  }, null, 2), "utf8");

  // prune old backups (listBackups is newest-first)
  const remain = listBackups();
  while (remain.length > BACKUP_KEEP) {
    const v = remain.shift();
    try { fs.rmSync(path.join(BACKUP_DIR, v.id), { recursive: true, force: true }); } catch (_) { break; }
  }
  return path.basename(dir);
}

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter((d) => {
      try { return fs.statSync(path.join(BACKUP_DIR, d)).isDirectory(); } catch (_) { return false; }
    })
    .sort()
    .reverse()
    .map((id) => {
      let info = {};
      try { info = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, id, "info.json"), "utf8")); } catch (_) {}
      return { id, ...info };
    });
}

function publish(code, metaPatch, reason) {
  validateScript(code);
  const prev = currentScript();
  const prevHash = sha256(prev);
  const nextHash = sha256(code);
  const prevMeta = readMeta();
  let nextMeta = Object.assign({}, prevMeta || {}, metaPatch || {});
  nextMeta.enabled = true;
  if (metaPatch && typeof metaPatch.script === "string") delete nextMeta.script;

  if (prevHash === nextHash) {
    // content unchanged; still keep latest meta regex/name if provided
    atomicWrite(metaFile(), JSON.stringify(nextMeta, null, 2));
    return { changed: false, sha256: nextHash, backupId: null };
  }

  const backupId = backupCurrent(reason || "publish");
  atomicWrite(scriptFile(), code);
  atomicWrite(metaFile(), JSON.stringify(nextMeta, null, 2));
  return { changed: true, sha256: nextHash, backupId };
}

function seedIfNeeded() {
  ensureDir(DATA_DIR);
  ensureDir(ACTIVE_DIR);
  ensureDir(BACKUP_DIR);
  if (!fs.existsSync(scriptFile()) || !fs.existsSync(metaFile())) {
    const seedCode = fs.readFileSync(path.join(SEED_DIR, "custom.js"), "utf8");
    const seedJson = JSON.parse(fs.readFileSync(path.join(SEED_DIR, "custom.json"), "utf8"))[0];
    validateScript(seedCode);
    atomicWrite(scriptFile(), seedCode);
    const meta = Object.assign({}, seedJson);
    delete meta.script;
    atomicWrite(metaFile(), JSON.stringify(meta, null, 2));
    logEvent("首次启动：已从内置种子初始化脚本（QQ-1292 定制版）");
  }
}

function baseUrlFor(req) {
  if (PUBLIC_BASE_URL) return PUBLIC_BASE_URL;
  const host = (req && req.headers && req.headers.host) ? req.headers.host : ("127.0.0.1:" + PORT);
  return "http://" + host;
}

function buildImportJson(req) {
  const code = currentScript();
  const meta = readMeta();
  const base = baseUrlFor(req);
  // 对标作者镜像 json：保留 inline script 作为本地兜底缓存，同时 remoteUrl 指向 NAS 的 .js
  const out = [{
    enabled: true,
    name: meta.name || "网易多渠道·NAS自托管",
    url: meta.url,
    remoteUrl: base + MOUNT_PREFIX + "/" + JS_FILENAME + (function () { const v = extractVersionLabel(code, "", /QQ-\d+/); return v && v !== "未标注" ? "?v=" + encodeURIComponent(v) : ""; })(),
    script: code,
  }];
  if (meta.scriptPath) out[0].scriptPath = meta.scriptPath;
  return out;
}

async function fetchJsonWithTimeout(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "proxypin-nas-mirror/1.0" } });
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    return JSON.parse(await resp.text());
  } finally {
    clearTimeout(t);
  }
}

async function syncFromAuthorUpstream() {
  if (syncInProgress) return { ok: false, skipped: true, error: "已有同步任务正在执行" };
  syncInProgress = true;
  try {
    let lastErr = null;
    for (const url of UPSTREAM_URLS) {
      try {
        const arr = await fetchJsonWithTimeout(url, 20000);
        if (!Array.isArray(arr) || !arr[0] || typeof arr[0].script !== "string") {
          throw new Error("上游 JSON 结构不正确");
        }
        const item = arr[0];
        validateScript(item.script);
        const patch = { name: item.name, url: item.url, script: undefined };
        delete patch.script;
        const res = publish(item.script, { name: item.name, url: item.url }, "sync-upstream");
        const st = loadState();
        st.lastSyncAt = new Date().toISOString();
        st.lastSource = url;
        st.upstreamRemoteUrl = item.remoteUrl || null;
        st.lastResult = res.changed ? ("已更新到新版本，旧版备份 " + res.backupId) : "上游无变化";
        saveState(st);
        logEvent("上游同步成功（" + (res.changed ? "有更新" : "无变化") + "）", { url, sha256: res.sha256.slice(0, 12), backupId: res.backupId });
        return Object.assign({ ok: true, source: url }, res);
      } catch (e) {
        lastErr = e;
        logEvent("上游同步源失败，尝试下一个源", { url, error: String(e.message || e) });
      }
    }
    const st = loadState();
    st.lastSyncAt = new Date().toISOString();
    st.lastResult = "同步失败（保留当前可用版本）：" + (lastErr ? lastErr.message : "unknown");
    saveState(st);
    logEvent("上游同步全部失败，已保留现有脚本", String(lastErr && lastErr.message));
    return { ok: false, error: String(lastErr && lastErr.message || lastErr) };
  } finally {
    syncInProgress = false;
  }
}

function extractScriptFromUpload(buf, filename, contentType) {
  const text = buf.toString("utf8");
  const isJson = /\.json$/i.test(filename || "") || (contentType || "").includes("json") || text.trim().startsWith("[") || text.trim().startsWith("{");
  if (isJson) {
    const parsed = JSON.parse(text);
    let item = null;
    if (Array.isArray(parsed) && parsed[0]) item = parsed[0];
    else if (parsed && Array.isArray(parsed.list) && parsed.list[0]) item = parsed.list[0];
    else if (parsed && typeof parsed.script === "string") item = parsed;
    if (item && typeof item.script === "string" && item.script.trim()) {
      return { code: item.script, metaPatch: { name: item.name, url: item.url, scriptPath: undefined } };
    }
    // 可能是 ProxyPin 完整导出 {list:[{...}]} 不含 inline script 的情况 -> 不支持
    throw new Error("JSON 中没有找到内联 script 代码");
  }
  return { code: text, metaPatch: null };
}

function parseCookies(req) {
  const out = {};
  const raw = (req && req.headers && req.headers.cookie) || "";
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try { out[k] = decodeURIComponent(v); } catch (_) { out[k] = v; }
  }
  return out;
}

function tokenEq(a, b) {
  const sa = String(a || ""), sb = String(b || "");
  if (!sa || !sb || sa.length !== sb.length) return false;
  const ha = crypto.createHash("sha256").update(sa).digest();
  const hb = crypto.createHash("sha256").update(sb).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function isHttpsReq(req) {
  return String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase() === "https" || !!(req.socket && req.socket.encrypted);
}

const loginFailMap = new Map();
function clientIp(req) {
  const xff = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xff || String((req.socket && req.socket.remoteAddress) || "unknown");
}
function loginRateOk(ip) {
  const now = Date.now();
  const arr = (loginFailMap.get(ip) || []).filter((t) => now - t < 60000);
  loginFailMap.set(ip, arr);
  return arr.length < 15;
}
function recordLoginFail(ip) {
  const now = Date.now();
  const arr = (loginFailMap.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  loginFailMap.set(ip, arr);
  if (loginFailMap.size > 5000) {
    for (const k of loginFailMap.keys()) { loginFailMap.delete(k); if (loginFailMap.size <= 2500) break; }
  }
}

function authOk(req, urlObj) {
  if (!ADMIN_TOKEN) return true;
  const cookies = parseCookies(req);
  const cands = [
    (urlObj && urlObj.searchParams && urlObj.searchParams.get("token")) || "",
    req.headers["x-admin-token"] || "",
    cookies.admin_token || "",
  ];
  for (const t of cands) { if (t && tokenEq(t, ADMIN_TOKEN)) return true; }
  return false;
}

function isLocalHealthReq(req) {
  const ra = String((req && req.socket && req.socket.remoteAddress) || "");
  return ra === "127.0.0.1" || ra === "::1" || ra === "::ffff:127.0.0.1";
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj, null, 2);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

function sendHtml(res, status, html) {
  res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Length": Buffer.byteLength(html) });
  res.end(html);
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}


// ── 三平台模块管理（Quantumult X / Shadowrocket / Loon）与公开门户 ──────────────
const MODULE_DEFS = {
  quantumultx: {
    key: "quantumultx", label: "Quantumult X", badge: "QX 重写引用 (.conf)",
    mount: "/netease/quantumultx", jsName: "netease-ios-all-channels.js",
    cfgName: "netease-ios-all-channels.conf", cfgExt: ".conf", versionRe: /QX-\d+/,
  },
  shadowrocket: {
    key: "shadowrocket", label: "Shadowrocket", badge: "SR 模块 (.sgmodule)",
    mount: "/netease/shadowrocket", jsName: "netease-ios-all-channels.js",
    cfgName: "netease-ios-all-channels.sgmodule", cfgExt: ".sgmodule", versionRe: /SR-\d+/,
  },
  loon: {
    key: "loon", label: "Loon", badge: "Loon 插件 (.plugin)",
    mount: "/netease/loon", jsName: "netease-ios-all-channels.js",
    cfgName: "netease-ios-all-channels.plugin", cfgExt: ".plugin", versionRe: /LN-\d+/,
  },
};

function modRoot(key) { return path.join(DATA_DIR, "modules", key); }
function modActiveDir(key) { return path.join(modRoot(key), "active"); }
function modBackupDir(key) { return path.join(modRoot(key), "backups"); }
function modScriptPath(key) { return path.join(modActiveDir(key), "netease-ios-all-channels.js"); }
function modCfgPath(key) { return path.join(modActiveDir(key), MODULE_DEFS[key].cfgName); }
function modMetaPath(key) { return path.join(modActiveDir(key), "meta.json"); }
function modStateFile(key) { return path.join(modRoot(key), "state.json"); }

function loadModState(key) {
  try {
    const s = JSON.parse(fs.readFileSync(modStateFile(key), "utf8"));
    if (s && typeof s === "object" && Array.isArray(s.logs)) return s;
  } catch (_) {}
  return { createdAt: new Date().toISOString(), logs: [] };
}

function logModEvent(key, msg, extra) {
  const st = loadModState(key);
  const entry = { time: new Date().toISOString(), msg: String(msg) };
  if (extra !== undefined) entry.extra = extra;
  st.logs.unshift(entry);
  if (st.logs.length > 60) st.logs.length = 60;
  atomicWrite(modStateFile(key), JSON.stringify(st, null, 2));
}

function validateModuleScript(code, label) {
  if (typeof code !== "string" || code.trim().length < 1000) {
    throw new Error("脚本内容过短或为空，拒绝发布");
  }
  if (/<html[\s>]/i.test(code.slice(0, 500))) {
    throw new Error("脚本内容像 HTML 网页，拒绝发布");
  }
  if (!code.includes("$done") || (!code.includes("$persistentStore") && !code.includes("$prefs"))) {
    throw new Error("脚本缺少 QX/SR/Loon 运行时特征（$done 与持久化存储调用），拒绝发布");
  }
  new vm.Script(code, { filename: (label || "module") + "-script.js" });
  return true;
}

function validateModuleCfg(code, label) {
  if (typeof code !== "string" || code.trim().length < 80 || /<html[\s>]/i.test(code.slice(0, 500))) {
    throw new Error("模块配置文件为空或不是文本配置，拒绝发布");
  }
  if (!code.includes("script-path") && !/url\s+script-/.test(code)) {
    throw new Error("模块配置中未找到 script-path 或 url script- 规则，拒绝发布");
  }
  return true;
}

function extractVersionLabel(code, cfgText, versionRe) {
  const src = String(code || "");
  const tagRe = new RegExp("脚本版本\\s*(" + versionRe.source + ")");
  const tagM = tagRe.exec(src);
  if (tagM) return tagM[1];
  const gRe = new RegExp(versionRe.source, "g");
  let best = null, bestNum = -1, m;
  while ((m = gRe.exec(src)) !== null) {
    const num = Number(String(m[0]).split("-")[1]) || 0;
    if (num >= bestNum) { bestNum = num; best = m[0]; }
    if (m.index === gRe.lastIndex) gRe.lastIndex++;
  }
  if (best) return best;
  const cm = versionRe.exec(String(cfgText || ""));
  return cm ? cm[0] : "未标注";
}

function extractModVersion(code, cfgText, def) {
  return extractVersionLabel(code, cfgText, def.versionRe);
}

function listModBackups(key) {
  const dir = modBackupDir(key);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((d) => { try { return fs.statSync(path.join(dir, d)).isDirectory(); } catch (_) { return false; } })
    .sort().reverse()
    .map((id) => {
      let info = {};
      try { info = JSON.parse(fs.readFileSync(path.join(dir, id, "info.json"), "utf8")); } catch (_) {}
      return Object.assign({ id }, info);
    });
}

function modBackupCurrent(key, reason) {
  const sp = modScriptPath(key);
  if (!fs.existsSync(sp)) return null;
  const def = MODULE_DEFS[key];
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  let dir = path.join(modBackupDir(key), stamp);
  let i = 1;
  while (fs.existsSync(dir)) dir = path.join(modBackupDir(key), stamp + "-" + i++);
  ensureDir(dir);
  fs.copyFileSync(sp, path.join(dir, "script.js"));
  if (fs.existsSync(modCfgPath(key))) fs.copyFileSync(modCfgPath(key), path.join(dir, def.cfgName));
  if (fs.existsSync(modMetaPath(key))) fs.copyFileSync(modMetaPath(key), path.join(dir, "meta.json"));
  const code = fs.readFileSync(sp, "utf8");
  fs.writeFileSync(path.join(dir, "info.json"), JSON.stringify({
    time: new Date().toISOString(), reason: String(reason || "backup"),
    sha256: sha256(code), bytes: Buffer.byteLength(code, "utf8"),
    versionLabel: extractModVersion(code, "", def),
  }, null, 2), "utf8");
  const remain = listModBackups(key);
  while (remain.length > BACKUP_KEEP) {
    const v = remain.shift();
    try { fs.rmSync(path.join(modBackupDir(key), v.id), { recursive: true, force: true }); } catch (_) { break; }
  }
  return path.basename(dir);
}

function readModActive(key) {
  const def = MODULE_DEFS[key];
  const code = fs.existsSync(modScriptPath(key)) ? fs.readFileSync(modScriptPath(key), "utf8") : "";
  const cfg = fs.existsSync(modCfgPath(key)) ? fs.readFileSync(modCfgPath(key), "utf8") : "";
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(modMetaPath(key), "utf8")); } catch (_) {}
  return { code, cfg, meta, def };
}

function publishModule(key, patch, reason) {
  const def = MODULE_DEFS[key];
  if (!def) throw new Error("未知平台模块: " + key);
  const cur = readModActive(key);
  const nextCode = patch && typeof patch.scriptCode === "string" ? patch.scriptCode : cur.code;
  const nextCfg = patch && typeof patch.cfgCode === "string" ? patch.cfgCode : cur.cfg;
  validateModuleScript(nextCode, def.label);
  validateModuleCfg(nextCfg, def.label);
  const codeChanged = cur.code !== nextCode;
  const cfgChanged = cur.cfg !== nextCfg;
  if (codeChanged || cfgChanged) {
    const backupId = modBackupCurrent(key, reason || "module-publish");
    ensureDir(modActiveDir(key));
    if (codeChanged) atomicWrite(modScriptPath(key), nextCode);
    if (cfgChanged) atomicWrite(modCfgPath(key), nextCfg);
    const nextMeta = Object.assign({}, cur.meta || {}, (patch && patch.metaPatch) || {});
    nextMeta.versionLabel = extractModVersion(nextCode, nextCfg, def);
    nextMeta.updatedAt = new Date().toISOString();
    atomicWrite(modMetaPath(key), JSON.stringify(nextMeta, null, 2));
    logModEvent(key, (patch.reasonLabel || "发布模块更新") + (codeChanged ? "（脚本）" : "") + (cfgChanged ? "（配置）" : ""), { versionLabel: nextMeta.versionLabel, backupId });
    return { ok: true, changed: true, sha256: sha256(nextCode), backupId, versionLabel: nextMeta.versionLabel };
  }
  return { ok: true, changed: false, sha256: sha256(nextCode), backupId: null, versionLabel: extractModVersion(nextCode, nextCfg, def) };
}

function modulePublicUrls(key, req) {
  const def = MODULE_DEFS[key];
  const base = baseUrlFor(req);
  return {
    jsUrl: base + def.mount + "/" + def.jsName,
    cfgUrl: base + def.mount + "/" + def.cfgName,
  };
}

function currentModuleInfo(key, req, withPrivate) {
  const def = MODULE_DEFS[key];
  const act = readModActive(key);
  const urls = modulePublicUrls(key, req);
  const out = {
    key, label: def.label, badge: def.badge,
    jsName: def.jsName, cfgName: def.cfgName, cfgExt: def.cfgExt,
    bytes: Buffer.byteLength(act.code, "utf8"),
    sha256: act.code ? sha256(act.code) : "",
    sha256Short: act.code ? sha256(act.code).slice(0, 12) : "",
    cfgBytes: Buffer.byteLength(act.cfg, "utf8"),
    versionLabel: extractModVersion(act.code, act.cfg, def),
    jsUrl: urls.jsUrl, cfgUrl: urls.cfgUrl,
  };
  if (withPrivate) {
    out.backups = listModBackups(key).slice(0, 20);
    out.logs = (loadModState(key).logs || []).slice(0, 10);
  }
  return out;
}

function renderModuleCfg(key, req) {
  const def = MODULE_DEFS[key];
  const act = readModActive(key);
  if (!act.cfg) throw new Error("模块配置尚未初始化");
  const ver = extractModVersion(act.code, act.cfg, def);
  const jsUrl = baseUrlFor(req) + def.mount + "/" + def.jsName + "?v=" + encodeURIComponent(ver);
  return act.cfg.replace(/https?:\/\/[^\s,"']*netease-ios-all-channels\.js[^\s,"']*/g, jsUrl);
}

function seedModulesIfNeeded() {
  for (const key of Object.keys(MODULE_DEFS)) {
    try {
      if (fs.existsSync(modScriptPath(key)) && fs.existsSync(modCfgPath(key))) continue;
      const seedBase = path.join(SEED_DIR, "modules", key);
      const def = MODULE_DEFS[key];
      const seedJs = path.join(seedBase, def.jsName);
      const seedCfg = path.join(seedBase, def.cfgName);
      if (!fs.existsSync(seedJs) || !fs.existsSync(seedCfg)) continue;
      ensureDir(modActiveDir(key));
      const jsText = fs.readFileSync(seedJs, "utf8");
      const cfgText = fs.readFileSync(seedCfg, "utf8");
      validateModuleScript(jsText, def.label);
      validateModuleCfg(cfgText, def.label);
      atomicWrite(modScriptPath(key), jsText);
      atomicWrite(modCfgPath(key), cfgText);
      atomicWrite(modMetaPath(key), JSON.stringify({
        name: def.label + " 魔改全渠道模块",
        versionLabel: extractModVersion(jsText, cfgText, def),
        source: "seed:" + def.label,
        initializedAt: new Date().toISOString(),
      }, null, 2));
      logModEvent(key, "首次初始化：已从内置种子写入 " + def.label + " 模块");
    } catch (e) {
      console.error("[module-seed-error]", key, e.message || e);
    }
  }
}

function readBodyBuffer(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > (maxBytes || 30 * 1024 * 1024)) { reject(new Error("上传内容超过大小限制")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function moduleImportSchemes(cfgUrl) {
  const qxJson = JSON.stringify({ rewrite_remote: [cfgUrl + ", tag=网易多渠道魔改"] });
  const qxEnc = encodeURIComponent(qxJson);
  return {
    qxPrimary: "quantumult-x:///add-resource?remote-resource=" + qxEnc,
    qxUniversal: "https://quantumult.app/x/open-app/add-resource?remote-resource=" + qxEnc,
    srPrimary: "shadowrocket://install?module=" + encodeURIComponent(cfgUrl),
    loonPrimary: "loon://import?plugin=" + encodeURIComponent(cfgUrl),
    loonUniversal: "https://www.nsloon.com/openloon/import?plugin=" + encodeURIComponent(cfgUrl),
  };
}

function renderPortal(req) {
  const info = currentInfo();
  const base = baseUrlFor(req);
  const jsUrl = base + MOUNT_PREFIX + "/" + JS_FILENAME;
  const jsonUrl = base + MOUNT_PREFIX + "/" + JSON_FILENAME;
  const qx = currentModuleInfo("quantumultx", req, false);
  const sr = currentModuleInfo("shadowrocket", req, false);
  const ln = currentModuleInfo("loon", req, false);
  const schemesQ = moduleImportSchemes(qx.cfgUrl);
  const schemesS = moduleImportSchemes(sr.cfgUrl);
  const schemesL = moduleImportSchemes(ln.cfgUrl);
  const panelUrl = "https://mgbsdk.matrix.netease.com/netease-panel";

  const cardsHtml = [];
  cardsHtml.push(`
  <div class="card">
    <h2><span class="tag pp">ProxyPin</span> ProxyPin 脚本魔改版</h2>
    <p>版本：<code>${esc(info.versionLabel || "QQ-1321")}</code> · 大小 ${info.bytes} B · SHA256 前12位 <code>${esc(info.sha256Short)}</code> · 香港服务器 NAS 分发</p>
    <p class="note">远程脚本自动更新地址（remoteUrl）：</p><pre>${esc(jsUrl)}</pre>
    <p class="note">导入配置地址（含内联脚本兜底 + NAS 自动更新地址）：</p><pre>${esc(jsonUrl)}</pre>
    <a class="btn" href="${esc(jsonUrl)}" download>下载导入 .json</a>
    <button class="gray" onclick="copyText('${esc(jsUrl)}')">复制 .js 自动更新地址</button>
    <button class="gray" onclick="copyText('${esc(jsonUrl)}')">复制 .json 导入地址</button>
    <p class="note">用法：ProxyPin →「脚本」导入上面 .json（或 Safari 下载后导入）。更新后把脚本开关关闭再开启即可拉新。</p>
  </div>`);

  cardsHtml.push(`
  <div class="card">
    <h2><span class="tag qx">Quantumult X</span> Quantumult X 魔改重写引用</h2>
    <p><span class="badge">${esc(qx.badge)}</span> 版本 <code>${esc(qx.versionLabel)}</code> · ${qx.bytes} B · 哈希 <code>${esc(qx.sha256Short)}</code></p>
    <p class="note">重写引用订阅地址（.conf，App 内可直接更新）：</p><pre>${esc(qx.cfgUrl)}</pre>
    <a class="btn" href="${esc(schemesQ.qxPrimary)}">一键唤起 Quantumult X 并导入</a>
    <a class="btn gray" href="${esc(schemesQ.qxUniversal)}">官方通用链接打开</a>
    <button class="gray" onclick="copyText('${esc(qx.cfgUrl)}')">复制 .conf 订阅地址</button>
    <a class="btn gray" href="${esc(qx.cfgUrl)}" download>下载 .conf</a>
    <p class="note">手动导入：Quantumult X →「设置」→「重写」→「引用」→ 右上角「+」→ 粘贴上面的 .conf 订阅地址。<br>已自动包含 <code>uni_sauth</code> 与 <code>netease-panel</code> 规则；请确保重写与 HTTPS 解密（MITM）已开启。App 内脚本地址已指向本 NAS：<code>${esc(qx.jsUrl)}</code></p>
  </div>`);

  cardsHtml.push(`
  <div class="card">
    <h2><span class="tag sr">Shadowrocket</span> Shadowrocket 魔改模块</h2>
    <p><span class="badge">${esc(sr.badge)}</span> 版本 <code>${esc(sr.versionLabel)}</code> · ${sr.bytes} B · 哈希 <code>${esc(sr.sha256Short)}</code></p>
    <p class="note">模块订阅地址（.sgmodule）：</p><pre>${esc(sr.cfgUrl)}</pre>
    <a class="btn" href="${esc(schemesS.srPrimary)}">一键唤起 Shadowrocket 并安装模块</a>
    <button class="gray" onclick="copyText('${esc(sr.cfgUrl)}')">复制 .sgmodule 地址</button>
    <a class="btn gray" href="${esc(sr.cfgUrl)}" download>下载 .sgmodule</a>
    <p class="note">手动导入：Shadowrocket →「配置」→「模块」→ 右上角「+」/「添加模块」→ 粘贴 .sgmodule 地址（或在模块列表点右上角添加 URL）。请确认模块已勾选启用，且 Shadowrocket 的 HTTPS 解密与脚本运行已开启。内部脚本地址：<code>${esc(sr.jsUrl)}</code></p>
  </div>`);

  cardsHtml.push(`
  <div class="card">
    <h2><span class="tag ln">Loon</span> Loon 魔改插件</h2>
    <p><span class="badge">${esc(ln.badge)}</span> 版本 <code>${esc(ln.versionLabel)}</code> · ${ln.bytes} B · 哈希 <code>${esc(ln.sha256Short)}</code></p>
    <p class="note">插件订阅地址（.plugin）：</p><pre>${esc(ln.cfgUrl)}</pre>
    <a class="btn" href="${esc(schemesL.loonPrimary)}">一键唤起 Loon 并导入插件</a>
    <a class="btn gray" href="${esc(schemesL.loonUniversal)}">官方通用链接打开</a>
    <button class="gray" onclick="copyText('${esc(ln.cfgUrl)}')">复制 .plugin 地址</button>
    <a class="btn gray" href="${esc(ln.cfgUrl)}" download>下载 .plugin</a>
    <p class="note">手动导入：Loon →「配置」→「插件」→ 右上角「+」→ 粘贴 .plugin 插件地址并启用（请勿用“导入配置 sub”方式，那会覆盖整套配置）。启用后可在 Loon 插件页点「打开」进入面板：<code>${esc(panelUrl)}</code>（需 HTTPS 解密已开启）。内部脚本地址：<code>${esc(ln.jsUrl)}</code></p>
  </div>`);

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>网易多渠道 NAS 更新中心</title>
<style>
body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;max-width:980px;margin:22px auto;padding:0 16px;background:#f5f6f8;color:#222;line-height:1.65}
.card{background:#fff;border-radius:14px;padding:20px 22px;margin-bottom:16px;box-shadow:0 2px 10px rgba(0,0,0,.05)}
h1{font-size:22px;margin:0 0 8px}h2{font-size:18px;margin:0 0 10px}
.badge{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#e8f5e9;color:#2e7d32;margin-right:6px}
.tag{display:inline-block;padding:3px 10px;border-radius:8px;font-size:12px;color:#fff;margin-right:6px;vertical-align:2px}
.tag.pp{background:#5b6cff}.tag.qx{background:#6c3ce9}.tag.sr{background:#1677ff}.tag.ln{background:#00897b}
code,pre{background:#f2f4f7;border-radius:6px;font-family:ui-monospace,Menlo,monospace}
code{padding:2px 6px;font-size:12px}pre{padding:10px 12px;overflow-x:auto;font-size:12px;user-select:all}
button,.btn{background:#1677ff;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:14px;cursor:pointer;margin:4px 6px 4px 0;text-decoration:none;display:inline-block}
button.gray,.btn.gray{background:#607d8b}
.topbar{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
.note{color:#666;font-size:13px;word-break:break-all}
</style></head><body>
<div class="card">
  <div class="topbar">
    <div>
      <h1>网易多渠道 NAS 更新中心</h1>
      <div class="note">作者原版开源项目 Naptila 魔改分发 · 香港服务器 NAS 分发 · 四平台独立模块分区</div>
    </div>
    <a class="btn gray" href="/admin">进入管理后台（/admin）</a>
  </div>
</div>
${cardsHtml.join("\n")}
<div class="card note">
  脚本管理与渠道面板地址（在对应 App 开启脚本与 HTTPS 解密后，用 Safari 打开）：<a href="${esc(panelUrl)}">${esc(panelUrl)}</a><br>
  原作者：<a href="https://github.com/Naptila/netease-android" target="_blank" rel="noopener">Naptila / netease-android</a> · 遵循 GPL-3.0 开源协议
</div>
<script>
async function copyText(t){
  try { await navigator.clipboard.writeText(t); alert('已复制：' + t); } catch(e){ prompt('请手动复制：', t); }
}
</script>
</body></html>`;
}

function renderAdminLoginPage(errMsg) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>管理后台登录 · NAS 更新中心</title>
<style>
body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;background:#f5f6f8;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px;box-sizing:border-box}
.box{background:#fff;border-radius:16px;padding:28px 26px;max-width:380px;width:100%;box-shadow:0 4px 24px rgba(0,0,0,.08)}
h1{font-size:20px;margin:0 0 8px}p{font-size:13px;color:#666}
input{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #ccc;border-radius:10px;font-size:15px;margin:12px 0}
button{width:100%;background:#1677ff;color:#fff;border:none;border-radius:10px;padding:11px;font-size:15px;cursor:pointer}
.err{color:#d32f2f;font-size:13px;min-height:18px}
a{color:#1677ff;font-size:13px;text-decoration:none}
</style></head><body>
<form class="box" onsubmit="return doLogin(event)">
  <h1>NAS 更新中心 · 管理后台</h1>
  <p>安全入口 <code>/admin</code>。请输入管理密码（与 ADMIN_TOKEN 相同）进入后台。</p>
  <input type="password" id="pwd" placeholder="管理密码" autocomplete="current-password" autofocus required>
  <div class="err" id="err">${esc(errMsg || "")}</div>
  <button type="submit">登录后台</button>
  <p style="margin-top:14px;text-align:center"><a href="/">← 返回公开下载与导入页</a></p>
</form>
<script>
async function doLogin(e){
  e.preventDefault();
  const pwd = document.getElementById('pwd').value;
  try {
    const r = await fetch('/api/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ token: pwd }) });
    const j = await r.json();
    if (r.ok && j.ok) { location.href = '/admin'; return false; }
    document.getElementById('err').textContent = j.error || '密码错误';
  } catch(err) { document.getElementById('err').textContent = '网络错误：' + err; }
  return false;
}
</script>
</body></html>`;
}

function renderModuleAdminSections(req) {
  const htmlParts = [];
  for (const key of Object.keys(MODULE_DEFS)) {
    const def = MODULE_DEFS[key];
    const info = currentModuleInfo(key, req, true);
    const bkRows = info.backups.map((b) => `
      <tr><td>${esc(b.time || b.id)}</td><td>${esc(String(b.versionLabel || ""))}</td><td>${esc(String(b.bytes || ""))} B</td><td>${esc(b.reason || "")}</td>
      <td><button class="gray" onclick="restoreModBk('${esc(key)}','${esc(b.id)}')">恢复此备份</button></td></tr>`).join("") ||
      `<tr><td colspan="5" style="color:#888">暂无备份（每次发布新版本前自动备份旧版）</td></tr>`;
    const logItems = (info.logs || []).map((l) => `<li><span style="color:#888">${esc(l.time)}</span> ${esc(l.msg)}</li>`).join("");
    htmlParts.push(`
<div class="card">
  <h2>模块分区：<span class="tag" style="background:#1677ff">${esc(def.label)}</span> ${esc(info.badge)}</h2>
  <div>
    <span class="badge">版本：${esc(info.versionLabel)}</span>
    <span class="badge gray">大小 ${info.bytes} B</span>
    <span class="badge gray">SHA256 前12位 ${esc(info.sha256Short)}</span>
  </div>
  <p class="note">模块配置文件地址（公开下载，App 订阅/导入用）：</p><pre>${esc(info.cfgUrl)}</pre>
  <p class="note">脚本地址（公开下载，配置内部自动引用）：</p><pre>${esc(info.jsUrl)}</pre>
  <p>
    <button class="gray" onclick="copyText('${esc(info.cfgUrl)}')">复制配置地址</button>
    <a class="btn gray" href="${esc(info.cfgUrl)}" target="_blank">预览配置内容</a>
    <a class="btn gray" href="${esc(info.jsUrl)}" target="_blank">查看线上脚本</a>
  </p>
  <h2>上传/发布 ${esc(def.label)} 更新（可同时选或只选其一，自动校验与备份）</h2>
  <p class="note">脚本文件选 <code>.js</code>（须为本平台脚本格式）；配置文件选 <code>${esc(def.cfgExt)}</code>。只上传一个时另一个保持当前不变；配置里的脚本地址会自动绑定到本 NAS。</p>
  <p style="margin:6px 0">更新脚本： <input type="file" id="modJs_${esc(key)}" accept=".js"></p>
  <p style="margin:6px 0">更新配置： <input type="file" id="modCfg_${esc(key)}" accept="${esc(def.cfgExt)},.txt"></p>
  <button onclick="uploadMod('${esc(key)}')">上传并发布 ${esc(def.label)}</button>
  <span id="modMsg_${esc(key)}"></span>
  <h2 style="margin-top:14px">历史备份（最新 ${info.backups.length} 份）</h2>
  <table><tr><th>备份时间</th><th>版本</th><th>大小</th><th>触发原因</th><th>操作</th></tr>${bkRows}</table>
  <ul style="padding-left:20px;font-size:12px;color:#666;margin-top:8px">${logItems}</ul>
</div>`);
  }
  return htmlParts.join("\n");
}

function renderHome(req) {
  const info = currentInfo();
  const base = baseUrlFor(req);
  const jsUrl = base + MOUNT_PREFIX + "/" + JS_FILENAME;
  const jsonUrl = base + MOUNT_PREFIX + "/" + JSON_FILENAME;
  const st = info.state;
  const backups = listBackups().slice(0, 20);
  const tokenQ = ADMIN_TOKEN ? ("&token=" + encodeURIComponent("")) : "";

  const bkRows = backups.map((b) => `
    <tr>
      <td>${esc(b.time || b.id)}</td>
      <td>${esc(String(b.bytes || ""))} B</td>
      <td>${esc(String(b.sha256 || "").slice(0, 10))}</td>
      <td>${esc(b.reason || "")}</td>
      <td><button onclick="restoreBk('${esc(b.id)}')">恢复此备份</button></td>
    </tr>`).join("") || `<tr><td colspan="5" style="color:#888">暂无备份（每次内容变化或上传新版本前会自动备份旧版）</td></tr>`;

  const logRows = (st.logs || []).slice(0, 25).map((l) => `<li><span style="color:#888">${esc(l.time)}</span> ${esc(l.msg)}${l.extra ? " <code style='font-size:12px'>" + esc(JSON.stringify(l.extra)) + "</code>" : ""}</li>`).join("");

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NAS 管理后台 · 多渠道更新中心</title>
<style>
body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;max-width:960px;margin:24px auto;padding:0 16px;background:#f6f7f9;color:#222;line-height:1.6}
.card{background:#fff;border-radius:14px;padding:20px 22px;margin-bottom:16px;box-shadow:0 2px 10px rgba(0,0,0,.05)}
h1{font-size:22px;margin:0 0 12px}h2{font-size:17px;margin:0 0 12px}
.badge{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#e8f5e9;color:#2e7d32;margin-right:6px}
.badge.gray{background:#eceff1;color:#546e7a}
code,pre{background:#f2f4f7;border-radius:6px;font-family:ui-monospace,Menlo,monospace}
code{padding:2px 6px}pre{padding:10px 12px;overflow-x:auto;font-size:13px}
button,.btn{background:#1677ff;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:14px;cursor:pointer;margin:4px 4px 4px 0;text-decoration:none;display:inline-block}
button.gray{background:#607d8b}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:8px 6px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}
input[type=text]{padding:7px 10px;border:1px solid #ccc;border-radius:8px;font-size:14px;width:260px;max-width:100%}
.note{color:#666;font-size:13px}
</style></head><body>
<div class="card">
  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h1 style="margin:0">NAS 管理后台</h1><div><a class="btn gray" href="/">公开下载页</a><button class="gray" onclick="doLogout()">退出登录</button></div></div>
  <p class="note">当前安全入口：<code>/admin</code>（未登录访问返回 401 登录页；App 公开下载与自动更新地址不受影响）</p>
  <div>
    <span class="badge">${info.mode === "mirror" ? "作者原版镜像模式 mirror" : "自托管定制版模式 custom"}</span>
    <span class="badge gray">自动追作者更新：${info.syncUpstream ? "已开启" : "已关闭（保护魔改不被覆盖）"}</span>
    ${info.versionLabel ? `<span class="badge">版本标记：${esc(info.versionLabel)}</span>` : ""}
  </div>
  <p class="note">当前大小 ${info.bytes} B · SHA256 前12位 <code>${info.sha256Short}</code> · 备份保留 ${BACKUP_KEEP} 份</p>
  <h2>在 iPad 上使用的两个地址（Safari 打开下载 .json 导入；.js 是 remoteUrl 自动更新地址）</h2>
  <p>远程脚本地址（ProxyPin <code>remoteUrl</code>）：</p><pre id="u1">${esc(jsUrl)}</pre>
  <p>导入配置文件地址（包含内联脚本兜底 + NAS remoteUrl）：</p><pre id="u2">${esc(jsonUrl)}</pre>
  <a class="btn" href="${esc(jsonUrl)}" download>下载导入 .json</a>
  <button class="gray" onclick="copyText('${esc(jsUrl)}')">复制 .js 地址</button>
  <button class="gray" onclick="copyText('${esc(jsonUrl)}')">复制 .json 地址</button>
  <p class="note">提示：修改脚本后 ProxyPin 内存缓存最长 24 小时自动刷新；想立刻拉新版，在 ProxyPin「脚本」里把该脚本开关关闭再开启（或重启 ProxyPin）即可，不必重新导入。</p>
</div>

<div class="card">
  <h2>上传/发布新版脚本到 NAS（不会改 iPad 的匹配规则除非新 .json 里带新 url）</h2>
  <p class="note">支持选择魔改后的 <code>.json</code>（直接给 ProxyPin 导入的那种，含 inline script）或纯 <code>.js</code> 代码文件。上传前会先做语法校验，旧版自动进备份。</p>
  ${ADMIN_TOKEN ? `<p><input type="text" id="adminTok" placeholder="已通过登录 Cookie 鉴权，通常无需再填；也可填管理密码用于令牌方式"></p>` : ""}
  <input type="file" id="filePick" accept=".json,.js">
  <button onclick="uploadFile()">上传并发布</button>
  <span id="upMsg"></span>
</div>

<div class="card">
  <h2>同步与备份恢复</h2>
  <button onclick="syncNow()">立即从作者源同步一次</button>
  <span class="note">（custom 模式下手动点这个按钮也会拉作者原版覆盖当前定制版，请谨慎！平时请只用上面的「上传并发布」）</span>
  <p class="note">上次同步：${esc(st.lastSyncAt || "从未")} · 结果：${esc(st.lastResult || "-")}${st.lastSource ? " · 来源：" + esc(st.lastSource) : ""}</p>
  <h2>历史备份（最新 ${backups.length} 份）</h2>
  <table><tr><th>备份时间</th><th>大小</th><th>哈希</th><th>触发原因</th><th>操作</th></tr>${bkRows}</table>
</div>

${renderModuleAdminSections(req)}

<div class="card">
  <h2>最近运行日志</h2>
  <ul style="padding-left:20px;font-size:13px">${logRows}</ul>
</div>
<script>
async function doLogout(){
  try { await fetch('/api/logout', { method:'POST' }); } catch(e){}
  location.href = '/admin';
}
async function uploadMod(plat){
  const fJs = document.getElementById('modJs_' + plat).files[0];
  const fCfg = document.getElementById('modCfg_' + plat).files[0];
  if(!fJs && !fCfg){ alert('请先选择要上传的 .js 脚本或配置文件'); return; }
  const msg = document.getElementById('modMsg_' + plat);
  msg.textContent = ' 正在上传校验…';
  try {
    if(fJs){
      const r1 = await postJson('/api/module/publish?platform=' + encodeURIComponent(plat) + '&filename=' + encodeURIComponent(fJs.name), { body: fJs });
      if(!r1.ok){ msg.textContent = ' 脚本失败：' + r1.error; alert('脚本上传失败：' + r1.error); return; }
    }
    if(fCfg){
      const r2 = await postJson('/api/module/publish?platform=' + encodeURIComponent(plat) + '&filename=' + encodeURIComponent(fCfg.name) + '&kind=cfg', { body: fCfg });
      if(!r2.ok){ msg.textContent = ' 配置失败：' + r2.error; alert('配置上传失败：' + r2.error); return; }
    }
    msg.textContent = ' 发布成功！';
    setTimeout(()=>location.reload(), 800);
  } catch(e){ msg.textContent = ' 网络错误：' + e; }
}
async function restoreModBk(plat, id){
  if(!confirm('确认恢复 ' + plat + ' 到备份 ' + id + ' 吗？当前版本会先自动备份。')) return;
  const r = await postJson('/api/module/restore?platform=' + encodeURIComponent(plat) + '&id=' + encodeURIComponent(id));
  alert(r.ok ? '恢复成功' : ('恢复失败：' + r.error));
  if(r.ok) location.reload();
}
async function postJson(path, opts){
  const tok = document.getElementById('adminTok') ? document.getElementById('adminTok').value : '';
  const u = path + (tok ? (path.includes('?')?'&':'?') + 'token=' + encodeURIComponent(tok) : '');
  const r = await fetch(u, Object.assign({method:'POST'}, opts||{}));
  return r.json();
}
async function copyText(t){
  try { await navigator.clipboard.writeText(t); alert('已复制'); } catch(e){ prompt('请手动复制：', t); }
}
async function uploadFile(){
  const f = document.getElementById('filePick').files[0];
  if(!f){ alert('请先选择文件'); return; }
  document.getElementById('upMsg').textContent = ' 正在上传并校验…';
  const r = await postJson('/api/publish?filename=' + encodeURIComponent(f.name), { body: f });
  document.getElementById('upMsg').textContent = ' ' + (r.ok ? (r.changed ? '发布成功，已自动备份旧版' : '内容与当前相同，无需覆盖') : ('失败：' + r.error));
  if(r.ok) setTimeout(()=>location.reload(), 1000);
}
async function syncNow(){
  if(!confirm('确认用作者官方原版覆盖 NAS 当前脚本吗？你的魔改会被覆盖（旧版会自动备份）。')) return;
  const r = await postJson('/api/sync');
  alert(r.ok ? (r.changed ? '已同步到作者最新版本' : '作者版本无变化') : ('同步失败（已保留当前版本）：' + r.error));
  location.reload();
}
async function restoreBk(id){
  if(!confirm('确认恢复到备份 ' + id + ' 吗？当前版本会先自动备份。')) return;
  const r = await postJson('/api/restore?id=' + encodeURIComponent(id));
  alert(r.ok ? '恢复成功' : ('恢复失败：' + r.error));
  location.reload();
}
</script></body></html>`;
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://localhost");
  const p = u.pathname;
  try {
    // 登录 / 登出（下发 HttpOnly Cookie，同时保留 ?token= 与 x-admin-token 兼容）
    if (req.method === "POST" && p === "/api/login") {
      let tok = "";
      try {
        const buf = await readBodyBuffer(req, 1024 * 64);
        const txt = buf.toString("utf8").trim();
        try { tok = String((JSON.parse(txt) || {}).token || ""); } catch (_) { tok = txt; }
      } catch (_) {}
      if (!ADMIN_TOKEN || tokenEq(tok, ADMIN_TOKEN)) {
        loginFailMap.delete(clientIp(req));
        const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
        if (ADMIN_TOKEN) headers["Set-Cookie"] = "admin_token=" + encodeURIComponent(ADMIN_TOKEN) + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800" + (isHttpsReq(req) ? "; Secure" : "");
        res.writeHead(200, headers);
        return res.end(JSON.stringify({ ok: true }));
      }
      const ip = clientIp(req);
      if (!loginRateOk(ip)) return sendJson(res, 429, { ok: false, error: "尝试过于频繁，请 1 分钟后再试" });
      recordLoginFail(ip);
      return sendJson(res, 401, { ok: false, error: "管理密码不正确" });
    }
    if ((req.method === "POST" || req.method === "GET") && (p === "/api/logout" || p === "/logout")) {
      res.writeHead(req.method === "GET" ? 302 : 200, {
        "Set-Cookie": "admin_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" + (isHttpsReq(req) ? "; Secure" : ""),
        ...(req.method === "GET" ? { Location: "/admin" } : { "Content-Type": "application/json; charset=utf-8" }),
      });
      return res.end(req.method === "GET" ? "" : JSON.stringify({ ok: true }));
    }

    // 公开门户页（/）：四平台下载与 App 一键唤起导入，不暴露管理操作
    if ((req.method === "GET" || req.method === "HEAD") && (p === "/" || p === "/index.html")) {
      return sendHtml(res, 200, renderPortal(req));
    }

    // 安全管理入口 /admin：仅认证后可见后台管理页
    if ((req.method === "GET" || req.method === "HEAD") && (p === "/admin" || p === "/admin/")) {
      if (!authOk(req, u)) return sendHtml(res, 401, renderAdminLoginPage());
      return sendHtml(res, 200, renderHome(req));
    }

    // ProxyPin 原有公开下载（保持地址与响应头完全不变）
    if ((req.method === "GET" || req.method === "HEAD") && (p === MOUNT_PREFIX + "/" + JS_FILENAME || p === "/script.js")) {
      const code = currentScript();
      res.writeHead(200, {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Content-Length": Buffer.byteLength(code, "utf8"),
      });
      return res.end(code);
    }
    if ((req.method === "GET" || req.method === "HEAD") && (p === MOUNT_PREFIX + "/" + JSON_FILENAME || p === "/script.json")) {
      const body = JSON.stringify(buildImportJson(req), null, 2);
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'inline; filename="' + JSON_FILENAME + '"',
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Content-Length": Buffer.byteLength(body, "utf8"),
      });
      return res.end(body);
    }

    // 三平台公开下载（App 拉取模块配置与脚本无需 token）
    if ((req.method === "GET" || req.method === "HEAD")) {
      for (const key of Object.keys(MODULE_DEFS)) {
        const def = MODULE_DEFS[key];
        if (p === def.mount + "/" + def.jsName) {
          if (!fs.existsSync(modScriptPath(key))) return sendJson(res, 404, { ok: false, error: "模块脚本尚未初始化" });
          const code = fs.readFileSync(modScriptPath(key));
          res.writeHead(200, {
            "Content-Type": "application/javascript; charset=utf-8",
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Content-Length": code.length,
          });
          return res.end(code);
        }
        if (p === def.mount + "/" + def.cfgName) {
          const cfgText = renderModuleCfg(key, req);
          res.writeHead(200, {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Disposition": 'inline; filename="' + def.cfgName + '"',
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Content-Length": Buffer.byteLength(cfgText, "utf8"),
          });
          return res.end(cfgText);
        }
      }
    }

    if ((req.method === "GET" || req.method === "HEAD") && p === "/api/status") {
      const info = currentInfo();
      if (isLocalHealthReq(req) || authOk(req, u)) {
        const modules = {};
        for (const k of Object.keys(MODULE_DEFS)) modules[k] = currentModuleInfo(k, req, true);
        return sendJson(res, 200, Object.assign({ ok: true, jsUrl: baseUrlFor(req) + MOUNT_PREFIX + "/" + JS_FILENAME, jsonUrl: baseUrlFor(req) + MOUNT_PREFIX + "/" + JSON_FILENAME, backups: listBackups().length, modules }, info));
      }
      const pubMods = {};
      for (const k of Object.keys(MODULE_DEFS)) {
        const m = currentModuleInfo(k, req, false);
        pubMods[k] = { label: m.label, badge: m.badge, versionLabel: m.versionLabel, bytes: m.bytes, sha256Short: m.sha256Short };
      }
      return sendJson(res, 200, {
        ok: true, mode: info.mode, syncUpstream: info.syncUpstream,
        versionLabel: info.versionLabel, bytes: info.bytes, sha256: info.sha256, sha256Short: info.sha256Short,
        modules: pubMods,
      });
    }

    if (req.method === "POST" && p === "/api/publish") {
      if (!authOk(req, u)) return sendJson(res, 401, { ok: false, error: "管理密码（token）不正确" });
      const chunks = [];
      let total = 0;
      req.on("data", (c) => {
        total += c.length;
        if (total > 30 * 1024 * 1024) { req.destroy(); return; }
        chunks.push(c);
      });
      req.on("end", () => {
        try {
          const buf = Buffer.concat(chunks);
          if (!buf.length) throw new Error("上传内容为空");
          const { code, metaPatch } = extractScriptFromUpload(buf, u.searchParams.get("filename") || "", req.headers["content-type"] || "");
          const cleanPatch = {};
          if (metaPatch) {
            if (metaPatch.name) cleanPatch.name = metaPatch.name;
            if (metaPatch.url) cleanPatch.url = metaPatch.url;
          }
          const r = publish(code, Object.keys(cleanPatch).length ? cleanPatch : null, "upload:" + (u.searchParams.get("filename") || "script"));
          const st = loadState();
          st.lastResult = r.changed ? "手动上传发布成功（备份 " + r.backupId + "）" : "手动上传内容与当前一致";
          saveState(st);
          logEvent("手动上传脚本", { changed: r.changed, sha256: r.sha256.slice(0, 12), backupId: r.backupId });
          sendJson(res, 200, Object.assign({ ok: true }, r));
        } catch (e) {
          logEvent("上传脚本被拒绝（未覆盖现有版本）", String(e.message || e));
          sendJson(res, 400, { ok: false, error: String(e.message || e) });
        }
      });
      return;
    }
    if (req.method === "POST" && p === "/api/sync") {
      if (!authOk(req, u)) return sendJson(res, 401, { ok: false, error: "管理密码（token）不正确" });
      const r = await syncFromAuthorUpstream();
      return sendJson(res, r.ok ? 200 : 502, r);
    }
    if (req.method === "POST" && p === "/api/restore") {
      if (!authOk(req, u)) return sendJson(res, 401, { ok: false, error: "管理密码（token）不正确" });
      const id = path.basename(String(u.searchParams.get("id") || ""));
      if (!/^[A-Za-z0-9_-]+$/.test(id)) return sendJson(res, 400, { ok: false, error: "非法的备份 ID" });
      const dir = path.join(BACKUP_DIR, id);
      const codePath = path.join(dir, "script.js");
      if (!id || !fs.existsSync(codePath)) return sendJson(res, 404, { ok: false, error: "备份不存在" });
      try {
        const code = fs.readFileSync(codePath, "utf8");
        validateScript(code);
        let m = null;
        try { m = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8")); } catch (_) {}
        const r = publish(code, m ? { name: m.name, url: m.url } : null, "restore:" + id);
        logEvent("恢复历史备份", { id, changed: r.changed });
        return sendJson(res, 200, Object.assign({ ok: true }, r));
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: String(e.message || e) });
      }
    }

    // 三平台模块发布与恢复（均需认证）
    if (req.method === "POST" && p === "/api/module/publish") {
      if (!authOk(req, u)) return sendJson(res, 401, { ok: false, error: "管理密码（token）不正确" });
      try {
        const key = String(u.searchParams.get("platform") || "");
        const def = MODULE_DEFS[key];
        if (!def) throw new Error("platform 参数必须是 quantumultx / shadowrocket / loon");
        const filename = String(u.searchParams.get("filename") || "");
        const kind = String(u.searchParams.get("kind") || "");
        const buf = await readBodyBuffer(req, 30 * 1024 * 1024);
        if (!buf.length) throw new Error("上传内容为空");
        const text = buf.toString("utf8");
        const isCfg = kind === "cfg" || new RegExp("\\" + def.cfgExt + "$", "i").test(filename);
        const r = publishModule(key, isCfg ? { cfgCode: text } : { scriptCode: text }, "upload-module:" + (filename || (isCfg ? def.cfgName : def.jsName)));
        logEvent("发布三平台模块更新", { platform: key, kind: isCfg ? "cfg" : "js", changed: r.changed, versionLabel: r.versionLabel });
        return sendJson(res, 200, r);
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: String(e.message || e) });
      }
    }
    if (req.method === "POST" && p === "/api/module/restore") {
      if (!authOk(req, u)) return sendJson(res, 401, { ok: false, error: "管理密码（token）不正确" });
      try {
        const key = String(u.searchParams.get("platform") || "");
        const def = MODULE_DEFS[key];
        if (!def) throw new Error("platform 参数不正确");
        const id = path.basename(String(u.searchParams.get("id") || ""));
        if (!/^[A-Za-z0-9_-]+$/.test(id)) return sendJson(res, 400, { ok: false, error: "非法的备份 ID" });
        const dir = path.join(modBackupDir(key), id);
        const codePath = path.join(dir, "script.js");
        if (!id || !fs.existsSync(codePath)) return sendJson(res, 404, { ok: false, error: "备份不存在" });
        const scriptCode = fs.readFileSync(codePath, "utf8");
        const cfgPathB = path.join(dir, def.cfgName);
        const patch = { scriptCode };
        if (fs.existsSync(cfgPathB)) patch.cfgCode = fs.readFileSync(cfgPathB, "utf8");
        const r = publishModule(key, patch, "restore-module:" + id);
        return sendJson(res, 200, r);
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: String(e.message || e) });
      }
    }

    sendJson(res, 404, { error_msg: "404 Route Not Found", path: p });
  } catch (e) {
    sendJson(res, 500, { ok: false, error: String(e.message || e) });
  }
});

seedIfNeeded();
seedModulesIfNeeded();
server.listen(PORT, "0.0.0.0", () => {
  console.log(`[proxypin-nas-mirror] listening on 0.0.0.0:${PORT} mode=${MODE} syncUpstream=${SYNC_UPSTREAM}`);
});

if (SYNC_UPSTREAM) {
  // 启动后 10 秒先尝试一次同步，再按周期执行
  setTimeout(() => { syncFromAuthorUpstream().catch(() => {}); }, 10000);
  syncTimer = setInterval(() => { syncFromAuthorUpstream().catch(() => {}); }, SYNC_INTERVAL_MINUTES * 60 * 1000);
  if (syncTimer.unref) syncTimer.unref();
}
