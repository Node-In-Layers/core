import { assert } from 'chai'
import { describe, it } from 'mocha'
import sinon from 'sinon'
import esmock from 'esmock'
import z from 'zod'
import { validConfig1 } from '../mocks.js'
import { CoreNamespace, LogFormat, LogLevelNames } from '../../src/types.js'
import { loadSystem as realLoadSystem } from '../../src/entries.js'

const _setup = async () => {
  const globalServices = {
    create: sinon.stub().returns({}),
  }
  const globalFeatures = {
    create: sinon.stub().returns({
      loadGlobals: async () => ({
        config: validConfig1(),
      }),
    }),
  }
  const layersServices = {
    create: sinon.stub().returns({}),
  }
  const disposeStub = sinon.stub().resolves()
  const layersFeatures = {
    create: sinon.stub().returns({
      loadLayers: async () => ({
        services: { '@node-in-layers/core': {} },
        other: 1,
      }),
      dispose: disposeStub,
    }),
  }
  const module = await esmock('../../src/entries.js', {
    '../../src/globals/index': {
      services: globalServices,
      features: globalFeatures,
    },
    '../../src/layers': {
      services: layersServices,
      features: layersFeatures,
    },
  })
  return {
    module,
    globalServices,
    globalFeatures,
    layersServices,
    layersFeatures,
    disposeStub,
  }
}

describe('/src/entries.ts', () => {
  it('should load the system when no config is provided', async () => {
    const { module } = await _setup()
    const { loadSystem } = module
    const actual = await loadSystem({ environment: 'unit-test' })
    assert.isOk(actual)
  })
  it('should load the system when a config is provided', async () => {
    const { module } = await _setup()
    const { loadSystem } = module
    const actual = await loadSystem({
      environment: 'unit-test',
      config: validConfig1(),
    })
    assert.isOk(actual)
  })
  it('should use process when available', async () => {
    const { module, globalServices } = await _setup()
    const { loadSystem } = module
    // @ts-ignore
    const cwdStub = sinon.stub(process, 'cwd').returns('/tmp/fake')
    await loadSystem({ environment: 'unit-test' })
    const actual = globalServices.create.getCall(0).args[0].workingDirectory
    const expected = '/tmp/fake'
    assert.equal(actual, expected)
    cwdStub.restore()
  })
  it('should attach dispose on the returned system and delegate to layersFeatures.dispose', async () => {
    const { module, disposeStub } = await _setup()
    const { loadSystem } = module
    const system = await loadSystem({ environment: 'unit-test' })
    assert.isFunction(system.dispose)
    await system.dispose()
    assert.equal(disposeStub.callCount, 1)
  })
})

const billingSchema = z.looseObject({
  billing: z.object({
    invoiceCurrency: z.string(),
    invoicePrefix: z.string(),
  }),
})

const billingConfig = (invoiceCurrency: string | number) => ({
  environment: 'unit-test',
  systemName: 'nil-core',
  billing: {
    invoiceCurrency,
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
})

describe('/src/entries.ts domain config validation', () => {
  describe('#loadSystem()', () => {
    it('should load the system when a domain schema passes after globals', async () => {
      const input = billingConfig('USD')
      const actual = await realLoadSystem({
        environment: 'unit-test',
        config: input,
      })
      assert.isOk(actual)
    })
    it('should fail loadSystem when a domain schema fails after globals', async () => {
      const input = billingConfig(1)
      const actual = await realLoadSystem({
        environment: 'unit-test',
        config: input as any,
      }).catch((error: Error) => error.message)
      assert.include(actual, 'Domain billing config is invalid')
    })
    it('should validate the config after globals mutate it', async () => {
      const input = {
        ...billingConfig(1),
        [CoreNamespace.root]: {
          ...billingConfig(1)[CoreNamespace.root],
          domains: [
            {
              name: 'billing',
              config: {
                schema: billingSchema,
              },
              globals: {
                create: async () => ({
                  config: billingConfig('USD'),
                }),
              },
            },
          ],
        },
      }
      const actual = await realLoadSystem({
        environment: 'unit-test',
        config: input as any,
      })
      const expected = 'USD'
      assert.equal(actual.config.billing.invoiceCurrency, expected)
    })
  })
})

describe('/src/entries.ts system dispose lifecycle', () => {
  describe('#loadSystem()', () => {
    it('should load, run a feature, dispose in inverse order, hide dispose from layers, and fail fast afterwards', async () => {
      const disposeOrder: string[] = []
      const seenDisposeInLayerContexts: boolean[] = []

      const config = {
        environment: 'unit-test',
        systemName: 'nil-core',
        [CoreNamespace.root]: {
          domains: [
            {
              name: 'domain1',
              services: {
                create: (ctx: any) => {
                  seenDisposeInLayerContexts.push('dispose' in ctx)
                  return {
                    getValue: async () => 'hello',
                    dispose: async () => {
                      disposeOrder.push('domain1:services')
                    },
                  }
                },
              },
              features: {
                create: (ctx: any) => {
                  seenDisposeInLayerContexts.push('dispose' in ctx)
                  return {
                    greet: async () => {
                      const v = await ctx.services.domain1.getValue()
                      return `${v} world`
                    },
                    dispose: async () => {
                      disposeOrder.push('domain1:features')
                    },
                  }
                },
              },
            },
            {
              name: 'domain2',
              services: {
                create: (ctx: any) => {
                  seenDisposeInLayerContexts.push('dispose' in ctx)
                  return {
                    dispose: async () => {
                      disposeOrder.push('domain2:services')
                    },
                  }
                },
              },
              features: {
                create: (ctx: any) => {
                  seenDisposeInLayerContexts.push('dispose' in ctx)
                  return {
                    dispose: async () => {
                      disposeOrder.push('domain2:features')
                    },
                  }
                },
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

      const system: any = await realLoadSystem({
        environment: 'unit-test',
        config,
      })

      assert.isFunction(system.dispose)
      assert.deepEqual(seenDisposeInLayerContexts, [false, false, false, false])
      assert.isFalse('dispose' in system.services.domain1)
      assert.isFalse('dispose' in system.features.domain1)

      const actual = await system.features.domain1.greet()
      const expected = 'hello world'
      assert.equal(actual, expected)

      await system.dispose()

      assert.deepEqual(disposeOrder, [
        'domain2:features',
        'domain1:features',
        'domain2:services',
        'domain1:services',
      ])
      assert.throws(
        () => system.features.domain1.greet(),
        /System has been disposed/
      )
      assert.throws(
        () => system.services.domain1.getValue(),
        /System has been disposed/
      )
    })
  })
})
