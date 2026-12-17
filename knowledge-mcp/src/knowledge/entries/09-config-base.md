### 2.1. Minimal (Real-World) `config.base.mts` Example

This is a real, production-ready minimal config. Use this as your starting point for any Node In Layers system.

Compose `SystemConfig` with `ConfigWith` in `src/types.ts`, then type `config.base.mts` against that type.

```typescript
// src/types.ts
import { ConfigWith } from '@node-in-layers/core'
import { CodingConfig } from './coding/types.js'

export type SystemConfig = ConfigWith<[CodingConfig]>
```

```typescript
// AI:
import { CoreNamespace, LogFormat, LogLevelNames } from '@node-in-layers/core'
// AI: We should only use this if we are dealing with a backend system.
import { DataNamespace } from '@node-in-layers/data'
import * as nilData from '@node-in-layers/data'
// AI: We should only use RestApi if we have an express server.
import { RestApiNamespace } from '@node-in-layers/rest-api'
import * as restApiExpress from '@node-in-layers/rest-api/express/index.js'
import * as backendLogging from '@internal/logging/index.js'

import { SimpleServerConfig } from '@l4t/mcp-ai'

import { SystemConfig } from './src/types'
import * as coding from './src/coding/index.js'
import * as api from './src/api/index.js'
import * as mcpServer from './src/mcp-server/index.js'

const core = {
  // AI: The domains are loaded here in order from top to bottom.
  domains: [
    // AI: Only need if we use data.
    nilData,
    restApiExpress,
    // AI: We created some helpful logging functionalities.
    backendLogging,
    // AI: This is just an example app
    coding,
    mcpServer,
    // AI: This is just an example app for an api express server.
    api,
  ],
  // AI: The layers are loaded from left to right, except when its an array. That is a composite layer.
  layerOrder: ['services', 'features', ['entries', 'express']],
  logging: {
    logLevel: LogLevelNames.trace,
    logFormat: LogFormat.json,
    customLogger: backendLogging.createCustomLogger(),
  },
  // AI: This sets the default model factory for database backends..
  modelFactory: '@node-in-layers/data',
  // AI: This should probably always be true. It automatically creates CRUD operations for all models.
  modelCruds: true,
  // AI: This is an example of creating multi-database systems, where for this situation the logging app uses a different database than the main app, note "logDatabase"
  customModelFactory: {
    // AI: Domain
    ['logging']: {
      // AI: The model's name: ['namespace', 'databaseNameListedBelow']
      LogMessages: ['@node-in-layers/data', 'logDatabase'],
    },
  },
}

// AI: This is for @node-in-layers/data.
const data = {
  databases: {
    default: {
      datastoreType: 'memory', // AI: mongo, postgres, etc.
    },
    // AI: Multi-database configuration
    logDatabase: {
      datastoreType: 'memory',
    },
  },
}

const logging = {
  colorized: false,
  databaseLogging: false,
  consoleLogging: true,
}

const express = {
  port: 3000,
  urlPrefix: '/api/v1/',
  logging: {
    requestLogLevel: LogLevelNames.info,
    responseLogLevel: LogLevelNames.info,
  },
  jsonBodySizeLimitInMb: 10,
  encodedBodySizeLimitInMb: 10,
}

const mcpServer: Omit<SimpleServerConfig, 'tools'> = {
  name: 'my-mcp-server',
  version: '1.0.0',
  server: {
    connection: {
      type: 'cli',
    },
  },
}

// AI: Actually create the config as a default exported function
export default (): SystemConfig => ({
  // AI: Override this.
  environment: 'base',
  // AI: The name of our system.
  systemName: 'praxis-sphere/backend',
  [CoreNamespace.root]: core,
  [DataNamespace.root]: data,
  [RestApiNamespace.express]: express,
  logging,
  mcpServer,
})
```

**AI CALLOUT:** Real systems require detailed config for logging, databases, APIs, and more. Use this as your reference for production-grade systems. Always keep config organized, DRY, and environment-safe. Compose `SystemConfig` with `ConfigWith` so domain slices stay typed.
