import { describe, it } from 'mocha'
import { assert } from 'chai'
import sinon from 'sinon'
import {
  extractCrossLayerProps,
  applyArgsIncludeFilter,
  applyResponseIncludeFilter,
  mergeCrossLayerLoggingOverrides,
  mergeFunctionLoggingOptions,
  resolveEffectiveWrapLogging,
} from '../../../src/globals/internal-libs.js'

describe('/src/globals/internal-libs.ts', () => {
  describe('#extractCrossLayerProps()', () => {
    it('should return empty args and undefined props when args is empty', () => {
      const actual = extractCrossLayerProps([])
      const expected = [[], undefined]
      assert.deepEqual(actual, expected)
    })

    it('should trim trailing undefined arguments and return undefined props', () => {
      const input = ['a', undefined, undefined]
      const actual = extractCrossLayerProps(input)
      const expected = [['a'], undefined]
      assert.deepEqual(actual, expected)
    })

    it('should extract trailing crossLayerProps with otel logging metadata', () => {
      const crossLayerProps = {
        logging: { otel: { baggage: { tenant: 'acme' } } },
      }
      const actual = extractCrossLayerProps(['arg1', crossLayerProps])
      const expected = [['arg1'], crossLayerProps]
      assert.deepEqual(actual, expected)
    })
  })

  describe('#applyArgsIncludeFilter()', () => {
    it('should return undefined when a throwing selector is called without onFilterError', () => {
      const actual = applyArgsIncludeFilter([{ a: 1 }], () => {
        throw new Error('boom')
      })
      assert.isUndefined(actual)
    })

    it('should invoke onFilterError and return undefined when a selector throws', () => {
      const onFilterError = sinon.stub()
      const error = new Error('boom')
      const actual = applyArgsIncludeFilter(
        [{ a: 1 }],
        () => {
          throw error
        },
        onFilterError
      )
      assert.isUndefined(actual)
      assert.equal(onFilterError.callCount, 1)
      assert.strictEqual(onFilterError.firstCall.args[0], error)
    })

    it('should pick indexed paths from multi-argument arrays', () => {
      const input = [{ id: '1', secret: 'x' }, { role: 'admin' }]
      const actual = applyArgsIncludeFilter(input, ['0.id', '1.role'])
      const expected = { '0': { id: '1' }, '1': { role: 'admin' } }
      assert.deepEqual(actual, expected)
    })

    it('should return undefined for non-indexed path allowlists on multi-argument calls', () => {
      const input = [{ id: '1' }, { id: '2' }]
      const actual = applyArgsIncludeFilter(input, ['id'])
      assert.isUndefined(actual)
    })

    it('should fail closed when path allowlist is empty or args is empty', () => {
      assert.isUndefined(applyArgsIncludeFilter([{ id: '1' }], []))
      assert.isUndefined(applyArgsIncludeFilter([], ['id']))
    })
  })

  describe('#applyResponseIncludeFilter()', () => {
    it('should return undefined for Date, Error, array, null, or primitive responses with path allowlists', () => {
      assert.isUndefined(applyResponseIncludeFilter(new Date(), ['a']))
      assert.isUndefined(
        applyResponseIncludeFilter(new Error('err'), ['message'])
      )
      assert.isUndefined(applyResponseIncludeFilter([1, 2], ['0']))
      assert.isUndefined(applyResponseIncludeFilter(null, ['a']))
      assert.isUndefined(applyResponseIncludeFilter('text', ['a']))
    })

    it('should return undefined when path allowlist is empty', () => {
      const actual = applyResponseIncludeFilter({ id: '1' }, [])
      assert.isUndefined(actual)
    })

    it('should invoke selector function on response', () => {
      const actual = applyResponseIncludeFilter(
        { id: '1', secret: 'x' },
        r => ({
          id: r.id,
        })
      )
      const expected = { id: '1' }
      assert.deepEqual(actual, expected)
    })
  })

  describe('#mergeCrossLayerLoggingOverrides()', () => {
    it('should preserve base path allowlists when next omits them', () => {
      const base = {
        includeArgs: ['id', 'meta.source'],
        includeResponse: ['status'],
      }
      const actual = mergeCrossLayerLoggingOverrides(base, { omitData: false })
      const expected = {
        includeArgs: ['id', 'meta.source'],
        includeResponse: ['status'],
      }
      assert.deepEqual(actual, expected)
    })

    it('should intersect path allowlists including nested child paths in either direction', () => {
      const base = {
        includeArgs: ['user', 'meta.requestId'],
        includeResponse: ['data.id', 'status'],
      }
      const next = {
        includeArgs: ['user.id', 'meta', 'secret'],
        includeResponse: ['data', 'status'],
      }
      const actual = mergeCrossLayerLoggingOverrides(base, next)
      const expected = {
        includeArgs: ['user.id', 'meta.requestId'],
        includeResponse: ['status', 'data.id'],
      }
      assert.deepEqual(actual, expected)
    })
  })

  describe('#mergeFunctionLoggingOptions()', () => {
    it('should preserve inner includeArgs and includeResponse when outer omits them', () => {
      const inner = {
        includeArgs: ['id'],
        includeResponse: ['ok'],
      }
      const actual = mergeFunctionLoggingOptions(inner, {})
      const expected = {
        includeArgs: ['id'],
        includeResponse: ['ok'],
      }
      assert.deepEqual(actual, expected)
    })

    it('should intersect array includeResponse allowlists from inner and outer', () => {
      const inner = { includeResponse: ['id', 'name'] }
      const outer = { includeResponse: ['id', 'secret'] }
      const actual = mergeFunctionLoggingOptions(inner, outer)
      const expected = { includeResponse: ['id'] }
      assert.deepEqual(actual, expected)
    })

    it('should compose inner selector with outer path allowlist on plain record args', () => {
      const merged = mergeFunctionLoggingOptions(
        {
          includeArgs: (a: { id: string; secret: string }) => ({
            id: a.id,
            secret: a.secret,
          }),
        },
        { includeArgs: ['id'] }
      )
      const filter = merged.includeArgs as (arg: unknown) => unknown
      const actual = filter({ id: '42', secret: 'shh' })
      const expected = { id: '42' }
      assert.deepEqual(actual, expected)
    })

    it('should fail closed when inner selector returns plain record and outer path allowlist is empty', () => {
      const merged = mergeFunctionLoggingOptions(
        { includeArgs: (a: { id: string }) => ({ id: a.id }) },
        { includeArgs: [] }
      )
      const filter = merged.includeArgs as (arg: unknown) => unknown
      const actual = filter({ id: '42' })
      assert.isUndefined(actual)
    })

    it('should return undefined when inner includeArgs returns undefined', () => {
      const merged = mergeFunctionLoggingOptions(
        { includeArgs: () => undefined },
        { includeArgs: ['id'] }
      )
      const filter = merged.includeArgs as (arg: unknown) => unknown
      const actual = filter({ id: '42' })
      assert.isUndefined(actual)
    })

    it('should compose inner selector returning an array with an outer selector function', () => {
      const merged = mergeFunctionLoggingOptions(
        {
          includeArgs: (a: { id: string; role: string }) => [a.id, a.role],
        },
        {
          includeArgs: (id: string, role: string) => ({ id, role }),
        }
      )
      const filter = merged.includeArgs as (arg: unknown) => unknown
      const actual = filter({ id: '42', role: 'admin' })
      const expected = { id: '42', role: 'admin' }
      assert.deepEqual(actual, expected)
    })

    it('should compose inner selector returning a non-array with an outer selector function', () => {
      const merged = mergeFunctionLoggingOptions(
        {
          includeArgs: (a: { id: string; secret: string }) => ({
            id: a.id,
            secret: a.secret,
          }),
        },
        {
          includeArgs: (narrowed: { id: string }) => ({ onlyId: narrowed.id }),
        }
      )
      const filter = merged.includeArgs as (arg: unknown) => unknown
      const actual = filter({ id: '42', secret: 'shh' })
      const expected = { onlyId: '42' }
      assert.deepEqual(actual, expected)
    })

    it('should compose inner path allowlist with an outer selector function for args', () => {
      const merged = mergeFunctionLoggingOptions(
        { includeArgs: ['id'] },
        { includeArgs: (picked: { id: string }) => picked.id }
      )
      const filter = merged.includeArgs as (arg: unknown) => unknown
      const actual = filter({ id: '42', secret: 'shh' })
      const expected = '42'
      assert.equal(actual, expected)
    })

    it('should compose inner and outer response filters when a selector is used', () => {
      const merged = mergeFunctionLoggingOptions(
        {
          includeResponse: (r: { id: string; secret: string }) => ({
            id: r.id,
            secret: r.secret,
          }),
        },
        { includeResponse: ['id'] }
      )
      const filter = merged.includeResponse as (res: unknown) => unknown
      const actual = filter({ id: '99', secret: 'shh' })
      const expected = { id: '99' }
      assert.deepEqual(actual, expected)
    })

    it('should compose inner path allowlist with outer selector for response', () => {
      const merged = mergeFunctionLoggingOptions(
        { includeResponse: ['id'] },
        { includeResponse: (r: { id: string }) => r.id }
      )
      const filter = merged.includeResponse as (res: unknown) => unknown
      const actual = filter({ id: '99', secret: 'shh' })
      const expected = '99'
      assert.equal(actual, expected)
    })

    it('should return undefined when inner includeResponse returns undefined', () => {
      const merged = mergeFunctionLoggingOptions(
        { includeResponse: () => undefined },
        { includeResponse: ['id'] }
      )
      const filter = merged.includeResponse as (res: unknown) => unknown
      const actual = filter({ id: '99' })
      assert.isUndefined(actual)
    })
  })

  describe('#resolveEffectiveWrapLogging()', () => {
    it('should return undefined from combined filterArgs when wireup filter returns undefined', () => {
      const resolved = resolveEffectiveWrapLogging(
        { includeArgs: ['id'] },
        { includeArgs: ['id'] }
      )
      const actual = resolved.filterArgs?.(['primitive'])
      assert.isUndefined(actual)
    })

    it('should narrow plain record output from wireup selector using hop includeArgs', () => {
      const resolved = resolveEffectiveWrapLogging(
        {
          includeArgs: (arg: { id: string; secret: string }) => ({
            id: arg.id,
            secret: arg.secret,
          }),
        },
        { includeArgs: ['id'] }
      )
      const actual = resolved.filterArgs?.([{ id: '1', secret: 'shh' }])
      const expected = { id: '1' }
      assert.deepEqual(actual, expected)
    })

    it('should build filterArgs from hopOverrides when wireupPolicy has no includeArgs', () => {
      const resolved = resolveEffectiveWrapLogging(undefined, {
        includeArgs: ['id'],
      })
      const actual = resolved.filterArgs?.([{ id: '1', secret: 'shh' }])
      const expected = [{ id: '1' }]
      assert.deepEqual(actual, expected)
    })

    it('should return undefined from combined filterResponse when wireup filter returns undefined', () => {
      const resolved = resolveEffectiveWrapLogging(
        { includeResponse: ['id'] },
        { includeResponse: ['id'] }
      )
      const actual = resolved.filterResponse?.('primitive')
      assert.isUndefined(actual)
    })

    it('should build filterResponse from hopOverrides when wireupPolicy has no includeResponse', () => {
      const resolved = resolveEffectiveWrapLogging(undefined, {
        includeResponse: ['id'],
      })
      const actual = resolved.filterResponse?.({ id: '1', secret: 'shh' })
      const expected = { id: '1' }
      assert.deepEqual(actual, expected)
    })
  })
})
