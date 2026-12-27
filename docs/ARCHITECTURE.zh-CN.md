# 工程架构

[English](ARCHITECTURE.md) · **简体中文** · [开始游戏](../README.zh-CN.md)

## 一套模拟，三个运行环境

浏览器运行战斗，独立的浏览器 Worker 还原旧战报，定时执行的 Node.js 任务验算每日竞技场成绩。三者共用 [world.js](../src/core/world.js) 和同一套 AI。改变执行顺序、指令取整方式或随机数消耗次数，都可能同时影响三条路径。

```mermaid
flowchart TD
  Input[鼠标、触摸与键盘] --> Main[main.js]
  Main --> Actions[校验指令并记录录像]
  Actions --> Sim[60 Hz 模拟与 AI]
  Sim --> View[画布、状态栏与音效]
  Sim --> History[本地录像与战报]
  History --> Rebuild[战报 Worker]
  Rebuild --> Sim
  Main -->|线上请求| Edge[Cloudflare Worker]
  Edge --> DB[(D1)]
  Check[定时录像验算] -->|待验录像与验算结果| Edge
  Check --> Sim
```

## 源码导航

| 职责 | 主要入口 |
| --- | --- |
| 页面切换、键盘、固定步长累加器 | [main.js](../src/main.js)、[页面结构](../src/index.html)、[样式](../src/style.css) |
| 战场手势与状态 | [鼠标与触屏输入](../src/ui/battlePointer.js)、[战斗面板与技能栏](../src/ui/battleHud.js) |
| 战报与高光 | [结算页](../src/ui/debrief.js)、[星图](../src/render/reportChart.js)、[片段筛选](../src/core/highlights.js)、[检查点](../src/core/clipCheckpoints.js) |
| 回放与导出 | [播放控制](../src/ui/replayControls.js)、[录像分享](../src/ui/replaySharing.js) |
| 每日竞技场 | [榜单与成绩提交](../src/ui/dailyArena.js)、[验证组件](../src/ui/turnstile.js) |
| 状态转换、能量与计分 | [world.js](../src/core/world.js)、[空间索引](../src/core/spatial.js)、[确定性数学](../src/core/detMath.js) |
| 对手与同种子示范 | [水滴 AI](../src/ai/dropletAI.js)、[舰队 AI](../src/ai/fleetAI.js)、[示范教练](../src/ai/masterCoach.js) |
| 绘制与镜头 | [渲染器](../src/render/renderer.js)、[镜头](../src/render/camera.js)、[特效](../src/render/fx.js) |
| 实战教学、手册与暂停技巧 | [教学](../src/ui/training.js)、[手册](../src/ui/fieldManual.js)、[暂停轮播](../src/ui/pauseTips.js)、[提示内容](../src/ui/pauseNotes.js) |
| 双语、引文与制作名单 | [词典](../src/core/i18n.js)、[引文](../src/config/quotes.js)、[制作名单](../src/config/credits.js) |
| 战绩、存档与战报 | [个人档案](../src/core/career.js)、[平台适配](../src/core/platform.js)、[战报存储](../src/core/reportStore.js) |

每个模拟步固定为 1/60 秒。画面一帧可以对应多步演算。镜头和粒子不能消耗逻辑随机数。帧率下降时，已有的低性能模式会减少粒子等视觉特效。修改模拟参数前请阅读[玩法与计分](GAME_DESIGN.zh-CN.md)，修改序列化前请阅读[录像系统](REPLAY_SYSTEM.zh-CN.md)。

## 构建产物

[构建脚本](../tools/build.mjs) 先遍历 `core/reportWorker.js`，再遍历 `main.js`，只收集一次共享模块。沿用现有的相对路径静态具名导入。合并后各模块共用同一个函数作用域。战报 Worker 在初始化 DOM 前退出，浏览器把这个函数序列化为 Blob，单文件内只需保存一份模拟引擎。

运行 `npm ci` 安装锁定版本的构建工具 esbuild。保留原生类字段，避免转译时把辅助函数移出 Worker 能访问的范围。打包录像回归会检查依赖缺失和计分差异。构建脚本分别检查主包、航行日志、双阵营战报、远方五舰与精准阻击提示的原始体积和 gzip 体积，具体上限见 `reportSize`。CI 会显示体积以及离线文件的字节变化。

只有通过字面量调用 `t.t` 的键可以缩写。新增拼接键时需要在构建脚本排除对应前缀或后缀。词典只打包一份键名，英文值按中文键顺序排列。构建时会逐项比对还原后的双语词典。仅在 HTML 和 CSS 中使用的带连字符类名可以缩写，脚本引用的完整类名和所有元素 ID 保留。脚本查询元素时请使用固定 ID 或完整类名。属性缩写白名单只用于私有界面和渲染状态，模拟、存档与回放字段保持原名。

| 命令 | 产物 | 用途 |
| --- | --- | --- |
| `make dev` | 服务于 `src/` 的 HTTP 服务 | 未压缩的模块，不连接生产绑定 |
| `make build` | 纳入版本控制的 `dist/index.html` | 样式和脚本内联，无网络依赖 |
| `make build-site` | 忽略提交的 `site-dist/` | 在线配置、分享元数据、响应头、图标和社交预览图 |

`docs/` 中的截图与实战 GIF 只用于文档，两种构建均不包含这些文件。站点构建使用 `SITE_ORIGIN` 生成规范网址与社交分享链接，使用 `TURNSTILE_SITEKEY` 配置验证组件。[构建脚本](../tools/build.mjs)还会写入 `window.__DROPLET_REPO_URL__`，该值非空时启用首页 GitHub 按钮和「关于」页仓库链接。发布前请用未登录的浏览器验证目标地址。离线版不注入站点配置，也不加载 Turnstile。

在 Cloudflare 将站点密钥对应的组件设为 **Invisible** 模式。客户端每次提交成绩时申请新令牌，Worker 通过 Siteverify 校验后才接受成绩。录像验算独立进行。

[站点响应头模板](../site/_headers)用 SHA-256 哈希允许两个内联脚本。HTML 和响应头应一起构建，脚本空白或站点配置变化都会改变哈希。[录像分享页](../worker/replays.js)通过 meta 标签传递分享码并保留静态页策略。策略允许 Turnstile 脚本与框架、Cloudflare 在边缘注入的访问统计脚本、同源 API、战报所需的 Blob Worker 和战斗面板需要的内联样式。运行 `make test-worker-local` 可检查首页、有效及失效分享页的策略。

## 在线服务

[worker/index.js](../worker/index.js) 根据 [wrangler.jsonc](../wrangler.jsonc) 中的绑定处理请求。静态资源使用 `ASSETS`，D1 使用 `DB` 和按顺序执行的 [SQL 迁移](../migrations)。安装 Wrangler 并确保命令行可执行 `wrangler` 后，运行 `make dev-worker` 会构建站点、迁移本地 D1 并启动开发服务器。`make test-worker-local` 执行相同的构建与迁移，再在 8791 端口运行[集成测试](../tools/workerLocalE2E.mjs)。两者都使用[本地绑定](../wrangler.local.jsonc)。

| 路径 | 用途 |
| --- | --- |
| `/api/daily`、`/api/daily/submit`、`/api/daily/replay/:id` | 每日榜单、提交成绩、查看公开录像 |
| `/api/replays/share`、`/api/replays/:code`、`/r/:code` | 上传、取回录像，为分享页生成专属 Open Graph 信息 |
| `/api/likes`、`/api/metrics`、`/api/feedback` | 点赞、聚合统计与反馈 |
| `/api/internal/pending`、`/api/internal/verify-results` | [定时验算程序](../tools/verifyDailyReplays.mjs)使用的鉴权队列 |
| `/api/health` | 服务状态 |

[验算工作流](../.github/workflows/verify-daily.yml)计划每 15 分钟运行一次，每次最多请求 4 批，每批最多 25 条。未配置 `VERIFY_ADMIN_TOKEN` 时跳过验算。不要把验算令牌放到浏览器代码、日志或示例网址中。验收离线版时，应独立检查录像库、回放和分享码回退路径。

先在 D1 应用至[迁移 0012](../migrations/0012_runtime_settings.sql)，再更新 Worker 与验算程序。每个引擎版本、阵营独立排名。所有提交保留限流和输入校验。Turnstile 可单独开关。普通成绩直接计入日榜（`listed`）。日榜前 10 或有望进入历史前 20 的战绩进入队列（`pending`），完整重演并与 AI 示范局比对。历史榜只收录已认证成绩。

同一浏览器玩家标识在所有日期、阵营和引擎版本中共用一个代号。迁移保留最近更新的代号。提交新战绩时，即使未刷新最佳成绩，也会同步改名并释放旧代号。昵称冲突会回滚本次写入。榜单和竞技场录像按玩家标识读取当前代号，独立分享的录像保留发布时的署名。

验算结果必须匹配待验记录的 ID、录像哈希与当前引擎。重演不符转为待复核（`review`），每条记录单独保存最近一次有分歧的录像和原因，复核提示仅本人可见。无效录像及 AI 复制局被拒绝。两种情况都会恢复已有的认证最佳成绩，自动将递补进入日榜前 10 的成绩送验。

## 线上统计

主动操作并完局的舰队玩家沿用 `match_end` 上报计数。每日表中 `fleet_tactics` 的 `brake` 行依次保存局数、可操作预警次数、打断次数、获救舰数，`cloud` 行保存局数和铸云次数。分钟表对应 `fleet:brake:0..3` 与 `fleet:cloud:0..1`。同一次穿刺只计一次预警，同一艘载人舰成功逃脱只计一次救援。教学、AI 和回放不参与。

新版完赛统计按引擎版本、阵营、有无主动操作和当页同阵营教学完成情况分组，保留载人舰逃逸数和实际评级。舰队方以六位标记记录名舰载人突围组合，一局可以同时达成两项成就。打开航行日志单独计次。Hacker News 来源依据 `news.ycombinator.com` 识别。YouTube 包括 `youtube.com`、`youtu.be`、`youtube-nocookie.com` 及其子域名。X 包括 `x.com`、`twitter.com`、`t.co` 及其子域名。浏览器未提供来源时归为直接或未知访问。忽略网址标签。仅其他网站的到访、首局开局和主动完赛附带简化域名。浏览器先去除路径、参数、端口和子域（保留末两段，常见国家二级后缀保留三段，非完整公共后缀库），两端均过滤 IP、常见内网后缀和超过 43 字符的域名。每个 UTC 到访日最多聚合前 32 个域名，沿用分钟与每日统计，不按国家、设备或会话细分，未记录域名的访问仍计入其他网站。

每日成绩待验算期间，`updated_at` 表示当前录像入队时间。再次提交较差成绩保留原时间。健康检查接口提供当前验算引擎版本。

[页面计时](../src/core/journey.js)按一次可见页面加载累计前台时间，包含菜单、教学、战斗和录像。切到后台或离开时保存分桶，每次进入前台一分钟后记一次检查点，此后每五分钟检查一次。恢复同一页面会保留累计可见时长并重启检查点计时器，最多记录首次可见后的 24 小时。终止浏览器可能丢失最后一个区间。同页开局后样本转入已开局组。

[首局](../src/core/firstMatch.js)以首页到达时间分组。实际接受指令才计为有效操作。完成战斗、操作过且完成、进入战报和再开分别统计。正式对局、教学和操作诊断使用事件时间。留存以本浏览器首次观测到的正式开局分钟分组，记录恰好在 UTC 次日及第七日再次正式开局的浏览器。没有持久访客编号。

[采集端](../worker/telemetry.js)接受单事件，也接受最多 8 项、共 4096 字节的批次。分钟表和 UTC 日表复用现有结构。仅线上包启用，尊重 DNT、GPC，验收可在初始化前设置 `window.__DROPLET_NO_METRICS__ = true` 关闭客户端指标。

访问深度按可见首页加载时间和首个阵营归组，跨重开记录一次性里程碑。首局无操作、后续局首次有效下令记为 `late`。同局两次有效指令相隔至少 30 模拟秒，或在两局分别有效下令时，若尚未主动完成首局则记为 `span`。先有 `span` 再主动完成首局记为 `overlap`。深度访问数等于主动完成首局数加上 `span` 再减 `overlap`。其中至少两局都有指令的访问记为 `multi`。自动战斗、教学和回放不会产生有效指令。

有合法 8 位构建标记的性能采样还按构建、视口和实际画布像素档联合统计开局及后续帧率档、总帧间隔和超过 34 毫秒的慢帧。复用原有上报和分钟、日汇总表，缺少标记的旧客户端只计入原有性能统计。

### 每日竞技场验证开关

安装依赖并登录 Wrangler 后，用 `make turnstile-status` 查询、`make turnstile-off` 关闭、`make turnstile-on` 开启。三个命令直接操作配置中的**生产 D1**，仅读写 `runtime_settings` 表的 `turnstile_enabled` 项。保留现有组件与密钥。首次发布后切换无需构建或部署。本地开发未配置组件时，可在迁移后运行 `node tools/turnstile.mjs off --local`。本地 Worker 测试使用该设置。

先应用迁移 0012，再部署。首次迁移默认开启，重复执行保留已有配置。只有明确写入 `false` 才关闭。开启时需配置站点公钥、部署域名白名单和 Worker 密钥，缺少密钥时拒绝提交。

点击提交时，页面通过无缓存的 `GET /api/daily/config` 读取状态，仅在需要时加载验证组件。Worker 收到提交后独立读取 D1。若此时刚好重新开启验证，客户端会获取令牌并重试一次。首次发布前已打开的旧页面需刷新后才能使用新逻辑。开关不影响录像验算。

### 战场分辨率与性能

仅正式对战自适应调整战场画布。每约 3 秒前台对战评估一次，持续低于 50、45、35 FPS 时分别限制为 1.5、1.25、1 倍。稳定达到 55 FPS 至少 18 秒后逐档恢复，上限为原设备倍率（最高 2 倍）。镜头、输入和 HUD 仍使用 CSS 像素，模拟和录像步进保持不变。

正式对局每帧最多计入 100 毫秒，单帧间隔超过 250 毫秒时只计 50 毫秒。常速执行 3 步、舰队加速开场执行 5 步之后，若步进循环已耗时 12 毫秒则停止补算，只保留不足一步的余量。暂停恢复后重新计时。每步仍为 1/60 秒，保留原有指令时点和 0.28 倍战术慢动作。

观察窗内累计至少 750 毫秒且平均低于 28 FPS 时，不足 10 个 CSS 像素的远景普通舰按舰队合批绘制，保留朝向。未亮圈的注液舰与相邻普通舰画法相同，名舰、前进四和已亮圈目标仍保留细节。画布已降至 1 倍或更低且仍有至少 70 万像素时，低于 20 或 12 FPS 可分别再降到 0.85 或 0.70 倍。光学窗和小地图保持逐帧刷新。

新版在原有帧率分档之外，按 5、10、15 FPS 细分低于 20 FPS 的样本。Worker 分档汇总每个窗口的模拟循环与画布提交平均耗时、模拟时间与前台时间之比、限幅损失和战术慢动作占比。在同一设备和 Chrome 版本下运行 `BENCH_HTML=dist/index.html BENCH_CPU=8 node tools/chromePlaytest.mjs` 可对比两份构建。该压力测试采用 1200 × 750 无头 Chrome 软件渲染，采集双方开场各 12 秒。

首个窗口确定完局率分组。随后约每 30 秒、切换画质或对局退出时汇总一次，尾段不足 1 秒不计。上报帧率和画布百万像素数分档、总帧数及超过 34 毫秒的帧数。暂停、后台及超过 1 秒的间隔不计。完局归入首次采样的分钟和开局视口分组（宽度不超过 680 CSS 像素归入移动端）。不增加标识符，不上报原始尺寸。

本地按阵营记住成功拖框、主动跳过或教学完成，单纯展示提示不影响下一局。每局每类提示事件只记一次，归入提示出现的分钟。首框成功后舰队的后续提示不再上报首框事件。首次有效拖框从提示出现计时，不含舰队锁定期。点选单独统计，连续移图也可能是正常操作。

实际降低画布倍率后，下一段完整前台采样会同时上报降档前后各约 3 秒的 FPS 档位。暂停、调整窗口或长间隔会丢弃未配对的样本。配对按完成时间统计，场景变化也会影响结果。

## 改动后的验证

- 运行 `make check` 重新构建离线 HTML，检查源码和打包后的录像。另用 `make build-site` 验证线上构建。
- 引擎或界面改动后，运行 `make playtest` 检查桌面和移动端 Chrome 视口。核对[两份大师录像](REPLAY_SYSTEM.zh-CN.md#回归样本)、双方教学、首局提示、演示及战术手册。逐项确认种子、结果、高光时机、操作与战场提示是否符合当前版本，更新受影响的示例并保留旧版录像回归样本。
