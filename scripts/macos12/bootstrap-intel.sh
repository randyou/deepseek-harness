#!/bin/sh
# Expose internals because the prebuilt require-builtin addon rejects the
# Node/V8 fingerprint of Electron patch releases that it does not list.
# Prepare the Node.js and pnpm commands for DSH development on Intel macOS 12.
set -eu

fail() {
  echo "macOS 12 Intel bootstrap: $*" >&2
  exit 1
}

[ "$(uname -s)" = Darwin ] || fail "this bootstrap targets macOS on Intel processors"
[ "$(uname -m)" = x86_64 ] || fail "this bootstrap targets Intel (x86_64) Macs; use the upstream setup on Apple Silicon"

root="$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)"
cache="${DSH_MACOS12_CACHE_DIR:-$root/.cache/dsh-macos12}"
downloads="$cache/downloads"
electron_version=43.9.2
electron_node_version=24.23.0
pnpm_version=11.28.5
electron_checksum=14d55f2240fef60bb4afbd5570e86ae4a1c476c15e099b0fd981384fd6047a30
pnpm_checksum=1ef4e447a68713656064f3f174c0f44719960a043a3fe2299169d08cf1dbf8ee
node_headers_checksum=9e81fcb5095901cc019d786c8e7042f7e341937b378cb00f6aaa2d5dc5695d8c
electron_archive="$downloads/electron-v$electron_version-darwin-x64.zip"
pnpm_archive="$downloads/pnpm-$pnpm_version.tgz"
node_headers_archive="$downloads/node-v$electron_node_version-headers.tar.gz"
electron_executable="$cache/electron/Electron.app/Contents/MacOS/Electron"
pnpm_entry="$cache/pnpm/bin/pnpm.cjs"
node_headers="$cache/node-headers/include/node"

checksum() {
  shasum -a 256 "$1" | awk '{print $1}'
}

download() {
  url="$1"
  destination="$2"
  expected="$3"
  if [ -f "$destination" ] && [ "$(checksum "$destination")" = "$expected" ]; then
    return
  fi
  mkdir -p "$downloads"
  rm -f "$destination.partial"
  echo "Downloading $url"
  curl --fail --location --retry 4 --retry-delay 2 --output "$destination.partial" "$url" || fail "download failed: $url"
  actual="$(checksum "$destination.partial")"
  if [ "$actual" != "$expected" ]; then
    rm -f "$destination.partial"
    fail "checksum mismatch for $url (expected $expected, got $actual)"
  fi
  mv -f "$destination.partial" "$destination"
}

download \
  "https://github.com/electron/electron/releases/download/v$electron_version/electron-v$electron_version-darwin-x64.zip" \
  "$electron_archive" "$electron_checksum"
download \
  "https://registry.npmjs.org/pnpm/-/pnpm-$pnpm_version.tgz" \
  "$pnpm_archive" "$pnpm_checksum"
download \
  "https://nodejs.org/dist/v$electron_node_version/node-v$electron_node_version-headers.tar.gz" \
  "$node_headers_archive" "$node_headers_checksum"

if [ ! -x "$electron_executable" ] || [ "$(ELECTRON_RUN_AS_NODE=1 "$electron_executable" -p process.versions.node 2>/dev/null || true)" != "$electron_node_version" ]; then
  echo "Extracting Electron $electron_version (Node.js $electron_node_version)"
  rm -rf "$cache/electron"
  mkdir -p "$cache/electron"
  ditto -x -k "$electron_archive" "$cache/electron" || fail "cannot extract $electron_archive"
fi
[ -x "$electron_executable" ] || fail "Electron executable is missing after extraction: $electron_executable"
[ "$(ELECTRON_RUN_AS_NODE=1 "$electron_executable" -p process.versions.node)" = "$electron_node_version" ] \
  || fail "Electron $electron_version did not report Node.js $electron_node_version"

if [ ! -f "$pnpm_entry" ]; then
  echo "Extracting pnpm $pnpm_version"
  rm -rf "$cache/pnpm"
  mkdir -p "$cache/pnpm"
  tar -xzf "$pnpm_archive" -C "$cache/pnpm" --strip-components 1 || fail "cannot extract $pnpm_archive"
fi
[ -f "$pnpm_entry" ] || fail "pnpm entry point is missing after extraction: $pnpm_entry"

if [ ! -f "$node_headers/node_api.h" ]; then
  echo "Extracting Node.js $electron_node_version headers"
  rm -rf "$cache/node-headers"
  mkdir -p "$cache/node-headers"
  tar -xzf "$node_headers_archive" -C "$cache/node-headers" --strip-components 1 || fail "cannot extract $node_headers_archive"
fi
[ -f "$node_headers/node_api.h" ] || fail "Node-API headers are missing after extraction: $node_headers"

mkdir -p "$cache/bin"
cat > "$cache/bin/node" <<'EOF'
#!/bin/sh
runtime="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)" || exit 1
export ELECTRON_RUN_AS_NODE=1
export DSH_NODE_INCLUDE="$runtime/node-headers/include/node"
# Node mode must not look like a bundled Electron app to CLI argument parsers such as yargs.
exec "$runtime/electron/Electron.app/Contents/MacOS/Electron" --expose-internals \
  --import 'data:text/javascript,process.defaultApp=true' "$@"
EOF
cat > "$cache/bin/pnpm" <<'EOF'
#!/bin/sh
runtime="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)" || exit 1
exec "$runtime/bin/node" "$runtime/pnpm/bin/pnpm.cjs" "$@"
EOF
chmod 755 "$cache/bin/node" "$cache/bin/pnpm"

[ "$("$cache/bin/node" --version)" = "v$electron_node_version" ] || fail "the Node.js wrapper did not start"
[ "$("$cache/bin/pnpm" --version)" = "$pnpm_version" ] || fail "the pnpm wrapper did not start"

echo
echo "macOS 12 Intel toolchain is ready at $cache"
echo "Use these exports in every shell that installs, builds, tests, or launches DSH:"
echo "  export PATH=\"$cache/bin:\$PATH\""
echo "  export DSH_DESKTOP_ELECTRON_PATH=\"$electron_executable\""
echo "  export DSH_NODE_INCLUDE=\"$node_headers\""
