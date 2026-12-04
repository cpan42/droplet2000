# 确定性战争录像与回放系统技术文档

[English](./REPLAY_SYSTEM.md) | **简体中文**

> 适用版本：V4.8（架构自 V2.6 起持续演进） · 关联核心模块：[`src/core/rng.js`](../src/core/rng.js)、[`src/core/world.js`](../src/core/world.js)、[`src/core/replay.js`](../src/core/replay.js)、[`src/core/featuredReplays.js`](../src/core/featuredReplays.js)、[`src/main.js`](../src/main.js)、[`tools/recordMasterReplay.mjs`](../tools/recordMasterReplay.mjs)

---

## 1. 核心理念与技术选型

在《末日之战：水滴》的单场 ~5 分钟对局中，战场同时存在 **2,000 艘恒星级战舰**、动态空间哈希网格、金属残骸云、电磁弹幕、前进四光矛与随机恐慌碰撞。要在纯前端单文件（零后端、零外部依赖）中实现“本地保存 + 一键分享 + 自由视角观摩”的完整战争录像，常见有三种方案：

| 方案 | 实现方式 | 5 分钟单局体积 | 播放时能否自由缩放/移图/切小窗 | CPU/内存开销 |
| :--- | :--- | :---: | :---: | :---: |
| 视频录屏（`MediaRecorder`） | 录制 Canvas 视频帧 | `40 ~ 150 MB` | ❌ 固定死视角，无法操作小地图/微距镜 | 高 |
| 全量帧状态快照 | 每帧保存 2,000 舰坐标/状态 | `~80 ~ 200 MB` | ✅ 支持 | 极高（GC 压力大） |
| **确定性指令流录像（本方案）** | **保存开局种子 + 玩家操作指令流，回放时由引擎实时重演** | **`2 ~ 10 KB`** | **✅ 100% 支持自由缩放、拖图、微距镜、小地图与 1×~8× 倍速** | **极低（与正常游玩一致）** |

本系统采用与《魔兽争霸 III》（`.w3g`）、《星际争霸 II》（`.SC2Replay`）同源的 **确定性帧同步指令流录像（Deterministic Input-Log Replay）** 架构：

> **核心公式**：
> $$\text{完整 2,000 舰战局过程} = F_{\text{引擎}}\big(\text{Seed},\ \text{Side},\ \text{Difficulty},\ \{(\text{tick}_i,\ \text{cmd}_i,\ \text{args}_i)\}_{i=1}^{M}\big)$$

只要模拟内核 $F_{\text{引擎}}$ 满足**严格确定性（Determinism）**，只需保存几十到几百条稀疏的玩家指令，就能在任意浏览器、任意设备上 **100% 比特级逐帧还原** 2,000 艘战舰的每一次随机偏航、恐慌相撞、燃料舱殉爆与前进四突围。

---

## 2. 系统架构与工作流

### 2.1 模块协作关系

```mermaid
flowchart LR
    subgraph Input["输入与录制层"]
        Live["实时玩家操作<br/>(鼠键 / 触控 / 小地图)"] --> Dispatch["dispatchPlayerAction()<br/>整数化参数 + 执行 + 记录"]
        Dispatch --> Recorder["ReplayRecorder<br/>[tick, code, ...args]"]
    end

    subgraph Engine["确定性 60Hz 模拟内核"]
        RNG["createSeededRNG(seed)<br/>FNV-1a + mulberry32<br/>logic 流 / fx 流严格隔离"] --> World["BattleWorld (DT = 1/60s)<br/>2,000 舰物理 + 邮差求解 + 敌方 AI"]
        Dispatch --> World
        Player["ReplayPlayer<br/>按 tick 注入录制指令"] --> World
    end

    subgraph Vault["存储与分享层 (replay.js)"]
        Recorder -->|终局结算| Finalize["finalizeReplayRecord()"]
        Finalize --> Local["localStorage<br/>dd_my_battles_v1 (最近 24 局)"]
        Finalize --> Codec["分享编解码<br/>DDR1:Base64URL / .json"]
        Featured["featuredReplays.js<br/>内置大师局 (CEIL-01 & AI-F03)"] --> UI["「我的战局」面板"]
        Local --> UI
        Codec --> UI
        UI -->|选择播放 / 链接直开| Player
    end

    World --> Render["BattleRenderer<br/>主战场 + 左侧微距镜 + 右下小地图"]
```

### 2.2 录制与回放时序

```mermaid
sequenceDiagram
    participant User as 玩家 / 观众
    participant Main as main.js (60Hz 主循环)
    participant Rep as replay.js (录制/编解码)
    participant World as world.js (确定性内核)

    Note over User,World: 阶段一：实战录制
    User->>Main: 拖动猎杀框/突围框 / 按 Q·E·Space
    Main->>Rep: dispatchPlayerAction(world, recorder, 'B', x0, y0, x1, y1)
    Rep->>Rep: sanitizeActionArgs() 整数化坐标
    Rep->>World: applyReplayAction() 立即生效
    Rep->>Rep: recorder.actions.push([world.tick, 'B', ...])
    Main->>World: stepWorld(DT = 1/60)
    World-->>Main: 终局 (activeCount === 0)
    Main->>Rep: finalizeReplayRecord() -> 自动写入 localStorage

    Note over User,World: 阶段二：录像回放
    User->>Main: 点击播放 / 粘贴 DDR1: 分享码 / 打开 #replay= 链接
    Main->>World: createWorld({ seed, playerSide, difficulty })
    loop 每帧推进 (按 1× / 2× / 4× / 8× 步进)
        Main->>Rep: 取出所有 action.tick <= world.tick 的指令
        Rep->>World: applyReplayAction(world, action)
        Main->>World: stepWorld(DT = 1/60)
    end
```

---

## 3. 四大确定性铁律

1. **全逻辑禁用 `Math.random()`，实施双流种子伪随机隔离（[`src/core/rng.js`](../src/core/rng.js)）**：
   - 由种子经 FNV-1a 派生 `rng.logic`（`baseHash ^ 0x9e3779b9`，独占所有物理/判定/AI 抽签）与 `rng.fx`（`baseHash ^ 0x85ebca6b`，专供视觉粒子/火花/震动）。
   - 观众在回放中开关低性能特效、缩放镜头或快进跳转绝不会消耗 `rng.logic`，杜绝回放分叉。
2. **固定 60Hz 步长累加器（`DT = 1/60`）**：
   - 与 60Hz / 120Hz 屏幕刷新率彻底解耦，所有计时均以整数帧号 `world.tick` 为准；
   - 拉框 `0.28×` 战术子弹时间仅缩放 `accumulator`，不修改 `DT`，100% 保持比特级一致。
3. **实战与回放共用“参数清洗”统一指令入口（`dispatchPlayerAction`）**：
   - 所有输入均先经 `sanitizeActionArgs()` 整数化（`Math.round()`）后再执行实战与录制，保证 **实战参数 === 录像参数 === 回放参数**。
4. **只录玩家侧，敌方 AI 随内核原生确定性重演**：
   - `stepWorld(world, updateDropletAI, updateFleetAI)` 内部仅按固定帧周期调用敌方 AI 并读取 `world.rng.logic`，无需记录任何 AI 指令。

---

## 4. 录像数据结构与紧凑指令协议

### 4.1 录像记录对象（Schema `v: 1`）

```json
{
  "v": 1,
  "id": "featured_ai_master_ceil-01",
  "featured": true,
  "seed": "CEIL-01",
  "playerSide": "droplet",
  "difficulty": "normal",
  "totalTicks": 19140,
  "exactTicks": 19136,
  "summary": {
    "rank": "SSS",
    "score": 17507,
    "destroyed": 1999,
    "escaped": 0,
    "elapsedSec": 319
  },
  "actions": [
    [42, "B", -940, -135, -260, -3],
    [126, "F"],
    [252, "S"]
  ]
}
```

### 4.2 紧凑指令元组定义（V4.8 现行指令 + 历史兼容码）

每条指令为极简 JSON 数组 `[tick, code, ...args]`，按阵营分为两类：

| 阵营 | 指令码 `code` | 参数列表 `...args` | 对应内核函数 | 说明 |
| :---: | :---: | :--- | :--- | :--- |
| 水滴 | `'B'` | `x0, y0, x1, y1`（整数） | `setDropletKillBox(..., false)` | 右键拖拽拉出矩形猎杀框 |
| 水滴 | `'N'` | `x0, y0, x1, y1`（整数） | `queueDropletKillBox(...)` | `Shift + 右键` 预排下一顺位猎杀框 |
| 水滴 | `'Q'` | `x, y`（整数） | `quickInterceptAt(x, y)` | 右键单击 / 小地图右键精准斩首 |
| 水滴 | `'S'` | 无 | `commandDropletSnapSkill()` | 技能：锐角穿刺（`Q`，`30⚡`） |
| 水滴 | `'D'` | 无 | `commandDropletDragonSkill()` | 技能：银光巨龙（`Space`，`65⚡`） |
| 水滴 | `'F'` | 无 | `commandDropletFlareSkill()` | 技能：强光扫深海（`E`，`25⚡`） |
| 舰队 | `'O'` | `x0, y0, x1, y1`（整数） | `setFleetBreakoutBox(..., false)` | 右键拖拽/单击拉出深海突围框（自动连贯前进四） |
| 舰队 | `'H'` | 无 | `commandFleetFocusPin()` | 技能：电磁急停（`Q`，`30⚡`） |
| 舰队 | `'R'` | 无 | `commandFleetOverpressure()` | 技能：超压注液（`E`，`35⚡`） |
| 舰队 | `'Z'` | 无 | `commandFleetCloudCage()` | 技能：舍身铸云（`Space`，`50⚡`） |
| 舰队（历史兼容） | `'L' / 'C' / 'P' / 'A' / 'I' / 'X' / 'G' / 'U' / 'W' / 'K' / 'V' / 'M' / 'J' / 'Y'` | 旧版参数 | 兼容映射 | 保留解码支持，便于兼容历史版本分享码 |

> **体积实测**：内置双阵营大师示范局（水滴 `CEIL-01` `301` 条指令 + 人类舰队 `AI-F03` `100` 条指令）合并仅 **`12.3 KB`**；普通玩家 40~120 次操作的单局录像仅 **`2 ~ 4 KB`**。

---

## 5. 本地存储、跨端分享编码与导入机制

- **「我的战局」本地仓库**：存储于 `localStorage['dd_my_battles_v1']`（经 [`src/core/platform.js`](../src/core/platform.js) 封装以便移植小游戏），自动保留最近 **`24` 局**近期战绩并独立合并置顶大师示范局。
- **`DDR1:` URL 安全分享码**：[`encodeReplayToShareCode()`](../src/core/replay.js) 将短键压缩后的 JSON 经 UTF-8 安全 **Base64URL** 编码并加前缀 `DDR1:`：
  - **Web 在线环境（`http://` / `https://`）**：自动复制 `${origin}${pathname}#replay=DDR1:...` 直开链接；
  - **本地离线环境（`file://`）**：自动降级复制纯 `DDR1:...` 分享码粘贴导入；
  - **`.json` 文件通道**：支持一键导出/导入 `doomsday-replay-<seed>-<rank>.json`。

---

## 6. 影院级回放播放器实现细节

- **倍速步进（`1× / 2× / 4× / 8×`）**：缩放累加器 `accumulator += rawDt * speed` 并调整单帧步数上限；倍速 `> 2×` 自动静音防破音。
- **任意时间轴拖拽跳转（`seekReplayToTick`）**：向后跳直接静默快进，向前跳重置种子后关闭渲染/音效以纯 CPU 重算至目标帧；纯模拟耗时仅 **`~0.10 ms/tick`**，向前跳转 3 分钟（`10,800` 帧）仅需 **`~0.35 ~ 0.5 秒`**。
- **只读观众交互**：屏蔽战场修改操作，完整保留自由缩放拖图、光学小窗（`V`）、小地图（`M`）、`◎ 跟随水滴`、实时指令解说标签与 `⚔️ 我来挑战此局`。

---

## 7. 自动化比特级一致性校验管线

[`tools/recordMasterReplay.mjs`](../tools/recordMasterReplay.mjs) 录制后执行严格双跑 `verifyReplayDeterminism()` 硬断言：
1. 实跑录制 `(origTick, origSummary)` 与 `record.actions`；
2. 从零构建全新 `BattleWorld` 仅注入 `record.actions` 重跑；
3. 断言 **`w.tick === exactTicks && destroyed === orig.destroyed && escaped === orig.escaped && score === orig.score && rank === orig.rank`** 全部严格相等。

当前 V4.8 内置双阵营大师示范局实测校验结果：
- **水滴示范局 `CEIL-01`**：耗时 `319s` · 歼灭 `1999/2000` · **`0` 活舰逃逸** · `SSS`（`17,507` 分）· `301` 条指令 · **`100% BIT-EXACT PASS`**
- **人类舰队示范局 `AI-F03`**：耗时 `278s` · 活舰成功突围 **`248` 艘** · `SSS`（`25,798` 分）· 仅 `100` 条指令 · **`100% BIT-EXACT PASS`**
