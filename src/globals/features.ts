import get from 'lodash/get.js'
import merge from 'lodash/merge.js'
import { getCoreDomains, isConfig, validateConfig } from '../internal-libs.js'
import { Config, CoreNamespace, FeaturesContext } from '../types.js'
import {
  GlobalServicesLayer,
  GlobalsFeatures,
  GlobalsServices,
} from './types.js'

export const create = <TConfig extends Config>(
  context: FeaturesContext<TConfig, GlobalServicesLayer>
): GlobalsFeatures<TConfig> => {
  const ourServices = get(context.services, CoreNamespace.globals) as
    | GlobalsServices<TConfig>
    | undefined
  if (!ourServices) {
    throw new Error(`Services for ${CoreNamespace.globals} not found`)
  }

  const loadGlobals = async <TGlobals extends object>(
    environmentOrConfig: string | TConfig
  ) => {
    const config: TConfig = await (isConfig(environmentOrConfig)
      ? environmentOrConfig
      : ourServices.loadConfig())
    validateConfig(config)

    const commonGlobals = {
      config,
      rootLogger: ourServices.getRootLogger(),
      constants: ourServices.getConstants(),
    }
    const globals: TGlobals = await getCoreDomains(
      config[CoreNamespace.root]
    ).reduce(
      async (accP, domain) => {
        const acc = await accP
        const dep = await ourServices.getGlobals(commonGlobals, domain)
        return merge(acc, dep)
      },
      Promise.resolve({} as TGlobals)
    )
    return merge(commonGlobals, globals)
  }

  return {
    loadGlobals,
  }
}
