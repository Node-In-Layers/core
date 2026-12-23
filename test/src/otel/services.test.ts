import { assert } from 'chai'
import { describe, it } from 'mocha'
import { trace } from '@opentelemetry/api'
import { create as createOtelServices } from '../../../src/otel/services.js'
import { CoreNamespace, LogFormat, LogLevelNames } from '../../../src/types.js'

const createTestContext = () => ({
  config: {
    systemName: 'test-otel',
    environment: 'unit-test',
    [CoreNamespace.root]: {
      layerOrder: ['services', 'features'],
      domains: [],
      logging: {
        logLevel: LogLevelNames.trace,
        logFormat: LogFormat.json,
        otel: {
          serviceName: 'test-otel',
          trace: { enabled: true },
          metrics: { enabled: false },
          logs: { enabled: false },
        },
      },
    },
  },
  constants: {
    runtimeId: 'rt-1',
    environment: 'unit-test',
    workingDirectory: '.',
  },
})

describe('/src/otel/services.ts', () => {
  describe('#runWithTraceAndMetrics()', () => {
    it('should respect granular omitArgs, omitResponse, and formatResult on wrapSpanEvents', async () => {
      const events: Array<{ name: string; attrs?: Record<string, unknown> }> =
        []
      const fakeSpan = {
        addEvent: (name: string, attrs?: Record<string, unknown>) => {
          events.push({ name, attrs })
        },
        setAttribute: () => undefined,
        setStatus: () => undefined,
        end: () => undefined,
      }
      const fakeTracer = {
        startSpan: () => fakeSpan,
        startActiveSpan: (
          _name: string,
          _opts: unknown,
          fn: (span: typeof fakeSpan) => unknown
        ) => fn(fakeSpan),
      }
      const originalGetTracer = trace.getTracer
      // eslint-disable-next-line functional/immutable-data
      ;(trace as any).getTracer = () => fakeTracer
      try {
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
      } finally {
        // eslint-disable-next-line functional/immutable-data
        ;(trace as any).getTracer = originalGetTracer
      }
    })
  })
})
