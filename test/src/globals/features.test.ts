import { describe, it } from 'mocha'
import { assert } from 'chai'
import sinon from 'sinon'
import { create } from '../../../src/globals/features.js'
import { CoreNamespace, LogFormat, LogLevelNames } from '../../../src/types.js'

describe('/src/globals/features.ts', () => {
  describe('#create()', () => {
    it('should throw when globals services are missing from context', () => {
      const input = {
        services: {},
      } as any
      const actual = () => create(input)
      const expected = `Services for ${CoreNamespace.globals} not found`
      assert.throws(actual, expected)
    })

    describe('#loadGlobals()', () => {
      it('should accept an in-memory config without calling services.loadConfig()', async () => {
        const mockGlobalsServices = {
          loadConfig: sinon.stub(),
          getRootLogger: sinon.stub().returns({ logger: 'root' }),
          getConstants: sinon.stub().returns({
            runtimeId: 'rt-1',
            workingDirectory: '.',
            environment: 'unit-test',
          }),
          getGlobals: sinon.stub().resolves({}),
        }
        const config = {
          environment: 'unit-test',
          systemName: 'nil-core',
          [CoreNamespace.root]: {
            domains: [{ name: 'app1' }],
            layerOrder: [],
            logging: {
              logFormat: LogFormat.full,
              logLevel: LogLevelNames.debug,
            },
          },
        }
        const instance = create({
          services: {
            [CoreNamespace.globals]: mockGlobalsServices,
          },
        } as any)
        const actual = await instance.loadGlobals(config as any)
        const expected = {
          config,
          rootLogger: { logger: 'root' },
          constants: {
            runtimeId: 'rt-1',
            workingDirectory: '.',
            environment: 'unit-test',
          },
        }
        assert.deepEqual(actual, expected)
        assert.equal(mockGlobalsServices.loadConfig.callCount, 0)
      })

      it('should load config from services.loadConfig() when passed an environment string', async () => {
        const loadedConfig = {
          environment: 'unit-test',
          systemName: 'nil-core',
          [CoreNamespace.root]: {
            domains: [{ name: 'app1' }],
            layerOrder: [],
            logging: {
              logFormat: LogFormat.full,
              logLevel: LogLevelNames.debug,
            },
          },
        }
        const mockGlobalsServices = {
          loadConfig: sinon.stub().resolves(loadedConfig),
          getRootLogger: sinon.stub().returns({}),
          getConstants: sinon.stub().returns({
            runtimeId: 'rt-1',
            workingDirectory: '.',
            environment: 'unit-test',
          }),
          getGlobals: sinon.stub().resolves({}),
        }
        const instance = create({
          services: {
            [CoreNamespace.globals]: mockGlobalsServices,
          },
        } as any)
        const actual = await instance.loadGlobals('unit-test')
        const expected = loadedConfig
        assert.deepEqual(actual.config, expected)
        assert.equal(mockGlobalsServices.loadConfig.callCount, 1)
      })

      it('should merge domain globals across all configured domains', async () => {
        const mockGlobalsServices = {
          loadConfig: sinon.stub(),
          getRootLogger: sinon.stub().returns({}),
          getConstants: sinon.stub().returns({
            runtimeId: 'rt-1',
            workingDirectory: '.',
            environment: 'unit-test',
          }),
          getGlobals: sinon
            .stub()
            .onFirstCall()
            .resolves({ firstGlobal: 'a' })
            .onSecondCall()
            .resolves({ secondGlobal: 'b' }),
        }
        const config = {
          environment: 'unit-test',
          systemName: 'nil-core',
          [CoreNamespace.root]: {
            domains: [{ name: 'domain1' }, { name: 'domain2' }],
            layerOrder: [],
            logging: {
              logFormat: LogFormat.full,
              logLevel: LogLevelNames.debug,
            },
          },
        }
        const instance = create({
          services: {
            [CoreNamespace.globals]: mockGlobalsServices,
          },
        } as any)
        const result = await instance.loadGlobals<{
          firstGlobal: string
          secondGlobal: string
        }>(config as any)
        const actual = {
          firstGlobal: result.firstGlobal,
          secondGlobal: result.secondGlobal,
        }
        const expected = {
          firstGlobal: 'a',
          secondGlobal: 'b',
        }
        assert.deepEqual(actual, expected)
      })
    })
  })
})
