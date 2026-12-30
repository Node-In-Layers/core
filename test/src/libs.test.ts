import * as chai from 'chai'
import { assert } from 'chai'
import asPromised from 'chai-as-promised'
import { describe, it } from 'mocha'
import z from 'zod'
import {
  combineCrossLayerProps,
  createCrossLayerProps,
  crossLayerPropsWithLoggingOverrides,
  crossLayerPropsWithOtelBaggage,
  getFunctionLoggingOptions,
  getModel,
  getOtelBaggageFromCrossLayerProps,
  getOtelForwardBaggageFromConfig,
  withLoggingOptions,
  sanitizeLogging,
  annotatedFunction,
  errorObjectSchema,
  createErrorObject,
  isErrorObject,
  annotationFunctionProps,
} from '../../src/libs.js'
import {
  getCoreDomains,
  getLogLevelName,
  validateConfig,
  validateDomainConfigs,
  getLayersUnavailable,
  getNamespace,
  DoNothingFetcher,
  getLogLevelNumber,
  isConfig,
} from '../../src/internal-libs.js'
import {
  CoreNamespace,
  CrossLayerProps,
  LogFormat,
  LogLevel,
  LogLevelNames,
} from '../../src'

chai.use(asPromised)

describe('/src/libs.ts', () => {
  describe('#isErrorObject()', () => {
    it('should return true when its an actual ErrorObject', () => {
      const errorObj = createErrorObject('CODE', 'msg')
      assert.isTrue(isErrorObject(errorObj))
    })
    it('should return false if null is passed in', () => {
      // @ts-ignore
      assert.isFalse(isErrorObject(null))
    })
    it('should return false if an object is passed in with "error" but its null', () => {
      // @ts-ignore
      assert.isFalse(isErrorObject({ error: null }))
    })
    it('should return false if undefined is passed in', () => {
      // @ts-ignore
      assert.isFalse(isErrorObject(undefined))
    })
    it('should return false if an object is passed in with "error" but its undefined', () => {
      // @ts-ignore
      assert.isFalse(isErrorObject({ error: undefined }))
    })
    it('should return false if an object is passed in with "error" but its not an object', () => {
      // @ts-ignore
      assert.isFalse(isErrorObject({ error: 'not-an-object' }))
    })
    it('should return false if an object is passed in with "error" but its not a string', () => {
      // @ts-ignore
      assert.isFalse(isErrorObject({ error: 123 }))
    })
    it('should return false if an empty object is passed into error', () => {
      // @ts-ignore
      assert.isFalse(isErrorObject({ error: {} }))
    })
    it('should return false if everything is present but not code', () => {
      const input = {
        error: {
          message: 'msg',
          details: 'details',
          data: { a: 1 },
          trace: 'trace',
          cause: {
            error: {
              code: 'CODE',
              message: 'msg',
            },
          },
        },
      }
      const actual = isErrorObject(input)
      assert.isFalse(actual)
    })
    it('should return false if everything is present but not message', () => {
      const input = {
        error: {
          code: 'CODE',
          details: 'details',
          data: { a: 1 },
          trace: 'trace',
          cause: {
            error: {
              code: 'CODE',
              message: 'msg',
            },
          },
        },
      }
      const actual = isErrorObject(input)
      assert.isFalse(actual)
    })
    it('should return true if only code and message are present', () => {
      const input = {
        error: {
          code: 'CODE',
          message: 'msg',
        },
      }
      const actual = isErrorObject(input)
      assert.isTrue(actual)
    })
  })
  describe('#combineCrossLayerProps()', () => {
    it('should be able to handle extended cross layer props types', () => {
      const normal = {
        logging: {
          ids: [{ requestId: '123' }],
        },
      }
      const extended = {
        requestInfo: {
          requestId: '123',
        },
      }
      const actual = combineCrossLayerProps(normal, extended)
      assert.deepEqual(actual, {
        logging: {
          ids: [{ requestId: '123' }],
        },
        requestInfo: {
          requestId: '123',
        },
      })
    })
    it('should combine when A has no logging, and B has logging', () => {
      const a = {}
      const b = {}
      const expected = { logging: { ids: [] } }
      const actual = combineCrossLayerProps(a, b)
      assert.deepEqual(actual, expected)
    })
    it('should combine cross layer props', () => {
      const a = {
        logging: {
          ids: [{ runtimeId: '209a63e8-3323-4672-8915-3e9c8903e9d3' }],
        },
      }
      const b = {
        logging: {
          ids: [{ requestId: '4e335178-19a3-45f9-9dfe-5431bb19e616' }],
        },
      }
      const expected: CrossLayerProps = {
        logging: {
          ids: [
            {
              runtimeId: '209a63e8-3323-4672-8915-3e9c8903e9d3',
            },
            {
              requestId: '4e335178-19a3-45f9-9dfe-5431bb19e616',
            },
          ],
        },
      }
      const actual = combineCrossLayerProps(a, b)
      assert.deepEqual(actual, expected)
    })
    it('does not forward logging.otel when forwardBaggage is off', () => {
      const a = {
        logging: {
          ids: [],
          otel: { baggage: { stale: 'yes' } },
        },
      }
      const b = {
        logging: {
          ids: [],
          otel: { baggage: { tenant: 'acme' } },
        },
      }
      const actual = combineCrossLayerProps(a, b)
      assert.deepEqual(actual.logging?.otel, { baggage: { stale: 'yes' } })
    })
    it('replaces logging.otel when forwardBaggage is on and B supplies otel', () => {
      const a = {
        logging: {
          ids: [],
          otel: { baggage: { stale: 'yes' } },
        },
      }
      const b = {
        logging: {
          ids: [],
          otel: { baggage: { tenant: 'acme' } },
        },
      }
      const actual = combineCrossLayerProps(a, b, { forwardBaggage: true })
      assert.deepEqual(actual.logging?.otel, { baggage: { tenant: 'acme' } })
    })
    it('keeps base logging.otel when forwardBaggage is on but B has no otel', () => {
      const a = {
        logging: {
          ids: [],
          otel: { baggage: { keep: 'me' } },
        },
      }
      const b = { logging: { ids: [] } }
      const actual = combineCrossLayerProps(a, b, { forwardBaggage: true })
      assert.deepEqual(actual.logging?.otel, { baggage: { keep: 'me' } })
    })
  })
  describe('#getOtelBaggageFromCrossLayerProps()', () => {
    it('returns undefined for missing or empty baggage', () => {
      assert.isUndefined(getOtelBaggageFromCrossLayerProps(undefined))
      assert.isUndefined(getOtelBaggageFromCrossLayerProps({}))
      assert.isUndefined(
        getOtelBaggageFromCrossLayerProps({
          logging: { otel: { baggage: {} } },
        })
      )
    })
    it('returns baggage when present', () => {
      const baggage = { tenant: 'acme' }
      assert.deepEqual(
        getOtelBaggageFromCrossLayerProps({
          logging: { otel: { baggage } },
        }),
        baggage
      )
    })
  })
  describe('#crossLayerPropsWithOtelBaggage()', () => {
    it('sets baggage on logging.otel', () => {
      const actual = crossLayerPropsWithOtelBaggage({ x: '1' })
      assert.deepEqual(actual.logging?.otel, { baggage: { x: '1' } })
    })
    it('removes logging.otel when baggage is undefined', () => {
      const base = crossLayerPropsWithOtelBaggage({ x: '1' })
      const actual = crossLayerPropsWithOtelBaggage(undefined, base)
      assert.isUndefined(actual.logging?.otel)
    })
    it('preserves other logging fields when clearing baggage', () => {
      const input = {
        logging: {
          ids: [{ requestId: 'req-1' }],
          otel: { baggage: { x: '1' } },
        },
      }
      const actual = crossLayerPropsWithOtelBaggage(undefined, input)
      const expected = {
        logging: {
          ids: [{ requestId: 'req-1' }],
        },
      }
      assert.deepEqual(actual, expected)
    })
  })
  describe('#getOtelForwardBaggageFromConfig()', () => {
    it('should return forwardBaggage option when enabled in config', () => {
      const input = {
        environment: 'unit-test',
        systemName: 'nil-core',
        [CoreNamespace.root]: {
          domains: [],
          layerOrder: ['services'],
          logging: {
            logFormat: LogFormat.json,
            logLevel: LogLevelNames.info,
            otel: {
              forwardBaggage: true,
            },
          },
        },
      }
      const actual = getOtelForwardBaggageFromConfig(input)
      const expected = { forwardBaggage: true }
      assert.deepEqual(actual, expected)
    })
    it('should return undefined when forwardBaggage is not enabled in config', () => {
      const input = {
        environment: 'unit-test',
        systemName: 'nil-core',
        [CoreNamespace.root]: {
          domains: [],
          layerOrder: ['services'],
          logging: {
            logFormat: LogFormat.json,
            logLevel: LogLevelNames.info,
          },
        },
      }
      const actual = getOtelForwardBaggageFromConfig(input)
      const expected = undefined
      assert.equal(actual, expected)
    })
  })
  describe('#getLayersUnavailable()', () => {
    it('should throw an exception when passing an unused layer', () => {
      assert.throws(() => {
        getLayersUnavailable(['services', 'features'])('not-real')
      })
    })
    it('should return [] when using [services, features] and features', () => {
      const actual = getLayersUnavailable(['services', 'features'])('features')
      const expected = []
      assert.deepEqual(actual, expected)
    })
    it('should return features when using [services, features] and services', () => {
      const actual = getLayersUnavailable(['services', 'features'])('services')
      const expected = ['features']
      assert.deepEqual(actual, expected)
    })
    it('should return higher when using [services, features, higher] and features', () => {
      const actual = getLayersUnavailable(['services', 'features', 'higher'])(
        'features'
      )
      const expected = ['higher']
      assert.deepEqual(actual, expected)
    })
  })
  describe('#validateConfig()', () => {
    it('should throw an exception when a domain does not have a name', () => {
      assert.throws(() => {
        validateConfig({
          systemName: 'nil-core',
          environment: 'unit-test',
          [CoreNamespace.root]: {
            domains: [
              {
                name: 'testme',
              },
              {} as any,
            ],
            layerOrder: ['services', 'features'],
            logging: {
              logFormat: LogFormat.full,
              logLevel: LogLevelNames.silent,
            },
          },
        })
      }, 'A configured domain does not have a name')
    })
    it('should throw an exception when logLevel is a number', () => {
      assert.throws(() => {
        validateConfig({
          systemName: 'nil-core',
          environment: 'unit-test',
          [CoreNamespace.root]: {
            domains: [
              {
                name: 'testme',
              },
            ],
            layerOrder: ['services', 'features'],
            // @ts-ignore
            logging: { logFormat: LogFormat.full, logLevel: 0 as any },
          },
        })
      })
    })
    it('should throw an exception when layerOrder is not an array', () => {
      assert.throws(() => {
        validateConfig({
          systemName: 'nil-core',
          environment: 'unit-test',
          [CoreNamespace.root]: {
            domains: [
              {
                name: 'testme',
              },
            ],
            layerOrder: 'features' as any,
            logging: {
              logFormat: LogFormat.full,
              logLevel: LogLevelNames.silent,
            },
          },
        })
      })
    })
    it('should throw an exception when layerOrder is missing', () => {
      assert.throws(() => {
        validateConfig({
          systemName: 'nil-core',
          environment: 'unit-test',
          // @ts-ignore
          [CoreNamespace.root]: {
            domains: [
              {
                name: 'testme',
              },
            ],
            logging: {
              logFormat: LogFormat.full,
              logLevel: LogLevelNames.silent,
            },
          },
        })
      })
    })
    it('should throw an exception when domains is missing', () => {
      assert.throws(() => {
        validateConfig({
          systemName: 'nil-core',
          environment: 'unit-test',
          // @ts-ignore
          [CoreNamespace.root]: {
            layerOrder: ['services', 'features'],
            logging: {
              logFormat: LogFormat.full,
              logLevel: LogLevelNames.silent,
            },
          },
        })
      })
    })
    it('should accept deprecated apps when domains is absent', () => {
      assert.doesNotThrow(() => {
        validateConfig({
          systemName: 'nil-core',
          environment: 'unit-test',
          [CoreNamespace.root]: {
            apps: [{ name: 'legacy' }],
            layerOrder: ['services', 'features'],
            logging: {
              logFormat: LogFormat.full,
              logLevel: LogLevelNames.silent,
            },
          },
        })
      })
    })
    it('getCoreDomains prefers domains over deprecated apps', () => {
      const core = {
        domains: [{ name: 'from-domains' }],
        apps: [{ name: 'from-apps' }],
        layerOrder: ['services'],
        logging: {
          logFormat: LogFormat.full,
          logLevel: LogLevelNames.silent,
        },
      }
      const actual = getCoreDomains(core)
      assert.equal(actual[0].name, 'from-domains')
    })
    it('getCoreDomains reads deprecated apps when domains is absent', () => {
      const core = {
        apps: [{ name: 'from-apps' }],
        layerOrder: ['services'],
        logging: {
          logFormat: LogFormat.full,
          logLevel: LogLevelNames.silent,
        },
      }
      const actual = getCoreDomains(core)
      assert.equal(actual[0].name, 'from-apps')
    })
  })
  describe('#validateDomainConfigs()', () => {
    const billingSchema = z.looseObject({
      billing: z.object({
        invoiceCurrency: z.string(),
        invoicePrefix: z.string(),
      }),
    })
    it('should skip domains that do not export a config schema', () => {
      const input = {
        systemName: 'nil-core',
        environment: 'unit-test',
        [CoreNamespace.root]: {
          domains: [{ name: 'billing' }],
          layerOrder: ['services', 'features'],
          logging: {
            logFormat: LogFormat.full,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = validateDomainConfigs(
        input,
        input[CoreNamespace.root].domains
      )
      const expected = undefined
      assert.equal(actual, expected)
    })
    it('should accept a valid domain config schema', () => {
      const input = {
        systemName: 'nil-core',
        environment: 'unit-test',
        billing: {
          invoiceCurrency: 'USD',
          invoicePrefix: 'INV-',
        },
        [CoreNamespace.root]: {
          domains: [
            {
              name: 'billing',
              config: {
                schema: billingSchema,
              },
            },
          ],
          layerOrder: ['services', 'features'],
          logging: {
            logFormat: LogFormat.full,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = validateDomainConfigs(
        input,
        input[CoreNamespace.root].domains
      )
      const expected = undefined
      assert.equal(actual, expected)
    })
    it('should throw when a domain config schema fails', () => {
      const input = {
        systemName: 'nil-core',
        environment: 'unit-test',
        billing: {
          invoiceCurrency: 1,
          invoicePrefix: 'INV-',
        },
        [CoreNamespace.root]: {
          domains: [
            {
              name: 'billing',
              config: {
                schema: billingSchema,
              },
            },
          ],
          layerOrder: ['services', 'features'],
          logging: {
            logFormat: LogFormat.full,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = () =>
        validateDomainConfigs(input as any, input[CoreNamespace.root].domains)
      assert.throws(actual, 'Domain billing config is invalid')
    })
    it('should throw when a domain exports config without a schema', () => {
      const input = {
        systemName: 'nil-core',
        environment: 'unit-test',
        [CoreNamespace.root]: {
          domains: [
            {
              name: 'billing',
              config: {} as any,
            },
          ],
          layerOrder: ['services', 'features'],
          logging: {
            logFormat: LogFormat.full,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = () =>
        validateDomainConfigs(input, input[CoreNamespace.root].domains)
      assert.throws(actual, 'Domain billing config.schema is required')
    })
    it('should validate the globals-mutated config value', () => {
      const input = {
        systemName: 'nil-core',
        environment: 'unit-test',
        billing: {
          invoiceCurrency: 'USD',
          invoicePrefix: 'INV-',
        },
        [CoreNamespace.root]: {
          domains: [
            {
              name: 'billing',
              config: {
                schema: billingSchema,
              },
            },
          ],
          layerOrder: ['services', 'features'],
          logging: {
            logFormat: LogFormat.full,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = validateDomainConfigs(
        input,
        input[CoreNamespace.root].domains
      )
      const expected = undefined
      assert.equal(actual, expected)
    })
  })
  describe('#getLogLevelName()', () => {
    it('should throw an exception for -1', () => {
      assert.throws(() => {
        getLogLevelName(-1 as LogLevel)
      })
    })
    it('should return TRACE for 0', () => {
      const actual = getLogLevelName(0)
      const expected = 'TRACE'
      assert.equal(actual, expected)
    })
    it('should return DEBUG for 1', () => {
      const actual = getLogLevelName(1)
      const expected = 'DEBUG'
      assert.equal(actual, expected)
    })
    it('should return WARN for 2', () => {
      const actual = getLogLevelName(2)
      const expected = 'INFO'
      assert.equal(actual, expected)
    })
    it('should return WARN for for 3', () => {
      const actual = getLogLevelName(3)
      const expected = 'WARN'
      assert.equal(actual, expected)
    })
    it('should return ERROR for for 4', () => {
      const actual = getLogLevelName(4)
      const expected = 'ERROR'
      assert.equal(actual, expected)
    })
    it('should return SILENT for 5', () => {
      const actual = getLogLevelName(5)
      const expected = 'SILENT'
      assert.equal(actual, expected)
    })
    it('should throw an exception for 6', () => {
      assert.throws(() => {
        getLogLevelName(6 as LogLevel)
      })
    })
  })
  describe('#annotatedFunction()', () => {
    it('exposes an executable function', () => {
      const fn = annotatedFunction(
        {
          description: 'Test annotated function',
          args: z.object({ myArgument: z.string() }),
          returns: z.object({ output: z.string() }),
        },
        (args: { myArgument: string }) => ({
          output: `Hello ${args.myArgument}`,
        })
      )
      assert.isFunction(fn)
    })

    it('attaches a zod function schema', () => {
      const fn = annotatedFunction(
        {
          description: 'Test annotated function',
          args: z.object({ myArgument: z.string() }),
          returns: z.object({ output: z.string() }),
        },
        (args: { myArgument: string }) => ({
          output: `Hello ${args.myArgument}`,
        })
      )
      assert.isOk(fn.schema)
    })

    it('preserves provided description on schema', () => {
      const description = 'Test annotated function'
      const fn = annotatedFunction(
        {
          description,
          args: z.object({ myArgument: z.string() }),
          returns: z.object({ output: z.string() }),
        },
        (args: { myArgument: string }) => ({
          output: `Hello ${args.myArgument}`,
        })
      )
      assert.equal(fn.schema.description, description)
    })

    it('executes via direct call', async () => {
      const fn = annotatedFunction(
        {
          description: 'Test annotated function',
          args: z.object({ myArgument: z.string() }),
          returns: z.object({ output: z.string() }),
        },
        (args: { myArgument: string }) => ({
          output: `Hello ${args.myArgument}`,
        })
      )
      const direct = await fn({ myArgument: 'World' })
      assert.deepEqual(direct, { output: 'Hello World' })
    })

    it('allows calling without crossLayerProps', async () => {
      const fn = annotatedFunction(
        {
          args: z.object({ myArgument: z.string() }),
          returns: z.object({ output: z.string() }),
        },
        (args: { myArgument: string }) => ({
          output: `Hello ${args.myArgument}`,
        })
      )
      const withoutProps = await fn({ myArgument: 'A' })
      assert.deepEqual(withoutProps, { output: 'Hello A' })
    })

    it('accepts crossLayerProps as the second argument', async () => {
      const fn = annotatedFunction(
        {
          args: z.object({ myArgument: z.string() }),
          returns: z.object({ output: z.string() }),
        },
        (args: { myArgument: string }) => ({
          output: `Hello ${args.myArgument}`,
        })
      )
      const withProps = await fn(
        { myArgument: 'B' },
        { logging: { ids: [{ requestId: 'req-1' }] } }
      )
      assert.deepEqual(withProps, { output: 'Hello B' })
    })

    it('implemented wrapper validates input and throws for invalid args', async () => {
      const fn = annotatedFunction(
        {
          args: z.object({ myArgument: z.string() }),
          returns: z.object({ output: z.string() }),
        },
        (args: { myArgument: string }) => ({
          output: `Hello ${args.myArgument}`,
        })
      )
      assert.isRejected(fn({ myArgument: 123 } as any))
    })
    it('should support async implementations', async () => {
      const fn = annotatedFunction(
        {
          args: z.object(z.any),
          returns: z.object({ output: z.string() }),
        },
        async (args: any) => {
          return { output: 'ok' }
        }
      )
      const res = await fn({ something: 'ok' })
      assert.isOk(res)
    })
    it('should support void outputs when returns omitted', async () => {
      const fn = annotatedFunction(
        {
          args: z.object({ x: z.string().optional() }),
          // returns omitted to test void path
        } as any,
        (_args: any) => {
          return undefined
        }
      )
      const res = await fn({})
      assert.isUndefined(res)
    })
    it('should support adding a functionName', () => {
      const fn = annotatedFunction(
        {
          functionName: 'myFunction',
          domain: 'myDomain',
          args: z.object({ myArgument: z.string() }),
        },
        (_args: any) => {
          return undefined
        }
      )
      const actual = fn.functionName
      const expected = 'myFunction'
      assert.equal(actual, expected)
    })
    it('should support adding a domain', () => {
      const fn = annotatedFunction(
        {
          functionName: 'myFunction',
          domain: 'myDomain',
          args: z.object({ myArgument: z.string() }),
        },
        (_args: any) => {
          return undefined
        }
      )
      const actual = fn.domain
      const expected = 'myDomain'
      assert.equal(actual, expected)
    })

    it('should attach wireup-time logging options when props.logging is provided', () => {
      const fn = annotatedFunction(
        {
          functionName: 'login',
          domain: 'auth',
          args: z.object({ username: z.string(), password: z.string() }),
          returns: z.object({ userId: z.string(), token: z.string() }),
          logging: {
            includeArgs: ['username'],
            includeResponse: ['userId'],
          },
        },
        async (props: { username: string; password: string }) => ({
          userId: `u-${props.username}`,
          token: 'secret-jwt',
        })
      )
      const actual = getFunctionLoggingOptions(fn)
      const expected = {
        includeArgs: ['username'],
        includeResponse: ['userId'],
      }
      assert.deepEqual(actual, expected)
    })
  })

  describe('#withLoggingOptions()', () => {
    it('should attach loggingOptions without mutating the original function', () => {
      const original = (input: { username: string; password: string }) => ({
        ok: Boolean(input.username),
      })
      const wrapped = withLoggingOptions(original, {
        includeArgs: ['username'],
        omitResponse: true,
      })

      assert.isUndefined(getFunctionLoggingOptions(original))
      assert.deepEqual(getFunctionLoggingOptions(wrapped), {
        includeArgs: ['username'],
        omitResponse: true,
      })
      assert.deepEqual(wrapped({ username: 'alice', password: 'secret' }), {
        ok: true,
      })
    })

    it('should preserve annotatedFunction metadata (schema, functionName, domain)', async () => {
      const base = annotatedFunction(
        {
          functionName: 'login',
          domain: 'auth',
          description: 'Authenticate user',
          args: z.object({ username: z.string(), password: z.string() }),
          returns: z.object({ userId: z.string(), token: z.string() }),
        },
        async props => ({
          userId: `id-${props.username}`,
          token: 'tok-123',
        })
      )
      const wrapped = withLoggingOptions(base, {
        includeArgs: props => ({ username: props.username }),
        includeResponse: ['userId'],
      })

      assert.equal(wrapped.functionName, 'login')
      assert.equal(wrapped.domain, 'auth')
      assert.strictEqual(wrapped.schema, base.schema)
      assert.isFunction(getFunctionLoggingOptions(wrapped)?.includeArgs)
      assert.deepEqual(getFunctionLoggingOptions(wrapped)?.includeResponse, [
        'userId',
      ])
      const actual = await wrapped({ username: 'alice', password: 'pw' })
      assert.deepEqual(actual, { userId: 'id-alice', token: 'tok-123' })
    })

    it('should merge nested withLoggingOptions fail-closed', () => {
      const base = withLoggingOptions(
        (props: { username: string; tenantId: string; password: string }) => ({
          userId: props.username,
          token: 'jwt',
        }),
        {
          omitResponse: true,
          includeArgs: ['username', 'tenantId'],
        }
      )
      const outer = withLoggingOptions(base, {
        omitResponse: false,
        includeArgs: ['username', 'password'],
      })

      const actual = getFunctionLoggingOptions(outer)
      const expected = {
        omitResponse: true,
        includeArgs: ['username'],
      }
      assert.deepEqual(actual, expected)
    })
  })

  describe('#sanitizeLogging()', () => {
    it('should preset omitArgs and omitResponse by default with no options', () => {
      const original = (input: { username: string; password: string }) => ({
        token: input.password,
      })
      const wrapped = sanitizeLogging(original)

      assert.isUndefined(getFunctionLoggingOptions(original))
      assert.deepEqual(getFunctionLoggingOptions(wrapped), {
        omitArgs: true,
        omitResponse: true,
      })
      assert.deepEqual(wrapped({ username: 'a', password: 'b' }), {
        token: 'b',
      })
    })

    it('should automatically undo omitArgs when includeArgs is provided while keeping omitResponse', () => {
      const wrapped = sanitizeLogging(
        (input: { username: string; password: string }) => ({
          accessToken: input.password,
        }),
        {
          includeArgs: ['username'],
        }
      )

      assert.deepEqual(getFunctionLoggingOptions(wrapped), {
        includeArgs: ['username'],
        omitResponse: true,
      })
    })

    it('should automatically undo omitResponse when includeResponse is provided while keeping omitArgs', () => {
      const wrapped = sanitizeLogging(
        (input: { password: string }) => ({
          userId: 'u1',
          accessToken: input.password,
        }),
        {
          includeResponse: ['userId'],
        }
      )

      assert.deepEqual(getFunctionLoggingOptions(wrapped), {
        omitArgs: true,
        includeResponse: ['userId'],
      })
    })

    it('should allow explicitly undoing omitArgs, omitResponse, or omitData with false', () => {
      const fn = (input: { id: string }) => ({ secret: input.id })

      const argsOnly = sanitizeLogging(fn, { omitArgs: false })
      assert.deepEqual(getFunctionLoggingOptions(argsOnly), {
        omitResponse: true,
      })

      const responseOnly = sanitizeLogging(fn, { omitResponse: false })
      assert.deepEqual(getFunctionLoggingOptions(responseOnly), {
        omitArgs: true,
      })

      const neitherOmitted = sanitizeLogging(fn, { omitData: false })
      assert.deepEqual(getFunctionLoggingOptions(neitherOmitted), {})
    })

    it('should keep omitArgs fail-closed when both omitArgs: true and includeArgs are passed', () => {
      const wrapped = sanitizeLogging(
        (input: { username: string; password: string }) => ({
          ok: Boolean(input.username),
        }),
        {
          omitArgs: true,
          includeArgs: ['username'],
        }
      )

      assert.deepEqual(getFunctionLoggingOptions(wrapped), {
        omitArgs: true,
        omitResponse: true,
        includeArgs: ['username'],
      })
    })

    it('should preserve annotatedFunction metadata and support typed selectors', () => {
      const base = annotatedFunction(
        {
          functionName: 'login',
          domain: 'auth',
          args: z.object({ username: z.string(), password: z.string() }),
          returns: z.object({ userId: z.string(), token: z.string() }),
        },
        async props => ({ userId: props.username, token: 'jwt' })
      )

      const wrapped = sanitizeLogging(base, {
        includeArgs: props => ({ username: props.username }),
      })

      assert.equal(wrapped.functionName, 'login')
      assert.equal(wrapped.domain, 'auth')
      assert.strictEqual(wrapped.schema, base.schema)
      assert.isFunction(getFunctionLoggingOptions(wrapped)?.includeArgs)
      assert.isTrue(getFunctionLoggingOptions(wrapped)?.omitResponse)
      assert.isUndefined(getFunctionLoggingOptions(wrapped)?.omitArgs)
    })

    it('should still respect fail-closed ceiling when wrapping an already restricted function', () => {
      const inner = withLoggingOptions(
        (input: { id: string; secret: string }) => ({ id: input.id }),
        { omitArgs: true }
      )
      const outer = sanitizeLogging(inner, { omitArgs: false })

      assert.deepEqual(getFunctionLoggingOptions(outer), {
        omitArgs: true,
        omitResponse: true,
      })
    })
  })

  describe('#getFunctionLoggingOptions()', () => {
    it('should return undefined for non-functions and plain functions', () => {
      assert.isUndefined(getFunctionLoggingOptions(null))
      assert.isUndefined(getFunctionLoggingOptions({ loggingOptions: {} }))
      assert.isUndefined(getFunctionLoggingOptions(() => 1))
    })
  })

  describe('#crossLayerPropsWithLoggingOverrides()', () => {
    it('should merge upgraded overrides fail-closed without weakening booleans or widening allowlists', () => {
      const step1 = crossLayerPropsWithLoggingOverrides(
        {
          omitResponse: true,
          includeArgs: ['request.username', 'request.tenantId'],
        },
        { logging: { ids: [{ requestId: 'r-1' }] } }
      )
      const actual = crossLayerPropsWithLoggingOverrides(
        {
          omitResponse: false,
          omitArgs: false,
          includeArgs: ['request.username', 'request.password'],
        },
        step1
      )
      const expected = {
        logging: {
          ids: [{ requestId: 'r-1' }],
          overrides: {
            omitResponse: true,
            includeArgs: ['request.username'],
          },
        },
      }
      assert.deepEqual(actual, expected)
    })
  })
  describe('#createErrorObject()', () => {
    it('should return base when no error', () => {
      const actual = createErrorObject('CODE', 'msg')
      assert.deepEqual(actual, { error: { code: 'CODE', message: 'msg' } })
    })

    it('should handle Error without cause', () => {
      const err = new Error('boom')
      const actual = createErrorObject('E', 'm', err)
      assert.equal(actual.error.details, 'boom')
      assert.equal(actual.error.cause?.error.message, 'boom')
    })

    it('should handle Error with nested cause', () => {
      const inner = new Error('inner')
      const outer: any = new Error('outer', { cause: inner })
      const actual = createErrorObject('E2', 'outer message', outer)
      assert.equal((actual.error.cause as any).message, 'inner')
    })

    it('should handle string error', () => {
      const actual = createErrorObject('S', 'm', 'text error')
      assert.equal(actual.error.details, 'text error')
    })

    it('should handle serializable object', () => {
      const actual = createErrorObject('O', 'm', { a: 1 })
      assert.deepEqual(actual.error.data, { a: 1 })
    })

    it('should handle arrays by stringifying', () => {
      const actual = createErrorObject('A', 'm', [1, 2, 3])
      assert.match((actual.error.details as string) || '', /1,2,3/)
    })

    it('should validate error shape', () => {
      const schema = errorObjectSchema()
      const parsed = schema.parse({ error: { code: 'C', message: 'M' } })
      assert.deepEqual(parsed.error.code, 'C')
    })
    it('should identify ErrorObject via isErrorObject', () => {
      const obj = createErrorObject('C1', 'M1')
      assert.isTrue(isErrorObject(obj))
      assert.isFalse(isErrorObject({ not: 'error' }))
    })

    it('should return correct namespace with and without domain', () => {
      assert.equal(getNamespace('@pkg/name'), '@pkg/name')
      assert.equal(getNamespace('@pkg/name', 'myapp'), '@pkg/name/myapp')
    })
    it('should handle non-serializable objects by stringifying in createErrorObject', () => {
      const a: any = {}
      a.self = a // circular
      const obj = createErrorObject('CIRC', 'cmsg', a)
      assert.match(String(obj.error.details || ''), /\[object Object\]/)
    })

    it('should include nested cause when intermediate error has empty message', () => {
      const innerMost = new Error('deep')
      const middle: any = new Error('', { cause: innerMost })
      const outer: any = new Error('outer', { cause: middle })
      const obj = createErrorObject('OUT', 'outer-msg', outer)
      assert.isOk((obj.error.cause as any)?.cause)
    })

    it('should fall back to error code and stringified details when Error has no stack, message, or name', () => {
      const input = new Error('')
      input.name = ''
      input.stack = undefined
      const actual = createErrorObject('NO_STACK', 'outer-msg', input)
      const expected = {
        code: 'CauseError',
        message: 'CauseError',
        details: `Error: ${String(input)}`,
      }
      assert.deepEqual((actual.error.cause as any).error, expected)
    })

    it('should include aggregate error summaries for Error and non-Error entries', () => {
      const errWithStack = new Error('inner-1')
      const errWithoutStack = new Error('inner-2')
      errWithoutStack.stack = undefined
      const errWithoutStackOrMessage = new Error('')
      errWithoutStackOrMessage.stack = undefined
      const input = new AggregateError(
        [errWithStack, errWithoutStack, errWithoutStackOrMessage, 'raw-detail'],
        'multiple failures'
      )
      const actual = createErrorObject('AGG', 'aggregate failed', input)
      const causeError = (actual.error.cause as any).error
      const expected = [
        errWithStack.stack,
        'Error: inner-2',
        `Error: ${String(errWithoutStackOrMessage)}`,
        'raw-detail',
      ]
      assert.deepEqual(causeError.data.aggregateErrors, expected)
      assert.include(causeError.details, 'Inner errors:')
    })

    it('should return the same object', () => {
      const args = {
        args: z.object({ a: z.string() }),
        returns: z.object({ b: z.string() }),
      }
      const res = annotationFunctionProps<any, any>(args as any)
      assert.strictEqual(res, args)
    })
  })

  describe('#DoNothingFetcher()', () => {
    it('should return the provided primary key', async () => {
      // @ts-ignore intentional any model
      const result = await DoNothingFetcher({} as any, 123 as any)
      assert.equal(result, 123)
    })
  })

  describe('#errorObjectSchema()', () => {
    it('should validate error shape', () => {
      const schema = errorObjectSchema()
      const parsed = schema.parse({ error: { code: 'C', message: 'M' } })
      assert.deepEqual(parsed.error.code, 'C')
    })
  })

  describe('#isConfig()', () => {
    it('should return false for string input', () => {
      assert.isFalse(isConfig('not-a-config' as any))
    })
    it('should return true when layerOrder exists', () => {
      const cfg = { [CoreNamespace.root]: { layerOrder: ['services'] } } as any
      assert.isTrue(isConfig(cfg))
    })
  })

  describe('#getLogLevelNumber()', () => {
    it('should map trace to TRACE', () => {
      const num = getLogLevelNumber(LogLevelNames.trace)
      assert.equal(num, LogLevel.TRACE)
    })
    it('should throw for unknown log level name', () => {
      // @ts-ignore
      assert.throws(() => getLogLevelNumber('unknown'))
    })
  })

  describe('#getModel()', () => {
    it('should return the model from context.models[domain].getModels()', () => {
      const fakeModel = { name: 'Books' }
      const input = {
        context: {
          models: {
            library: {
              getModels: () => ({
                Books: fakeModel,
              }),
            },
          },
        } as any,
        domain: 'library',
        modelName: 'Books',
      }
      const actual = getModel(input.context, input.domain, input.modelName)
      const expected = fakeModel
      assert.strictEqual(actual, expected)
    })

    it('should throw when domain models getter is missing from context', () => {
      const input = {
        context: {} as any,
        domain: 'library',
        modelName: 'Books',
      }
      const actual = () =>
        getModel(input.context, input.domain, input.modelName)
      const expected = 'Model Books not found in domain library'
      assert.throws(actual, expected)
    })

    it('should throw when modelName is missing from getModels() result', () => {
      const input = {
        context: {
          models: {
            library: {
              getModels: () => ({}),
            },
          },
        } as any,
        domain: 'library',
        modelName: 'Books',
      }
      const actual = () =>
        getModel(input.context, input.domain, input.modelName)
      const expected = 'Model Books not found in domain library'
      assert.throws(actual, expected)
    })
  })

  describe('#createCrossLayerProps()', () => {
    it('should handle crossLayerProps with flat logging.overrides key and no nested logging object', () => {
      const input = {
        logger: {
          getIds: () => [{ requestId: 'req-1' }],
        } as any,
        crossLayerProps: {
          'logging.overrides': { omitData: true },
        } as any,
      }
      const actual = createCrossLayerProps(input.logger, input.crossLayerProps)
      const expected = {
        'logging.overrides': { omitData: true },
        logging: {
          ids: [{ requestId: 'req-1' }],
        },
      }
      assert.deepEqual(actual, expected)
    })
  })
})
