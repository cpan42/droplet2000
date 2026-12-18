# 末日之战：水滴

[English](README.md) · **简体中文** · [在线游玩](https://droplet2000.com/) · [下载离线版](https://github.com/cpan42/droplet2000/raw/refs/heads/main/dist/index.html)

一枚水滴，面对两千艘战舰。在刘慈欣的《三体Ⅱ：黑暗森林》里，只有两艘战舰逃出了这场战斗。换你指挥，能多救出多少艘？如果操控水滴，你能拦下最后两艘吗？

[![首页的水滴和人类联合舰队阵营选择](docs/screenshots/title-zh.jpg)](https://droplet2000.com/)

## 第一局怎么玩

**三体水滴**　按住鼠标右键，沿一列战舰拉出细长的框，松手出击。框越贴合阵列，水滴绕的路越少。按住 Shift 再拉一框，可以预排下一段路线。留些能量追击快要越过外圈的战舰。

**人类联合舰队**　先观察水滴入场。指挥解锁后，右键框住外缘的一小队战舰，再去另一侧组织突围。战舰完成深海注液、点火并进入前进四后，才有机会冲出逃逸线。

触屏用单指拖动下令，双指移动和缩放。电脑上用左键或中键拖动画面，滚轮缩放，**Esc** 暂停。**实战教学**可以分阵营练习，**战术手册**里有图解技巧和可搜索的名词解释。

| 追踪水滴航迹 | 复盘一场战斗 |
| --- | --- |
| [![战斗回放中的水滴航迹和分散的舰队](docs/screenshots/battle-zh.jpg)](docs/screenshots/battle-zh.jpg) | [![战报中的星图、事件编年史和精彩时刻](docs/screenshots/report-zh.jpg)](docs/screenshots/report-zh.jpg) |

## 下一局试试什么

- **每日竞技场**每天 UTC 零点刷新，全球玩家使用同一种子。昨日地图可以练习，线上成绩由服务器回放验算。
- **我的战局**保留最近 24 份本地录像，另有两份大师示范。打开「详情」查看用时和日志，沿星图追溯水滴航迹，或在突围名册里找到幸存的战舰。点击高光直接回看。换设备前可以导出录像。
- 挑战个人最佳和 21 项成就，或者用同一个种子换边，看看对手眼中的战场。

## 本地运行

离线游玩只需保存 [dist/index.html](dist/index.html)，双击打开。舰船、场景和特效由 Canvas 2D 实时绘制，声音由 Web Audio 合成。游戏无需外部素材或运行时依赖。排行榜、录像短链和意见反馈需要在线服务。

开发环境建议使用最新的 Node.js 22（至少 22.13）、npm、Make 和 Python 3。

```sh
npm ci
make dev            # http://localhost:8080
make check          # 构建并检查模拟、内容和打包后的录像
make build-site     # 生成 Cloudflare Workers 站点目录 site-dist/
make playtest       # 用 Chrome 试玩双阵营
```

[工程架构](docs/ARCHITECTURE.zh-CN.md) · [玩法与计分](docs/GAME_DESIGN.zh-CN.md) · [录像系统](docs/REPLAY_SYSTEM.zh-CN.md) · [贡献指南](CONTRIBUTING.md) · [更新记录](CHANGELOG.md) · [MIT 协议](LICENSE)

## 数据与致谢

离线版不发起网络请求。存档保存在当前浏览器和站点下。线上版使用无 Cookie 的聚合统计，尊重 DNT 和 GPC 设置。统计包括操作里程碑和页面可见时长区间。浏览器在本地保存首次记录到的正式开局分钟和回访日，用于汇总次日及第七日回访。清除站点数据会重置记录。分享短链会上传录像，竞技场提交包含用于验算的指令记录。意见反馈可选填联系邮箱，与统计数据分开保存。

![木星旁的战场遗迹与制作名单](docs/screenshots/credits-zh.jpg)

本作是致敬刘慈欣《三体Ⅱ：黑暗森林》的非商业同人作品。原著世界观和少量引文的权利归相应权利人所有，英文引文由项目译写。详见[制作名单](src/config/credits.js)或游戏内的「关于」。
