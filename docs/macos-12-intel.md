# macOS 12 on Intel

English | [中文](macos-12-intel.zh.md)

This guide covers x86_64 Macs running macOS 12.7.2. Intel macOS 12 artifacts require the adapter. Other Intel x64 artifacts use the same Electron runtime so one x64 build works across supported Intel macOS releases; Apple Silicon and non-macOS targets keep the upstream runtime and native helper requirements.

## Compatibility

- The repository runs its scripts with Electron 43.9.2 in Node.js mode. Electron 43.9.2 embeds Node.js 24.23.0, a newer runtime than the repository's Node.js 24.22.3 floor, and ships a macOS 12-compatible x64 distribution.
- The official Node.js 24.22.3 x64 binary requires macOS 13.5, so it is not used by the macOS 12 Intel bootstrap.
- The prebuilt `node-addon-require-builtin` 0.1.10 rejects Electron 43.9.2's Node.js 24.23.0 and V8 15.0.245.31-electron.0 fingerprint even though its error lists Electron 43.0.0. The bootstrap and primary-runtime Node.js wrappers therefore pass `--expose-internals`, matching the packaged Desktop Node.js wrapper and Host process, and set `process.defaultApp = true` so CLI parsers such as yargs keep Node's script-argument layout. The vendor Loader, profile resolver, HMR package-manifest hooks, and test harness use Node.js internals directly under that flag instead of the incompatible addon.
- Computer Use's native macOS helper requires macOS 14 or later. Its window-border and pointer animator has the same minimum. Installation, the Web application, the CLI, and their supported features remain available; Computer Use native control and animations are unavailable. The build warns when it skips the animator, and helper preparation raises `NativeError` with code `NATIVE_PLATFORM_UNSUPPORTED` instead of silently succeeding.
- Computer Use's optional `@trycua/cua-driver-darwin-x64` 0.28.0 library has a macOS 13 minimum in its x86_64 Mach-O load command. It cannot load on macOS 12 independently of this repository's helper, and no supported driver version tested restores macOS 12 compatibility.
- Local packaging supports an unsigned macOS x64 disk image for testing. Official signed and notarized releases still require the upstream release credentials and pipeline; this adapter does not make an unsigned build distributable as an official release.

## Prerequisites

Use an Intel Mac (`uname -m` prints `x86_64`) running macOS 12.7.2. Install the Xcode Command Line Tools with `xcode-select --install` and make sure `git`, `curl`, `tar`, `ditto`, `shasum`, and `xcrun` are available. The bootstrap supplies Node.js, pnpm, and the Node-API headers; do not install the official Node.js 24 package on this Mac.

The bootstrap downloads three pinned files from GitHub, the npm registry, and nodejs.org, and verifies their SHA-256 checksums. For a restricted network, download the same files elsewhere and place them in `.cache/dsh-macos12/downloads/` using the names `electron-v43.9.2-darwin-x64.zip`, `pnpm-11.28.5.tgz`, and `node-v24.23.0-headers.tar.gz`. Set `DSH_MACOS12_CACHE_DIR` to an absolute directory before running the bootstrap to use a different cache location.

Make sure the selected developer directory provides a C compiler and SDK that accept `-mmacosx-version-min=11.0`. An older selected Xcode can fail with `invalid version number in '-mmacosx-version-min=11.0'` even when the installed Command Line Tools are new enough. Check `xcrun clang --version` and `xcrun --show-sdk-version`; if needed, export `DEVELOPER_DIR=/Library/Developer/CommandLineTools` (or point it to another suitable installed toolchain) before building.

## Install and build

Run these commands from a fresh checkout. The exports apply to every terminal that installs, builds, tests, or launches the checkout; repeat them in each new terminal. When `DSH_MACOS12_CACHE_DIR` is set, export the `bin`, Electron executable, and header paths from that directory instead of `.cache/dsh-macos12`.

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

The bootstrap ends with `macOS 12 Intel toolchain is ready at ...`. `pnpm --version` prints `11.28.5`. The adapters print `build: skipping the Computer Use animator` and `desktop runtime: skipping the Computer Use animator` during a local artifact build; these warnings are expected and the build still completes. `pnpm install` and `pnpm run build` succeed with their normal completion output. The first install needs network access for the workspace dependencies in addition to the bootstrap downloads. A normal Git clone supplies the client build's commit hash from Git; when building a source archive without `.git`, export `DSH_CLIENT_COMMIT_HASH=<upstream commit>` before building.

## Run

Launch the Web application with the same exports in the current terminal:

```sh
pnpm dsh web
```

The command prints and opens the local Web URL (`http://127.0.0.1:3080` by default). For Desktop development, run the following after the artifact build; the launcher uses Electron 43.9.2 from the bootstrap:

```sh
pnpm run dev:desktop
```

To verify the Web server without opening a browser, choose a free loopback port and authenticate with the tokenized URL it prints:

```sh
pnpm dsh web --no-open --host 127.0.0.1 --port 0
```

The server prints `dsh web: http://127.0.0.1:<port>/?token=<token>`. An unauthenticated request is rejected, while a request to that tokenized URL sets the session cookie, redirects, and returns HTTP 200 with the DSH Web page title. The server also logs the explicit `cua-macos` macOS 14 requirement; that warning is the expected Computer Use limitation.

For a local unsigned x64 disk image, run the following from the repository root. The packaging script prints the output path and the final `DMG:` line.

```sh
pnpm --dir apps/desktop run package:mac:x64:unsigned
```

The generated application is `x86_64`, declares `LSMinimumSystemVersion` 12.0, and carries an ad-hoc signature with hardened runtime for local verification. The packaging command runs the packaged runtime, Host startup, and Office conversion smoke checks before it prints the final `DMG:` line.

## Implementation

- `scripts/macos12/bootstrap-intel.sh` verifies the x86_64 Darwin host, downloads and checksum-verifies Electron 43.9.2, pnpm 11.28.5, and the matching Node.js 24.23.0 headers, and writes Node.js and pnpm wrappers under the cache's `bin/` directory. Its Node.js wrapper passes `--expose-internals` and sets `process.defaultApp = true` through an inline `--import` preload so Node-mode CLI tools such as electron-builder keep Node's script-argument layout.
- `apps/desktop/scripts/desktop-electron.mjs` and the Electron preparation path select Electron 43.9.2 for the `darwin`/`x64` target and the development override. Electron dist preparation, runtime preparation, and electron-builder use that distribution only for Intel macOS.
- `scripts/primary-runtime/prepare.ts` replaces the packaged official Node.js launcher with `scripts/primary-runtime/macos12-electron-node.sh` on `mac-x64`. The launcher runs the enclosing app's Electron executable in `ELECTRON_RUN_AS_NODE=1` mode with `--expose-internals` and the same `process.defaultApp` preload, and records the embedded Node.js version in the runtime manifest; `apps/desktop/scripts/node-bin/node` applies the same arguments to package scripts inside the installed application.
- `native/system/scripts/build.ts` accepts headers from the bootstrapped Electron runtime through `DSH_NODE_INCLUDE` so the Node-API addon compiles against the actual running Node.js version. The Node-API v8 binding remains the same.
- `packages/computer-use/cua-macos/src/native-build.ts`, `packages/computer-use/cua-animations/native/build.mjs`, and `apps/desktop/scripts/build-cua-animator.ts` detect a Darwin kernel older than 23 (macOS 14) and report the unavailable native helper or animator without affecting the rest of the build. Native helper preparation and activation throw `NativeError` with code `NATIVE_PLATFORM_UNSUPPORTED`.
- `apps/desktop/scripts/prepare-runtime.ts` temporarily sets `process.noAsar` while extracting Electron so `default_app.asar` is written as a regular file. `apps/desktop/scripts/package-target.ts` sets `ELECTRON_NO_ASAR=1` only for electron-builder so it can hash its `.asar` output, while `apps/desktop/scripts/verify-runtime-archive.ts` toggles the same setting only around archive verification; packaged smoke processes keep ASAR support enabled.
- Packaging smoke paths pass the prepared Electron executable to the macOS 12 primary smoke and use exposed Node.js internals when the prebuilt addon rejects Electron. Scripts that resolve plugin resources through `ModuleLoader` run with `node --import tsx/esm`, which preserves `--expose-internals`; `vitest.shared.ts` also forwards the flag to forked test workers.
- `packages/boot/app-boot/src/profile-resolution/resolver.ts` loads its five Node.js internal modules with `require` when the wrapper supplies `--expose-internals`, and otherwise keeps the addon path used by stock Node.js. This lets the Cordis profile resolver start with Electron 43.9.2's unsupported addon fingerprint.
- `packages/boot/hmr/src/package-manifest.ts` still uses `internal/bootstrap/realm` when available, and falls back to the exposed `internal/test/binding` helper to obtain `internalBinding('modules')` when Electron hides the realm module. Node.js prints its internal-testing warning when HMR first invalidates a package manifest on this path.

## Verification on macOS 12

Run the focused checks with the exports from the install section after `pnpm install`:

```sh
pnpm exec vitest run apps/desktop/tests/desktop-electron.spec.ts apps/desktop/tests/runtime-preparation.spec.ts apps/desktop/tests/installer-packaging.spec.ts apps/desktop/tests/dev.spec.ts scripts/primary-runtime/prepare.spec.ts --reporter=dot
pnpm exec vitest run packages/computer-use/cua-macos/tests/native-build.spec.ts packages/computer-use/cua-animations/tests --reporter=dot
pnpm run typecheck
```

The focused tests cover Electron version selection, runtime preparation, launcher placement, the macOS version guard, the animator decision, profile resolution, and HMR package-manifest invalidation. A build log or runtime report that cannot open Computer Use on macOS 12 is expected; failures in the Web application, CLI, or unrelated Desktop features are not.

The adapter was exercised on an Intel x86_64 Mac (Intel Core i7, 16 GiB) running macOS 12.7.6 with Command Line Tools 12 selected through `DEVELOPER_DIR`. In a clean checkout, `pnpm install --frozen-lockfile` completed and `pnpm run build` finished with `run-gates: 10 passed, 0 failed, 0 skipped`. `pnpm run typecheck` passed all five gates. Focused Desktop and runtime-preparation tests passed 63/63; profile-resolution, linked-resolution-matrix, HMR, and Computer Use version-guard suites passed 130/130 and 5033/5033. `pnpm run hygiene` passed all 34 gates.

`pnpm run lint` passed when run with native Node.js 22.24.0. Oxlint 1.81.0's JS-plugin backend crashes under Electron 43.9.2's Node.js mode on macOS 12, so the default Electron runtime cannot run that command; see the remaining limits. The full lint run reported the Node engine warning for Node 22 but no lint diagnostics.

Desktop development launched in the GUI session, loaded the default workspace, rendered the settings and plugin pages, and verified IPC update state (`phase: idle`, channel `stable`) plus device information (`darwin 12.7.6`, `x64`). Web startup rejected an unauthenticated request with HTTP 401 (`Connect to this Host`), accepted the tokenized URL with HTTP 303 and a session cookie, then returned HTTP 200 with `<title>DSH Local Build</title>`, while logging the expected `cua-macos` macOS 14 requirement.

`pnpm run package:desktop:mac:x64:unsigned` completed and printed the final `DMG:` path. The 262 MB disk image contains a 966 MB `DeepSeek Harness.app` with an `x86_64` executable, `LSMinimumSystemVersion` 12.0, and a valid ad-hoc hardened-runtime signature (`codesign --verify --deep --strict`). Mounting the DMG and launching the app directly loaded the main window and returned healthy IPC update state. The packaging command also passed its packaged runtime payload (koffi, sharp, HTML conversion, PTY, pnpm, grep, glob), Host startup, offline plugin installation, and Office conversion smoke checks. macOS 12.7.2 itself was not available; see the remaining limits.

## Remaining limits

- Native Computer Use control, window-border drawing, and pointer animations are unavailable on macOS 12 because their native components require macOS 14 or later, and the optional CUA driver library requires macOS 13 or later. Native helper preparation and activation raise `NativeError` with code `NATIVE_PLATFORM_UNSUPPORTED`. There is no source-compatible replacement in this repository. Rebuilding the upstream driver and helper with a macOS 12 deployment target is required for that feature; using a supported macOS release provides the existing implementation.
- The unsigned local disk image has no Developer ID signature, notarization, or update-feed publication. Use an Apple Silicon Mac, a newer Intel macOS release, or the official release pipeline for production-signed macOS distribution.
- Oxlint 1.81.0's native backend crashes with a SIGTRAP when JS plugins are enabled under Electron 43.9.2's Node.js mode on macOS 12. Built-in and type-aware rules run, but the repository `.oxlintrc.json` includes JS plugins, so `pnpm run lint` needs a supported native Node.js runtime; it was verified with Node.js 22.24.0 on this host and should also run with Node.js 24 on a supported macOS release.
- The `tsx` CLI relaunches scripts without forwarding `process.execArgv`, so a `tsx script.ts` invocation that instantiates the Cordis Loader falls back to the prebuilt addon and is rejected by its Electron fingerprint check. Repository scripts that resolve plugin resources use `node --import tsx/esm`, which preserves `--expose-internals`; run other such scripts the same way or with a supported Node runtime.
- HMR's package-manifest fallback depends on Node.js's exposed `internal/test/binding` helper and emits an internal-testing warning on first use. It was exercised through the manifest-invalidation entry point, not through an interactive file-change reload in the Desktop window.
- All executed validation used macOS 12.7.6, not the requested 12.7.2. Run the build, focused tests, Desktop launch, Web authentication, and unsigned DMG steps on an Intel macOS 12.7.2 host before treating that point release as verified.
