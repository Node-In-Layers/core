To understand a real Node In Layers domain, here is the exact, production-grade implementation of the `@coding` domain. All AI comments are preserved to explain the rationale and standards for each file.

> **Key Standards/AI Callouts:**
>
> - Always export each layer (services, features, models) as named exports.
> - The `name` export must be unique within the system.
> - Never use default exports for layers—this is how the loader discovers your domain.
> - Export `config` the same way when the domain has a config schema.

```typescript
export const name = 'coding'
export * as services from './services.js'
export * as features from './features.js'
export * as models from './models/index.js'
export * as config from './config.js'
```
