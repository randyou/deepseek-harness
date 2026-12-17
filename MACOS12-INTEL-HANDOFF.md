# macOS 12 Intel 适配：Agent 交接文档

本文件交给后续在 Intel Mac 上继续开发与验证的 agent。先读本文件，再读[适配报告](MACOS12-INTEL-REPORT.md)、[中文安装指南](docs/macos-12-intel.zh.md)、[English guide](docs/macos-12-intel.md)。上游行为与项目规范仍以仓库根 [AGENTS.md](AGENTS.md) 和 `docs/` 为准。

## 当前状态

- 基线：上游 `master` 的 `0.3.0-rc.3` 发布线。当前分支为 `feat/macos-12-intel`，远程 fork 为 [randyou/deepseek-harness](https://github.com/randyou/deepseek-harness)。后续 agent 应直接克隆该分支，不要复制旧工作树或旧 `.git`。
- 目标平台：macOS 12.7.2 Intel x86_64。本次全部实机验证在 macOS **12.7.6**（Darwin 21.6.0、Intel Core i7-6820HQ、16 GiB、Command Line Tools 12.0.0）完成；12.7.2 点版本未取得验证。
- 结论：核心安装、构建、类型检查、聚焦测试、hygiene、Web 鉴权、Desktop 窗口/设置/插件页与 IPC 更新状态、未签名 Intel DMG 打包和挂载启动均已实现并取得实机证据。剩余工作是 macOS 12.7.2 点版本复验、Developer ID 签名/公证发布、Computer Use 原生能力和交互式 HMR 重载验证。
- 适配补丁：[macos12-intel.patch](macos12-intel.patch)，41 个文件，+858/-93 行，1,686 行、110,175 字节，SHA-256 为 `e54e7d9eddc7fbfe2d73196088850234ec0a333f8926f0caf4b908406319cc03`。补丁已通过洁净基线正向 `git apply --check` 和当前工作树反向 `git apply --check --reverse`；分支中的实际文件已包含这些修改，**不要再次应用该补丁**。

工作区的 `.cache/`、`node_modules/`、`lib/`、`.desktop-build/`、临时基线副本、下载压缩包和构建日志均为忽略文件或验证产物，不应提交。所有凭据、令牌、私有 IP 和本机路径不得写入提交或文档。

## 已完成内容

1. Electron 43.9.2 是最后支持 macOS 12 的主版本，内嵌 Node.js 24.23.0，满足仓库 Node.js `>=24.22.3` 下限。引导脚本固定版本并校验 SHA-256；生成的 `node`/`pnpm` 包装器传入 `--expose-internals`，并通过内联 `--import` 预加载设置 `process.defaultApp = true`。
2. `process.defaultApp = true` 使 yargs 等 CLI 解析器在 Electron Node 模式下沿用 Node 的脚本参数布局；没有它，electron-builder 会把自身 `cli.js` 当作未知位置参数。`scripts/primary-runtime/macos12-electron-node.sh` 与 `apps/desktop/scripts/node-bin/node` 使用相同参数。
3. `node-addon-require-builtin@0.1.10` 拒绝 Electron 43.9.2 指纹。Cordis Loader、profile 解析器和 HMR 包清单钩子在 `--expose-internals` 下直接使用 Node.js 内部模块；HMR 在 `internal/bootstrap/realm` 不可用时回退到 `internal/test/binding`，并会打印内部测试警告，这是已知现象。
4. 测试运行器在 Electron Node 下保留 `--expose-internals`（`vitest.shared.ts`），直接访问内部模块的测试改用 `scripts/test-internal-modules.ts` 探测辅助，避免触发不兼容 addon。
5. Desktop 开发启动、运行时准备、primary runtime 与 electron-builder 统一使用 Electron 43.9.2。`prepare-runtime.ts` 在解压 Electron 时临时关闭 Electron 的 ASAR 拦截以正常写入 `default_app.asar`；`package-target.ts` 仅为 electron-builder 设置 `ELECTRON_NO_ASAR=1`；`verify-runtime-archive.ts` 仅在父进程归档校验时切换该设置，最终 smoke 进程保持 ASAR 支持启用。
6. `prepare-dsh.ts` 在 macOS x64 的 primary-runtime smoke 中显式传入已准备的 Electron 路径；`runtime-payload-smoke.mjs` 在 Electron 暴露内部模块时使用 `require`，普通 Node.js 继续验证预编译 addon。
7. `native/system` 使用 `DSH_NODE_INCLUDE` 指向的 Electron 内嵌 Node.js 头文件编译 Node-API v8 插件；没有改动依赖版本、锁文件、CLI、配置格式或协议。
8. `cua-macos` 原生辅助程序在 Darwin 内核低于 23 时抛出代码为 `NATIVE_PLATFORM_UNSUPPORTED` 的 `NativeError`；动画器构建和 Desktop 准备阶段会明确发出警告并跳过。可选 `@trycua/cua-driver-darwin-x64` 0.28.0 要求 macOS 13，同样不可用。
9. 解析插件资源的脚本（`verify-package-meta`、`dev:bundle-registry`、`gen-official-bundle-catalog`、`verify-official-bundle-catalog`）使用 `node --import tsx/esm`，避免 `tsx` 重写参数时丢失 `--expose-internals`。

## 已执行验证证据

- `sh scripts/macos12/bootstrap-intel.sh` 成功；包装 `node` 报告 `v24.23.0` 且 `process.defaultApp === true`，`pnpm --version` 为 `11.28.5`。
- `pnpm install --frozen-lockfile` 完成（锁文件未变）。
- `pnpm run build` 输出 `run-gates: 10 passed, 0 failed, 0 skipped`，并实际编译 `native/system` Node-API 插件与 shared-texture x64 原生模块；Computer Use 动画器按预期跳过。
- `pnpm run typecheck` 通过 5/5。
- 聚焦测试通过：Desktop/runtime 7 个文件 63 个测试；profile-resolution/HMR/Computer Use 5 个文件 130 个测试；`profile-resolution.spec.ts` 与 `linked-resolution-matrix.spec.ts` 共 5,033 个测试；最终 `native-build.spec.ts` 与 `package-manifest.spec.ts` 72 个测试；`runtime-preparation.spec.ts` 16 个测试；`package-target.spec.ts` 与 `package-macos.spec.ts` 25 个测试。
- `pnpm run lint` 在原生 Node.js 22.24.0 下退出 0（仅有仓库 Node 版本下限警告，无 lint 诊断）。Oxlint 1.81.0 的 JS 插件后端在 Electron 43.9.2 Node 模式下会 SIGTRAP，故默认 Electron 运行时无法执行该命令。
- `pnpm run hygiene` 通过 34/34 个 gate。
- Web 实际启动与鉴权通过：未认证请求 HTTP 401（`Connect to this Host`），令牌 URL HTTP 303 并设置 Cookie，跟随重定向 HTTP 200，标题 `<title>DSH Local Build</title>`；日志包含预期的 `cua-macos` macOS 14 要求。
- Desktop 开发窗口在 Aqua 会话中启动，默认工作区、设置页、插件页正常渲染；IPC 更新状态为 `phase: idle`、渠道 `stable`、协议版本 1，设备信息为 `platform=darwin; os=12.7.6; app_arch=x64`。
- `pnpm run package:desktop:mac:x64:unsigned` 成功并输出最终 `DMG:` 行。DMG 为 262 MB，内含 966 MB 的 `DeepSeek Harness.app`；主可执行文件为 `x86_64`，`LSMinimumSystemVersion` 为 12.0，`codesign --verify --deep --strict` 通过（ad-hoc、hardened runtime）。
- 挂载该 DMG 后直接从只读卷启动 `DeepSeek Harness.app`，主窗口 `dsh-app://app/` 正常加载，默认工作区与输入区渲染成功，IPC 更新状态与设备信息正常。

最终一次 `pnpm run package:desktop:mac:x64:unsigned` 在最终代码与文档同步后执行并通过；生成的 DMG（262 MB，SHA-256 `cb04c7353787254818af98ba65519664b5d6fe9d1ca59ec25626ddeed7ea02ad`）已挂载并直接从只读卷启动，主窗口、默认工作区与 IPC 更新状态正常。

## 仍待完成

1. **macOS 12.7.2 点版本复验**：在真正的 Intel macOS 12.7.2 主机或虚拟机上执行构建、聚焦测试、`pnpm run hygiene`、Web 鉴权、Desktop 启动和未签名 DMG 打包及挂载启动。本次仅验证了 12.7.6。
2. **正式签名与发布**：Developer ID 签名、公证和更新源发布需要 owner 的 Apple 凭据与上游发布流程；未签名的本地 DMG 不代表可发布产物。需要开发者凭据的签名 `package:desktop:mac:x64:dir` 流程未单独运行。
3. **Computer Use 原生能力**：macOS 12 上不可用；若产品要求该能力，应基于上游源码以 macOS 12 deployment target 重编译辅助程序和驱动，并逐项验证系统框架 API。不要通过删除测试、修改平台检测或静默 catch 来伪装通过。
4. **交互式 HMR 重载**：已验证 HMR 包清单失效入口，但未在 Desktop 窗口内执行交互式文件变更重载。正式使用前应在目标 Desktop 窗口验证热更新。
5. **Oxlint JS 插件**：在当前 macOS 12 + Electron 43.9.2 组合下不可用；需要原生 Node.js 运行时（本次用 Node.js 22.24.0 验证）或更新的 macOS 环境。不要修改 `.oxlintrc.json` 绕过或删除 JS 插件。
6. **直接使用 `tsx` CLI 的脚本**：`tsx script.ts` 会丢失 `--expose-internals`。若脚本实例化 Cordis Loader 或解析插件资源，请改用 `node --import tsx/esm script.ts`，或在受支持的 Node.js 运行时下执行。

## 快速环境检查

```sh
git status --short
uname -m                    # 期望 x86_64
sw_vers                     # 期望 ProductVersion 12.7.x
uname -r                    # Darwin 21.x
DEVELOPER_DIR=/Library/Developer/CommandLineTools xcrun clang --version
pnpm --version              # 期望 11.28.5（从仓库引导脚本生成的 PATH）
node --version              # 期望 v24.23.0（Electron 的 Node 模式）
printf '%s\n' "$DSH_DESKTOP_ELECTRON_PATH" "$DSH_NODE_INCLUDE"
```

## 最后更新

2026-12-17：在 Intel macOS 12.7.6 实机上完成最终构建、类型检查、聚焦测试、hygiene、Web 鉴权、Desktop 启动、未签名 DMG 打包与挂载启动验证，并同步更新实现、测试、双语指南、报告与补丁。
