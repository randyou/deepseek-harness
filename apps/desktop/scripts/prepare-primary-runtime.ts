/** Desktop resource locations and signing-aware verification for the shared runtime builder. */

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { preparePrimaryRuntime as preparePayload, smokePrimaryRuntime as smokePayload, type ElectronNodeRuntime } from '../../../scripts/primary-runtime/prepare.ts'
import { parsePrimaryRuntime, workspaceDependencyPaths } from '../../../packages/skill/tool-workspace-dependencies/src/index.ts'
import { preparedElectronExecutable, resolveDesktopBuildTarget, resolveDesktopTargetBuildPaths, desktopTargetPlatform } from './desktop-build-paths.mjs'
import { scrubWindowsSigningEnvironment } from './windows-sign.mjs'

/** Desktop primary runtime inputs that differ for an Intel macOS 12 build. */
export interface PrepareDesktopPrimaryRuntimeOptions {
  /** Signed Windows packaging defers execution until its supervised signing stage. */
  readonly deferSmoke?: boolean
  /** Electron executable and its embedded Node.js version for the Intel macOS payload. */
  readonly electronNode?: ElectronNodeRuntime
}

function preparedElectronNode(runtime: string, target: ReturnType<typeof desktopTargetPlatform>): ElectronNodeRuntime {
  const executable = preparedElectronExecutable(runtime, target.platform)
  if (!existsSync(executable)) {
    throw new Error('desktop runtime: the Intel macOS payload requires the prepared Electron distribution; prepare Electron before the primary runtime.')
  }
  const version = execFileSync(executable, ['-p', 'process.versions.node'], {
    encoding: 'utf8', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  }).trim()
  return { executable, version }
}

/**
 * Prepare Desktop resources for its selected packaging target.
 * @param options - Execution deferral and the Electron Node runtime selected for Intel macOS.
 * @returns Resolves after preparation and, unless deferred, native-target execution checks.
 */
export async function preparePrimaryRuntime(options: PrepareDesktopPrimaryRuntimeOptions = {}): Promise<void> {
  const paths = resolveDesktopTargetBuildPaths()
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
  const target = desktopTargetPlatform(resolveDesktopBuildTarget())
  const electronNode = target.platform === 'darwin' && target.arch === 'x64'
    ? options.electronNode ?? preparedElectronNode(paths.electron, target)
    : undefined
  await preparePayload({
    target: resolveDesktopBuildTarget(), output: paths.runtime, cache: paths.downloads, version,
    ...(electronNode === undefined ? {} : { electronNode }),
  })
  if (!options.deferSmoke) smokePrimaryRuntime(join(paths.runtime, 'primary-runtime'), electronNode?.executable)
}

/**
 * Verify Desktop's complete payload after preparation or platform signing.
 * @param root - Final payload directory, including any platform signatures.
 * @param electronExecutable - Prepared Electron executable used by an Intel macOS Node.js launcher outside its application bundle.
 */
export function smokePrimaryRuntime(root: string, electronExecutable?: string): void {
  const manifest = parsePrimaryRuntime(JSON.parse(readFileSync(join(root, 'runtime.json'), 'utf8')))
  if (manifest.platform !== process.platform || manifest.arch !== process.arch) return
  if (Object.keys(manifest.pythonPackages).length === 0) throw new Error('primary runtime: missing Python distribution versions; prepare the payload before running its smoke checks.')
  const entries = workspaceDependencyPaths(root, manifest)
  if (entries.node === undefined || entries.pnpm === undefined) throw new Error('primary runtime: the Desktop payload must declare node and pnpm components.')
  const environment = scrubWindowsSigningEnvironment(process.env)
  if (electronExecutable !== undefined) environment.DSH_DESKTOP_NODE_EXECUTABLE = electronExecutable
  smokePayload(root, environment)
}

if (import.meta.main) await preparePrimaryRuntime()
