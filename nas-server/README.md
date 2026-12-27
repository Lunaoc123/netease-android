# NAS 远程更新中心服务端（`nas-server/`）

本目录是本项目自有远程更新与分发中心使用的 Node.js 服务端源码（零第三方 npm 依赖，Node 20+ 可直接运行）。
当前版本包含 v2.1 本地修复（已通过 77 项隔离集成测试，详见 `docs/TEST_REPORT.md`）。

## 目录与挂载约定

将本目录的 `server.js` 放到宿主机 `./data/server-v2/server.js`，使用 `docker-compose.example.yml`（重命名为 `docker-compose.yml`）启动：

- 宿主机 `./data/active/`：ProxyPin 当前发布脚本（`script.js`）与元信息（`meta.json`）
- 宿主机 `./data/modules/{quantumultx,shadowrocket,loon}/active/`：三端脚本与配置
- 宿主机 `./data/backups/`：自动历史备份（可通过后台一键回滚）

## 安全入口与后台

- 公开下载与导航首页：`/`（无需密码）
- **安全后台入口**：`/admin`（例如 `https://luna.2609026.xyz/admin`）
  - 未带有效管理密码访问一律返回 401 登录页；根路径不再暴露管理后台。
  - 管理密码通过环境变量 `ADMIN_TOKEN` 设置（**务必设置强随机密码，留空会失去后台鉴权保护！**）。
  - `/api/login` 具备防爆破限流（同一 IP 高频错密码返回 429，正确密码永不被锁），比较使用恒定时间哈希比对。
- **切勿**调用 `/api/sync` 或把 `SYNC_UPSTREAM` 设为 `true`（会拉取上游原版覆盖魔改脚本）。

## v2.1 相对旧版修复的 Bug

1. 公开下载路由原先只放行 `GET` 导致 `HEAD` 请求 404：现 `GET`/`HEAD` 均放行，HEAD 返回 0 字节响应体和准确 `Content-Length`。
2. ProxyPin 导入 JSON 的 `remoteUrl` 原先缺少 `?v=` 版本参数（ProxyPin 对固定 `remoteUrl` 有约 24 小时缓存）：现自动追加 `?v=当前版本`（例如 `?v=QQ-1322`）。
3. 版本号识别原先取脚本里第一个 `QQ-\d+` 匹配，容易被文件头注释里的旧版本号干扰：现优先取页脚「脚本版本 XX-NNNN」，否则取脚本中出现的最大版本号。
4. `/api/login` 原先无防爆破限流、令牌明文比较：现加入限流、防自锁和 SHA-256 摘要后 `timingSafeEqual` 比较。
5. Cookie 在 HTTPS 请求下自动追加 `Secure`（HTTP 局域网/直连访问保持兼容），`sendJson`/`sendHtml` 补充 `Content-Length`。
6. 备份恢复接口对备份 ID 增加 `[A-Za-z0-9_-]+` 白名单校验，防止路径穿越。
