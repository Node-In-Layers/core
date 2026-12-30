import { v4 } from 'uuid'
import { validateConfig } from '../internal-libs.js'
import { CommonContext, Config, Domain } from '../types.js'
import { memoizeValue } from '../utils.js'
import { standardLogger } from './logging.js'
import { GlobalsServices, GlobalsServicesProps } from './types.js'

export const create = <TConfig extends Config>({
  environment,
  workingDirectory,
  runtimeId,
}: GlobalsServicesProps): GlobalsServices<TConfig> => {
  const getRootLogger = standardLogger

  const _findConfigPath = async () => {
    /* c8 ignore next 2 -- tsx transformDynamicImport injects an unreachable CJS interop branch */
    const nodeFS = await import('node:fs')
    const nodePath = await import('node:path')
    const extensions = ['mjs', 'js', 'mts', 'ts']
    return extensions
      .map(e => {
        return nodePath.resolve(
          `${workingDirectory}/config.${environment}.${e}`
        )
      })
      .find(filePath => {
        return nodeFS.existsSync(filePath)
      })
  }

  const _loadConfig = memoizeValue(async () => {
    process.chdir(workingDirectory)
    const fullPath = await _findConfigPath()
    if (!fullPath) {
      throw new Error(
        `Could not find a config.${environment} for mts, ts, mjs, or js.`
      )
    }
    const url = new URL(`file://${fullPath}`)
    /* c8 ignore next 2 -- tsx transformDynamicImport injects an unreachable CJS interop branch */
    // @ts-ignore
    const module = await import(url)
    const func = module.default ? module.default : module
    const config: Config = await func()
    validateConfig(config)
    return config
  })

  const loadConfig = <TConfig extends Config>() =>
    _loadConfig() as Promise<TConfig>

  const getConstants = () => {
    return {
      runtimeId: runtimeId || v4(),
      workingDirectory,
      environment,
    }
  }

  const getGlobals = (
    commonGlobals: CommonContext<TConfig>,
    domain: Domain
  ) => {
    if (domain.globals) {
      return domain.globals.create(commonGlobals)
    }
    return Promise.resolve({})
  }

  return {
    loadConfig,
    getConstants,
    getRootLogger,
    getGlobals,
  }
}
