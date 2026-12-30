import { assert } from 'chai'
import { describe, it } from 'mocha'
import sinon from 'sinon'
import esmock from 'esmock'
import {
  context as otelContext,
  logs as otelLogs,
  metrics,
  trace,
} from '@opentelemetry/api'
import { create as createOtelServices } from '../../../src/otel/services.js'
import { CoreNamespace, LogFormat, LogLevelNames } from '../../../src/types.js'

const createTestContext = (overrides?: {
  systemName?: string
  otel?: Record<string, unknown> | undefined
  includeOtel?: boolean
}) => ({
  config: {
    ...(overrides?.systemName !== undefined
      ? { systemName: overrides.systemName }
      : { systemName: 'test-otel' }),
    environment: 'unit-test',
    [CoreNamespace.root]: {
      layerOrder: ['services', 'features'],
      domains: [],
      logging: {
        logLevel: LogLevelNames.trace,
        logFormat: LogFormat.json,
        ...(overrides?.includeOtel === false
          ? {}
          : {
              otel: overrides?.otel ?? {
                serviceName: 'test-otel',
                trace: { enabled: true },
                metrics: { enabled: false },
                logs: { enabled: false },
              },
            }),
      },
    },
  },
  constants: {
    runtimeId: 'rt-1',
    environment: 'unit-test',
    workingDirectory: '.',
  },
})

const createFakeSpan = () => {
  const events: Array<{ name: string; attrs?: Record<string, unknown> }> = []
  return {
    events,
    span: {
      addEvent: (name: string, attrs?: Record<string, unknown>) => {
        events.push({ name, attrs })
      },
      setAttribute: sinon.stub(),
      setStatus: sinon.stub(),
      end: sinon.stub(),
    },
  }
}

describe('/src/otel/services.ts', () => {
  describe('#runWithTraceAndMetrics()', () => {
    it('should respect granular omitArgs, omitResponse, and formatResult on wrapSpanEvents', async () => {
      const { events, span: fakeSpan } = createFakeSpan()
      const fakeTracer = {
        startSpan: () => fakeSpan,
        startActiveSpan: (
          _name: string,
          _opts: unknown,
          fn: (span: typeof fakeSpan) => unknown
        ) => fn(fakeSpan),
      }
      const getTracerStub = sinon
        .stub(trace, 'getTracer')
        .returns(fakeTracer as any)
      await Promise.resolve()
        .then(async () => {
          const otel = createOtelServices(createTestContext() as any)
          await otel.setupOtel()

          // 1. omitArgs: true, omitResponse: false with formatResult
          await otel.runWithTraceAndMetrics(
            {
              layerName: 'features',
              domain: 'auth',
              functionName: 'login',
              getIds: () => [{ requestId: 'r1' }],
              wrapSpanEvents: {
                argsForExecuting: [{ secret: 'nope' }],
                omitArgs: true,
                omitResponse: false,
                recordResult: true,
                formatResult: (r: any) => ({ userId: r.userId }),
              },
            },
            async () => ({ userId: 'u-1', token: 'secret-tok' })
          )

          assert.deepEqual(events, [
            { name: 'nil.execute.end', attrs: { result: { userId: 'u-1' } } },
          ])

          // 2. omitArgs: false (filtered args), omitResponse: true
          events.length = 0
          await otel.runWithTraceAndMetrics(
            {
              layerName: 'services',
              domain: 'secrets',
              functionName: 'getSecret',
              getIds: () => [{ requestId: 'r2' }],
              wrapSpanEvents: {
                argsForExecuting: [{ keyName: 'API_KEY' }],
                omitArgs: false,
                omitResponse: true,
                recordResult: true,
              },
            },
            async () => ({ secret: 'top-secret' })
          )

          assert.deepEqual(events, [
            {
              name: 'nil.execute.start',
              attrs: { args: [{ keyName: 'API_KEY' }] },
            },
          ])

          // 3. ignore mode (both omitArgs and omitResponse true) -> zero wrap span events
          events.length = 0
          await otel.runWithTraceAndMetrics(
            {
              layerName: 'services',
              domain: 'health',
              functionName: 'ping',
              getIds: () => [{ requestId: 'r3' }],
              wrapSpanEvents: {
                argsForExecuting: [{ secret: 'a' }],
                omitArgs: true,
                omitResponse: true,
                recordResult: true,
              },
            },
            async () => ({ secret: 'b' })
          )

          assert.deepEqual(events, [])
        })
        .finally(() => {
          getTracerStub.restore()
        })
    })

    it('should handle omitWrapPayload, undefined argsForExecuting, unformatted sync results, and undefined results', async () => {
      const { events, span: fakeSpan } = createFakeSpan()
      const fakeTracer = {
        startSpan: () => fakeSpan,
        startActiveSpan: (
          _name: string,
          _opts: unknown,
          fn: (span: typeof fakeSpan) => unknown
        ) => fn(fakeSpan),
      }
      const getTracerStub = sinon
        .stub(trace, 'getTracer')
        .returns(fakeTracer as any)
      await Promise.resolve()
        .then(async () => {
          const otel = createOtelServices(createTestContext() as any)
          await otel.setupOtel()

          // omitWrapPayload skips both start and end
          const syncVal = otel.runWithTraceAndMetrics(
            {
              layerName: 'features',
              domain: 'app',
              functionName: 'omitted',
              getIds: () => [],
              wrapSpanEvents: {
                omitWrapPayload: true,
                argsForExecuting: ['a'],
                recordResult: true,
              },
            },
            () => 'ok'
          )
          assert.equal(syncVal, 'ok')
          assert.deepEqual(events, [])

          // sync result without formatResult records result directly, skips start when argsForExecuting is undefined
          const syncVal2 = otel.runWithTraceAndMetrics(
            {
              layerName: 'features',
              domain: 'app',
              functionName: 'syncRaw',
              getIds: () => [],
              wrapSpanEvents: {
                omitArgs: false,
                omitResponse: false,
                recordResult: true,
              },
            },
            () => ({ id: '1' })
          )
          assert.deepEqual(syncVal2, { id: '1' })
          assert.deepEqual(events, [
            { name: 'nil.execute.end', attrs: { result: { id: '1' } } },
          ])

          // undefined result skips nil.execute.end
          events.length = 0
          otel.runWithTraceAndMetrics(
            {
              layerName: 'features',
              domain: 'app',
              functionName: 'syncUndef',
              getIds: () => [],
              wrapSpanEvents: {
                omitArgs: false,
                omitResponse: false,
                recordResult: true,
              },
            },
            () => undefined
          )
          assert.deepEqual(events, [])
        })
        .finally(() => {
          getTracerStub.restore()
        })
    })

    it('should record error status and error counter for sync throws (Error and non-Error) and async rejections', async () => {
      const { span: fakeSpan } = createFakeSpan()
      const fakeTracer = {
        startSpan: () => fakeSpan,
        startActiveSpan: (
          _name: string,
          _opts: unknown,
          fn: (span: typeof fakeSpan) => unknown
        ) => fn(fakeSpan),
      }
      const counterAdd = sinon.stub()
      const histogramRecord = sinon.stub()
      const fakeMeter = {
        createHistogram: sinon.stub().returns({ record: histogramRecord }),
        createCounter: sinon.stub().returns({ add: counterAdd }),
      }
      const getTracerStub = sinon
        .stub(trace, 'getTracer')
        .returns(fakeTracer as any)
      const getMeterStub = sinon
        .stub(metrics, 'getMeter')
        .returns(fakeMeter as any)
      await Promise.resolve()
        .then(async () => {
          const ctx = createTestContext({
            otel: {
              version: '2.0.0',
              trace: { enabled: true },
              metrics: { enabled: true },
              logs: { enabled: true },
            },
          })
          const otel = createOtelServices(ctx as any)
          await otel.setupOtel()

          // sync Error throw
          assert.throws(() => {
            otel.runWithTraceAndMetrics(
              {
                layerName: 'features',
                domain: 'app',
                functionName: 'syncThrow',
                getIds: () => [],
              },
              () => {
                throw new Error('sync boom')
              }
            )
          }, 'sync boom')

          // sync non-Error throw
          const nonErrorCaught = await Promise.resolve()
            .then(() =>
              otel.runWithTraceAndMetrics(
                {
                  layerName: 'features',
                  domain: 'app',
                  functionName: 'syncNonError',
                  getIds: () => [],
                },
                () => {
                  throw 'plain-string-error'
                }
              )
            )
            .catch(e => e)
          assert.equal(nonErrorCaught, 'plain-string-error')

          // async rejection
          const asyncCaught = await (
            otel.runWithTraceAndMetrics(
              {
                layerName: 'features',
                domain: 'app',
                functionName: 'asyncReject',
                getIds: () => [],
              },
              async () => {
                throw new Error('async boom')
              }
            ) as Promise<unknown>
          ).catch(e => e.message)
          assert.equal(asyncCaught, 'async boom')

          assert.equal(fakeSpan.setStatus.callCount, 3)
          assert.deepEqual(fakeSpan.setStatus.firstCall.args[0], {
            code: 2,
            message: 'sync boom',
          })
          assert.deepEqual(fakeSpan.setStatus.secondCall.args[0], {
            code: 2,
            message: 'plain-string-error',
          })
          assert.deepEqual(fakeSpan.setStatus.thirdCall.args[0], {
            code: 2,
            message: 'async boom',
          })
          assert.isTrue(
            fakeMeter.createCounter.calledWith('layer.function.errors')
          )
          assert.isTrue(histogramRecord.called)
        })
        .finally(() => {
          getTracerStub.restore()
          getMeterStub.restore()
        })
    })

    it('should fall back to startSpan + setSpan + context.with when tracer lacks startActiveSpan', async () => {
      const { span: fakeSpan } = createFakeSpan()
      const startSpanStub = sinon.stub().returns(fakeSpan)
      const fakeTracer = { startSpan: startSpanStub }
      const getTracerStub = sinon
        .stub(trace, 'getTracer')
        .returns(fakeTracer as any)
      const setSpanStub = sinon
        .stub(trace, 'setSpan')
        .returns({ wrapped: true } as any)
      const activeStub = sinon
        .stub(otelContext, 'active')
        .returns({ active: true } as any)
      const withStub = sinon
        .stub(otelContext, 'with')
        .callsFake((_ctx, fn) => fn())
      await Promise.resolve()
        .then(async () => {
          const ctx = {
            config: {
              environment: 'unit-test',
              [CoreNamespace.root]: {
                layerOrder: ['services'],
                domains: [],
                logging: {
                  logLevel: LogLevelNames.info,
                  logFormat: LogFormat.json,
                  otel: {
                    trace: { enabled: true },
                    metrics: { enabled: false },
                  },
                },
              },
            },
            constants: {
              runtimeId: 'rt-1',
              environment: 'unit-test',
              workingDirectory: '.',
            },
          }
          const otel = createOtelServices(ctx as any)
          await otel.setupOtel()

          const actual = otel.runWithTraceAndMetrics(
            {
              layerName: 'services',
              domain: 'app',
              functionName: 'fallbackSpan',
              getIds: () => [],
            },
            () => 'done'
          )
          assert.equal(actual, 'done')
          assert.isTrue(getTracerStub.calledWith('node-in-layers', '1.0.0'))
          assert.isTrue(startSpanStub.calledOnce)
          assert.isTrue(setSpanStub.calledOnce)
          assert.isTrue(activeStub.calledOnce)
          assert.isTrue(withStub.calledOnce)
        })
        .finally(() => {
          getTracerStub.restore()
          setSpanStub.restore()
          activeStub.restore()
          withStub.restore()
        })
    })
  })

  describe('#trace, #metrics, and #logs when disabled', () => {
    it('should return noop implementations when otel features are disabled', async () => {
      const otel = createOtelServices(
        createTestContext({ includeOtel: false }) as any
      )
      await otel.setupOtel()

      const span = otel.trace.startSpan('disabled-span')
      assert.isUndefined(span.end())
      assert.isUndefined(otel.trace.getActiveSpan())

      const runResult = await otel.trace.runWithSpan('disabled-run', s => {
        s.setAttribute('a', 'b')
        return 'ran'
      })
      assert.equal(runResult, 'ran')

      assert.isUndefined(otel.metrics.recordDuration('dur', 5))
      assert.isUndefined(otel.metrics.incrementCounter('cnt'))
      assert.isUndefined(otel.metrics.createHistogram('h').record(1))
      assert.isUndefined(otel.metrics.createCounter('c').add(1))
      assert.isUndefined(otel.logs.emit({ body: 'ignored' }))
    })
  })

  describe('#trace, #metrics, and #logs when enabled', () => {
    it('should delegate startSpan, runWithSpan, getActiveSpan, and all metrics methods when enabled', async () => {
      const { span: fakeSpan } = createFakeSpan()
      const fakeTracer = {
        startSpan: sinon.stub().returns(fakeSpan),
        startActiveSpan: (
          _name: string,
          _opts: unknown,
          fn: (span: typeof fakeSpan) => unknown
        ) => fn(fakeSpan),
      }
      const histogramRecord = sinon.stub()
      const counterAdd = sinon.stub()
      const fakeMeter = {
        createHistogram: sinon.stub().returns({ record: histogramRecord }),
        createCounter: sinon.stub().returns({ add: counterAdd }),
      }
      const getTracerStub = sinon
        .stub(trace, 'getTracer')
        .returns(fakeTracer as any)
      const getActiveSpanStub = sinon
        .stub(trace, 'getActiveSpan')
        .onFirstCall()
        .returns(undefined)
        .onSecondCall()
        .returns(fakeSpan as any)
      const getMeterStub = sinon
        .stub(metrics, 'getMeter')
        .returns(fakeMeter as any)
      const emitStub = sinon.stub()
      const getLoggerStub = sinon
        .stub(otelLogs, 'getLogger')
        .returns({ emit: emitStub } as any)
      const activeContext = { activeCtx: true }
      const activeCtxStub = sinon
        .stub(otelContext, 'active')
        .returns(activeContext as any)
      await Promise.resolve()
        .then(async () => {
          const otel = createOtelServices(
            createTestContext({
              otel: {
                serviceName: 'svc',
                version: '1.2.3',
                trace: { enabled: true },
                metrics: { enabled: true },
                logs: { enabled: true },
              },
            }) as any
          )
          await otel.setupOtel()

          const started = otel.trace.startSpan('my-span', {
            attributes: { k: 'v' },
          })
          started.setAttribute('a', '1')
          started.end()
          assert.isTrue(fakeSpan.setAttribute.calledWith('a', '1'))

          const runVal = await otel.trace.runWithSpan(
            'run-span',
            s => {
              s.setAttribute('inRun', true)
              return 42
            },
            { attributes: { runAttr: '1' } }
          )
          assert.equal(runVal, 42)

          assert.isUndefined(otel.trace.getActiveSpan())
          const active = otel.trace.getActiveSpan()
          assert.isDefined(active)
          active?.end()

          otel.metrics.recordDuration('req.dur', 12, { route: '/a' })
          otel.metrics.incrementCounter('req.cnt')
          otel.metrics.incrementCounter('req.cnt', 3, { route: '/a' })
          const hist = otel.metrics.createHistogram('custom.hist', {
            unit: 'bytes',
          })
          hist.record(100, { dir: 'in' })
          const ctr = otel.metrics.createCounter('custom.cnt', { unit: '1' })
          ctr.add(2, { ok: true })

          assert.isTrue(histogramRecord.calledWith(12, { route: '/a' }))
          assert.isTrue(histogramRecord.calledWith(100, { dir: 'in' }))
          assert.isTrue(counterAdd.calledWith(1, undefined))
          assert.isTrue(counterAdd.calledWith(3, { route: '/a' }))
          assert.isTrue(counterAdd.calledWith(2, { ok: true }))

          otel.logs.emit({
            body: 'hello otel',
            severityNumber: 9,
            severityText: 'info',
            attributes: { foo: 'bar' },
          })
          assert.isTrue(getLoggerStub.calledOnceWith('svc', '1.2.3'))
          assert.deepEqual(emitStub.firstCall.args[0], {
            body: 'hello otel',
            severityNumber: 9,
            severityText: 'info',
            attributes: { foo: 'bar' },
            context: activeContext,
          })
        })
        .finally(() => {
          getTracerStub.restore()
          getActiveSpanStub.restore()
          getMeterStub.restore()
          getLoggerStub.restore()
          activeCtxStub.restore()
        })
    })

    it('should safely no-op when api sub-modules are missing on the imported otel api', async () => {
      const mockedModule = await esmock.p('../../../src/otel/services.js', {
        '@opentelemetry/api': {
          trace: undefined,
          metrics: undefined,
          logs: undefined,
          context: undefined,
        },
      })
      await Promise.resolve()
        .then(async () => {
          const otel = mockedModule.create(
            createTestContext({
              otel: {
                serviceName: 'missing-submodules',
                trace: { enabled: true },
                metrics: { enabled: true },
                logs: { enabled: true },
              },
            }) as any
          )
          await otel.setupOtel()

          assert.isUndefined(otel.trace.startSpan('s').end())
          assert.isUndefined(otel.trace.getActiveSpan())
          assert.equal(
            await otel.trace.runWithSpan('r', () => 'fallback'),
            'fallback'
          )
          assert.isUndefined(otel.metrics.recordDuration('d', 1))
          assert.isUndefined(otel.metrics.incrementCounter('c', 1))
          assert.isUndefined(otel.metrics.createHistogram('h').record(1))
          assert.isUndefined(otel.metrics.createCounter('c').add(1))
          assert.isUndefined(otel.logs.emit({ body: 'noop' }))
        })
        .finally(() => {
          esmock.purge(mockedModule)
        })
    })
  })
})
