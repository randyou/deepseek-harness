/** Electron version embedded in Desktop builds for one target. */
export const MACOS12_ELECTRON_VERSION: '43.9.2'

/**
 * Select the Electron release for the target operating system and architecture.
 * @param platform Target operating system.
 * @param arch Target architecture.
 * @param defaultVersion Electron version declared by Desktop dependencies.
 * @returns Electron 43 for Intel macOS and the declared version otherwise.
 */
export function desktopElectronVersion(platform: NodeJS.Platform, arch: string, defaultVersion: string): string

/**
 * Validate the explicit development Electron executable selected outside the npm package.
 * @param value Value of DSH_DESKTOP_ELECTRON_PATH.
 * @returns Absolute executable path, or undefined when no override is configured.
 */
export function desktopElectronOverride(value: string | undefined): string | undefined
