/**
 * Test access to the running Node.js internals when Electron exposes them directly.
 *
 * The prebuilt addon rejects Electron patch-release fingerprints, while the macOS 12 Electron
 * wrapper passes `--expose-internals`. Tests use the same lookup order as the production helpers:
 * exposed internals first, then the addon for stock Node.js runs.
 * @module
 */

import { createRequire } from 'node:module'

/**
 * Load one Node.js internal module through exposed internals or the prebuilt addon.
 * @param id - Internal module specifier such as `internal/modules/esm/loader`.
 * @returns The loaded module, or `undefined` when neither access path provides it.
 */
export function loadTestInternal(id: string): unknown {
  const require = createRequire(import.meta.url)
  if (process.execArgv.includes('--expose-internals')) {
    try {
      return require(id)
    } catch (_error) {
      // Some internals, such as internal/bootstrap/realm, stay private under --expose-internals.
    }
  }
  try {
    return (require('node-addon-require-builtin') as { requireBuiltin(id: string): unknown }).requireBuiltin(id)
  } catch (_error) {
    // The addon rejects Electron fingerprints; callers report any required interface that is missing.
  }
  return undefined
}
