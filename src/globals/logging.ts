import merge from 'lodash/merge.js'
import flatten from 'lodash/flatten.js'
import get from 'lodash/get.js'
import omit from 'lodash/omit.js'
import safeJson from 'safe-json-value'
import axios from 'axios'
import { v4 } from 'uuid'
import { JsonAble } from 'functional-models'
import {
  createCrossLayerProps,
  getOtelForwardBaggageFromConfig,
  createErrorObject,
  isErrorObject,
  getFunctionLoggingOptions,
} from '../libs.js'
import { getLogLevelNumber } from '../internal-libs.js'
import {
  CommonContext,
  Config,
  CoreNamespace,
  ErrorObject,
  LogFormat,
  Logger,
  LogId,
  LogLevel,
  LogLevelNames,
  LayerLogger,
  LogMessage,
  LogMethod,
  RootLogger,
  CommonLayerName,
  CrossLayerLoggingOverrides,
  CrossLayerProps,
  DomainLogger,
  FunctionLoggingOptions,
  LogWrapAsync,
  LogWrapSync,
  MaybePromise,
  LogInstanceOptions,
  FunctionLogWrapOptions,
  FunctionLogger,
  XOR,
} from '../types.js'
import { memoizeValueSync } from '../utils.js'
import { createOtelLogMethod } from '../otel/internal-libs.js'
import type { OtelServices } from '../otel/types.js'
import {
  defaultGetFunctionWrapLogLevel,
  combineLoggingProps,
  capForLogging,
} from './libs.js'
import {
  extractCrossLayerProps,
  resolveEffectiveWrapLogging,
  type ResolvedWrapLogging,
} from './internal-libs.js'

const MAX_LOGGING_ATTEMPTS = 5

const _isPromise = <T>(obj: any): obj is Promise<T> => {
  return obj && obj.then
}

const _logSinkFailure = (error: unknown) => {
  const message =
    error instanceof Error
      ? `${error.message}${error.stack ? `\n${error.stack}` : ''}`
      : String(error)
  const line = `[@node-in-layers/core] Log sink failed: ${message}\n`
  // eslint-disable-next-line functional/no-try-statements
  try {
    process.stderr.write(line)
  } catch {
    // ignore — never let a broken sink take down the process
  }
}

type GetFunctionWrapLogLevel = (
  layerName: CommonLayerName | string,
  functionName?: string
) => LogLevelNames

const resolveArgsForLogging = (
  wrapPolicy: ResolvedWrapLogging,
  argsForExecuting: readonly unknown[]
) => {
  if (wrapPolicy.omitArgs) {
    return { shouldLog: false, payload: undefined }
  }
  if (wrapPolicy.filterArgs) {
    const filtered = wrapPolicy.filterArgs(argsForExecuting, _logSinkFailure)
    return { shouldLog: filtered !== undefined, payload: filtered }
  }
  return { shouldLog: true, payload: argsForExecuting }
}

const runLayerFunctionWrapBlock = <T, TConfig extends Config = Config>(
  context: CommonContext<TConfig>,
  input: Readonly<{
    layerName: CommonLayerName | string
    domain: string
    functionName: string
    funcLogger: Logger
    logLevel: LogLevelNames
    wrapPolicy: ResolvedWrapLogging
    argsForExecuting: readonly unknown[]
    execute: () => T | Promise<T>
  }>
): T | Promise<T> => {
  const {
    layerName,
    domain,
    functionName,
    funcLogger,
    logLevel,
    wrapPolicy,
    argsForExecuting,
    execute,
  } = input

  const argsResolution = resolveArgsForLogging(wrapPolicy, argsForExecuting)
  const getResponseResolution = memoizeValueSync((res: unknown) => {
    if (wrapPolicy.omitResponse) {
      return { shouldLog: false, payload: undefined }
    }
    if (wrapPolicy.filterResponse) {
      const filtered = wrapPolicy.filterResponse(res, _logSinkFailure)
      return { shouldLog: filtered !== undefined, payload: filtered }
    }
    return { shouldLog: true, payload: res }
  })

  const emitExecutedLog = (res: unknown) => {
    if (wrapPolicy.ignore) {
      return
    }
    const { shouldLog, payload } = getResponseResolution(res)
    funcLogger[logLevel](
      `Executed ${layerName} function`,
      shouldLog ? { result: payload } : {}
    )
  }

  const doWork = () => {
    if (!wrapPolicy.ignore) {
      funcLogger[logLevel](
        `Executing ${layerName} function`,
        argsResolution.shouldLog
          ? { layer: layerName, args: argsResolution.payload }
          : { layer: layerName }
      )
    }
    // eslint-disable-next-line functional/no-try-statements
    try {
      const result = execute()
      if (_isPromise(result)) {
        return result
          .then(r => {
            emitExecutedLog(r)
            return r
          })
          .catch(e => {
            funcLogger.error(
              'Function failed with an exception',
              createErrorObject(
                'INTERNAL_ERROR',
                `Layer function ${layerName}:${functionName}`,
                e
              )
            )
            throw e
          })
      }
      emitExecutedLog(result)
      return result
    } catch (e) {
      funcLogger.error(
        'Function failed with an exception',
        createErrorObject(
          'INTERNAL_ERROR',
          `Layer function ${layerName}:${functionName}`,
          e
        )
      )
      throw e
    }
  }
  const otel = get(context, `services.${CoreNamespace.otel}`) as
    | OtelServices
    | undefined
  if (otel?.runWithTraceAndMetrics) {
    return otel.runWithTraceAndMetrics(
      {
        layerName,
        domain,
        functionName,
        getIds: () => funcLogger.getIds(),
        wrapSpanEvents: {
          argsForExecuting: argsResolution.shouldLog
            ? argsResolution.payload
            : undefined,
          omitArgs: wrapPolicy.omitArgs || !argsResolution.shouldLog,
          omitResponse: wrapPolicy.omitResponse,
          recordResult: true,
          formatResult: res => {
            const { shouldLog, payload } = getResponseResolution(res)
            return shouldLog ? payload : undefined
          },
        },
      },
      doWork
    )
  }
  return doWork()
}

const createScopedLoggerCore = (
  baseLogger: Logger,
  scopeName: string,
  crossLayerProps: CrossLayerProps | undefined,
  additionalData: Record<string, any> | undefined,
  createFunctionCallId: boolean
) => {
  const scoped = createFunctionCallId
    ? baseLogger.getIdLogger(scopeName, 'functionCallId', v4())
    : baseLogger.getSubLogger(scopeName)
  const withScope = scoped.applyData({
    function: scopeName,
  })
  const withLogging = withScope.applyData(
    combineLoggingProps(withScope, crossLayerProps)
  )
  return additionalData ? withLogging.applyData(additionalData) : withLogging
}

const normalizeWrapStepArgs = <T>(
  nameOrFn: string | (() => T | Promise<T>),
  fnOrOptions?: (() => T | Promise<T>) | FunctionLogWrapOptions,
  maybeOptions?: FunctionLogWrapOptions
) => {
  if (typeof nameOrFn === 'function') {
    return {
      name: undefined,
      fn: nameOrFn,
      options: fnOrOptions as FunctionLogWrapOptions | undefined,
    }
  }
  return {
    name: nameOrFn,
    fn: fnOrOptions as () => T | Promise<T>,
    options: maybeOptions,
  }
}

const buildExtendedFunctionLogger = <TConfig extends Config = Config>(
  context: CommonContext<TConfig>,
  layerName: CommonLayerName | string,
  domain: string,
  idBranchParent: Logger,
  scopeName: string,
  templateCrossLayer: CrossLayerProps | undefined,
  templateAdditionalData: Record<string, any> | undefined,
  logLevelGetter: GetFunctionWrapLogLevel,
  createFunctionCallId = true
): FunctionLogger => {
  const templateCore = createScopedLoggerCore(
    idBranchParent,
    scopeName,
    templateCrossLayer,
    templateAdditionalData,
    createFunctionCallId
  )

  const wrapStep: FunctionLogger['wrapStep'] = <T>(
    nameOrFn: string | (() => T | Promise<T>),
    fnOrOptions?: (() => T | Promise<T>) | FunctionLogWrapOptions,
    maybeOptions?: FunctionLogWrapOptions
  ) => {
    const { name, fn, options } = normalizeWrapStepArgs(
      nameOrFn,
      fnOrOptions,
      maybeOptions
    )
    if (name) {
      const innerLogger = nestedGetInnerLogger(name, options?.crossLayerProps)
      return innerLogger.wrapStep(
        fn,
        options?.args || options?.logging
          ? {
              ...(options?.args ? { args: options.args } : {}),
              ...(options?.logging ? { logging: options.logging } : {}),
            }
          : undefined
      )
    }
    const funcLogger = options?.crossLayerProps
      ? templateCore.applyData(
          combineLoggingProps(templateCore, options.crossLayerProps)
        )
      : templateCore
    const wrapCrossLayer = options?.crossLayerProps || templateCrossLayer
    const hopOverrides = get(wrapCrossLayer, 'logging.overrides') as
      | CrossLayerLoggingOverrides
      | undefined
    const wrapPolicy = resolveEffectiveWrapLogging(
      options?.logging,
      hopOverrides
    )
    const logLevel = logLevelGetter(layerName, scopeName)
    const argsForExecuting = options?.args ?? []
    return runLayerFunctionWrapBlock(context, {
      layerName,
      domain,
      functionName: name || scopeName,
      funcLogger,
      logLevel,
      wrapPolicy,
      argsForExecuting,
      execute: fn,
    })
  }

  // eslint-disable-next-line functional/prefer-tacit
  const wrap = <T>(
    fn: () => T | Promise<T>,
    options?: FunctionLogWrapOptions
  ) => {
    return wrapStep(fn, options)
  }

  const nestedGetFunctionLogger = (
    childName: string,
    clp?: CrossLayerProps
  ) => {
    return buildExtendedFunctionLogger(
      context,
      layerName,
      domain,
      templateCore,
      childName,
      clp,
      undefined,
      logLevelGetter,
      true
    )
  }

  const nestedGetInnerLogger = (innerName: string, clp?: CrossLayerProps) => {
    return buildExtendedFunctionLogger(
      context,
      layerName,
      domain,
      templateCore,
      innerName,
      clp,
      undefined,
      logLevelGetter,
      false
    )
  }

  const wrapFunctionCall: FunctionLogger['wrapFunctionCall'] = (
    functionName,
    fn,
    options
  ) => {
    const functionLogger = nestedGetFunctionLogger(
      functionName,
      options?.crossLayerProps
    )
    const argsForExecuting = options?.args ?? []
    return functionLogger.wrapStep(
      () => fn(functionLogger, ...argsForExecuting),
      {
        args: argsForExecuting,
        ...(options?.logging ? { logging: options.logging } : {}),
      }
    )
  }

  // @ts-ignore
  return merge({}, templateCore, {
    wrap,
    wrapStep,
    wrapFunctionCall,
    getFunctionLogger: nestedGetFunctionLogger,
  })
}

const _combineIds = (id: readonly LogId[]) => {
  return id
    .map(i => {
      return Object.entries(i)
        .map(([key, value]) => {
          return `${key}:${value}`
        })
        .join(';')
    })
    .join(';')
}

/**
 * A simple LogFunction that provides datetime: message
 * @param logMessage
 */
export const consoleLogSimple = (logMessage: LogMessage) => {
  const splitted = (logMessage.logger || 'root').split(':')
  // eslint-disable-next-line functional/immutable-data
  const functionName = splitted.pop()

  const level =
    logMessage.logLevel === LogLevelNames.trace ? 'debug' : logMessage.logLevel
  // @ts-ignore
  // eslint-disable-next-line no-console
  console[level](
    `${logMessage.datetime.toISOString()}: ${functionName} ${logMessage.message}`
  )
}

/**
 * A simple LogFunction that logs more data as a single string.
 * @param logMessage
 */
export const consoleLogFull = (logMessage: LogMessage) => {
  const level =
    logMessage.logLevel === LogLevelNames.trace ? 'debug' : logMessage.logLevel
  return logMessage.ids
    ? // @ts-ignore
      // eslint-disable-next-line no-console
      console[level](
        `${logMessage.datetime.toISOString()} ${logMessage.environment} ${logMessage.logLevel} ${logMessage.id} [${logMessage.logger}] {${_combineIds(logMessage.ids)}} ${logMessage.message}`
      )
    : // eslint-disable-next-line no-console
      console[level](
        `${logMessage.datetime.toISOString()} ${logMessage.environment} ${logMessage.logLevel} [${logMessage.logger}] ${logMessage.message}`
      )
}

/**
 * A simple LogFunction that logs a message as a json object.
 * @param logMessage
 */
export const consoleLogJson = (logMessage: LogMessage) => {
  const level =
    logMessage.logLevel === LogLevelNames.trace ? 'debug' : logMessage.logLevel
  // @ts-ignore
  // eslint-disable-next-line no-console
  console[level](
    JSON.stringify(
      {
        id: logMessage.id,
        datetime: logMessage.datetime.toISOString(),
        logLevel: logMessage.logLevel,
        logger: logMessage.logger,
        message: logMessage.message,
        // Remove the ones listed above
        ...omit(logMessage, [
          'id',
          'datetime',
          'message',
          'logger',
          'logLevel',
        ]),
      },
      null
    )
  )
}

const _shouldIgnore = (
  logLevel: LogLevelNames,
  messageLogLevel: LogLevelNames
) => {
  const asInt = getLogLevelNumber(logLevel)
  if (asInt === LogLevel.SILENT) {
    return true
  }
  const asInt2 = getLogLevelNumber(messageLogLevel)
  return asInt > asInt2
}

/**
 * A LogMethod that creates a TCP call using a LogMessage object as the body.
 * tcpLoggingOptions must be set in the configuration file.
 * @param context
 */
export const logTcp = (context: CommonContext) => {
  const tcpOptions =
    context.config[CoreNamespace.root].logging.tcpLoggingOptions
  if (!tcpOptions) {
    throw new Error(`Must include tcpLoggingOptions when using a tcp logger`)
  }
  const url = tcpOptions.url
  const axiosInstance = axios.create({
    baseURL: url,
    headers: tcpOptions.headers,
  })
  return (logMessage: LogMessage) => {
    // Sometimes, logging frameworks can fail, so we should try multiple attempts.
    return [...new Array(MAX_LOGGING_ATTEMPTS)].reduce(
      async accP => {
        const acc = await accP
        if (acc) {
          return acc
        }
        return axiosInstance({
          data: logMessage,
        })
          .then(() => {
            return true
          })
          .catch(e => {
            // TODO: distinguish retryable vs permanent errors here if TCP logging needs finer control.
            console.warn('Logging error')
            console.warn(e)
            return false
          })
      },
      Promise.resolve(undefined) as Promise<any>
    )
  }
}

const _getLogMethodFromFormat = (
  logFormat: LogFormat | readonly LogFormat[]
): readonly LogMethod[] => {
  if (Array.isArray(logFormat)) {
    return flatten(
      logFormat.map(_getLogMethodFromFormat)
    ) as readonly LogMethod[]
  }
  switch (logFormat) {
    case LogFormat.custom:
      throw new Error(
        `This should never be here. customLogger should override this`
      )
    case LogFormat.json:
      return [() => consoleLogJson]
    case LogFormat.simple:
      return [() => consoleLogSimple]
    case LogFormat.full:
      return [() => consoleLogFull]
    case LogFormat.tcp:
      return [logTcp]
    case LogFormat.otel:
      return [createOtelLogMethod()]
    default:
      throw new Error(`LogFormat ${logFormat} is not supported`)
  }
}

const _layerLogger = <TConfig extends Config = Config>(
  context: CommonContext<TConfig>,
  subLogger: Logger,
  layerName: CommonLayerName | string,
  domain: string,
  crossLayerProps?: CrossLayerProps
): LayerLogger => {
  const theLogger1 = subLogger.getSubLogger(layerName).applyData({
    layer: layerName,
  })
  // we have to do this, to get the id being created
  const theLogger = theLogger1.applyData(
    combineLoggingProps(theLogger1, crossLayerProps)
  )
  const logLevelGetter: GetFunctionWrapLogLevel =
    (get(
      context,
      `config${CoreNamespace.root}.logging.getFunctionWrapLogLevel`
    ) as GetFunctionWrapLogLevel | undefined) || defaultGetFunctionWrapLogLevel

  const buildFunctionLogger = (
    functionName: string,
    crossLayerProps?: CrossLayerProps
  ) => {
    return buildExtendedFunctionLogger(
      context,
      layerName,
      domain,
      theLogger,
      functionName,
      crossLayerProps,
      undefined,
      logLevelGetter,
      true
    )
  }

  const getInnerLogger = (
    functionName: string,
    crossLayerProps?: CrossLayerProps
  ) => {
    return buildExtendedFunctionLogger(
      context,
      layerName,
      domain,
      theLogger,
      functionName,
      crossLayerProps,
      undefined,
      logLevelGetter,
      false
    )
  }

  const logWrap = <
    T,
    A extends Array<any>,
    TLogWrap extends XOR<LogWrapAsync<T, A>, LogWrapSync<T, A>>,
  >(
    domain: string,
    functionName: string,
    func: TLogWrap,
    additionalData?: Record<string, any>,
    loggingOptions?: FunctionLoggingOptions
  ) => {
    const wireupPolicy = loggingOptions ?? getFunctionLoggingOptions(func)
    return merge((...a: A) => {
      const [argsNoCrossLayer, crossLayer] = extractCrossLayerProps(a)
      const beforeFuncLogger = buildFunctionLogger(functionName, crossLayer)
      const funcLogger = additionalData
        ? beforeFuncLogger.applyData(additionalData)
        : beforeFuncLogger
      const hopOverrides = get(crossLayer, 'logging.overrides') as
        | CrossLayerLoggingOverrides
        | undefined
      const wrapPolicy = resolveEffectiveWrapLogging(wireupPolicy, hopOverrides)
      const logLevel = logLevelGetter(layerName, functionName)
      return runLayerFunctionWrapBlock(context, {
        layerName,
        functionName,
        domain,
        funcLogger,
        logLevel,
        wrapPolicy,
        argsForExecuting: argsNoCrossLayer,
        execute: () =>
          func(
            funcLogger as FunctionLogger,
            // @ts-ignore
            ...argsNoCrossLayer,
            createCrossLayerProps(
              funcLogger,
              crossLayer,
              getOtelForwardBaggageFromConfig(context.config)
            )
          ),
      })
    }, func)
  }

  // @ts-ignore
  return merge({}, theLogger, {
    getInnerLogger,
    _logWrap: <
      T,
      A extends Array<any>,
      TLogWrap extends XOR<LogWrapAsync<T, A>, LogWrapSync<T, A>>,
    >(
      functionName: string,
      func: TLogWrap,
      additionalData?: Record<string, any>,
      loggingOptions?: FunctionLoggingOptions
    ) =>
      logWrap<T, A, TLogWrap>(
        domain,
        functionName,
        func,
        additionalData,
        loggingOptions
      ),
    _logWrapAsync: <T, A extends Array<any>>(
      functionName: string,
      func: LogWrapAsync<T, A>,
      additionalData?: Record<string, any>,
      loggingOptions?: FunctionLoggingOptions
    ) => {
      return logWrap<T, A, LogWrapAsync<T, A>>(
        domain,
        functionName,
        func,
        additionalData,
        loggingOptions
      )
    },
    _logWrapSync: <T, A extends Array<any>>(
      functionName: string,
      func: LogWrapSync<T, A>,
      additionalData?: Record<string, any>,
      loggingOptions?: FunctionLoggingOptions
    ) => {
      return logWrap<T, A, LogWrapSync<T, A>>(
        domain,
        functionName,
        func,
        additionalData,
        loggingOptions
      )
    },
  })
}

const _domainLogger = <TConfig extends Config = Config>(
  context: CommonContext<TConfig>,
  subLogger: Logger,
  domainName: string
): DomainLogger => {
  const theLogger = subLogger.getSubLogger(domainName).applyData({
    domain: domainName,
  })
  return merge({}, theLogger, {
    getLayerLogger: (
      layerName: CommonLayerName | string,
      crossLayerProps?: CrossLayerProps
    ) => {
      return _layerLogger<TConfig>(
        context,
        theLogger,
        layerName,
        domainName,
        crossLayerProps
      )
    },
  })
}

/**
 * Creates a sub logger
 * @param context - The context
 * @param logMethods - The logging methods
 * @param props - Values that are passed along to each sub logger.
 */
const _subLogger = <TConfig extends Config = Config>(
  context: CommonContext<TConfig>,
  logMethods: readonly LogMethod<TConfig>[],
  props: {
    names: readonly string[]
    ids?: readonly LogId[]
    data?: Record<string, JsonAble>
  }
): Logger => {
  const theLogLevel = context.config[CoreNamespace.root].logging.logLevel
  const getLogMethods = logMethods.map(memoizeValueSync)

  const _doLog =
    (logLevel: LogLevelNames) =>
    (
      message: string,
      dataOrError?: Record<string, JsonAble | object> | ErrorObject,
      options?: LogInstanceOptions
    ): MaybePromise<void> => {
      if (_shouldIgnore(theLogLevel, logLevel)) {
        return undefined
      }
      // eslint-disable-next-line functional/no-try-statements
      try {
        const dataOrErrorObj =
          typeof dataOrError === 'object' && dataOrError instanceof Error
            ? createErrorObject('INTERNAL_ERROR', 'Unknown error', dataOrError)
            : dataOrError
        const funcs = getLogMethods.map(x => x(context))
        const isError = isErrorObject(dataOrErrorObj)
        const { value: data } = safeJson(
          merge({}, props.data, isError ? {} : dataOrErrorObj)
        )

        const maxLogChars =
          context.config[CoreNamespace.root].logging.maxLogSizeInCharacters
        const theData = options?.ignoreSizeLimit
          ? data
          : capForLogging(data, maxLogChars)
        const logMessage = {
          id: v4(),
          environment: context.constants.environment,
          systemName: context.config.systemName,
          datetime: new Date(),
          logLevel,
          message,
          ids: props.ids,
          logger: props.names.join(':'),
          ...(isError
            ? {
                error: options?.ignoreSizeLimit
                  ? dataOrErrorObj.error
                  : capForLogging(dataOrErrorObj.error as any, maxLogChars),
              }
            : {}),
          ...theData,
          ...omit(props, ['ids', 'names', 'data', 'error']),
        }
        const result = funcs.map(x => {
          // eslint-disable-next-line functional/no-try-statements
          try {
            return x(logMessage)
          } catch (e) {
            _logSinkFailure(e)
            return undefined
          }
        })
        const promises = result.filter(_isPromise).map(p =>
          Promise.resolve(p).catch(e => {
            _logSinkFailure(e)
          })
        )
        if (promises.length > 0) {
          return Promise.resolve().then(async () => {
            await Promise.all(promises)
          })
        }
        return undefined
      } catch (e) {
        _logSinkFailure(e)
        return undefined
      }
    }

  return {
    getIds: () => get(props, 'ids', [] as readonly LogId[]),
    debug: _doLog(LogLevelNames.debug),
    info: _doLog(LogLevelNames.info),
    warn: _doLog(LogLevelNames.warn),
    trace: _doLog(LogLevelNames.trace),
    error: _doLog(LogLevelNames.error),
    getSubLogger: (name: string) => {
      return _subLogger(context, logMethods, {
        names: props.names.concat(name),
        ids: props.ids,
        data: props.data,
      })
    },
    getIdLogger: (name: string, logIdOrKey: LogId | string, value?: string) => {
      const isObject = typeof logIdOrKey === 'object'
      if (!isObject) {
        if (!value) {
          throw new Error(`Need value if providing a key`)
        }
      }
      const logId = isObject ? logIdOrKey : { [logIdOrKey]: value as string }
      return _subLogger(context, logMethods, {
        names: props.names.concat(name),
        ids: get(props, 'ids', [] as LogId[]).concat(logId),
        data: props.data,
      })
    },
    applyData: (data: Record<string, JsonAble>) => {
      const merged = Object.assign({}, props, data, {
        ids: data?.ids ? data.ids : props.ids,
      })
      return _subLogger(context, logMethods, merged)
    },
  }
}

const _getIdsWithRuntime = (
  runtimeId: string,
  props?: { ids?: readonly LogId[] }
) => {
  const theIds: readonly LogId[] = [{ runtimeId }]
  if (!props?.ids) {
    return theIds
  }
  const ids = props.ids
  const hasRuntimeId = ids.find(obj => {
    return Object.keys(obj).find(y => y === 'runtimeId')
  })
  if (hasRuntimeId) {
    return props.ids
  }
  return theIds.concat(props.ids)
}

/**
 * The standard RootLogger for the core library.
 */
export const standardLogger = <
  TConfig extends Config = Config,
>(): RootLogger<TConfig> => {
  const getLogger = (
    context: CommonContext<TConfig>,
    props?: { ids?: readonly LogId[]; data?: Record<string, JsonAble> }
  ) => {
    if (context.config[CoreNamespace.root].logging.customLogger) {
      const ids = _getIdsWithRuntime(context.constants.runtimeId, props)
      return context.config[CoreNamespace.root].logging.customLogger.getLogger(
        context,
        merge({}, props, { ids })
      )
    }
    const logMethods = _getLogMethodFromFormat(
      context.config[CoreNamespace.root].logging.logFormat
    )
    return compositeLogger<TConfig>(logMethods).getLogger(context, props)
  }

  return {
    getLogger,
  }
}

/**
 * A useful RootLogger that can combine multiple logging methods together. Useful as the best of custom RootLoggers
 * because this provides everything, except the actual function that does the logging.
 * @param logMethods - A list of log methods.
 */
export const compositeLogger = <TConfig extends Config = Config>(
  logMethods: readonly LogMethod<TConfig>[]
): RootLogger<TConfig> => {
  const getLogger = (
    context: CommonContext<TConfig>,
    props?: { ids?: readonly LogId[]; data?: Record<string, JsonAble> }
  ) => {
    const ids = _getIdsWithRuntime(context.constants.runtimeId, props)
    const subLogger = _subLogger<TConfig>(context, logMethods, {
      names: [],
      ids,
      ...(props?.data ? props.data : {}),
    })
    const getDomainLogger = (domainName: string) =>
      _domainLogger(context, subLogger, domainName)
    return merge(subLogger, {
      getDomainLogger,
      getAppLogger: getDomainLogger,
    })
  }

  return {
    getLogger,
  }
}
