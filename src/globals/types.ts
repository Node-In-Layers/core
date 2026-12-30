import {
  CommonContext,
  Config,
  CoreNamespace,
  Domain,
  RootLogger,
} from '../types.js'

export type GlobalsServicesProps = Readonly<{
  environment: string
  workingDirectory: string
  runtimeId?: string
}>

export type GlobalsServices<TConfig extends Config> = Readonly<{
  loadConfig: () => Promise<TConfig>
  getRootLogger: () => RootLogger
  getConstants: () => {
    runtimeId: string
    workingDirectory: string
    environment: string
  }
  getGlobals: (
    commonGlobals: CommonContext<TConfig>,
    domain: Domain
  ) => Promise<Record<string, any>>
}>

export type GlobalsFeatures<TConfig extends Config> = Readonly<{
  loadGlobals: <TGlobals extends Record<string, any> = object>(
    environmentOrConfig: string | TConfig
  ) => Promise<CommonContext<TConfig> & TGlobals>
}>

export type GlobalServicesLayer = Readonly<{
  services: {
    [CoreNamespace.globals]: GlobalsServices<Config>
  }
}>
