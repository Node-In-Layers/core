### Build Features the Right Way (Annotated Functions, Zod 4 — Highly Encouraged)

It’s highly encouraged that feature-level functions use `annotatedFunction` with Zod 4. This provides:

- Typed args/returns with runtime validation (Zod 4)
- Cross-layer tracing via the final optional `crossLayerProps`
- Consistent, discoverable function metadata for documentation and MCP tools

`annotatedFunction()` automatically wraps the declared result with `Response`. You describe only the success `returns` schema. The annotated function’s actual result type is `Promise<Response<Output>>`, which is `XOR<Output, ErrorObject>`. The implementation may return the success object or an `ErrorObject`. Callers must check the result with `isErrorObject()`.

```typescript
import {
  annotatedFunction,
  createErrorObject,
  FeaturesContext,
  Config,
  isErrorObject,
} from '@node-in-layers/core'
import { z } from 'zod' // Zod v4

export const create = (context: FeaturesContext<Config, any>) => {
  const hello = annotatedFunction(
    {
      functionName: 'hello',
      domain: 'greetings',
      description: 'Greets a user by name.',
      args: z.object({ name: z.string() }),
      returns: z.object({ greeting: z.string() }),
    },
    (args, crossLayerProps) => {
      const log = context.log.getInnerLogger('hello', crossLayerProps)
      if (!args.name) {
        const errorObject = createErrorObject(
          'NAME_REQUIRED',
          'A name is required'
        )
        log.error('Name is required', errorObject)
        return errorObject
      }
      log.info('Greeting user', { name: args.name })
      return { greeting: `Hello ${args.name}` }
    }
  )

  return { hello }
}

const result = await context.features.greetings.hello({ name: 'World' })

// Result type is automatically Response<{ greeting: string }>
if (isErrorObject(result)) {
  throw new Error(result.error.message)
}

console.info(result.greeting) // "Hello World"
```

> Use Zod 4 explicitly. Using `annotatedFunction` is highly encouraged for building features the right way.

### Wireup-Time Function Logging Controls (`logging` / `withLoggingOptions`)

For sensitive functions (passwords, tokens, API keys, PII), declare a wireup-time logging policy directly on the function so callers cannot accidentally leak secrets:

- On `annotatedFunction`: pass `logging: { ... }` in the props object.
- On plain service/feature/CRUD functions (or wrapping an `annotatedFunction`): use `sanitizeLogging(fn, options?)` for an explicit safe-by-default preset (`omitArgs: true, omitResponse: true`, selectively undone via `includeArgs`, `includeResponse`, `omitArgs: false`, or `omitResponse: false`), or `withLoggingOptions(fn, options)` for explicit per-option configuration.

Supported options (`FunctionLoggingOptions`):

- `ignore: true` — suppress `Executing`/`Executed` wrap logs and OTel wrap payload events while preserving `crossLayerProps`, `functionCallId`, caught exception logs, and OTel spans/metrics.
- `omitData: true` / `omitArgs: true` / `omitResponse: true` — omit args and/or response payloads from wrap logs and OTel wrap events.
- `includeArgs` / `includeResponse` — opt-in allowlists (fail-closed) accepting either dot-path keys (e.g. `['username']`, `['0', '1.username']`) or typed selector functions (`(args) => ({ username: args.username })`, `(res) => (isErrorObject(res) ? { error: res.error.code } : { userId: res.user.id })`).

Runtime per-hop overrides via `crossLayerPropsWithLoggingOverrides(overrides, crossLayerProps)` can further restrict logging for a single call (without leaking to downstream hops), but can never weaken a function's wireup-time policy.
