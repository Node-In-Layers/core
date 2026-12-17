### 2.2. Inheritance/Overrides

For environment-specific config, use a robust pattern that clones and merges the base config. This ensures you never mutate the base config and can safely override only what you need.

```typescript
// config.dev.mts
import merge from 'lodash/merge.js'
import cloneDeep from 'lodash/cloneDeep.js'
import { DataNamespace } from '@node-in-layers/data/index.js'
import * as config from './config.base.mts'
import { SystemConfig } from './src/types'

export default (): SystemConfig => {
  const instance = config.default()
  const cloned = cloneDeep(instance)
  return merge(cloned, {
    environment: 'dev',
    [DataNamespace.root]: {
      databases: {
        default: {
          datastoreType: 'mongo',
          host: 'localhost',
          port: 27017,
        },
        logDatabase: {
          // Example: override or add dev-specific database config here
        },
      },
    },
    logging: {
      colorized: true,
      databaseLogging: true,
    },
  })
}
```

> **AI CALLOUT:** Always clone and merge the base config for environment overrides. This pattern prevents accidental mutation, keeps your config DRY, and makes it easy to add or change only what you need for each environment. Never put secrets or credentials in committed config files. Keep the same `SystemConfig` type from `ConfigWith`.
