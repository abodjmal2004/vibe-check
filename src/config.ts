import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { ConfigError } from './lint'
import type { VibeCheckConfig } from './types'

export const CONFIG_FILE = 'vibe-check.config.json'

/** Locate the nearest manifest without needing to parse it or read higher packages. */
function configDirectory(cwd: string): string {
  let dir = resolve(cwd)

  while (!existsSync(resolve(dir, 'package.json'))) {
    const parent = dirname(dir)
    if (parent === dir) return cwd
    dir = parent
  }

  return dir
}

export async function initConfig(cwd: string): Promise<string> {
  const file = resolve(configDirectory(cwd), CONFIG_FILE)
  const starter = {
    $comment: 'Add file patterns to ignore. Set individual rules to off, info, warn or error. Choose error, warn or never for failOn.',
    ignore: [],
    rules: {},
    failOn: 'error'
  }

  try {
    await writeFile(file, JSON.stringify(starter, null, 2) + '\n', { flag: 'wx' })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new ConfigError(`Configuration file already exists: ${file}`)
    }
    throw new ConfigError(`Cannot create ${file}: ${(error as Error).message}`)
  }

  return file
}

/**
 * Load `vibe-check.config.json` from the working directory, or from an
 * explicit path. Returns an empty object when no configuration exists.
 */
export async function loadConfig(cwd: string, configPath?: string): Promise<VibeCheckConfig> {
  const file = configPath ? resolve(cwd, configPath) : resolve(cwd, CONFIG_FILE)

  if (!configPath && !existsSync(file)) {
    return {}
  }

  if (!existsSync(file)) {
    throw new ConfigError(`Configuration file not found: ${file}`)
  }

  let raw: string
  try {
    raw = await readFile(file, 'utf8')
  } catch (error) {
    throw new ConfigError(`Cannot read ${file}: ${(error as Error).message}`)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    throw new ConfigError(`Invalid JSON in ${file}: ${(error as Error).message}`)
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ConfigError(`Invalid configuration in ${file}: expected a JSON object.`)
  }

  return parsed as VibeCheckConfig
}
