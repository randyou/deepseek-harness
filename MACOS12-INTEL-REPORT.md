# DeepSeek Harness：macOS 12.7.2 Intel 适配报告

本报告对应开源 DeepSeek Harness 0.3.0-rc.3 快照。统一补丁为 [macos12-intel.patch](macos12-intel.patch)，安装与运行指南为 [docs/macos-12-intel.zh.md](docs/macos-12-intel.zh.md)，英文版为 [docs/macos-12-intel.md](docs/macos-12-intel.md)，后续交接记录为 [MACOS12-INTEL-HANDOFF.md](MACOS12-INTEL-HANDOFF.md)。

## 结论与验证范围

平台适配已实现。最终补丁包含 41 个文件，新增 858 行、删除 93 行，共 1,686 行、110,175 字节，SHA-256 为 `e54e7d9eddc7fbfe2d73196088850234ec0a333f8926f0caf4b908406319cc03`。补丁已在洁净基线上通过正向 `git apply --check`，并在当前工作树上通过反向 `git apply --check --reverse`。

实机验证主机为 **Intel x86_64、macOS 12.7.6（Darwin 21.6.0）、Intel Core i7-6820HQ、16 GiB、Command Line Tools 12.0.0**。主机默认的 Xcode 11 不支持 `-mmacosx-version-min=11.0`，验证时通过 `DEVELOPER_DIR=/Library/Developer/CommandLineTools` 选择新版命令行工具；未修改仓库默认工具链配置。

已在该主机完成并取得通过证据的路径：

- 引导脚本完成 Electron 43.9.2、pnpm 11.28.5 和 Node.js 24.23.0 头文件的校验与解压，输出 `macOS 12 Intel toolchain is ready at ...`；包装后的 `node` 报告 Node.js `v24.23.0`，`pnpm --version` 报告 `11.28.5`。
- `pnpm install --frozen-lockfile` 完成，锁文件未变。
- `pnpm run build` 完成，输出 `run-gates: 10 passed, 0 failed, 0 skipped`，并实际编译 `native/system` Node-API 插件（`PASS native addon`）及 shared-texture x64 原生模块。
- `pnpm run typecheck` 通过 5/5 个 gate。
- 聚焦测试通过：Desktop/runtime 组 7 个文件 63 个测试；profile-resolution/HMR/Computer Use 组 130 个测试；`profile-resolution.spec.ts` 与 `linked-resolution-matrix.spec.ts` 共 5,033 个测试；最终 `native-build.spec.ts` 与 `package-manifest.spec.ts` 72 个测试；`runtime-preparation.spec.ts` 16 个测试；`package-target.spec.ts` 与 `package-macos.spec.ts` 25 个测试。
- `pnpm run lint` 在原生 Node.js 22.24.0 下通过（exit 0）；`pnpm run hygiene` 在 Electron Node 运行时通过全部 34 个 gate。
- Web 实机启动后，未认证请求返回 HTTP 401 和 `Connect to this Host`；带令牌 URL 返回 HTTP 303 并设置会话 Cookie；跟随重定向返回 HTTP 200，页面标题为 `<title>DSH Local Build</title>`；服务日志明确报告 `cua-macos` 需要 macOS 14。
- Desktop 开发窗口在 Aqua 会话中启动，加载默认工作区，设置页与插件页正常渲染；渲染端通过 IPC 读到更新状态 `phase: idle`、渠道 `stable`、协议版本 1，以及设备信息 `platform=darwin; os=12.7.6; app_arch=x64`。
- `pnpm run package:desktop:mac:x64:unsigned` 在最终代码与文档同步后完成并输出最终 `DMG:` 路径。生成的 DMG 为 262 MB（SHA-256 `cb04c7353787254818af98ba65519664b5d6fe9d1ca59ec25626ddeed7ea02ad`），内含 966 MB 的 `DeepSeek Harness.app`；主可执行文件为 `x86_64`，`LSMinimumSystemVersion` 为 12.0，`codesign --verify --deep --strict` 通过（ad-hoc、hardened runtime）。
- 挂载该 DMG 后直接从只读卷启动 `DeepSeek Harness.app`：主窗口 `dsh-app://app/` 正常加载，默认工作区与输入区渲染成功，IPC 更新状态与设备信息正常；未出现平台兼容导致的启动崩溃。

本次验证**不覆盖 macOS 12.7.2**，也未执行 Developer ID 签名、公证、更新源发布或 Computer Use 原生功能。所有执行的验证均在 macOS 12.7.6 上完成；12.7.2 点版本仍需在对应实机或虚拟机复跑同一套步骤。

## 根因与平台约束

- 仓库根 `package.json` 要求 Node.js 24.22.3 或更高。官方 Node.js 24.22.3 的 macOS x64 可执行文件最低要求 macOS 13.5，不能直接作为 macOS 12 Intel 的运行时。
- Electron 44 要求 macOS 13；Electron 43 是仍支持 macOS 12 的最后一个主版本。本适配选择 Electron 43.9.2，它内嵌 Node.js 24.23.0，满足仓库下限；存在 macOS 12 发行版的 Electron 43.0.0 只内嵌 Node.js 24.17.0，低于仓库要求。
- Electron 43.9.2 与预编译的 `node-addon-require-builtin` 0.1.10 指纹不匹配，错误为 `Unsupported Electron runtime fingerprint: Node 24.23.0, V8 15.0.245.31-electron.0`。因此引导器、primary-runtime 包装器和 Desktop 包脚本的 Node 启动器都传入 `--expose-internals`；仓库 Loader、profile 解析器、HMR 包清单钩子和测试框架在暴露内部模块时直接通过 `require` 加载，不再触发预编译插件。
- Electron 的 Node 模式仍带有 `process.versions.electron`，yargs 等 CLI 解析器会把它误判为打包后的 Electron 应用，从而把脚本路径当作位置参数。macOS 12 的 Node 启动器因此通过内联 `--import` 预加载设置 `process.defaultApp = true`，使 electron-builder 等工具按 Node 的脚本参数布局解析。
- `internal/bootstrap/realm` 在 Electron 下不可用，而 `internal/test/binding` 可用；HMR 的包清单钩子在保留原生 Node.js 路径的同时加入该回退，并在首次使用该路径时打印 Node.js 内部测试 API 警告。
- Electron 的 `fs` 会把带 `.asar` 路径段的位置当作归档。`prepare-runtime.ts` 在解压 Electron 时临时设置 `process.noAsar`，以把 `default_app.asar` 写成普通文件；`package-target.ts` 仅为 electron-builder 设置 `ELECTRON_NO_ASAR=1`，使其可对刚写出的 `app.asar` 计算哈希；`verify-runtime-archive.ts` 仅在归档校验期间切换同一设置。最终随包 smoke 进程保持 ASAR 支持启用，从真实 `app.asar` 内部加载运行时。
- `tsx` 命令行工具重新启动脚本时只传入固定的 `--require`/`--import` 参数，不转发父进程的 `process.execArgv`，因此会丢失 `--expose-internals`。解析插件资源的仓库脚本改用 `node --import tsx/esm`；`vitest.shared.ts` 也会向 fork 测试工作进程转发该参数。直接运行 `tsx script.ts` 的限制仍然存在，见后文。
- Computer Use 的原生 macOS 辅助程序与 Swift 动画程序要求 macOS 14（Darwin 内核 23 及以上）；可选 `@trycua/cua-driver-darwin-x64` 0.28.0 的 x86_64 Mach-O 要求 macOS 13。原生辅助程序的准备与激活抛出代码为 `NATIVE_PLATFORM_UNSUPPORTED` 的 `NativeError`，动画构建发出警告并跳过，不拖垮其余构建。
- Oxlint 1.81.0 的 JS 插件后端在 macOS 12 的 Electron 43.9.2 Node 模式下以 SIGTRAP 崩溃；内置规则和类型感知规则可正常运行。完整 `pnpm run lint` 因此需要原生 Node.js 运行时，本次使用 Node.js 22.24.0 通过；在该运行时仅出现仓库 Node 版本下限警告，没有 lint 诊断。
- pnpm 11.28.5 本身是 JavaScript 包管理代码，通过 Electron Node 包装命令运行。引导下载的官方 Node.js 24.23.0 仅使用其头文件，不运行其 macOS 可执行文件。

## 按文件列出的改动与原因

| 文件 | 改动及原因 |
|---|---|
| [scripts/macos12/bootstrap-intel.sh](scripts/macos12/bootstrap-intel.sh) | 校验 Darwin/x86_64，固定并 SHA-256 校验 Electron 43.9.2、pnpm 11.28.5 与 Node.js 24.23.0 头文件；生成 `node`/`pnpm` 包装器，传入 `--expose-internals` 和设置 `process.defaultApp = true`，设置 `DSH_NODE_INCLUDE`。 |
| [apps/desktop/scripts/desktop-electron.mjs](apps/desktop/scripts/desktop-electron.mjs)、[desktop-electron.d.mts](apps/desktop/scripts/desktop-electron.d.mts) | 对 `darwin`/`x64` 固定 Electron 43.9.2；提供开发 Electron 绝对路径覆盖的解析与校验。 |
| [apps/desktop/scripts/prepare-runtime.ts](apps/desktop/scripts/prepare-runtime.ts) | 准备阶段返回 Electron 可执行文件与内嵌 Node.js 版本；Intel macOS 先准备 Electron 再传给 primary runtime；解压 Electron 时临时关闭 Electron 的 ASAR 拦截以正常写入 `default_app.asar`。 |
| [apps/desktop/scripts/prepare-primary-runtime.ts](apps/desktop/scripts/prepare-primary-runtime.ts) | `mac-x64` 使用已准备的 Electron Node.js 运行时，冒烟检查显式传入该 Electron 可执行文件。 |
| [scripts/primary-runtime/prepare.ts](scripts/primary-runtime/prepare.ts) | 增加内部 `ElectronNodeRuntime` 选项；`mac-x64` 资源包用脚本启动器替代官方 Node.js，并在清单与摘要记录实际 Node.js 版本。 |
| [scripts/primary-runtime/macos12-electron-node.sh](scripts/primary-runtime/macos12-electron-node.sh) | 新增。定位 Electron，校验可执行文件后以 Node 模式、`--expose-internals` 和 `process.defaultApp` 预加载启动。 |
| [apps/desktop/scripts/node-bin/node](apps/desktop/scripts/node-bin/node) | Desktop 安装包内的 Node 启动器使用相同的 Electron Node 参数与预加载。 |
| [apps/desktop/scripts/electron-builder-config.mjs](apps/desktop/scripts/electron-builder-config.mjs) | Intel macOS 的 electron-builder 使用同一 Electron 43.9.2 发行包，防止打包回退到不兼容的默认 Electron。 |
| [apps/desktop/scripts/dev.ts](apps/desktop/scripts/dev.ts) | Desktop 开发启动支持 `DSH_DESKTOP_ELECTRON_PATH`；探测内嵌 Node.js 并传给 primary runtime；启动子进程前移除继承的 `ELECTRON_RUN_AS_NODE`。 |
| [apps/desktop/scripts/package-target.ts](apps/desktop/scripts/package-target.ts) | 仅为 electron-builder 子进程设置 `ELECTRON_NO_ASAR=1`，使其能对 `.asar` 输出计算完整性哈希；构建、运行时准备和最终 smoke 环境不继承该变量。 |
| [apps/desktop/scripts/prepare-dsh.ts](apps/desktop/scripts/prepare-dsh.ts) | macOS x64 的 primary-runtime smoke 显式传入已准备的 Electron 可执行文件。 |
| [apps/desktop/scripts/verify-runtime-archive.ts](apps/desktop/scripts/verify-runtime-archive.ts) | 在父进程读取原始 `app.asar` 校验时临时关闭 Electron ASAR 拦截，并在结束后恢复。 |
| [apps/desktop/tests/fixtures/runtime-payload-smoke.mjs](apps/desktop/tests/fixtures/runtime-payload-smoke.mjs) | 在 `--expose-internals` 下通过暴露的 Node.js 内部模块加载 ESM loader；普通 Node.js 仍验证预编译 addon。 |
| [native/system/scripts/build.ts](native/system/scripts/build.ts) | 原生插件编译优先读取 `DSH_NODE_INCLUDE` 指定的 Electron 内嵌 Node.js 头文件；未设置时保持上游行为。 |
| [packages/boot/app-boot/src/profile-resolution/resolver.ts](packages/boot/app-boot/src/profile-resolution/resolver.ts) | 在 `--expose-internals` 包装下直接用 `require` 读取五个 Node.js 内部模块；普通 Node.js 保留原插件路径。 |
| [packages/boot/hmr/src/package-manifest.ts](packages/boot/hmr/src/package-manifest.ts) | 保留 `internal/bootstrap/realm` 优先路径；Electron 隐藏 realm 时通过 `internal/test/binding` 取得 `internalBinding('modules')`，缺失内部模块时按内部不变量报错。 |
| [packages/computer-use/cua-macos/src/native-build.ts](packages/computer-use/cua-macos/src/native-build.ts) | 增加 `supportsNativeComputerUse`；Darwin 内核低于 23 时抛出 `NativeError`（`NATIVE_PLATFORM_UNSUPPORTED`），避免编译器启动或静默成功。 |
| [packages/computer-use/cua-animations/native/build.mjs](packages/computer-use/cua-animations/native/build.mjs) | macOS 12 上 `--check-toolchain` 返回 2 并打印原因，实际构建抛错，不调用要求 Swift 6/macOS 14 的工具链。 |
| [apps/desktop/scripts/build-cua-animator.ts](apps/desktop/scripts/build-cua-animator.ts) | Desktop 准备阶段在 macOS 12 上跳过动画程序，发出明确警告并继续其他资源构建。 |
| [vitest.shared.ts](vitest.shared.ts) | Vitest fork worker 在父进程暴露 Node.js 内部模块时继承 `--expose-internals`，使 Electron Node 测试运行器不会回退到不兼容 addon。 |
| [scripts/test-internal-modules.ts](scripts/test-internal-modules.ts) | 新增测试辅助：在 `--expose-internals` 下直接加载内部模块，普通 Node.js 回退到预编译 addon。 |
| [package.json](package.json) | 将调用 `ModuleLoader`/插件资源解析的脚本（`verify-package-meta`、`dev:bundle-registry`、`gen-official-bundle-catalog`、`verify-official-bundle-catalog`）改为 `node --import tsx/esm`，避免 `tsx` 丢弃 `--expose-internals`。 |
| [apps/desktop/tests/desktop-electron.spec.ts](apps/desktop/tests/desktop-electron.spec.ts)、[runtime-preparation.spec.ts](apps/desktop/tests/runtime-preparation.spec.ts)、[package-target.spec.ts](apps/desktop/tests/package-target.spec.ts) | 覆盖 Electron 版本选择、运行时准备参数、ASAR 提取开关与 electron-builder 环境隔离。 |
| [apps/desktop/tests/dev.spec.ts](apps/desktop/tests/dev.spec.ts) | 夹具清除从调用者继承的 Electron 覆盖路径并新增显式覆盖路径用例。 |
| [packages/computer-use/cua-macos/tests/native-build.spec.ts](packages/computer-use/cua-macos/tests/native-build.spec.ts) | 覆盖 Darwin 22/23 内核判定、非 Darwin 情况，以及 macOS 12 的 `NativeError` 代码和保护顺序。 |
| [packages/boot/app-boot/tests/profile-resolution.spec.ts](packages/boot/app-boot/tests/profile-resolution.spec.ts)、[linked-resolution-matrix.spec.ts](packages/boot/app-boot/tests/linked-resolution-matrix.spec.ts)、[profile.spec.ts](packages/boot/app-boot/tests/profile.spec.ts)、[packages/boot/hmr/tests/package-manifest.spec.ts](packages/boot/hmr/tests/package-manifest.spec.ts) | 改用统一内部模块测试辅助，使 Electron Node 下也能直接验证解析器与 HMR fallback。 |
| [scripts/primary-runtime/prepare.spec.ts](scripts/primary-runtime/prepare.spec.ts) | 覆盖 Electron Node.js 运行时摘要、资源包与启动器的 `--expose-internals`/`process.defaultApp` 参数。 |
| [README.md](README.md)、[README.zh.md](README.zh.md)、[README.i18n.yaml](README.i18n.yaml) | 在安装入口链接 macOS 12 Intel 指南与兼容性边界，不改动原安装说明。 |
| [docs/development.md](docs/development.md)、[docs/development.zh.md](docs/development.zh.md)、[docs/development.i18n.yaml](docs/development.i18n.yaml) | 在开发要求处链接目标平台指南。 |
| [docs/macos-12-intel.md](docs/macos-12-intel.md)、[docs/macos-12-intel.zh.md](docs/macos-12-intel.zh.md)、[docs/macos-12-intel.i18n.yaml](docs/macos-12-intel.i18n.yaml) | 双语指南及翻译配对记录：兼容性、旧 Xcode 处理、从零安装/构建/运行/验证、实现细节、已验证证据和剩余限制。 |

没有改动 npm 依赖版本、锁文件、CLI 命令、profile/cordis.yml 配置格式、插件接口或 HTTP/会话协议。新增 `DSH_MACOS12_CACHE_DIR`、`DSH_DESKTOP_ELECTRON_PATH`、`DSH_NODE_INCLUDE` 为可选平台引导/运行时选择变量；未设置时其他平台保持默认行为。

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

预期：`uname -m` 为 `x86_64`；引导脚本以 `macOS 12 Intel toolchain is ready at ...` 结束，`pnpm --version` 为 `11.28.5`；`pnpm install` 正常结束；`pnpm run build` 的 `run-gates` 全部通过并输出 `PASS native addon`，同时明确打印跳过 Computer Use 动画的警告。旧 Xcode 导致 `-mmacosx-version-min=11.0` 相关错误时，在构建终端先执行 `export DEVELOPER_DIR=/Library/Developer/CommandLineTools`（先检查该目录存在且 `xcrun clang --version` 指向合适的新编译器）。每个新终端都要重新导出路径变量。使用源码归档而非 Git 克隆时需设置 `DSH_CLIENT_COMMIT_HASH`。

2. 运行 Web 应用（保留上述导出）。

```sh
pnpm dsh web
```

预期：输出本地访问 URL，浏览器可加载 DSH Web UI。可用 `pnpm dsh web --no-open --host 127.0.0.1 --port 0` 验证；未认证请求返回 401，带令牌 URL 返回 303 并设置 Cookie，跟随重定向返回 200，标题为 `DSH Local Build`。日志中 `cua-macos` 的 macOS 14 要求和 `internal/test/binding` 警告属于预期限制。实际使用模型需要按上游指南配置凭据。

3. 运行聚焦检查（保留上述导出，并按需设置 `DEVELOPER_DIR`）。

```sh
pnpm exec vitest run apps/desktop/tests/desktop-electron.spec.ts apps/desktop/tests/runtime-preparation.spec.ts apps/desktop/tests/installer-packaging.spec.ts apps/desktop/tests/dev.spec.ts scripts/primary-runtime/prepare.spec.ts --reporter=dot
pnpm exec vitest run packages/computer-use/cua-macos/tests/native-build.spec.ts packages/computer-use/cua-animations/tests --reporter=dot
pnpm run typecheck
```

预期：上述聚焦测试全部通过，`pnpm run typecheck` 的 5 个 gate 全部通过。Computer Use 原生功能不可用的明确报告是预期；Web、CLI 或无关 Desktop 功能失败不属于预期。

4. 如需 Desktop 开发或本地未签名打包（保留上述导出）。

```sh
pnpm run dev:desktop
pnpm --dir apps/desktop run package:mac:x64:unsigned
```

预期：开发启动使用 Electron 43.9.2，并加载默认工作区；打包输出 x64 应用与最终 `DMG:` 行，DMG 内含 `LSMinimumSystemVersion` 12.0 的 ad-hoc 签名应用。未签名镜像仅适合本地验证，不代表可发布；正式签名、公证和发布仍需上游 Apple 凭据与流水线。

## 仍存在的限制、风险与替代方案

- **目标点版本未实机验收。** 全部执行证据来自 macOS 12.7.6，不是要求的 12.7.2。需要在 Intel macOS 12.7.2 主机或虚拟机上复跑构建、聚焦测试、Web 鉴权、Desktop 启动和未签名 DMG 步骤，才能确认该点版本；若出现新的 `LSMinimumSystemVersion`、系统符号或头文件错误，应定位到具体原生依赖，不静默跳过。
- **Computer Use 原生功能不可用。** 上游 macOS 辅助程序及动画程序要求 macOS 14，可选 CUA 驱动 dylib 要求 macOS 13。原生辅助程序的准备与激活抛出 `NativeError`（`NATIVE_PLATFORM_UNSUPPORTED`）。替代方案：在 macOS 14 或更高版本使用上游实现，或基于上游驱动/辅助程序源码以 macOS 12 deployment target 重编译并逐项验证系统框架 API。
- **Oxlint JS 插件限制。** Oxlint 1.81.0 的原生后端在 macOS 12 的 Electron 43.9.2 Node 模式下启用 JS 插件时会以 SIGTRAP 崩溃。仓库 `.oxlintrc.json` 依赖 JS 插件，因此 `pnpm run lint` 需要受支持的原生 Node.js 运行时；本次使用 Node.js 22.24.0 通过，在受支持的 macOS 版本上使用 Node.js 24 应也可运行。
- **`tsx` CLI 限制。** 直接运行 `tsx script.ts` 时会丢失父进程的 `--expose-internals`，若该脚本实例化 Cordis Loader 或解析插件资源，会回退到预编译 addon 并被 Electron 指纹检查拒绝。仓库中解析插件资源的脚本已改为 `node --import tsx/esm`；其他此类脚本也应这样运行，或使用受支持的 Node.js 运行时。
- **HMR 回退警告与交互式重载。** 回退依赖 Node.js `internal/test/binding`，并在首次使用时打印内部测试 API 警告；已验证包清单失效入口，但未在 Desktop 窗口内执行交互式文件变更重载。正式使用前应验证热更新。
- **签名与发布。** 适配只提供未签名本地 DMG；Developer ID、公证、自动更新发布仍需上游 Apple 凭据和发布流水线。未单独运行需要开发者凭据的签名 `package:desktop:mac:x64:dir` 流程；未签名 DMG 的构建过程已对解包应用执行 smoke 检查，并实际挂载启动。
- **其余原生可选依赖。** 没有对 macOS 12 动态加载的所有 npm 可选二进制逐一做目标机运行。目标机安装或运行若出现新的系统版本或符号问题，应按同一原则定位并固定/编译支持 macOS 12 Intel 的版本，不能静默忽略。适配保留 Node-API v8 ABI，但原生插件编译依赖目标 Mac 的 CLT/SDK 与 Electron 头文件，最终验收需覆盖。

## 对外接口与行为

CLI 命令、profile 配置、`cordis.yml`、插件接口和 HTTP/会话格式沿用上游；macOS 12 仅对受平台限制的 Computer Use 原生功能明确不可用，其余支持的构建、Web、CLI 功能一致。新增 `DSH_MACOS12_CACHE_DIR`、`DSH_DESKTOP_ELECTRON_PATH`、`DSH_NODE_INCLUDE` 为可选的平台引导/运行时选择变量，不设置时其他平台保持原默认行为。
