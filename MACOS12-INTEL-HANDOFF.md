# macOS 12 Intel 适配：Agent 交接文档

本文件交给后续在 Intel Mac 上继续开发与验证的 agent。先读本文件，再读[适配报告](MACOS12-INTEL-REPORT.md)、[中文安装指南](docs/macos-12-intel.zh.md)、[English guide](docs/macos-12-intel.md)。上游行为与项目规范仍以仓库根 [AGENTS.md](AGENTS.md) 和 `docs/` 为准。

## 当前状态

- 基线：上游 `master` 提交 `d87fa15ef2c744cab21b4684eb7bd3d882c36a39`，仓库版本 `0.3.0-rc.3`。
- 远程 fork：[randyou/deepseek-harness](https://github.com/randyou/deepseek-harness)，分支 [`feat/macos-12-intel`](https://github.com/randyou/deepseek-harness/tree/feat/macos-12-intel)。后续 agent 从该 fork 克隆即可：`git clone --branch feat/macos-12-intel https://github.com/randyou/deepseek-harness.git`。
- 分支：`feat/macos-12-intel`。本目录中的 macOS 12 Intel 适配、测试、指南、报告与本文档提交在该分支；不要直接修改 `master`。
- 适配补丁：[macos12-intel.patch](macos12-intel.patch)，29 个文件，+697/-49 行，83,119 字节。补丁 SHA-256 为 `ad96f4c435e5cf5bf00bb4f529c8d3fbe4af54908d789b9a52b915bacc024e9c`。补丁是给上游洁净基线的可审查交付物，分支里的实际文件已包含这些修改，**不要再次应用该补丁**。
- 目标平台：macOS 12.7.2，Intel x86_64。已实际验证的主机是 Intel x86_64、macOS **12.7.6**（Darwin 21.6.0），不是 12.7.2；12.7.2 上的整套验收仍待做。
- 结论：核心安装、构建、CLI、Web 与 HMR 加载路径已实现并取得实机证据；桌面窗口交互、最终改动后的完整构建和打包仍未验收。Computer Use 的原生辅助程序/动画与可选 CUA 驱动要求更高 macOS 版本，macOS 12 上不可用，这是已明确报告的剩余限制，不是静默跳过。

## 交付文件

| 文件 | 用途 |
| --- | --- |
| [macos12-intel.patch](macos12-intel.patch) | 面向洁净上游基线的统一补丁，含全部平台适配与测试。 |
| [MACOS12-INTEL-REPORT.md](MACOS12-INTEL-REPORT.md) | 逐文件改动原因、根因分析、验证范围、风险和替代方案。 |
| [docs/macos-12-intel.zh.md](docs/macos-12-intel.zh.md) / [docs/macos-12-intel.md](docs/macos-12-intel.md) | 目标机从零安装、构建、运行和预期输出。两文件由配对校验覆盖，代码块必须保持逐字节一致。 |
| [scripts/macos12/bootstrap-intel.sh](scripts/macos12/bootstrap-intel.sh) | 下载并校验 Electron 43.9.2、pnpm 11.28.5、Electron 内嵌 Node.js 24.23.0 头文件，生成包装命令。 |
| [scripts/primary-runtime/macos12-electron-node.sh](scripts/primary-runtime/macos12-electron-node.sh) | 打包后的 primary runtime 使用 Electron Node 模式的入口。 |

工作区的 `.cache/`、`node_modules/`、`lib/`、`.desktop-build/`、临时基线副本、下载压缩包和构建日志是忽略文件或验证产物，不应提交。Windows 上的旧工作树是部分克隆，且其 `.git/index` 曾因中断的 reset 缺失/为空；后续 agent 应**重新克隆已推送分支**，不要复制或复用这个 `.git` 目录，也不要依赖旧工作树的 `git status`。

## 已完成内容

1. Electron 43.9.2 是最后支持 macOS 12 的主版本；适配通过 `ELECTRON_RUN_AS_NODE=1` 使用其内嵌 Node.js 24.23.0，满足根 `package.json` 的 Node.js `>=24.22.3` 下限。引导脚本固定版本并验证 SHA-256，生成的 `node`/`pnpm` 包装器带 `--expose-internals`。
2. Desktop 开发启动、运行时准备、primary runtime、electron-builder 打包统一使用 Electron 模式；新增 `DSH_DESKTOP_ELECTRON_PATH`、`DSH_NODE_INCLUDE` 环境变量以使用显式工具链路径。没有改变 npm 依赖版本、锁文件、CLI、配置格式或协议。
3. `node-addon-require-builtin@0.1.10` 不支持 Electron 43.9.2 指纹。Cordis Loader 和 profile 解析器在 Electron 下直接用 Node.js 内部模块；HMR 在 `internal/bootstrap/realm` 不可用时回退到 `internal/test/binding`。警告 `internal/test/binding` 仅用于内部测试属于已知现象。
4. `native/system` 使用 `DSH_NODE_INCLUDE` 指向的 Electron 内嵌 Node.js 头文件编译 Node-API v8 插件；保留原生 Node.js 构建路径。
5. macOS Computer Use 辅助程序和 Swift 动画器要求 macOS 14，可选 `@trycua/cua-driver-darwin-x64` 0.28.0 要求 macOS 13。构建和运行时会在这些位置明确报告并跳过辅助程序/动画构建或报告不可用，其他能力继续构建。
6. 测试覆盖运行时选择、打包准备、primary runtime、profile 解析器与 HMR 回退。`apps/desktop/tests/dev.spec.ts` 显式清除从外部继承的 `DSH_DESKTOP_ELECTRON_PATH`，避免真实工具链环境变量覆盖测试夹具。`docs/development.md`、`docs/development.zh.md` 与 README 的平台说明也同步更新。

## 已有验证证据（不要重复当成最终验收）

- 真实 Intel macOS 12.7.6 主机完成引导脚本，输出 `macOS 12 Intel toolchain is ready at ...`；`pnpm --version` 为 `11.28.5`。
- 该主机 `pnpm install --frozen-lockfile` 成功；选择新版 Command Line Tools 后 `pnpm run build` 退出码 0，输出 `run-gates: 10 passed, 0 failed, 0 skipped`，并输出 `PASS native addon`。
- `pnpm dsh web --help` 成功；真实 Web 启动后未认证请求返回 HTTP 401，带令牌 URL 返回 303 并设置 Cookie，跟随重定向返回 HTTP 200，页面标题 `DSH Local Build`。
- HMR 包清单失效入口在 Electron 43.9.2 下运行并输出 `HMR_INVALIDATE_OK`（同时打印 `internal/test/binding` 警告）。
- Windows 最终工作树 `pnpm run typecheck` 通过 5/5；Desktop 聚焦测试 5 个文件通过、`56 passed | 4 skipped`，其中 `dev.spec.ts` 为 9/9；修改过的 TypeScript 文件 oxlint 无警告/错误。最终补丁正向和反向 `git apply --check` 成功，应用后 29 个文件哈希与工作树一致。

## 交接时仍待完成

### P0：重建并确认最终状态

1. 在新位置从用户远程克隆该分支，确认 `git status --short` 为空，记录 `git rev-parse HEAD`、`uname -m`、`sw_vers`、`uname -r`、`xcrun clang --version` 和 `node`/`pnpm` 版本。若是 macOS 12.7.2 主机，优先在该机完成本清单；若仍只有 12.7.6，则保留这一差异并在验收结果中明确写“未在 12.7.6 之外的 12.7.x 点版本验证”。
2. 在干净克隆中按[中文安装指南](docs/macos-12-intel.zh.md)从零执行 bootstrap、环境导出、`pnpm install --frozen-lockfile`、`pnpm run build`。如果旧 Xcode 报 `invalid version number in '-mmacosx-version-min=11.0'`，在当前 shell 执行 `export DEVELOPER_DIR=/Library/Developer/CommandLineTools` 再重试；不要把这个环境选择写死到仓库配置。保存完整退出码、架构、工具链版本与 `run-gates` 汇总。
3. 最终成功构建必须包含最后一次 HMR 回退和 `dev.spec.ts` 夹具修正；上一轮 Intel 成功完整构建早于这两项变更。随后重跑 `pnpm run typecheck` 与相关的 Desktop、HMR、primary runtime 测试，不再用较早的成功代替最终结果。
4. 重新执行 Web 实际启动/鉴权验证，并记录 `cua-macos` 关于 macOS 14 的提示。若需真实模型请求，只在 Mac 环境或本机未跟踪的 `.env` 中配置 `DEEPSEEK_API_KEY`；不要提交任何凭据、私有 IP 或本机路径。

### P1：此前未运行的验收路径

1. 运行 `pnpm run typecheck`、`pnpm run lint`、聚焦测试和（资源允许时）`pnpm run hygiene`；记录哪些通过、哪些因网络、签名或 macOS 12 上游能力限制没有通过。
2. 在 Intel Mac 实际启动 Desktop：`pnpm run dev:desktop`（先构建再启动）或构建后的 `pnpm run start:desktop`。验证主窗口打开、加载工作区、设置与 IPC/更新检查中不依赖 macOS 14 的部分；截图、日志和失败堆栈要存入交接记录。若窗口崩溃，优先区分 Electron 最低系统限制、GPU/架构问题、应用未签名隔离属性与 DSH 代码问题。
3. 运行 `pnpm package:desktop:mac:x64:unsigned` 并实际挂载/启动生成的 Intel DMG；再运行 `pnpm package:desktop:mac:x64:dir` 做应用目录验证。记录生成路径、产物架构（`file`/`lipo -info`）、启动结果和 quarantine/签名提示。未签名产物只用于本地验证，不代表可发布；签名、公证和发布需要 owner 的 Apple 凭据以及上游发布流程。
4. 在导出真实 `DSH_DESKTOP_ELECTRON_PATH` 的同一个 shell 下重跑 `apps/desktop/tests/dev.spec.ts`，确认新夹具仍隔离外部环境并 9/9 通过；Windows 的结果不能替代这次实机确认。

### P2：平台能力边界与继续开发方向

- macOS 12 上 Computer Use 的截图、控制、绘制和 Swift 动画不保证可用。不要用删除测试、改平台检测为支持或静默 catch 来“通过”。若产品要求该能力，应基于上游源码以 macOS 12 deployment target 重编译辅助程序和驱动，并在 Intel macOS 12 上分别验证；这属于新的开发工作，必须另开变更并记录风险。
- 若最终构建/桌面运行仍失败，先在失败机器上收集最小日志和可复现命令，再改代码。优先检查：`DEVELOPER_DIR` 是否选中新 CLT、`DSH_NODE_INCLUDE` 是否指向 `.cache/dsh-macos12/node-headers/include/node`、Node/Electron 实际版本、产物架构、是否错误地对上游补丁重复 `git apply`。
- 任何新修改应保持平台适配范围，不无关重构、不改现有对外接口/配置格式，更新相应测试与双语指南；提交前关注根 [AGENTS.md](AGENTS.md) 与 `docs/AGENTS.md`，不要把本交接文档当成产品文档或模型可见提示。

## 快速环境检查

```sh
git status --short
uname -m                    # 期望 x86_64
sw_vers                     # 期望 ProductVersion 12.7.x
uname -r                    # Darwin 21.x
xcrun clang --version
pnpm --version              # 期望 11.28.5（从仓库引导脚本生成的 PATH）
node --version              # 期望 v24.23.0（Electron 的 Node 模式）
printf '%s\n' "$DSH_DESKTOP_ELECTRON_PATH" "$DSH_NODE_INCLUDE"
```

## 最后更新

2026-12-17，适配提交准备交接时。Intel 实机验证主机随后已不可达；访问方式与凭据请向仓库 owner 获取，不要假定它仍在线或把其地址写入提交。
