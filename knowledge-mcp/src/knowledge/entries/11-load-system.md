### 3.1. Using `loadSystem` with an Explicit Config (Advanced)

Most of the time you should call `loadSystem` with **only** an `environment`, and let Node In Layers load your config files (e.g., `config.base.mjs`, `config.dev.mjs`) automatically.

For advanced scenarios—such as running two environments side by side, custom unit tests, or special frontend tooling—you can pass an explicit config object:

```typescript
// src/main.ts
import * as config from '../config.base.mjs'
import { loadSystem } from '@node-in-layers/core'

const system = await loadSystem({
  environment: 'prod',
  config: config.default(),
})
```

> **AI CALLOUT:** Only pass a `config` object when you deliberately need to override automatic config loading (tests, multi-env, frontend, etc.). The normal approach is simply `await loadSystem({ environment: 'dev' })`.
