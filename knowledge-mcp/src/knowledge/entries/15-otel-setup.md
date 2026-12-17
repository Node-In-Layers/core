### Enabling OpenTelemetry via `config.base.mts`

Node In Layers can forward logs, spans, and metrics to OpenTelemetry without you touching your domain code. You bring the OTel SDK and exporters; the framework forwards data based on `logging.otel` and `LogFormat.otel`.

1. **Install OTel APIs (in your app)**

```bash
npm install @opentelemetry/api
```

Use `@opentelemetry/api` 1.10 or newer. Logs live on that package’s `logs` export. You can use any OTel SDK/setup (NodeSDK, manual providers, auto-instrumentation, etc.) as long as it registers global providers on `@opentelemetry/api`, including the logger provider on `logs`. A provider registered only on `@opentelemetry/api-logs` does not receive framework logs.

2. **Configure core logging with OTel enabled**

```typescript
// config.base.mts
import { CoreNamespace, LogFormat, LogLevelNames } from '@node-in-layers/core'

export default () => ({
  systemName: 'your-system-name',
  environment: 'base',
  [CoreNamespace.root]: {
    logging: {
      logLevel: LogLevelNames.info,
      // Send logs both to console (JSON) and to OpenTelemetry
      logFormat: [LogFormat.json, LogFormat.otel],
      // Optional: cap extra data size; large objects are truncated by default
      maxLogSizeInCharacters: 50_000,
      // Configure OpenTelemetry integration
      otel: {
        serviceName: 'your-system-name',
        version: '1.0.0',
        // Enable OTel logs (used by LogFormat.otel)
        logs: { enabled: true },
        // Optional: spans for wrapped layer functions
        trace: { enabled: true },
        // Optional: metrics for wrapped layer functions
        metrics: { enabled: true },
      },
    },
    layerOrder: ['services', 'features', 'entries'],
    domains: [], // your domains here
  },
})
```

3. **Use `loadSystem` as normal (environment-only)**

```typescript
import { loadSystem } from '@node-in-layers/core'

const system = await loadSystem({
  environment: 'prod',
})
```

As long as those providers are registered in your process, Node In Layers will:

- Forward framework logs to the OTel Logs API when `LogFormat.otel` is configured.
- Emit spans and metrics for wrapped layer functions when `logging.otel.trace`/`logging.otel.metrics` are enabled.
