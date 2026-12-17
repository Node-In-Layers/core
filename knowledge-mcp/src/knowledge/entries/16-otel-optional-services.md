### Optional OpenTelemetry Services (Trace, Metrics, Logs)

When `logging.otel` is configured, Node In Layers exposes an optional OTel services domain at `CoreNamespace.otel` (`'@node-in-layers/core/otel'`). You can use this from services or features for advanced tracing/metrics/logs in addition to the automatic wrapping the framework does.

```typescript
import { CoreNamespace, FeaturesContext, Config } from '@node-in-layers/core'

export const create = (context: FeaturesContext<Config, any, any>) => {
  const runImportantStep = async () => {
    const otel = context.services[CoreNamespace.otel]

    // --- Traces ---
    // Prefer runWithSpan so the span is active in context (nested layer calls become children).
    return otel.trace.runWithSpan(
      'important-step',
      async span => {
        span.setAttribute('component', 'my-domain')
        const activeSpan = otel.trace.getActiveSpan()
        if (activeSpan) {
          activeSpan.setAttribute('hasActiveSpan', true)
        }
        // work here
      },
      {
        attributes: { feature: 'runImportantStep' },
      }
    )
  }

  return { runImportantStep }
}
```

**Trace hierarchy:** When `logging.otel.trace.enabled` is true, the framework wraps each layer function with `runWithTraceAndMetrics`, which runs inside an **active** OpenTelemetry span. Nested calls (feature → another feature → services) share one `traceId`; child spans set `parentSpanId` to the caller's span. Manual `otel.trace.startSpan()` inside that call chain creates a **child** span automatically. Use `otel.trace.runWithSpan()` for custom spans so context stays active. `LogFormat.otel` log records include `traceId` and `spanId` from the active span when logs are emitted.

**Correlation ids on export:** Logger ids are exported as flat OTel attributes with prefix `id_` (e.g. `id_requestId`, `id_functionCallId_2`). Only `args`, `result`, `error`, and custom top-level fields are capped via `maxLogSizeInCharacters`; `id_*` and the envelope are never truncated.

**Loki / Grafana:** Keyed search: `| json | id_requestId="<uuid>"`. Keyless: `|~ "<uuid>"` on the full line. Same row carries `trace_id` for Tempo drill-down.

**Baggage (opt-in):** Set `logging.otel.forwardBaggage: true`. Baggage lives at `crossLayerProps.logging.otel.baggage` (not top-level `otel`). Forwarding **replaces** the whole `logging.otel` object per hop (no key-by-key merge). Helpers: `crossLayerPropsWithOtelBaggage`, `getOtelBaggageFromCrossLayerProps` from `@node-in-layers/core`. Core does not call HTTP or `propagation.extract` — apps set baggage at the edge.

**Exports:** `OTEL_ID_ATTRIBUTE_PREFIX` from `@node-in-layers/core` (`./otel/libs.js`). Framework helpers (`createOtelLogMethod`, `wrapOtelSpan`, etc.) stay internal.

**Metrics:** `layer.function.duration`, `layer.function.calls`, `layer.function.success`, `layer.function.errors` (with `error.code` when known).

You can also use metrics helpers for custom timers and counters:

```typescript
import { CoreNamespace, ServicesContext, Config } from '@node-in-layers/core'

export const create = (context: ServicesContext<Config>) => {
  const recordBackgroundJobDuration = (durationMs: number) => {
    const otel = context.services[CoreNamespace.otel]
    otel.metrics.recordDuration('background.job.duration', durationMs, {
      component: 'jobs',
      jobType: 'my-job',
    })
    otel.metrics.incrementCounter('background.job.completed', 1, {
      component: 'jobs',
      jobType: 'my-job',
    })
  }

  const requestHistogram = context.services[
    CoreNamespace.otel
  ].metrics.createHistogram('http.request.duration', { unit: 'ms' })

  const countRequests =
    context.services[CoreNamespace.otel].metrics.createCounter(
      'http.request.count'
    )

  const trackHttpRequest = (durationMs: number, path: string) => {
    requestHistogram.record(durationMs, { path })
    countRequests.add(1, { path })
  }

  const emitStructuredLog = () => {
    const otel = context.services[CoreNamespace.otel]
    otel.logs.emit({
      body: 'Important business event',
      attributes: { component: 'my-domain', event: 'business-event' },
    })
  }

  const logLargePayloadExample = async () => {
    const log = context.log.getInnerLogger('logLargePayloadExample')
    const bigPayload = {
      /* huge object here */
    }

    // This will be truncated according to maxLogSizeInCharacters
    await log.info('Large payload (truncated)', { bigPayload })

    // If you really want to log a giant object that would normally be truncated, do this:
    await log.info(
      'Large payload (full)',
      { bigPayload },
      { ignoreSizeLimit: true }
    )
  }

  return {
    recordBackgroundJobDuration,
    trackHttpRequest,
    emitStructuredLog,
    logLargePayloadExample,
  }
}
```

> **AI CALLOUT:** OpenTelemetry integration is entirely optional and driven by config. If `logging.otel` is not set, `CoreNamespace.otel` services will effectively no-op. Use these helpers when you need explicit spans/metrics/logs in addition to the framework's automatic wrapping. `getActiveSpan()` returns a span only while code runs inside `runWithSpan`, `runWithTraceAndMetrics`, or another active span context.
