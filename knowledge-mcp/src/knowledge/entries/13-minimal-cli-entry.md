### Entry/Bin Minimal CLI Entry Example

Entries are the only place you should handle CLI args, environment, or direct user interaction. Keep them thin—just grab args, call a feature, and log output. Here is a real example using the normal `environment`-only pattern:

```typescript
// bin/coding.ts
#!/usr/bin/env tsx
import { isErrorObject, loadSystem } from '@node-in-layers/core'

const main = async () => {
  const system = await loadSystem({
    environment: 'dev',
  })
  // Example: Call a feature and print the result
  // Features return Response<Output>: either the success output or an ErrorObject.
  const result = await system.features.coding.getCodeLibraryKnowledgeBase(
    'node-in-layers'
  )
  if (isErrorObject(result)) {
    console.error(result.error.message)
    process.exit(1)
  }
  console.info(JSON.stringify(result, null, 2))
}

main()
```

> **AI CALLOUT:** Never put business logic in entries. They should only handle input/output and call features. This keeps your system testable and maintainable. Always use `console.info` for meaningful outputs, and use the logger for internal details. Feature results are `Response<Output>`. Check `isErrorObject(result)` before treating the result as success data.
