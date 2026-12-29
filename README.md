# Node In Layers

![Unit Tests](https://github.com/node-in-layers/nil-core/actions/workflows/ut.yml/badge.svg?branch=main)
[![Coverage Status](https://coveralls.io/repos/github/Node-In-Layers/nil-core/badge.svg?branch=main)](https://coveralls.io/github/Node-In-Layers/nil-core?branch=main)

<img src="./public/nil.png" width="160" height="150" />

Rapid, batteries included, opinionated web development (and others) with functional node.

[Guides and How-Tos](https://www.nodeinlayers.com/guides)

[API Documentation](https://node-in-layers.github.io/core)

Node in layers is a system for building applications and systems that maximizes expandability, maximum code reuse, and consistent enterprise level thinking. This system comes from a lifetime of solving the same problems again and again, and having to pivot, integrate some other technology and change a system again and again.

Node in Layers is made up of opt-in packages that create the "batteries included" feel.
[Available Official Packages](https://www.nodeinlayers.com/packages)

## Table of Contents

- [Get Started Fast](#get-started-fast)
  - [Installing the toolkit](#installing-the-toolkit)
  - [Creating a new full system (MCP backend + React frontend + SDK, all with authentication)](#creating-a-new-full-system-mcp-backend--react-frontend--sdk-all-with-authentication)
  - [Creating a basic system for simple scripts](#creating-a-basic-system-for-simple-scripts)
- [Quick About](#quick-about)
  - [The Batteries Included](#the-batteries-included)
  - [IONSH Opinions](#ionsh-opinions)
- [How A Node In Layers System is Built.](#how-a-node-in-layers-system-is-built)
  - [Cohesive Domains (formerly Apps)](#cohesive-domains-formerly-apps)
  - [Systemic Architecture](#systemic-architecture)
- [The Primary Layers](#the-primary-layers)
  - [Globals - The Everywhere Layer](#globals---the-everywhere-layer)
  - [Entries - The starting points](#entries---the-starting-points)
  - [Honorable Mentions](#honorable-mentions)
  - [More Layers](#more-layers)
  - [Composite Layers](#composite-layers)
  - [How To Implement Composite Layers](#how-to-implement-composite-layers)
- [The Different Phases of Systems (The Times)](#the-different-phases-of-systems-the-times)
  - [The Phases in Detail](#the-phases-in-detail)
- [Using a Node In Layers System](#using-a-node-in-layers-system)
- [Configuration](#configuration)
  - [Creating a Domain Config](#creating-a-domain-config)
  - [Using a Domain Config](#using-a-domain-config)
  - [Composing a SystemConfig object across a whole system](#composing-a-systemconfig-object-across-a-whole-system)
- [Logging](#logging)
  - [Important: Pass CrossLayerProps between functions at the end](#important-pass-crosslayerprops-between-functions-at-the-end)
  - [Example](#example)
  - [How to Sanitize A Function's Logs](#how-to-sanitize-a-functions-logs)
  - [How To Reduce What is Logged](#how-to-reduce-what-is-logged)
  - [OpenTelemetry Support (optional)](#opentelemetry-support-optional)
- [Models](#models)
  - [Creating Models](#creating-models)
  - [Models AutoLoaded For Services and Features](#models-autoloaded-for-services-and-features)
- [System Design](#system-design)
  - [Cohesive Layers In Action](#cohesive-layers-in-action)
  - [Terminology](#terminology)
  - [Domain and Layer Loading](#domain-and-layer-loading)
  - [Naming Standards](#naming-standards)
- [Some Gotchas](#some-gotchas)
  - [Do just-in-time configuring and memoization](#do-just-in-time-configuring-and-memoization)
- [Additional Noteworthy Features](#additional-noteworthy-features)
  - [Annotated Functions](#annotated-functions)
  - [Pluggable Model CRUDS Factories](#pluggable-model-cruds-factories)
- [MCP Development Server](#mcp-development-server)
  - [Quick Start](#quick-start)
- [FAQ](#faq)

# Get Started Fast

The best way to get started is to use the [Node in Layers Toolkit](https://github.com/Node-In-Layers/nil-toolkit) which provides the ability to create systems, add domains and add models across a system.

## Installing the toolkit

```bash
npm i -g @node-in-layers/toolkit@latest
```

## Creating a new full system (MCP backend + React frontend + SDK, all with authentication)

```bash
nil-toolkit create-system my-demo-system typescript
```

## Creating a basic system for simple scripts

```bash
nil-toolkit create-basic my-basic-system
cd myBasicSystem
```

# Quick About

## The Batteries Included

- REST Backend (Model/Controller)
- Fully featured ORM database system inspired by Django, with support for opensearch, mongo, dynamodb, postgres, sqlite and mysql
- Can be used on Backends, Frontends, and SDK/Clients.
- AI MCP Ready. (Check out our MCP development server below)

## IONSH Opinions

Don't be offended by our unhumble opinions, because everyone has them. Just know they give us a wide structure to lean on to produce rapidly.

- Code needs to be developed, really really fast, optimizing as we go where we know matters, and then further optimizing later.
- Creating systems that use a consistent, cohesive, and documented structure is awesome.
- Immutable and functional code is better than other code, in 99% of cases.
- A regular boring React frontend with a regular boring REST backend, is truly good enough for 99% of situations.
- Auto create boilerplate whenever possible, and keep this system not hard to setup/build/understand/maintain (_cough_ Nextjs)
- Dependency injection, saves lives.

# How A Node In Layers System is Built.

Node In Layers provides all of the frameworky stuff so that you can focus on the problem you are trying to solve or opportunity you are trying to seek. In order to do that, there are two concepts that are used heavily

1. Cohesion
1. Layers

## Cohesive Domains (formerly Apps)

Similar to Python's Django or the Ruby on Rails framework, Node In Layers follows a cohesive "domain" pattern. What this means, is that code is easy to find and understand where it goes, not just by its "categorical structural" nature (is this a model, view or controller?) but by what code it "belongs" near.

An example is "auth". All code related to authentication and users, could go into an "domain" called "auth". That way, if you want to know where authentication is happening, take a look at the "auth" layer.

### Namespaces - The name of a domain.

Domains can and should have simple names. Example: `auth`. However for package creators, consider using a namespace to group domains that are part of a package.
A namespace is both a simple domain name, as well as a domain name that has a prefix with a package name on it.

An example:

```typescript
// This is the name of this overall package, but it doesn't define a specific domain.
const packageName = '@node-in-layers/core'

// These are domains within the package itself.
const abcDomain = '@node-in-layers/core/abc'
const xyzDomain = '@node-in-layers/core/xyz'
```

## Systemic Architecture

After an extensive development career looking for the best methods, and trying to keep up with the rate of change, eventually one will stumble upon the reality that nearly systems follow predictable structures. One of these structures follows the natural course of how a parts within a system works together, as well as where the complicated and easy parts are. The trouble in most systems is that complexity and known troublesome code concepts are embedded throughout the application rather than putting them in well-defined areas that can be understood and maintained.

A well organized system tends to be defined in "layers", where parts of the system are designed to speak to certain other parts of the system.

When a system is designed from the start using distinct layers, it makes it really easy to reuse code, as well as refactor when real world situations change.

# The Primary Layers

Node In Layers comes with 5 layers out of the box (but more can be created). They are the following:

- Globals
- Services
- Features
- Entries

## Globals - The Everywhere Layer

Node In Layers is a dependency injection framework as well as an opinionated framework that heavily suggests how code should be organized and initiated. There are items that exist throughout a system that every single layer uses. Configurations, environment variables, etc.

Unlike every other layer in Node In Layers, this "globals" layer is a special "layer." This layer is made widely available throughout the system, and has no namespaces. (Therefore be careful of collisions).

Simply create a constructor function in a domain's `globals.ts` file, and it will create the dependencies at the beginning of runtime, and then distributed up the domain stack.

### Services - The Outside World Communicators

When a system needs to no longer operate in "abstract land", you have something we call services. These are the functions that communicate out into the world and have to deal with the most complicated, uncontrolled, state and situations. These functions, if not handled carefully, are the most dangerous parts of the system because any changes, can often lead to costly refactors. "Want to switch from sqlite to mongo? Good luck".

### Features - The primary purposes of a system

Every system has features. A feature is ultimately made up of multiple steps laid out in a sequence. They are most often the things that people say the system does. "It can create a user" - therefore create "createUser". In this area of the code, one step follows another and many things are accomplished in one go. The sum of those steps together make up a whole. Something to be keenly aware of is that features are business specific so they don't include any code that relates to exactly how that feature gets executed.

## Entries - The starting points

In order to kick off a feature, you need a place to do it. Command lines, web application endpoints, cloud serverless handlers. The same feature can be run from multiple locations. Any code that is related to how specifically parts of your system will run, we call "entries".

One example is Express server code. There is considerable plumbing to get an express server to work (domains, routers, controllers). This plumbing code is used to create multiple entry points into the code via a listening server that has multiple endpoints.

## Honorable Mentions

### Models - Data Enhanced

Models are a first class concept in Node In Layers, and is described fully below.

### Utils - The Math Functions

There is abstract "math" like code, that could be reused in any number of systems, features and applications. Things like a "list". We call them "utilities". These can be used anywhere in the system, so we congregate them into `utils.ts` files.

### Libs - The Reusable Business Bricks

There are low level small functions that take one thing and give you something else. It is always very specific to a business problem, but it's something that could conceivably be used again and again.

"Parse the customer id from this JSON Order".

These functions, either combine things and produce one thing, or make many things from one thing, or they take one thing and convert it into something else. Transforms is a probably the best technical word but we just call them "libs". One thing to note, every function of the libs layer, does "one primary thing" and should be as small as reasonable. Too many steps can (but not always) indicate it might be a feature.

### "Where Does The Code Go?"

![Decision Chart](./docs/layers-decision-chart.drawio.svg)

## More Layers

In addition to the default layers, Node In Layers allows you to create new layers and place them where you want. Our ONLY requirement, is that default layers that are loaded (services, features, entries) must be above one another. Other than that, you can create layers below, above, or in between these.

## Composite Layers

Layering by its nature is a vertical stack approach. Each layer sits on top of each other, and only has access to what is below it.

However, sometimes there is a need to create a layer via combining multiple smaller layers. This creates a single horizontal layer. We call these composite layers.

#### Vertical Layers

```
[ Layer 1 ]
[ Layer 2 ]
[ Layer 3 ]
```

#### Composite Layers (Horizontal Layers)

```
                [ Layer 1 ]
[ Sub-Layer 1 ][ Sub-Layer 2][ Sub-Layer 3]
                [ Layer 3 ]
```

This is very easy to accomplish in this package.

## How To Implement Composite Layers

When you create your configuration file you use the `layerOrder` property to identify your layers. You can also add in arrays within this array, that has a list of names. This will load each of those layers and combine them together.

Note: In a standard functional way, the composite layers are loaded one at a time, and only have access to the previous layer information. This is to prevent cyclical references, which are an indication of a design that needs to be reworked. Unlike vertical layers which ONLY have access to what is below it, composite layers have access to everything to the left of them and just below. This will be explained below.

### How Composite Layers Are Loaded And What They Have Access To.

Imagine you have the following system.

```
                [ Layer 3 ]
[ Sub-Layer 1 ][ Sub-Layer 2][ Sub-Layer 3]
                [ Layer 1 ]
```

There are 3 layers here. 1, 2, and 3.
1 and 3 are normal layers, while layer 2 is a composite layer, composed of 3 composite-layers.

1. Layer 1 is loaded first, then layer 2, and then layer 3.
2. When layer 2 is being loaded it is loaded from left to right.
3. Sub-Layer 1, then Sub-layer 2, then Sub-layer 3.
4. All of layer 2 has access to layer 1. However, the sub layers only have access to the sub-layers that are before it. (But they have access to all of the layers before it).
5. Once layer 2 is finished, layer 3 is loaded, and has access to each of the components of layer 2.

So...

- Sub-Layer 1 only has access to Layer 1
- Sub-Layer 2 has access to Sub-Layer 1 as well as Layer 1
- Sub-Layer 3 has access to Sub-Layers 1 and 2, as well as Layer 1

# The Different Phases of Systems (The Times)

Node in layers systems have different phases that are important to orient ones thinking about.

1. Runtime Phase - When the process starts
2. Load System Phase - When the system loads the framework including configurations
3. Primary Feature Execution Phase - The primary feature that is executed. In the case of APIs it is "listening".
4. Request Phase - When the system receives a request from the outside. (API specific)
5. Stop Phase - When the system has completed its functionality and is now "cleaning up" and closing.

```mermaid
flowchart TB
  subgraph Runtime["1. Runtime Phase (runtimeId)"]
    Load["2. Load System Phase<br/>loadSystem() and config validation"]
    subgraph Primary["3. Primary Feature Execution Phase (functionCallId)"]
      Exec["Primary feature executes (or API listens)"]
      Request["4. Request Phase (APIs Only)<br/>Handles each incoming external request"]
      Exec -.->|API request| Request
    end
    Stop["5. Stop Phase<br/>Cleanup and shutdown"]

    Load --> Primary --> Stop
  end

  style Request stroke-dasharray: 5 5
```

## The Phases in Detail

### Runtime Phase

Runtime, encapsulates the entirety of a single process being executed. For systems that use separate processes, a new runtime phase is created. The runtime phase has a `runtimeId` which is both located in the Context's constants `context.constants.runtimeId` as well as in the ids section of logs.

### Load System Phase

Load System Phase occurs when the `loadSystem()` function is being executed. During this time, the system exercises every domain's layer factory functions, and its important that side effects remain limited. State and state management should also be at a minimum. For example, when inside a features' create function, there should be no code that checks external state. However, it could be a good idea to further validate a configuration (beyond the built in capabilities explained below).

```typescript
// /src/myDomain/features.ts
const create = context => {
  // DONT DO THIS
  const result = checkADatabase()

  // This is ok
  _validateMyConfigFurther()

  const _validateMyConfigFurther = () => {
    // context.config...
    const bad = false
    if (bad) {
      throw new Error('My config is wrong')
    }
  }

  const myFunction = () => {}

  return {
    myFunction,
  }
}
```

Side effects should be exclusively done at `Primary Features Execution Time`.
When this phase has completed, the system is ready, and can respond to execution of entries, features and services. (or other layers)

### Primary Features Execution Phase

The majority of the system's time is spent in the primary feature execution phase. After the system has been loaded, and all of the domains and layers are now configured and ready to go. This phase is distinguished in logs by the `functionCallId` at the top of the `ids` property.

### Request Phase (APIs Only)

In APIs, when a client makes a request to the server, a new phase occurs. This occurs within the primary features execution phase. Information about this phase is made available in the [NIL Rest API Package](https://github.com/Node-In-Layers/nil-rest-api) and the [NIL MCP Package](https://github.com/Node-In-Layers/mcp-server) via the `requestId`.

### Stop / Dispose Phase

When a system finishes executing (or receives a shutdown signal), the top-level caller tears down all loaded layers by awaiting `system.dispose()`.

#### Defining `dispose` on a Layer

Any domain layer factory (`create(context)`) may optionally return a `dispose` method (`() => void | Promise<void>`) alongside its layer functions. Because `DomainLayer.create` returns `MaybePromise<DisposableLayer<TLayer>>`, you do not need to expose `dispose` on your public consumer layer interface (`MyServices`, `MyFeatures`, etc.):

```typescript
// /src/myDomain/services.ts
import { DisposableLayer, ServicesContext } from '@node-in-layers/core'
import { MyServices, MyConfig } from './types.js'

const create = (
  context: ServicesContext<MyConfig>
): DisposableLayer<MyServices> => {
  const connection = createConnection(context.config)

  const getData = async (id: string) => connection.fetch(id)

  const dispose = async () => {
    await connection.close()
  }

  return {
    getData,
    dispose,
  }
}

export { create }
```

#### Inverse Teardown Order

`system.dispose()` tears down layers sequentially in the **exact inverse order** in which they were loaded:

- **Outer order — reverse layers** (composite layers are loaded left-to-right and disposed right-to-left). For example, with `layerOrder: ['services', 'features', ['entries', 'express']]`, disposal runs `express` -> `entries` -> `features` -> `services`.
- **Inner order — reverse domains** (LIFO). Within each layer, the last domain loaded is disposed first and the first domain loaded is disposed last.
- Layers and domains that do not define `dispose` are cleanly skipped.
- Higher layers' `dispose()` functions may safely call lower-layer services that have not yet been disposed (for example, flushing state during `features` teardown before `services` closes database connections).

#### Strict Isolation

- `system.dispose()` is attached **only** to the top-level object returned by `loadSystem()`. It is never placed on any layer's `context`.
- Each layer's `dispose` function is captured internally into a private LIFO stack during `loadSystem()` and stripped before the layer is merged into any context or returned on `system[layer][domain]`. No domain or layer can ever see or invoke another layer's `dispose`.

#### Error Handling & Logging Configuration

- `system.dispose()` is idempotent — calling it multiple times or concurrently resolves once teardown completes and executes each layer's `dispose()` at most once.
- Both synchronous throws and asynchronous rejections inside a layer's `dispose()` are caught, converted to an `ErrorObject` (`DISPOSE_ERROR`), logged, and teardown continues for all remaining layers.
- Dispose log levels are configurable under `config['@node-in-layers/core'].logging.dispose`:

```typescript
const config = {
  environment: 'production',
  systemName: 'my-system',
  '@node-in-layers/core': {
    // ...
    logging: {
      logLevel: LogLevelNames.info,
      logFormat: LogFormat.json,
      dispose: {
        logLevel: LogLevelNames.debug, // default: debug (set to LogLevelNames.silent to disable)
        errorLogLevel: LogLevelNames.error, // default: error (set to LogLevelNames.silent to disable)
      },
    },
  },
}
```

#### Fail-Fast After Disposal

Once a layer/domain has been disposed (and once `system.dispose()` completes), every function on the disposed system — including log-wrapped functions, `ignoreLayerFunctions`-ignored functions, model CRUD functions, `getModels`, `getServices`, and `getFeatures` — fails fast by throwing `Error('System has been disposed. Load a new system with loadSystem().')`. A disposed system cannot be reused; call `loadSystem()` again to create a new system.

# Using a Node In Layers System

The standard way to run a Node In Layers system from a CLI script or entrypoint is to parse CLI arguments, call `loadSystem()`, invoke your primary feature, handle `ErrorObject` results and unexpected exceptions, and always tear down the system with `await system.dispose()` inside `.finally(...)`.

Below is a representative `./bin/call-a-feature.mts` script:

```typescript
#!/usr/bin/env tsx
import esMain from 'es-main'
import { ArgumentParser } from 'argparse'
import { isErrorObject, loadSystem } from '@node-in-layers/core'
import { System, SystemConfig } from '../src/types.js'

const parseArguments = () => {
  const parser = new ArgumentParser({
    description: 'Run a Node In Layers feature for a given environment.',
  })
  parser.add_argument('environment', {
    help: 'The environment configuration to load (e.g. local, staging, prod).',
  })
  return parser.parse_args()
}

const main = async () => {
  const args = parseArguments()
  const system = (await loadSystem<SystemConfig>({
    environment: args.environment,
  })) as unknown as System

  const onShutdownSignal = (signal: NodeJS.Signals) => {
    console.info(`Received ${signal}, disposing system...`)
    system.dispose().finally(() => {
      process.exit(0)
    })
  }
  process.once('SIGINT', onShutdownSignal)
  process.once('SIGTERM', onShutdownSignal)

  await Promise.resolve()
    .then(async () => {
      const result = await system.features.myDomain.myFeature({
        // feature input props
      })

      if (isErrorObject(result)) {
        console.info(JSON.stringify(result, null, 2))
        process.exitCode = 1
        return
      }

      console.info(JSON.stringify(result, null, 2))
    })
    .catch(error => {
      console.error('Unhandled error executing feature:', error)
      process.exitCode = 2
    })
    .finally(async () => {
      process.off('SIGINT', onShutdownSignal)
      process.off('SIGTERM', onShutdownSignal)
      await system.dispose()
    })
}

if (esMain(import.meta)) {
  main()
}
```

> **Note:** Setting `process.exitCode = 1` instead of calling `process.exit(1)` inside `.then()` or `.catch()` guarantees that `.finally()` finishes executing `await system.dispose()` so database pools, sockets, and other resources close cleanly before the process exits. Registering `SIGINT` and `SIGTERM` handlers that call `system.dispose()` ensures interrupted or long-running processes (such as servers or CLI commands stopped with Ctrl+C) tear down all layers cleanly in inverse order without duplicating per-domain cleanup calls—and because `system.dispose()` is idempotent, concurrent calls from a signal handler and `.finally()` safely share the same teardown.

# Configuration

A primary feature of Node in Layers is handling configurations across many domains. Each domain can provide a zod schema that is then validated at system load time. This method also works and handles the `@node-in-layers/secrets` package which provides secrets handling for backend systems.

A config object takes the following form

```typescript
{
  schema: ZodType
}
```

NOTE: Important. It is important that the schema uses the `z.looseObject()`. The overall object that is being validated by the framework is the entire config object. It should silently ignore any keys it doesn't know about. Feel free to strictly enforce within that domain.

## Creating a Domain Config

### Create a Domain specific config type and a schema.

```typescript
// ./myDomain/types.ts
import { z } from 'zod'

export type BillingConfig = Readonly<{
  billing: Readonly<{
    invoiceCurrency: string
    invoicePrefix: string
  }>
}>
```

If you need to access the internal type of billing you can easily do `BillingConfig["billing"]`

### Create a config object

There are two ways to create a config object for a Domain. 1. You can create it directly in the "index.ts" file for the domain, which is good for small configs. 2. You can create a dedicated config.ts file that can be expanded.

#### A small config example

```typescript
// ./myDomain/index.ts
export * as features from './features.js'
export * as services from './features.js'
export const name = 'myDomain'
export const config = {
  schema: z.looseObject({
    billing: z.object({
      invoiceCurrency: z.string(),
      invoicePrefix: z.string(),
    }),
  }),
}
```

#### A Larger config example

```typescript
// ./myDomain/index.ts
export * as features from './features.js'
export * as services from './features.js'
export * as config from './config.js'
export const name = 'myDomain'
```

```typescript
// ./myDomain/config.ts
import { z } from 'zod'

export const schema = z.looseObject({
  billing: z.object({
    invoiceCurrency: z.string(),
    invoicePrefix: z.string(),
    // insert alot more.
  }),
})
```

## Using a Domain Config

```typescript
// myDomain/services.ts
import { ConfigWith } from '@node-in-layers/core'
import { BillingConfig } from './types.js'

export const create = (
  context: ServicesContext<ConfigWith<[BillingConfig]>>
) => {
  return {
    getInvoicePrefix: () => context.config.billing.invoicePrefix,
  }
}
```

## Composing a SystemConfig object across a whole system

You can create a single type that defines the configuration structure, by importing the domain configurations individually and then composiing them with the `ConfigWith<[]>` type.

```typescript
// src/types.ts
import { ConfigWith } from '@node-in-layers/core'
import { BillingConfig } from './billing/types.js'
import { DataConfig } from './data/types.js'

export type SystemConfig = ConfigWith<[BillingConfig, DataConfig]>
```

# Logging

Node in layers, has a built in enterprise tracing level logging system. Every function for every domain and layer is automatical wrapped with log messages. These log messages not only state which function has been called, but also the inputs and results of every function. To create comprehensive tracing, ids can be passed from layer to layer, which are then combined together as a stack which will show the execution path of an entire system.

## Important: Pass CrossLayerProps between functions at the end

To make this work every function is automatically passed a CrossLayerProps argument at the end of the function. The only requirement to have tracing of execution from top to bottom, is to pass this CrossLayerProps between features/services at the very end of each function call. <b>If you do not pass the CrossLayerProps between feature/service calls, ids will not flow across.</b>

## Example

If you wish to create additional log messages, you can use:

```typescript
const log = context.log.getInnerLogger('yourFunctionName', crossLayerProps)
log.info('A log inside')
```

If you want to instrument work within a function, prefer `getInnerLogger()` and then use:

```typescript
const log = context.log.getInnerLogger('reconcileInvoice', crossLayerProps)

await log.wrapStep(
  () => {
    return context.services.billing.validateInvoice(payload, crossLayerProps)
  },
  {
    args: [payload],
  }
)

await log.wrapFunctionCall(
  'saveInvoice',
  async saveLog => {
    saveLog.info('Persisting invoice')
    return context.services.billing.saveInvoice(payload, crossLayerProps)
  },
  {
    args: [payload],
  }
)
```

```typescript
// A service
const create = context => {
  // If this function is called, logs above and below are created
  const myService = (
    arg: string,
    crossLayerProps?: CrossLayerProps
  ): Promise<string> => {
    return Promise.resolve().then(() => {
      const log = context.log.getInnerLogger('myService', crossLayerProps)
      log.trace('A log message within the function')
      return `Hello ${arg}`
    })
  }
  return {
    myService,
  }
}

// A feature
const create = context => {
  // If this function is called, logs above and below are created
  const myFeature = (crossLayerProps?: CrossLayerProps): Promise<string> => {
    return context.services.aService.myService('World', crossLayerProps)
  }
  return {
    myService,
  }
}
```

## How to Sanitize A Function's Logs

Because cross layer logging occurs by default, some functions it is not desirable to have the Args and Results of payloads logged. The easiest way to do this is to "sanitize" the logging capabilities of the function, and only open up the few Args and Presults that one may want to see in the logs.

This is done through logging policies directly applied to the function.

These policies are inspected when layers are loaded and act as a **non-negotiable ceiling**: callers can never weaken them, and `crossLayerProps` tracing, `functionCallId`, exception logs, and OTel spans/metrics keep working normally.

### `sanitizeLogging()` — Safe by Default (Recommended)

Use `sanitizeLogging(fn, options?)` when a function handles sensitive data. With no options, it presets `{ omitArgs: true, omitResponse: true }` so neither inputs nor outputs are logged (while still logging that the function ran):

```typescript
import { sanitizeLogging, CrossLayerProps } from '@node-in-layers/core'

const rotateApiKey = sanitizeLogging(
  async (
    props: { accountId: string; currentSecret: string },
    crossLayerProps?: CrossLayerProps
  ) => {
    return { newSecret: 'sk_live_...' }
  }
)
```

This will log that the function was called, but will never log what was passsed in or returned from the function.

You can then selectively **"undo"** parts of the preset with options. For example, opting only safe fields back in while everything else stays omitted (fail-closed):

```typescript
import {
  sanitizeLogging,
  isErrorObject,
  CrossLayerProps,
} from '@node-in-layers/core'

// 1. Allow only `username` in args; `password` is never logged,
//    and the response (e.g. access/refresh tokens) stays omitted.
const login = sanitizeLogging(
  async (
    props: { username: string; password: string },
    crossLayerProps?: CrossLayerProps
  ) => {
    return { user: { id: 'u-1' }, accessToken: 'secret-jwt' }
  },
  {
    includeArgs: ['username'],
  }
)

// 2. Use typed selector functions for fine-grained allowlisting on both sides.
const loginWithAuditFields = sanitizeLogging(
  async (
    props: { username: string; password: string },
    crossLayerProps?: CrossLayerProps
  ) => {
    return { user: { id: 'u-1' }, accessToken: 'secret-jwt' }
  },
  {
    includeArgs: props => ({ username: props.username }),
    includeResponse: res =>
      isErrorObject(res)
        ? { errorCode: res.error.code }
        : { userId: res.user.id },
  }
)

// 3. Re-enable full args while keeping only the response sanitized.
const getSecretById = sanitizeLogging(
  async (secretId: string, crossLayerProps?: CrossLayerProps) => {
    return { secretValue: 'top-secret' }
  },
  {
    omitArgs: false,
  }
)
```

Options you can pass to `sanitizeLogging(fn, options?)`:

- `includeArgs` / `includeResponse`: Opt-in allowlist (dot-path strings like `['username']`, `['0', '1.username']`, `['user.id']`, or a typed selector function). Providing an allowlist automatically undoes the corresponding `omitArgs` / `omitResponse` preset so only the allowed fields are logged. Anything not opted in—or any selector that throws—fails closed.
- `omitArgs: false` / `omitResponse: false` (or `omitData: false`): Explicitly re-enable full logging for that side.
- `ignore: true`: Suppress `Executing …` / `Executed …` wrap logs and OTel wrap payload events completely while preserving `crossLayerProps`, caught exception logs, and OTel spans/metrics.

### Sanitizing `annotatedFunction()`

Pass `logging` directly in `annotatedFunction` props (or wrap an annotated function with `sanitizeLogging(fn, options?)`—all Zod `schema`, `functionName`, and `domain` metadata is preserved):

```typescript
import { annotatedFunction, isErrorObject } from '@node-in-layers/core'
import { z } from 'zod'

const login = annotatedFunction(
  {
    functionName: 'login',
    domain: 'auth',
    args: z.object({ username: z.string(), password: z.string() }),
    returns: z.object({ userId: z.string(), accessToken: z.string() }),
    logging: {
      includeArgs: ['username'],
      includeResponse: res =>
        isErrorObject(res)
          ? { errorCode: res.error.code }
          : { userId: res.userId },
    },
  },
  async ({ username, password }, crossLayerProps) => {
    return { userId: 'u-1', accessToken: 'secret-jwt' }
  }
)
```

### `withLoggingOptions()` — Explicit Per-Option Control

If you want normal logging by default and only want to configure specific options without the `sanitizeLogging` presets, use `withLoggingOptions(fn, options)`:

```typescript
import { withLoggingOptions } from '@node-in-layers/core'

const healthCheck = withLoggingOptions(
  async (crossLayerProps?: CrossLayerProps) => ({ ok: true }),
  { ignore: true }
)
```

## How To Reduce What is Logged

### Per-Hop Runtime Overrides (`crossLayerPropsWithLoggingOverrides`)

Callers can also restrict logging for a **single downstream call** without affecting other callers or leaking down the chain:

```typescript
import { crossLayerPropsWithLoggingOverrides } from '@node-in-layers/core'

const nextProps = crossLayerPropsWithLoggingOverrides(
  {
    omitArgs: true, // or omitData, omitResponse, ignore, includeArgs, includeResponse
  },
  crossLayerProps
)
await context.services.myDomain.myService(payload, nextProps)
```

This can be useful for functions that take extremely large arguments or create large responses that ultimately produce too much data to be usable.

Runtime overrides are automatically stripped before entering the callee (so they apply to that hop only) and **can only further restrict** a function's wireup-time policy—never widen it.

### Silencing Noisy Functions in Config (`logging.ignoreLayerFunctions`)

It is possible to completely silence logging from Domains, Layers and individual functions, whether or not you own them or they are packages that are you using.

This is done through the `logging.ignoreLayerFunctions` property in the config.

There are 2 ways to silence.

1. Using string keys.
2. Using objects.

Both approaches follow the same hierarchy—**domain → layer → function** (matching the `logger` field `<domain>:<layer>:<function>` in log output)—and you can mix them freely in the same `ignoreLayerFunctions` object.

#### 1. Using String Keys

Use dot-delimited string keys (`<domain>`, `<domain>.<layer>`, `<domain>.<layer>.<function>`), or `*` as a wildcard for any layer. The domain segment must match the domain's exact exported `name` (for example, `'@node-in-layers/rest-api/express'`).

```typescript
import { CoreNamespace } from '@node-in-layers/core'

const config = {
  // ...
  [CoreNamespace.root]: {
    // ...
    logging: {
      // ...
      ignoreLayerFunctions: {
        // Ignore an entire domain across all layers
        myDomainToCompletelyIgnore: true,

        // Ignore an entire layer in a domain
        '@node-in-layers/rest-api/express.express': true,

        // Ignore a single function in a layer (sibling functions still log)
        'internalClient.services.getClient': true,

        // Ignore a function (or model CRUDs) across all layers using `*`
        'myDomain.*.noisyHelper': true,
        'myDomain.*.Users': true,

        // Ignore a single model CRUD operation
        'myDomain.services.Users.search': true,
      },
    },
  },
}
```

#### 2. Using Objects

Nest objects by `domain` → `layer` (or `'*'`) → `function` (and optionally `model` → `operation` for model CRUDs). Setting a layer to `true` ignores the entire layer; nesting specific function names ignores **only** those functions while sibling functions continue to log normally.

```typescript
import { CoreNamespace } from '@node-in-layers/core'

const config = {
  // ...
  [CoreNamespace.root]: {
    // ...
    logging: {
      // ...
      ignoreLayerFunctions: {
        // Ignore an entire domain across all layers
        myDomainToCompletelyIgnore: true,

        '@node-in-layers/rest-api/express': {
          // Ignore all functions in the `features` layer
          features: true,

          // Ignore only `addRoute` in the `express` layer (other express functions still log)
          express: {
            addRoute: true,
          },
        },

        myDomain: {
          // Ignore a function across all layers using `*`
          '*': {
            noisyHelper: true,
          },

          // Ignore a single model CRUD operation (other CRUD ops and regular services still log)
          services: {
            Users: {
              search: true,
            },
          },
        },
      },
    },
  },
}
```

## OpenTelemetry Support (optional)

You can send the framework’s logs, spans, and metrics to OpenTelemetry so they show up in OTel-backed tools (Jaeger, Tempo, Elastic, etc.). The existing NIL tracing model (ids + `crossLayerProps`) stays the same; OTel is just another place to see it.

### 1. Install OpenTelemetry APIs (required)

NIL’s OTel integration talks to the OTel APIs; you bring the concrete SDK and exporters. At minimum you need `@opentelemetry/api` 1.10 or newer. Logs live on that package’s `logs` export.

```bash
npm install @opentelemetry/api
```

### 2. Install a Node SDK and exporters (Node backend example)

For a typical Node backend that exports traces/logs/metrics over OTLP HTTP:

```bash
npm install \
  @opentelemetry/sdk-node \
  @opentelemetry/sdk-logs \
  @opentelemetry/exporter-trace-otlp-http \
  @opentelemetry/exporter-logs-otlp-http \
  @opentelemetry/exporter-metrics-otlp-http
```

You can use any OTel setup (NodeSDK, manual providers, auto-instrumentation, etc.) as long as it registers global providers on `@opentelemetry/api`. Register the logger provider with `logs` from that package. A provider registered only on `@opentelemetry/api-logs` does not receive framework logs.

### 3. Configure core logging and explicitly wire exporters (config files)

All OTel integration on the NIL side is driven by `config[CoreNamespace.root].logging`. You also own the lifecycle of your OTel SDK/exporters. A simple Node config might look like:

```typescript
// /config.base.mts
import { CoreNamespace, LogFormat, LogLevelNames } from '@node-in-layers/core'
import { NodeSDK } from '@opentelemetry/sdk-node'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http'
import { BatchLogRecordProcessor } from '@opentelemetry/sdk-logs'
// Optional: add a metric exporter as needed.
// import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http'
// import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'

// Exported so it can be reused from other entrypoints if needed.
export const setupOtel = () => {
  const sdk = new NodeSDK({
    traceExporter: new OTLPTraceExporter({
      // Or read from env: OTEL_EXPORTER_OTLP_ENDPOINT, etc.
      url:
        process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT ??
        'http://localhost:4318/v1/traces',
    }),
    logRecordProcessors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url:
            process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT ??
            'http://localhost:4318/v1/logs',
        }),
      }),
    ],
    // metricReader: new PeriodicExportingMetricReader({
    //   exporter: new OTLPMetricExporter({}),
    // }),
  })

  // Start the SDK as part of your normal config/bootstrap path.
  void sdk.start()
  return sdk
}

export default () => {
  // Ensure exporters are created as part of the normal setup process,
  // rather than being implicitly created by NIL.
  setupOtel()

  return {
    systemName: 'your-system-name',
    [CoreNamespace.root]: {
      logging: {
        logLevel: LogLevelNames.info,

        // Send logs both to console (JSON) and to OpenTelemetry
        logFormat: [LogFormat.json, LogFormat.otel],

        // OpenTelemetry settings for this system
        otel: {
          serviceName: 'your-system-name',
          version: '1.0.0',

          // Enable OTel logs (used by LogFormat.otel)
          logs: { enabled: true },

          // Optional: enable spans and metrics for wrapped layer functions
          trace: { enabled: true },
          metrics: { enabled: true },
        },
      },
    },
  }
}
```

When `loadSystem()` runs, it:

- Creates the OTel services domain.
- Wires NIL’s internal OTel helpers based on `logging.otel`
- Makes `context.services['@node-in-layers/core/otel']` available to layers (trace/metrics/logs helpers).

### 4. What actually gets sent to OpenTelemetry

- **Logs** (via `LogFormat.otel`):

  - Every framework log is forwarded to OTel with:
    - `body` = log message
    - `severityNumber` / `severityText` mapped from NIL `logLevel`
    - `traceId` / `spanId` from the active span when tracing is enabled
    - Attributes (flat, not nested JSON blobs):
      - Framework envelope: `id`, `logger`, `environment`, `logLevel`, `message`, `datetime`
      - `domain`, `layer`, `function`, `model` when present on the log message
      - Correlation ids from `logMessage.ids` as **`id_<key>`** (e.g. `id_requestId`, `id_functionCallId_2`) — never capped
      - `args`, `result`, `error`, and other custom top-level fields — capped via `logging.maxLogSizeInCharacters` only

- **Spans** (optional, via `runWithTraceAndMetrics`):

  - One active span per wrapped layer function (`features:domain:function`, etc.).
  - SpanKind: **SERVER** for `entries` / `features`, **CLIENT** for `services`.
  - Span attributes: `id_*` correlation keys plus `domain`, `layer`, `function`.
  - Optional **span events** (`nil.execute.start` / `nil.execute.end`) with capped `args`/`result` when wrap logging runs (additive; Executing/Executed logs unchanged).

- **Metrics** (optional, via `runWithTraceAndMetrics`):
  - `layer.function.duration` (histogram, ms)
  - `layer.function.calls`, `layer.function.success`, `layer.function.errors` (counters; errors include `error.code` when known)

### 5. Grafana / Loki correlation (Mongo log parity)

When logs land in Loki via an OTel pipeline, use the same mental model as Mongo log search:

| Goal                                   | LogQL (examples)                                                     |
| -------------------------------------- | -------------------------------------------------------------------- |
| Anchor on a business id                | `{service_name="..."} \| json \| id_requestId="<uuid>"`              |
| Search when you do not know the id key | `{service_name="..."} \|~ "<uuid>"` (matches anywhere on the line)   |
| Jump from log to trace                 | Use `trace_id` on the log row (OTel export) with Tempo “trace by id” |
| Anchor on NIL log id                   | `id="<log-message-uuid>"` in json parsed attributes                  |

`trace_id` (OTel) and `id_*` (NIL business ids) coexist on the same row; prefer `id_requestId` (or your primary id) for product correlation, and `trace_id` for distributed trace drill-down.

### 6. W3C baggage via `crossLayerProps.logging.otel` (opt-in)

Baggage is **not** merged into `logging.ids`. It lives under `crossLayerProps.logging.otel.baggage` and only propagates when you enable:

```typescript
logging: {
  otel: {
    forwardBaggage: true,
    // trace / logs / metrics as before
  },
}
```

**Replace semantics:** each hop that forwards baggage must supply the full `logging.otel` object you want downstream (keys are not merged across hops).

```typescript
import {
  crossLayerPropsWithOtelBaggage,
  getOtelBaggageFromCrossLayerProps,
} from '@node-in-layers/core'

// At the HTTP edge (your code — core does not call propagation.extract):
const props = crossLayerPropsWithOtelBaggage(
  { tenantId: 'acme', experiment: 'b' },
  incomingCrossLayerProps
)
await features.myFeature.run(input, props)

// Before outbound HTTP from a layer:
const baggage = getOtelBaggageFromCrossLayerProps(crossLayerProps)
```

Public OTel surface from core: `OTEL_ID_ATTRIBUTE_PREFIX` from `@node-in-layers/core` (re-exported `./otel/libs.js`). Baggage helpers are on the main `./libs.js` export.

Your OpenTelemetry SDK and exporters decide where this data goes (OTLP, vendor backend, etc.). NIL forwards structured logs, `id_*` attributes, layer identity, and optional baggage based on configuration.

# Models

Models in Node in Layers are a first class concept. What this means, is that many, if not most, systems are built around data, and therefore the use of Models is anticipated and made as easy as possible with Node In Layers.

With just a bit of configuration and convention, models are automatically configured and loaded and access is easy. Other additional modules such as the `@node-in-layers/data` package, take this to the next level by providing automatic REST for all the models.

## Creating Models

You can create models for a domain by creating a directory called "models" and inside placing one model per file. Like so:

```
/src/transportation/models/
/src/transportation/models/index.ts
/src/transportation/models/aircrafts.ts
/src/transportation/models/vehicles.ts
```

When the models are loaded at run time, the index.ts file is examined for each of the model constructors. It should look like...

```typescript
export * as Aircrafts from './aircrafts'
export * as Vehicles from './vehicles'
```

This way the system can do...

```typescript
domains.yourDomain.models.Aircrafts.create()
```

If this index.ts file does not exist, and does not export your model, it is not read into the system.

Model files should look like this:

```typescript
// /src/transportation/models/Vehicle.ts
import {
  ModelFactory,
  Orm,
  TextProperty,
  PrimaryKeyUuidProperty,
} from 'functional-models'
import { ModelProps } from '@node-in-layers/core'
import { Vehicle } from '../types'

/* From types.ts
type Vehicle = Readonly<{
  id: string,
  make: string,
  model: string,
  color: string,
}>
 */

/**
 * Your factory function to create your model.
 * @param props - You get a ModelFactory, a ModelFetcher, and a getModels() function, all of which can be used to create your model.
 */
const create = ({ Model, fetcher, getModels }: ModelProps) => {
  return Model({
    pluralName: 'Vehicles',
    namespace: 'transportation',
    properties: {
      id: PrimaryKeyUuidProperty(),
      make: TextProperty({ required: true }),
      model: TextProperty({ required: true }),
      color: TextProperty({ required: true }),
    },
  })
}
export { create }
```

NOTE: This is a simplified version just to show the file and folder structure, a full description of models and modeling can be found elsewhere.

## Models AutoLoaded For Services and Features

Models are predominantly used in services and features, so they are therefore automatically implemented, wrapped and placed in each. This will now be explained.

### ModelFactory

The ModelFactory is the base object that creates models. By default, Node In Layers uses `import { Model } from 'functional-models'`. This provides basic Modelling functionality, but does not provide an ORM by default. This is to accommodate both front ends and backends, or other situations where the system isn't using the CRUDS functionality of modeling.

However, a system can define a different ModelFactory that can provide extended functionality by modifying the configuration file. You can change both the default ModelFactory that all models receive and the ModelFactory for specific Models. This is common in multiple datastore situations.

Here is an example where `@node-in-layers/data` is used to provide a backend database, therefore overriding the default ModelFactory. The value is a namespace, that will exist with a services context, that has a `getModelProps(context: string)` function.

```javascript
// /config.prod.mjs
import { CoreNamespace } from '@node-in-layers/core/index.js'
import { DataNamespace } from '@node-in-layers/data/index.js'

// Core configurations
const core = {
  domains: await Promise.all([
    import('@node-in-layers/data/index.js'),
    import('./src/my-custom-model-factory/index.js'),
    import('./src/my-auth/index.js'),
    import('./src/my-app/index.js'),
  ]),
  layerOrder: ['services', 'features', 'entries'],
  logging: {
    logLevel: 'debug',
    logFormat: 'full',
  },
  // Optional: Overrides the default
  modelFactory: '@node-in-layers/data',
  // Needed for orm features. (Described below)
  modelCruds: true,
  // Optional: Used for a multi-database situation.
  customModelFactory: {
    // Which namespace has the model/s we want to override?
    ['my-auth']: {
      // Which namespace has the services that contains our override?
      Users: 'custom-namespace/app',
      // Optional Form: First argument is the namespace, the rest are arguments that can be passed in. In this case, we are choosing a different datastore with @node-in-layers/data
      Keys: ['@node-in-layers/data', 'namedDatastore'],
    },
  },
}

// @node-in-layers/data configuration
const data = {
  databases: {
    default: {
      datastoreType: 'memory',
    },
    namedDatastore: {
      datastoreType: 'dynamo',
    },
  },
}

export default () => ({
  systemName: 'my-example-system',
  environment: 'prod',
  [CoreNamespace.root]: core,
  [DataNamespace.root]: data,
})
```

#### NOTE: Model Loading Order

You need to know that loading domains in order will affect the ability to reference other models. So if your model has a reference to another model, that model needs to be in a domain loaded before your domain. The one exception to this, is if your model is within the same domain.

Here is an example of both a model that needs a model from a previously loaded domain and the same domain:

```typescript
// /src/transportation/models/Vehicle.ts
import {
  ModelFactory,
  Orm,
  TextProperty,
  PrimaryKeyUuidProperty,
} from 'functional-models'
import { ModelProps } from '@node-in-layers/core'
// Business domain is loaded before transportation
import { Vendor } from '../business/types'
import { Vehicle, Driver } from '../types'

const create = ({ Model, fetcher, getModel }: ModelProps) => {
  return Model({
    pluralName: 'Vehicles',
    namespace: 'transportation',
    properties: {
      id: PrimaryKeyUuidProperty(),
      // NOTE: Vendors is a function that gets the model
      make: ModelReference<Vendor>(getModel('business', 'Vendors'), {
        required: true,
      }),
      model: TextProperty({ required: true }),
      color: TextProperty({ required: true }),
      // Drivers model is in the same domain.
      driver: ModelReference<Driver>(getModel('transportation', 'Drivers')),
    },
  })
}
export { create }
```

#### NOTE: Custom Model Factories and Models

You'll notice above that the custom model factory was created and provided in a different domain, that exists BEFORE our models. This is extremely important. Models are loaded just before services, so that they can be provided to services. This means that any custom `getModelProps(storeName: string)` function must exist in a services prior to the currently being loaded services.

### Services

Services have access to models in two different ways automatically.

1. Accessing models directly
1. Automatically generated CRUDS wrappers for models. (orm only)

#### Accessing Models Directly

Service layers can get direct access to models through the context. It takes this format
`context.models[AppNamespace].getModels().ModelPluralName`

Here is an example of this in action.

```typescript
import { ModelType } from 'functional-models'
import { Config } from '@node-in-layers/core'

type ModelCrud = {
  getModel: Function
  create: Function
  retrieve: Function
  update: Function
  delete: Function
  search: Function
}
type Vehicle = {}

type ModelContext<T extends object = object> = {
  getModels: () => T
}

type TransportationModels = ModelContext<{
  ['transportation']: {
    Vehicles: ModelType<Vehicle>
  }
}>

const services = {
  create: (context: ServicesContext<Config, TransportationModels>) => {
    const myServiceThatNeedsModels = (v: Vehicle) => {
      const instance = context.models.transportation
        .getModels()
        .Vehicles.create(v)
      return instance.validate()
    }

    return {
      myServiceThatNeedsModels,
    }
  },
}
```

#### Automatically Generated CRUDS Wrappers

The common way of accessing models, is through wrappers that are automatically built to expose a CRUDS api on a model. NOTE: This occurs when the system has been configured to have an ORM (unlike most frontends). This is shown below.

Features can use these wrappers without having to know anything about "models", by just passing the data. This creates a streamline approach to exposing models all the way up to entries / such as a REST API. This same concept is applied at the features level (described below), so that there is a pathway from top to bottom to CRUDS models, <b>without having to write a bunch of boilerplate common in other systems like Django</b>.

You can access the wrappers by doing the following:
`context.services[AppNamespace].cruds.ModelPluralName`

Each of these models contains the following functions:

```typescript
const create = (data: object) => Promise<object>
const retrieve = (id: PrimaryKeyType) => Promise<object|undefined>
const update = (id: PrimaryKeyType, data: object) => Promise<object>
const delete = (id: PrimaryKeyType) => Promise<void>
const search = (ormSearch: OrmSearch) => Promise<object>
const getModel = () => OrmModel<object>
```

### Features

Models are directly accessible by features, as well as through any service wrappers. Wrappers are only available when the system is configured to have an orm (shown down below).

Included out of the box for orm systems, are feature level wrappers that wrap over the service wrappers, giving access to the CRUDS API higher than features. (Such as entries and REST apis).

This can be access by doing...

`context.features[AppNamespace].cruds.ModelPluralName`

### Configuring System for ORM Models

In order to enable service and feature CRUDS automatically the core configuration needs to have `modelCruds:true`. This is shown below:

```javascript
// /config.prod.mjs
import { CoreNamespace } from '@node-in-layers/core/index.js'
import { DataNamespace } from '@node-in-layers/data/index.js'

// Core configurations
const core = {
  domains: await Promise.all([
    import('@node-in-layers/data/index.js'),
    import('./src/my-custom-model-factory/index.js'),
    import('./src/my-auth/index.js'),
    import('./src/my-app/index.js'),
  ]),
  layerOrder: ['services', 'features', 'entries'],
  logging: {
    logLevel: 'debug',
    logFormat: 'full',
  },
  //
  modelFactory: '@node-in-layers/data',
  // Optional: True gives CRUDS, False/Undefined does not
  modelCruds: true,
}

// @node-in-layers/data configuration
const data = {
  databases: {
    default: {
      datastoreType: 'memory',
    },
  },
}

export default () => ({
  systemName: 'my-example-system',
  environment: 'prod',
  [CoreNamespace.root]: core,
  [DataNamespace.root]: data,
})
```

# System Design

## Cohesive Layers In Action

Here is an example file breakdown for a coehsive layered ecommerce system that is written in typescript.

```
# User / auth things
/src/auth

/src/auth/features.ts
/src/auth/index.ts
/src/auth/libs.ts
/src/auth/services/index.ts
/src/auth/services/socialMedia.ts
/src/auth/services/local.ts

# Reusable code related to currencies.
/src/currency

/src/currency/index.ts
/src/currency/libs.ts
/src/currency/services.ts

# Things related to inventory
/src/inventory

/src/inventory/features.ts
/src/inventory/index.ts
/src/inventory/libs.ts
/src/inventory/services/index.ts
/src/inventory/services/models/Inventories.ts
/src/inventory/services/models/InventoryChecks.ts
```

## Terminology

### System

The singular complete unit of computer code with implementations

### Package

A collection of domains.

### Domain

A highly cohesive grouping of code that adds features and capabilities to the overall system. This is the primary area where "like" business functionality lives.

> **Deprecation:** The `App` type and `core.apps` config key are deprecated aliases for `Domain` and `core.domains`. New code should use `domains` / `Domain`.

### Layer

Code that fills a categorical need. Either entries/libs/utils/features/services

### Model

An abstract description of a type of data. Similar to the idea of a class.

## Domain and Layer Loading

The system is started up according to the configuration file for your server. Inside the configuration you specify the order of the domains via `core.domains`, and the order of the layers via `core.layerOrder`. This allows you to customize and create new layers, as well as put your domains at whatever layer you decide.

Each domain is loaded in order, and each layer within that domain is loaded in order. This increasing stack of layer dependencies, are provided to each loaded layer, so that they have full access to the layers they are supposed to and the domains that have come before it.

### IMPORTANT

Domains must be named uniquely across the system. Otherwise there will be name/layer collisions. As a result the system will check if a non unique name is found, and then an exception is thrown at system start.

## Naming Standards

### Directories

The `src/` directory should contain sub-folders that are domains, and should generally be singular, unless it doesn't read well. Example: `src/auth` or `src/inventories`.

Inside of these domain folders, there should be the layers of the domain, which can either be a single file for relatively small layers: `src/auth/services.ts` or a directory that has files under it for larger layers: `src/auth/services/index.ts`. Note: There should always be an index.ts in the domain folder and any layer folder.

# Some Gotchas

## Do just-in-time configuring and memoization

Because this framework, loads all of the layers at runtime, there are many situations where it is best to not configure things until they are needed. An example would be a database connection. Instead of configuring this connection in the base level of a `create()` function, it is often better to create a function inside of `create()` that the other functions use, when they are actually needed. And then further, memoizing that function call so that subsequent calls get the same object again and again.

The biggest reason for this is Load System performance as well as Execution/Request time performance.

## Example:

```typescript
import {
  memoizeValue,
  memoizeValueSync,
  ServicesContext,
  CrossLayerProps,
} from '@node-in-layers/core'

export const create = (context: ServicesContext<MyConfig>) => {
  // Sync memoization: only executed once on first call; subsequent calls return the cached config.
  const _getConfig = memoizeValueSync(() => {
    const dbConfig = context.config.myDomain.database
    return {
      connectionString: `postgres://${dbConfig.host}:${dbConfig.port}/${dbConfig.name}`,
      poolSize: dbConfig.poolSize ?? 10,
    }
  })

  // Async memoization: only executed once on first call (safe under concurrent calls via AsyncLock);
  // subsequent calls resolve to the same cached database connection.
  const _getDbConnection = memoizeValue(async () => {
    const { connectionString, poolSize } = _getConfig()
    return connectToDatabase(connectionString, { poolSize })
  })

  const findUserById = async (
    id: string,
    crossLayerProps?: CrossLayerProps
  ) => {
    const db = await _getDbConnection()
    return db.query('SELECT * FROM users WHERE id = $1', [id])
  }

  return {
    findUserById,
  }
}
```

# Additional Noteworthy Features

## Annotated Functions

Node-in-layers provides a function `annotatedFunction()` that is extremely useful for building consumable living APIs.
This functionality is heavily recommended for feature level functions.

This function AUTOMATICALLY accounts for crossLayerProps as a last optional argument to the function as well that the output could be the type you describe OR an ErrorObject type.

Here is an example:

```typescript
// ./src/myDomain/features.ts
import { annotatedFunction, isErrorObject } from '@node-in-layers/core'

const create = (context: FeaturesContext<Config, MyServicesContext>) => {
  const hello = annotatedFunction(
    {
      functionName: 'hello',
      domain: 'myDomain',
      description:
        'This is my function, there are many like it, but this one is mine.',
      args: z.object({
        myArgument: z.string(),
      }),
      returns: z.object({
        output: z.string(),
      }),
    },
    (args, crossLayerProps) => {
      return {
        output: `Hello ${args.myArgument}`,
      }
    }
  )

  return {
    hello,
  }
}

// This is normally automatically done
const context = {
  features: {
    myDomain: create({}),
  },
}
//
const result = context.features.myDomain.hello({ myArgument: 'World' })

// Result type, automatically an "or" with ErrorObject
if (isErrorObject(result)) {
  throw new Error('There was an error')
}

console.info(result.output) // "Hello World"
```

NOTE: The reason why an object is enforced for input AND output, is it sets up a layer function to be exported and described in an OpenAPI format, or exported via an AI MCP layer.

## Pluggable Model CRUDS Factories

When configuring the `@node-in-layers/core` module, you can specify a `modelCrudsFactory` in the configuration. This factory is used by the framework whenever it generates `cruds` functions for your `functional-models`. This is a powerful feature that allows you to inject logic like complex authorization frameworks directly into the base CRUD operations without rewriting them.

You can specify a single factory that applies to all models, or use an array of override objects to target specific layers, domains, or even individual models.

Here are a few realistic examples:

### Override for Everything

This approach applies your custom factory to every model generated by the system across all layers.

```typescript
import { CoreNamespace, ModelCrudsFactory } from '@node-in-layers/core'

const myCustomAuthFactory: ModelCrudsFactory = (model, context, options) => {
  // Wrap the model functions here...
  // Example: Return an object with create/retrieve/update/delete
  // that checks permissions before calling the underlying model.
  return myAuthWrappedCruds(model, context, options)
}

export const config = {
  [CoreNamespace.root]: {
    // ...
    modelCruds: true,
    // This will override every single cruds to use this auth wrapping.
    // NOTE: This will be run on every single layer. (So this will auth twice.)
    modelCrudsFactory: myCustomAuthFactory,
  },
}
```

### Override for a Specific Layer

Often, you only want to apply the factory (e.g. authorization checks) at the `services` layer so that the `features` layer is a simple passthrough.

```typescript
export const config = {
  [CoreNamespace.root]: {
    // ...
    modelCruds: true,
    // This will only run the authorization at the features level, and never at the services layer.
    modelCrudsFactory: [
      {
        layer: 'services',
        factory: myCustomAuthFactory,
      },
    ],
  },
}
```

### Override for a Specific Domain or Model

You can get even more granular. Perhaps you only need custom auditing on the `auth` domain, or specific data-masking on the `Users` model.

```typescript
export const config = {
  [CoreNamespace.root]: {
    // ...
    modelCruds: true,
    modelCrudsFactory: [
      // This will only run on the auth domain in the services layer.
      {
        domain: 'auth',
        layer: 'services',
        factory: authDomainFactory,
      },
      // This will only run on the myDomain.Users model on the services layer.
      {
        domain: 'myDomain',
        model: 'Users',
        layer: 'services',
        factory: usersModelFactory,
      },
    ],
  },
}
```

# MCP Development Server

Node In Layers Core ships with an MCP server for AI based development. It provides knowledge entries for the AI to have specific examples of how to work with and manipulate a Node In Layers system. This GREATLY increases the accuracy and understanding of AI working with these systems, making it really easy to add new features, refactor, and make the best use of features.

## Quick Start

You can setup the server by setting up Cursor (or similar) with this configuration.

```json
{
  "mcpServers": {
    "node-in-layers-core": {
      "command": "npx",
      "args": ["-y", "@node-in-layers/core-knowledge-mcp"]
    }
  }
}
```

You can learn more about this here [Knowledge MCP](./knowledge-mcp/README.md)

# FAQ

### How do I prevent the framework from logging large or sensitive arguments or responses?

For functions that handle sensitive data (credentials, tokens, API keys, PII), prefer declaring a wireup-time policy directly on the function with `sanitizeLogging(fn, options?)`, `annotatedFunction({ ..., logging }, impl)`, or `withLoggingOptions(fn, options)` so no caller can accidentally log secrets—see [How to Sanitize A Function's Logs](#how-to-sanitize-a-functions-logs) above.

For a **single downstream call** where you want wrap logs to omit or filter payloads, merge overrides into the `crossLayerProps` you pass using `crossLayerPropsWithLoggingOverrides` from `@node-in-layers/core`:

```typescript
import { crossLayerPropsWithLoggingOverrides } from '@node-in-layers/core'

const myFeature = async (arg, crossLayerProps?) => {
  const next = crossLayerPropsWithLoggingOverrides(
    { omitData: true },
    crossLayerProps
  )
  return context.services.myDomain.myService(arg, next)
}
```

That hop’s wrap logs will still record the layer and function name, but not the `args` or `result` fields. The framework does **not** forward `logging.overrides` to the callee: when the next layer builds props via `createCrossLayerProps`, overrides are stripped so inner functions never receive them and they do not leak down the chain unless you set them again on a later call.
