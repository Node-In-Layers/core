### 1.4. `types.ts` — Types and Contracts

**Description:**
This file defines all types, enums, and contracts for the domain. Types are always exported at the bottom. AI comments explain the use of Readonly, LayerFunction, Response, and export conventions.

> **Key Standards/AI Callouts:**
>
> - Use `Readonly` for all types to enforce immutability.
> - Use `LayerFunction` to ensure all functions accept `crossLayerProps` for traceability.
> - Service functions return the success type and throw on failure.
> - Feature functions return `Promise<Response<Output>>`. `Response<Output>` is `XOR<Output, ErrorObject>`: either the success output **or** an `ErrorObject`.
> - `annotatedFunction()` automatically wraps the declared `returns` schema with `Response`.
> - Export all types at the bottom of the file for discoverability.
> - Define one config slice type per domain: `{ myDomain: { ... } }`.

```typescript
import { LayerFunction, Response } from '@node-in-layers/core'

export enum CodingKnowledgeLibraries {
  nodeInLayers = 'node-in-layers',
  functionalModels = 'functional-models',
  nodeInLayersData = 'node-in-layers-data',
  nodeInLayersExpress = 'node-in-layers-express',
}

// AI: One config slice type per domain. Inner shape is CodingConfig['coding'].
export type CodingConfig = Readonly<{
  coding: Readonly<{
    librariesPath: string
  }>
}>

// AI: This is a type, that we will later create a model for, so we can save in a database.
// AI: Notice that we are using Readonly<{}> for our types.
export type CodingKnowledgeBaseEntry = Readonly<{
  id: string
  library: CodingKnowledgeLibraries
  title: string
  details: string
  tags: string[]
  lastModified: Date
  createdAt: Date
}>

// AI: "DomainServices" is the type that is produced by a services factory
export type CodingServices = Readonly<{
  // AI: If you use the LayerFunction<> type, it automatically adds the CrossLayerProps to the end of the function. This is needed for tracing throughout the system.
  // AI: Services return the success type. On failure they throw a JavaScript Error.
  readCodeDescriptionFile: LayerFunction<
    (codingLibrary: CodingKnowledgeLibraries) => Promise<string>
  >
}>

// AI: "DomainServicesLayer" is the type that another service/feature uses to explicitly say it uses this service
export type CodingServicesLayer = Readonly<{
  coding: CodingServices
}>

// AI: "DomainFeatures" is the type that is produced by a features factory
export type CodingFeatures = Readonly<{
  // I want to provide the AI the ability to see what code libraries are available to it
  // AI: Feature returns are Response<Output>. Callers must check isErrorObject(result).
  listAvailableCodeKnowledgeBases: LayerFunction<
    () => Promise<Response<readonly CodingKnowledgeLibraries[]>>
  >
  // I know that the AI will need the ability to get the specific entries for a library
  getCodeLibraryKnowledgeBase: LayerFunction<
    (
      codingLibrary: CodingKnowledgeLibraries,
      tags?: readonly string[]
    ) => Promise<Response<readonly CodingKnowledgeBaseEntry[]>>
  >
}>

// AI: "DomainFeaturesLayer" is the type that another service/feature uses to explicitly say it uses this feature
export type CodingFeaturesLayer = Readonly<{
  coding: CodingFeatures
}>
```
