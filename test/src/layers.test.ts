import { assert } from 'chai'
import get from 'lodash/get'
import sinon from 'sinon'
import { Model, PrimaryKeyUuidProperty } from 'functional-models'
import { features, services as layersServices } from '../../src/layers'
import {
  annotatedFunction,
  crossLayerPropsWithLoggingOverrides,
  getFunctionLoggingOptions,
  sanitizeLogging,
  withLoggingOptions,
} from '../../src/libs.js'
import { DoNothingFetcher } from '../../src/internal-libs.js'
import { createMockFs, validConfig2, validConfig3 } from '../mocks'
import {
  compositeLogger,
  Config,
  CoreNamespace,
  LogFormat,
  LogLevelNames,
  state,
} from '../../src'
import z from 'zod'

const modelsConfig1 = () => {
  const domain1Models = {
    Model1: {
      create: sinon.stub().callsFake(props => {
        return props.Model({
          pluralName: 'Model1',
          namespace: 'nil-core',
          properties: {
            id: PrimaryKeyUuidProperty(),
          },
        })
      }),
    },
  }

  const domain2Models = {
    Model2: {
      create: sinon.stub().callsFake(props =>
        props.Model({
          pluralName: 'Model2',
          namespace: 'nil-core',
          properties: {
            id: PrimaryKeyUuidProperty(),
          },
        })
      ),
    },
  }

  const domain1Services = {
    create: sinon.stub().returns({}),
  }

  const domain1Features = {
    create: sinon.stub().returns({
      myFeature: annotatedFunction(
        {
          description: 'My feature',
          args: z.object({
            myArgument: z.string(),
          }),
          returns: z.object({
            myOutput: z.string(),
          }),
        },
        () => {
          return {
            myOutput: 'My output',
          }
        }
      ),
    }),
  }

  const domain2Services = {
    create: sinon.stub().returns({}),
  }

  const domain2Features = {
    create: sinon.stub().callsFake(context => ({
      getFeature1: annotatedFunction(
        {
          description: 'Gets the feature',
          args: z.object({}),
          returns: z.object({
            myOutput: z.boolean(),
          }),
        },
        args => {
          return {
            myOutput: Boolean(context.features.domain1.myFeature.schema),
          }
        }
      ),
    })),
  }

  const domain1 = {
    name: 'domain1',
    models: domain1Models,
    create: {
      models: domain1Models,
      services: domain1Services.create,
      features: domain1Features.create,
    },
    services: domain1Services,
    features: domain1Features,
  }
  const domain2 = {
    name: 'domain2',
    models: domain2Models,
    create: {
      models: domain2Models,
      services: domain2Services.create,
      features: domain2Features.create,
    },
    features: domain2Features,
    services: domain2Services,
  }
  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1, domain2],
      layerOrder: ['services', 'features'],
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
    },
  }
}

const modelsConfig2 = () => {
  const domain1Models = {
    Model1: {
      create: sinon.stub().callsFake(props => {
        return props.Model({
          pluralName: 'Model1',
          namespace: 'nil-core',
          properties: {
            id: PrimaryKeyUuidProperty(),
          },
        })
      }),
    },
  }

  const domain2Models = {
    Model2: {
      create: sinon.stub().callsFake(props =>
        props.Model({
          pluralName: 'Model2',
          namespace: 'nil-core',
          properties: {
            id: PrimaryKeyUuidProperty(),
          },
        })
      ),
    },
  }

  const domain1Services = {
    create: sinon.stub().returns({}),
  }

  const domain2Services = {
    create: sinon.stub().returns({}),
  }

  const domain2Features = {
    create: sinon.stub().returns({}),
  }

  const domain1 = {
    name: 'domain1',
    models: domain1Models,
    create: {
      models: domain1Models,
      services: domain1Services.create,
    },
    services: domain1Services,
  }
  const domain2 = {
    name: 'domain2',
    models: domain2Models,
    create: {
      models: domain2Models,
      services: domain2Services.create,
      features: domain2Features.create,
    },
    features: domain2Features,
    services: domain2Services,
  }
  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1, domain2],
      layerOrder: ['services', 'features'],
      modelCruds: true,
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
    },
  }
}

const modelsConfig3 = () => {
  const domain1Models = {
    Model1: {
      create: sinon.stub().callsFake(props => {
        return props.Model({
          pluralName: 'Model1',
          namespace: 'nil-core',
          properties: {
            id: PrimaryKeyUuidProperty(),
          },
        })
      }),
    },
  }

  const domain2Models = {
    Model2: {
      create: sinon.stub().callsFake(props =>
        props.Model({
          pluralName: 'Model2',
          namespace: 'nil-core',
          properties: {
            id: PrimaryKeyUuidProperty(),
          },
        })
      ),
    },
  }

  const domain3Services = {
    create: sinon.stub().returns({}),
  }
  const domain3Features = {
    create: sinon.stub().returns({}),
  }

  const domain1 = {
    name: 'domain1',
    models: domain1Models,
    create: {
      models: domain1Models,
    },
  }
  const domain2 = {
    name: 'domain2',
    models: domain2Models,
    create: {
      models: domain2Models,
    },
  }
  const domain3 = {
    name: 'domain3',
    create: {
      services: domain3Services.create,
      features: domain3Features.create,
    },
    features: domain3Features,
    services: domain3Services,
  }
  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1, domain2, domain3],
      layerOrder: ['services', 'features'],
      modelCruds: true,
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
    },
  }
}

const customFactoryConfig = (
  crudsFactory?: any,
  ignoreFunctions?: any,
  noModelLogWrap?: boolean
) => {
  const domain1Models = {
    Model1: {
      create: sinon.stub().callsFake(props => {
        const m = props.Model({
          pluralName: 'Model1',
          namespace: 'domain1',
          properties: { id: PrimaryKeyUuidProperty() },
        })
        const prototypeObj = {
          save: sinon.stub().resolves({}),
        }
        m.save = sinon.stub().resolves(prototypeObj)
        m.delete = sinon.stub().resolves(true)
        m.retrieve = sinon.stub().resolves(prototypeObj)
        m.search = sinon.stub().resolves({ results: [], total: 0 })
        m.bulkInsert = sinon.stub().resolves(true)
        m.bulkDelete = sinon.stub().resolves(true)
        return m
      }),
    },
    Model2: {
      create: sinon.stub().callsFake(props => {
        const m = props.Model({
          pluralName: 'Model2',
          namespace: 'domain1',
          properties: { id: PrimaryKeyUuidProperty() },
        })
        const prototypeObj = {
          save: sinon.stub().resolves({}),
        }
        m.save = sinon.stub().resolves(prototypeObj)
        m.delete = sinon.stub().resolves(true)
        m.retrieve = sinon.stub().resolves(prototypeObj)
        m.search = sinon.stub().resolves({ results: [], total: 0 })
        m.bulkInsert = sinon.stub().resolves(true)
        m.bulkDelete = sinon.stub().resolves(true)
        return m
      }),
    },
  }

  const domain1 = {
    name: 'domain1',
    models: domain1Models,
    create: {
      models: domain1Models,
      services: sinon.stub().returns({}),
      features: sinon.stub().returns({}),
    },
    services: { create: sinon.stub().returns({}) },
    features: { create: sinon.stub().returns({}) },
  }

  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    ['@node-in-layers/core']: {
      domains: [domain1],
      layerOrder: ['services', 'features'],
      modelCruds: true,
      modelCrudsFactory: crudsFactory,
      noModelLogWrap: noModelLogWrap,
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
        ignoreLayerFunctions: ignoreFunctions,
      },
    },
  }
}

const customLayer1 = () => {
  const domain1 = {
    name: 'domain1',
    services: {
      create: sinon.stub().callsFake(context => ({
        logIt: layerArgs => {
          context.log.getInnerLogger('logIt', layerArgs).info('Test my logging')
          return 'ok'
        },
      })),
    },
    features: {
      create: sinon.stub().callsFake(context => ({
        myFeature: crossLayer => {
          // TODO: FIXME add cross layer
          //return context.services.domain1.logIt(crossLayer)
          return context.services.domain1.logIt(crossLayer)
        },
      })),
    },
    customLayer: {
      create: sinon.stub().returns({ domain1: 'custom' }),
    },
  }
  const domain2 = {
    name: 'domain2',
    customLayer: {
      create: sinon.stub().returns({}),
    },
  }
  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1, domain2],
      layerOrder: ['services', 'features', ['entries', 'customLayer']],
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.debug,
      },
    },
  }
}

const customLayer2 = () => {
  const domain1 = {
    name: 'domain1',
    services: {
      create: sinon.stub().returns({}),
    },
    features: {
      create: sinon.stub().returns({}),
    },
    entries: {
      create: sinon.stub().returns({}),
    },
    customLayer: {
      create: sinon.stub().returns({ domain1: 'custom' }),
    },
  }
  const domain2 = {
    name: 'domain2',
    entries: {
      create: sinon.stub().returns({}),
    },
    customLayer: {
      create: sinon.stub().returns({}),
    },
  }
  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1, domain2],
      layerOrder: ['services', 'features', ['entries', 'customLayer']],
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
    },
  }
}

const customModelsConfig1 = () => {
  const config = modelsConfig1()
  const CustomModelFactory = sinon.stub().callsFake((...args) => {
    // @ts-ignore
    return Model(...args)
  })
  const CustomModelFactory2 = sinon.stub().callsFake((...args) => {
    // @ts-ignore
    return Model(...args)
  })
  const getModelProps = sinon.stub().returns({
    Model: CustomModelFactory2,
    fetcher: DoNothingFetcher,
  })
  const domain3Services = {
    create: sinon.stub().returns({
      getModelProps,
    }),
  }
  const customFactoryServices = {
    create: sinon.stub().returns({
      getModelProps: sinon.stub().returns({
        Model: CustomModelFactory,
        fetcher: DoNothingFetcher,
      }),
    }),
  }
  const domainsList = [
    {
      name: 'customFactory',
      services: customFactoryServices,
      CustomModelFactory,
    },
    {
      name: 'domain3',
      services: domain3Services,
      CustomModelFactory2,
    },
    // @ts-ignore
  ].concat(config[CoreNamespace.root].domains ?? [])
  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: domainsList,
      layerOrder: ['services', 'features'],
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
      modelFactory: 'customFactory',
    },
  }
}

const compositeLayersConfig1 = () => {
  const create1 = sinon.stub().returns({})
  const create2 = sinon.stub().returns({})
  const create3 = sinon.stub().returns({})
  const create4 = sinon.stub().returns({})
  const create5 = sinon.stub().returns({})
  const create6 = sinon.stub().returns({})

  const domain1 = {
    name: 'domain1',
    create: {
      services: create1,
    },
    services: sinon.stub().returns({ create: create1 }),
  }
  const domain2 = {
    name: 'domain2',
    create: {
      services: create2,
      features: create3,
      layerA: create4,
      layerB: create5,
      layerC: create6,
    },
    layerA: {
      create: create4,
    },
    layerB: {
      create: create5,
    },
    layerC: {
      create: create6,
    },
    services: {
      create: create2,
    },
    features: {
      create: create3,
    },
  }
  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1, domain2],
      layerOrder: ['services', ['layerA', 'layerB', 'layerC'], 'features'],
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
    },
  }
}

const crossDomainServiceLookupConfig = () => {
  const domain1Services = {
    create: sinon.stub().callsFake(context => ({
      myFunc: (_args, crossLayerProps) => {
        return context.services
          .getServices('domain2')
          ['configuredFunction']('World', crossLayerProps)
      },
    })),
  }

  const domain2Services = {
    create: sinon.stub().returns({
      configuredFunction: (name, _crossLayerProps) => {
        return `Hello ${name}`
      },
    }),
  }

  const domain1 = {
    name: 'domain1',
    services: domain1Services,
  }

  const domain2 = {
    name: 'domain2',
    services: domain2Services,
  }

  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1, domain2],
      layerOrder: ['services', 'features'],
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
    },
  }
}

const crossDomainVisibilityConfig = () => {
  const domain1Services = {
    create: sinon.stub().callsFake(context => ({
      blowUpIfTryingToReadFeatures: () => {
        // @ts-ignore
        return context.features.getFeatures('domain2')
      },
    })),
  }

  const domain1Features = {
    create: sinon.stub().callsFake(context => ({
      callHigherService: (_args, crossLayerProps) => {
        return context.services
          .getServices('domain2')
          ['configuredFunction']('World', crossLayerProps)
      },
    })),
  }

  const domain2Services = {
    create: sinon.stub().returns({
      configuredFunction: (name, _crossLayerProps) => {
        return `Hello ${name}`
      },
    }),
  }

  const domain1 = {
    name: 'domain1',
    services: domain1Services,
    features: domain1Features,
  }

  const domain2 = {
    name: 'domain2',
    services: domain2Services,
  }

  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1, domain2],
      layerOrder: ['services', 'features'],
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
    },
  }
}

const higherThanFeaturesLayerCanGetFeaturesConfig = () => {
  const domain1Services = {
    create: sinon.stub().returns({}),
  }

  const domain1Features = {
    create: sinon.stub().returns({
      configuredFunction: (name, _crossLayerProps) => {
        return `Hello ${name}`
      },
    }),
  }

  const domain2Services = {
    create: sinon.stub().returns({}),
  }

  const domain2CustomLayer = {
    create: sinon.stub().callsFake(context => ({
      callHigherFeature: (_args, crossLayerProps) => {
        return context.features
          .getFeatures('domain1')
          ['configuredFunction']('World', crossLayerProps)
      },
    })),
  }

  const domain1 = {
    name: 'domain1',
    services: domain1Services,
    features: domain1Features,
  }

  const domain2 = {
    name: 'domain2',
    services: domain2Services,
    customLayer: domain2CustomLayer,
  }

  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1, domain2],
      layerOrder: ['services', 'features', ['entries', 'customLayer']],
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
    },
  }
}

const _setup = (config?: Config) => {
  const logger = {
    info: sinon.stub(),
    warn: sinon.stub(),
    trace: sinon.stub(),
    debug: sinon.stub(),
    error: sinon.stub(),
  }
  const functionLogger = sinon.stub().returns(logger)
  const layerLogger = {
    ...logger,
    getFunctionLogger: sinon.stub().returns(functionLogger),
  }
  const domainLogger = {
    ...logger,
    getLayerLogger: sinon.stub().returns(layerLogger),
  }
  const mockLogMethod = sinon.stub()
  const rootLogger = compositeLogger([() => mockLogMethod])

  const services = {
    [CoreNamespace.layers]: layersServices.create(),
  }
  return {
    _logging: {
      rootLogger,
      mockLogMethod,
    },
    rootLogger,
    config: config || validConfig2(),
    constants: {
      runtimeId: 'unit-test-id',
      environment: 'unit-test',
      workingDirectory: '../../',
    },
    services,
  }
}

const annotatedFunctionConfig = () => {}

const crossLayerPropsPreservationConfig = () => {
  let capturedFromService: any = null
  let capturedFromContextService: any = null

  const domain1Services = {
    create: sinon.stub().returns({
      captureProps: (_args: any, crossLayerProps: any) => {
        capturedFromService = crossLayerProps
        return 'ok'
      },
    }),
  }

  const domain2Services = {
    create: sinon.stub().callsFake(context => ({
      proxyTodomain1: (_args: any, crossLayerProps: any) => {
        return context.services
          .getServices('domain1')
          ['captureProps']({ proxied: true }, crossLayerProps)
      },
    })),
  }

  const domain1 = { name: 'domain1', services: domain1Services }
  const domain2 = { name: 'domain2', services: domain2Services }

  return {
    config: {
      environment: 'unit-test',
      systemName: 'nil-core',
      [CoreNamespace.root]: {
        domains: [domain1, domain2],
        layerOrder: ['services', 'features'],
        logging: {
          logFormat: LogFormat.full,
          logLevel: LogLevelNames.trace,
        },
      },
    },
    getCapturedFromService: () => capturedFromService,
    getCapturedFromContextService: () => capturedFromContextService,
  }
}

const objectReferencePreservationConfig = () => {
  const sharedObject = {
    nested: {
      value: 'shared',
    },
  }

  const domain1 = {
    name: 'domain1',
    services: {
      create: sinon.stub().returns({
        sharedObject,
      }),
    },
  }

  const domain2 = {
    name: 'domain2',
    services: {
      create: sinon.stub().callsFake(context => ({
        getSharedObject: () => {
          return context.services.domain1.sharedObject
        },
      })),
    },
  }

  return {
    config: {
      environment: 'unit-test',
      systemName: 'nil-core',
      [CoreNamespace.root]: {
        domains: [domain1, domain2],
        layerOrder: ['services', 'features'],
        logging: {
          logFormat: LogFormat.full,
          logLevel: LogLevelNames.trace,
        },
      },
    },
    sharedObject,
  }
}

const contextPropertyRejectionConfig = () => {
  const domain1 = {
    name: 'domain1',
    services: {
      create: sinon.stub().callsFake(context => ({
        context,
        ping: () => 'ok',
      })),
    },
  }

  return {
    environment: 'unit-test',
    systemName: 'nil-core',
    [CoreNamespace.root]: {
      domains: [domain1],
      layerOrder: ['services', 'features'],
      logging: {
        logFormat: LogFormat.full,
        logLevel: LogLevelNames.trace,
      },
    },
  }
}

const compositeLayerSeesEarlierLayersConfig = () => {
  let capturedContext: any

  const domain1Models = {
    Jobs: {
      create: (props: any) => {
        return props.Model({
          pluralName: 'Jobs',
          namespace: 'domain1',
          properties: {
            id: PrimaryKeyUuidProperty(),
          },
        })
      },
    },
  }

  const domain1 = {
    name: 'domain1',
    models: domain1Models,
    services: {
      create: sinon.stub().returns({
        serviceMethod: () => 'ok',
      }),
    },
    features: {
      create: sinon.stub().returns({
        featureMethod: () => 'ok',
      }),
    },
    express: {
      create: sinon.stub().callsFake(context => {
        capturedContext = context
        return {}
      }),
    },
  }

  return {
    config: {
      environment: 'unit-test',
      systemName: 'nil-core',
      [CoreNamespace.root]: {
        domains: [domain1],
        layerOrder: ['services', 'features', ['entries', 'express']],
        modelCruds: true,
        logging: {
          logFormat: LogFormat.full,
          logLevel: LogLevelNames.trace,
        },
      },
    },
    getCapturedContext: () => capturedContext,
  }
}

describe('/src/layers.ts', () => {
  describe('#features.create()', () => {
    describe('#loadLayers()', () => {
      it('should preserve non-function object references in wrapped contexts', async () => {
        const { config, sharedObject } = objectReferencePreservationConfig()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const context = await instance.loadLayers()
        const actual = context.services.domain2.getSharedObject()
        assert.strictEqual(actual, sharedObject)
      })
      it('should reject layers that expose a context property', async () => {
        const config = contextPropertyRejectionConfig()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const promise = instance.loadLayers()
        await assert.isRejected(
          promise,
          /cannot expose a context property\. Use closure context instead\./
        )
      })
      it('should expose same-domain services and feature cruds to later composite layers during create', async () => {
        const { config, getCapturedContext } =
          compositeLayerSeesEarlierLayersConfig()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const capturedContext = getCapturedContext()
        assert.isFunction(capturedContext.services.domain1.serviceMethod)
        assert.isOk(capturedContext.services.domain1.cruds.Jobs)
        assert.isFunction(capturedContext.features.domain1.featureMethod)
        assert.isOk(capturedContext.features.domain1.cruds.Jobs)
      })
      it('should keep annotated functions intact even though they are wrdomained', async () => {
        const config = modelsConfig1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const context = await instance.loadLayers()
        assert.isOk(context.features.domain1.myFeature.schema)
      })
      it('should keep annotated functions intact through context', async () => {
        const config = modelsConfig1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const context = await instance.loadLayers()
        const actual = await context.features.domain2.getFeature1()
        const expected = {
          myOutput: true,
        }
        assert.deepEqual(actual, expected)
      })
      it('should have the feature/services info when feature is run that calls service.', async () => {
        const config = customLayer1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const context = await instance.loadLayers()
        await context.features.domain1.myFeature()
      })
      it('should produce layerLogger than when it logs, it has the domainName followed by the layerName', async () => {
        const config = customLayer1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const actualContext =
          inputs.config[
            '@node-in-layers/core'
          ].domains[0].services.create.getCall(0).args[0]
        actualContext.log.info('Test me')
        const actual = inputs._logging.mockLogMethod.getCall(0).args[0].logger
        const expected = 'domain1:services'
        assert.deepEqual(actual, expected)
      })
      it('should produce domain1:services:logIt when a function logger is used in a service.', async () => {
        const config = customLayer1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const fullContext = await instance.loadLayers()
        fullContext.services.domain1.logIt()
        const actual = inputs._logging.mockLogMethod.getCall(0).args[0].logger
        const expected = 'domain1:services:logIt'
        assert.deepEqual(actual, expected)
      })
      it('should pass domain1 customLayer to domain2 customLayer even if domain2 doesnt have a features layer', async () => {
        const config = customLayer1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const actual =
          config[CoreNamespace.root].domains[1].customLayer.create.getCall(0)
            .args[0].customLayer
        const expected = {
          domain1: { domain1: 'custom' },
        }
        assert.deepEqual(actual, expected)
      })
      it('should NOT pass domain1 customLayer to domain2 entries', async () => {
        const config = customLayer2()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const actual =
          config[CoreNamespace.root].domains[1].entries.create.getCall(0)
            .args[0].customLayer
        assert.isUndefined(actual)
      })
      it('should pass domain1 models to domain1 services', async () => {
        const config = modelsConfig1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const actual =
          config[CoreNamespace.root].domains[0].create.services.getCall(0)
            .args[0].models['domain1'].getModels
        assert.isOk(actual)
      })
      it('should have model CRUDS in services when modelCruds is true', async () => {
        const config = modelsConfig2()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const layers = await instance.loadLayers()
        const actual = Object.keys(layers.services.domain1.cruds)
        const expected = ['Model1']
        assert.isOk(actual)
      })
      it('should have model CRUDS in domain2.features when modelCruds is true', async () => {
        const config = modelsConfig2()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const layers = await instance.loadLayers()
        const actual = Object.keys(layers.features.domain2.cruds)
        const expected = ['Model1']
        assert.isOk(actual)
      })
      it('should NOT have model CRUDS in domain1.features when modelCruds is true because there are no features', async () => {
        const config = modelsConfig2()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const layers = await instance.loadLayers()
        const actual = get(layers, 'features.domain1.cruds')
        assert.isUndefined(actual)
      })
      describe('Model Cruds Logging and Factories', () => {
        it('should use the custom model cruds factory.', async () => {
          const customFactory = sinon.stub().returns({ create: () => 'custom' })
          const config = customFactoryConfig(customFactory)
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          assert.isTrue(customFactory.called)
          assert.equal(layers.services.domain1.cruds.Model1.create(), 'custom')
        })

        it('should use a specific custom model factory for a specific model.', async () => {
          const customFactory = sinon
            .stub()
            .returns({ create: () => 'custom-specific' })
          const factoryOverride = [
            {
              domain: 'domain1',
              model: 'Model1',
              factory: customFactory,
            },
          ]
          const config = customFactoryConfig(factoryOverride)
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          assert.isTrue(customFactory.called)
          assert.equal(
            layers.services.domain1.cruds.Model1.create(),
            'custom-specific'
          )
        })

        it('should NOT use a custom model factory when it isnt that specific model.', async () => {
          const customFactory = sinon
            .stub()
            .returns({ create: () => 'custom-specific' })
          const factoryOverride = [
            {
              domain: 'domain1',
              model: 'Model1',
              factory: customFactory,
            },
          ]
          const config = customFactoryConfig(factoryOverride)
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          // Model2 should not use the custom factory
          assert.isFunction(layers.services.domain1.cruds.Model2.create)
          assert.notEqual(
            layers.services.domain1.cruds.Model2.create,
            'custom-specific'
          )
        })

        it('should NOT log wrap if noModelLogWrap is true', async () => {
          // noModelLogWrap = true
          const config = customFactoryConfig(undefined, undefined, true)
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          await layers.services.domain1.cruds.Model1.retrieve('123')

          // The logger should not have been called with cruds:Model1:retrieve
          const logCalls = inputs._logging?.mockLogMethod?.getCalls() || []
          const crudsLogs = logCalls.filter(
            call => call.args[0].function === 'cruds:Model1:retrieve'
          )
          assert.equal(crudsLogs.length, 0)
        })

        it('should NOT log wrap if the domain is ignored', async () => {
          const config = customFactoryConfig(undefined, { domain1: true })
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          await layers.services.domain1.cruds.Model1.retrieve('123')

          const logCalls = inputs._logging?.mockLogMethod?.getCalls() || []
          const crudsLogs = logCalls.filter(
            call => call.args[0].function === 'cruds:Model1:retrieve'
          )
          assert.equal(crudsLogs.length, 0)
        })

        it('should NOT log wrap if the domain.layer is ignored', async () => {
          const config = customFactoryConfig(undefined, {
            'domain1.services': true,
          })
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          await layers.services.domain1.cruds.Model1.retrieve('123')

          const logCalls = inputs._logging?.mockLogMethod?.getCalls() || []
          // Services shouldn't be logged because it's ignored
          const crudsLogs = logCalls.filter(
            call => call.args[0].function === 'cruds:Model1:retrieve'
          )
          assert.equal(crudsLogs.length, 0)
        })

        it('should log wrap other domain layers if the domain.layer is not ignored', async () => {
          const config = customFactoryConfig(undefined, {
            'domain1.services': true,
          })
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          // Features are NOT ignored! Let's call a feature CRUDS function.
          await layers.features.domain1.cruds.Model1.retrieve('123')

          const logCalls = inputs._logging?.mockLogMethod?.getCalls() || []
          const crudsLogs = logCalls.filter(
            call => call.args[0].function === 'cruds:Model1:retrieve'
          )
          // It wrdomained the features layer! Should have "running" and "completed" (2 logs)
          assert.equal(crudsLogs.length, 2)
        })

        it('should NOT log wrap if the domain.*.PluralName is ignored', async () => {
          const config = customFactoryConfig(undefined, {
            'domain1.*.Model1': true,
          })
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          await layers.services.domain1.cruds.Model1.retrieve('123')
          await layers.services.domain1.cruds.Model2.retrieve('123')

          const logCalls = inputs._logging?.mockLogMethod?.getCalls() || []

          // Verify no Model1 logs
          const model1Logs = logCalls.filter(
            call => call.args[0].function === 'cruds:Model1:retrieve'
          )
          assert.equal(model1Logs.length, 0)

          // Model2 is NOT ignored, it should log 2 messages.
          const model2Logs = logCalls.filter(
            call => call.args[0].function === 'cruds:Model2:retrieve'
          )
          assert.equal(model2Logs.length, 2)
        })

        it('should include the model property in the log output when executing cruds', async () => {
          const config = customFactoryConfig()
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          await layers.features.domain1.cruds.Model1.retrieve('123')

          const logCalls = inputs._logging?.mockLogMethod?.getCalls() || []

          // Find the logs for the retrieve function we just called
          const retrieveLogs = logCalls.filter(
            call =>
              call.args[0]?.function === 'cruds:Model1:retrieve' &&
              call.args[0]?.layer === 'features'
          )

          // Ensure we found some logs
          assert.isAbove(retrieveLogs.length, 0)

          // Assert that the 'model' property is present and matches the model name
          retrieveLogs.forEach(log => {
            assert.equal(log.args[0].model, 'Model1')
            assert.equal(log.args[0].layer, 'features')
          })
        })

        it('should expose getModel() on feature-level model cruds', async () => {
          const input = customFactoryConfig()
          const instance = features.create(_setup(input) as any)
          const layers = await instance.loadLayers()
          const actual =
            layers.features.domain1.cruds.Model1.getModel().getModelDefinition()
              .pluralName
          const expected = 'Model1'
          assert.equal(actual, expected)
        })

        it('should filter modelCrudsFactory overrides by layer', async () => {
          const customFactory = sinon
            .stub()
            .returns({ create: () => 'features-only-custom' })
          const input = customFactoryConfig([
            {
              layer: 'features',
              factory: customFactory,
            },
          ])
          const instance = features.create(_setup(input) as any)
          const layers = await instance.loadLayers()
          const actual = {
            featureCreate: layers.features.domain1.cruds.Model1.create(),
            serviceIsDefault:
              layers.services.domain1.cruds.Model1.create !==
              layers.features.domain1.cruds.Model1.create,
          }
          const expected = {
            featureCreate: 'features-only-custom',
            serviceIsDefault: true,
          }
          assert.deepEqual(actual, expected)
        })

        it('should filter modelCrudsFactory overrides by domain', async () => {
          const otherDomainFactory = sinon
            .stub()
            .returns({ create: () => 'other-domain-custom' })
          const matchingDomainFactory = sinon
            .stub()
            .returns({ create: () => 'domain1-custom' })
          const input = customFactoryConfig([
            {
              domain: 'otherDomain',
              factory: otherDomainFactory,
            },
            {
              domain: 'domain1',
              factory: matchingDomainFactory,
            },
          ])
          const instance = features.create(_setup(input) as any)
          const layers = await instance.loadLayers()
          const actual = layers.services.domain1.cruds.Model1.create()
          const expected = 'domain1-custom'
          assert.equal(actual, expected)
          assert.equal(otherDomainFactory.callCount, 0)
        })

        it('should preserve non-function properties returned by a custom modelCrudsFactory', async () => {
          const customFactory = sinon.stub().returns({
            create: () => 'custom',
            metadata: 'crud-meta',
          })
          const input = customFactoryConfig(customFactory)
          const instance = features.create(_setup(input) as any)
          const layers = await instance.loadLayers()
          const actual = layers.services.domain1.cruds.Model1.metadata
          const expected = 'crud-meta'
          assert.equal(actual, expected)
        })
      })

      describe('#getModels()', () => {
        it('should have Model1 in output', async () => {
          const config = modelsConfig1()
          const inputs = _setup(config)
          const instance = features.create(inputs)
          await instance.loadLayers()
          const actual = config[CoreNamespace.root].domains[0].create.services
            .getCall(0)
            .args[0].models['domain1'].getModels().Model1
          assert.isOk(actual)
        })
        it('should NOT create Model1 if getModels isnt called', async () => {
          const config = modelsConfig1()
          const inputs = _setup(config)
          const instance = features.create(inputs)
          await instance.loadLayers()
          assert.isFalse(
            config[CoreNamespace.root].domains[0].models.Model1.create.called
          )
        })
        it('should create Model1 when getModels() is called', async () => {
          const config = modelsConfig1()
          const inputs = _setup(config)
          const instance = features.create(inputs)
          await instance.loadLayers()
          config[CoreNamespace.root].domains[0].create.services
            .getCall(0)
            .args[0].models['domain1'].getModels()
          assert.isTrue(
            config[CoreNamespace.root].domains[0].models.Model1.create.called
          )
        })
        it('should use CustomModelFactory provided by the config', async () => {
          const config = customModelsConfig1()
          const inputs = _setup(config)
          const instance = features.create(inputs)
          await instance.loadLayers()
          config[CoreNamespace.root].domains[3].services.create
            .getCall(0)
            .args[0].models['domain2'].getModels()
          assert.isTrue(
            config[CoreNamespace.root].domains[0].CustomModelFactory.called
          )
        })

        it('should throw when modelFactory namespace does not have a services object', async () => {
          const input: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              modelFactory: 'missingFactory',
              domains: [
                {
                  name: 'domain1',
                  models: {
                    Model1: {
                      create: props =>
                        props.Model({
                          pluralName: 'Model1',
                          namespace: 'domain1',
                          properties: { id: PrimaryKeyUuidProperty() },
                        }),
                    },
                  },
                  services: { create: () => ({}) },
                } as any,
              ],
              layerOrder: ['services'],
              logging: {
                logFormat: LogFormat.full,
                logLevel: LogLevelNames.silent,
              },
            },
          }
          const instance = features.create(_setup(input) as any)
          const actual = await instance
            .loadLayers()
            .then(() => undefined)
            .catch(err => err.message)
          const expected =
            'Namespace missingFactory does not have a services object'
          assert.equal(actual, expected)
        })

        it('should throw when modelFactory services object does not have getModelProps', async () => {
          const input: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              modelFactory: 'noPropsDomain',
              domains: [
                {
                  name: 'noPropsDomain',
                  services: { create: () => ({}) },
                } as any,
                {
                  name: 'domain1',
                  models: {
                    Model1: {
                      create: props =>
                        props.Model({
                          pluralName: 'Model1',
                          namespace: 'domain1',
                          properties: { id: PrimaryKeyUuidProperty() },
                        }),
                    },
                  },
                  services: { create: () => ({}) },
                } as any,
              ],
              layerOrder: ['services'],
              logging: {
                logFormat: LogFormat.full,
                logLevel: LogLevelNames.silent,
              },
            },
          }
          const instance = features.create(_setup(input) as any)
          const actual = await instance
            .loadLayers()
            .then(() => undefined)
            .catch(err => err.message)
          const expected =
            'Namespace noPropsDomain does not have a services object with a getModelProps(context: ServicesContext) function'
          assert.equal(actual, expected)
        })

        it('should use customModelFactory when configured with a string namespace', async () => {
          const customGetModelProps = sinon.stub().returns({
            Model,
            fetcher: DoNothingFetcher,
          })
          const servicesCreate = sinon.stub().returns({})
          const input: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              customModelFactory: {
                domain1: {
                  Model1: 'customMfDomain',
                },
              },
              domains: [
                {
                  name: 'customMfDomain',
                  services: {
                    create: () => ({
                      getModelProps: customGetModelProps,
                    }),
                  },
                } as any,
                {
                  name: 'domain1',
                  models: {
                    Model1: {
                      create: props =>
                        props.Model({
                          pluralName: 'Model1',
                          namespace: 'domain1',
                          properties: { id: PrimaryKeyUuidProperty() },
                        }),
                    },
                  },
                  services: { create: servicesCreate },
                } as any,
              ],
              layerOrder: ['services'],
              logging: {
                logFormat: LogFormat.full,
                logLevel: LogLevelNames.silent,
              },
            },
          }
          const instance = features.create(_setup(input) as any)
          await instance.loadLayers()
          const models = servicesCreate
            .getCall(0)
            .args[0].models['domain1'].getModels()
          const actual = {
            callCount: customGetModelProps.callCount,
            pluralName: models.Model1.getModelDefinition().pluralName,
          }
          const expected = {
            callCount: 1,
            pluralName: 'Model1',
          }
          assert.deepEqual(actual, expected)
        })

        it('should use customModelFactory with extra args when configured with a tuple', async () => {
          const customGetModelProps = sinon.stub().returns({
            Model,
            fetcher: DoNothingFetcher,
          })
          const servicesCreate = sinon.stub().returns({})
          const input: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              customModelFactory: {
                domain1: {
                  Model1: ['customMfDomain', 'logDatabase'],
                },
              },
              domains: [
                {
                  name: 'customMfDomain',
                  services: {
                    create: () => ({
                      getModelProps: customGetModelProps,
                    }),
                  },
                } as any,
                {
                  name: 'domain1',
                  models: {
                    Model1: {
                      create: props =>
                        props.Model({
                          pluralName: 'Model1',
                          namespace: 'domain1',
                          properties: { id: PrimaryKeyUuidProperty() },
                        }),
                    },
                  },
                  services: { create: servicesCreate },
                } as any,
              ],
              layerOrder: ['services'],
              logging: {
                logFormat: LogFormat.full,
                logLevel: LogLevelNames.silent,
              },
            },
          }
          const instance = features.create(_setup(input) as any)
          await instance.loadLayers()
          servicesCreate.getCall(0).args[0].models['domain1'].getModels()
          const actual = customGetModelProps.getCall(0).args[1]
          const expected = 'logDatabase'
          assert.equal(actual, expected)
        })

        it('should throw when customModelFactory points to a namespace without getModelProps', async () => {
          const servicesCreate = sinon.stub().returns({})
          const input: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              customModelFactory: {
                domain1: {
                  Model1: 'missingCustomMf',
                },
              },
              domains: [
                {
                  name: 'domain1',
                  models: {
                    Model1: {
                      create: props =>
                        props.Model({
                          pluralName: 'Model1',
                          namespace: 'domain1',
                          properties: { id: PrimaryKeyUuidProperty() },
                        }),
                    },
                  },
                  services: { create: servicesCreate },
                } as any,
              ],
              layerOrder: ['services'],
              logging: {
                logFormat: LogFormat.full,
                logLevel: LogLevelNames.silent,
              },
            },
          }
          const instance = features.create(_setup(input) as any)
          await instance.loadLayers()
          const actual = () =>
            servicesCreate.getCall(0).args[0].models['domain1'].getModels()
          const expected =
            'Configuration requires that Model named Model1 receive a model props from missingCustomMf'
          assert.throws(actual, expected)
        })

        it('should throw when a model constructor does not have a create function', async () => {
          const servicesCreate = sinon.stub().returns({})
          const input: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [
                {
                  name: 'domain1',
                  models: {
                    BrokenModel: {} as any,
                  },
                  services: { create: servicesCreate },
                } as any,
              ],
              layerOrder: ['services'],
              logging: {
                logFormat: LogFormat.full,
                logLevel: LogLevelNames.silent,
              },
            },
          }
          const instance = features.create(_setup(input) as any)
          await instance.loadLayers()
          const actual = () =>
            servicesCreate.getCall(0).args[0].models['domain1'].getModels()
          const expected = 'Model constructor must have a create function'
          assert.throws(actual, expected)
        })

        describe('#getModel()', () => {
          it('should pass domain1 models via the getModel to domain2 models', async () => {
            const config = modelsConfig1()
            const inputs = _setup(config)
            const instance = features.create(inputs)
            await instance.loadLayers()
            config[CoreNamespace.root].domains[1].create.services
              .getCall(0)
              .args[0].models['domain2'].getModels()
            const actual = config[
              CoreNamespace.root
            ].domains[1].models.Model2.create
              .getCall(0)
              .args[0].getModel('domain1', 'Model1')()
              .getModelDefinition().pluralName
            const expected = 'Model1'
            assert.equal(actual, expected)
          })

          it('should throw when namespace does not exist or has no models', async () => {
            const input = modelsConfig1()
            const instance = features.create(_setup(input) as any)
            await instance.loadLayers()
            input[CoreNamespace.root].domains[1].create.services
              .getCall(0)
              .args[0].models['domain2'].getModels()
            const getModelFn =
              input[CoreNamespace.root].domains[1].models.Model2.create.getCall(
                0
              ).args[0].getModel
            const actual = () => getModelFn('missingNamespace', 'Model1')
            const expected =
              'A domain with models does not exist for namespace missingNamespace'
            assert.throws(actual, expected)
          })

          it('should throw when model name does not exist in namespace', async () => {
            const input = modelsConfig1()
            const instance = features.create(_setup(input) as any)
            await instance.loadLayers()
            input[CoreNamespace.root].domains[1].create.services
              .getCall(0)
              .args[0].models['domain2'].getModels()
            const getModelFn =
              input[CoreNamespace.root].domains[1].models.Model2.create.getCall(
                0
              ).args[0].getModel
            const actual = () => getModelFn('domain1', 'MissingModel')
            const expected =
              'A model named MissingModel does not exist for namespace domain1'
            assert.throws(actual, expected)
          })
        })
      })
      it('should pass domain1 models to domain1 services', async () => {
        const config = modelsConfig1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const actual =
          config[CoreNamespace.root].domains[0].create.services.getCall(0)
            .args[0].models['domain1']
        assert.isOk(actual)
      })
      it('should call layerB of domain2', async () => {
        const config = compositeLayersConfig1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const actual =
          config[CoreNamespace.root].domains[1].create.layerB.called
        assert.isTrue(actual)
      })
      it('should show NOT show features when layer C is loaded', async () => {
        const config = compositeLayersConfig1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const actual =
          config[CoreNamespace.root].domains[1].create.layerC.getCall(0).args[0]
        assert.isUndefined(actual.features)
      })
      it('should show only layer A and Layer B when layer C is loaded', async () => {
        const config = compositeLayersConfig1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const actual =
          config[CoreNamespace.root].domains[1].create.layerC.getCall(0).args[0]
        assert.isOk(actual.layerA)
        assert.isOk(actual.layerB)
      })
      it('should show only layer A when layer B is loaded', async () => {
        const config = compositeLayersConfig1()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        await instance.loadLayers()
        const actual =
          config[CoreNamespace.root].domains[1].create.layerB.getCall(0).args[0]
        assert.isOk(actual.layerA)
        assert.isUndefined(actual.layerB)
      })
      it('should load services for fakedomain', async () => {
        const inputs = _setup()
        const instance = features.create(inputs)
        const actual = await instance.loadLayers()
        assert.isOk(actual.services['fakedomain'])
      })
      it('should allow lower service domain to call higher service domain using getServices()', async () => {
        const config = crossDomainServiceLookupConfig()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const layers = await instance.loadLayers()
        const actual = layers.services.domain1.myFunc()
        const expected = 'Hello World'
        assert.deepEqual(actual, expected)
      })
      it('should allow features to call services using getServices()', async () => {
        const config = crossDomainVisibilityConfig()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const layers = await instance.loadLayers()
        const actual = layers.features.domain1.callHigherService()
        const expected = 'Hello World'
        assert.deepEqual(actual, expected)
      })
      it('should blow up when a service tries to call context.features.getFeatures()', async () => {
        const config = crossDomainVisibilityConfig()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const layers = await instance.loadLayers()
        assert.throws(() =>
          layers.services.domain1.blowUpIfTryingToReadFeatures()
        )
      })
      it('should allow a higher-than-features layer to call getFeatures()', async () => {
        const config = higherThanFeaturesLayerCanGetFeaturesConfig()
        const inputs = _setup(config)
        const instance = features.create(inputs)
        const layers = await instance.loadLayers()
        const actual = layers.customLayer.domain2.callHigherFeature()
        const expected = 'Hello World'
        assert.deepEqual(actual, expected)
      })
      it('should load features for fakedomain', async () => {
        const inputs = _setup()
        const instance = features.create(inputs)
        const actual = await instance.loadLayers()
        assert.isOk(actual.features['fakedomain'])
      })
      it('should NOT load features for fakedomain2', async () => {
        const inputs = _setup()
        const instance = features.create(inputs)
        const actual = await instance.loadLayers()
        assert.isUndefined(actual.features['fakedomain2'])
      })
      it('should throw an exception when there is an domain that has a services object but create produced nothing', async () => {
        const inputs = _setup(validConfig3())
        const instance = features.create(inputs)
        const promise = instance.loadLayers()
        return assert.isRejected(promise)
      })
      describe('cross-layer props preservation through layer wrdomaining', () => {
        it('should pass extended cross-layer props through to a wrdomained service function', async () => {
          const { config, getCapturedFromService } =
            crossLayerPropsPreservationConfig()
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          layers.services.domain1.captureProps(
            { some: 'arg' },
            {
              logging: { ids: [{ requestId: '123' }] },
              requestInfo: { requestId: 'abc-123' },
            }
          )

          assert.deepEqual(getCapturedFromService()?.requestInfo, {
            requestId: 'abc-123',
          })
        })

        it('should inject logging ids when no cross-layer props are passed to a wrdomained service function', async () => {
          const { config, getCapturedFromService } =
            crossLayerPropsPreservationConfig()
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          layers.services.domain1.captureProps({ some: 'arg' })

          assert.isArray(getCapturedFromService()?.logging?.ids)
        })

        it('should pass extended cross-layer props through the context.services wrdomainer when one domain calls another', async () => {
          const { config, getCapturedFromService } =
            crossLayerPropsPreservationConfig()
          const inputs = _setup(config)
          const instance = features.create(inputs)
          const layers = await instance.loadLayers()

          layers.services.domain2.proxyTodomain1(
            { some: 'arg' },
            {
              logging: { ids: [{ requestId: '456' }] },
              requestInfo: { requestId: 'xyz-789' },
            }
          )

          assert.deepEqual(getCapturedFromService()?.requestInfo, {
            requestId: 'xyz-789',
          })
        })
      })

      describe('wireup-time FunctionLoggingOptions & runtime CrossLayerLoggingOverrides', () => {
        it('should inspect withLoggingOptions and annotatedFunction logging at wireup time, preserve metadata, and not leak to inner calls', async () => {
          const authDomain = {
            name: 'auth',
            services: {
              create: () => ({
                findUser: (username: string) => ({
                  id: `u-${username}`,
                  username,
                }),
                mintToken: withLoggingOptions(
                  (userId: string) => ({
                    token: `jwt-for-${userId}`,
                  }),
                  { omitResponse: true }
                ),
                silentPing: withLoggingOptions(() => ({ ok: true }), {
                  ignore: true,
                }),
              }),
            },
            features: {
              create: (context: any) => ({
                login: annotatedFunction(
                  {
                    functionName: 'login',
                    domain: 'auth',
                    args: z.object({
                      request: z.object({
                        username: z.string(),
                        password: z.string(),
                      }),
                    }),
                    returns: z.object({
                      user: z.object({ id: z.string() }),
                      token: z.string(),
                      loginApproach: z.string(),
                    }),
                    logging: {
                      includeArgs: ['request.username'],
                      includeResponse: ['user.id', 'loginApproach'],
                    },
                  },
                  async (props, crossLayerProps) => {
                    const user = context.services.auth.findUser(
                      props.request.username,
                      crossLayerProps
                    )
                    const minted = context.services.auth.mintToken(
                      user.id,
                      crossLayerProps
                    )
                    context.services.auth.silentPing(crossLayerProps)
                    return {
                      user: { id: user.id },
                      token: minted.token,
                      loginApproach: 'password',
                    }
                  }
                ),
                wrappedAnnotated: withLoggingOptions(
                  annotatedFunction(
                    {
                      functionName: 'wrappedAnnotated',
                      domain: 'auth',
                      args: z.object({
                        username: z.string(),
                        secret: z.string(),
                      }),
                      returns: z.object({ ok: z.boolean() }),
                    },
                    async () => ({ ok: true })
                  ),
                  { includeArgs: props => ({ username: props.username }) }
                ),
              }),
            },
          }

          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [authDomain as any],
              layerOrder: ['services', 'features'],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }
          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          // Metadata preserved on both annotatedFunction and withLoggingOptions(annotatedFunction)
          assert.isOk(layers.features.auth.login.schema)
          assert.equal(layers.features.auth.login.functionName, 'login')
          assert.equal(layers.features.auth.login.domain, 'auth')
          assert.isOk(getFunctionLoggingOptions(layers.features.auth.login))
          assert.isOk(layers.features.auth.wrappedAnnotated.schema)
          assert.equal(
            layers.features.auth.wrappedAnnotated.functionName,
            'wrappedAnnotated'
          )

          // Caller passes overrides-only crossLayerProps trying to widen login's allowlist
          const callerProps = crossLayerPropsWithLoggingOverrides({
            includeArgs: ['request.username', 'request.password'],
            includeResponse: ['token'],
          })
          const result = await layers.features.auth.login(
            {
              request: { username: 'alice', password: 'super-secret-password' },
            },
            callerProps
          )
          assert.deepEqual(result, {
            user: { id: 'u-alice' },
            token: 'jwt-for-u-alice',
            loginApproach: 'password',
          })

          await layers.features.auth.wrappedAnnotated({
            username: 'bob',
            secret: 'do-not-log-bob-secret',
          })

          const messages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          const serialized = JSON.stringify(messages)
          assert.notInclude(serialized, 'super-secret-password')
          assert.notInclude(serialized, 'jwt-for-u-alice')
          assert.notInclude(serialized, 'do-not-log-bob-secret')

          // login Executing log only has request.username
          const loginExec = messages.find(
            m =>
              m.message === 'Executing features function' &&
              m.function === 'login'
          )
          assert.deepEqual(loginExec.args, [{ request: { username: 'alice' } }])

          // login Executed log was narrowed by caller's includeResponse: ['token'] intersecting with wireup ['user.id', 'loginApproach'] -> {}
          const loginDone = messages.find(
            m =>
              m.message === 'Executed features function' &&
              m.function === 'login'
          )
          assert.deepEqual(loginDone.result, {})

          // findUser (inner service with no loggingOptions) STILL logs its full args & result (overrides did not leak!)
          const findUserExec = messages.find(
            m =>
              m.message === 'Executing services function' &&
              m.function === 'findUser'
          )
          const findUserDone = messages.find(
            m =>
              m.message === 'Executed services function' &&
              m.function === 'findUser'
          )
          assert.deepEqual(findUserExec.args, ['alice'])
          assert.deepEqual(findUserDone.result, {
            id: 'u-alice',
            username: 'alice',
          })

          // mintToken logs args, omits response
          const mintExec = messages.find(
            m =>
              m.message === 'Executing services function' &&
              m.function === 'mintToken'
          )
          const mintDone = messages.find(
            m =>
              m.message === 'Executed services function' &&
              m.function === 'mintToken'
          )
          assert.deepEqual(mintExec.args, ['u-alice'])
          assert.notProperty(mintDone, 'result')

          // silentPing produced ZERO wrap logs
          assert.isUndefined(messages.find(m => m.function === 'silentPing'))

          // wrappedAnnotated selector ran and logged only username
          const wrappedExec = messages.find(
            m =>
              m.message === 'Executing features function' &&
              m.function === 'wrappedAnnotated'
          )
          assert.deepEqual(wrappedExec.args, { username: 'bob' })
        })

        it('should honor withLoggingOptions on custom modelCrudsFactory functions', async () => {
          const SecretsModel = {
            create: (props: any) =>
              props.Model({
                pluralName: 'Secrets',
                namespace: 'vault',
                properties: {
                  id: PrimaryKeyUuidProperty(),
                },
              }),
          }
          const vaultDomain = {
            name: 'vault',
            models: { Secrets: SecretsModel },
            services: { create: () => ({}) },
          }
          const customFactory = (model: any) => ({
            getModel: () => (typeof model === 'function' ? model() : model),
            create: withLoggingOptions(
              async (data: { id: string; secretValue: string }) => data,
              {
                includeArgs: ['id'],
                omitResponse: true,
              }
            ),
            retrieve: async () => undefined,
            update: async () => ({}) as any,
            delete: async () => undefined,
            search: async () => ({ instances: [] }) as any,
            bulkInsert: async () => undefined,
            bulkDelete: async () => undefined,
          })

          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [vaultDomain as any],
              layerOrder: ['services'],
              modelCruds: true,
              modelCrudsFactory: customFactory as any,
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }
          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          await layers.services.vault.cruds.Secrets.create({
            id: 'sec-1',
            secretValue: 'ultra-secret-value',
          })

          const messages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          assert.notInclude(JSON.stringify(messages), 'ultra-secret-value')
          const execMsg = messages.find(
            m => m.message === 'Executing services function'
          )
          const doneMsg = messages.find(
            m => m.message === 'Executed services function'
          )
          assert.deepEqual(execMsg.args, [{ id: 'sec-1' }])
          assert.notProperty(doneMsg, 'result')
        })

        it('should honor sanitizeLogging defaults and selective undos through layer wireup', async () => {
          const authDomain = {
            name: 'auth',
            services: {
              create: () => ({
                defaultSanitized: sanitizeLogging(
                  async (creds: { username: string; password: string }) => ({
                    userId: 'u-1',
                    accessToken: `tok-${creds.password}`,
                  })
                ),
                partialArgsSanitized: sanitizeLogging(
                  async (creds: { username: string; password: string }) => ({
                    userId: 'u-2',
                    accessToken: `tok-${creds.password}`,
                  }),
                  {
                    includeArgs: ['username'],
                  }
                ),
                responseOnlySanitized: sanitizeLogging(
                  async (keyId: string) => ({
                    apiKey: `secret-key-${keyId}`,
                  }),
                  {
                    omitArgs: false,
                  }
                ),
              }),
            },
          }
          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [authDomain as any],
              layerOrder: ['services'],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }
          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          await layers.services.auth.defaultSanitized({
            username: 'alice',
            password: 'super-secret-password-1',
          })
          await layers.services.auth.partialArgsSanitized({
            username: 'bob',
            password: 'super-secret-password-2',
          })
          await layers.services.auth.responseOnlySanitized('key-42')

          const messages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          const serialized = JSON.stringify(messages)
          assert.notInclude(serialized, 'super-secret-password-1')
          assert.notInclude(serialized, 'super-secret-password-2')
          assert.notInclude(serialized, 'secret-key-key-42')

          const defaultExec = messages.find(
            m =>
              m.function === 'defaultSanitized' &&
              m.message === 'Executing services function'
          )
          const defaultDone = messages.find(
            m =>
              m.function === 'defaultSanitized' &&
              m.message === 'Executed services function'
          )
          assert.isDefined(defaultExec)
          assert.isDefined(defaultDone)
          assert.notProperty(defaultExec, 'args')
          assert.notProperty(defaultDone, 'result')

          const partialExec = messages.find(
            m =>
              m.function === 'partialArgsSanitized' &&
              m.message === 'Executing services function'
          )
          const partialDone = messages.find(
            m =>
              m.function === 'partialArgsSanitized' &&
              m.message === 'Executed services function'
          )
          assert.deepEqual(partialExec.args, [{ username: 'bob' }])
          assert.notProperty(partialDone, 'result')

          const respOnlyExec = messages.find(
            m =>
              m.function === 'responseOnlySanitized' &&
              m.message === 'Executing services function'
          )
          const respOnlyDone = messages.find(
            m =>
              m.function === 'responseOnlySanitized' &&
              m.message === 'Executed services function'
          )
          assert.deepEqual(respOnlyExec.args, ['key-42'])
          assert.notProperty(respOnlyDone, 'result')
        })
      })

      describe('ignoreLayerFunctions', () => {
        it('should honor domain-level ignore ({ domain: true }) across services, features, and composite layers', async () => {
          const restDomain = {
            name: '@node-in-layers/rest-api/express',
            services: {
              create: () => ({
                svcFn: () => 'svc-ok',
              }),
            },
            features: {
              create: () => ({
                featFn: () => 'feat-ok',
              }),
            },
            express: {
              create: () => ({
                addRoute: () => 'route-added',
              }),
            },
          }
          const consumerDomain = {
            name: 'consumer',
            express: {
              create: (ctx: any) => {
                ctx.express['@node-in-layers/rest-api/express'].addRoute()
                return {
                  consumerRoute: () => 'consumer-ok',
                }
              },
            },
          }
          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [restDomain as any, consumerDomain as any],
              layerOrder: ['services', 'features', ['entries', 'express']],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
                ignoreLayerFunctions: {
                  '@node-in-layers/rest-api/express': true,
                },
              },
            },
          }
          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          layers.services['@node-in-layers/rest-api/express'].svcFn()
          layers.features['@node-in-layers/rest-api/express'].featFn()
          layers.express['@node-in-layers/rest-api/express'].addRoute()
          layers.express.consumer.consumerRoute()

          const messages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          const restLogs = messages.filter(
            m =>
              typeof m.logger === 'string' &&
              m.logger.startsWith('@node-in-layers/rest-api/express:')
          )
          const consumerLogs = messages.filter(
            m => m.function === 'consumerRoute'
          )
          assert.equal(restLogs.length, 0)
          assert.isAtLeast(consumerLogs.length, 2)
        })

        it('should ignore ONLY the specified function in nested syntax ({ domain: { express: { addRoute: true } } }) and still log sibling functions', async () => {
          const restDomain = {
            name: '@node-in-layers/rest-api/express',
            express: {
              create: () => ({
                addRoute: () => 'route-added',
                getApp: () => 'app-ok',
              }),
            },
          }
          const consumerDomain = {
            name: 'consumer',
            express: {
              create: (ctx: any) => {
                // Called at loadLayers() time
                ctx.express['@node-in-layers/rest-api/express'].addRoute()
                return {}
              },
            },
          }
          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [restDomain as any, consumerDomain as any],
              layerOrder: ['services', 'features', ['entries', 'express']],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
                ignoreLayerFunctions: {
                  '@node-in-layers/rest-api/express': {
                    express: {
                      addRoute: true,
                    },
                  },
                },
              },
            },
          }
          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          // Verify nothing was logged for addRoute during loadLayers()
          const loadTimeMessages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          assert.equal(
            loadTimeMessages.filter(m => m.function === 'addRoute').length,
            0
          )

          // Verify sibling getApp IS still log-wrapped
          layers.express['@node-in-layers/rest-api/express'].getApp()
          const allMessages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          assert.equal(
            allMessages.filter(m => m.function === 'addRoute').length,
            0
          )
          assert.isAtLeast(
            allMessages.filter(m => m.function === 'getApp').length,
            2
          )
        })

        it('should NOT ignore a layer when nested function ignore is explicitly false', async () => {
          const restDomain = {
            name: '@node-in-layers/rest-api/express',
            express: {
              create: () => ({
                addRoute: () => 'route-added',
                getApp: () => 'app-ok',
              }),
            },
          }
          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [restDomain as any],
              layerOrder: ['services', 'features', ['entries', 'express']],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
                ignoreLayerFunctions: {
                  '@node-in-layers/rest-api/express': {
                    express: {
                      addRoute: false,
                    },
                  },
                },
              },
            },
          }
          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          layers.express['@node-in-layers/rest-api/express'].addRoute()
          layers.express['@node-in-layers/rest-api/express'].getApp()

          const messages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          assert.isAtLeast(
            messages.filter(m => m.function === 'addRoute').length,
            2
          )
          assert.isAtLeast(
            messages.filter(m => m.function === 'getApp').length,
            2
          )
        })

        it('should honor flat function keys, wildcard layer keys, and dotted domain names without mutating config', async () => {
          const dottedDomain = {
            name: 'my.dotted.domain',
            services: {
              create: () => ({
                ignoredFn: () => 'ignored',
                loggedFn: () => 'logged',
              }),
            },
          }
          const flatDomain = {
            name: 'internalClient',
            services: {
              create: () => ({
                getClient: () => 'client',
                ping: () => 'pong',
              }),
            },
            features: {
              create: () => ({
                sharedNoisy: () => 'noisy',
                normalFeat: () => 'feat',
              }),
            },
          }
          const configuredIgnore = {
            'internalClient.services.getClient': true,
            'internalClient.*.sharedNoisy': true,
            'my.dotted.domain': {
              services: {
                ignoredFn: true,
              },
            },
          }
          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [dottedDomain as any, flatDomain as any],
              layerOrder: ['services', 'features'],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
                ignoreLayerFunctions: configuredIgnore,
              },
            },
          }
          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          layers.services['my.dotted.domain'].ignoredFn()
          layers.services['my.dotted.domain'].loggedFn()
          layers.services.internalClient.getClient()
          layers.services.internalClient.ping()
          layers.features.internalClient.sharedNoisy()
          layers.features.internalClient.normalFeat()

          const messages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          assert.equal(
            messages.filter(m => m.function === 'ignoredFn').length,
            0
          )
          assert.isAtLeast(
            messages.filter(m => m.function === 'loggedFn').length,
            2
          )
          assert.equal(
            messages.filter(m => m.function === 'getClient').length,
            0
          )
          assert.isAtLeast(
            messages.filter(m => m.function === 'ping').length,
            2
          )
          assert.equal(
            messages.filter(m => m.function === 'sharedNoisy').length,
            0
          )
          assert.isAtLeast(
            messages.filter(m => m.function === 'normalFeat').length,
            2
          )
          // Config object must NOT have been mutated with default otel key
          assert.isUndefined(
            (configuredIgnore as Record<string, unknown>)[
              `${CoreNamespace.otel}.services`
            ]
          )
        })

        it('should honor nested model CRUD function ignore without ignoring sibling CRUD operations or regular layer functions', async () => {
          const ItemModel = {
            create: (props: any) =>
              props.Model({
                pluralName: 'Items',
                namespace: 'shop',
                properties: {
                  id: PrimaryKeyUuidProperty(),
                },
              }),
          }
          const shopDomain = {
            name: 'shop',
            models: { Items: ItemModel },
            services: {
              create: () => ({
                regularServiceFn: () => 'svc',
              }),
            },
          }
          const customFactory = (model: any) => ({
            getModel: () => (typeof model === 'function' ? model() : model),
            create: async (data: any) => data,
            retrieve: async (id: string) => ({ id }),
            update: async () => ({}) as any,
            delete: async () => undefined,
            search: async () => ({ instances: [] }) as any,
            bulkInsert: async () => undefined,
            bulkDelete: async () => undefined,
          })
          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [shopDomain as any],
              layerOrder: ['services'],
              modelCruds: true,
              modelCrudsFactory: customFactory as any,
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
                ignoreLayerFunctions: {
                  shop: {
                    services: {
                      Items: {
                        create: true,
                      },
                    },
                  },
                },
              },
            },
          }
          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          await layers.services.shop.cruds.Items.create({ id: '1' })
          await layers.services.shop.cruds.Items.retrieve('1')
          layers.services.shop.regularServiceFn()

          const messages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          assert.equal(
            messages.filter(m => m.function === 'cruds:Items:create').length,
            0
          )
          assert.isAtLeast(
            messages.filter(m => m.function === 'cruds:Items:retrieve').length,
            2
          )
          assert.isAtLeast(
            messages.filter(m => m.function === 'regularServiceFn').length,
            2
          )
        })
      })

      describe('#dispose()', () => {
        it('should dispose layers in inverse order: reverse layers outer (composite right-to-left) and reverse domains inner', async () => {
          const order: string[] = []
          const makeDomain = (name: string) => ({
            name,
            services: {
              create: () => ({
                ping: () => `${name}:services`,
                dispose: async () => {
                  order.push(`${name}:services`)
                },
              }),
            },
            features: {
              create: () => ({
                run: () => `${name}:features`,
                dispose: async () => {
                  order.push(`${name}:features`)
                },
              }),
            },
            entries: {
              create: () => ({
                start: () => `${name}:entries`,
                dispose: async () => {
                  order.push(`${name}:entries`)
                },
              }),
            },
            express: {
              create: () => ({
                listen: () => `${name}:express`,
                dispose: async () => {
                  order.push(`${name}:express`)
                },
              }),
            },
          })

          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [
                makeDomain('domain1') as any,
                makeDomain('domain2') as any,
              ],
              layerOrder: ['services', 'features', ['entries', 'express']],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }

          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          await instance.loadLayers()
          await instance.dispose()

          const expected = [
            'domain2:express',
            'domain1:express',
            'domain2:entries',
            'domain1:entries',
            'domain2:features',
            'domain1:features',
            'domain2:services',
            'domain1:services',
          ]
          assert.deepEqual(order, expected)
        })

        it('should await async dispose functions sequentially and support sync dispose functions', async () => {
          const events: string[] = []
          const delay = (ms: number) =>
            new Promise(resolve => setTimeout(resolve, ms))

          const domain1 = {
            name: 'domain1',
            services: {
              create: () => ({
                dispose: () => {
                  events.push('domain1:services:sync')
                },
              }),
            },
            features: {
              create: () => ({
                dispose: async () => {
                  events.push('domain1:features:start')
                  await delay(20)
                  events.push('domain1:features:end')
                },
              }),
            },
          }

          const domain2 = {
            name: 'domain2',
            services: {
              create: () => ({
                // No dispose on this layer
                ping: () => 'pong',
              }),
            },
            features: {
              create: () => ({
                dispose: async () => {
                  events.push('domain2:features:start')
                  await delay(20)
                  events.push('domain2:features:end')
                },
              }),
            },
          }

          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [domain1 as any, domain2 as any],
              layerOrder: ['services', 'features'],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }

          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          await instance.loadLayers()
          await instance.dispose()

          const expected = [
            'domain2:features:start',
            'domain2:features:end',
            'domain1:features:start',
            'domain1:features:end',
            'domain1:services:sync',
          ]
          assert.deepEqual(events, expected)
        })

        it('should catch both sync throws and async rejections during dispose, log ErrorObject, and continue disposing remaining layers', async () => {
          const order: string[] = []

          const domain1 = {
            name: 'domain1',
            services: {
              create: () => ({
                dispose: async () => {
                  order.push('domain1:services')
                },
              }),
            },
            features: {
              create: () => ({
                dispose: () => {
                  order.push('domain1:features:sync-throw')
                  throw new Error('sync dispose boom')
                },
              }),
            },
          }

          const domain2 = {
            name: 'domain2',
            services: {
              create: () => ({
                dispose: async () => {
                  order.push('domain2:services:async-reject')
                  return Promise.reject(new Error('async dispose boom'))
                },
              }),
            },
            features: {
              create: () => ({
                dispose: async () => {
                  order.push('domain2:features')
                },
              }),
            },
          }

          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [domain1 as any, domain2 as any],
              layerOrder: ['services', 'features'],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }

          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          await instance.loadLayers()
          await instance.dispose()

          const expectedOrder = [
            'domain2:features',
            'domain1:features:sync-throw',
            'domain2:services:async-reject',
            'domain1:services',
          ]
          assert.deepEqual(order, expectedOrder)

          const messages = inputs._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          const errorLogs = messages.filter(
            m =>
              m.logLevel === LogLevelNames.error &&
              m.error?.code === 'DISPOSE_ERROR'
          )
          assert.equal(errorLogs.length, 2)
          assert.equal(
            errorLogs[0].message,
            'Failed to dispose domain1:features'
          )
          assert.equal(
            errorLogs[1].message,
            'Failed to dispose domain2:services'
          )
        })

        it('should honor optional logging.dispose.logLevel and errorLogLevel config (including silent)', async () => {
          const makeConfig = (disposeLogging: {
            logLevel?: LogLevelNames
            errorLogLevel?: LogLevelNames
          }): Config => ({
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [
                {
                  name: 'domain1',
                  services: {
                    create: () => ({
                      dispose: async () => {
                        throw new Error('configured level error')
                      },
                    }),
                  },
                  features: {
                    create: () => ({
                      dispose: async () => undefined,
                    }),
                  },
                } as any,
              ],
              layerOrder: ['services', 'features'],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
                dispose: disposeLogging,
              },
            },
          })

          // Custom info + warn levels
          const inputs1 = _setup(
            makeConfig({
              logLevel: LogLevelNames.info,
              errorLogLevel: LogLevelNames.warn,
            })
          )
          const instance1 = features.create(inputs1 as any)
          await instance1.loadLayers()
          await instance1.dispose()

          const messages1 = inputs1._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          assert.isTrue(
            messages1.some(
              m =>
                m.message === 'Disposing system' &&
                m.logLevel === LogLevelNames.info
            )
          )
          assert.isTrue(
            messages1.some(
              m =>
                m.message === 'Failed to dispose domain1:services' &&
                m.logLevel === LogLevelNames.warn &&
                m.error?.code === 'DISPOSE_ERROR'
            )
          )

          // Silent suppresses all dispose logs
          const inputs2 = _setup(
            makeConfig({
              logLevel: LogLevelNames.silent,
              errorLogLevel: LogLevelNames.silent,
            })
          )
          const instance2 = features.create(inputs2 as any)
          await instance2.loadLayers()
          await instance2.dispose()

          const messages2 = inputs2._logging.mockLogMethod
            .getCalls()
            .map(c => c.args[0])
          const disposeMessages2 = messages2.filter(
            m =>
              typeof m.message === 'string' &&
              (m.message.includes('Dispos') || m.message.includes('dispose'))
          )
          assert.equal(disposeMessages2.length, 0)
        })

        it('should hide per-layer dispose and system dispose from all consuming layers and returned layer objects', async () => {
          const captured: Record<string, any> = {}
          const sharedObject = { token: 'keep-reference' }

          const domain1 = {
            name: 'domain1',
            services: {
              create: (ctx: any) => {
                captured.domain1ServicesCtxHasDispose = 'dispose' in ctx
                return {
                  sharedObject,
                  ping: () => 'pong',
                  dispose: async () => undefined,
                }
              },
            },
            features: {
              create: (ctx: any) => {
                captured.domain1FeaturesCtxHasDispose = 'dispose' in ctx
                captured.domain1FeaturesSeesServiceDispose =
                  'dispose' in ctx.services.domain1
                return {
                  checkLateBound: () => ({
                    svcHasDispose:
                      'dispose' in (ctx.services.getServices('domain1') || {}),
                    featHasDispose:
                      'dispose' in (ctx.features.getFeatures('domain1') || {}),
                  }),
                  annotated: annotatedFunction(
                    {
                      functionName: 'annotated',
                      domain: 'domain1',
                      args: z.object({}),
                      returns: z.object({ ok: z.boolean() }),
                    },
                    async () => ({ ok: true })
                  ),
                  dispose: async () => undefined,
                }
              },
            },
            express: {
              create: (ctx: any) => {
                captured.domain1ExpressCtxHasDispose = 'dispose' in ctx
                captured.domain1ExpressSeesFeatureDispose =
                  'dispose' in ctx.features.domain1
                return {
                  route: () => 'ok',
                  dispose: async () => undefined,
                }
              },
            },
          }

          const domain2 = {
            name: 'domain2',
            services: {
              create: (ctx: any) => {
                captured.domain2ServicesSeesDomain1Dispose =
                  'dispose' in ctx.services.domain1
                return {
                  getShared: () => ctx.services.domain1.sharedObject,
                }
              },
            },
          }

          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [domain1 as any, domain2 as any],
              layerOrder: ['services', 'features', ['entries', 'express']],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }

          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          assert.isFalse(captured.domain1ServicesCtxHasDispose)
          assert.isFalse(captured.domain1FeaturesCtxHasDispose)
          assert.isFalse(captured.domain1ExpressCtxHasDispose)
          assert.isFalse(captured.domain1FeaturesSeesServiceDispose)
          assert.isFalse(captured.domain1ExpressSeesFeatureDispose)
          assert.isFalse(captured.domain2ServicesSeesDomain1Dispose)

          assert.isFalse('dispose' in layers.services.domain1)
          assert.isFalse('dispose' in layers.features.domain1)
          assert.isFalse('dispose' in layers.express.domain1)
          assert.isFalse('dispose' in layers)

          const lateBound = layers.features.domain1.checkLateBound()
          assert.deepEqual(lateBound, {
            svcHasDispose: false,
            featHasDispose: false,
          })

          // Preserve non-function object reference equality and annotated metadata
          assert.strictEqual(layers.services.domain2.getShared(), sharedObject)
          assert.isOk(layers.features.domain1.annotated.schema)
          assert.equal(
            layers.features.domain1.annotated.functionName,
            'annotated'
          )
          assert.equal(layers.features.domain1.annotated.domain, 'domain1')
        })

        it('should fail fast on any call after dispose, including log-ignored functions, model CRUDs, and getters', async () => {
          const ItemModel = {
            create: (props: any) =>
              props.Model({
                pluralName: 'Items',
                namespace: 'shop',
                properties: {
                  id: PrimaryKeyUuidProperty(),
                },
              }),
          }

          const capturedGetModels = state<(() => any) | undefined>(undefined)
          const shopDomain = {
            name: 'shop',
            models: { Items: ItemModel },
            services: {
              create: (ctx: any) => {
                capturedGetModels.set(ctx.models.shop.getModels)
                return {
                  normalSvc: () => 'svc-ok',
                  ignoredFnSvc: () => 'ignored-fn-ok',
                }
              },
            },
            features: {
              create: () => ({
                normalFeat: () => 'feat-ok',
              }),
            },
            express: {
              create: () => ({
                ignoredLayerFn: () => 'ignored-layer-ok',
              }),
            },
          }

          const ignoredDomain = {
            name: 'silentDomain',
            services: {
              create: () => ({
                ignoredDomainFn: () => 'ignored-domain-ok',
              }),
            },
          }

          const customFactory = (model: any) => ({
            getModel: () => (typeof model === 'function' ? model() : model),
            create: async (data: any) => data,
            retrieve: async (id: string) => ({ id }),
            update: async () => ({}) as any,
            delete: async () => undefined,
            search: async () => ({ instances: [] }) as any,
            bulkInsert: async () => undefined,
            bulkDelete: async () => undefined,
          })

          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [shopDomain as any, ignoredDomain as any],
              layerOrder: ['services', 'features', ['entries', 'express']],
              modelCruds: true,
              noModelLogWrap: true,
              modelCrudsFactory: customFactory as any,
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
                ignoreLayerFunctions: {
                  silentDomain: true,
                  'shop.express': true,
                  'shop.services.ignoredFnSvc': true,
                },
              },
            },
          }

          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          // Everything works before dispose
          assert.equal(layers.services.shop.normalSvc(), 'svc-ok')
          assert.equal(layers.services.shop.ignoredFnSvc(), 'ignored-fn-ok')
          assert.equal(layers.features.shop.normalFeat(), 'feat-ok')
          assert.equal(layers.express.shop.ignoredLayerFn(), 'ignored-layer-ok')
          assert.equal(
            layers.services.silentDomain.ignoredDomainFn(),
            'ignored-domain-ok'
          )
          assert.deepEqual(
            await layers.services.shop.cruds.Items.retrieve('1'),
            { id: '1' }
          )
          assert.isOk(layers.services.shop.cruds.Items.getModel())
          assert.isOk(capturedGetModels.get().instance()?.())
          assert.isOk(layers.services.getServices('shop'))
          assert.isOk(layers.features.getFeatures('shop'))

          await instance.dispose()

          // Every single call must fail fast after dispose
          const disposedPattern = /System has been disposed/
          assert.throws(() => layers.services.shop.normalSvc(), disposedPattern)
          assert.throws(
            () => layers.services.shop.ignoredFnSvc(),
            disposedPattern
          )
          assert.throws(
            () => layers.features.shop.normalFeat(),
            disposedPattern
          )
          assert.throws(
            () => layers.express.shop.ignoredLayerFn(),
            disposedPattern
          )
          assert.throws(
            () => layers.services.silentDomain.ignoredDomainFn(),
            disposedPattern
          )
          assert.throws(
            () => layers.services.shop.cruds.Items.retrieve('1'),
            disposedPattern
          )
          assert.throws(
            () => layers.services.shop.cruds.Items.getModel(),
            disposedPattern
          )
          assert.throws(
            () => layers.features.shop.cruds.Items.retrieve('1'),
            disposedPattern
          )
          assert.throws(
            () => capturedGetModels.get().instance()?.(),
            disposedPattern
          )
          assert.throws(
            () => layers.services.getServices('shop'),
            disposedPattern
          )
          assert.throws(
            () => layers.features.getFeatures('shop'),
            disposedPattern
          )
        })

        it('should fail fast on log-wrapped model CRUD functions after dispose (noModelLogWrap: false)', async () => {
          const ItemModel = {
            create: (props: any) =>
              props.Model({
                pluralName: 'Items',
                namespace: 'shop',
                properties: {
                  id: PrimaryKeyUuidProperty(),
                },
              }),
          }
          const customFactory = (model: any) => ({
            getModel: () => (typeof model === 'function' ? model() : model),
            create: async (data: any) => data,
            retrieve: async (id: string) => ({ id }),
            update: async () => ({}) as any,
            delete: async () => undefined,
            search: async () => ({ instances: [] }) as any,
            bulkInsert: async () => undefined,
            bulkDelete: async () => undefined,
          })
          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [
                {
                  name: 'shop',
                  models: { Items: ItemModel },
                  services: { create: () => ({}) },
                  features: { create: () => ({}) },
                } as any,
              ],
              layerOrder: ['services', 'features'],
              modelCruds: true,
              noModelLogWrap: false,
              modelCrudsFactory: customFactory as any,
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }
          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()

          assert.deepEqual(
            await layers.services.shop.cruds.Items.retrieve('2'),
            { id: '2' }
          )
          await instance.dispose()
          assert.throws(
            () => layers.services.shop.cruds.Items.retrieve('2'),
            /System has been disposed/
          )
          assert.throws(
            () => layers.features.shop.cruds.Items.retrieve('2'),
            /System has been disposed/
          )
        })

        it('should allow higher-layer dispose to call lower-layer services during Disposing, while blocking already-disposed layers', async () => {
          const events: string[] = []
          const expressRef = state<any>(undefined)

          const domain1 = {
            name: 'domain1',
            services: {
              create: () => ({
                flush: async () => {
                  events.push('services:flushed')
                },
                dispose: async () => {
                  events.push('services:disposed')
                },
              }),
            },
            features: {
              create: (ctx: any) => ({
                dispose: async () => {
                  await ctx.services.domain1.flush()
                  // Calling already-disposed express layer should fail fast
                  assert.throws(
                    () => expressRef.get().instance().ping(),
                    /System has been disposed/
                  )
                  events.push('features:expressBlocked=true')
                },
              }),
            },
            express: {
              create: () => ({
                ping: () => 'pong',
                dispose: async () => {
                  events.push('express:disposed')
                },
              }),
            },
          }

          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [domain1 as any],
              layerOrder: ['services', 'features', ['entries', 'express']],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }

          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          const layers: any = await instance.loadLayers()
          expressRef.set(layers.express.domain1)

          await instance.dispose()

          assert.deepEqual(events, [
            'express:disposed',
            'services:flushed',
            'features:expressBlocked=true',
            'services:disposed',
          ])
        })

        it('should be idempotent when dispose() is called concurrently or multiple times', async () => {
          const disposeStub = sinon
            .stub()
            .callsFake(() => new Promise(resolve => setTimeout(resolve, 15)))

          const config: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [
                {
                  name: 'domain1',
                  services: {
                    create: () => ({
                      dispose: disposeStub,
                    }),
                  },
                } as any,
              ],
              layerOrder: ['services'],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.trace,
              },
            },
          }

          const inputs = _setup(config)
          const instance = features.create(inputs as any)
          await instance.loadLayers()

          await Promise.all([instance.dispose(), instance.dispose()])
          await instance.dispose()

          assert.equal(disposeStub.callCount, 1)
        })
      })

      describe('async layer creation', () => {
        it('should await async create() on a regular layer', async () => {
          const input: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [
                {
                  name: 'domain1',
                  services: {
                    create: async () => ({
                      ping: () => 'pong',
                    }),
                  },
                } as any,
              ],
              layerOrder: ['services'],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.silent,
              },
            },
          }
          const instance = features.create(_setup(input) as any)
          const layers = await instance.loadLayers()
          const actual = layers.services.domain1.ping()
          const expected = 'pong'
          assert.equal(actual, expected)
        })

        it('should await async create() on a composite layer', async () => {
          const input: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [
                {
                  name: 'domain1',
                  layerA: {
                    create: async () => ({
                      ping: () => 'composite-pong',
                    }),
                  },
                } as any,
              ],
              layerOrder: [['layerA', 'layerB']],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.silent,
              },
            },
          }
          const instance = features.create(_setup(input) as any)
          const layers = await instance.loadLayers()
          const actual = (layers as any).layerA.domain1.ping()
          const expected = 'composite-pong'
          assert.equal(actual, expected)
        })

        it('should default to empty object when async create() on a composite layer resolves to undefined', async () => {
          const input: Config = {
            environment: 'unit-test',
            systemName: 'nil-core',
            [CoreNamespace.root]: {
              domains: [
                {
                  name: 'domain1',
                  layerA: {
                    create: async () => undefined as any,
                  },
                } as any,
              ],
              layerOrder: [['layerA', 'layerB']],
              logging: {
                logFormat: LogFormat.json,
                logLevel: LogLevelNames.silent,
              },
            },
          }
          const instance = features.create(_setup(input) as any)
          const layers = await instance.loadLayers()
          const actual = (layers as any).layerA.domain1
          const expected = {}
          assert.deepEqual(actual, expected)
        })
      })
    })
  })
})
