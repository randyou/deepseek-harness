# macOS 12 on Intel

English | [中文](macos-12-intel.zh.md)

This guide covers x86_64 Macs running macOS 12.7.2. Intel macOS 12 artifacts require the adapter. Other Intel x64 artifacts use the same Electron runtime so one x64 build works across supported Intel macOS releases; Apple Silicon and non-macOS targets keep the upstream runtime and native helper requirements.

## Compatibility

- The repository runs its scripts with Electron 43.9.2 in Node.js mode. Electron 43.9.2 embeds Node.js 24.23.0, a newer runtime than the repository's Node.js 24.22.3 floor, and ships a macOS 12-compatible x64 distribution.
- The official Node.js 24.22.3 x64 binary requires macOS 13.5, so it is not used by the macOS 12 Intel bootstrap.
- The prebuilt `node-addon-require-builtin` 0.1.10 rejects Electron 43.9.2's Node.js 24.23.0 and V8 15.0.245.31-electron.0 fingerprint even though its error lists Electron 43.0.0. The bootstrap and primary-runtime Node.js wrappers therefore pass `--expose-internals`, matching the packaged Desktop Node.js wrapper and Host process. The vendor Loader, profile resolver, and HMR package-manifest hooks use Node.js internals directly under that flag instead of the incompatible addon.
- Computer Use's native macOS helper requires macOS 14 or later. Its window-border and pointer animator has the same minimum. Installation, the Web application, the CLI, and their supported features remain available; Computer Use native control and animations are unavailable. The build warns when it skips the animator, and helper preparation reports the version requirement instead of silently succeeding.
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

## Implementation

- `scripts/macos12/bootstrap-intel.sh` verifies the x86_64 Darwin host, downloads and checksum-verifies Electron 43.9.2, pnpm 11.28.5, and the matching Node.js 24.23.0 headers, and writes Node.js and pnpm wrappers under the cache's `bin/` directory. Its Node.js wrapper passes `--expose-internals`.
- `apps/desktop/scripts/desktop-electron.mjs` and the Electron preparation path select Electron 43.9.2 for the `darwin`/`x64` target and the development override. Electron dist preparation, runtime preparation, and electron-builder use that distribution only for Intel macOS.
- `scripts/primary-runtime/prepare.ts` replaces the packaged official Node.js launcher with `scripts/primary-runtime/macos12-electron-node.sh` on `mac-x64`. The launcher runs the enclosing app's Electron executable in `ELECTRON_RUN_AS_NODE=1` mode with `--expose-internals` and records the embedded Node.js version in the runtime manifest.
- `native/system/scripts/build.ts` accepts headers from the bootstrapped Electron runtime through `DSH_NODE_INCLUDE` so the Node-API addon compiles against the actual running Node.js version. The Node-API v8 binding remains the same.
- `packages/computer-use/cua-macos/src/native-build.ts`, `packages/computer-use/cua-animations/native/build.mjs`, and `apps/desktop/scripts/build-cua-animator.ts` detect a Darwin kernel older than 23 (macOS 14) and report the unavailable native helper or animator without affecting the rest of the build.
- `packages/boot/app-boot/src/profile-resolution/resolver.ts` loads its five Node.js internal modules with `require` when the wrapper supplies `--expose-internals`, and otherwise keeps the addon path used by stock Node.js. This lets the Cordis profile resolver start with Electron 43.9.2's unsupported addon fingerprint.
- `packages/boot/hmr/src/package-manifest.ts` still uses `internal/bootstrap/realm` when available, and falls back to the exposed `internal/test/binding` helper to obtain `internalBinding('modules')` when Electron hides the realm module. Node.js prints its internal-testing warning when HMR first invalidates a package manifest on this path.

## Verification on macOS 12

Run the focused checks with the exports from the install section after `pnpm install`:

```sh
pnpm exec vitest run apps/desktop/tests/desktop-electron.spec.ts apps/desktop/tests/runtime-preparation.spec.ts apps/desktop/tests/installer-packaging.spec.ts apps/desktop/tests/dev.spec.ts scripts/primary-runtime/prepare.spec.ts --reporter=dot
pnpm exec vitest run packages/computer-use/cua-macos/tests/native-build.spec.ts packages/computer-use/cua-animations/tests --reporter=dot
pnpm run typecheck
```

The focused tests cover Electron version selection, runtime preparation, launcher placement, the macOS version guard, and the animator decision. A build log or runtime report that cannot open Computer Use on macOS 12 is expected; failures in the Web application, CLI, or unrelated Desktop features are not.

The patch was exercised on an Intel Mac running macOS 12.7.6 with the Command Line Tools developer directory selected. On that host, `pnpm install --frozen-lockfile` completed, `pnpm run build` finished with `run-gates: 10 passed, 0 failed, 0 skipped`, the patched `pnpm dsh web --help` exited successfully, and the tokenized Web request returned HTTP 200 with `<title>DSH Local Build</title>`. The HMR manifest-invalidation entry point also completed under Electron's Node.js mode. A first Desktop-focused run passed 54 tests and failed five `apps/desktop/tests/dev.spec.ts` cases because the exported development override replaced the test fixture. The fixture now clears `DSH_DESKTOP_ELECTRON_PATH`, and an explicit override case was added; the updated file passes all nine tests locally on Windows, but the remote Intel Mac became unreachable before it could be rerun there. macOS 12.7.2 itself was not available for this run; see the remaining limits.

## Remaining limits

- Native Computer Use control, window-border drawing, and pointer animations are unavailable on macOS 12 because their native components require macOS 14 or later, and the optional CUA driver library requires macOS 13 or later. There is no source-compatible replacement in this repository. Rebuilding the upstream driver and helper with a macOS 12 deployment target is required for that feature; using a supported macOS release provides the existing implementation.
- The unsigned local disk image has no Developer ID signature, notarization, or update-feed publication. Use an Apple Silicon Mac, a newer Intel macOS release, or the official release pipeline for production-signed macOS distribution.
- The Electron Node wrapper passes `--expose-internals`, and `dsh` source entrypoints use `node --import tsx/esm`, which preserves the flag. The `tsx` CLI rewrites `process.execArgv` when it relaunches a script, so a `tsx script.ts` invocation that instantiates the Cordis Loader falls back to the prebuilt addon and is rejected by its Electron fingerprint check. Run such a script with `node --import tsx/esm script.ts`, or use a supported Node runtime.
- HMR's package-manifest fallback depends on Node.js's exposed `internal/test/binding` helper and emits an internal-testing warning on first use. It was exercised through the manifest-invalidation entry point, not through an interactive file-change reload in the Desktop window.
- The executed validation used macOS 12.7.6, not the requested 12.7.2. The successful full Intel build preceded the final HMR fallback change; that change passed local typecheck and lint and its manifest-invalidation entry point ran under Electron on the Intel host, but the host became unreachable before the final full build and focused tests could be rerun. Desktop window launch and unsigned DMG packaging were not run on the Intel Mac. Run the build and focused-test steps and then the Desktop and DMG steps on an Intel macOS 12.7.2 machine before treating those paths as verified there.
