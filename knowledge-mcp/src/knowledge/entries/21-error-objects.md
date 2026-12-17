### Error Objects and `Response`

Node In Layers uses a standardized `ErrorObject` instead of passing raw JavaScript `Error` instances through the system. Convert JavaScript errors with `createErrorObject()`. Check unknown values with `isErrorObject()`. Log failures by passing that `ErrorObject` as the logger's second argument.

Feature functions return `Response<Output>`. That type is `XOR<Output, ErrorObject>`: either the success output **or** an `ErrorObject`. `annotatedFunction()` automatically wraps the declared success result with `Response`.

Services throw JavaScript errors. Features catch those throws, convert them, log them, and return `Response`.

> **Key Standards/AI Callouts:**
>
> - Convert JavaScript errors with `createErrorObject(code, message, error)`.
> - Use `isErrorObject()` when a value might be either a normal result or an `ErrorObject`.
> - Feature returns are `Response<Output>` (`XOR<Output, ErrorObject>`).
> - Services throw. Features return `Response`.
> - `annotatedFunction()` automatically wraps its result with `Response`.
> - Logger methods take a message, then **either** a data object **or** an `ErrorObject`.
> - Prefer creating and logging an `ErrorObject` over logging a raw `Error`.
> - Use `log.error(...)` for failures that stop or change execution.

#### Shape

```typescript
export type ErrorObject = Readonly<{
  error: Readonly<{
    code: string
    message: string
    details?: string
    data?: Record<string, JsonAble>
    trace?: string
    cause?: ErrorObject
  }>
}>

export type Response<R> = XOR<R, ErrorObject>
```

#### Convert JavaScript errors with `createErrorObject()`

```typescript
import { createErrorObject } from '@node-in-layers/core'

const missingLibrary = createErrorObject(
  'CODING_LIBRARY_NOT_FOUND',
  'Coding library functional-models was not found',
  { codingLibrary: 'functional-models' }
)

const readFailure = createErrorObject(
  'CODING_LIBRARY_READ_FAILED',
  'Failed to read coding library node-in-layers',
  new Error('ENOENT: no such file or directory')
)
```

`createErrorObject(code, message, error?)` always returns `{ error: { code, message, ... } }`.

The optional third argument can be:

- a JavaScript `Error` (message becomes `details`; nested `cause` is preserved)
- a string (stored as `details`)
- a plain object (stored as `data` when it is JSON-serializable)
- any other value (stringified into `details`)

#### Detect an `ErrorObject` with `isErrorObject()`

```typescript
import { isErrorObject } from '@node-in-layers/core'

const result =
  await system.features.coding.getCodeLibraryKnowledgeBase('node-in-layers')

if (isErrorObject(result)) {
  // Do something with the error
  return
}

console.info(JSON.stringify(result, null, 2))
```

`isErrorObject()` returns true only when the value has an `error` object with both `code` and `message`. Use it for feature `Response` values and annotated function results.

#### Logging: the second argument is data **or** an error object

Every logger method (`trace`, `debug`, `info`, `warn`, `error`) is:

```typescript
// Data object: normal structured logging
log.debug('Reading code library', { codingLibrary })

// Error object: failures
const errorObject = createErrorObject(
  'CODING_LIBRARY_NOT_FOUND',
  `Coding library ${codingLibrary} not found`
)
log.error(`Coding library ${codingLibrary} not found`, errorObject)
```

#### Services throw

```typescript
return Promise.resolve()
  .then(() => {
    log.trace('Reading Code Library File', { filePath })
    return fs.readFileSync(filePath, 'utf8')
  })
  .catch(error => {
    const errorObject = createErrorObject(
      'CODING_LIBRARY_FILE_READ_FAILED',
      `Failed to read coding library file ${codingLibrary}`,
      error
    )
    log.error('Failed to read code library file', errorObject)
    throw error instanceof Error ? error : new Error(errorObject.error.message)
  })
```

#### Features return `Response<Output>`

```typescript
if (_availableLibraries.includes(codingLibrary) === false) {
  const errorObject = createErrorObject(
    'CODING_LIBRARY_NOT_FOUND',
    `Coding library ${codingLibrary} not found`,
    { codingLibrary }
  )
  log.error(`Coding library ${codingLibrary} not found`, errorObject)
  return errorObject
}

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
```

#### Annotated functions wrap results with `Response`

```typescript
const hello = annotatedFunction(
  {
    functionName: 'hello',
    domain: 'greetings',
    args: z.object({ name: z.string() }),
    // Describe only the success output.
    returns: z.object({ greeting: z.string() }),
  },
  (args, crossLayerProps) => {
    return { greeting: `Hello ${args.name}` }
  }
)

// hello() returns Promise<Response<{ greeting: string }>>
const result = await hello({ name: 'World' })
if (isErrorObject(result)) {
  // Do something if its an error
}
```

**AI CALLOUT:** Services throw JavaScript errors after logging an `ErrorObject`. Features catch those throws and return `Response<Output>`. Callers use `isErrorObject()` to distinguish success data from an `ErrorObject`. Logger methods take either a data object or an `ErrorObject` as the second argument.
