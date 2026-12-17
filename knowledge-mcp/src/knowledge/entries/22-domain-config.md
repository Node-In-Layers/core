Add billing domain config. One type. Export the framework config object with a schema for the loaded config.

```typescript
// src/billing/types.ts
export type BillingConfig = Readonly<{
  billing: Readonly<{
    invoiceCurrency: string
    invoicePrefix: string
  }>
}>
```

```typescript
// src/billing/config.ts
import { z } from 'zod'

export const schema = z.looseObject({
  billing: z.object({
    invoiceCurrency: z.string(),
    invoicePrefix: z.string(),
  }),
})
```

```typescript
// src/billing/index.ts
export const name = 'billing'
export * as services from './services.js'
export * as features from './features.js'
export * as config from './config.js'
```
