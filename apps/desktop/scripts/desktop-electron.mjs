import { existsSync, statSync } from 'node:fs'
import { isAbsolute } from 'node:path'

/**
 * Electron release used by Intel macOS packages. Electron 44 requires macOS 13;
 * Electron 43 is the final major release that supports macOS 12.
 */
export const MACOS12_ELECTRON_VERSION = '43.9.2'

/**
 * Select the Electron version downloaded for one Desktop build target.
 * @param {NodeJS.Platform} platform - Target platform.
 * @param {string} arch - Target architecture.
 * @param {string} installedVersion - Electron version declared by the workspace.
 * @returns {string} Electron version to download.
 */
export function desktopElectronVersion(platform, arch, installedVersion) {
  return platform === 'darwin' && arch === 'x64' ? MACOS12_ELECTRON_VERSION : installedVersion
}

/**
 * Validate a development override for the Electron executable without loading
 * the `electron` package, which would download its declared runtime on demand.
 * @param {string | undefined} value - `DSH_DESKTOP_ELECTRON_PATH` value.
 * @returns {string | undefined} Absolute executable path, or undefined when unset.
 */
export function desktopElectronOverride(value) {
  if (value === undefined || value === '') return undefined
  if (!isAbsolute(value)) throw new Error('desktop development: DSH_DESKTOP_ELECTRON_PATH must be an absolute path')
  if (!existsSync(value) || !statSync(value).isFile()) {
    throw new Error(`desktop development: DSH_DESKTOP_ELECTRON_PATH does not name a file: ${value}`)
  }
  return value
}
