# Vocabulary Matrix · M4-00

本地开发环境使用 Python 3.12、同步 SQLAlchemy 2.0、FastAPI、Alembic 和 PostgreSQL 16。默认仅开放健康探针。不会连接 M2 合成账户。

在 backend 目录使用独立虚拟环境。下列 PowerShell 命令要求本机已备好 PostgreSQL 16 的 bin 目录，包含 postgres、initdb 和 pg_ctl。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --only-binary=:all: -r requirements.lock
$bin = Read-Host 'PostgreSQL 16 bin'
.\check.ps1 -PgBin $bin -Python "$PWD\.venv\Scripts\python.exe"
.\.venv\Scripts\python.exe tools/local_pg.py --bin $bin --serve
```

Windows x64 可使用 tools/pg 中锁定的二进制包，进入该目录执行 `npm ci --ignore-scripts --no-audit --no-fund`，取其 node_modules/@embedded-postgres/windows-x64/native/bin。无需系统服务，禁止用真实数据测试。

本地检查每次创建全新临时集群，仅监听回环地址，启用 SCRAM 和数据页校验。两套空库分别执行两次 upgrade head 和一次 alembic check，再比较字段元数据。每个服务子进程只获得本角色连接，错用读写角色会拒绝启动。重建库内另有两连接竞争试验，核对两个决定顺序和重复提交。此试验只验证单库行锁行为，不能替代独立故障域。退出时停止并清理该次临时集群。此模式不持久化，勿存放需保留的数据。

服务模式默认监听 127.0.0.1:15876。GET /api/v1/health/live 只判断 HTTP 进程。GET /api/v1/health/ready 检查真实数据库和最近 15 秒独立 Worker 心跳，未就绪为 503。Ctrl+C 退出。后台运行时可传 --stop-file 和尚不存在的标志路径，创建该文件即可退出。仅开发探针，不代表可发布。单独运行 Alembic 需 VM_MIGRATION_URL，单独运行 API 和 Worker 分别配置独立 VM_DATABASE_URL，使用 postgresql+psycopg 连接串。禁止写入仓库或日志。

## 本机合成账户联调

在仓库根目录安装锁定的前端依赖后，进入 lab-ui 运行 `node ../node_modules/vite/bin/vite.js build`。回到 backend，使用上述虚拟环境运行

```powershell
.\.venv\Scripts\python.exe tools/local_pg.py --bin $bin --serve --port 15881 --lab "$env:TEMP\vm-$([guid]::NewGuid())"
```

建议先将 --lab 参数路径存为变量以方便打开 A.html 或 B.html。邀请只用一次，启用后从 http://127.0.0.1:15881/ 登录。只允许合成数据，密码仅供本轮临时测试，禁止复用真实密码。请勿共享邀请或同时运行多个联调实例。关闭进程后该次库清空。此入口独立于正式应用，未接入外部身份、删除恢复或真实邮件。不要对外开放。

浏览器回归只对专门创建的空测试库运行，会消费两个邀请。Windows Chrome 和 Node 24 环境下，设置 OUT 为邀请目录的父目录，执行 `node ../lab-ui/runner2.mjs 邀请目录名 端口号`。测试将使用临时配置和合成密码，截图输出至 OUT/screens。请勿对体验账户运行。

## A5.14 本机联调

原版组件直接读取服务端数据。此入口只服务合成账户，数据库随临时集群退出清空。默认 API 无联调路由，V0.9 和原型入口仍保留。

在仓库根目录安装锁定的前端依赖后使用 PowerShell 执行以下命令。Python 和 PostgreSQL 目录沿用本文准备步骤。

```powershell
Push-Location a514-ui
node ../node_modules/vite/bin/vite.js build --mode a514
Pop-Location
$invites = Join-Path $env:TEMP ("vm-a514-" + [guid]::NewGuid())
Write-Output $invites
Push-Location backend
.\.venv\Scripts\python.exe tools/local_pg.py --bin $bin --serve --port 15886 --lab $invites --a514
Pop-Location
```

通过上述目录的 A.html 或 B.html 一次性启用账户，后续从 http://127.0.0.1:15886/ 登录。仅使用临时测试密码。头像用于退出。不要把邀请、服务日志、账户或数据库放入仓库。

可用范围包括词库手动录入、多条释义及词性、明确确认的空词、单词本及关联、学习配置、服务端固定队列、反馈、跳过、历史和统计。未接入的写操作会拒绝执行。日期按 Asia/Shanghai 保存，时长、外部身份、音频、正式词典和真实注销恢复未放行。临时身份仅允许 A、B，不可用于真实用户。

端到端测试必须另建全新临时库，会消耗两份邀请。在另一个终端从仓库根目录设置 OUT 为邀请目录的父目录后运行 `node a514-ui/runner.mjs 邀请目录名 端口`。需要 Windows、已安装的 Chrome 和 Node 24，截图在 OUT/screens。
