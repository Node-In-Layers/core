import { assert } from 'chai'
import axios from 'axios'
import merge from 'lodash/merge.js'
import * as sinon from 'sinon'
import {
  compositeLogger,
  consoleLogFull,
  consoleLogJson,
  consoleLogSimple,
  logTcp,
  standardLogger,
} from '../../../src/globals/logging.js'
import {
  CommonContext,
  CoreNamespace,
  LogId,
  LogFormat,
  LogLevelNames,
  LogMessage,
} from '../../../src/types.js'
import { JsonObj } from 'functional-models'
import {
  createErrorObject,
  crossLayerPropsWithLoggingOverrides,
  isErrorObject,
  withLoggingOptions,
} from '../../../src/libs.js'
import { create as createOtelServices } from '../../../src/otel/services.js'

// Utility to create a mock context
const _getMockLogger = (context = undefined) => {
  context = merge(
    {
      config: {
        systemName: 'test-system',
        [CoreNamespace.root]: {
          logging: {
            logLevel: LogLevelNames.trace,
          },
        },
      },
      constants: {
        runtimeId: 'runtime-id',
        environment: 'test',
      },
    },
    context
  )
  const mockLogMethod = sinon.stub()
  const mockLog = sinon.stub().returns(mockLogMethod)
  const logger = compositeLogger([mockLog])
  return {
    context: context as CommonContext,
    logger,
    mockLogMethod,
    mockLog,
  }
}

describe('/src/globals/logging.ts', () => {
  describe('#consoleLogSimple()', () => {
    let consoleSpy: sinon.SinonStub

    beforeEach(() => {
      consoleSpy = sinon.stub(console, 'info')
    })

    afterEach(() => {
      consoleSpy.restore()
    })

    it('should log a simple message with datetime and log level', () => {
      const logMessage: LogMessage = {
        id: '123',
        datetime: new Date('2025-01-01T00:00:00Z'),
        logLevel: LogLevelNames.info,
        message: 'Test message',
        logger: 'test:domain:layer:function',
        environment: 'test',
        systemName: 'test-system',
      }
      consoleLogSimple(logMessage)
      assert.isTrue(consoleSpy.calledOnce)
      assert.equal(
        consoleSpy.firstCall.args[0],
        '2025-01-01T00:00:00.000Z: function Test message'
      )
    })
  })

  describe('#consoleLogFull()', () => {
    let consoleSpy: sinon.SinonStub

    beforeEach(() => {
      consoleSpy = sinon.stub(console, 'info')
    })

    afterEach(() => {
      consoleSpy.restore()
    })

    it('should log full details with ids', () => {
      const logMessage: LogMessage = {
        id: '123',
        datetime: new Date('2025-01-01T00:00:00Z'),
        logLevel: LogLevelNames.info,
        message: 'Test message',
        logger: 'test',
        environment: 'test',
        systemName: 'test-system',
        ids: [{ key1: 'value1' }, { key2: 'value2' }],
      }
      consoleLogFull(logMessage)
      assert.isTrue(consoleSpy.calledOnce)
      assert.equal(
        consoleSpy.firstCall.args[0],
        '2025-01-01T00:00:00.000Z test info 123 [test] {key1:value1;key2:value2} Test message'
      )
    })

    it('should log full details without ids', () => {
      const logMessage: LogMessage = {
        id: '123',
        datetime: new Date('2025-01-01T00:00:00Z'),
        logLevel: LogLevelNames.info,
        message: 'Test message',
        logger: 'test',
        environment: 'test',
        systemName: 'test-system',
      }
      consoleLogFull(logMessage)
      assert.isTrue(consoleSpy.calledOnce)
      assert.equal(
        consoleSpy.firstCall.args[0],
        '2025-01-01T00:00:00.000Z test info [test] Test message'
      )
    })
  })

  describe('#consoleLogJson()', () => {
    let consoleSpy: sinon.SinonStub

    beforeEach(() => {
      consoleSpy = sinon.stub(console, 'info')
    })

    afterEach(() => {
      consoleSpy.restore()
    })

    it('should log message as JSON with all fields', () => {
      const logMessage: LogMessage = {
        id: '123',
        datetime: new Date('2025-01-01T00:00:00Z'),
        logLevel: LogLevelNames.info,
        message: 'Test message',
        logger: 'test',
        environment: 'test',
        systemName: 'test-system',
        extra: 'data',
      }
      consoleLogJson(logMessage)
      assert.isTrue(consoleSpy.calledOnce)
      const expectedJson = JSON.stringify({
        id: '123',
        datetime: '2025-01-01T00:00:00.000Z',
        logLevel: 'info',
        logger: 'test',
        message: 'Test message',
        environment: 'test',
        systemName: 'test-system',
        extra: 'data',
      })
      assert.equal(consoleSpy.firstCall.args[0], expectedJson)
    })
  })

  describe('#logTcp()', () => {
    let axiosRequest: any
    let axiosStub: sinon.SinonStub
    let consoleWarn: sinon.SinonStub

    beforeEach(() => {
      axiosRequest = sinon.stub().resolves({})
      axiosStub = sinon.stub(axios, 'create').returns(axiosRequest)
      consoleWarn = sinon.stub(console, 'warn')
    })

    afterEach(() => {
      axiosStub.restore()
      consoleWarn.restore()
    })

    it('should send log message via TCP with retries on success', async () => {
      const context = {
        config: {
          systemName: 'test-system',
          [CoreNamespace.root]: {
            logging: {
              tcpLoggingOptions: {
                url: 'http://test.com',
                headers: { 'X-Test': 'test' },
              },
            },
          },
        },
      } as CommonContext
      const logMethod = logTcp(context)
      const logMessage: LogMessage = {
        id: '123',
        message: 'Test',
        logLevel: LogLevelNames.info,
        systemName: 'test-system',
      }
      await logMethod(logMessage)
      assert.isTrue(axiosStub.calledOnce)
      assert.deepEqual(axiosStub.firstCall.args[0], {
        baseURL: 'http://test.com',
        headers: { 'X-Test': 'test' },
      })
      const axiosInstance = axiosStub.returnValues[0]
      assert.isTrue(axiosInstance.calledOnceWith({ data: logMessage }))
    })

    it('should retry up to MAX_LOGGING_ATTEMPTS on failure', async () => {
      const context = {
        config: {
          systemName: 'test-system',
          [CoreNamespace.root]: {
            logging: {
              tcpLoggingOptions: { url: 'http://test.com', headers: {} },
            },
          },
        },
      } as CommonContext
      const axiosInstance = sinon
        .stub()
        .rejects(new Error('Network error')) as any
      axiosStub.returns(axiosInstance)
      const logMethod = logTcp(context)
      const logMessage: LogMessage = {
        id: '123',
        message: 'Test',
        logLevel: LogLevelNames.info,
        systemName: 'test-system',
      }
      await logMethod(logMessage)
      assert.equal(axiosInstance.callCount, 5) // MAX_LOGGING_ATTEMPTS
      assert.isTrue(consoleWarn.calledWith('Logging error'))
    })

    it('should throw if tcpLoggingOptions is missing', () => {
      const context = {
        config: { [CoreNamespace.root]: { logging: {} } },
      } as CommonContext
      assert.throws(
        () => logTcp(context),
        'Must include tcpLoggingOptions when using a tcp logger'
      )
    })
  })

  describe('#standardLogger()', () => {
    let consoleSpy: sinon.SinonStub
    let axiosRequest: sinon.SinonStub
    let axiosStub: sinon.SinonStub
    let consoleWarn: sinon.SinonStub

    beforeEach(() => {
      consoleSpy = sinon.stub(console, 'info')
      axiosRequest = sinon.stub().resolves({})
      // @ts-ignore
      axiosStub = sinon.stub(axios, 'create').returns(axiosRequest)
      consoleWarn = sinon.stub(console, 'warn')
    })

    afterEach(() => {
      consoleSpy.restore()
      axiosStub.restore()
      consoleWarn.restore()
    })

    it('should use customLogger if provided', () => {
      const customLogger = { getLogger: sinon.stub().returns({ custom: true }) }
      const context = {
        config: {
          systemName: 'test-system',
          [CoreNamespace.root]: {
            logging: { customLogger, logLevel: LogLevelNames.info },
          },
        },
        constants: { runtimeId: 'runtime-id' },
      } as CommonContext
      const logger = standardLogger().getLogger(context)
      assert.isTrue(
        customLogger.getLogger.calledOnceWith(context, {
          ids: [{ runtimeId: 'runtime-id' }],
        })
      )
      assert.deepEqual(logger, { custom: true })
    })

    it('should fall back to compositeLogger with logFormat', () => {
      const context = {
        config: {
          systemName: 'test-system',
          [CoreNamespace.root]: {
            logging: {
              logFormat: LogFormat.simple,
              logLevel: LogLevelNames.info,
            },
          },
        },
        constants: { runtimeId: 'runtime-id' },
      } as CommonContext
      const logger = standardLogger().getLogger(context)
      logger.info('Test')
      assert.isTrue(consoleSpy.calledOnce)
    })

    // New test for lines 155-158
    it('should handle array of log formats in standardLogger', async () => {
      const context = {
        config: {
          systemName: 'test-system',
          [CoreNamespace.root]: {
            logging: {
              logFormat: [
                LogFormat.simple,
                LogFormat.full,
                LogFormat.json,
                LogFormat.tcp,
              ],
              logLevel: LogLevelNames.info,
              tcpLoggingOptions: {
                url: 'test',
                headers: {},
              },
            },
          },
        },
        constants: { runtimeId: 'runtime-id', environment: 'test' },
      } as CommonContext
      const logger = standardLogger().getLogger(context)
      await logger.info('Test')
      assert.equal(consoleSpy.callCount, 3)
      //assert.equal(consoleSpy.firstCall.args[0], `${new Date('2025-04-010Z').toISOString()}: Test`)
      assert.match(consoleSpy.firstCall.args[0], /.*: root Test/)
      assert.match(consoleSpy.secondCall.args[0], /.* test info .*/)
      assert.isOk(consoleSpy.thirdCall.args[0])
      assert.isOk(axiosRequest.getCall(0).args[0])
    })
  })

  describe('#compositeLogger()', () => {
    describe('#getRootLogger()', () => {
      it('should respect silent log level', () => {
        const { context, logger, mockLogMethod } = _getMockLogger({
          config: {
            [CoreNamespace.root]: {
              logging: { logLevel: LogLevelNames.silent },
            },
          },
        })
        const rootLogger = logger.getLogger(context)
        rootLogger.info('Should not log')
        assert.isFalse(mockLogMethod.called)
      })

      it('should respect ignoreSizeLimit', () => {
        const { context, logger, mockLogMethod } = _getMockLogger({
          config: {
            [CoreNamespace.root]: {
              logging: { logLevel: LogLevelNames.info },
            },
          },
        })
        const rootLogger = logger.getLogger(context)
        rootLogger.info(
          'Should log',
          { extra: 'really long information that you ACTUALLY want' },
          { ignoreSizeLimit: true }
        )
        assert.isTrue(mockLogMethod.called)
        assert.equal(
          mockLogMethod.firstCall.args[0].extra,
          'really long information that you ACTUALLY want'
        )
      })

      it('should filter logs below log level', () => {
        const { context, logger, mockLogMethod } = _getMockLogger({
          config: {
            [CoreNamespace.root]: { logging: { logLevel: LogLevelNames.warn } },
          },
        })
        const rootLogger = logger.getLogger(context)
        rootLogger.info('Should not log')
        rootLogger.warn('Should log')
        assert.equal(mockLogMethod.callCount, 1)
        assert.equal(mockLogMethod.firstCall.args[0].message, 'Should log')
      })

      it('should include runtimeId in ids', () => {
        const { context, logger, mockLogMethod } = _getMockLogger()
        const rootLogger = logger.getLogger(context)
        rootLogger.info('Test')
        const ids = mockLogMethod.firstCall.args[0].ids
        assert.deepEqual(ids, [{ runtimeId: 'runtime-id' }])
      })

      it('should merge additional data', () => {
        const { context, logger, mockLogMethod } = _getMockLogger()
        const rootLogger = logger.getLogger(context, {
          data: { extra: 'data' },
        })
        rootLogger.info('Test')
        assert.equal(mockLogMethod.firstCall.args[0].extra, 'data')
        assert.equal(mockLogMethod.firstCall.args[0].systemName, 'test-system')
      })

      it('should swallow synchronous log sink failures and still call other sinks', () => {
        const stderrStub = sinon
          .stub(process.stderr, 'write')
          .returns(true as unknown as boolean)
        const badSink = sinon.stub().throws(new Error('BSON failure'))
        const goodSink = sinon.stub()
        const logger = compositeLogger([() => badSink, () => goodSink])
        const { context } = _getMockLogger()
        logger.getLogger(context).info('Test')
        assert.isTrue(badSink.calledOnce)
        assert.isTrue(goodSink.calledOnce)
        const written = stderrStub
          .getCalls()
          .map(c => String(c.args[0]))
          .join('')
        assert.include(written, '[@node-in-layers/core] Log sink failed')
        assert.include(written, 'BSON failure')
        stderrStub.restore()
      })

      it('should swallow asynchronous log sink rejections', async () => {
        const stderrStub = sinon
          .stub(process.stderr, 'write')
          .returns(true as unknown as boolean)
        const badSink = sinon
          .stub()
          .returns(Promise.reject(new Error('async BSON')))
        const goodSink = sinon.stub().resolves(undefined)
        const logger = compositeLogger([() => badSink, () => goodSink])
        const { context } = _getMockLogger()
        await logger.getLogger(context).info('Test')
        assert.isTrue(badSink.calledOnce)
        assert.isTrue(goodSink.calledOnce)
        const written = stderrStub
          .getCalls()
          .map(c => String(c.args[0]))
          .join('')
        assert.include(written, '[@node-in-layers/core] Log sink failed')
        assert.include(written, 'async BSON')
        stderrStub.restore()
      })

      describe('#getDomainLogger()', () => {
        it('should set domain name in logger', () => {
          const { context, logger, mockLogMethod } = _getMockLogger()
          const appLogger = logger.getLogger(context).getDomainLogger('myApp')
          appLogger.info('Test')
          assert.equal(mockLogMethod.firstCall.args[0].logger, 'myApp')
          assert.equal(mockLogMethod.firstCall.args[0].domain, 'myApp')
        })

        it('deprecated getAppLogger behaves like getDomainLogger', () => {
          const { context, logger, mockLogMethod } = _getMockLogger()
          logger.getLogger(context).getAppLogger('myApp').info('Test')
          assert.equal(mockLogMethod.firstCall.args[0].domain, 'myApp')
        })

        describe('#getLayerLogger()', () => {
          it('should set layer name in logger', () => {
            const { context, logger, mockLogMethod } = _getMockLogger()
            const layerLogger = logger
              .getLogger(context)
              .getDomainLogger('myApp')
              .getLayerLogger('services')
            layerLogger.info('Test')
            assert.equal(
              mockLogMethod.firstCall.args[0].logger,
              'myApp:services'
            )
            assert.equal(mockLogMethod.firstCall.args[0].layer, 'services')
          })

          it('should merge crossLayerProps', () => {
            const { context, logger, mockLogMethod } = _getMockLogger()
            const layerLogger = logger
              .getLogger(context)
              .getDomainLogger('myApp')
              .getLayerLogger('services', {
                logging: { ids: [{ custom: 'id' }] },
              })
            layerLogger.info('Test')
            const ids = mockLogMethod.firstCall.args[0].ids
            assert.deepEqual(
              ids.find((x: any) => 'custom' in x),
              { custom: 'id' }
            )
          })

          describe('#_logWrapSync()', () => {
            it('should pass ids through crossLayer', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapSync(
                  'myFunction',
                  (log, args: object, crossLayer: any) => {}
                )

              wrappedFunc(
                { my: 'args' },
                { logging: { ids: [{ my: 'crossLayer' }] } }
              )

              const actual = mockLogMethod
                .getCall(0)
                .args[0].ids.find(x => 'my' in x)
              assert.isOk(actual)
            })

            it('should pass extended cross-layer props to the inner function', () => {
              const { context, logger } = _getMockLogger()
              let receivedCrossLayer: any
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapSync(
                  'myFunction',
                  (log, args: object, crossLayer: any) => {
                    receivedCrossLayer = crossLayer
                  }
                )

              wrappedFunc(
                { my: 'args' },
                {
                  logging: { ids: [{ my: 'crossLayer' }] },
                  requestInfo: { requestId: 'abc-123' },
                }
              )

              assert.deepEqual(receivedCrossLayer?.requestInfo, {
                requestId: 'abc-123',
              })
            })

            it('should inject logging ids into crossLayerProps when none are passed', () => {
              const { context, logger } = _getMockLogger()
              let receivedCrossLayer: any
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapSync(
                  'myFunction',
                  (log, args: object, crossLayer: any) => {
                    receivedCrossLayer = crossLayer
                  }
                )

              wrappedFunc({ my: 'args' })

              assert.isArray(receivedCrossLayer?.logging?.ids)
            })

            it('should omit args from wrap log when logging.overrides.omitData is true', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapSync('myFunction', (log, args: object) => {
                  return { out: 1 }
                })

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ hop: 'a' }] } }
              )
              wrappedFunc({ secret: 'payload' }, cross)

              const executing = mockLogMethod
                .getCalls()
                .find(c => c.args[0].message === 'Executing features function')
                ?.args[0]
              assert.ok(executing, 'expected Executing wrap log')
              assert.notProperty(executing, 'args')
            })

            it('should omit result from wrap log when logging.overrides.omitData is true', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapSync('myFunction', (log, args: object) => {
                  return { sensitive: 'result' }
                })

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ hop: 'b' }] } }
              )
              wrappedFunc({ x: 1 }, cross)

              const executed = mockLogMethod
                .getCalls()
                .find(c => c.args[0].message === 'Executed features function')
                ?.args[0]
              assert.ok(executed, 'expected Executed wrap log')
              assert.notProperty(executed, 'result')
            })

            it('should omit args from wrap log when logging.overrides.omitData is true (services)', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                ._logWrapSync('myFunction', (log, args: object) => {
                  return { out: 1 }
                })

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ hop: 'svc-a' }] } }
              )
              wrappedFunc({ secret: 'payload' }, cross)

              const executing = mockLogMethod
                .getCalls()
                .find(c => c.args[0].message === 'Executing services function')
                ?.args[0]
              assert.ok(executing, 'expected Executing wrap log')
              assert.notProperty(executing, 'args')
            })

            it('should omit result from wrap log when logging.overrides.omitData is true (services)', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                ._logWrapSync('myFunction', (log, args: object) => {
                  return { sensitive: 'svc-result' }
                })

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ hop: 'svc-b' }] } }
              )
              wrappedFunc({ x: 1 }, cross)

              const executed = mockLogMethod
                .getCalls()
                .find(c => c.args[0].message === 'Executed services function')
                ?.args[0]
              assert.ok(executed, 'expected Executed wrap log')
              assert.notProperty(executed, 'result')
            })

            it('should strip logging.overrides from crossLayerProps passed into the inner function', () => {
              const { context, logger } = _getMockLogger()
              let receivedCrossLayer: any
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapSync(
                  'myFunction',
                  (log, args: object, crossLayer: any) => {
                    receivedCrossLayer = crossLayer
                    return {}
                  }
                )

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ trace: 'z' }] } }
              )
              wrappedFunc({ a: 1 }, cross)

              assert.isUndefined(
                receivedCrossLayer?.logging?.overrides,
                'inner crossLayer must not carry logging.overrides'
              )
              assert.isArray(receivedCrossLayer?.logging?.ids)
            })

            it('should create two info messages when run and one debug when its a feature layer', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapSync('myFunction', (log, args: object) => {
                  log.debug('My middle message', {
                    args: args as JsonObj,
                  })
                })

              wrappedFunc({ my: 'args' })

              const actual = mockLogMethod
                .getCalls()
                .map(call => call.args[0].logLevel)
              const expected = ['info', 'debug', 'info']
              assert.deepEqual(actual, expected)
            })

            it('should log an error message and rethrow when sync function fails', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapSync('myFunction', (log, args: object) => {
                  throw new Error('Sync failure')
                })

              try {
                wrappedFunc({ my: 'args' })
                assert.fail('Expected function to throw an error')
              } catch (e) {
                const calls = mockLogMethod.getCalls()
                assert.equal(calls.length, 2, 'Expected two log calls')
                assert.equal(
                  calls[0].args[0].logLevel,
                  'info',
                  'First call should be info'
                )
                assert.equal(
                  calls[0].args[0].message,
                  'Executing features function',
                  'First message mismatch'
                )
                assert.equal(
                  calls[1].args[0].logLevel,
                  'error',
                  'Second call should be error'
                )
                assert.equal(
                  calls[1].args[0].message,
                  'Function failed with an exception',
                  'Error message mismatch'
                )
                const err = calls[1].args[0].error
                assert.equal(err.code, 'INTERNAL_ERROR', 'error.code')
                assert.equal(
                  err.message,
                  'Layer function features:myFunction',
                  'error.message'
                )
                assert.ok(
                  typeof err.details === 'string' &&
                    err.details.startsWith('Sync failure'),
                  'error.details should start with Sync failure'
                )
                assert.equal(
                  err.cause?.error?.code,
                  'CauseError',
                  'cause.error.code'
                )
                assert.equal(
                  err.cause?.error?.message,
                  'Sync failure',
                  'cause.error.message'
                )
                assert.ok(
                  typeof err.cause?.error?.details === 'string' &&
                    err.cause.error.details.startsWith('Error: Sync failure'),
                  'cause.error.details should start with Error: Sync failure'
                )
                assert.instanceOf(e, Error, 'Expected an Error object')
                assert.equal(
                  (e as Error).message,
                  'Sync failure',
                  'Thrown error message mismatch'
                )
              }
            })
          })

          describe('#_logWrapAsync()', () => {
            it('should pass ids through crossLayer', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync(
                  'myFunction',
                  (log, args: object, crossLayer: any) => Promise.resolve()
                )

              await wrappedFunc(
                { my: 'args' },
                { logging: { ids: [{ my: 'crossLayer' }] } }
              )

              const actual = mockLogMethod
                .getCall(0)
                .args[0].ids.find(x => 'my' in x)
              assert.isOk(actual)
            })

            it('should pass extended cross-layer props to the inner function', async () => {
              const { context, logger } = _getMockLogger()
              let receivedCrossLayer: any
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync(
                  'myFunction',
                  async (log, args: object, crossLayer: any) => {
                    receivedCrossLayer = crossLayer
                    return {}
                  }
                )

              await wrappedFunc(
                { my: 'args' },
                {
                  logging: { ids: [{ my: 'crossLayer' }] },
                  requestInfo: { requestId: 'abc-123' },
                }
              )

              assert.deepEqual(receivedCrossLayer?.requestInfo, {
                requestId: 'abc-123',
              })
            })

            it('should inject logging ids into crossLayerProps when none are passed', async () => {
              const { context, logger } = _getMockLogger()
              let receivedCrossLayer: any
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync(
                  'myFunction',
                  async (log, args: object, crossLayer: any) => {
                    receivedCrossLayer = crossLayer
                    return {}
                  }
                )

              await wrappedFunc({ my: 'args' })

              assert.isArray(receivedCrossLayer?.logging?.ids)
            })

            it('should omit args from wrap log when logging.overrides.omitData is true (async)', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync('myFunction', async (log, args: object) => {
                  return { out: 1 }
                })

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ hop: 'async-a' }] } }
              )
              await wrappedFunc({ secret: 'payload' }, cross)

              const executing = mockLogMethod
                .getCalls()
                .find(c => c.args[0].message === 'Executing features function')
                ?.args[0]
              assert.ok(executing, 'expected Executing wrap log')
              assert.notProperty(executing, 'args')
            })

            it('should omit result from wrap log when logging.overrides.omitData is true (async)', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync('myFunction', async (log, args: object) => {
                  return { sensitive: 'async-result' }
                })

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ hop: 'async-b' }] } }
              )
              await wrappedFunc({ x: 1 }, cross)

              const executed = mockLogMethod
                .getCalls()
                .find(c => c.args[0].message === 'Executed features function')
                ?.args[0]
              assert.ok(executed, 'expected Executed wrap log')
              assert.notProperty(executed, 'result')
            })

            it('should omit args from wrap log when logging.overrides.omitData is true (async, services)', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                ._logWrapAsync('myFunction', async (log, args: object) => {
                  return { out: 1 }
                })

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ hop: 'async-svc-a' }] } }
              )
              await wrappedFunc({ secret: 'payload' }, cross)

              const executing = mockLogMethod
                .getCalls()
                .find(c => c.args[0].message === 'Executing services function')
                ?.args[0]
              assert.ok(executing, 'expected Executing wrap log')
              assert.notProperty(executing, 'args')
            })

            it('should omit result from wrap log when logging.overrides.omitData is true (async, services)', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                ._logWrapAsync('myFunction', async (log, args: object) => {
                  return { sensitive: 'async-svc-result' }
                })

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ hop: 'async-svc-b' }] } }
              )
              await wrappedFunc({ x: 1 }, cross)

              const executed = mockLogMethod
                .getCalls()
                .find(c => c.args[0].message === 'Executed services function')
                ?.args[0]
              assert.ok(executed, 'expected Executed wrap log')
              assert.notProperty(executed, 'result')
            })

            it('should strip logging.overrides from crossLayerProps passed into the inner async function', async () => {
              const { context, logger } = _getMockLogger()
              let receivedCrossLayer: any
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync(
                  'myFunction',
                  async (log, args: object, crossLayer: any) => {
                    receivedCrossLayer = crossLayer
                    return {}
                  }
                )

              const cross = crossLayerPropsWithLoggingOverrides(
                { omitData: true },
                { logging: { ids: [{ trace: 'async-z' }] } }
              )
              await wrappedFunc({ a: 1 }, cross)

              assert.isUndefined(
                receivedCrossLayer?.logging?.overrides,
                'inner crossLayer must not carry logging.overrides'
              )
              assert.isArray(receivedCrossLayer?.logging?.ids)
            })

            it('should create two info messages when run and one debug when its a feature layer', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync('myFunction', async (log, args: object) => {
                  log.debug('My middle message', {
                    args: args as JsonObj,
                  })
                  return {}
                })

              await wrappedFunc({ my: 'args' })

              const actual = mockLogMethod
                .getCalls()
                .map(call => call.args[0].logLevel)
              const expected = ['info', 'debug', 'info']
              assert.deepEqual(actual, expected)
            })

            it('should log an error message and rethrow when async function fails', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync('myFunction', async (log, args: object) => {
                  throw new Error('Async failure')
                })

              try {
                await wrappedFunc({ my: 'args' })
                assert.fail('Expected function to throw an error')
              } catch (e) {
                const calls = mockLogMethod.getCalls()
                assert.equal(calls.length, 2, 'Expected two log calls')
                assert.equal(
                  calls[0].args[0].logLevel,
                  'info',
                  'First call should be info'
                )
                assert.equal(
                  calls[0].args[0].message,
                  'Executing features function',
                  'First message mismatch'
                )
                assert.equal(
                  calls[1].args[0].logLevel,
                  'error',
                  'Second call should be error'
                )
                assert.equal(
                  calls[1].args[0].message,
                  'Function failed with an exception',
                  'Error message mismatch'
                )
                const err = calls[1].args[0].error
                assert.equal(err.code, 'INTERNAL_ERROR', 'error.code')
                assert.equal(
                  err.message,
                  'Layer function features:myFunction',
                  'error.message'
                )
                assert.ok(
                  typeof err.details === 'string' &&
                    err.details.startsWith('Async failure'),
                  'error.details should start with Async failure'
                )
                assert.equal(
                  err.cause?.error?.code,
                  'CauseError',
                  'cause.error.code'
                )
                assert.equal(
                  err.cause?.error?.message,
                  'Async failure',
                  'cause.error.message'
                )
                assert.ok(
                  typeof err.cause?.error?.details === 'string' &&
                    err.cause.error.details.startsWith('Error: Async failure'),
                  'cause.error.details should start with Error: Async failure'
                )
                assert.instanceOf(e, Error, 'Expected an Error object')
                assert.equal(
                  (e as Error).message,
                  'Async failure',
                  'Thrown error message mismatch'
                )
              }
            })
          })

          describe('#getInnerLogger()', () => {
            it('should produce a logger named myApp:services:myFunction when a log message is created', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const log = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                .getInnerLogger('myFunction')
              log.info('test')
              const actual = mockLogMethod.getCall(0).args[0].logger
              const expected = 'myApp:services:myFunction'
              assert.deepEqual(actual, expected)
            })

            it('should not create a functionCallId automatically', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const log = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                .getInnerLogger('myFunction')
              log.info('test')
              const actual = mockLogMethod
                .getCall(0)
                .args[0].ids.find(x => 'functionCallId' in x)
              assert.isNotOk(actual)
            })

            it('should have function:myFunction as a property in the message', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const log = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                .getInnerLogger('myFunction')
              log.info('test')
              const actual = mockLogMethod.getCall(0).args[0].function
              const expected = 'myFunction'
              assert.deepEqual(actual, expected)
            })

            it('should combine ids from crossLayerProps', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const log = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                .getInnerLogger('myFunction', {
                  logging: {
                    ids: [{ fake: 'id' }],
                  },
                })
              log.info('test')
              const actual = mockLogMethod
                .getCall(0)
                .args[0].ids.find(x => 'fake' in x)
              const expected = { fake: 'id' }
              assert.deepEqual(actual, expected)
            })

            // New test for lines 342-345
            it('should throw when getIdLogger is called with object logIdOrKey and no value', () => {
              const { context, logger } = _getMockLogger()
              const log = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
              assert.throws(
                () =>
                  log
                    .getInnerLogger('myFunction')
                    .getIdLogger('test', 'keyNoValue'),
                'Need value if providing a key'
              )
            })
            it('should create an LogId object is used', () => {
              const { context, logger } = _getMockLogger()
              const log = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
              const idLog = log.getIdLogger('name', { id: 'key' })
              assert.isOk(idLog.getIds().find(x => 'id' in x))
            })
          })

          describe('#wrapFunctionCall()', () => {
            it('should create a functionCallId for the wrapped helper call', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const log = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                .getInnerLogger('outerScope')

              const input = { args: [{ itemId: 'abc-123' }] }

              await log.wrapFunctionCall(
                'myFunction',
                async functionLogger => {
                  functionLogger.info('test')
                },
                { args: input.args }
              )

              const actual = mockLogMethod
                .getCalls()
                .map(call => call.args[0])
                .find(message => {
                  return (
                    message.function === 'myFunction' &&
                    message.ids.find((x: LogId) => 'functionCallId' in x)
                  )
                })
              assert.isOk(actual)
            })
          })

          describe('wireup-time FunctionLoggingOptions & runtime CrossLayerLoggingOverrides', () => {
            it('should suppress Executing and Executed logs when wireup ignore is true while keeping crossLayerProps and functionCallId', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const receivedCrossLayer: any[] = []
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync(
                  'silentFeature',
                  async (log, payload: { secret: string }, crossLayer) => {
                    receivedCrossLayer.push(crossLayer)
                    log.info('inner-message')
                    return { token: `tok-${payload.secret}` }
                  },
                  undefined,
                  { ignore: true }
                )

              const actual = await wrappedFunc({ secret: 'top-secret' })
              assert.deepEqual(actual, { token: 'tok-top-secret' })
              const messages = mockLogMethod.getCalls().map(c => c.args[0])
              assert.isUndefined(
                messages.find(m => m.message === 'Executing features function')
              )
              assert.isUndefined(
                messages.find(m => m.message === 'Executed features function')
              )
              assert.isOk(messages.find(m => m.message === 'inner-message'))
              assert.isTrue(
                Boolean(
                  receivedCrossLayer[0]?.logging?.ids?.find(
                    (id: LogId) => 'functionCallId' in id
                  )
                )
              )
            })

            it('should still log caught exceptions when wireup ignore is true', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                ._logWrapAsync(
                  'failingSecretSvc',
                  async () => {
                    throw new Error('boom')
                  },
                  undefined,
                  { ignore: true }
                )

              let thrown: unknown = undefined
              try {
                await wrappedFunc()
              } catch (e) {
                thrown = e
              }
              assert.instanceOf(thrown, Error)
              const messages = mockLogMethod.getCalls().map(c => c.args[0])
              assert.isUndefined(
                messages.find(m => m.message === 'Executing services function')
              )
              assert.isOk(
                messages.find(
                  m => m.message === 'Function failed with an exception'
                )
              )
            })

            it('should independently omit args via omitArgs while keeping response', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('features')
                ._logWrapAsync(
                  'acceptSecret',
                  async (_log, input: { apiKey: string }) => ({
                    ok: Boolean(input.apiKey),
                  }),
                  undefined,
                  { omitArgs: true }
                )

              await wrappedFunc({ apiKey: 'sk-123' })
              const calls = mockLogMethod.getCalls().map(c => c.args[0])
              const executing = calls.find(
                m => m.message === 'Executing features function'
              )
              const executed = calls.find(
                m => m.message === 'Executed features function'
              )
              assert.notProperty(executing, 'args')
              assert.deepEqual(executed.result, { ok: true })
            })

            it('should independently omit response via omitResponse while keeping args', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('myApp')
                .getLayerLogger('services')
                ._logWrapAsync(
                  'getSecret',
                  async (_log, keyName: string) => ({
                    value: `secret-${keyName}`,
                  }),
                  undefined,
                  { omitResponse: true }
                )

              await wrappedFunc('STRIPE_KEY')
              const calls = mockLogMethod.getCalls().map(c => c.args[0])
              const executing = calls.find(
                m => m.message === 'Executing services function'
              )
              const executed = calls.find(
                m => m.message === 'Executed services function'
              )
              assert.deepEqual(executing.args, ['STRIPE_KEY'])
              assert.notProperty(executed, 'result')
            })

            it('should opt-in partial log nested dot-paths for includeArgs and includeResponse', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('auth')
                .getLayerLogger('features')
                ._logWrapAsync(
                  'login',
                  async (
                    _log,
                    _props: {
                      request: { username: string; password: string }
                    }
                  ) => ({
                    user: { id: 'u-1', passwordHash: 'hash' },
                    token: 'jwt-secret',
                    refreshToken: 'refresh-secret',
                    loginApproach: 'password',
                  }),
                  undefined,
                  {
                    includeArgs: ['request.username'],
                    includeResponse: ['user.id', 'loginApproach'],
                  }
                )

              await wrappedFunc({
                request: { username: 'alice', password: 'super-secret-pw' },
              })
              const calls = mockLogMethod.getCalls().map(c => c.args[0])
              const executing = calls.find(
                m => m.message === 'Executing features function'
              )
              const executed = calls.find(
                m => m.message === 'Executed features function'
              )
              assert.deepEqual(executing.args, [
                { request: { username: 'alice' } },
              ])
              assert.deepEqual(executed.result, {
                user: { id: 'u-1' },
                loginApproach: 'password',
              })
              assert.notInclude(JSON.stringify(calls), 'super-secret-pw')
              assert.notInclude(JSON.stringify(calls), 'jwt-secret')
              assert.notInclude(JSON.stringify(calls), 'refresh-secret')
              assert.notInclude(JSON.stringify(calls), 'passwordHash')
            })

            it('should support multi-arg indexed paths in includeArgs', () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('auth')
                .getLayerLogger('services')
                ._logWrapSync(
                  'verifyCredentials',
                  (
                    _log,
                    tenantId: string,
                    creds: { username: string; password: string }
                  ) => ({
                    valid: Boolean(tenantId && creds.username),
                  }),
                  undefined,
                  {
                    includeArgs: ['0', '1.username'],
                  }
                )

              wrappedFunc('tenant-9', {
                username: 'bob',
                password: 'hidden-password',
              })
              const executing = mockLogMethod
                .getCalls()
                .map(c => c.args[0])
                .find(m => m.message === 'Executing services function')
              assert.deepEqual(executing.args, {
                '0': 'tenant-9',
                '1': { username: 'bob' },
              })
              assert.notInclude(JSON.stringify(executing), 'hidden-password')
            })

            it('should support typed selector functions for includeArgs and includeResponse (including ErrorObject)', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('auth')
                .getLayerLogger('features')
                ._logWrapAsync(
                  'loginWithSelector',
                  async (
                    _log,
                    props: {
                      username: string
                      password: string
                      fail?: boolean
                    }
                  ) => {
                    if (props.fail) {
                      return createErrorObject(
                        'LOGIN_FAILED',
                        'Invalid login',
                        {
                          password: props.password,
                        }
                      )
                    }
                    return { userId: 'u-42', token: 'secret-tok' }
                  },
                  undefined,
                  {
                    includeArgs: (props: { username: string }) => ({
                      username: props.username,
                    }),
                    includeResponse: (res: any) =>
                      isErrorObject(res)
                        ? { errorCode: res.error.code }
                        : { userId: res.userId },
                  }
                )

              await wrappedFunc({
                username: 'carol',
                password: 'pw1',
                fail: true,
              })
              const calls = mockLogMethod.getCalls().map(c => c.args[0])
              const executing = calls.find(
                m => m.message === 'Executing features function'
              )
              const executed = calls.find(
                m => m.message === 'Executed features function'
              )
              assert.deepEqual(executing.args, { username: 'carol' })
              assert.deepEqual(executed.result, { errorCode: 'LOGIN_FAILED' })
              assert.notInclude(JSON.stringify(calls), 'pw1')
            })

            it('should fail closed on empty allowlists, primitive values, and throwing selectors', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const stderrStub = sinon
                .stub(process.stderr, 'write')
                .returns(true)
              try {
                const layerLogger = logger
                  .getLogger(context)
                  .getDomainLogger('sec')
                  .getLayerLogger('services')

                const emptyAllowlistFn = layerLogger._logWrapSync(
                  'emptyAllow',
                  (_log, props: { secret: string }) => ({
                    token: props.secret,
                  }),
                  undefined,
                  { includeArgs: [], includeResponse: [] }
                )
                emptyAllowlistFn({ secret: 's1' })

                const primitiveFn = layerLogger._logWrapSync(
                  'primitiveSecret',
                  (_log, rawSecret: string) => `ret-${rawSecret}`,
                  undefined,
                  { includeArgs: ['username'], includeResponse: ['id'] }
                )
                primitiveFn('raw-api-key-999')

                const throwingSelectorFn = layerLogger._logWrapSync(
                  'badSelector',
                  (_log, props: { secret: string }) => ({
                    token: props.secret,
                  }),
                  undefined,
                  {
                    includeArgs: () => {
                      throw new Error('args filter failed')
                    },
                    includeResponse: () => {
                      throw new Error('response filter failed')
                    },
                  }
                )
                const result = throwingSelectorFn({ secret: 'must-not-leak' })
                assert.deepEqual(result, { token: 'must-not-leak' })

                const allLogs = mockLogMethod.getCalls().map(c => c.args[0])
                const serialized = JSON.stringify(allLogs)
                assert.notInclude(serialized, 's1')
                assert.notInclude(serialized, 'raw-api-key-999')
                assert.notInclude(serialized, 'must-not-leak')
                allLogs.forEach(entry => {
                  assert.notProperty(entry, 'args')
                  assert.notProperty(entry, 'result')
                })
              } finally {
                stderrStub.restore()
              }
            })

            it('should enforce wireup-time policy as a non-negotiable ceiling over runtime overrides', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const wrappedFunc = logger
                .getLogger(context)
                .getDomainLogger('auth')
                .getLayerLogger('features')
                ._logWrapAsync(
                  'lockedLogin',
                  async (
                    _log,
                    _props: {
                      username: string
                      tenantId: string
                      password: string
                    }
                  ) => ({
                    userId: 'u-7',
                    token: 'jwt-7',
                  }),
                  undefined,
                  {
                    includeArgs: ['username', 'tenantId'],
                    omitResponse: true,
                  }
                )

              const callerAttemptsToWiden = crossLayerPropsWithLoggingOverrides(
                {
                  omitResponse: false,
                  includeArgs: ['username', 'password'],
                  includeResponse: ['token'],
                }
              )
              await wrappedFunc(
                {
                  username: 'dave',
                  tenantId: 't-7',
                  password: 'secret-password',
                },
                callerAttemptsToWiden
              )

              const calls = mockLogMethod.getCalls().map(c => c.args[0])
              const executing = calls.find(
                m => m.message === 'Executing features function'
              )
              const executed = calls.find(
                m => m.message === 'Executed features function'
              )
              // Narrowed to username only; password is NEVER exposed; response remains omitted
              assert.deepEqual(executing.args, [{ username: 'dave' }])
              assert.notProperty(executed, 'result')
              assert.notInclude(JSON.stringify(calls), 'secret-password')
              assert.notInclude(JSON.stringify(calls), 'jwt-7')
            })

            it('should honor options.logging in FunctionLogger.wrapStep', async () => {
              const { context, logger, mockLogMethod } = _getMockLogger()
              const innerLog = logger
                .getLogger(context)
                .getDomainLogger('auth')
                .getLayerLogger('features')
                .getInnerLogger('parentFn')

              const res = await innerLog.wrapStep(
                'secretStep',
                async () => ({ userId: 'u-1', token: 'secret-token' }),
                {
                  args: [{ username: 'eve', password: 'pw' }],
                  logging: {
                    includeArgs: ['username'],
                    includeResponse: ['userId'],
                  },
                }
              )
              assert.deepEqual(res, { userId: 'u-1', token: 'secret-token' })
              const calls = mockLogMethod.getCalls().map(c => c.args[0])
              const executing = calls.find(
                m => m.message === 'Executing features function'
              )
              const executed = calls.find(
                m => m.message === 'Executed features function'
              )
              assert.deepEqual(executing.args, [{ username: 'eve' }])
              assert.deepEqual(executed.result, { userId: 'u-1' })
              assert.notInclude(JSON.stringify(calls), 'secret-token')
              assert.notInclude(JSON.stringify(calls), '"pw"')
            })

            it('should align OTel wrapSpanEvents with ignore, omitArgs/omitResponse, and opt-in include filters without double-invoking selectors', async () => {
              const recordedSpanEvents: Array<{
                name: string
                attrs?: Record<string, unknown>
              }> = []
              const runWithTraceCalls: any[] = []
              const fakeOtel = {
                runWithTraceAndMetrics: (opts: any, fn: () => any) => {
                  runWithTraceCalls.push(opts)
                  const fakeSpan = {
                    addEvent: (
                      name: string,
                      attrs?: Record<string, unknown>
                    ) => {
                      recordedSpanEvents.push({ name, attrs })
                    },
                    setAttribute: () => undefined,
                    setStatus: () => undefined,
                    end: () => undefined,
                  }
                  const wrap = opts.wrapSpanEvents
                  if (
                    wrap &&
                    !wrap.omitWrapPayload &&
                    !wrap.omitArgs &&
                    wrap.argsForExecuting !== undefined
                  ) {
                    fakeSpan.addEvent('nil.execute.start', {
                      args: wrap.argsForExecuting,
                    })
                  }
                  const result = fn()
                  return Promise.resolve(result).then(r => {
                    if (
                      wrap &&
                      !wrap.omitWrapPayload &&
                      wrap.recordResult &&
                      !wrap.omitResponse
                    ) {
                      const payload = wrap.formatResult
                        ? wrap.formatResult(r)
                        : r
                      if (payload !== undefined) {
                        fakeSpan.addEvent('nil.execute.end', {
                          result: payload,
                        })
                      }
                    }
                    return r
                  })
                },
              }

              const { context, logger, mockLogMethod } = _getMockLogger({
                services: {
                  [CoreNamespace.otel]: fakeOtel,
                },
              })
              const responseSelectorSpy = sinon.spy((res: any) => ({
                userId: res.userId,
              }))
              const layerLogger = logger
                .getLogger(context)
                .getDomainLogger('auth')
                .getLayerLogger('features')

              // 1. Opt-in partial filter: OTel events carry ONLY filtered payloads, selector invoked once
              const partialFn = layerLogger._logWrapAsync(
                'partialOtel',
                async (
                  _log,
                  _props: { username: string; password: string }
                ) => ({
                  userId: 'u-10',
                  token: 'secret-jwt-10',
                }),
                undefined,
                {
                  includeArgs: ['username'],
                  includeResponse: responseSelectorSpy,
                }
              )
              await partialFn({ username: 'zoe', password: 'pw-10' })
              assert.equal(responseSelectorSpy.callCount, 1)
              assert.deepEqual(recordedSpanEvents, [
                {
                  name: 'nil.execute.start',
                  attrs: { args: [{ username: 'zoe' }] },
                },
                {
                  name: 'nil.execute.end',
                  attrs: { result: { userId: 'u-10' } },
                },
              ])

              // 2. ignore: true still creates OTel span but records zero wrap payload events and zero wrap logs
              recordedSpanEvents.length = 0
              mockLogMethod.resetHistory()
              const ignoredFn = layerLogger._logWrapAsync(
                'ignoredOtel',
                async (_log, _props: { secret: string }) => ({ secret: 'out' }),
                undefined,
                { ignore: true }
              )
              await ignoredFn({ secret: 'in' })
              assert.equal(runWithTraceCalls.length, 2)
              assert.deepEqual(recordedSpanEvents, [])
              assert.equal(mockLogMethod.callCount, 0)

              // 3. Real createOtelServices sanity check (module import stays valid)
              assert.isFunction(createOtelServices)
              // 4. Function decorated with withLoggingOptions is inspected when passed directly to _logWrap
              const decorated = withLoggingOptions(
                (_log: any, props: { username: string; password: string }) => ({
                  ok: Boolean(props.username),
                }),
                { includeArgs: ['username'] }
              )
              const wrappedDecorated = layerLogger._logWrapSync(
                'decoratedDirect',
                decorated
              )
              wrappedDecorated({ username: 'leo', password: 'pw-leo' })
              const directExec = mockLogMethod
                .getCalls()
                .map(c => c.args[0])
                .find(m => m.message === 'Executing features function')
              assert.deepEqual(directExec.args, [{ username: 'leo' }])
            })
          })
        })
      })
    })
  })

  // Additional tests for internal helpers indirectly
  describe('Internal Helpers', () => {
    describe('_combineIds', () => {
      it('should combine ids into a string', () => {
        const { context, logger, mockLogMethod } = _getMockLogger()
        const log = logger.getLogger(context, {
          ids: [{ key1: 'val1' }, { key2: 'val2' }],
        })
        log.info('Test')
        assert.isTrue(mockLogMethod.calledOnce)
        // _combineIds is used in consoleLogFull, but we test via mock
      })
    })

    describe('_shouldIgnore', () => {
      it('should ignore logs when silent', () => {
        const { context, logger, mockLogMethod } = _getMockLogger({
          config: {
            [CoreNamespace.root]: {
              logging: { logLevel: LogLevelNames.silent },
            },
          },
        })
        logger.getLogger(context).info('Test')
        assert.isFalse(mockLogMethod.called)
      })
    })

    describe('_getLogMethodFromFormat', () => {
      it('should throw for custom format without override', () => {
        const context = {
          config: {
            systemName: 'test-system',
            [CoreNamespace.root]: { logging: { logFormat: LogFormat.custom } },
          },
        } as CommonContext
        assert.throws(
          () => standardLogger().getLogger(context),
          /customLogger should override/
        )
      })

      it('should throw for unsupported format', () => {
        const context = {
          config: {
            systemName: 'test-system',
            [CoreNamespace.root]: { logging: { logFormat: 'invalid' as any } },
          },
        } as CommonContext
        assert.throws(
          () => standardLogger().getLogger(context),
          /not supported/
        )
      })

      // New test for lines 169-171 (explicit unsupported format)
      it('should throw for explicitly unsupported log format', () => {
        const context = {
          config: {
            systemName: 'test-system',
            [CoreNamespace.root]: {
              logging: {
                logFormat: 'bogus' as LogFormat,
                logLevel: LogLevelNames.info,
              },
            },
          },
          constants: { runtimeId: 'runtime-id' },
        } as CommonContext
        assert.throws(
          () => standardLogger().getLogger(context),
          'LogFormat bogus is not supported'
        )
      })
    })

    describe('_isErrorObj', () => {
      it('should log error object correctly', () => {
        const { context, logger, mockLogMethod } = _getMockLogger()
        const log = logger.getLogger(context)
        const errorObj = createErrorObject(
          'INTERNAL_ERROR',
          'Unknown error',
          new Error('Oops')
        )
        log.error('Test', errorObj)
        assert.deepEqual(mockLogMethod.firstCall.args[0].error, errorObj.error)
      })
    })

    describe('_getIdsWithRuntime', () => {
      it('should avoid duplicate runtimeId', () => {
        const { context, logger, mockLogMethod } = _getMockLogger()
        const log = logger.getLogger(context, {
          ids: [{ runtimeId: 'custom' }],
        })
        log.info('Test')
        const ids = mockLogMethod.firstCall.args[0].ids
        assert.equal(ids.length, 1)
        assert.deepEqual(ids[0], { runtimeId: 'custom' })
      })
    })
  })

  describe('trace formatting, otel format, error handling, and FunctionLogger helpers', () => {
    it('should map trace log level to console.debug in consoleLogSimple, consoleLogFull, and consoleLogJson', async () => {
      const debugStub = sinon.stub(console, 'debug')
      const logMessage: LogMessage = {
        id: '123',
        datetime: new Date('2025-01-01T00:00:00Z'),
        logLevel: LogLevelNames.trace,
        message: 'Trace message',
        logger: 'test:fn',
        environment: 'test',
        systemName: 'test-system',
      }
      await Promise.resolve()
        .then(() => {
          consoleLogSimple(logMessage)
          consoleLogFull(logMessage)
          consoleLogJson(logMessage)
        })
        .finally(() => {
          debugStub.restore()
        })
      const actual = debugStub.callCount
      const expected = 3
      assert.equal(actual, expected)
    })

    it('should support LogFormat.otel in standardLogger', () => {
      const context = {
        config: {
          systemName: 'test-system',
          [CoreNamespace.root]: {
            logging: {
              logFormat: LogFormat.otel,
              logLevel: LogLevelNames.info,
            },
          },
        },
        constants: { runtimeId: 'runtime-id', environment: 'test' },
      } as CommonContext
      const log = standardLogger().getLogger(context)
      assert.doesNotThrow(() => log.info('otel info message'))
    })

    it('should convert raw Error instances passed to logger into ErrorObject', () => {
      const { context, logger, mockLogMethod } = _getMockLogger()
      const log = logger.getLogger(context)
      log.error('Failure', new Error('raw failure') as any)
      const actual = mockLogMethod.firstCall.args[0].error
      assert.equal(actual.code, 'INTERNAL_ERROR')
      assert.equal(actual.message, 'Unknown error')
    })

    it('should skip capping error payload when ignoreSizeLimit is true', () => {
      const { context, logger, mockLogMethod } = _getMockLogger({
        config: {
          [CoreNamespace.root]: {
            logging: {
              logLevel: LogLevelNames.trace,
              maxLogSizeInCharacters: 50,
            },
          },
        },
      })
      const log = logger.getLogger(context)
      const bigDetails = 'x'.repeat(200)
      const errorObj = createErrorObject('ERR', 'Oversized', {
        details: bigDetails,
      })
      log.error('Failure', errorObj, { ignoreSizeLimit: true })
      const actual = mockLogMethod.firstCall.args[0].error
      assert.deepEqual(actual, errorObj.error)
    })

    it('should catch log method factory errors and handle non-Error, stackless Error, and broken stderr in sink failure reporting', async () => {
      const { context } = _getMockLogger()
      const stacklessError = Object.assign(new Error('no stack'), { stack: '' })
      const stderrStub = sinon.stub(process.stderr, 'write')
      await Promise.resolve()
        .then(() => {
          const factoryErrorLogger = compositeLogger([
            () => {
              throw stacklessError
            },
          ]).getLogger(context)
          factoryErrorLogger.info('triggers outer catch with stackless Error')

          const nonErrorSinkLogger = compositeLogger([
            () => () => {
              throw 'string-sink-failure'
            },
          ]).getLogger(context)
          nonErrorSinkLogger.info('triggers non-Error sink failure')

          stderrStub.throws(new Error('stderr unavailable'))
          nonErrorSinkLogger.info('triggers catch inside _logSinkFailure')
        })
        .finally(() => {
          stderrStub.restore()
        })
      assert.equal(stderrStub.callCount, 3)
      assert.include(String(stderrStub.firstCall.args[0]), 'no stack')
      assert.include(
        String(stderrStub.secondCall.args[0]),
        'string-sink-failure'
      )
    })

    it('should support FunctionLogger.wrap() delegating to wrapStep with args', () => {
      const { context, logger, mockLogMethod } = _getMockLogger()
      const funcLogger = logger
        .getLogger(context)
        .getDomainLogger('app')
        .getLayerLogger('features')
        .getInnerLogger('parentFn')
      const actual = funcLogger.wrap(() => 'wrapped-result', {
        args: ['arg-a'],
      })
      const expected = 'wrapped-result'
      assert.equal(actual, expected)
      const executing = mockLogMethod
        .getCalls()
        .map(c => c.args[0])
        .find(m => m.message === 'Executing features function')
      assert.deepEqual(executing.args, ['arg-a'])
    })

    it('should support named FunctionLogger.wrapStep() with args, logging, and both, plus anonymous wrapStep with crossLayerProps', () => {
      const { context, logger, mockLogMethod } = _getMockLogger()
      const funcLogger = logger
        .getLogger(context)
        .getDomainLogger('app')
        .getLayerLogger('features')
        .getInnerLogger('parentFn')

      const res0 = funcLogger.wrapStep('stepPlain', () => 'r0')
      const res1 = funcLogger.wrapStep('stepArgsOnly', () => 'r1', {
        args: ['a1'],
      })
      const res2 = funcLogger.wrapStep('stepLoggingOnly', () => 'r2', {
        logging: { omitResponse: true },
      })
      const res3 = funcLogger.wrapStep('stepBoth', () => 'r3', {
        args: ['a3'],
        logging: { omitArgs: true },
      })
      const res4 = funcLogger.wrapStep(() => 'r4', {
        crossLayerProps: { logging: { ids: [{ reqId: 'req-9' }] } },
      })

      assert.deepEqual(
        [res0, res1, res2, res3, res4],
        ['r0', 'r1', 'r2', 'r3', 'r4']
      )
      const messages = mockLogMethod.getCalls().map(c => c.args[0])
      const stepArgsExec = messages.find(
        m =>
          m.function === 'stepArgsOnly' &&
          m.message === 'Executing features function'
      )
      assert.deepEqual(stepArgsExec.args, ['a1'])
      const stepLoggingDone = messages.find(
        m =>
          m.function === 'stepLoggingOnly' &&
          m.message === 'Executed features function'
      )
      assert.isUndefined(stepLoggingDone.result)
      const stepBothExec = messages.find(
        m =>
          m.function === 'stepBoth' &&
          m.message === 'Executing features function'
      )
      assert.isUndefined(stepBothExec.args)
      const anonExec = messages.find(
        m =>
          m.function === 'parentFn' &&
          m.message === 'Executing features function'
      )
      assert.deepInclude(anonExec.ids, { reqId: 'req-9' })
    })

    it('should support FunctionLogger.wrapFunctionCall() with args and logging options', () => {
      const { context, logger, mockLogMethod } = _getMockLogger()
      const funcLogger = logger
        .getLogger(context)
        .getDomainLogger('app')
        .getLayerLogger('features')
        .getInnerLogger('parentFn')

      const actual = funcLogger.wrapFunctionCall(
        'helperFn',
        (_log, x: string) => `${x}-done`,
        {
          args: ['val'],
          logging: { omitResponse: true },
        }
      )
      const actualNoArgs = funcLogger.wrapFunctionCall(
        'helperFnNoArgs',
        () => 'no-args-done',
        {
          logging: { omitResponse: true },
        }
      )
      const expected = 'val-done'
      assert.equal(actual, expected)
      assert.equal(actualNoArgs, 'no-args-done')
      const executed = mockLogMethod
        .getCalls()
        .map(c => c.args[0])
        .find(
          m =>
            m.function === 'helperFn' &&
            m.message === 'Executed features function'
        )
      assert.isUndefined(executed.result)
    })

    it('should return undefined from OTel formatResult when response filter yields undefined', () => {
      const formatResults: unknown[] = []
      const fakeOtel = {
        runWithTraceAndMetrics: (opts: any, fn: () => unknown) => {
          const result = fn()
          formatResults.push(opts.wrapSpanEvents.formatResult(result))
          return result
        },
      }
      const { context, logger } = _getMockLogger({
        services: {
          [CoreNamespace.otel]: fakeOtel,
        },
      })
      const layerLogger = logger
        .getLogger(context)
        .getDomainLogger('app')
        .getLayerLogger('features')
      const wrapped = layerLogger._logWrapSync(
        'filteredOut',
        () => 'primitive-result',
        undefined,
        { includeResponse: ['id'] }
      )
      wrapped()
      assert.deepEqual(formatResults, [undefined])
    })
  })
})
