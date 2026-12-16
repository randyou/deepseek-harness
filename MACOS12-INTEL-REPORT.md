# DeepSeek Harness：macOS 12.7.2 Intel 适配报告

本报告对应 2026-12-16 拉取的开源 DeepSeek Harness 快照（仓库版本 0.3.0-rc.3）。统一补丁为 [macos12-intel.patch](macos12-intel.patch)，安装与运行指南为 [docs/macos-12-intel.zh.md](docs/macos-12-intel.zh.md)，英文版为 [docs/macos-12-intel.md](docs/macos-12-intel.md)。

## 结论与验证范围

平台适配已实现，补丁包含 29 个文件，新增 697 行、删除 49 行，补丁大小 83,119 字节，SHA-256 为 `ad96f4c435e5cf5bf00bb4f529c8d3fbe4af54908d789b9a52b915bacc024e9c`。在 `core.autocrlf=false` 的洁净上游基线上执行 `git apply --check`、`git apply` 成功，应用后的 29 个文件与当前工作树逐字节 SHA-256 一致；在修改后的工作树上 `git apply --check --reverse` 也成功。

已在真实 **Intel x86_64、macOS 12.7.6（Darwin 21.6.0）、Command Line Tools 12** 主机上执行并通过的主要路径：

- `scripts/macos12/bootstrap-intel.sh` 完成：Electron 43.9.2、pnpm 11.28.5、Node.js 24.23.0 头文件均完成校验，输出 `macOS 12 Intel toolchain is ready at ...`，包装的 `node` 和 `pnpm` 可运行。
- `pnpm install --frozen-lockfile` 完成。
- `pnpm run build` 在通过 `DEVELOPER_DIR=/Library/Developer/CommandLineTools` 选择新版命令行工具后通过，输出 `run-gates: 10 passed, 0 failed, 0 skipped`，并实际构建 `native/system` Node-API 插件（`PASS native addon`）。主机默认选择的是旧 Xcode 11，最初因 `-mmacosx-version-min=11.0` 不受支持而失败；这是旧 Xcode 环境问题，指南已给出检测与 `DEVELOPER_DIR` 处理。
- 适配后的 `pnpm dsh web --help` 成功退出。真实启动 Web 服务后：未认证请求返回 HTTP 401 和 `Connect to this Host`；请求带令牌 URL 返回 303 并设置 Cookie，跟随重定向后返回 HTTP 200，页面标题为 `DSH Local Build`。服务日志明确报告 `cua-macos` 需要 macOS 14，此为已声明的 Computer Use 限制。
- Electron 43.9.2 的 Node.js 模式下，Cordis profile 解析器和 HMR 包清单失效入口确实完成：HMR 探针输出 `HMR_INVALIDATE_OK`，首次使用时 Node.js 打印 `internal/test/binding` 仅限内部测试的警告。
- 本次验证**不是 macOS 12.7.2**，也未在 Intel Mac 上执行 Desktop 窗口启动、Electron 桌面功能交互或未签名 DMG 打包。它们是仍需在目标机执行的验收步骤。

最终改动后的验证边界如下，避免把较早的成功说成全量通过：

- 成功的完整 Intel 构建早于最后一次 HMR 回退改动；在该 HMR 改动上传后，仅重新执行了本地类型检查、lint 和 Intel Mac 上的 HMR 入口探针，未能在 Intel Mac 上重跑最终完整构建。Intel 主机随后网络不可达。
- 在 Intel Mac 上按安装导出运行 Desktop 聚焦套件时，首次结果为 4 个测试文件通过、`apps/desktop/tests/dev.spec.ts` 失败；共 54 个测试通过、5 个测试失败。失败原因是测试夹具继承了为真实运行而导出的 `DSH_DESKTOP_ELECTRON_PATH`，真实路径覆盖了夹具期望的假 Electron。已让测试夹具显式清除该变量并新增覆盖路径用例；在 Windows 工作树上最终 5 个 Desktop 聚焦文件通过，`56 passed | 4 skipped`，其中 `dev.spec.ts` 为 `9 passed`。修改后的测试未能在 Intel Mac 上重跑。

## 根因与平台约束

- 仓库根 `package.json` 要求 Node.js 24.22.3 或更高。官方 Node.js 24.22.3 的 macOS x64 可执行文件最低要求 macOS 13.5，不能直接作为 macOS 12 Intel 的运行时。
- Electron 44 要求 macOS 13；Electron 43 是仍支持 macOS 12 的最后一个主版本。本适配选择 Electron 43.9.2，它内嵌 Node.js 24.23.0，满足仓库的 Node.js 下限。存在 macOS 12 发行版的 Electron 43.0.0 只内嵌 Node.js 24.17.0，低于仓库要求，且切换 Electron 本身并不能规避下文原生插件指纹问题。
- 所有脚本文档所需的运行命令改用 Electron 的 `ELECTRON_RUN_AS_NODE=1` 模式。仓库 Node-API 插件使用引导脚本提供的 Electron 内嵌 Node.js 头文件（`DSH_NODE_INCLUDE`）编译，ABI 仍是 Node-API v8。
- Electron 43.9.2 与预编译的 `node-addon-require-builtin` 0.1.10 指纹不匹配：失败信息为 `Unsupported Electron runtime fingerprint: Node 24.23.0, V8 15.0.245.31-electron.0`。包装命令改为传 `--expose-internals`，Cordis 插件加载器使用 Node.js 内部模块，不再依赖该预编译插件。根因和绕过方式经 Electron 43.9.2 探针实际验证。
- `internal/bootstrap/realm` 在 Electron 下不可用，而 `internal/test/binding` 可用；HMR 的包清单钩子因此在保留原生 Node.js 路径的同时加入回退。
- Computer Use 的原生 macOS 辅助程序与 Swift 动画程序要求 macOS 14（Darwin 内核 23）；可选 `@trycua/cua-driver-darwin-x64` 0.28.0 的 x86_64 Mach-O 要求 macOS 13。这些下游二进制无法由仓库分支改动变成 macOS 12 兼容。适配会在相应位置明确报告并跳过动画构建或报告 Computer Use 不可用，不拖垮其余构建。
- pnpm 11.28.5 本身是 JavaScript 包管理代码；通过上述 Electron Node.js 包装命令运行。引导下载的官方 Node.js 24.23.0 仅使用其头文件（头文件是文本声明，不包含在该 Mac 上运行的最低系统版本限制）；未在 macOS 12 上运行官方 Node.js 24.23.0 可执行文件。

## 按文件列出的改动与原因

| 文件 | 改动及原因 |
|---|---|
| [scripts/macos12/bootstrap-intel.sh](scripts/macos12/bootstrap-intel.sh) | 新增。校验 Darwin/x86_64，固定并 SHA-256 校验 Electron 43.9.2、pnpm 11.28.5、Node.js 24.23.0 头文件；生成 `node` 与 `pnpm` 包装命令，设置 `ELECTRON_RUN_AS_NODE=1`、`--expose-internals`、`DSH_NODE_INCLUDE`。 |
| [apps/desktop/scripts/desktop-electron.mjs](apps/desktop/scripts/desktop-electron.mjs)、[desktop-electron.d.mts](apps/desktop/scripts/desktop-electron.d.mts) | 对 `darwin`/`x64` 固定 Electron 43.9.2，其他目标保持原有版本；提供开发用 Electron 绝对路径覆盖的解析与校验。 |
| [apps/desktop/scripts/prepare-runtime.ts](apps/desktop/scripts/prepare-runtime.ts) | 准备阶段返回 Electron 可执行文件与内嵌 Node.js 版本；Intel macOS 先准备 Electron，再传给 primary runtime，避免下载要求 macOS 13.5 的官方 Node.js。其他平台保持原流程。 |
| [apps/desktop/scripts/prepare-primary-runtime.ts](apps/desktop/scripts/prepare-primary-runtime.ts) | `mac-x64` 使用已准备的 Electron Node.js 运行时，冒烟检查显式使用该 Electron 可执行文件。 |
| [scripts/primary-runtime/prepare.ts](scripts/primary-runtime/prepare.ts) | 增加内部 `ElectronNodeRuntime` 选项；`mac-x64` 资源包用脚本启动器替代官方 Node.js，并在运行时清单/摘要记录实际 Node.js 版本。 |
| [scripts/primary-runtime/macos12-electron-node.sh](scripts/primary-runtime/macos12-electron-node.sh) | 新增。从 `DSH_DESKTOP_NODE_EXECUTABLE` 或所在应用包的 `Info.plist` 定位 Electron，校验版本后以 Node.js 模式与 `--expose-internals` 启动。 |
| [apps/desktop/scripts/electron-builder-config.mjs](apps/desktop/scripts/electron-builder-config.mjs) | Intel macOS 的 electron-builder 使用同一个 Electron 43.9.2 发行包，防止打包回退到不兼容的默认 Electron。 |
| [apps/desktop/scripts/dev.ts](apps/desktop/scripts/dev.ts) | Desktop 开发启动支持 `DSH_DESKTOP_ELECTRON_PATH`，用于选择 Electron 43.9.2；探测内嵌 Node.js 并传给 primary runtime；启动子进程前移除继承的 `ELECTRON_RUN_AS_NODE`。 |
| [native/system/scripts/build.ts](native/system/scripts/build.ts) | 原生插件编译优先读取 `DSH_NODE_INCLUDE` 指定的 Electron 内嵌 Node.js 头文件；未设置时保持上游从 `process.execPath` 推导头文件的行为。 |
| [packages/boot/app-boot/src/profile-resolution/resolver.ts](packages/boot/app-boot/src/profile-resolution/resolver.ts) | 在 `--expose-internals` 包装下直接用 `require` 读取五个 Node.js 内部模块，避免触发预编译插件的 Electron 指纹拒绝；普通 Node.js 保留原插件路径。已通过实际 Web 启动验证。 |
| [packages/boot/hmr/src/package-manifest.ts](packages/boot/hmr/src/package-manifest.ts) | 保留 `internal/bootstrap/realm` 优先路径；Electron 隐藏 realm 时，通过暴露的 `internal/test/binding` 取得 `internalBinding('modules')`。已通过入口探针验证；会打印 Node.js 内部测试 API 警告。 |
| [packages/computer-use/cua-macos/src/native-build.ts](packages/computer-use/cua-macos/src/native-build.ts) | 增加 `supportsNativeComputerUse(platform, release)`；Darwin 内核低于 23 时在原生辅助程序构建/加载路径明确报告要求 macOS 14。 |
| [packages/computer-use/cua-animations/native/build.mjs](packages/computer-use/cua-animations/native/build.mjs) | macOS 12 上 `--check-toolchain` 返回 2 并打印原因，实际构建抛错，不调用要求 Swift 6/macOS 14 的工具链。 |
| [apps/desktop/scripts/build-cua-animator.ts](apps/desktop/scripts/build-cua-animator.ts) | Desktop 准备阶段在 macOS 12 上跳过动画程序，发出明确警告并继续其他资源构建。 |
| [apps/desktop/tests/desktop-electron.spec.ts](apps/desktop/tests/desktop-electron.spec.ts)、[runtime-preparation.spec.ts](apps/desktop/tests/runtime-preparation.spec.ts) | 覆盖 Intel macOS Electron 版本选择、其他架构不变、覆盖路径校验和运行时准备参数。 |
| [apps/desktop/tests/dev.spec.ts](apps/desktop/tests/dev.spec.ts) | 夹具清除从调用者继承的 Electron 覆盖路径以隔离真实环境，并新增显式覆盖路径用例；同时补上该路径校验读取文件状态所需的 mock。 |
| [packages/computer-use/cua-macos/tests/native-build.spec.ts](packages/computer-use/cua-macos/tests/native-build.spec.ts) | 覆盖 Darwin 22/23 内核判定和非 Darwin 情况。 |
| [scripts/primary-runtime/prepare.spec.ts](scripts/primary-runtime/prepare.spec.ts) | 覆盖 Electron Node.js 运行时的摘要计算、资源包和带 `--expose-internals` 的启动器。 |
| [README.md](README.md)、[README.zh.md](README.zh.md)、[README.i18n.yaml](README.i18n.yaml) | 在安装入口链接 macOS 12 Intel 指南和兼容性边界，不改动原安装说明。 |
| [docs/development.md](docs/development.md)、[docs/development.zh.md](docs/development.zh.md)、[docs/development.i18n.yaml](docs/development.i18n.yaml) | 在开发要求处链接目标平台指南。 |
| [docs/macos-12-intel.md](docs/macos-12-intel.md)、[docs/macos-12-intel.zh.md](docs/macos-12-intel.zh.md)、[docs/macos-12-intel.i18n.yaml](docs/macos-12-intel.i18n.yaml) | 新增双语指南及翻译配对记录：兼容性、旧 Xcode 处理、从零安装/构建/运行/验证命令、已知限制和替代方案。 |

没有改动 npm 依赖版本、锁文件、CLI 命令、profile/cordis.yml 配置格式、插件接口或 HTTP/会话协议。主要不兼容项是运行时、原生头文件、预编译内部模块插件和两个 macOS 原生组件，而不是需要降级的普通 JavaScript 依赖。

## 已执行的其他验证

- 工作机 Windows x64：`pnpm install --frozen-lockfile` 成功；最终 `pnpm run typecheck` 5/5 门通过；`packages/boot/hmr/tests/package-manifest.spec.ts` 为 39/39 通过；最终 Desktop 聚焦测试为 `56 passed | 4 skipped`，改动文件 Oxlint 为 0 警告/错误。
- Electron 43.9.2 与 43.0.0 的官方分发校验值与探针；Node.js 24.23.0 官方头文件压缩包的 SHA-256 与 `include/node/node_api.h` 布局已核对。预编译 `node-addon-require-builtin` 在 Electron 43.9.2 无参数时复现指纹拒绝，使用 `--expose-internals` 后 Loader 与 HMR 入口可用。
- 两个新增 shell 脚本通过 `sh -n`；Electron 包装命令、主进程 Node 版本与真实 Web 路径已在 Intel Mac 上运行。`native/system` Node-API 插件在 Intel Mac 上用 CLT 与 Electron 内嵌 Node.js 头文件实际编译成功。
- 重新生成的最终补丁已完成上述正向/反向 `git apply --check`，在关闭 Git 自动换行转换后应用补丁并核对 29 个文件逐字节一致。最终双语指南通过翻译配对检查（1227 对一致）、仓库引用检查、Markdown 链接检查（2482 个文件）、Markdown 换行检查（2547 个文件）和文档预算检查（22 个受约束文档在限额内）。当前本地 Git 索引元数据异常，依赖 Git 跟踪文件枚举的 `verify-concrete-terms` 无法运行；这不影响补丁和源码验证，但本报告不宣称该门通过。

## 从零开始的安装、构建和运行步骤

以下是在干净检出目录中的目标平台步骤；对应双语指南包含完整说明与预期输出。

1. 在 Intel Mac 上应用补丁并准备工具链。

```sh
git clone https://github.com/deepseek-ai/deepseek-harness.git
cd deepseek-harness
git apply --check /absolute/path/to/macos12-intel.patch
git apply /absolute/path/to/macos12-intel.patch
sh scripts/macos12/bootstrap-intel.sh
export PATH="$PWD/.cache/dsh-macos12/bin:$PATH"
export DSH_DESKTOP_ELECTRON_PATH="$PWD/.cache/dsh-macos12/electron/Electron.app/Contents/MacOS/Electron"
export DSH_NODE_INCLUDE="$PWD/.cache/dsh-macos12/node-headers/include/node"
pnpm --version
pnpm install
pnpm run build
```

预期：`uname -m` 为 `x86_64`；引导脚本以 `macOS 12 Intel toolchain is ready at ...` 结束，`pnpm --version` 为 `11.28.5`。`pnpm install` 正常结束；`pnpm run build` 的 `run-gates` 全部通过并输出 `PASS native addon`，同时明确打印跳过 Computer Use 动画的警告。旧 Xcode 导致 `-mmacosx-version-min=11.0` 相关编译错误时，在构建终端先执行 `export DEVELOPER_DIR=/Library/Developer/CommandLineTools`（先检查该目录存在且 `xcrun clang --version` 指向合适的新编译器）。每个新终端都要重新导出路径变量。使用源码归档而非 Git 克隆时需设置 `DSH_CLIENT_COMMIT_HASH`。

2. 运行 Web 应用（保留上述导出）。

```sh
pnpm dsh web
```

预期：输出本地访问 URL，浏览器可加载 DSH Web UI。可用 `pnpm dsh web --no-open --host 127.0.0.1 --port 0` 验证；未认证请求 401，带令牌 URL 302/303 重定向后 200，标题 `DSH Local Build`。日志中 `cua-macos` 的 macOS 14 要求属于预期限制。实际使用模型需要按上游指南配置凭据。

3. 运行聚焦检查（保留上述导出，至少导出引导后的 `PATH` 和 `DEVELOPER_DIR` 如有需要）。

```sh
pnpm exec vitest run apps/desktop/tests/desktop-electron.spec.ts apps/desktop/tests/runtime-preparation.spec.ts apps/desktop/tests/installer-packaging.spec.ts apps/desktop/tests/dev.spec.ts scripts/primary-runtime/prepare.spec.ts --reporter=dot
pnpm exec vitest run packages/computer-use/cua-macos/tests/native-build.spec.ts packages/computer-use/cua-animations/tests --reporter=dot
pnpm run typecheck
```

预期：最终 5 个 Desktop 文件在 Windows 工作树为 `56 passed | 4 skipped`，其中 `dev.spec.ts` 为 `9 passed`；在目标 Mac 上 POSIX 专用测试也会实际运行。Computer Use 版本保护测试通过，Computer Use 原生功能不可用的明确报告是预期；Web、CLI 或无关 Desktop 功能失败不属于预期。由于最终修订的测试与 HMR 改动未能在 Intel 主机重跑，目标 Mac 上需以这些命令的实际结果作为最终验收依据。

4. 如需 Desktop 开发或本地未签名打包（保留上述导出）。

```sh
pnpm run dev:desktop
pnpm --dir apps/desktop run package:mac:x64:unsigned
```

预期：开发启动使用 Electron 43.9.2；打包输出 x64 产物和最终 `DMG:` 行。未签名镜像仅适合本地测试和签名/公证前验证；此路径尚未在 Intel Mac 上实际运行。

## 仍存在的限制、风险与替代方案

- **目标版本未实机验收。** 执行主机是 macOS 12.7.6，不是要求的 12.7.2；Desktop 窗口、桌面功能交互和 DMG 打包未实机验证；最终 HMR 改动与测试夹具改动后未能重跑完整构建/聚焦测试（主机离线）。因此不能把当前证据写成“macOS 12.7.2 Intel 的全部验收项均已通过”。替代方案是使用拥有 Intel macOS 12.7.2 的实体机/VM/CI runner，按上述第 1–4 步完成最终构建、测试、Desktop、打包和启动验收；若任何新失败涉及原生依赖，保留日志定位到具体依赖，不静默跳过。
- **Computer Use 原生功能不可用。** 上游 macOS 辅助程序及动画程序要求 macOS 14；可选 CUA 驱动 dylib 要求 macOS 13。没有仓库内可在 macOS 12 工作的替代实现。替代方案：使用 macOS 13/14+ 获得上游功能，或基于上游驱动/辅助程序源码以 macOS 12 deployment target 重编译并逐项验证系统框架 API；仅升级到 macOS 13 只满足驱动下限，辅助程序仍要求 macOS 14。
- **Electron 预编译指纹插件与 `tsx` CLI。** 运行包装命令已带 `--expose-internals`，`dsh` 源码入口使用 `node --import tsx/esm` 会保留该参数；直接运行 `tsx script.ts` 时 `tsx` 改写 `process.execArgv`，若实例化 Cordis Loader 会回退到预编译插件并被拒绝。改用 `node --import tsx/esm script.ts` 或受支持 Node.js 运行时。
- **HMR 内部 API 回退。** 回退依赖 Node.js `internal/test/binding` 并打印内部测试警告，已验证清单失效入口，未做交互式 Desktop 文件变更重载；替代方案是上游修正 `node-addon-require-builtin` 对 Electron 的指纹支持，或后续 Node.js 版本恢复 realm 暴露。正式使用前在目标 Desktop 窗口测试热更新。
- **签名与发布。** 适配只提供未签名本地打包路径；Developer ID、公证、自动更新发布仍需上游 Apple 凭据和发布流水线。正式分发应使用上游发布流水线或具备凭据的环境对 Intel x64 产物签名/公证。
- **其余原生可选依赖。** 没有对 macOS 12 动态加载的所有 npm 可选二进制逐一做目标机运行。目标机安装或运行若出现新的 `LSMinimumSystemVersion`、缺失系统符号或头文件错误，应按同一原则定位并固定/编译支持 macOS 12 Intel 的版本，不能静默忽略。适配保留 Node-API v8 ABI，但原生插件编译依赖目标 Mac 的 CLT/SDK 与 Electron 头文件，最终验收需覆盖。

## 对外接口与行为

CLI 命令、profile 配置、`cordis.yml`、插件接口和 HTTP/会话格式沿用上游；macOS 12 仅对受平台限制的 Computer Use 原生功能明确不可用，其余支持的构建、Web、CLI 功能一致。新增 `DSH_MACOS12_CACHE_DIR`、`DSH_DESKTOP_ELECTRON_PATH`、`DSH_NODE_INCLUDE` 为可选的平台引导/运行时选择变量，不设置时其他平台保持原默认行为。
