import { describe, it } from 'mocha'
import { assert } from 'chai'
import { z } from 'zod'
import {
  getCoreDomains,
  getEffectiveIgnoreLayerFunctions,
  isDomainIgnored,
  isLayerFunctionIgnored,
  isLayerIgnored,
  isModelCrudsFunctionIgnored,
  isModelCrudsIgnored,
  resolveSanitizeLoggingOptions,
  validateConfig,
  validateDomainConfigs,
} from '../../src/internal-libs.js'
import {
  Config,
  CoreConfig,
  CoreNamespace,
  Domain,
  LogFormat,
  LogLevelNames,
} from '../../src/types.js'

describe('/src/internal-libs.ts', () => {
  describe('#getCoreDomains()', () => {
    it('should throw when domains and apps are both absent', () => {
      const input = {
        layerOrder: ['services'],
        logging: {
          logFormat: LogFormat.json,
          logLevel: LogLevelNames.silent,
        },
      } as CoreConfig
      const actual = () => getCoreDomains(input)
      const expected = `${CoreNamespace.root}.domains (or deprecated apps) must be a non-empty array`
      assert.throws(actual, expected)
    })

    it('should throw when domains is an empty array', () => {
      const input: CoreConfig = {
        domains: [],
        layerOrder: ['services'],
        logging: {
          logFormat: LogFormat.json,
          logLevel: LogLevelNames.silent,
        },
      }
      const actual = () => getCoreDomains(input)
      const expected = `${CoreNamespace.root}.domains (or deprecated apps) must be a non-empty array`
      assert.throws(actual, expected)
    })
  })

  describe('#validateConfig()', () => {
    it('should throw when domains is not an array', () => {
      const input = {
        systemName: 'nil-core',
        environment: 'unit-test',
        [CoreNamespace.root]: {
          domains: 'not-an-array' as any,
          layerOrder: ['services', 'features'],
          logging: {
            logFormat: LogFormat.full,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = () => validateConfig(input)
      const expected = `${CoreNamespace.root}.domains must be an array`
      assert.throws(actual, expected)
    })

    it('should throw when logFormat is neither an array nor a string', () => {
      const input = {
        systemName: 'nil-core',
        environment: 'unit-test',
        [CoreNamespace.root]: {
          domains: [{ name: 'testme' }],
          layerOrder: ['services', 'features'],
          logging: {
            logFormat: 123 as any,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = () => validateConfig(input)
      const expected = 'logFormat must be an array or a string'
      assert.throws(actual, expected)
    })
  })

  describe('#validateDomainConfigs()', () => {
    it('should format root-level schema issues with (root) path', () => {
      const rootSchema = z.looseObject({}).refine(() => false, {
        message: 'root config invalid',
      })
      const domains: readonly Domain[] = [
        {
          name: 'billing',
          config: {
            schema: rootSchema,
          },
        },
      ]
      const input: Config = {
        systemName: 'nil-core',
        environment: 'unit-test',
        [CoreNamespace.root]: {
          domains,
          layerOrder: ['services'],
          logging: {
            logFormat: LogFormat.full,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = () => validateDomainConfigs(input, domains)
      const expected =
        'Domain billing config is invalid: (root): root config invalid'
      assert.throws(actual, expected)
    })

    it('should fall back to default message when schema error has no issues property', () => {
      const domains: readonly Domain[] = [
        {
          name: 'billing',
          config: {
            schema: {
              safeParse: () => ({ success: false, error: {} }),
            } as any,
          },
        },
      ]
      const input: Config = {
        systemName: 'nil-core',
        environment: 'unit-test',
        [CoreNamespace.root]: {
          domains,
          layerOrder: ['services'],
          logging: {
            logFormat: LogFormat.full,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = () => validateDomainConfigs(input, domains)
      const expected =
        'Domain billing config is invalid: schema validation failed'
      assert.throws(actual, expected)
    })

    it('should fall back to default message when schema error has empty issues array', () => {
      const domains: readonly Domain[] = [
        {
          name: 'billing',
          config: {
            schema: {
              safeParse: () => ({ success: false, error: { issues: [] } }),
            } as any,
          },
        },
      ]
      const input: Config = {
        systemName: 'nil-core',
        environment: 'unit-test',
        [CoreNamespace.root]: {
          domains,
          layerOrder: ['services'],
          logging: {
            logFormat: LogFormat.full,
            logLevel: LogLevelNames.silent,
          },
        },
      }
      const actual = () => validateDomainConfigs(input, domains)
      const expected =
        'Domain billing config is invalid: schema validation failed'
      assert.throws(actual, expected)
    })
  })

  describe('#getEffectiveIgnoreLayerFunctions()', () => {
    it('should include default otel services ignore without mutating config', () => {
      const configured = { 'myDomain.services': true }
      const config: Config = {
        environment: 'unit-test',
        systemName: 'nil-core',
        [CoreNamespace.root]: {
          domains: [],
          layerOrder: ['services'],
          logging: {
            logFormat: LogFormat.json,
            logLevel: LogLevelNames.trace,
            ignoreLayerFunctions: configured,
          },
        },
      }
      const actual = getEffectiveIgnoreLayerFunctions(config)
      assert.isTrue(actual['myDomain.services'])
      assert.isTrue(actual[`${CoreNamespace.otel}.services`])
      assert.isUndefined(
        (configured as Record<string, unknown>)[
          `${CoreNamespace.otel}.services`
        ]
      )
    })
  })

  describe('#isDomainIgnored()', () => {
    it('should return true only when domain key is strictly true', () => {
      const input = {
        ignoredDomain: true,
        falseDomain: false,
        nestedDomain: { services: true },
      }
      assert.isTrue(isDomainIgnored(input, 'ignoredDomain'))
      assert.isFalse(isDomainIgnored(input, 'falseDomain'))
      assert.isFalse(isDomainIgnored(input, 'nestedDomain'))
      assert.isFalse(isDomainIgnored(input, 'missingDomain'))
    })

    it('should match dotted and scoped domain names without path splitting', () => {
      const input = {
        'my.dotted.domain': true,
        '@node-in-layers/rest-api/express': true,
      }
      assert.isTrue(isDomainIgnored(input, 'my.dotted.domain'))
      assert.isTrue(isDomainIgnored(input, '@node-in-layers/rest-api/express'))
    })
  })

  describe('#isLayerIgnored()', () => {
    it('should match domain-level, flat layer, flat wildcard, nested layer, and nested wildcard ignores', () => {
      const input = {
        wholeDomain: true,
        'flatDomain.services': true,
        'wildcardFlatDomain.*': true,
        nestedDomain: { express: true },
        wildcardNestedDomain: { '*': true },
        'my.dotted.domain': { services: true },
      }
      assert.isTrue(isLayerIgnored(input, 'wholeDomain', 'services'))
      assert.isTrue(isLayerIgnored(input, 'wholeDomain', 'express'))
      assert.isTrue(isLayerIgnored(input, 'flatDomain', 'services'))
      assert.isFalse(isLayerIgnored(input, 'flatDomain', 'features'))
      assert.isTrue(isLayerIgnored(input, 'wildcardFlatDomain', 'express'))
      assert.isTrue(isLayerIgnored(input, 'nestedDomain', 'express'))
      assert.isFalse(isLayerIgnored(input, 'nestedDomain', 'features'))
      assert.isTrue(isLayerIgnored(input, 'wildcardNestedDomain', 'services'))
      assert.isTrue(isLayerIgnored(input, 'my.dotted.domain', 'services'))
    })

    it('should NOT treat a nested function-level object as ignoring the entire layer', () => {
      const input = {
        '@node-in-layers/rest-api/express': {
          express: {
            addRoute: true,
          },
          features: {
            modelCrudsRouter: false,
          },
        },
      }
      assert.isFalse(
        isLayerIgnored(input, '@node-in-layers/rest-api/express', 'express')
      )
      assert.isFalse(
        isLayerIgnored(input, '@node-in-layers/rest-api/express', 'features')
      )
    })
  })

  describe('#isLayerFunctionIgnored()', () => {
    it('should match flat, nested, wildcard, and dotted-domain function ignores without ignoring siblings', () => {
      const input = {
        'flatDomain.services.onlyMe': true,
        'wildDomain.*.addRoute': true,
        'flatLayerObj.express': { addRoute: true },
        '@node-in-layers/rest-api/express': {
          express: {
            addRoute: true,
            getApp: false,
          },
          '*': {
            sharedHelper: true,
          },
        },
        'my.dotted.domain': {
          services: {
            secretFn: true,
          },
        },
      }
      assert.isTrue(
        isLayerFunctionIgnored(input, 'flatDomain', 'services', 'onlyMe')
      )
      assert.isFalse(
        isLayerFunctionIgnored(input, 'flatDomain', 'services', 'sibling')
      )
      assert.isTrue(
        isLayerFunctionIgnored(input, 'wildDomain', 'express', 'addRoute')
      )
      assert.isTrue(
        isLayerFunctionIgnored(input, 'flatLayerObj', 'express', 'addRoute')
      )
      assert.isTrue(
        isLayerFunctionIgnored(
          input,
          '@node-in-layers/rest-api/express',
          'express',
          'addRoute'
        )
      )
      assert.isFalse(
        isLayerFunctionIgnored(
          input,
          '@node-in-layers/rest-api/express',
          'express',
          'getApp'
        )
      )
      assert.isFalse(
        isLayerFunctionIgnored(
          input,
          '@node-in-layers/rest-api/express',
          'express',
          'listen'
        )
      )
      assert.isTrue(
        isLayerFunctionIgnored(
          input,
          '@node-in-layers/rest-api/express',
          'features',
          'sharedHelper'
        )
      )
      assert.isTrue(
        isLayerFunctionIgnored(
          input,
          'my.dotted.domain',
          'services',
          'secretFn'
        )
      )
      assert.isFalse(
        isLayerFunctionIgnored(input, 'my.dotted.domain', 'services', 'otherFn')
      )
    })

    it('should return true when the entire layer is ignored', () => {
      const input = {
        'myDomain.services': true,
      }
      const actual = isLayerFunctionIgnored(
        input,
        'myDomain',
        'services',
        'anyFn'
      )
      const expected = true
      assert.equal(actual, expected)
    })
  })

  describe('#isModelCrudsIgnored() and #isModelCrudsFunctionIgnored()', () => {
    it('should distinguish model-level ignore from single CRUD operation ignore in nested objects', () => {
      const input = {
        myDomain: {
          services: {
            ModelA: {
              create: true,
              retrieve: false,
            },
            ModelB: true,
          },
        },
        'otherDomain.*.ModelC.delete': true,
      }
      assert.isFalse(isLayerIgnored(input, 'myDomain', 'services'))
      assert.isFalse(
        isModelCrudsIgnored(input, 'myDomain', 'services', 'ModelA')
      )
      assert.isTrue(
        isModelCrudsFunctionIgnored(
          input,
          'myDomain',
          'services',
          'ModelA',
          'create'
        )
      )
      assert.isFalse(
        isModelCrudsFunctionIgnored(
          input,
          'myDomain',
          'services',
          'ModelA',
          'retrieve'
        )
      )
      assert.isFalse(
        isModelCrudsFunctionIgnored(
          input,
          'myDomain',
          'services',
          'ModelA',
          'update'
        )
      )
      assert.isTrue(
        isModelCrudsIgnored(input, 'myDomain', 'services', 'ModelB')
      )
      assert.isTrue(
        isModelCrudsFunctionIgnored(
          input,
          'myDomain',
          'services',
          'ModelB',
          'retrieve'
        )
      )
      assert.isTrue(
        isModelCrudsFunctionIgnored(
          input,
          'otherDomain',
          'features',
          'ModelC',
          'delete'
        )
      )
      assert.isFalse(
        isModelCrudsFunctionIgnored(
          input,
          'otherDomain',
          'features',
          'ModelC',
          'create'
        )
      )
    })

    it('should match flat model object entries for a specific CRUD operation', () => {
      const input = {
        'myDomain.services.ModelA': {
          create: true,
        },
      }
      const actual = isModelCrudsFunctionIgnored(
        input,
        'myDomain',
        'services',
        'ModelA',
        'create'
      )
      const expected = true
      assert.equal(actual, expected)
    })

    it('should match flat wildcard-layer model object entries for a specific CRUD operation', () => {
      const input = {
        'myDomain.*.ModelA': {
          delete: true,
        },
      }
      const actual = isModelCrudsFunctionIgnored(
        input,
        'myDomain',
        'features',
        'ModelA',
        'delete'
      )
      const expected = true
      assert.equal(actual, expected)
    })
  })

  describe('#resolveSanitizeLoggingOptions()', () => {
    it('should preset omitArgs and omitResponse when options are undefined or empty', () => {
      assert.deepEqual(resolveSanitizeLoggingOptions(), {
        omitArgs: true,
        omitResponse: true,
      })
      assert.deepEqual(resolveSanitizeLoggingOptions({}), {
        omitArgs: true,
        omitResponse: true,
      })
    })

    it('should automatically undo omitArgs when includeArgs is provided and omitResponse when includeResponse is provided', () => {
      assert.deepEqual(
        resolveSanitizeLoggingOptions({ includeArgs: ['username'] }),
        {
          includeArgs: ['username'],
          omitResponse: true,
        }
      )
      assert.deepEqual(
        resolveSanitizeLoggingOptions({ includeResponse: ['user.id'] }),
        {
          omitArgs: true,
          includeResponse: ['user.id'],
        }
      )
      const argsSelector = (arg: unknown) => arg
      const resSelector = (res: unknown) => res
      assert.deepEqual(
        resolveSanitizeLoggingOptions({
          includeArgs: argsSelector,
          includeResponse: resSelector,
        }),
        {
          includeArgs: argsSelector,
          includeResponse: resSelector,
        }
      )
    })

    it('should honor explicit omitArgs and omitResponse overrides (both true and false)', () => {
      assert.deepEqual(resolveSanitizeLoggingOptions({ omitArgs: false }), {
        omitResponse: true,
      })
      assert.deepEqual(resolveSanitizeLoggingOptions({ omitResponse: false }), {
        omitArgs: true,
      })
      assert.deepEqual(
        resolveSanitizeLoggingOptions({ omitArgs: false, omitResponse: false }),
        {}
      )
      assert.deepEqual(
        resolveSanitizeLoggingOptions({
          omitArgs: true,
          includeArgs: ['username'],
        }),
        {
          omitArgs: true,
          omitResponse: true,
          includeArgs: ['username'],
        }
      )
      assert.deepEqual(
        resolveSanitizeLoggingOptions({
          omitResponse: true,
          includeResponse: ['user.id'],
        }),
        {
          omitArgs: true,
          omitResponse: true,
          includeResponse: ['user.id'],
        }
      )
    })

    it('should honor omitData: true and omitData: false presets and combinations', () => {
      assert.deepEqual(resolveSanitizeLoggingOptions({ omitData: true }), {
        omitData: true,
        omitArgs: true,
        omitResponse: true,
      })
      assert.deepEqual(resolveSanitizeLoggingOptions({ omitData: false }), {})
      assert.deepEqual(
        resolveSanitizeLoggingOptions({
          omitData: false,
          includeArgs: ['username'],
        }),
        {
          includeArgs: ['username'],
        }
      )
      assert.deepEqual(
        resolveSanitizeLoggingOptions({
          omitData: false,
          omitResponse: true,
        }),
        {
          omitResponse: true,
        }
      )
    })

    it('should preserve ignore: true and omit ignore when false or undefined', () => {
      assert.deepEqual(resolveSanitizeLoggingOptions({ ignore: true }), {
        ignore: true,
        omitArgs: true,
        omitResponse: true,
      })
      assert.deepEqual(resolveSanitizeLoggingOptions({ ignore: false }), {
        omitArgs: true,
        omitResponse: true,
      })
    })
  })
})
