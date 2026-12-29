### 4.2. Real-World Example: Advanced CLI Entry

**Description:**
This is a real, production-grade CLI entry file for a YouTube transcription process. It demonstrates argument parsing, system loading, feature invocation, and robust error handling.

> **Key Standards/AI Callouts:**
>
> - Use a shebang and `tsx` for TypeScript executables.
> - Use a main function and check for CLI invocation with `es-main`.
> - Parse arguments with a library (e.g., `argparse`) for clarity and safety.
> - Load the system using the correct config/environment.
> - Call features only—never put business logic in the entry.
> - Use `console.info`/`console.error` for user-facing output; handle errors and exit codes explicitly.

```typescript
#!/usr/bin/env tsx

import esMain from 'es-main'
import { ArgumentParser } from 'argparse'
import * as core from '@node-in-layers/core'
import { SystemConfig } from '../src/types.js'
import { System } from '../src/system/types.js'

// AI: Use argparse.
const _parseArguments = () => {
  const parser = new ArgumentParser({
    description: 'Executes YouTube transcription process for a given job ID.',
  })
  parser.add_argument('environment', {
    help: 'The environment for the service.',
  })
  parser.add_argument('jobId', {
    help: 'The ID of the transcription job to process.',
  })
  return parser.parse_args()
}

const main = async () => {
  const args = _parseArguments()

  console.info(`Starting YouTube transcription process for job: ${args.jobId}`)

  // AI: Load the system, and cast it as a system object, which shows the types of the entire system.
  const system = (await core.loadSystem<SystemConfig>({
    environment: args.environment,
  })) as unknown as System

  // AI: Handle SIGINT / SIGTERM so interrupted processes dispose cleanly in inverse order.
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
      // AI: This runs a feature.
      const result =
        await system.features.pipelines.executeYoutubeTranscription(args.jobId)

      if (core.isErrorObject(result)) {
        console.error('YouTube transcription returned an error:', result)
        process.exitCode = 1
        return
      }

      console.info(
        `YouTube transcription completed successfully for job: ${args.jobId}`
      )
    })
    .catch(error => {
      console.error('Error executing YouTube transcription:', error)
      process.exitCode = 1
    })
    .finally(async () => {
      process.off('SIGINT', onShutdownSignal)
      process.off('SIGTERM', onShutdownSignal)
      // AI: Always dispose the system in .finally() so layers tear down cleanly in inverse order.
      await system.dispose()
    })
}

if (esMain(import.meta)) {
  main()
}
```
