import { assert } from 'chai'
import { describe, it } from 'mocha'
import sinon from 'sinon'
import {
  createNoopCounter,
  createNoopHistogram,
  createNoopSpan,
  createOtelLogMethod,
  idsToAttributes,
  idsToOtelAttributes,
  layerMetricAttrs,
  layerSpanName,
  logLevelToOtelSeverity,
  logMessageToOtelAttributes,
  OTEL_ID_ATTRIBUTE_PREFIX,
  SPAN_KIND_CLIENT,
  SPAN_KIND_INTERNAL,
  SPAN_KIND_SERVER,
  spanAttributesFromIds,
  spanKindForLayer,
  toOtelAttributes,
  wrapOtelSpan,
} from '../../../src/otel/internal-libs.js'
import { CoreNamespace, LogLevelNames } from '../../../src/types.js'

describe('/src/otel/internal-libs.ts', () => {
  const context = {
    config: {
      systemName: 'test',
      environment: 'unit-test',
      [CoreNamespace.root]: {
        layerOrder: ['services', 'features'],
        domains: [],
        logging: {
          maxLogSizeInCharacters: 20,
        },
      },
    },
  } as const

  describe('#logLevelToOtelSeverity()', () => {
    it('should map known log levels to OTel severity numbers and fall back to 9', () => {
      const actual = {
        trace: logLevelToOtelSeverity(LogLevelNames.trace),
        debug: logLevelToOtelSeverity(LogLevelNames.debug),
        info: logLevelToOtelSeverity(LogLevelNames.info),
        warn: logLevelToOtelSeverity(LogLevelNames.warn),
        error: logLevelToOtelSeverity(LogLevelNames.error),
        silent: logLevelToOtelSeverity(LogLevelNames.silent),
        unknown: logLevelToOtelSeverity('custom' as LogLevelNames),
      }
      const expected = {
        trace: 1,
        debug: 5,
        info: 9,
        warn: 13,
        error: 17,
        silent: 0,
        unknown: 9,
      }
      assert.deepEqual(actual, expected)
    })
  })

  describe('#idsToAttributes()', () => {
    it('should return undefined when ids is undefined, empty, or has only invalid entries', () => {
      assert.isUndefined(idsToAttributes(undefined))
      assert.isUndefined(idsToAttributes([]))
      assert.isUndefined(
        idsToAttributes([
          null as any,
          {},
          { missing: undefined as any },
          { empty: null as any },
        ])
      )
    })

    it('should suffix duplicate id keys with 1-based counters', () => {
      const input = [{ requestId: 'first' }, { requestId: 'second' }]
      const actual = idsToAttributes(input)
      const expected = {
        requestId: 'first',
        requestId_2: 'second',
      }
      assert.deepEqual(actual, expected)
    })
  })

  describe('#idsToOtelAttributes()', () => {
    it('prefixes id keys with id_', () => {
      const attrs = idsToOtelAttributes([{ requestId: 'abc' }])
      assert.deepEqual(attrs, { id_requestId: 'abc' })
      assert.equal(OTEL_ID_ATTRIBUTE_PREFIX, 'id_')
    })

    it('should return undefined when ids has no valid entries', () => {
      assert.isUndefined(idsToOtelAttributes(undefined))
    })
  })

  describe('#logMessageToOtelAttributes()', () => {
    it('caps args but not id_* attributes', () => {
      const long = 'x'.repeat(100)
      const attrs = logMessageToOtelAttributes(
        {
          id: 'log-1',
          logger: 'domain:features:fn',
          environment: 'unit-test',
          systemName: 'test-system',
          logLevel: LogLevelNames.info,
          datetime: new Date('2020-01-01T00:00:00.000Z'),
          message: 'hello',
          ids: [{ requestId: long }],
          args: { payload: long },
        },
        context as any
      )
      assert.equal(attrs.id_requestId, long)
      assert.equal(attrs.systemName, 'test-system')
      assert.isOk(attrs.args)
      const uncappedLen = JSON.stringify({ payload: long }).length
      const argsJson = JSON.stringify(attrs.args)
      assert.isBelow(argsJson.length, uncappedLen)
    })

    it('includes domain, layer, and function without capping', () => {
      const attrs = logMessageToOtelAttributes(
        {
          id: 'log-2',
          logger: 'd:f:fn',
          environment: 'unit-test',
          systemName: 'test-system',
          logLevel: LogLevelNames.debug,
          datetime: new Date(),
          message: 'wrap',
          domain: 'myDomain',
          layer: 'features',
          function: 'myFn',
        },
        context as any
      )
      assert.equal(attrs.domain, 'myDomain')
      assert.equal(attrs.layer, 'features')
      assert.equal(attrs.function, 'myFn')
    })

    it('should stringify non-Date datetime, cap result/error/custom fields, and skip id_ keys', () => {
      const attrs = logMessageToOtelAttributes(
        {
          id: 'log-3',
          logger: 'd:f:fn',
          environment: 'unit-test',
          systemName: 'test-system',
          logLevel: LogLevelNames.error,
          datetime: '2025-01-01T00:00:00.000Z' as any,
          message: 'failed',
          result: { ok: false },
          error: { code: 'ERR', message: 'boom' },
          id_preexisting: 'ignored',
          customVal: 'abc',
          customUndef: undefined,
        } as any,
        context as any
      )
      assert.equal(attrs.datetime, '2025-01-01T00:00:00.000Z')
      assert.deepEqual(attrs.result, { ok: false })
      assert.isDefined(attrs.error)
      assert.equal(attrs.customVal, 'abc')
      assert.isUndefined(attrs.id_preexisting)
    })
  })

  describe('#createOtelLogMethod()', () => {
    it('should return a no-op log function when otel logs.emit is absent', () => {
      const logFn = createOtelLogMethod()(context as any)
      const actual = logFn({
        id: '1',
        logger: 'root',
        environment: 'unit-test',
        systemName: 'test',
        logLevel: LogLevelNames.info,
        datetime: new Date(),
        message: 'noop',
      })
      assert.isUndefined(actual)
    })

    it('should forward LogMessage with and without error to otel.logs.emit', () => {
      const emit = sinon.stub()
      const ctxWithOtel = {
        ...context,
        services: {
          [CoreNamespace.otel]: {
            logs: { emit },
          },
        },
      } as any
      const logFn = createOtelLogMethod()(ctxWithOtel)

      logFn({
        id: '1',
        logger: 'root',
        environment: 'unit-test',
        systemName: 'test',
        logLevel: LogLevelNames.info,
        datetime: new Date('2025-01-01T00:00:00.000Z'),
        message: 'hello',
      })
      logFn({
        id: '2',
        logger: 'root',
        environment: 'unit-test',
        systemName: 'test',
        logLevel: LogLevelNames.error,
        datetime: new Date('2025-01-01T00:00:00.000Z'),
        message: 'oops',
        error: { code: 'E', message: 'fail' },
      })

      assert.equal(emit.callCount, 2)
      assert.equal(emit.firstCall.args[0].body, 'hello')
      assert.equal(emit.firstCall.args[0].severityNumber, 9)
      assert.equal(emit.secondCall.args[0].body, 'oops')
      assert.equal(emit.secondCall.args[0].severityNumber, 17)
      assert.isDefined(emit.secondCall.args[0].attributes.error)
    })
  })

  describe('noop telemetry helpers', () => {
    it('should expose callable no-op methods on noop span, histogram, and counter', () => {
      const span = createNoopSpan()
      const histogram = createNoopHistogram()
      const counter = createNoopCounter()

      assert.isUndefined(span.setAttribute('k', 'v'))
      assert.isUndefined(span.setStatus({ code: 1 }))
      assert.isUndefined(span.end())
      assert.isUndefined(histogram.record(10))
      assert.isUndefined(counter.add(1))
    })
  })

  describe('#wrapOtelSpan()', () => {
    it('should delegate end, setAttribute, and setStatus to the underlying span', () => {
      const inner = {
        end: sinon.stub(),
        setAttribute: sinon.stub(),
        setStatus: sinon.stub(),
      }
      const wrapped = wrapOtelSpan(inner)
      wrapped.setAttribute('key', 'val')
      wrapped.setStatus({ code: 2, message: 'err' })
      wrapped.end()

      assert.isTrue(inner.setAttribute.calledOnceWith('key', 'val'))
      assert.isTrue(inner.setStatus.calledOnceWith({ code: 2, message: 'err' }))
      assert.isTrue(inner.end.calledOnce)
    })
  })

  describe('#toOtelAttributes()', () => {
    it('should return attributes unchanged', () => {
      const input = { domain: 'auth' }
      const actual = toOtelAttributes(input)
      assert.strictEqual(actual, input)
      assert.isUndefined(toOtelAttributes(undefined))
    })
  })

  describe('#layerSpanName(), #layerMetricAttrs(), #spanKindForLayer(), #spanAttributesFromIds()', () => {
    it('should format span name, metric attrs, span kinds, and span attributes from ids', () => {
      assert.equal(
        layerSpanName('features', 'auth', 'login'),
        'features:auth:login'
      )
      assert.deepEqual(layerMetricAttrs('features', 'auth', 'login'), {
        layer: 'features',
        domain: 'auth',
        function: 'login',
      })
      assert.equal(spanKindForLayer('services'), SPAN_KIND_CLIENT)
      assert.equal(spanKindForLayer('entries'), SPAN_KIND_SERVER)
      assert.equal(spanKindForLayer('features'), SPAN_KIND_SERVER)
      assert.equal(spanKindForLayer('custom'), SPAN_KIND_INTERNAL)
      assert.deepEqual(
        spanAttributesFromIds([{ reqId: '1' }], 'features', 'auth', 'login'),
        {
          id_reqId: '1',
          domain: 'auth',
          layer: 'features',
          function: 'login',
        }
      )
    })
  })
})
