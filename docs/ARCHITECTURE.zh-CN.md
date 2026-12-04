# 工程架构与模块指南（Architecture Guide）

[English](./ARCHITECTURE.md) | **简体中文**

> 适用版本：V4.8 · 零外部图片 / 音频 / 运行时依赖 · 纯原生 Vanilla JS (ES Modules) + HTML5 Canvas 2D + Web Audio API

---

## 1. 模块目录结构

```text
droplet-vs-human-battleship/
├── src/                           # 18 个纯原生前端模块（开发态直接由静态服务器运行）
│   ├── index.html                 # 页面骨架、HUD、战报弹窗、我的战局与教程容器
│   ├── style.css                  # 深空 HUD、响应式布局与移动端安全区样式
│   ├── main.js                    # 主循环（固定 60Hz 累加器）、鼠键/触控状态机、回放与教学调度
│   ├── core/
│   │   ├── rng.js                 # FNV-1a + mulberry32 双流确定性伪随机（logic / fx 严格隔离）
│   │   ├── spatial.js             # 均匀空间哈希网格（加速 2,000 舰碰撞、扫射与邻域查询）
│   │   ├── names.js               # 35 艘原著名舰（双语）+ 三大舰队舰名生成器
│   │   ├── world.js               # 确定性模拟核心（2,000 舰物理、邮差路由、双阵营技能、结算与守恒）
│   │   ├── replay.js              # 指令整数化清洗、本地 24 局仓库、DDR1: Base64URL 编解码与 .json 导入导出
│   │   ├── featuredReplays.js     # 内置双阵营 100% Bit-Exact 大师示范录像（CEIL-01 & AI-F03）
│   │   ├── i18n.js                # 完整中英双语词典（英文取自《The Dark Forest》官方英译本）
│   │   └── platform.js            # 轻量跨端适配层（Web / 移动端 WebView，预留微信小游戏接口）
│   ├── ai/
│   │   ├── fleetAI.js             # 敌方人类联合舰队 AI（四阶段觉醒、同侧波次深海、终盘 3 通道分叉）
│   │   ├── dropletAI.js           # 敌方水滴 AI（满血三技能、热信号响应与舍身铸云盲扫迷航）
│   │   └── masterCoach.js         # 双阵营合法指令大师教练（支持同种子现场示范与实时策略字幕）
│   ├── render/
│   │   ├── camera.js              # 2D 镜头（无级缩放、拖拽、震动、移动端竖屏 90° 坐标映射）
│   │   ├── renderer.js            # Canvas 2D 主视口、左侧光学微距窗、右下角 RTS 小地图与离屏舰船精灵
│   │   └── fx.js                  # 固定容量粒子池（核火球、岩浆血河、激光华盖、暴击光环与浮字）
│   ├── audio/
│   │   └── audio.js               # 纯 Web Audio API 程序化合成器（五声音阶玉磬、核爆低频、深海低通与动态配乐）
│   ├── ui/
│   │   ├── shareCard.js           # 结算竖版星图轨迹艺术战报卡 PNG 生成器
│   │   └── tutorial.js            # 4 标签纯内联 SVG 图文教程弹窗 + 真实水滴局 5 拍沉浸式局内教学
│   └── variants/
│       └── config.js              # 基础配置元数据
├── tools/                         # 零依赖 Node.js 构建、测试与多核平衡评测工具链
│   ├── build.mjs                  # 递归解析 src/ ES import，一键打包为单文件 dist/index.html
│   ├── smokeTest.mjs              # 全难度自然终局、守恒与双跑确定性冒烟测试
│   ├── audit800.mjs               # 多核 worker_threads 800 局（8 档 × 100 种子）全维度统计评测
│   ├── recordMasterReplay.mjs     # 录制双阵营大师示范局并执行 100% Bit-Exact 双跑验证
│   ├── ceilingBench.mjs           # 双阵营 4 档快速基准对比工具
│   ├── balanceLab.mjs             # 早期参数敏感性与平衡扫描脚本
│   └── chromePlaytest.mjs         # 零第三方包本机 Chrome CDP 桌面 + iPhone 自动化实机与截图验测
└── dist/
    └── index.html                 # 自包含单文件构建产物（~545 KB，双击即可离线游玩）
```

---

## 2. 关键技术设计亮点

### 2.1 固定 60Hz 确定性内核（Deterministic Simulation）
- **逻辑与特效随机流严格隔离（`src/core/rng.js`）**：种子经 FNV-1a 派生 `rng.logic` 与 `rng.fx` 两条 `mulberry32` 序列；画面缩放、低特效开关或回放快进绝不会影响逻辑判定。
- **固定步长 `DT = 1/60`**：与 60Hz / 120Hz 屏幕刷新率完全解耦；拉框 `0.28×` 战术子弹时间仅缩放时间累加器 `accumulator`，不改动 `DT`，确保战术缓时与正常回放 100% 比特一致。
- **统一整数化指令入口（`dispatchPlayerAction`）**：实战操作与录像回放共享同一套整数化坐标与指令元组协议，完整 5 分钟 2,000 舰大战录像仅 `2~10 KB`。详见 [`REPLAY_SYSTEM.zh-CN.md`](./REPLAY_SYSTEM.zh-CN.md)。

### 2.2 2,000 舰实时渲染与邮差路径优化
- **离屏程序化战舰精灵**：启动时一次性将三大舰队 × 7 种舰态（`21` 张 `160×68` 超采样舰体 + 柔光引擎晕）预渲染至离屏 Canvas，主循环零矢量重绘开销，桌面与移动端均稳定满帧。
- **均匀空间哈希网格（`src/core/spatial.js`）**：高效支撑每帧 2,000 舰的贯穿射线检测、拉框查询、外环防叠聚分离与双舰恐慌碰撞检测（纯模拟仅 `~0.11–0.13 ms/tick`）。
- **混合邮差求解器（`buildPostmanRoute`）**：在猎杀框内依据目标几何形态自动切换**规整队列“弓字形”S 扫列**与**散乱集群 2-Opt 去交叉 TSP**，并严格按 `P0 前进四 → P1 深海 → P2 常规 → P3 弃舰空壳` 分层排序。

### 2.3 程序化 Web Audio 音景与单文件构建
- **零音频文件**：全部音效（五声音阶玉磬连穿旋律、水滴光环低频脉冲、远近衰减核爆、前进四尖啸、电磁急停与暴击和弦）由 `OscillatorNode` + `BiquadFilterNode` + 噪声缓冲实时合成，配主压缩器防破音。
- **零第三方依赖打包器（`tools/build.mjs`）**：使用原生 Node.js 按拓扑顺序内联全部 18 个 ES 模块、CSS 与 HTML，输出单一无外链 `dist/index.html` 并执行自包含与语法校验。

---

## 3. 常用开发与验证命令

需要 **Node.js ≥ 18**（全程零 `npm install`）：

```bash
# 1. 构建单文件自包含产物 dist/index.html
node tools/build.mjs

# 2. 运行全难度自然终局 + 双跑确定性冒烟测试
node tools/smokeTest.mjs

# 3. 多核并行运行 800 局（8 档 × 100 种子）平衡统计评测（传参可指定每档种子数）
node tools/audit800.mjs 100

# 4. 重新录制并 100% Bit-Exact 校验双阵营内置大师示范局
node tools/recordMasterReplay.mjs

# 5. 本机 Chrome 桌面 + iPhone 自动化实机与截图验测（macOS 需已安装 Chrome）
node tools/chromePlaytest.mjs
```
