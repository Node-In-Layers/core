import { assert } from 'chai'
import {
  defaultGetFunctionWrapLogLevel,
  combineLoggingProps,
  isCrossLayerLoggingProps,
  capForLogging,
} from '../../../src/globals/libs.js'
import { extractCrossLayerProps } from '../../../src/globals/internal-libs.js'
import {
  createCrossLayerProps,
  crossLayerPropsWithLoggingOverrides,
} from '../../../src/libs.js'
import { v4 } from 'uuid'

describe('/src/globals/libs.ts', () => {
  describe('#defaultGetFunctionWrapLogLevel()', () => {
    it('returns info for features', () => {
      assert.equal(defaultGetFunctionWrapLogLevel('features'), 'info')
    })
    it('returns info for entries', () => {
      assert.equal(defaultGetFunctionWrapLogLevel('entries'), 'info')
    })
    it('returns debug for services', () => {
      assert.equal(defaultGetFunctionWrapLogLevel('services'), 'debug')
    })
    it('returns debug for others', () => {
      assert.equal(defaultGetFunctionWrapLogLevel('something'), 'debug')
    })
  })

  describe('#isCrossLayerLoggingProps()', () => {
    it('returns true for cross layer props', () => {
      assert.isTrue(
        isCrossLayerLoggingProps({ logging: { ids: [{ a: '1' }] } })
      )
    })
    it('returns true for cross layer props with overrides only', () => {
      assert.isTrue(
        isCrossLayerLoggingProps({
          logging: { overrides: { omitArgs: true } },
        })
      )
    })
    it('returns true for cross layer props with otel only', () => {
      assert.isTrue(
        isCrossLayerLoggingProps({
          logging: { otel: { baggage: { tenant: 'acme' } } },
        })
      )
    })
    it('returns false for non-cross layer props', () => {
      assert.isFalse(isCrossLayerLoggingProps({}))
    })
  })

  describe('#capForLogging()', () => {
    it('returns non-objects unchanged (string)', () => {
      assert.equal(capForLogging('hello'), 'hello')
    })
    it('returns non-objects unchanged (number)', () => {
      assert.equal(capForLogging(123), 123)
    })
    it('breaks deep circular references when capping', () => {
      const obj: any = {}
      obj.self = obj
      const result = capForLogging(obj, 100)
      assert.notStrictEqual(result, obj)
      assert.doesNotThrow(() => JSON.stringify(result))
    })
    it('truncates long arrays into an array', () => {
      const arr = new Array(1000).fill('x')
      const truncated = capForLogging(arr, 50)
      assert.isArray(truncated)
    })
    it('truncates long arrays nested inside an object', () => {
      const inner = new Array(2000).fill('x')
      const result = capForLogging({ vec: inner }, 500) as { vec: unknown }
      assert.isArray(result.vec)
      assert.include(JSON.stringify(result), 'truncated')
    })

    it('truncates long objects and includes [truncated] key', () => {
      const obj = Array.from({ length: 1000 }).reduce(
        (acc, _, i) => ({
          // @ts-ignore
          ...acc,
          [`k${i}`]: 'v',
        }),
        {}
      )
      const truncated = capForLogging(obj, 50)
      assert.property(truncated, '[truncated]')
    })

    it('should return Date instances unchanged', () => {
      const input = new Date('2025-01-01T00:00:00.000Z')
      const actual = capForLogging(input)
      assert.strictEqual(actual, input)
    })

    it('should handle unserializable values like BigInt inside arrays', () => {
      const input = [BigInt(1)]
      const actual = capForLogging(input, 50)
      const expected = [BigInt(1)]
      assert.deepEqual(actual, expected)
    })

    it('should return shrunk object with [truncated] note when it fits within maxSize', () => {
      const input = Array.from({ length: 50 }).reduce<Record<string, string>>(
        (acc, _, i) => Object.assign({}, acc, { [`k${i}`]: 'x'.repeat(20) }),
        {}
      )
      const actual = capForLogging(input, 400) as Record<string, unknown>
      assert.equal(actual['[truncated]'], 'original keys: 50')
      assert.isAtMost(JSON.stringify(actual).length, 400)
    })

    it('should wrap non-object shrunk result under _value when truncating at max depth', () => {
      const input = Array.from({ length: 20 }).reduce<Record<string, string>>(
        (acc, _, i) => Object.assign({}, acc, { [`k${i}`]: 'x'.repeat(20) }),
        {}
      )
      const actual = capForLogging(input, 200, 18) as Record<string, unknown>
      const expected = {
        _value: '[MaxDepth]',
        '[truncated]': 'original keys: 20',
      }
      assert.deepEqual(actual, expected)
    })
  })

  describe('#extractCrossLayerProps()', () => {
    it('returns empty tuple when no args provided', () => {
      const [args, props] = extractCrossLayerProps([])
      assert.deepEqual(args, [])
      assert.isUndefined(props)
    })
    it('returns args unchanged when no cross layer props provided', () => {
      const [args] = extractCrossLayerProps([1, 2, 3])
      assert.deepEqual(args, [1, 2, 3])
    })
    it('returns undefined props when none provided', () => {
      const [, props] = extractCrossLayerProps([1, 2, 3])
      assert.isUndefined(props)
    })
    it('extracts args when last arg is logging', () => {
      const logging = { logging: { ids: [{ id: v4() }] } }
      const [args] = extractCrossLayerProps([1, logging])
      assert.deepEqual(args, [1])
    })
    it('extracts props when last arg is logging', () => {
      const logging = { logging: { ids: [{ id: v4() }] } }
      const [, props] = extractCrossLayerProps([1, logging])
      assert.deepEqual(props, logging)
    })
    it('extracts overrides-only crossLayerProps when ids are not yet present', () => {
      const overridesOnly = crossLayerPropsWithLoggingOverrides({
        omitArgs: true,
      })
      const [args, props] = extractCrossLayerProps([
        { secret: 'shh' },
        overridesOnly,
      ])
      assert.deepEqual(args, [{ secret: 'shh' }])
      assert.deepEqual(props, overridesOnly)
    })
  })

  describe('#combineLoggingProps()', () => {
    it('merges logger ids into logging props when crossLayerProps omitted', () => {
      const logger = { getIds: () => [{ runtimeId: 'r1' }] } as any
      const result = combineLoggingProps(logger)
      assert.deepEqual(result.ids, [{ runtimeId: 'r1' }])
    })

    it('merges logger ids with provided crossLayerProps ids', () => {
      const logger = { getIds: () => [{ runtimeId: 'r1' }] } as any
      const cross = { logging: { ids: [{ requestId: 'q2' }] } }
      const result = combineLoggingProps(logger, cross as any)
      assert.deepEqual(result.ids, [{ runtimeId: 'r1' }, { requestId: 'q2' }])
    })

    it('does not include logging.overrides in merged props for applyData', () => {
      const logger = { getIds: () => [{ runtimeId: 'r1' }] } as any
      const cross = crossLayerPropsWithLoggingOverrides(
        { omitData: true },
        { logging: { ids: [{ requestId: 'q2' }] } }
      )
      const result = combineLoggingProps(logger, cross as any)
      assert.isUndefined(result.overrides)
      assert.deepEqual(result.ids, [{ runtimeId: 'r1' }, { requestId: 'q2' }])
    })
  })

  describe('#createCrossLayerProps()', () => {
    it('removes logging.overrides from output so they are not forwarded', () => {
      const logger = { getIds: () => [{ functionCallId: 'fc1' }] } as any
      const merged = createCrossLayerProps(
        logger,
        crossLayerPropsWithLoggingOverrides(
          { omitData: true },
          { logging: { ids: [{ requestId: 'req-1' }] } }
        ) as any
      )
      assert.isUndefined(merged.logging?.overrides)
      assert.isArray(merged.logging?.ids)
    })
  })

  describe('#crossLayerPropsWithLoggingOverrides()', () => {
    it('merges overrides while preserving ids', () => {
      const base = { logging: { ids: [{ x: '1' }] } }
      const r = crossLayerPropsWithLoggingOverrides({ omitData: true }, base)
      assert.deepEqual(r.logging?.ids, [{ x: '1' }])
      assert.equal(r.logging?.overrides?.omitData, true)
    })
  })
})
