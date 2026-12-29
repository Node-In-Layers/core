```typescript
// --- Config and Core ---
export type Config = Readonly<{
  systemName: string
  environment: string
  [CoreNamespace.root]: CoreConfig
}>

export type ConfigWith<TSlices extends readonly object[] = []> = Config &
  IntersectAll<TSlices>

export type DomainConfig = Readonly<{
  schema: ZodType
}>

export type OtelExporterConfig = Readonly<{
  endpoint?: string
  headers?: Record<string, string>
}>

export type OtelSignalConfig = Readonly<{
  enabled?: boolean
  exporter?: OtelExporterConfig
}>

export type OtelConfig = Readonly<{
  serviceName?: string
  version?: string
  trace?: OtelSignalConfig
  logs?: OtelSignalConfig
  metrics?: OtelSignalConfig
  exporter?: OtelExporterConfig
  forwardBaggage?: boolean
}>

export type IgnoreLayerFunctionsConfig = Readonly<
  Record<
    string,
    | boolean
    | Readonly<
        Record<
          string,
          | boolean
          | Readonly<
              Record<string, boolean | Readonly<Record<string, boolean>>>
            >
        >
      >
  >
>

export type DisposeLoggingConfig = Readonly<{
  logLevel?: LogLevelNames
  errorLogLevel?: LogLevelNames
}>

export type CoreConfig = Readonly<{
  logging: {
    logLevel: LogLevelNames
    logFormat: XOR<LogFormat, ReadonlyArray<LogFormat>>
    maxLogSizeInCharacters?: number
    tcpLoggingOptions?: Readonly<{
      url: string
      headers?: Record<string, string | object>
    }>
    customLogger?: RootLogger
    getFunctionWrapLogLevel?: (
      layerName: string,
      functionName?: string
    ) => LogLevelNames
    ignoreLayerFunctions?: IgnoreLayerFunctionsConfig
    otel?: OtelConfig
    dispose?: DisposeLoggingConfig
  }
  layerOrder: readonly LayerDescription[]
  domains?: readonly Domain[]
  apps?: readonly Domain[]
  modelFactory?: string
  modelCruds?: boolean
  modelCrudsFactory?: ModelCrudsFactory | readonly ModelCrudsFactoryOverride[]
  noModelLogWrap?: boolean
  customModelFactory?: Record<
    string,
    Record<string, string | [string, string] | [string, string, any[]]>
  >
  modelIdPropertyType?: PrimaryKeyPropertyType
  primaryKeyGenerator?: PrimaryKeyGenerator
  modelNameToIdPropertyType?: Record<string, PrimaryKeyPropertyType>
  modelNameToPrimaryKeyGenerator?: Record<string, PrimaryKeyGenerator>
}>

export enum CoreNamespace {
  root = '@node-in-layers/core',
  globals = '@node-in-layers/core/globals',
  layers = '@node-in-layers/core/layers',
  models = '@node-in-layers/core/models',
  otel = '@node-in-layers/core/otel',
}

export type Domain = Readonly<{
  name: string
  description?: string
  services?: DomainLayer<Config, any>
  features?: DomainLayer<Config, any>
  globals?: GlobalsLayer<Config, any>
  models?: Record<string, ModelConstructor>
  config?: DomainConfig
}>

export type App = Domain

export enum SystemLifecycleState {
  Active = 'active',
  Disposing = 'disposing',
  Disposed = 'disposed',
}

export type DisposeFunction = () => MaybePromise<void>

export type DisposableLayer<TLayer extends object = object> = TLayer &
  Readonly<{
    dispose?: DisposeFunction
  }>

export type DomainLayer<
  TConfig extends Config = Config,
  TContext extends object = object,
  TLayer extends object = object,
> = Readonly<{
  create: (
    context: LayerContext<TConfig, TContext>
  ) => MaybePromise<DisposableLayer<TLayer>>
}>

export type AppLayer<
  TConfig extends Config = Config,
  TContext extends object = object,
  TLayer extends object = object,
> = DomainLayer<TConfig, TContext, TLayer>

export type LayerDescription = string | readonly string[]

export type MaybePromise<T> = Promise<T> | T

export type XOR<T, U> = T | U extends object
  ?
      | ({ [P in Exclude<keyof T, keyof U>]?: never } & U)
      | ({ [P in Exclude<keyof U, keyof T>]?: never } & T)
  : T | U

export type LayerContext<
  TConfig extends Config = Config,
  TContext extends object = object,
> = CommonContext<TConfig> &
  TContext & {
    log: LayerLogger
  }

export type CommonContext<TConfig extends Config = Config> = Readonly<{
  config: TConfig
  rootLogger: RootLogger
  constants: {
    environment: string
    workingDirectory: string
    runtimeId: string
  }
}>

export type ServicesContext<
  TConfig extends Config = Config,
  TServices extends object = object,
  TContext extends object = object,
> = LayerContext<
  TConfig,
  {
    models: Record<
      string,
      {
        getModels: <TModelType extends ModelType<any>>() => Record<
          string,
          TModelType
        >
      }
    >
    services: TServices & {
      getServices: <TService extends Record<string, any>>(
        domain: string
      ) => TService | undefined
    }
  } & TContext
>

export type FeaturesContext<
  TConfig extends Config = Config,
  TServices extends object = object,
  TFeatures extends object = object,
  TGlobals extends object = object,
> = LayerContext<
  TConfig,
  {
    services: TServices & {
      getServices: <TService extends Record<string, any>>(
        domain: string
      ) => TService | undefined
    }
    features: TFeatures & {
      getFeatures: <TFeature extends Record<string, any>>(
        domain: string
      ) => TFeature | undefined
    }
  } & TGlobals
>

export type System<
  TConfig extends Config = Config,
  TServices extends object = object,
  TFeatures extends object = object,
> = CommonContext<TConfig> & {
  services: TServices
  features: TFeatures
  dispose: () => Promise<void>
}

export type Stack<T> = Readonly<{
  put: (value: T) => void
  pop: () => T | undefined
  peek: () => T | undefined
  length: () => number
  isEmpty: () => boolean
  clear: () => void
}>

// --- Logging ---
export enum LogLevel {
  TRACE = 0,
  DEBUG = 1,
  INFO = 2,
  WARN = 3,
  ERROR = 4,
  SILENT = 5,
}

export enum LogLevelNames {
  trace = 'trace',
  debug = 'debug',
  info = 'info',
  warn = 'warn',
  error = 'error',
  silent = 'silent',
}

export enum LogFormat {
  json = 'json',
  custom = 'custom',
  simple = 'simple',
  tcp = 'tcp',
  otel = 'otel',
  full = 'full',
}

export type LogInstanceOptions = Readonly<{
  ignoreSizeLimit?: boolean
}>

export type Logger = Readonly<{
  trace: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  debug: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  info: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  warn: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  error: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  applyData: (data: Record<string, JsonAble>) => Logger
  getIdLogger: (name: string, logIdOrKey: LogId | string, id?: string) => Logger
  getSubLogger: (name: string) => Logger
  getIds: () => readonly LogId[]
}>

export type FunctionLogger = Logger &
  Readonly<{
    wrap: <T>(
      fn: () => T | Promise<T>,
      options?: FunctionLogWrapOptions
    ) => T | Promise<T>
    wrapStep: {
      <T>(
        fn: () => T | Promise<T>,
        options?: FunctionLogWrapOptions
      ): T | Promise<T>
      <T>(
        name: string,
        fn: () => T | Promise<T>,
        options?: FunctionLogWrapOptions
      ): T | Promise<T>
    }
    wrapFunctionCall: <T>(
      functionName: string,
      fn: (
        functionLogger: FunctionLogger,
        ...args: readonly unknown[]
      ) => T | Promise<T>,
      options?: FunctionLogWrapOptions
    ) => T | Promise<T>
    getFunctionLogger: (
      name: string,
      crossLayerProps?: CrossLayerProps
    ) => FunctionLogger
  }>

export type LayerLogger = Logger &
  Readonly<{
    _logWrap: <T, A extends Array<any>>(
      functionName: string,
      func: LogWrapAsync<T, A> | LogWrapSync<T, A>,
      additionalData?: Record<string, any>,
      loggingOptions?: FunctionLoggingOptions
    ) => (...a: A) => Promise<T> | T
    _logWrapAsync: <T, A extends Array<any>>(
      functionName: string,
      func: LogWrapAsync<T, A>,
      additionalData?: Record<string, any>,
      loggingOptions?: FunctionLoggingOptions
    ) => (...a: A) => Promise<T>
    _logWrapSync: <T, A extends Array<any>>(
      functionName: string,
      func: LogWrapSync<T, A>,
      additionalData?: Record<string, any>,
      loggingOptions?: FunctionLoggingOptions
    ) => (...a: A) => T
    getInnerLogger: (
      name: string,
      crossLayerProps?: CrossLayerProps
    ) => FunctionLogger
  }>

export type DomainLogger = Logger &
  Readonly<{
    getLayerLogger: (
      layerName: CommonLayerName | string,
      crossLayerProps?: CrossLayerProps
    ) => LayerLogger
  }>

export type AppLogger = DomainLogger

export type HighLevelLogger = Logger &
  Readonly<{
    getDomainLogger: (domainName: string) => DomainLogger
    getAppLogger: (domainName: string) => DomainLogger
  }>

export type RootLogger<TConfig extends Config = Config> = Readonly<{
  getLogger: (
    context: CommonContext<TConfig>,
    props?: { ids?: readonly LogId[]; data?: Record<string, any> }
  ) => HighLevelLogger
}>

export type LogId = Readonly<Record<string, string>>

export type LogMessage<
  T extends Record<string, JsonAble> = Record<string, JsonAble>,
> = Readonly<{
  id: string
  logger: string
  environment: string
  systemName: string
  ids?: readonly LogId[]
  logLevel: LogLevelNames
  datetime: Date
  message: string
}> &
  Partial<ErrorObject> &
  T

export type LogFunction = (logMessage: LogMessage) => void | Promise<void>

export type LogMethod<TConfig extends Config = Config> = (
  context: CommonContext<TConfig>
) => LogFunction

export enum CommonLayerName {
  models = 'models',
  services = 'services',
  features = 'features',
  entries = 'entries',
}

// --- Layers, Cross-Layer, and NIL Functions ---
export type CrossLayerLoggingOverrides = Readonly<{
  ignore?: boolean
  omitData?: boolean
  omitArgs?: boolean
  omitResponse?: boolean
  includeArgs?: readonly string[]
  includeResponse?: readonly string[]
}>

export type LogArgsInclude<
  TArgs extends readonly unknown[] = readonly unknown[],
> = readonly string[] | ((...args: TArgs) => unknown)

export type LogResponseInclude<TResult = unknown> =
  | readonly string[]
  | ((result: TResult) => unknown)

export type FunctionLoggingOptions<
  TArgs extends readonly unknown[] = readonly unknown[],
  TResult = unknown,
> = Readonly<{
  ignore?: boolean
  omitData?: boolean
  omitArgs?: boolean
  omitResponse?: boolean
  includeArgs?: LogArgsInclude<TArgs>
  includeResponse?: LogResponseInclude<TResult>
}>

export type FunctionWithLoggingOptions<TFunc extends (...args: any[]) => any> =
  TFunc &
    Readonly<{
      loggingOptions?: FunctionLoggingOptions<any, any>
    }>

export type CrossLayerLoggingOtel = Readonly<{
  baggage?: Readonly<Record<string, string>>
}>

export type CombineCrossLayerPropsOptions = Readonly<{
  forwardBaggage?: boolean
}>

export type CrossLayerProps<T extends object = object> = Readonly<{
  logging?: {
    ids?: readonly LogId[]
    overrides?: CrossLayerLoggingOverrides
    otel?: CrossLayerLoggingOtel
  }
}> &
  T

export type LayerFunction<T extends (...args: any[]) => any> = T extends (
  ...args: infer Args
) => infer ReturnType
  ? (...args: [...Args, crossLayerProps?: CrossLayerProps]) => ReturnType
  : never

export type ErrorObject = Readonly<{
  error: Readonly<{
    code: string
    message: string
    details?: string
    data?: Record<string, JsonAble>
    trace?: string
    cause?: ErrorObject
  }>
}>

export type Response<R> = XOR<R, ErrorObject>
export type TrueMaybePromise<T> = XOR<Promise<T>, T>

export type NilFunctionReturn<TOutput> = [TOutput] extends [void]
  ? Promise<void>
  : Promise<Response<TOutput>>

export type NilFunction<
  TProps extends JsonObj,
  TOutput extends XOR<JsonObj, void>,
> = (
  props: TProps,
  crossLayerProps?: CrossLayerProps
) => NilFunctionReturn<TOutput>

export type SyncNilFunction<
  TProps extends JsonObj,
  TOutput extends XOR<JsonObj, void>,
> = (
  props: TProps,
  crossLayerProps?: CrossLayerProps
) => XOR<Response<TOutput>, void>

export type NilAnnotatedFunction<
  TProps extends JsonObj,
  TOutput extends XOR<JsonObj, void>,
> = NilFunction<TProps, TOutput> &
  Readonly<{
    functionName: string
    domain: string
    loggingOptions?: FunctionLoggingOptions<
      readonly [TProps],
      [TOutput] extends [void] ? void : Response<TOutput>
    >
    schema: z.ZodFunction<
      z.ZodTuple<[ZodType<TProps>, ZodType<CrossLayerProps | undefined>]>,
      ZodType<NilFunctionReturn<TOutput>>
    >
  }>

export type AnnotatedFunctionProps<
  TProps extends JsonObj,
  TOutput extends XOR<JsonObj, void>,
> = {
  functionName: string
  domain: string
  description?: string
  args: ZodType<TProps>
  returns?: ZodType<TOutput extends void ? never : TOutput>
  logging?: FunctionLoggingOptions<
    readonly [TProps],
    [TOutput] extends [void] ? void : Response<TOutput>
  >
}

export const crossLayerPropsSchema: z.ZodType<CrossLayerProps>
export const jsonAbleSchema: z.ZodType<JsonAble>
export const jsonObjSchema: z.ZodType<JsonObj>

// --- Models and CRUD (high level) ---
export type ModelConstructor = Readonly<{
  create: <
    T extends DataDescription,
    TModelExtensions extends object = object,
    TModelInstanceExtensions extends object = object,
  >(
    modelProps: ModelProps
  ) => ModelType<T, TModelExtensions, TModelInstanceExtensions>
}>

export type ModelProps<
  TConfig extends Config = Config,
  TModelOverrides extends object = object,
  TModelInstanceOverrides extends object = object,
> = Readonly<{
  context: CommonContext<TConfig>
  Model: ModelFactory<TModelOverrides, TModelOverrides>
  fetcher: ModelInstanceFetcher<TModelOverrides, TModelInstanceOverrides>
  getPrimaryKeyProperty: PrimaryKeyPropertyGetter
  getForeignKeyProperty: ForeignKeyPropertyGetter
  getModel: <T extends DataDescription>(
    namespace: string,
    modelName: string
  ) => () => ModelType<T, TModelOverrides, TModelInstanceOverrides>
}>

export type ModelCrudsFactory = <TData extends DataDescription>(
  model: OrmModel<TData> | (() => OrmModel<TData>),
  context: LayerContext,
  options?: CrudsOptions<TData>
) => ModelCrudsFunctions<TData>

export type ModelCrudsFunctions<
  TData extends DataDescription,
  TModelExtensions extends object = object,
  TModelInstanceExtensions extends object = object,
> = Readonly<{
  getModel: () => OrmModel<TData, TModelExtensions, TModelInstanceExtensions>
  create: CreateFunction<TData>
  retrieve: RetrieveFunction<TData>
  update: UpdateFunction<TData>
  delete: DeleteFunction
  search: SearchFunction<TData>
  bulkInsert: BulkInsertFunction<TData>
  bulkDelete: BulkDeleteFunction
}>

export type CreateFunction<TData extends DataDescription> = <
  IgnoreProperties extends string = '',
>(
  data: Omit<TData, IgnoreProperties> | ToObjectResult<TData>,
  crossLayerProps?: CrossLayerProps
) => Promise<OrmModelInstance<TData>>

export type RetrieveFunction<TData extends DataDescription> = (
  primaryKey: PrimaryKeyType,
  crossLayerProps?: CrossLayerProps
) => Promise<OrmModelInstance<TData> | undefined>

export type UpdateFunction<TData extends DataDescription> = (
  primaryKey: PrimaryKeyType,
  data: TData | ToObjectResult<TData>,
  crossLayerProps?: CrossLayerProps
) => Promise<OrmModelInstance<TData>>

export type DeleteFunction = (
  primaryKey: PrimaryKeyType,
  crossLayerProps?: CrossLayerProps
) => Promise<void>

export type SearchFunction<TData extends DataDescription> = (
  ormSearch: OrmSearch,
  crossLayerProps?: CrossLayerProps
) => Promise<OrmSearchResult<TData>>

export type BulkInsertFunction<TData extends DataDescription> = (
  data: readonly TData[],
  crossLayerProps?: CrossLayerProps
) => Promise<void>

export type BulkDeleteFunction = (
  primaryKeys: readonly PrimaryKeyType[],
  crossLayerProps?: CrossLayerProps
) => Promise<void>
```
