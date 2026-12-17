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
