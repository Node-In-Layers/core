import z, { ZodType } from 'zod'
import {
  DataDescription,
  ModelFactory,
  ModelInstanceFetcher,
  ModelType,
  JsonAble,
  JsonObj,
  PrimaryKeyType,
  PrimaryKeyGenerator,
  PrimaryKeyPropertyType,
  MaybeFunction,
  DatabaseKeyPropertyConfig,
  PrimaryKeyProperty,
  ForeignKeyProperty,
  OrmModel,
  OrmModelInstance,
  OrmSearch,
  OrmSearchResult,
  ToObjectResult,
} from 'functional-models'

/**
 * The CRUDS functions for a model
 * @interface
 */
export type ModelCrudsFunctions<
  TData extends DataDescription,
  TModelExtensions extends object = object,
  TModelInstanceExtensions extends object = object,
> = Readonly<{
  /**
   * Gets the underlying model
   */
  getModel: () => OrmModel<TData, TModelExtensions, TModelInstanceExtensions>
  /**
   * The create function
   */
  create: CreateFunction<TData>
  /**
   * The retrieve function
   */
  retrieve: RetrieveFunction<TData>
  /**
   * The update function
   */
  update: UpdateFunction<TData>
  /**
   * The delete function
   */
  delete: DeleteFunction
  /**
   * The search function
   */
  search: SearchFunction<TData>
  /**
   * The bulk insert function
   */
  bulkInsert: BulkInsertFunction<TData>
  /**
   * The bulk delete function
   */
  bulkDelete: BulkDeleteFunction
}>

/**
 * Core model services providing CRUDS factory functionality.
 * @interface
 */
export type ModelServices = Readonly<{
  /**
   * Creates service-level {@link ModelCrudsFunctions} for an ORM model.
   * @param model - The ORM model to build CRUDS functions for.
   * @param options - Optional {@link CrudsOptions} to override individual functions.
   */
  createModelCruds: <TData extends DataDescription>(
    model: OrmModel<TData>,
    options?: CrudsOptions<TData>
  ) => ModelCrudsFunctions<TData>
}>

/**
 * Creates a new model instance and persists it via the ORM.
 * Accepts either partial data (with ignored properties) or a fully serialized object.
 */
export type CreateFunction<TData extends DataDescription> = <
  IgnoreProperties extends string = '',
>(
  data: Omit<TData, IgnoreProperties> | ToObjectResult<TData>,
  crossLayerProps?: CrossLayerProps
) => Promise<OrmModelInstance<TData>>

/**
 * Retrieves a model instance by its primary key. Returns `undefined` if not found.
 */
export type RetrieveFunction<TData extends DataDescription> = (
  primaryKey: PrimaryKeyType,
  crossLayerProps?: CrossLayerProps
) => Promise<OrmModelInstance<TData> | undefined>

/**
 * Updates an existing model instance identified by its primary key and persists the changes.
 */
export type UpdateFunction<TData extends DataDescription> = (
  primaryKey: PrimaryKeyType,
  data: TData | ToObjectResult<TData>,
  crossLayerProps?: CrossLayerProps
) => Promise<OrmModelInstance<TData>>

/**
 * Deletes a model instance by its primary key.
 */
export type DeleteFunction = (
  primaryKey: PrimaryKeyType,
  crossLayerProps?: CrossLayerProps
) => Promise<void>

/**
 * Searches for model instances matching the given {@link OrmSearch} query.
 */
export type SearchFunction<TData extends DataDescription> = (
  ormSearch: OrmSearch,
  crossLayerProps?: CrossLayerProps
) => Promise<OrmSearchResult<TData>>

/**
 * A function that bulk inserts
 */
export type BulkInsertFunction<TData extends DataDescription> = (
  data: readonly TData[],
  crossLayerProps?: CrossLayerProps
) => Promise<void>

/**
 * A function that bulk deletes
 */
export type BulkDeleteFunction = (
  primaryKeys: readonly PrimaryKeyType[],
  crossLayerProps?: CrossLayerProps
) => Promise<void>

/**
 * An object that provides overrides for default behavior.
 * @interface
 */
export type CrudsOverrides<TData extends DataDescription> = Partial<
  Omit<ModelCrudsFunctions<TData>, 'getModel'>
>

/**
 * Options for building CRUDS interfaces with a model
 * @interface
 */
export type CrudsOptions<TData extends DataDescription> = Readonly<{
  /**
   * Override any individual function.
   */
  overrides?: CrudsOverrides<TData>
}>

/**
 * A constructor provided by a domain's model module for creating {@link ModelType} instances.
 * This is the type used for entries in {@link Domain.models}.
 * @interface
 */
export type ModelConstructor = Readonly<{
  create: <
    T extends DataDescription,
    TModelExtensions extends object = object,
    TModelInstanceExtensions extends object = object,
  >(
    modelProps: ModelProps
  ) => ModelType<T, TModelExtensions, TModelInstanceExtensions>
}>

/**
 * A custom factory function to create model CRUDS wrappers.
 * Takes the model getter, the layer context, and optional cruds options.
 * The layer context provides `getFeatures` and `getServices` for late-binding dependencies.
 * @interface
 */
export type ModelCrudsFactory = <TData extends DataDescription>(
  model: OrmModel<TData> | (() => OrmModel<TData>),
  context: LayerContext,
  options?: CrudsOptions<TData>
) => ModelCrudsFunctions<TData>

/**
 * Specific override for a model CRUDS factory.
 * @interface
 */
export type ModelCrudsFactoryOverride = Readonly<{
  /** Which layer this applies to (e.g., 'features', 'services') */
  layer?: string
  /** Which domain namespace this applies to (e.g., '@node-in-layers/auth') */
  domain?: string
  /** Which model plural name this applies to (e.g., 'Users') */
  model?: string
  /** The factory function to use */
  factory: ModelCrudsFactory
}>

/**
 * Config contract exported by a domain.
 * Core validates {@link DomainConfig.schema} against the post-globals system config.
 * @interface
 */
export type DomainConfig = Readonly<{
  /**
   * Zod schema for this domain's slice of the post-globals system config.
   * Core calls schema.safeParse(systemConfig) after globals.
   * The schema should be loose at the top level so sibling domain keys pass through.
   */
  schema: ZodType
}>

/**
 * A domain within a system.
 * @interface
 */
export type Domain = Readonly<{
  /**
   * The name of the domain
   */
  name: string
  /**
   * The description of the domain
   */
  description?: string
  /**
   * Optional: Services layer
   */
  services?: DomainLayer<Config, any>
  /**
   * Optional: Features layer
   */
  features?: DomainLayer<Config, any>
  /**
   * Optional: Globals layer
   */
  globals?: GlobalsLayer<Config, any>
  /**
   * Optional: Models
   */
  models?: Record<string, ModelConstructor>
  /**
   * Optional config contract. If omitted, this domain is skipped during schema validation.
   */
  config?: DomainConfig
}>

/**
 * @deprecated Use {@link Domain} instead.
 */
export type App = Domain

/* eslint-disable no-magic-numbers */
/**
 * Log Levels
 */
export enum LogLevel {
  TRACE = 0,
  DEBUG = 1,
  INFO = 2,
  WARN = 3,
  ERROR = 4,
  SILENT = 5,
}
/* eslint-enable no-magic-numbers */

/**
 * Log Levels by names.
 */
export enum LogLevelNames {
  trace = 'trace',
  debug = 'debug',
  info = 'info',
  warn = 'warn',
  error = 'error',
  silent = 'silent',
}

/**
 * A Promise or not a promise.
 */
export type MaybePromise<T> = Promise<T> | T

/**
 * The format of log messages to the console.
 */
export enum LogFormat {
  /**
   * Console logs json
   */
  json = 'json',
  /**
   * A custom logger. (Must provide a RootLogger via customLogger)
   */
  custom = 'custom',
  /**
   * A simple datetime: message log format to console
   */
  simple = 'simple',
  /**
   * Logs messages over TCP. Must provide tcp options in logOptions
   */
  tcp = 'tcp',
  /**
   * Forwards log messages to the OpenTelemetry Logs API (e.g. when logging.otel is configured).
   */
  otel = 'otel',
  /**
   * Logs datetime, environment, logLevel, id, logger, ids, and message as a single formatted string.
   */
  full = 'full',
}

/**
 * A standardized error object.
 * @interface
 */
export type ErrorObject = Readonly<{
  /**
   * Shows that this is an error object.
   */
  error: Readonly<{
    /**
     * A unique string code for the error
     */
    code: string
    /**
     * A user friendly error message.
     */
    message: string
    /**
     * Additional details in a string format.
     */
    details?: string
    /**
     * Additional data as an object
     */
    data?: Record<string, JsonAble>
    /**
     * A trace of the error
     */
    trace?: string
    /**
     * A suberror that has the cause of the error.
     */
    cause?: ErrorObject
  }>
}>

/**
 * Per-hop runtime options for automatic layer wrap logging. Values here are not forwarded
 * past the receiving call (see {@link createCrossLayerProps}), and cannot weaken any
 * wireup-time {@link FunctionLoggingOptions} defined on the target function itself.
 * @interface
 */
export type CrossLayerLoggingOverrides = Readonly<{
  /**
   * When true, suppresses "Executing …" / "Executed …" wrap logs and OTel wrap payload
   * events for this hop while preserving crossLayerProps, exception wrap logs, and OTel spans/metrics.
   */
  ignore?: boolean
  /**
   * When true, "Executing …" / "Executed …" wrap logs omit args and result payloads.
   */
  omitData?: boolean
  /**
   * When true, "Executing …" wrap log and OTel start event omit args.
   */
  omitArgs?: boolean
  /**
   * When true, "Executed …" wrap log and OTel end event omit result.
   */
  omitResponse?: boolean
  /**
   * Opt-in allowlist of dot-path keys to include in the "Executing …" wrap log args
   * (e.g. `['username']`, `['request.username']`, or `['0', '1.username']`).
   * Anything not listed is omitted; non-object values fail closed.
   */
  includeArgs?: readonly string[]
  /**
   * Opt-in allowlist of dot-path keys to include in the "Executed …" wrap log result
   * (e.g. `['user.id', 'loginApproach']`).
   * Anything not listed is omitted; non-object values fail closed.
   */
  includeResponse?: readonly string[]
}>

/**
 * Opt-in allowlist filter for Executing wrap log arguments.
 * Either dot-path strings or a typed selector returning only safe fields to log.
 */
export type LogArgsInclude<
  TArgs extends readonly unknown[] = readonly unknown[],
> = readonly string[] | ((...args: TArgs) => unknown)

/**
 * Opt-in allowlist filter for Executed wrap log results.
 * Either dot-path strings or a typed selector returning only safe fields to log.
 */
export type LogResponseInclude<TResult = unknown> =
  | readonly string[]
  | ((response: Awaited<TResult>) => unknown)

/**
 * Authoritative wireup-time logging policy declared on a layer function via
 * {@link withLoggingOptions} or {@link AnnotatedFunctionProps.logging}.
 * Inspected at layer load time and enforced as a non-negotiable ceiling over
 * runtime {@link CrossLayerLoggingOverrides}.
 */
export type FunctionLoggingOptions<
  TArgs extends readonly unknown[] = readonly unknown[],
  TResult = unknown,
> = Readonly<{
  /**
   * When true, suppresses "Executing …" / "Executed …" wrap logs and OTel wrap payload
   * events while preserving crossLayerProps, exception wrap logs, and OTel spans/metrics.
   */
  ignore?: boolean
  /**
   * Shorthand to omit both args and result payloads from wrap logs and OTel span events.
   */
  omitData?: boolean
  /**
   * When true, "Executing …" wrap log and OTel start event omit args.
   */
  omitArgs?: boolean
  /**
   * When true, "Executed …" wrap log and OTel end event omit result.
   */
  omitResponse?: boolean
  /**
   * Opt-in allowlist for "Executing …" wrap log args and OTel start event.
   * Anything not explicitly opted into is omitted.
   */
  includeArgs?: LogArgsInclude<TArgs>
  /**
   * Opt-in allowlist for "Executed …" wrap log result and OTel end event.
   * Anything not explicitly opted into is omitted.
   */
  includeResponse?: LogResponseInclude<TResult>
}>

type IsCrossLayerPropsParam<T> = 0 extends 1 & T
  ? false
  : 'logging' extends keyof NonNullable<T>
    ? CrossLayerProps extends T
      ? true
      : false
    : false

/**
 * Strips an optional or required trailing {@link CrossLayerProps} parameter from a parameter tuple.
 */
export type StripTrailingCrossLayerProps<TArgs extends readonly unknown[]> =
  TArgs extends readonly [...infer Rest, infer Last]
    ? IsCrossLayerPropsParam<Last> extends true
      ? Rest
      : TArgs
    : TArgs extends readonly [...infer Rest, (infer Last)?]
      ? TArgs['length'] extends Rest['length']
        ? TArgs
        : IsCrossLayerPropsParam<Last> extends true
          ? Rest
          : TArgs
      : TArgs

/**
 * A function decorated with wireup-time {@link FunctionLoggingOptions}.
 */
export type FunctionWithLoggingOptions<TFn extends (...args: any[]) => any> =
  TFn &
    Readonly<{
      loggingOptions: FunctionLoggingOptions<any, any>
    }>

/**
 * OpenTelemetry-related data carried on {@link CrossLayerProps.logging}.
 */
export type CrossLayerLoggingOtel = Readonly<{
  /**
   * W3C baggage (or app-defined) for this hop. Forwarded only when
   * {@link OtelConfig.forwardBaggage} is enabled; replaced entirely per hop (not merged).
   */
  baggage?: Readonly<Record<string, string>>
}>

/**
 * Options for {@link combineCrossLayerProps} and {@link createCrossLayerProps}.
 */
export type CombineCrossLayerPropsOptions = Readonly<{
  /**
   * When true, incoming {@link CrossLayerProps.logging.otel} replaces the base
   * otel slice entirely (not merged key-by-key).
   */
  forwardBaggage?: boolean
}>

/**
 * Common props that can be passed between layers
 * @interface
 */
export type CrossLayerProps<T extends object = object> = Readonly<{
  /**
   * Optional logging context to propagate through layer calls.
   */
  logging?: {
    /**
     * A stack of {@link LogId} objects carrying trace context across layer boundaries.
     */
    ids?: readonly LogId[]
    /**
     * Options for the immediate next layer hop only; stripped when the framework
     * builds props for inner calls via {@link createCrossLayerProps}.
     */
    overrides?: CrossLayerLoggingOverrides
    /**
     * OTel baggage and related props; see {@link OtelConfig.forwardBaggage}.
     */
    otel?: CrossLayerLoggingOtel
  }
}> &
  T

/**
 * A very useful way to describe all layered functions, so that crossLayer
 * props can be passed through a system.
 * @example
 * ```typescript
 * type MyService = Readonly<{
 *   myFunc: LayerFunction<(myArg: string) => Promise<string>>
 * }>
 * ```
 * This creates an object...
 *
 * @example
 * ```typescript
 * {
 *   myFunc: (myArg: strinng, crossLayerProps) => Promise<string>
 * }
 * ```
 */
export type LayerFunction<T extends (...args: any[]) => any> = T extends (
  ...args: infer Args
) => infer ReturnType
  ? (...args: [...Args, crossLayerProps?: CrossLayerProps]) => ReturnType
  : never

/**
 * A function argument that types inputs and outputs.
 */
export type TypedFunction<T, A extends Array<any>> = (...args: A) => T

/**
 * A function that is wrapped with logging calls.
 */
export type LogWrapSync<T, A extends Array<any>> = (
  functionLogger: FunctionLogger,
  ...args: A
) => T

/**
 * A function argument that types inputs and outputs and is a promise.
 */
export type TypedFunctionAsync<T, A extends Array<any>> = (
  ...args: A
) => Promise<T>

/**
 * An Async function that is wrapped with logging functions.
 */
export type LogWrapAsync<T, A extends Array<any>> = (
  functionLogger: FunctionLogger,
  ...args: A
) => Promise<T>

/**
 * Optional settings for {@link FunctionLogger.wrap}.
 */
export type FunctionLogWrapOptions = Readonly<{
  /** Values included in the Executing log payload as `args` when not omitted. */
  args?: readonly unknown[]
  /** Merged into the per-invocation function logger (same as layer {@link CrossLayerProps}). */
  crossLayerProps?: CrossLayerProps
  /** Optional logging policy applied to this wrapped step or function call. */
  logging?: FunctionLoggingOptions
}>

/**
 * Function-call scope logger: layer-style {@link FunctionLogger.wrap}, nested scopes, and all {@link Logger} methods.
 */
export type FunctionLogger = Logger &
  Readonly<{
    /**
     * Deprecated alias for {@link FunctionLogger.wrapStep}.
     */
    wrap: <T>(
      fn: () => T | Promise<T>,
      options?: FunctionLogWrapOptions
    ) => T | Promise<T>
    /**
     * Runs `fn` with layer-style Executing/Executed logging using this logger's current scope.
     * If a name is provided, the step runs under a child inner-logger scope without creating
     * a new `functionCallId`.
     */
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
    /**
     * Wraps a helper call as its own function scope, creates a new `functionCallId`,
     * and passes the created {@link FunctionLogger} as the first argument to `fn`.
     */
    wrapFunctionCall: <T>(
      functionName: string,
      fn: (
        functionLogger: FunctionLogger,
        ...args: readonly unknown[]
      ) => T | Promise<T>,
      options?: FunctionLogWrapOptions
    ) => T | Promise<T>
    /**
     * Nested function scope under this logger's path (new `functionCallId`).
     * This is mainly useful when you want to pass a named function logger to another helper.
     */
    getFunctionLogger: (
      name: string,
      crossLayerProps?: CrossLayerProps
    ) => FunctionLogger
  }>

/**
 * A logger for a layer. (Services/Features/etc)
 * Already has the domain's name appended to the logging data as well as the runtimeId.
 * @interface
 */
export type LayerLogger = Logger &
  Readonly<{
    /**
     * A generic function for wrapping logs. Not generally intended to be used
     * by users, but used internally.
     * @param functionName - The name of the function
     * @param func - The function itself
     */
    _logWrap: <T, A extends Array<any>>(
      functionName: string,
      func: LogWrapAsync<T, A> | LogWrapSync<T, A>,
      additionalData?: Record<string, any>,
      loggingOptions?: FunctionLoggingOptions
    ) => (...a: A) => Promise<T> | T
    /**
     * Creates a logging wrap around a function. This should be used on asynchronous functions.
     * Executes the function when called but will create a start and end message.
     * The first argument is the logger, followed by the normal arguments.
     * Should automatically handle error logging as well.
     * NOTE: This function automatically handles crossLayerProps, assuming its the final argument in the function call.
     * @param functionName - The name of the function
     * @param func - The function itself
     */
    _logWrapAsync: <T, A extends Array<any>>(
      functionName: string,
      func: LogWrapAsync<T, A>,
      additionalData?: Record<string, any>,
      loggingOptions?: FunctionLoggingOptions
    ) => (...a: A) => Promise<T>
    /**
     * Creates a logging wrap around a synchronous function. This should be used on synchronous functions.
     * Executes the function when called but will create a start and end message.
     * The first argument is the logger, followed by the normal arguments.
     * Should automatically handle error logging as well.
     * NOTE: This function automatically handles crossLayerProps, assuming its the final argument in the function call.
     * @param functionName - The name of the function
     * @param func - The function itself
     */
    _logWrapSync: <T, A extends Array<any>>(
      functionName: string,
      func: LogWrapSync<T, A>,
      additionalData?: Record<string, any>,
      loggingOptions?: FunctionLoggingOptions
    ) => (...a: A) => T
    /**
     * The primary recommended way to log within a function. Creates a child logger scope,
     * makes sure the ids are passed along, and supports nested wrapping helpers.
     * @param name - The child scope name
     * @param crossLayerProps - Any additional crossLayerProps.
     */
    getInnerLogger: (
      name: string,
      crossLayerProps?: CrossLayerProps
    ) => FunctionLogger
  }>

/**
 * A logger scoped to a domain. Provides access to layer-level loggers for each layer within the domain.
 * @interface
 */
export type DomainLogger = Logger &
  Readonly<{
    /**
     * Creates a {@link LayerLogger} scoped to a specific layer within the domain.
     * @param layerName - The name of the layer (e.g. services, features).
     * @param crossLayerProps - Optional cross-layer props used to propagate logging context.
     */
    getLayerLogger: (
      layerName: CommonLayerName | string,
      crossLayerProps?: CrossLayerProps
    ) => LayerLogger
  }>

/**
 * @deprecated Use {@link DomainLogger} instead.
 */
export type AppLogger = DomainLogger

type GetDomainLogger = (domainName: string) => DomainLogger

/**
 * Standard names for common layers within a domain.
 */
export enum CommonLayerName {
  models = 'models',
  services = 'services',
  features = 'features',
  entries = 'entries',
}

/**
 * Options for a specific instance of logging.
 */
export type LogInstanceOptions = Readonly<{
  ignoreSizeLimit?: boolean
}>

/**
 * A wrapper around an object that needs to be explicitly initialized before use.
 * @interface
 */
export type RequiresInitialization<T> = Readonly<{
  /**
   * Returns whether the instance has been initialized yet.
   */
  isInitialized: () => boolean
  /**
   * Returns the initialized instance. Throws if not yet initialized.
   */
  getInstance: () => T
  /**
   * Performs initialization. Must be called before {@link RequiresInitialization.getInstance}.
   */
  initialize: () => Promise<void>
}>

/**
 * A log object
 * @interface
 */
export type Logger = Readonly<{
  /**
   * Trace statement
   * @param message - The logs message
   * @param dataOrError - An object of data, or an object with errors.
   */
  trace: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  /**
   * Debug statement
   * @param msg
   */
  debug: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  /**
   * An info statement
   * @param msg
   */
  info: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  /**
   * Warning statement
   * @param msg
   */
  warn: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  /**
   * An error statement.
   * @param msg
   */
  error: (
    message: string,
    dataOrError?: Record<string, JsonAble | object> | ErrorObject,
    options?: LogInstanceOptions
  ) => MaybePromise<void>
  /**
   * Embeds data, so that subsequent log messages (and loggers), can log that data without having to know details about it.
   * @param data
   */
  applyData: (data: Record<string, JsonAble>) => Logger
  /**
   * Creates a logger by adding an id to the id stack.
   */
  getIdLogger: (name: string, logIdorKey: LogId | string, id?: string) => Logger
  /**
   * Gets a sub logger.
   * @param name - The name of the sub logger.
   */
  getSubLogger: (name: string) => Logger
  /**
   * Gets all ids associated with this logger. Useful for passing on.
   */
  getIds: () => readonly LogId[]
}>

/**
 * A top-level logger that can vend domain-scoped {@link DomainLogger} instances.
 * This is the logger returned by {@link RootLogger.getLogger}.
 * @interface
 */
export type HighLevelLogger = Logger &
  Readonly<{
    /**
     * Creates a {@link DomainLogger} scoped to a specific domain.
     * @param domainName - The name of the domain.
     */
    getDomainLogger: GetDomainLogger
    /**
     * Creates a {@link DomainLogger} scoped to a specific domain.
     * @param domainName - The name of the domain.
     * @deprecated Use {@link HighLevelLogger.getDomainLogger} instead.
     */
    getAppLogger: GetDomainLogger
  }>

/**
 * A base level log object, that creates a logger
 * @interface
 */
export type RootLogger<TConfig extends Config = Config> = Readonly<{
  /**
   * Gets a logger object wrapping the components.
   * @param context - Context used for configuring a logger.
   * @param props - Any additional logging information to include with the logger.
   */
  getLogger: (
    context: CommonContext<TConfig>,
    props?: { ids?: readonly LogId[]; data?: Record<string, any> }
  ) => HighLevelLogger
}>

/**
 * A log id object.
 * @interface
 */
export type LogId = Readonly<Record<string, string>>

/**
 * A fully fleshed out log message.
 * @interface
 */
export type LogMessage<
  T extends Record<string, JsonAble> = Record<string, JsonAble>,
> = Readonly<{
  /**
   * The unique id for this log message. Every log message has a unique id.
   */
  id: string
  /**
   * The name of the logger. This is assembled from nested names joined with ':'.
   */
  logger: string
  /**
   * The environment this log was produced in.
   */
  environment: string
  /**
   * The system that produced this log.
   */
  systemName: string
  /**
   * A stack of ids that get added on and removed. Useful for tracing
   * throughout a system. The first ones, are the oldest, and the last ones are the newest.
   */
  ids?: readonly LogId[]
  /**
   * The log level
   */
  logLevel: LogLevelNames
  /**
   * The datetime of the message
   */
  datetime: Date
  /**
   * The log's message
   */
  message: string
}> &
  Partial<ErrorObject> &
  T

/**
 * A base functionfunction that can handle a log message.
 */
export type LogFunction = (logMessage: LogMessage) => void | Promise<void>

/**
 * A method that can do logging once given a context.
 */
export type LogMethod<TConfig extends Config = Config> = (
  context: CommonContext<TConfig>
) => LogFunction

/**
 * Core Namespaces.
 */
export enum CoreNamespace {
  root = '@node-in-layers/core',
  globals = '@node-in-layers/core/globals',
  layers = '@node-in-layers/core/layers',
  models = '@node-in-layers/core/models',
  otel = '@node-in-layers/core/otel',
}

/**
 * A generic layer
 */
export type GenericLayer = Record<string, any>

/**
 * A helpful function that can creates a PrimaryKeyProperty that operates in a standard way. This uses the CoreConfig to get the primary key property type and generator.
 * The functionality of this can be greatly overrided by creating a custom PrimaryKeyGenerator.
 */
export type PrimaryKeyPropertyGetter = <
  T extends PrimaryKeyType = PrimaryKeyType,
>(
  domain: string,
  modelPluralName: string,
  config?: DatabaseKeyPropertyConfig<T>
) => ReturnType<typeof PrimaryKeyProperty<T>>

/**
 * A helper function type that creates a {@link ForeignKeyProperty} for a model,
 * using the system configuration to determine the appropriate data type and primary key generator.
 */
export type ForeignKeyPropertyGetter = <
  T extends PrimaryKeyType = PrimaryKeyType,
>(
  /**
   * The domain of the model.
   */
  domain: string,
  /**
   * The plural name of the model.
   */
  modelPluralName: string,
  /**
   * The model to use as the foreign key.
   */
  foreignKeyModel: MaybeFunction<ModelType<any>>,
  /**
   * The config for the foreign key property.
   */
  config?: Omit<DatabaseKeyPropertyConfig<T>, 'auto' | 'primaryKeyGenerator'>
) => ReturnType<typeof ForeignKeyProperty<T, DataDescription>>

/**
 * Props that go into a model constructor.
 * @interface
 */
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

/**
 * Custom model properties. getModel is provided by the framework.
 * @interface
 */
export type PartialModelProps<
  TModelOverrides extends object = object,
  TModelInstanceOverrides extends object = object,
> = Readonly<{
  Model: ModelFactory<TModelOverrides, TModelOverrides>
  fetcher: ModelInstanceFetcher<TModelOverrides, TModelInstanceOverrides>
}>

/**
 * A function that can get model props from a services context.
 * The last argument may be CrossLayerProps (same convention as LayerFunction).
 */
export type GetModelPropsFunc = (
  context: ServicesContext,
  ...args: any[]
) => PartialModelProps

/**
 * Services for the layer domain
 */
export type LayerServices = Readonly<{
  /**
   * The standard default function for getting model props
   */
  getModelProps: (context: ServicesContext) => ModelProps
  /**
   * Loads a layer.
   * @param domain
   * @param layer
   * @param existingLayers
   */
  loadLayer: (
    domain: Domain,
    layer: string,
    existingLayers: LayerContext
  ) => MaybePromise<GenericLayer | undefined>
}>

/**
 * The services layer for the core layers domain
 * @interface
 */
export type LayerServicesLayer = {
  /**
   * A logger for this service.
   */
  log: LayerLogger
  /**
   * Services
   */
  services: {
    [CoreNamespace.layers]: LayerServices
  }
}

/**
 * Describes a layer in the system's layer order. A string names a single layer;
 * an array of strings defines a composite layer made up of multiple sub-layers loaded together.
 */
export type LayerDescription = string | readonly string[]

/**
 * String model name, to either service name, or namespace, db key, and optional additional args.
 */
type ModelToModelFactoryNamespace = Record<
  string,
  string | [string, string] | [string, string, any[]]
>

/**
 * String namespace to namespace factory.
 */
type NamespaceToFactory = Record<string, ModelToModelFactoryNamespace>

/**
 * OTLP or other exporter endpoint options for OpenTelemetry.
 */
export type OtelExporterConfig = Readonly<{
  endpoint?: string
  headers?: Record<string, string>
}>

/**
 * Per-signal (trace / logs / metrics) options for OpenTelemetry.
 */
export type OtelSignalConfig = Readonly<{
  enabled?: boolean
  exporter?: OtelExporterConfig
}>

/**
 * OpenTelemetry configuration. When absent, setupOtel() is a no-op. Enable per signal via trace/logs/metrics .enabled.
 */
export type OtelConfig = Readonly<{
  /** Service name sent to OTel (e.g. systemName or domain name). */
  serviceName?: string
  /** Version for the OTel resource (optional). */
  version?: string
  trace?: OtelSignalConfig
  logs?: OtelSignalConfig
  metrics?: OtelSignalConfig
  /** Shared exporter defaults (overridden by per-signal exporter). */
  exporter?: OtelExporterConfig
  /**
   * When true, {@link CrossLayerProps.logging.otel} (including baggage) is forwarded
   * on layer hops and replaced entirely from the incoming hop (not key-merged).
   */
  forwardBaggage?: boolean
}>

/**
 * Recursive config map for `logging.ignoreLayerFunctions`.
 * Supports flat dot-delimited keys or nested objects at domain, layer, function, or model-CRUD granularity.
 */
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

/**
 * Logging configuration for the system dispose phase.
 */
export type DisposeLoggingConfig = Readonly<{
  /**
   * Log level for dispose lifecycle messages (start/complete). Defaults to `LogLevelNames.debug`.
   */
  logLevel?: LogLevelNames
  /**
   * Log level for dispose failure messages. Defaults to `LogLevelNames.error`.
   */
  errorLogLevel?: LogLevelNames
}>

/**
 * The core configurations
 * @interface
 */
export type CoreConfig = Readonly<{
  /**
   * Options for logging.
   */
  logging: {
    /**
     * The log level to log at. Anything below this level, and it'll be ignored.
     */
    logLevel: LogLevelNames
    /**
     * The format of log messages. If multiple are included, then multiple logging approaches will be used.
     */
    logFormat: XOR<LogFormat, ReadonlyArray<LogFormat>>
    /**
     * The maximum number of characters a log can be. NOTE: This is the count of any optional data properties,
     * and does NOT include any core fields. Defaults to 50,000
     */
    maxLogSizeInCharacters?: number
    /**
     * When logFormat is tcp, these options are used to configure AXIOS.
     */
    tcpLoggingOptions?: Readonly<{
      /**
       * The url to log to.
       */
      url: string
      /**
       * Any headers that are needed, such api keys.
       */
      headers?: Record<string, string | object>
    }>
    /**
     * A custom RootLogger that replaces the default one.
     */
    customLogger?: RootLogger
    /**
     * If using a function wrap with a LayerLogger, what LogLevel
     * should it be at?
     * Default: feature=info, services=trace everything else is debug
     */
    getFunctionWrapLogLevel?: (
      layerName: string,
      functionName?: string
    ) => LogLevelNames
    /**
     * Optional structure for NOT wrapping log messages around a layer's functions.
     * Supports flat dot-delimited keys or nested objects at domain, layer, function, or model-CRUD granularity:
     * - Domain-level: `{ myDomain: true }`
     * - Layer-level: `{ 'myDomain.services': true }` or `{ myDomain: { services: true } }`
     * - Function-level: `{ 'myDomain.services.myFunc': true }`, `{ 'myDomain.*.myFunc': true }`, or `{ myDomain: { services: { myFunc: true } } }`
     * - Model CRUD-level: `{ 'myDomain.services.MyModel': true }`, `{ 'myDomain.*.MyModel': true }`, `{ 'myDomain.services.MyModel.create': true }`, or `{ myDomain: { services: { MyModel: { create: true } } } }`
     *
     * Note: The domain segment must match the domain's exported `name` exactly (e.g. `'@node-in-layers/rest-api/express'`).
     *
     * @example
     * ```javascript
     * {
     *   ignoreLayerFunctions: {
     *     '@node-in-layers/rest-api/express': {
     *       // Ignore ALL of the express layer
     *       express: true,
     *
     *       // Ignore specific functions in the features layer (other functions still log)
     *       features: {
     *         modelCrudsRouter: true,
     *         modelCrudsController: true,
     *       }
     *     },
     *     // Ignore an entire domain (all layers)
     *     'noisyDomain': true,
     *     // Ignore an entire layer using flat key syntax
     *     'myDomain.services': true,
     *     // Ignore a single function using flat key syntax
     *     'myDomain.features.myFunc': true,
     *   }
     * }
     * ```
     */
    ignoreLayerFunctions?: IgnoreLayerFunctionsConfig
    /**
     * OpenTelemetry configuration. When present, the otel domain can set up providers per signal (trace/logs/metrics). Enable per signal via .trace.enabled, .logs.enabled, .metrics.enabled.
     */
    otel?: OtelConfig
    /**
     * Optional logging configuration for the system dispose phase.
     */
    dispose?: DisposeLoggingConfig
  }
  /**
   * The layers to be loaded, in their order.
   * Can be either string names for regular layers, or an array of strings, for a composite layer with multiple sub-layers.
   */
  layerOrder: readonly LayerDescription[]
  /**
   * Already loaded domains.
   * Most often take the form of doing require/imports directly in the config.
   */
  domains?: readonly Domain[]
  /**
   * Already loaded domains.
   * @deprecated Use {@link CoreConfig.domains} instead.
   */
  apps?: readonly Domain[]
  /**
   * Optional: The namespace to the domain.services that has a "getModelProps()" function used for loading models
   */
  modelFactory?: string
  /**
   * Optional: When true, wrappers are built around models to bubble up CRUDS interfaces for models through services and features.
   */
  modelCruds?: boolean
  /**
   * Optional: A custom factory function (or array of specific overrides) to create model CRUDS wrappers.
   * Allows injecting policy engines or other logic into the CRUDS layer.
   */
  modelCrudsFactory?: ModelCrudsFactory | readonly ModelCrudsFactoryOverride[]
  /**
   * Optional: When true, model CRUDS functions will not be automatically wrapped with logging.
   * However, if false, the normal ignoreLayerFunctions approaches still apply.
   */
  noModelLogWrap?: boolean
  /**
   * Optional: Provides granular getModelProps() for specific models.
   */
  customModelFactory?: NamespaceToFactory
  /**
   * Optional: The primary key property type to use for models. Defaults to UniqueId (UUID).
   * This can/should be used to control the data type of primary keys throughout an entire system.
   * It is flexible to support changing this data type and supporting integer (SQL) in one config and uuid (NoSQL) in another.
   */
  modelIdPropertyType?: PrimaryKeyPropertyType
  /**
   * Optional: A custom primary key generator function to use for models. If the property type is UniqueId (default) then this will produce random UUID. If the property type is a number, a random number will be generated.
   * If using a SQL-like database that uses numbers, its HIGHLY recommended to get a number from the database itself.
   */
  primaryKeyGenerator?: PrimaryKeyGenerator
  /**
   * Advanced Optional: If you need to set different primary key property types depending on the model. This is useful for when you have multiple databases that need different primary keys.
   * If the model is NOT located in this record, then the modelIdPropertyType will be used.
   * This format is:
   * 'domain/PluralModelName' => PrimaryKeyPropertyType
   */
  modelNameToIdPropertyType?: Record<string, PrimaryKeyPropertyType>
  /**
   * Advanced Optional: If you need to set different primary key generators depending on the model. This is useful for when you have multiple databases that need different primary keys.
   * If the model is NOT located in this record, then the primaryKeyGenerator will be used.
   * This format is:
   * 'domain/PluralModelName' => PrimaryKeyGenerator
   */
  modelNameToPrimaryKeyGenerator?: Record<string, PrimaryKeyGenerator>
}>

/**
 * A basic config object
 * @interface
 */
export type Config = Readonly<{
  /**
   * The systems name
   */
  systemName: string
  /**
   * The environment
   */
  environment: string
  /**
   * Core level configurations
   */
  [CoreNamespace.root]: CoreConfig
}>

type IntersectAll<T extends readonly unknown[]> = T extends readonly [
  infer Head,
  ...infer Tail,
]
  ? Head & IntersectAll<Tail>
  : unknown

/**
 * Compose core {@link Config} with domain config slices.
 * Pass a tuple of slice types so systems with many domains are not capped.
 *
 * @example
 * ```typescript
 * type SystemConfig = ConfigWith<[BillingConfig, DataConfig]>
 * ```
 */
export type ConfigWith<TSlices extends readonly object[] = []> = Config &
  IntersectAll<TSlices>

/**
 * Lifecycle state of a loaded Node In Layers system.
 */
export enum SystemLifecycleState {
  Active = 'active',
  Disposing = 'disposing',
  Disposed = 'disposed',
}

/**
 * A cleanup function returned by a layer's `create()` factory.
 * Invoked by the system loader during `system.dispose()` and never exposed to consuming layers.
 */
export type DisposeFunction = () => MaybePromise<void>

/**
 * A layer instance returned by `create()`, optionally including a `dispose` cleanup function.
 */
export type DisposableLayer<TLayer extends object = object> = TLayer &
  Readonly<{
    dispose?: DisposeFunction
  }>

/**
 * A generic layer within a domain
 * @interface
 */
export type DomainLayer<
  TConfig extends Config = Config,
  TContext extends object = object,
  TLayer extends object = object,
> = Readonly<{
  /**
   * Creates the layer.
   * @param context
   */
  create: (
    context: LayerContext<TConfig, TContext>
  ) => MaybePromise<DisposableLayer<TLayer>>
}>

/**
 * @deprecated Use {@link DomainLayer} instead.
 */
export type AppLayer<
  TConfig extends Config = Config,
  TContext extends object = object,
  TLayer extends object = object,
> = DomainLayer<TConfig, TContext, TLayer>

/**
 * The base level context that everything recieves.
 * @interface
 */
export type CommonContext<TConfig extends Config = Config> = Readonly<{
  /**
   * The configuration file.
   */
  config: TConfig
  /**
   * A root logger.
   */
  rootLogger: RootLogger
  /**
   * Constants.
   */
  constants: {
    /**
     * The environment
     */
    environment: string
    /**
     * The working directory.
     */
    workingDirectory: string
    /**
     * A uuid that represents the runtime.
     */
    runtimeId: string
  }
}>

/**
 * The context for a layer. Extends {@link CommonContext} with a layer-scoped {@link LayerLogger}.
 * @interface
 */
export type LayerContext<
  TConfig extends Config = Config,
  TContext extends object = object,
> = CommonContext<TConfig> &
  TContext & {
    /**
     * The logger for this layer
     */
    log: LayerLogger
  }

/**
 * A context for layers that consume services. (Services and features generally)
 * @interface
 */
export type ServicesContext<
  TConfig extends Config = Config,
  TServices extends object = object,
  TContext extends object = object,
> = LayerContext<
  TConfig,
  {
    /**
     * A models object that has namespace to an object that has "getModels()"
     */
    models: Record<
      string,
      {
        /**
         * Gets the models for this given namespace.
         */
        getModels: <TModelType extends ModelType<any>>() => Record<
          string,
          TModelType
        >
      }
    >
    /**
     * A services object.
     */
    services: TServices & {
      /**
       * Advanced: This function will give you any initialized services object, AFTER loadSystem has been called.
       * This is useful for situations where you need a service to be able to be configurable and access a domain AFTER this specific one has been loaded.
       * @param domain The domain name.
       * @returns The services object for the given domain
       */
      getServices: <TService extends Record<string, any>>(
        domain: string
      ) => TService | undefined
    }
  } & TContext
>

type GlobalsLayer<
  TConfig extends Config = Config,
  TGlobals extends object = object,
> = Readonly<{
  create: (context: CommonContext<TConfig>) => Promise<TGlobals>
}>

/**
 * A context for layers that consume features. (Features and entries generally)
 * @interface
 */
export type FeaturesContext<
  TConfig extends Config = Config,
  TServices extends object = object,
  TFeatures extends object = object,
  TGlobals extends object = object,
> = LayerContext<
  TConfig,
  {
    /**
     * Services
     */
    services: TServices & {
      /**
       * Advanced: This function will give you any initialized services object, AFTER loadSystem has been called.
       * This is useful for situations where you need a service to be able to be configurable and access a domain AFTER this specific one has been loaded.
       * This MUST be used only within a function within the layer because at load time, it will be undefined.
       * @param domain The domain name.
       * @returns The services object for the given domain
       */
      getServices: <TService extends Record<string, any>>(
        domain: string
      ) => TService | undefined
    }
    /**
     * Features
     */
    features: TFeatures & {
      /**
       * Advanced: This function will give you any initialized features object, AFTER loadSystem has been called.
       * This is useful for situations where you need a feature to be able to be configurable and access a domain AFTER this specific one has been loaded.
       * This MUST be used only within a function within the layer because at load time, it will be undefined.
       * @param domain The domain name.
       * @returns The features object for the given domain
       */
      getFeatures: <TFeature extends Record<string, any>>(
        domain: string
      ) => TFeature | undefined
    }
  } & TGlobals
>

/**
 * Describes a complete loaded system, including config, constants, services, and features.
 * @interface
 */
export type System<
  TConfig extends Config = Config,
  TServices extends object = object,
  TFeatures extends object = object,
> = CommonContext<TConfig> & {
  /**
   * All initialized services, keyed by namespace.
   */
  services: TServices
  /**
   * All initialized features, keyed by namespace.
   */
  features: TFeatures
  /**
   * Disposes all loaded layers in inverse order (reverse layers outer, reverse domains inner).
   * Once disposed, any subsequent call to system functions will throw.
   */
  dispose: () => Promise<void>
}

type Without<T, U> = { [P in Exclude<keyof T, keyof U>]?: never }

export type XOR<T, U> = T | U extends object
  ? (Without<T, U> & U) | (Without<U, T> & T)
  : T | U

/**
 * A standardized response. Either the normal result, or an error object.
 */
export type Response<R> = XOR<R, ErrorObject>

/**
 * Exclusive version of {@link MaybePromise}: exactly one of `Promise<T>` or `T` (never both simultaneously).
 */
export type TrueMaybePromise<T> = XOR<Promise<T>, T>

/**
 * Helper type to determine the correct return type
 * Response<T> for non-void; void stays void. Supports sync/async via MaybePromise.
 */
export type NilFunctionReturn<TOutput> = [TOutput] extends [void]
  ? Promise<void>
  : Promise<Response<TOutput>>

/**
 * A node in layer function. This standardized function takes all its arguments via a props object, and then it takes an optional
 * CrossLayerProps for between layer communications.
 */
export type NilFunction<
  TProps extends JsonObj,
  TOutput extends XOR<JsonObj, void>,
> = (
  props: TProps,
  crossLayerProps?: CrossLayerProps
) => NilFunctionReturn<TOutput>

/**
 * A synchronous variant of {@link NilFunction}. Takes a props object and optional
 * {@link CrossLayerProps}, and returns either a {@link Response} or void.
 */
export type SyncNilFunction<
  TProps extends JsonObj,
  TOutput extends XOR<JsonObj, void>,
> = (
  props: TProps,
  crossLayerProps?: CrossLayerProps
) => XOR<Response<TOutput>, void>

/**
 * A node in layer function that has been annotated with a schema.
 * @interface
 */
export type NilAnnotatedFunction<
  TProps extends JsonObj,
  TOutput extends XOR<JsonObj, void>,
> = NilFunction<TProps, TOutput> &
  Readonly<{
    /**
     * The name of the function.
     */
    functionName: string
    /**
     * The domain the function is within.
     */
    domain: string
    /**
     * A Zod schema that describes the function
     */
    schema: z.ZodFunction<
      z.ZodTuple<[ZodType<TProps>, ZodType<CrossLayerProps | undefined>]>,
      ZodType<NilFunctionReturn<TOutput>>
    >
    /**
     * Optional wireup-time logging policy attached to this annotated function.
     */
    loggingOptions?: FunctionLoggingOptions<
      [props: TProps],
      [TOutput] extends [void] ? void : Response<TOutput>
    >
  }>

/**
 * The arguments to an Annotated Function
 * @interface
 */
export type AnnotatedFunctionProps<
  TProps extends JsonObj,
  TOutput extends XOR<JsonObj, void>,
> = {
  /**
   * The name of the function.
   */
  functionName: string
  /**
   * The domain the function is within.
   */
  domain: string
  /**
   * An optional description that explains how to use the function and what it does.
   */
  description?: string
  /**
   * The input arguments for the function.
   */
  args: ZodType<TProps>
  /**
   * The returns (if not a void)
   */
  returns?: ZodType<TOutput extends void ? never : TOutput>
  /**
   * Optional wireup-time logging policy for this function.
   */
  logging?: FunctionLoggingOptions<
    [props: TProps],
    [TOutput] extends [void] ? void : Response<TOutput>
  >
}

/**
 * Zod Schema for CrossLayerProps
 * @see https://monolithst.github.io/functional-models/modules/index.types.html#crosslayerprops
 */
export const crossLayerPropsSchema = z
  .object({
    logging: z
      .object({
        ids: z
          .array(
            z
              .record(z.string(), z.string())
              .describe(
                'Each of these are individual objects, that have a key:id pair. Example: "ids": [{"myId":"123"},{"anotherId":"456"}]'
              )
          )
          .optional(),
        overrides: z
          .object({
            ignore: z
              .boolean()
              .optional()
              .describe(
                'When true, suppresses layer Executing/Executed wrap logs and OTel wrap payload events for this hop.'
              ),
            omitData: z
              .boolean()
              .optional()
              .describe(
                'When true, layer wrap logs for this hop omit args and result payloads.'
              ),
            omitArgs: z
              .boolean()
              .optional()
              .describe(
                'When true, layer Executing wrap log for this hop omits args.'
              ),
            omitResponse: z
              .boolean()
              .optional()
              .describe(
                'When true, layer Executed wrap log for this hop omits result.'
              ),
            includeArgs: z
              .array(z.string())
              .optional()
              .describe(
                'Opt-in allowlist of dot-path keys to include in Executing wrap log args.'
              ),
            includeResponse: z
              .array(z.string())
              .optional()
              .describe(
                'Opt-in allowlist of dot-path keys to include in Executed wrap log result.'
              ),
          })
          .loose()
          .optional(),
      })
      .loose()
      .optional(),
  })
  .loose()
  .describe(
    'CrossLayerProps is an optional argument you can send with NIL MCP tool calls to enable end-to-end tracing across layers (features/services) and across multiple tool invocations. It carries correlation ids that the system logs at each hop so you can stitch together a full execution story.'
  )

/**
 * Zod Schema for a JsonAble object.
 * @see https://monolithst.github.io/functional-models/modules/index.types.html#jsonable
 */
export const jsonAbleSchema = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.undefined(),
    z.array(jsonAbleSchema),
    z.record(z.string(), jsonAbleSchema),
  ])
) as unknown as z.ZodType<JsonAble>

/**
 * Zod Schema for a JsonObj object.
 * @see https://monolithst.github.io/functional-models/modules/index.types.html#jsonobj
 */
export const jsonObjSchema: z.ZodType<JsonObj> = z.record(
  z.string(),
  jsonAbleSchema
)

export type Maybe<T> = Readonly<{
  instance: () => T | undefined
  hasValue: () => boolean
}>

export type State<T> = Readonly<{
  get: () => Maybe<T>
  set: (value: T) => void
}>

/**
 * A LIFO stack with a protected internal array.
 */
export type Stack<T> = Readonly<{
  /**
   * Pushes an item onto the top of the stack.
   */
  put: (value: T) => void
  /**
   * Removes and returns the top item of the stack, or `undefined` if empty.
   */
  pop: () => T | undefined
  /**
   * Returns the top item of the stack without removing it, or `undefined` if empty.
   */
  peek: () => T | undefined
  /**
   * Returns the current number of items in the stack.
   */
  length: () => number
  /**
   * Returns whether the stack has no items.
   */
  isEmpty: () => boolean
  /**
   * Removes all items from the stack.
   */
  clear: () => void
}>
