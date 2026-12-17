# Intel Mac 上的 macOS 12

[English](macos-12-intel.md) | 中文

本指南适用于运行 macOS 12.7.2 的 x86_64 Mac。Intel macOS 12 构建产物需要本适配。其他 Intel x64 构建产物也使用同一 Electron 运行时，使同一份 x64 构建可在受支持的 Intel macOS 版本间使用；Apple Silicon 和非 macOS 目标保持上游运行时与原生辅助程序要求。

## 兼容性

- 仓库脚本通过 Electron 43.9.2 的 Node.js 模式运行。Electron 43.9.2 内嵌 Node.js 24.23.0，高于仓库要求的 Node.js 24.22.3 下限，并提供兼容 macOS 12 的 x64 发行版。
- 官方 Node.js 24.22.3 的 x64 二进制要求 macOS 13.5，因此 macOS 12 Intel 引导脚本不使用它。
- 预编译的 `node-addon-require-builtin` 0.1.10 拒绝 Electron 43.9.2 的 Node.js 24.23.0 与 V8 15.0.245.31-electron.0 指纹，即使其错误信息列出了 Electron 43.0.0。因此引导脚本和 primary-runtime 的 Node.js 包装命令会传入 `--expose-internals`（与随包 Desktop 的 Node.js 包装命令和 Host 进程一致），并设置 `process.defaultApp = true`，使 yargs 等 CLI 参数解析器沿用 Node 的脚本参数布局。仓库 Loader、profile 解析器、HMR 包清单 Hook 和测试框架在该参数下直接使用 Node.js 内部模块，不经过不兼容的原生插件。
- Computer Use 的原生 macOS 辅助程序要求 macOS 14 或更高版本，其窗口边框与指针动画程序也有相同下限。安装、Web 应用、CLI 及其支持的功能仍可使用；Computer Use 原生控制和动画不可用。跳过动画构建时构建会发出警告，辅助程序准备流程会抛出代码为 `NATIVE_PLATFORM_UNSUPPORTED` 的 `NativeError`，不会静默成功。
- Computer Use 的可选 `@trycua/cua-driver-darwin-x64` 0.28.0 库在其 x86_64 Mach-O 加载命令中声明最低 macOS 13。无论本仓库的辅助程序如何处理，它都无法在 macOS 12 加载；已测试的驱动版本中没有可恢复 macOS 12 兼容性的版本。
- 本地打包支持生成用于测试的未签名 macOS x64 磁盘镜像。官方签名和公证发行版仍依赖上游的发布凭据与流水线；本适配不会把未签名构建变成可对外分发的正式版本。

## 前置条件

使用运行 macOS 12.7.2 的 Intel Mac（`uname -m` 输出 `x86_64`）。通过 `xcode-select --install` 安装 Xcode Command Line Tools，并确认 `git`、`curl`、`tar`、`ditto`、`shasum` 和 `xcrun` 可用。引导脚本会提供 Node.js、pnpm 和 Node-API 头文件；请勿在这台 Mac 上安装官方 Node.js 24 软件包。

引导脚本从 GitHub、npm registry 和 nodejs.org 下载三个固定版本文件，并校验各自的 SHA-256。网络受限时，可在其他机器下载相同文件并放入 `.cache/dsh-macos12/downloads/`，文件名使用 `electron-v43.9.2-darwin-x64.zip`、`pnpm-11.28.5.tgz` 和 `node-v24.23.0-headers.tar.gz`。运行引导脚本前，可将 `DSH_MACOS12_CACHE_DIR` 设置为绝对目录以使用其他缓存位置。

确保所选 developer directory 提供的 C 编译器和 SDK 接受 `-mmacosx-version-min=11.0`。较旧的已选 Xcode 可能报 `invalid version number in '-mmacosx-version-min=11.0'`，即使已安装的 Command Line Tools 足够新。检查 `xcrun clang --version` 和 `xcrun --show-sdk-version`；如有需要，在构建前导出 `DEVELOPER_DIR=/Library/Developer/CommandLineTools`（或将其指向另一套合适的已安装工具链）。

## 安装与构建

在新的检出目录中运行以下命令。这些导出适用于每个执行安装、构建、测试或启动检出目录的终端；每打开一个新终端都要重复执行。若设置了 `DSH_MACOS12_CACHE_DIR`，请改用该目录下的 `bin`、Electron 可执行文件和头文件路径，而不是 `.cache/dsh-macos12`。

```sh
git clone https://github.com/deepseek-ai/deepseek-harness.git
cd deepseek-harness
git apply --check /absolute/path/to/macos12-intel.patch
git apply /absolute/path/to/macos12-intel.patch
sh scripts/macos12/bootstrap-intel.sh
export PATH="$PWD/.cache/dsh-macos12/bin:$PATH"
export DSH_DESKTOP_ELECTRON_PATH="$PWD/.cache/dsh-macos12/electron/Electron.app/Contents/MacOS/Electron"
export DSH_NODE_INCLUDE="$PWD/.cache/dsh-macos12/node-headers/include/node"
# When the selected Xcode is too old (see Prerequisites):
# export DEVELOPER_DIR=/Library/Developer/CommandLineTools
pnpm --version
pnpm install
pnpm run build
```

引导脚本以 `macOS 12 Intel toolchain is ready at ...` 结束。`pnpm --version` 输出 `11.28.5`。本地构建产物时，适配代码会输出 `build: skipping the Computer Use animator` 和 `desktop runtime: skipping the Computer Use animator`；这些警告是预期结果，构建仍会完成。`pnpm install` 和 `pnpm run build` 以正常完成信息结束。首次安装除引导脚本下载外，还需要网络访问以获取工作区依赖。正常的 Git 克隆会从 Git 取得客户端构建所需的提交哈希；若构建不含 `.git` 的源码归档，请在构建前导出 `DSH_CLIENT_COMMIT_HASH=<上游提交>`。

## 运行

在当前终端保留上述导出，启动 Web 应用：

```sh
pnpm dsh web
```

命令会输出并打开本地 Web 地址（默认 `http://127.0.0.1:3080`）。Desktop 开发需先完成构建产物步骤，再运行以下命令；启动器使用引导脚本提供的 Electron 43.9.2：

```sh
pnpm run dev:desktop
```

如需不打开浏览器地验证 Web 服务器，可选择一个空闲的回环端口，并使用其输出的带令牌 URL 认证：

```sh
pnpm dsh web --no-open --host 127.0.0.1 --port 0
```

服务器会输出 `dsh web: http://127.0.0.1:<port>/?token=<token>`。未认证请求会被拒绝；请求该带令牌 URL 会设置会话 Cookie、重定向，并返回 HTTP 200 和 DSH Web 页面标题。服务器同时会记录 `cua-macos` 的 macOS 14 明确要求；该警告属于预期的 Computer Use 限制。

如需生成本地未签名 x64 磁盘镜像，请在仓库根目录运行以下命令。打包脚本会输出产物路径以及最终 `DMG:` 行。

```sh
pnpm --dir apps/desktop run package:mac:x64:unsigned
```

生成的应用为 `x86_64`，声明 `LSMinimumSystemVersion` 12.0，并带有启用 hardened runtime 的 ad-hoc 签名，供本地验证使用。打包命令在输出最终 `DMG:` 行之前，会执行随包运行时、Host 启动和 Office 转换的 smoke 检查。

## 实现

- `scripts/macos12/bootstrap-intel.sh` 验证 x86_64 Darwin 主机，下载并校验 Electron 43.9.2、pnpm 11.28.5 和匹配的 Node.js 24.23.0 头文件，然后在缓存的 `bin/` 目录写入 Node.js 和 pnpm 包装命令；其 Node.js 包装命令会传入 `--expose-internals`，并通过内联 `--import` 预加载设置 `process.defaultApp = true`，使 electron-builder 等 Node 模式 CLI 工具沿用 Node 的脚本参数布局。
- `apps/desktop/scripts/desktop-electron.mjs` 和 Electron 准备流程为 `darwin`/`x64` 目标与开发覆盖选择 Electron 43.9.2。Electron 发行包准备、运行时准备和 electron-builder 只为 Intel macOS 使用该发行包。
- `scripts/primary-runtime/prepare.ts` 在 `mac-x64` 上使用 `scripts/primary-runtime/macos12-electron-node.sh` 替换随包提供的官方 Node.js 启动器。该启动器以 `ELECTRON_RUN_AS_NODE=1` 模式运行所在应用包内的 Electron 可执行文件，传入 `--expose-internals` 和相同的 `process.defaultApp` 预加载，然后将内嵌 Node.js 版本写入运行时清单；`apps/desktop/scripts/node-bin/node` 对安装后应用内的包脚本使用相同参数。
- `native/system/scripts/build.ts` 通过 `DSH_NODE_INCLUDE` 接收引导脚本运行时的头文件，使 Node-API 插件针对实际运行的 Node.js 版本编译。Node-API v8 绑定保持不变。
- `packages/computer-use/cua-macos/src/native-build.ts`、`packages/computer-use/cua-animations/native/build.mjs` 和 `apps/desktop/scripts/build-cua-animator.ts` 检测低于 23（macOS 14）的 Darwin 内核版本，并报告原生辅助程序或动画程序不可用，不影响构建的其他部分。原生辅助程序的准备与激活会抛出代码为 `NATIVE_PLATFORM_UNSUPPORTED` 的 `NativeError`。
- `apps/desktop/scripts/prepare-runtime.ts` 在解压 Electron 时临时设置 `process.noAsar`，使 `default_app.asar` 作为普通文件写入。`apps/desktop/scripts/package-target.ts` 仅为 electron-builder 设置 `ELECTRON_NO_ASAR=1`，以便它计算 `.asar` 产物的哈希；`apps/desktop/scripts/verify-runtime-archive.ts` 仅在归档校验期间切换该设置；随包 smoke 进程保持启用 ASAR 支持。
- 打包 smoke 路径会向 macOS 12 的主运行时 smoke 传入已准备的 Electron 可执行文件，并在预编译插件拒绝 Electron 时改用已暴露的 Node.js 内部模块。通过 `ModuleLoader` 解析插件资源的脚本使用 `node --import tsx/esm` 运行，以保留 `--expose-internals`；`vitest.shared.ts` 也会向 fork 测试工作进程传递该参数。
- `packages/boot/app-boot/src/profile-resolution/resolver.ts` 在包装命令提供 `--expose-internals` 时用 `require` 加载其五个 Node.js 内部模块，否则保留普通 Node.js 使用的插件路径。这使 Cordis profile 解析器能在 Electron 43.9.2 原生插件不支持其指纹时启动。
- `packages/boot/hmr/src/package-manifest.ts` 在 `internal/bootstrap/realm` 可用时继续使用它；Electron 隐藏该模块时，回退到已暴露的 `internal/test/binding` 辅助模块来取得 `internalBinding('modules')`。在该路径上首次使包清单失效时，Node.js 会打印其内部测试警告。

## 在 macOS 12 上验证

执行安装步骤中的导出并运行 `pnpm install` 后，运行以下聚焦检查：

```sh
pnpm exec vitest run apps/desktop/tests/desktop-electron.spec.ts apps/desktop/tests/runtime-preparation.spec.ts apps/desktop/tests/installer-packaging.spec.ts apps/desktop/tests/dev.spec.ts scripts/primary-runtime/prepare.spec.ts --reporter=dot
pnpm exec vitest run packages/computer-use/cua-macos/tests/native-build.spec.ts packages/computer-use/cua-animations/tests --reporter=dot
pnpm run typecheck
```

这些聚焦测试覆盖 Electron 版本选择、运行时准备、启动器放置、macOS 版本保护、动画构建决策、profile 解析和 HMR 包清单失效。macOS 12 上，构建日志或运行时报告无法打开 Computer Use 属于预期结果；Web 应用、CLI 或无关 Desktop 功能失败则不属于预期结果。

本适配已在运行 macOS 12.7.6 的 Intel x86_64 Mac（Intel Core i7、16 GiB）上，通过 `DEVELOPER_DIR` 选定 Command Line Tools 12 进行实际验证。在干净检出中，`pnpm install --frozen-lockfile` 完成，`pnpm run build` 输出 `run-gates: 10 passed, 0 failed, 0 skipped`。`pnpm run typecheck` 通过全部 5 个 gate。聚焦 Desktop 与运行时准备测试通过 63/63；profile-resolution、linked-resolution-matrix、HMR 与 Computer Use 版本保护套件分别通过 130/130 和 5033/5033。`pnpm run hygiene` 通过全部 34 个门禁。

`pnpm run lint` 在原生 Node.js 22.24.0 下运行时通过。Oxlint 1.81.0 的 JS 插件后端在 macOS 12 的 Electron 43.9.2 Node 模式下会崩溃，因此默认 Electron 运行时无法执行该命令；参见仍存在的限制。完整 lint 运行仅报告了 Node 22 的引擎版本警告，没有 lint 诊断。

Desktop 开发模式在图形会话中启动，加载默认工作区，渲染设置页和插件页，并验证了 IPC 更新状态（`phase: idle`、渠道 `stable`）与设备信息（`darwin 12.7.6`、`x64`）。Web 启动后，未认证请求返回 HTTP 401（`Connect to this Host`），带令牌 URL 返回 HTTP 303 并设置会话 Cookie，随后返回 HTTP 200 与 `<title>DSH Local Build</title>`，同时记录预期的 `cua-macos` macOS 14 要求。

`pnpm run package:desktop:mac:x64:unsigned` 成功完成并输出最终 `DMG:` 路径。该 262 MB 磁盘镜像包含一个 966 MB 的 `DeepSeek Harness.app`，其可执行为 `x86_64`，`LSMinimumSystemVersion` 为 12.0，并带有有效的 ad-hoc hardened-runtime 签名（`codesign --verify --deep --strict`）。挂载 DMG 并直接启动应用后，主窗口正常加载，IPC 更新状态正常。打包命令还通过了随包运行时负载（koffi、sharp、HTML 转换、PTY、pnpm、grep、glob）、Host 启动、离线插件安装及 Office 转换 smoke 检查。本次没有可用的 macOS 12.7.2 主机；参见仍存在的限制。

## 仍存在的限制

- 由于原生组件要求 macOS 14 或更高版本，且可选的 CUA 驱动库要求 macOS 13 或更高版本，macOS 12 上无法使用 Computer Use 原生控制、窗口边框绘制和指针动画。原生辅助程序的准备与激活会抛出代码为 `NATIVE_PLATFORM_UNSUPPORTED` 的 `NativeError`。本仓库没有源码级替代实现。若要启用该功能，需要以 macOS 12 为目标重新构建上游驱动与辅助程序；使用受支持的 macOS 版本可直接获得现有实现。
- 未签名的本地磁盘镜像没有 Developer ID 签名、公证或更新源发布。正式签名的 macOS 分发应使用 Apple Silicon Mac、较新的 Intel macOS 版本，或官方发布流水线。
- Oxlint 1.81.0 的原生后端在 macOS 12 的 Electron 43.9.2 Node 模式下启用 JS 插件时以 SIGTRAP 崩溃。内置规则与类型感知规则可运行，但仓库 `.oxlintrc.json` 包含 JS 插件，因此 `pnpm run lint` 需要受支持的原生 Node.js 运行时；本次在本机使用 Node.js 22.24.0 验证，在受支持的 macOS 版本上使用 Node.js 24 也应可运行。
- `tsx` 命令行工具在重新启动脚本时不会转发 `process.execArgv`，因此通过 `tsx script.ts` 启动且会实例化 Cordis Loader 的脚本会回退到预编译插件，并被其 Electron 指纹检查拒绝。解析插件资源的仓库脚本使用 `node --import tsx/esm` 运行，可保留 `--expose-internals`；其他此类脚本也应这样运行，或使用受支持的 Node.js 运行时。
- HMR 的包清单回退依赖 Node.js 暴露的 `internal/test/binding` 辅助模块，并在首次使用时发出内部测试警告。本次仅通过包清单失效入口验证，尚未在 Desktop 窗口内执行交互式文件变更重载。
- 已执行的验证全部使用 macOS 12.7.6，而非要求的 12.7.2。在把该点版本视为已验证之前，请在 Intel macOS 12.7.2 主机上运行构建、聚焦测试、Desktop 启动、Web 鉴权和未签名 DMG 步骤。
