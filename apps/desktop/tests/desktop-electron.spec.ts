import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { desktopElectronOverride, desktopElectronVersion, MACOS12_ELECTRON_VERSION } from '../scripts/desktop-electron.mjs'

it('selects Electron 43 only for Intel macOS packages', () => {
  expect(desktopElectronVersion('darwin', 'x64', '44.11.5')).toBe(MACOS12_ELECTRON_VERSION)
  expect(desktopElectronVersion('darwin', 'arm64', '44.11.5')).toBe('44.11.5')
  expect(desktopElectronVersion('win32', 'x64', '44.11.5')).toBe('44.11.5')
})

it('accepts only an existing absolute development Electron executable override', async () => {
  expect(desktopElectronOverride(undefined)).toBeUndefined()
  expect(desktopElectronOverride('')).toBeUndefined()
  expect(() => desktopElectronOverride('relative/electron')).toThrow('must be an absolute path')
  expect(() => desktopElectronOverride(join(tmpdir(), 'missing-dsh-electron'))).toThrow('does not name a file')

  const root = await mkdtemp(join(tmpdir(), 'desktop-electron-override-'))
  try {
    const executable = join(root, 'electron')
    await writeFile(executable, '')
    expect(desktopElectronOverride(executable)).toBe(executable)
  } finally { await rm(root, { recursive: true, force: true }) }
})
