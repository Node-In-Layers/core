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
  const layersFeatures = {
    create: sinon.stub().returns({
      loadLayers: async () => ({
        services: { '@node-in-layers/core': {} },
        other: 1,
      }),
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
