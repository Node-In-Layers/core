### 1.5. `models/index.ts` — Model Exports

**Description:**
This file exports all models for the domain. Each model must be exported with its plural name for system discoverability.

> **Key Standards/AI Callouts:**
>
> - Always export each model with its plural name.
> - This pattern ensures all models are discoverable and loadable by the system.

```typescript
// We have to export each and every model with the plural name of the model.
export * as CodingKnowledgeBaseEntries from './CodingKnowledgeBaseEntries.js'
```

### 1.6. `models/CodingKnowledgeBaseEntries.ts` — Persistent Model

**Description:**
This file defines the persistent model for knowledge base entries. It uses property creators from `functional-models` to enforce type safety and validation. The `create` function and naming conventions are required by Node In Layers for automatic model loading.

> **Key Standards/AI Callouts:**
>
> - Always use property creators for each field to enforce type safety and validation.
> - The `create` function must be named and exported for system loading.
> - Use plural and singular names for models to avoid naming clashes.

```typescript
import {
  TextProperty,
  DatetimeProperty,
  PrimaryKeyUuidProperty,
  ArrayProperty,
} from 'functional-models'
import { ModelProps } from '@node-in-layers/core'
import { CodingKnowledgeBaseEntry, CodingKnowledgeLibraries } from '../types.js'

/**
 * Database Model for Coding Knowledge Base Entries
 * This create function is required to be called create() so that the system can load it automatically.
 * NOTE: This model does not have any foreign keys.
 * You have to use the fetcher and getModel functions to link to other models. I have them just so you can see them.
 */
export const create = ({ Model, fetcher, getModel }: ModelProps) => {
  return Model<CodingKnowledgeBaseEntry>({
    // This is a required field.
    pluralName: 'CodingKnowledgeBaseEntries',
    // (Optional): But its useful to force the correct creation of a singular name. It does do it automatically behind the scenes most of the time.
    singularName: 'CodingKnowledgeBaseEntry',
    // The namespace should be at least the domain name, but in some cases you may have a namespace+domain if you are worried about clashes
    namespace: 'coding',
    // NOTE: This is not necessary if we use the value id. I put it here so you can see it.
    primaryKeyName: 'id',
    // Each of the type's properties are defined here. There is a whole library of properties in the functional-models library.
    properties: {
      // This creates a uuid automatically for the id.
      id: PrimaryKeyUuidProperty(),
      library: TextProperty({
        required: true,
        choices: Object.values(CodingKnowledgeLibraries),
      }),
      title: TextProperty({ required: true }),
      details: TextProperty({ required: true }),
      tags: ArrayProperty<string>(),
      lastModified: DatetimeProperty({ autoNow: true }),
      createdAt: DatetimeProperty({ autoNow: true }),
    },
  })
}
```
