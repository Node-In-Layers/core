### 1.3. `features.ts` — Features Layer

**Description:**
This file defines the features layer for the domain. Features integrate services and implement business logic. They are always implemented as a closure factory and should never connect to external resources directly.

> **Key Standards/AI Callouts:**
>
> - Always use the context logger for all logging; pass `crossLayerProps` for traceability.
> - Use `error` for critical failures, `debug` for internal feature logic.
> - Features should only call services, never connect to external resources directly.
> - Return pure data structures—never mutate context or state.
> - Feature functions return `Response<Output>`, which is `XOR<Output, ErrorObject>`.
> - Convert JavaScript errors with `createErrorObject()`, log the `ErrorObject`, then return that `ErrorObject`.
> - Services throw. Features catch those throws and return `Response`.
> - Logger methods take a message and then **either** a data object **or** an `ErrorObject`.
> - `annotatedFunction()` automatically wraps the declared result with `Response`.
> - Type `create()` with `ConfigWith<[...]>`, stacking only the domain config slices this layer reads.

```typescript
import { randomUUID } from 'node:crypto'
import {
  ConfigWith,
  CrossLayerProps,
  FeaturesContext,
  Response,
  createErrorObject,
} from '@node-in-layers/core'
import {
  CodingConfig,
  CodingServicesLayer,
  CodingFeaturesLayer,
  CodingFeatures,
  CodingKnowledgeLibraries,
  CodingKnowledgeBaseEntry,
} from './types.js'

export const create = (
  // NOTE: We are going to use the coding services object, so we need to add the layer here to the context which is specific to features.
  context: FeaturesContext<ConfigWith<[CodingConfig]>, CodingServicesLayer>
): CodingFeatures => {
  const _availableLibraries = [CodingKnowledgeLibraries.nodeInLayers]

  const listAvailableCodeKnowledgeBases = async (
    crossLayerProps?: CrossLayerProps
  ): Promise<Response<readonly CodingKnowledgeLibraries[]>> => {
    return Promise.resolve(_availableLibraries)
  }

  // AI: All of these inputs are automatically logged when this function is executed.
  const getCodeLibraryKnowledgeBase = async (
    codingLibrary: CodingKnowledgeLibraries,
    tags?: readonly string[],
    crossLayerProps?: CrossLayerProps
  ): Promise<Response<readonly CodingKnowledgeBaseEntry[]>> => {
    const log = context.log.getInnerLogger(
      'getCodeLibraryKnowledgeBase',
      crossLayerProps
    )
    if (_availableLibraries.includes(codingLibrary) === false) {
      // AI: Feature-level failures return an ErrorObject. That ErrorObject is the Response.
      const errorObject = createErrorObject(
        'CODING_LIBRARY_NOT_FOUND',
        `Coding library ${codingLibrary} not found`,
        { codingLibrary }
      )
      // AI: The logger's second argument is either a data object OR an ErrorObject.
      log.error(`Coding library ${codingLibrary} not found`, errorObject)
      return errorObject
    }

    // AI: Inside of features, use debug for logging.
    // AI: Btw this log message is not needed. Its just for show.
    // AI: This second argument is a data object.
    log.debug('Reading code library', { codingLibrary })
    // AI: ALWAYS pass the crossLayerProps to other features/services or any other layer call.
    // AI: Services throw. Convert that JavaScript error and return the ErrorObject as Response.
    return context.services.coding
      .readCodeDescriptionFile(codingLibrary, crossLayerProps)
      .then(content => {
        return [
          {
            id: randomUUID(),
            library: codingLibrary,
            title: `Code Library: ${codingLibrary} details`,
            details: content,
            tags: ['typescript', 'nodejs', codingLibrary, 'how-to', 'examples'],
            lastModified: new Date(),
            createdAt: new Date(),
          },
        ]
      })
      .catch(error => {
        const errorObject = createErrorObject(
          'CODING_LIBRARY_READ_FAILED',
          `Failed to read coding library ${codingLibrary}`,
          error
        )
        log.error('Failed to read code library', errorObject)
        return errorObject
      })
  }

  return {
    listAvailableCodeKnowledgeBases,
    getCodeLibraryKnowledgeBase,
  }
}
```
