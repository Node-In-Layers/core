### 1.2. `services.ts` — Services Layer

**Description:**
This file defines the services layer for the domain. Services connect to external resources (file systems, databases, APIs) and are always implemented as a closure factory. This pattern ensures context and configuration are available to every service.

> **Key Standards/AI Callouts:**
>
> - Import order: node libraries, third-party libraries, then local libraries.
> - Always use a named export for the `create` function.
> - Use the context logger for all logging; always pass `crossLayerProps` for traceability.
> - Never put business logic here—services are for external connections only.

```typescript
// AI: We should put node libraries at the top.
import fs from 'node:fs'
import path from 'node:path'
// AI: We should then put third party libraries next.
import {
  ConfigWith,
  CrossLayerProps,
  ServicesContext,
  createErrorObject,
} from '@node-in-layers/core'
// AI: Then put our local libraries after that.
import {
  CodingConfig,
  CodingKnowledgeLibraries,
  CodingServices,
} from './types.js'

// AI: If we need to use other services, we would add it to this context after config. Then we can do. context.services.otherService.someFunction()
// AI: Every layer in a system has a create(context) function that is exported. NEVER as a default export. This is how the system knows how to load it.
/**
 * Create a coding service object.
 * @param context
 * @returns
 */
export const create = (
  context: ServicesContext<ConfigWith<[CodingConfig]>>
): CodingServices => {
  const readCodeDescriptionFile = async (
    codingLibrary: CodingKnowledgeLibraries,
    crossLayerProps?: CrossLayerProps
  ) => {
    // AI: If you want to log messages within a function use this function. Also pass the crossLayerProps so that logging flows through.
    const log = context.log.getInnerLogger(
      'readCodeDescriptionFile',
      crossLayerProps
    )
    const filePath = path.join(
      __dirname,
      './libs/templates',
      `${codingLibrary}.md`
    )
    return Promise.resolve()
      .then(() => {
        // AI: Use trace for logging within services.
        log.trace('Reading Code Library File', { filePath })
        const file = fs.readFileSync(filePath, 'utf8')
        log.trace('Reading Code Library File', { filePath })
        return file
      })
      .catch(error => {
        const errorObject = createErrorObject(
          'CODING_LIBRARY_FILE_READ_FAILED',
          `Failed to read coding library file ${codingLibrary}`,
          error
        )
        log.error('Failed to read code library file', errorObject)
        throw error
      })
  }

  return {
    readCodeDescriptionFile,
  }
}
```
