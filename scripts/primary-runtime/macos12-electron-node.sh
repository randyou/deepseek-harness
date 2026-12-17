#!/bin/sh
# Run the packaged Electron executable in Node mode for the Intel macOS 12 payload.

if [ -z "${DSH_DESKTOP_NODE_EXECUTABLE:-}" ]; then
  bundle_contents="$(CDPATH= cd -- "$(dirname -- "$0")/../../../../../.." && pwd)" || {
    echo "node: cannot locate the macOS application bundle; set DSH_DESKTOP_NODE_EXECUTABLE to its Electron executable" >&2
    exit 127
  }
  bundle_executable="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$bundle_contents/Info.plist" 2>/dev/null)" || {
    echo "node: cannot read CFBundleExecutable from $bundle_contents/Info.plist; set DSH_DESKTOP_NODE_EXECUTABLE to its Electron executable" >&2
    exit 127
  }
  DSH_DESKTOP_NODE_EXECUTABLE="$bundle_contents/MacOS/$bundle_executable"
fi

if [ ! -x "$DSH_DESKTOP_NODE_EXECUTABLE" ]; then
  echo "node: DSH_DESKTOP_NODE_EXECUTABLE is not an executable file: $DSH_DESKTOP_NODE_EXECUTABLE" >&2
  exit 127
fi

export ELECTRON_RUN_AS_NODE=1
# The vendor Loader prefers this native flag and otherwise calls the prebuilt
# require-builtin addon, whose Electron fingerprint does not match every patch.
# Node mode is not a bundled Electron app; keep CLI parsers on Node's argument layout.
exec "$DSH_DESKTOP_NODE_EXECUTABLE" --expose-internals \
  --import 'data:text/javascript,process.defaultApp=true' "$@"
