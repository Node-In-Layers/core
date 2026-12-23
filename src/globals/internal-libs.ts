import get from 'lodash/get.js'
import pick from 'lodash/pick.js'
import {
  CrossLayerLoggingOverrides,
  CrossLayerProps,
  FunctionLoggingOptions,
  LogArgsInclude,
  LogResponseInclude,
} from '../types.js'

export const FUNCTION_LOGGING_OPTIONS_KEY = 'loggingOptions'

const NUMERIC_INDEX_PATH_REGEX = /^\d+(?:\.|$)/u

const isPlainRecord = (value: unknown): value is Record<string, unknown> => {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof Error)
  )
}

const isCrossLayerLoggingProps = (
  maybe?: CrossLayerProps
): maybe is CrossLayerProps => {
  return Boolean(
    get(maybe, 'logging.ids') ||
      get(maybe, 'logging.overrides') ||
      get(maybe, 'logging.otel')
  )
}

const trimTrailingUndefineds = (arr: any[]): any[] =>
  arr.length === 0 || arr[arr.length - 1] !== undefined
    ? arr
    : trimTrailingUndefineds(arr.slice(0, arr.length - 1))

/**
 * Separates trailing {@link CrossLayerProps} from function call arguments.
 * @param args - Layer function arguments
 */
export const extractCrossLayerProps = (
  args: any[]
): [any[], CrossLayerProps | undefined] => {
  if (args.length === 0) {
    return [[], undefined]
  }

  const trimmed = trimTrailingUndefineds(args)

  if (trimmed.length < args.length) {
    return [trimmed, undefined]
  }

  const lastArg = trimmed[trimmed.length - 1]
  if (isCrossLayerLoggingProps(lastArg)) {
    return [trimmed.slice(0, trimmed.length - 1), lastArg]
  }
  return [trimmed, undefined]
}

const runSafeFilter = <T>(
  fn: () => T,
  onFilterError?: (error: unknown) => void
): T | undefined => {
  // eslint-disable-next-line functional/no-try-statements
  try {
    return fn()
  } catch (error) {
    if (onFilterError) {
      onFilterError(error)
    }
    return undefined
  }
}

const pickFromPlainRecord = (
  value: unknown,
  paths: readonly string[]
): unknown => {
  if (paths.length === 0 || !isPlainRecord(value)) {
    return undefined
  }
  return pick(value, paths)
}

const applyArgsPathAllowlist = (
  args: readonly unknown[],
  paths: readonly string[]
): unknown => {
  if (paths.length === 0 || args.length === 0) {
    return undefined
  }
  const hasIndexedPath = paths.some(p => NUMERIC_INDEX_PATH_REGEX.test(p))
  if (hasIndexedPath) {
    return pick(args, paths)
  }
  if (args.length === 1 && isPlainRecord(args[0])) {
    return [pick(args[0], paths)]
  }
  return undefined
}

const narrowFilteredValueByPaths = (
  value: unknown,
  paths: readonly string[]
): unknown => {
  if (paths.length === 0) {
    return undefined
  }
  if (Array.isArray(value)) {
    return applyArgsPathAllowlist(value, paths)
  }
  return pickFromPlainRecord(value, paths)
}

/**
 * Applies an opt-in allowlist or selector function to Executing wrap log arguments.
 * Fails closed: non-object primitives (for path lists), empty allowlists, or throwing selectors return `undefined`.
 */
export const applyArgsIncludeFilter = (
  args: readonly unknown[],
  includeArgs: LogArgsInclude<any>,
  onFilterError?: (error: unknown) => void
): unknown => {
  if (typeof includeArgs === 'function') {
    return runSafeFilter(() => includeArgs(...args), onFilterError)
  }
  return applyArgsPathAllowlist(args, includeArgs)
}

/**
 * Applies an opt-in allowlist or selector function to Executed wrap log results.
 * Fails closed: non-object primitives (for path lists), empty allowlists, or throwing selectors return `undefined`.
 */
export const applyResponseIncludeFilter = (
  response: unknown,
  includeResponse: LogResponseInclude<any>,
  onFilterError?: (error: unknown) => void
): unknown => {
  if (typeof includeResponse === 'function') {
    return runSafeFilter(() => includeResponse(response), onFilterError)
  }
  return pickFromPlainRecord(response, includeResponse)
}

const isPathAllowedBy = (
  candidate: string,
  allowlist: readonly string[]
): boolean => {
  return allowlist.some(
    allowed => candidate === allowed || candidate.startsWith(`${allowed}.`)
  )
}

const intersectAllowlistPaths = (
  basePaths: readonly string[],
  nextPaths: readonly string[]
): readonly string[] => {
  const fromNext = nextPaths.filter(p => isPathAllowedBy(p, basePaths))
  const fromBase = basePaths.filter(
    p => isPathAllowedBy(p, nextPaths) && !fromNext.includes(p)
  )
  return fromNext.concat(fromBase)
}

const mergePathAllowlists = (
  basePaths?: readonly string[],
  nextPaths?: readonly string[]
): readonly string[] | undefined => {
  if (basePaths === undefined) {
    return nextPaths
  }
  if (nextPaths === undefined) {
    return basePaths
  }
  return intersectAllowlistPaths(basePaths, nextPaths)
}

const hasFlag = (
  a: Readonly<Record<string, unknown>> | undefined,
  b: Readonly<Record<string, unknown>> | undefined,
  key: string
): boolean => {
  return Boolean((a && a[key]) || (b && b[key]))
}

const buildBooleanFlags = (
  a: Readonly<Record<string, unknown>> | undefined,
  b: Readonly<Record<string, unknown>> | undefined
) => {
  const keys = ['ignore', 'omitData', 'omitArgs', 'omitResponse'] as const
  return keys.reduce<Record<string, boolean>>((acc, key) => {
    if (hasFlag(a, b, key)) {
      return Object.assign({}, acc, { [key]: true })
    }
    return acc
  }, {})
}

/**
 * Merges two JSON-serializable {@link CrossLayerLoggingOverrides} objects fail-closed
 * (most restrictive wins; path allowlists intersect).
 */
export const mergeCrossLayerLoggingOverrides = (
  base?: CrossLayerLoggingOverrides,
  next?: CrossLayerLoggingOverrides
): CrossLayerLoggingOverrides => {
  const flags = buildBooleanFlags(base, next)
  const includeArgs = mergePathAllowlists(base?.includeArgs, next?.includeArgs)
  const includeResponse = mergePathAllowlists(
    base?.includeResponse,
    next?.includeResponse
  )

  return {
    ...flags,
    ...(includeArgs !== undefined ? { includeArgs } : {}),
    ...(includeResponse !== undefined ? { includeResponse } : {}),
  }
}

const combineArgsIncludes = (
  inner?: LogArgsInclude<any>,
  outer?: LogArgsInclude<any>
): LogArgsInclude<any> | undefined => {
  if (inner === undefined) {
    return outer
  }
  if (outer === undefined) {
    return inner
  }
  if (Array.isArray(inner) && Array.isArray(outer)) {
    return intersectAllowlistPaths(inner, outer)
  }
  return (...args: readonly unknown[]) => {
    const innerFiltered = applyArgsIncludeFilter(args, inner)
    if (innerFiltered === undefined) {
      return undefined
    }
    if (Array.isArray(outer)) {
      return narrowFilteredValueByPaths(innerFiltered, outer)
    }
    const nextArgs = Array.isArray(innerFiltered)
      ? innerFiltered
      : [innerFiltered]
    return applyArgsIncludeFilter(nextArgs, outer)
  }
}

const combineResponseIncludes = (
  inner?: LogResponseInclude<any>,
  outer?: LogResponseInclude<any>
): LogResponseInclude<any> | undefined => {
  if (inner === undefined) {
    return outer
  }
  if (outer === undefined) {
    return inner
  }
  if (Array.isArray(inner) && Array.isArray(outer)) {
    return intersectAllowlistPaths(inner, outer)
  }
  return (response: unknown) => {
    const innerFiltered = applyResponseIncludeFilter(response, inner)
    if (innerFiltered === undefined) {
      return undefined
    }
    return applyResponseIncludeFilter(innerFiltered, outer)
  }
}

/**
 * Merges two wireup-time {@link FunctionLoggingOptions} fail-closed:
 * booleans OR together, and outer allowlists only narrow what inner allowed.
 */
export const mergeFunctionLoggingOptions = (
  inner?: FunctionLoggingOptions<any, any>,
  outer?: FunctionLoggingOptions<any, any>
): FunctionLoggingOptions<any, any> => {
  const flags = buildBooleanFlags(inner, outer)
  const includeArgs = combineArgsIncludes(
    inner?.includeArgs,
    outer?.includeArgs
  )
  const includeResponse = combineResponseIncludes(
    inner?.includeResponse,
    outer?.includeResponse
  )

  return {
    ...flags,
    ...(includeArgs !== undefined ? { includeArgs } : {}),
    ...(includeResponse !== undefined ? { includeResponse } : {}),
  }
}

export type ResolvedWrapLogging = Readonly<{
  ignore: boolean
  omitArgs: boolean
  omitResponse: boolean
  filterArgs?: (
    args: readonly unknown[],
    onFilterError?: (error: unknown) => void
  ) => unknown
  filterResponse?: (
    response: unknown,
    onFilterError?: (error: unknown) => void
  ) => unknown
}>

const buildArgsFilter = (
  wireupInclude?: LogArgsInclude<any>,
  hopInclude?: readonly string[]
): ResolvedWrapLogging['filterArgs'] => {
  if (wireupInclude !== undefined && hopInclude !== undefined) {
    return (args, onFilterError) => {
      const afterWireup = applyArgsIncludeFilter(
        args,
        wireupInclude,
        onFilterError
      )
      if (afterWireup === undefined) {
        return undefined
      }
      return narrowFilteredValueByPaths(afterWireup, hopInclude)
    }
  }
  if (wireupInclude !== undefined) {
    return (args, onFilterError) =>
      applyArgsIncludeFilter(args, wireupInclude, onFilterError)
  }
  if (hopInclude !== undefined) {
    return (args, onFilterError) =>
      applyArgsIncludeFilter(args, hopInclude, onFilterError)
  }
  return undefined
}

const buildResponseFilter = (
  wireupInclude?: LogResponseInclude<any>,
  hopInclude?: readonly string[]
): ResolvedWrapLogging['filterResponse'] => {
  if (wireupInclude !== undefined && hopInclude !== undefined) {
    return (response, onFilterError) => {
      const afterWireup = applyResponseIncludeFilter(
        response,
        wireupInclude,
        onFilterError
      )
      if (afterWireup === undefined) {
        return undefined
      }
      return pickFromPlainRecord(afterWireup, hopInclude)
    }
  }
  if (wireupInclude !== undefined) {
    return (response, onFilterError) =>
      applyResponseIncludeFilter(response, wireupInclude, onFilterError)
  }
  if (hopInclude !== undefined) {
    return (response, onFilterError) =>
      applyResponseIncludeFilter(response, hopInclude, onFilterError)
  }
  return undefined
}

/**
 * Resolves the effective wrap-logging behavior for a call by enforcing the authoritative
 * wireup-time {@link FunctionLoggingOptions} as a ceiling and allowing runtime
 * {@link CrossLayerLoggingOverrides} to restrict further.
 */
export const resolveEffectiveWrapLogging = (
  wireupPolicy?: FunctionLoggingOptions<any, any>,
  hopOverrides?: CrossLayerLoggingOverrides
): ResolvedWrapLogging => {
  const flags = buildBooleanFlags(wireupPolicy, hopOverrides)
  const ignore = Boolean(flags.ignore)
  const omitAll = ignore || Boolean(flags.omitData)
  const omitArgs = omitAll || Boolean(flags.omitArgs)
  const omitResponse = omitAll || Boolean(flags.omitResponse)

  const filterArgs = omitArgs
    ? undefined
    : buildArgsFilter(wireupPolicy?.includeArgs, hopOverrides?.includeArgs)
  const filterResponse = omitResponse
    ? undefined
    : buildResponseFilter(
        wireupPolicy?.includeResponse,
        hopOverrides?.includeResponse
      )

  return {
    ignore,
    omitArgs,
    omitResponse,
    ...(filterArgs ? { filterArgs } : {}),
    ...(filterResponse ? { filterResponse } : {}),
  }
}
