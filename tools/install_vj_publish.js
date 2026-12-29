'use strict';
const EMBEDDED_ROUTE_TEXT = "\n    // [VERSION-JSON-PUBLISH-BEGIN]\n    if (req.method === \"POST\" && p === \"/api/version/publish\") {\n      if (!authOk(req, u)) return sendJson(res, 401, { ok: false, error: \"管理密码（token）不正确\" });\n      const vpChunks = []; let vpTotal = 0, vpBig = false;\n      req.on(\"data\", (c) => { vpTotal += c.length; if (vpTotal > 2097152) { vpBig = true; return; } if (!vpBig) vpChunks.push(c); });\n      req.on(\"end\", () => {\n        if (vpBig) return sendJson(res, 413, { ok: false, error: \"payload too large (max 2MB)\" });\n        try {\n          const vpRaw = Buffer.concat(vpChunks).toString(\"utf8\");\n          if (!vpRaw.trim()) throw new Error(\"empty body\");\n          const vpObj = JSON.parse(vpRaw);\n          if (!vpObj || typeof vpObj !== \"object\" || Array.isArray(vpObj)) throw new Error(\"manifest must be object\");\n          if (typeof vpObj.version !== \"string\" || !/^\\d{3,10}$/.test(vpObj.version)) throw new Error(\"invalid version\");\n          for (const k of [\"notifyVersion\", \"configVersion\"]) {\n            if (vpObj[k] !== undefined && (typeof vpObj[k] !== \"string\" || !/^\\d{3,10}$/.test(vpObj[k]))) throw new Error(\"invalid \" + k);\n          }\n          if (vpObj.configRequired !== undefined && typeof vpObj.configRequired !== \"boolean\") throw new Error(\"invalid configRequired\");\n          if (vpObj.summary !== undefined && (typeof vpObj.summary !== \"string\" || vpObj.summary.length > 2000)) throw new Error(\"invalid summary\");\n          if (vpObj.changelog !== undefined) {\n            if (!Array.isArray(vpObj.changelog) || vpObj.changelog.length > 100) throw new Error(\"invalid changelog\");\n            for (const it of vpObj.changelog) {\n              if (!it || typeof it !== \"object\" || Array.isArray(it) || typeof it.version !== \"string\" || !Array.isArray(it.items)) throw new Error(\"invalid changelog item\");\n            }\n          }\n          if (vpObj.versions !== undefined && (!vpObj.versions || typeof vpObj.versions !== \"object\" || Array.isArray(vpObj.versions))) throw new Error(\"invalid versions\");\n          if (vpObj.urls !== undefined) {\n            if (!vpObj.urls || typeof vpObj.urls !== \"object\" || Array.isArray(vpObj.urls)) throw new Error(\"invalid urls\");\n            const allowH = [\"luna.2609026.xyz\", \"raw.githubusercontent.com\", \"api.github.com\"];\n            const chkU = (v) => {\n              if (typeof v === \"string\") {\n                if (!v.startsWith(\"https://\")) throw new Error(\"urls must be https\");\n                let pu = null; try { pu = new URL(v); } catch (_) { throw new Error(\"bad url\"); }\n                if (!allowH.includes(pu.hostname)) throw new Error(\"url host not allowed: \" + pu.hostname);\n              } else if (v && typeof v === \"object\") { Object.keys(v).forEach((k) => chkU(v[k])); }\n            };\n            Object.keys(vpObj.urls).forEach((k) => chkU(vpObj.urls[k]));\n          }\n          const vpDir = (typeof DATA_DIR !== \"undefined\" && DATA_DIR) ? DATA_DIR : (process.env.DATA_DIR || \"/app/data\");\n          const vpTarget = path.join(vpDir, \"version.json\");\n          const vpNext = JSON.stringify(vpObj, null, 2) + \"\\n\";\n          const vpSha = crypto.createHash(\"sha256\").update(Buffer.from(vpNext, \"utf8\")).digest(\"hex\");\n          let vpPrev = null;\n          try { if (fs.existsSync(vpTarget)) vpPrev = fs.readFileSync(vpTarget, \"utf8\"); } catch (_) {}\n          if (vpPrev !== null) {\n            const sameSha = crypto.createHash(\"sha256\").update(Buffer.from(vpPrev, \"utf8\")).digest(\"hex\") === vpSha;\n            let sameObj = false; try { sameObj = JSON.stringify(JSON.parse(vpPrev)) === JSON.stringify(vpObj); } catch (_) {}\n            if (sameSha || sameObj) return sendJson(res, 200, { ok: true, changed: false, version: vpObj.version, sha256: vpSha, configRequired: vpObj.configRequired === true });\n          }\n          try {\n            const vpBk = path.join(vpDir, \"version-json-backups\");\n            if (!fs.existsSync(vpBk)) fs.mkdirSync(vpBk, { recursive: true });\n            if (vpPrev !== null) fs.writeFileSync(path.join(vpBk, \"version-\" + Date.now() + \"-\" + vpObj.version + \".json.bak\"), vpPrev, \"utf8\");\n            const vpFs = fs.readdirSync(vpBk).filter((f) => f.endsWith(\".json.bak\")).sort();\n            while (vpFs.length > 50) { const f0 = vpFs.shift(); try { fs.unlinkSync(path.join(vpBk, f0)); } catch (_) {} }\n          } catch (_) {}\n          atomicWrite(vpTarget, vpNext);\n          if (JSON.parse(fs.readFileSync(vpTarget, \"utf8\")).version !== vpObj.version) throw new Error(\"verify failed after write\");\n          try { logEvent(\"远程上传 version.json\", { version: vpObj.version, configRequired: vpObj.configRequired === true }); } catch (_) {}\n          return sendJson(res, 200, { ok: true, changed: true, version: vpObj.version, sha256: vpSha, configRequired: vpObj.configRequired === true });\n        } catch (e) { return sendJson(res, 400, { ok: false, error: String((e && e.message) || e) }); }\n      });\n      return;\n    }\n    // [VERSION-JSON-PUBLISH-END]\n";
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const MB = '// [VERSION-JSON-PUBLISH-BEGIN]', ME = '// [VERSION-JSON-PUBLISH-END]', ANCHOR = '// [VERSION-JSON-ROUTE-END]';
const sha256 = (s) => crypto.createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
function applyPatch(src, routeText) {
  const block = routeText.replace(/^\n/, '').replace(/\s+$/, '\n');
  if (src.includes(MB) || src.includes(ME)) {
    if (!src.includes(MB) || !src.includes(ME) || !src.includes('"/api/version/publish"')) throw new Error('incomplete marker');
    return { text: src, alreadyPatched: true };
  }
  if (src.split(ANCHOR).length - 1 !== 1) throw new Error('anchor count invalid');
  return { text: src.replace(ANCHOR, ANCHOR + '\n' + block.replace(/\s+$/, '')), alreadyPatched: false };
}
function runInstaller(opts) {
  const target = (opts && opts.target) || process.env.VJ_TARGET || '/app/data/server-v2/server.js';
  const appServer = (opts && opts.appServer) || process.env.VJ_APP_SERVER || '/app/server.js';
  const routeText = (opts && opts.routeText) || EMBEDDED_ROUTE_TEXT;
  if (!fs.existsSync(target)) throw new Error('target missing: ' + target);
  const origIno = fs.statSync(target).ino, origText = fs.readFileSync(target, 'utf8'), origSha = sha256(origText);
  const p = applyPatch(origText, routeText), newText = p.text, newSha = sha256(newText);
  const tmpNew = '/tmp/__server_vj_new_' + process.pid + '.js';
  const bkDir = process.env.VJ_BACKUP_DIR || '/app/data/plugins-backup'; fs.mkdirSync(bkDir, { recursive: true });
  const bakFile = path.join(bkDir, 'server-before-vj-publish-' + Date.now() + '.js.bak');
  const catTo = (src, dst) => execFileSync('sh', ['-c', 'cat "$1" > "$2"', 'sh', src, dst], { stdio: 'pipe' });
  fs.writeFileSync(bakFile, origText, 'utf8');
  fs.writeFileSync(tmpNew, newText, 'utf8');
  execFileSync(process.execPath, ['--check', tmpNew], { stdio: 'pipe' });
  catTo(tmpNew, target);
  try { fs.unlinkSync(tmpNew); } catch (_) {}
  let ok = fs.statSync(target).ino === origIno && sha256(fs.readFileSync(target, 'utf8')) === newSha;
  if (ok && fs.existsSync(appServer)) ok = sha256(fs.readFileSync(appServer, 'utf8')) === newSha;
  if (!ok) { catTo(bakFile, target); throw new Error('verify failed, rolled back from backup'); }
  return { ok: true, alreadyPatched: p.alreadyPatched, inode: origIno, oldSha: origSha, newSha, backup: bakFile };
}
if (require.main === module) {
  try {
    const r = runInstaller();
    console.log('PATCH_OK inode=' + r.inode + ' alreadyPatched=' + r.alreadyPatched + ' sha=' + r.newSha.slice(0, 12) + ' backup=' + r.backup);
    console.log('现在请去飞牛 Docker 容器列表点 proxypin-nas-mirror 的「重启」按钮，重启后回我「重启好了」。');
  } catch (e) { console.error('PATCH_FAIL: ' + String((e && e.message) || e)); process.exit(1); }
}
module.exports = { applyPatch, runInstaller };
