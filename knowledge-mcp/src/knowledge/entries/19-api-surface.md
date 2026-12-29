```typescript
// From index.ts
export { loadSystem } from './entries.js'
export * from './types.js'

export type ConfigWith<TSlices extends readonly object[] = []>
export type DomainConfig = Readonly<{ schema: ZodType }>
export * from './libs.js'
export * from './utils.js'
export * from './globals/logging.js'
export * from './globals/libs.js'
export * from './models/libs.js'
export * from './otel/libs.js'

// --- Main Function ---
// entries.ts
const loadSystem: <TConfig extends Config = Config>(args: {
  environment: string
  config?: TConfig
}) => Promise<{
  services: Record<string, any>
  features: Record<string, any>
  dispose: () => Promise<void>
}>

// --- Error objects and annotated functions (libs.ts) ---
const createErrorObject: (
  code: string,
  message: string,
  error?: unknown
) => ErrorObject

const isErrorObject: (value: unknown) => value is ErrorObject

const errorObjectSchema: () => z.ZodType<ErrorObject>

const annotatedFunction: <
  TProps extends JsonObj,
  TOutput extends XOR<JsonObj, void>,
  TImplementation extends XOR<
    NilFunction<TProps, TOutput>,
    SyncNilFunction<TProps, TOutput>
  > = NilFunction<TProps, TOutput>,
>(
  props: AnnotatedFunctionProps<TProps, TOutput>,
  implementation: TImplementation
) => NilAnnotatedFunction<TProps, TOutput> & TImplementation

const annotationFunctionProps: <
  TProps extends JsonObj,
  TOutput extends JsonObj | void,
>(
  args: AnnotatedFunctionProps<TProps, TOutput>
) => AnnotatedFunctionProps<TProps, TOutput>

const getModel: <T extends DataDescription, TConfig extends Config = Config>(
  context: CommonContext<TConfig>,
  domain: string,
  modelName: string
) => OrmModel<T>

// --- Cross-layer props (libs.ts) ---
const getOtelForwardBaggageFromConfig: (
  config: Config
) => CombineCrossLayerPropsOptions | undefined

const createCrossLayerProps: (
  logger: Logger,
  crossLayerProps?: CrossLayerProps,
  options?: CombineCrossLayerPropsOptions
) => CrossLayerProps

const crossLayerPropsWithLoggingOverrides: (
  overrides: CrossLayerLoggingOverrides,
  crossLayerProps?: CrossLayerProps
) => CrossLayerProps

const withLoggingOptions: <TFunc extends (...args: any[]) => any>(
  func: TFunc,
  options: FunctionLoggingOptions<
    StripTrailingCrossLayerProps<Parameters<TFunc>>,
    Awaited<ReturnType<TFunc>>
  >
) => FunctionWithLoggingOptions<TFunc>

const sanitizeLogging: <TFunc extends (...args: any[]) => any>(
  func: TFunc,
  options?: FunctionLoggingOptions<
    StripTrailingCrossLayerProps<Parameters<TFunc>>,
    ReturnType<TFunc>
  >
) => FunctionWithLoggingOptions<TFunc>

const getFunctionLoggingOptions: (
  func: unknown
) => FunctionLoggingOptions | undefined

const combineCrossLayerProps: <
  TIn1 extends CrossLayerProps,
  TIn2 extends CrossLayerProps = CrossLayerProps,
>(
  crossLayerPropsA: TIn1,
  crossLayerPropsB: TIn2,
  options?: CombineCrossLayerPropsOptions
) => TIn1 & TIn2

const getOtelBaggageFromCrossLayerProps: (
  crossLayerProps?: CrossLayerProps
) => Readonly<Record<string, string>> | undefined

const crossLayerPropsWithOtelBaggage: (
  baggage: Readonly<Record<string, string>> | undefined,
  crossLayerProps?: CrossLayerProps
) => CrossLayerProps

// --- Logging (globals/logging.ts) ---
const standardLogger: <TConfig extends Config = Config>() => RootLogger<TConfig>

const compositeLogger: <TConfig extends Config = Config>(
  logMethods: readonly LogMethod<TConfig>[]
) => RootLogger<TConfig>

const consoleLogSimple: (logMessage: LogMessage) => void
const consoleLogJson: (logMessage: LogMessage) => void
const consoleLogFull: (logMessage: LogMessage) => void
const logTcp: (
  context: CommonContext
) => (logMessage: LogMessage) => Promise<any>

// --- Logging helpers (globals/libs.ts) ---
const defaultGetFunctionWrapLogLevel: (layerName: string) => LogLevelNames
const combineLoggingProps: (
  logger: Logger,
  crossLayerProps?: CrossLayerProps
) => CrossLayerProps['logging']
const isCrossLayerLoggingProps: (
  maybe?: CrossLayerProps
) => maybe is CrossLayerProps
const capForLogging: (
  input: unknown,
  maxSize?: number,
  depth?: number
) => unknown

// --- Utils (utils.ts) ---
const wrap: <T extends Array<any>, U>(
  fn: (...args: T) => U
) => (...args: T) => U
const isPromise: <T>(obj: any) => obj is Promise<T>
const promiseWrap: <T extends Array<any>, U>(
  fn: (...args: T) => Promise<U> | U
) => (...args: T) => Promise<U>
const memoizeValueSync: <T, A extends Array<any>>(
  method: (...args: A) => T
) => (...args: A) => T
const memoizeValue: <T, A extends Array<any>>(
  method: (...args: A) => T | Promise<T>
) => (...args: A) => Promise<T>
const timeCacheAsync: <T, A extends Array<any>>(
  ttlSecondsFromNow: number,
  method: (...args: A) => Promise<T>
) => (...args: A) => Promise<T>
const requiresInitialization: <T>(
  initializer: () => Promise<T>
) => RequiresInitialization<T>
const maybe: <T>(instance: T | undefined) => Maybe<T>
const state: <T>(initialValue?: T) => State<T>
const stack: <T>(initialItems?: readonly T[]) => Stack<T>

// --- Models (models/libs.ts) ---
const getPrimaryKeyDataType: <TConfig extends Config = Config>(
  context: CommonContext<TConfig>,
  domain: string,
  name: string
) => PropertyType

// --- OpenTelemetry (otel/libs.ts) ---
const OTEL_ID_ATTRIBUTE_PREFIX: 'id_'

// OTel service types live in src/otel/types.ts and are reached through
// context.services[CoreNamespace.otel]. The core index exports only
// OTEL_ID_ATTRIBUTE_PREFIX from ./otel/libs.js.
```
