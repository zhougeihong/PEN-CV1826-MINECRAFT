# PEN-CV1826-MINECRAFT

为 CV1826 词典笔制作的 Minecraft 原版风格移植与原生渲染实验项目。

## 当前状态

- PenOS/Falcon mini-app，App ID：`6d696e6563726166`
- 原生软件世界渲染：原始生物群系、结构、装饰、洞穴/峡谷/矿物子集
- 存档世界创建、区块异步加载、场景/背包保存与重新进入；应用退出/重启后仍保留
- 原生 `listWorlds()` 扫描持久存档并在创建面板显示最近存档入口
- 创建面板可选创造/生存模式，以及和平/简单/普通/困难难度
- 设置页内置模组页：夜视（原生全亮）、TNT 引爆（挖掉 TNT 时破坏附近方块）、矿车铁轨（站在铁轨上移动加速的简化版）、禁刷怪、禁火势、自然回血；属于本地内置规则/渲染模组，不是第三方脚本加载器
- 修复持久存档打开后因 JS 路径校验只接受 `/tmp/mc` 而返回主页的问题
- Canvas 安全帧输出路径，保留 JS Canvas 回退；世界帧使用原生局部差分和 Canvas 瓦片缓存
- 种子编辑先尝试系统数字输入；不可用时提供内置数字回退键盘（uint32 范围校验）
- 针对 CV1826 设备的 800×254 世界界面布局、触控移动和拖动视角
- 预览/世界改用各自固定 backing 尺寸的 Canvas；运行时显式设置 800×254/960×266，并在 backing 不一致时使用缩放兜底，避免世界画面右侧留白
- 世界帧传输与 Canvas 局部重绘优化；创建存档使用 PenOS 兼容的 `statx` 文件身份回退
- 种子输入目前尝试 CVIA 系统数字编辑器，显示失败时回退至本地数字输入面板；完整 Loli/Rime 拼音键盘未移植
- 设备世界视角拖动、方向键与动作按钮布局适配（已验证视角角度和移动坐标变化）
- 帧传输与采样优化已构建；发布版实际游玩帧率仍需在目标设备上继续分段测量
- 每帧区块状态轮询改为 200ms（加载/独占任务期间仍每帧检查），减少原生字符串与 JSON 开销

## 构建与安装

需要 Windows/ARM 构建工具链、CMake、Ninja、Python、Node.js，以及 Falcon mini-app CLI。

```powershell
cd tools/minecraft-archive-review/Minecraft-main
$env:PYTHONUTF8='1'
cmake --build jsapi/build/zig-armv7 --parallel 4
cd ui
pnpm install --frozen-lockfile
pnpm exec tsc --noEmit
# 使用项目内 pack-local.cjs 生成 AMR
node pack-local.cjs
```

安装到设备：

```sh
miniapp_cli install 6d696e6563726166.1_0_19.amr
miniapp_cli start 6d696e6563726166
```

## 安全与存档说明

设备端把世界保存在应用持久目录 `/userdisk/miniapp/data/mini_app/pkg/6d696e6563726166/data/worlds/world-…/`；普通退出和重启后仍可在创建面板打开，卸载应用会删除应用数据。项目不会自动替换用户原版存档，不把 Surface 指针当作 native 指针，也不会直接写 `/dev/fb0`。旧版 `/tmp/mc` 临时世界不会由代码自动迁移。

## 性能说明

设备端为软件渲染；Canvas 没有可用的 `ImageData` 上传接口，因此使用受支持的 Canvas 绘制调用提交安全帧。世界模式采用原生增量帧差传输、中央细采样与外围合并绘制、原生帧缓存、区块视距自适应，并避免弹出全屏设置/聊天界面时提交被遮挡的像素帧。性能是设备与场景相关的实验结果，请以设备日志中的 `MINECRAFT_RENDER_STATS` 为准；没有对帧率提升幅度作保证。

## 输入法

CVIA 设备先请求固件系统文本输入法处理种子等字段；若系统编辑器未能弹出，则提供内置数字回退键盘供种子输入。键盘会话按 UUID 隔离，确认时才写回字段；取消或关闭会丢弃未确认输入。Loli 内置中文/拼音软键盘尚未接入；项目不复制其词库，也不启用 CVIA 上不可用的 Rime 引擎。

## 版权与侵权联系

> **本项目基于 POSC 社区奠基人 wyxdlz54188 创作，如有其他侵权内容请联系我删除。**

本项目使用的 Minecraft、Mojang/Microsoft 及相关美术资源、名称和商标归其各自权利人所有。本仓库不主张拥有这些第三方权利；如需再分发，请先确认相应许可。
