import get from 'lodash/get.js'
import flatten from 'lodash/flatten.js'
import omit from 'lodash/omit.js'
import merge from 'lodash/merge.js'
import { DataDescription, Model, ModelType } from 'functional-models'
import { extractCrossLayerProps } from './globals/internal-libs.js'
import {
  Domain,
  DomainLayer,
  CommonContext,
  Config,
  CoreNamespace,
  FeaturesContext,
  GenericLayer,
  GetModelPropsFunc,
  LayerContext,
  LayerServices,
  LayerServicesLayer,
  MaybePromise,
  ModelConstructor,
  ModelCrudsFactory,
  ModelProps,
  PartialModelProps,
  ServicesContext,
  ModelCrudsFunctions,
} from './types.js'
import {
  createCrossLayerProps,
  getFunctionLoggingOptions,
  getOtelForwardBaggageFromConfig,
} from './libs.js'
import {
  DoNothingFetcher,
  getCoreDomains,
  getEffectiveIgnoreLayerFunctions,
  getLayersUnavailable,
  isLayerFunctionIgnored,
  isLayerIgnored,
  isModelCrudsFunctionIgnored,
  isModelCrudsIgnored,
} from './internal-libs.js'
import { memoizeValueSync } from './utils.js'
import { OtelServicesLayer } from './otel/types.js'
import {
  getForeignKeyProperty,
  getPrimaryKeyProperty,
  createModelCruds,
} from './models/internal-libs.js'

const CONTEXT_TO_SKIP = {
  _logging: true,
  rootLogger: true,
  log: true,
  constants: true,
  config: true,
  models: true,
  getModels: true,
  cruds: true,
}

export const name = CoreNamespace.layers

const isRecord = (value: unknown): value is Record<string, any> => {
  return typeof value === 'object' && value !== null
}

const mergeLayerRecords = <
  TBase extends Record<string, any>,
  TNext extends Record<string, any>,
>(
  base: TBase,
  next: TNext
): TBase & TNext => {
  return Object.entries(next).reduce(
    (acc, [key, value]) => {
      const existingValue = acc[key]
      if (!isRecord(existingValue) || !isRecord(value)) {
        return Object.assign({}, acc, {
          [key]: value,
        })
      }
      const mergedValue = Object.entries(value).reduce(
        (acc2, [innerKey, innerValue]) => {
          const existingInnerValue = acc2[innerKey]
          return Object.assign({}, acc2, {
            [innerKey]:
              isRecord(existingInnerValue) && isRecord(innerValue)
                ? Object.assign({}, existingInnerValue, innerValue)
                : innerValue,
          })
        },
        Object.assign({}, existingValue)
      )
      return Object.assign({}, acc, {
        [key]: mergedValue,
      })
    },
    Object.assign({}, base) as Record<string, any>
  ) as TBase & TNext
}

const assertNoContextProperty = (
  domainName: string,
  layerName: string,
  layerValue: unknown
) => {
  if (isRecord(layerValue) && 'context' in layerValue) {
    throw new Error(
      `Domain ${domainName} layer ${layerName} cannot expose a context property. Use closure context instead.`
    )
  }
}

const modelGetter = <
  TConfig extends Config = Config,
  TModelOverrides extends object = object,
  TModelInstanceOverrides extends object = object,
>(
  context: CommonContext<TConfig>,
  domains: readonly Domain[],
  modelProps: PartialModelProps
) => {
  const memoized = {}
  // We have to create a self reference, so we have to set this to null, and then overwrite it.
  // @ts-ignore
  // eslint-disable-next-line functional/no-let
  let getModel: (namespace: string, modelName: string) => any = null
  getModel = <T extends DataDescription>(
    namespace: string,
    modelName: string
  ) => {
    const domain = domains.find(d => d.name === namespace)
    if (!domain || !domain.models) {
      throw new Error(
        `A domain with models does not exist for namespace ${namespace}`
      )
    }

    const models = domain.models
    const modelConstructor = models[modelName]
    if (!modelConstructor) {
      throw new Error(
        `A model named ${modelName} does not exist for namespace ${namespace}`
      )
    }
    if (!(namespace in memoized)) {
      // We are doing a memoized state so we need this
      // eslint-disable-next-line functional/immutable-data
      memoized[namespace] = {}
    }
    if (!(modelName in memoized)) {
      const func = memoizeValueSync(() =>
        modelConstructor.create<T, TModelOverrides, TModelInstanceOverrides>({
          context,
          ...modelProps,
          getModel,
          getPrimaryKeyProperty: getPrimaryKeyProperty(context),
          getForeignKeyProperty: getForeignKeyProperty(context),
        })
      )
      // We are doing a memoized state so we need this
      // eslint-disable-next-line functional/immutable-data
      memoized[namespace][modelName] = func
    }
    return memoized[namespace][modelName]
  }
  return getModel
}

export const services = {
  create: (): LayerServices => {
    const getModelProps = <
      TConfig extends Config = Config,
      TModelOverrides extends object = object,
      TModelInstanceOverrides extends object = object,
    >(
      context: ServicesContext<TConfig>
    ) => {
      const fetcher = DoNothingFetcher
      const modelGetterInstance = modelGetter<
        TConfig,
        TModelOverrides,
        TModelInstanceOverrides
      >(context, getCoreDomains(context.config[CoreNamespace.root]), {
        Model,
        fetcher,
      })
      return {
        context,
        Model,
        fetcher,
        getModel: modelGetterInstance,
        getPrimaryKeyProperty: getPrimaryKeyProperty(context),
        getForeignKeyProperty: getForeignKeyProperty(context),
      }
    }

    const loadLayer = (
      domain: Domain,
      layer: string,
      context: LayerContext
    ): MaybePromise<GenericLayer | undefined> => {
      const constructor: DomainLayer<any, any> | undefined = get(
        domain,
        `${layer}`
      )
      if (!constructor?.create) {
        return undefined
      }

      const instance = constructor.create(context)
      if (!instance) {
        throw new Error(
          `Domain ${domain.name} did not return an instance layer ${layer}`
        )
      }
      return instance
    }

    return {
      getModelProps,
      loadLayer,
    }
  },
}

const isPromise = <T>(t: any): t is Promise<T> => {
  if (!t) {
    return false
  }
  return Boolean(t.then)
}

export const features = {
  create: (
    context: CommonContext &
      LayerServicesLayer & { services: OtelServicesLayer }
  ) => {
    type LayerRecord = Record<string, Record<string, object>>
    const layerOrder = context.config[CoreNamespace.root].layerOrder
    const orderedLayers = layerOrder.reduce<string[]>(
      (acc, layer) =>
        Array.isArray(layer)
          ? acc.concat(layer as string[])
          : acc.concat(layer as string),
      []
    )
    const featuresLayerIndex = orderedLayers.indexOf('features')
    // eslint-disable-next-line functional/no-let
    let finalizedServicesDomains: Record<string, any> | undefined
    // eslint-disable-next-line functional/no-let
    let finalizedFeaturesDomains: Record<string, any> | undefined

    const _canAccessFeatures = (layer: string): boolean => {
      if (featuresLayerIndex === -1) {
        return false
      }
      const layerIndex = orderedLayers.indexOf(layer)
      return layerIndex >= featuresLayerIndex
    }

    const _getServices = <TService extends Record<string, any>>(
      domain: string
    ): TService | undefined => {
      return finalizedServicesDomains?.[domain] as TService | undefined
    }

    const _getFeatures = <TFeature extends Record<string, any>>(
      domain: string
    ): TFeature | undefined => {
      return finalizedFeaturesDomains?.[domain] as TFeature | undefined
    }

    const _addFinalizedDomainGetters = (
      layerContext: LayerContext,
      currentLayer: string
    ): LayerContext => {
      const withServices = mergeLayerRecords(layerContext, {
        services: {
          getServices: _getServices,
        },
      })
      if (!_canAccessFeatures(currentLayer)) {
        return withServices
      }
      return mergeLayerRecords(withServices, {
        features: {
          getFeatures: _getFeatures,
        },
      })
    }

    const _getLayerContext = (
      commonContext: LayerContext,
      layer: LayerRecord | undefined
    ) => {
      if (layer) {
        return mergeLayerRecords(commonContext, layer)
      }
      return commonContext
    }

    const _resolveCrudsFactory = (
      layer: string,
      domain: string,
      model: string
    ): ModelCrudsFactory => {
      const defaultFactory: ModelCrudsFactory = (m, _ctx, opts) => {
        return createModelCruds(m, opts)
      }

      const configFactory =
        context.config['@node-in-layers/core'].modelCrudsFactory
      if (!configFactory) {
        return defaultFactory
      }
      if (typeof configFactory === 'function') {
        return configFactory
      }

      const override = configFactory.find(o => {
        if (o.layer && o.layer !== layer) {
          return false
        }
        if (o.domain && o.domain !== domain) {
          return false
        }
        if (o.model && o.model !== model) {
          return false
        }
        return true
      })
      return override ? override.factory : defaultFactory
    }

    const _wrapExistingLayerDomainForLoad = (
      layerKey: string,
      domainKey: string,
      domainValue: Record<string, any>,
      layerLogger: LayerContext['log'],
      ignoreLayerFunctions: Readonly<Record<string, unknown>>,
      crossLayerMergeOpts: ReturnType<typeof getOtelForwardBaggageFromConfig>
    ) => {
      assertNoContextProperty(domainKey, layerKey, domainValue)
      return Object.fromEntries(
        Object.entries(domainValue).map(([propertyName, func]) => {
          const funcType = typeof func
          if (funcType !== 'function') {
            return [propertyName, func]
          }

          if (
            isLayerFunctionIgnored(
              ignoreLayerFunctions,
              domainKey,
              layerKey,
              propertyName
            )
          ) {
            return [propertyName, func]
          }

          const newFunc = merge((...args2) => {
            const [argsNoCrossLayer, crossLayer] = extractCrossLayerProps(args2)
            // Automatically create the crossLayerProps
            // @ts-ignore
            return func(
              ...argsNoCrossLayer,
              crossLayer !== undefined
                ? crossLayer
                : createCrossLayerProps(
                    layerLogger,
                    undefined,
                    crossLayerMergeOpts
                  )
            )
          }, func)
          return [propertyName, newFunc]
        })
      )
    }

    const _buildWrappedContextForLoad = (
      layerContext: LayerContext,
      layerLogger: LayerContext['log'],
      ignoreLayerFunctions: Readonly<Record<string, unknown>>,
      crossLayerMergeOpts: ReturnType<typeof getOtelForwardBaggageFromConfig>
    ) => {
      return Object.fromEntries(
        Object.entries(layerContext).map(([layerKey, layerData]) => {
          if (layerKey in CONTEXT_TO_SKIP || !isRecord(layerData)) {
            return [layerKey, layerData]
          }

          const finalLayerData = Object.fromEntries(
            Object.entries(layerData).map(([domainKey, domainValue]) => {
              if (!isRecord(domainValue)) {
                return [domainKey, domainValue]
              }
              assertNoContextProperty(domainKey, layerKey, domainValue)

              if (isLayerIgnored(ignoreLayerFunctions, domainKey, layerKey)) {
                return [domainKey, domainValue]
              }

              return [
                domainKey,
                _wrapExistingLayerDomainForLoad(
                  layerKey,
                  domainKey,
                  domainValue,
                  layerLogger,
                  ignoreLayerFunctions,
                  crossLayerMergeOpts
                ),
              ]
            })
          )

          return [layerKey, finalLayerData]
        })
      ) as LayerContext
    }

    const _withContextInjectedLayerMembers = (
      domainName: string,
      layerName: string,
      layerContext: LayerContext,
      layerData: GenericLayer
    ) => {
      const layerContextData = get(
        layerContext,
        `${layerName}.${domainName}`
      ) as Record<string, any> | undefined
      if (!layerContextData) {
        return layerData
      }
      return Object.assign({}, layerData, layerContextData)
    }

    const _wrapLoadedLayerFunctions = (
      domainName: string,
      layerName: string,
      layerData: GenericLayer,
      layerLogger: LayerContext['log'],
      ignoreLayerFunctions: Readonly<Record<string, unknown>>,
      crossLayerMergeOpts: ReturnType<typeof getOtelForwardBaggageFromConfig>
    ) => {
      assertNoContextProperty(domainName, layerName, layerData)
      return Object.fromEntries(
        Object.entries(layerData).map(([propertyName, func]) => {
          const funcType = typeof func
          if (funcType !== 'function') {
            return [propertyName, func]
          }

          if (
            isLayerFunctionIgnored(
              ignoreLayerFunctions,
              domainName,
              layerName,
              propertyName
            )
          ) {
            return [propertyName, func]
          }

          const wireupLoggingOptions = getFunctionLoggingOptions(func)
          const newFunc = merge(
            layerLogger._logWrap(
              propertyName,
              merge((log, ...args2) => {
                const [argsNoCrossLayer, crossLayer] =
                  extractCrossLayerProps(args2)
                // Automatically create the crossLayerProps
                // @ts-ignore
                return func(
                  ...argsNoCrossLayer,
                  createCrossLayerProps(log, crossLayer, crossLayerMergeOpts)
                )
              }, func),
              undefined,
              wireupLoggingOptions
            ),
            func
          )
          return [propertyName, newFunc]
        })
      )
    }

    const _getModelLoadedContext = (
      domain: Domain,
      currentLayer: string,
      layerContext: LayerContext
    ): LayerContext => {
      const layerContextWithGetters = _addFinalizedDomainGetters(
        layerContext,
        currentLayer
      )
      if (domain.models) {
        // If this is services, we need to load models first if they exist
        if (currentLayer === 'services') {
          const mfNamespace =
            context.config['@node-in-layers/core'].modelFactory ||
            CoreNamespace.layers
          const customMf =
            context.config['@node-in-layers/core'].customModelFactory || {}
          const defaultMf =
            // @ts-ignore
            layerContextWithGetters.services[mfNamespace] ||
            context.services[mfNamespace]
          if (!defaultMf) {
            throw new Error(
              `Namespace ${mfNamespace} does not have a services object`
            )
          }
          if (!defaultMf.getModelProps) {
            throw new Error(
              `Namespace ${mfNamespace} does not have a services object with a getModelProps(context: ServicesContext) function`
            )
          }
          const models: Record<string, ModelConstructor> = domain.models
          // This function is added to the services context.
          const getModels = memoizeValueSync(() => {
            const defaultModelProps = defaultMf.getModelProps(
              layerContextWithGetters
            )
            const modelsObj = Object.entries(models).reduce(
              (acc, [modelName, constructor]) => {
                // Do we have a custom model props for this?
                const custom = get(customMf, `${domain.name}.${modelName}`)
                const isCustomArray = Array.isArray(custom)
                const customArgs = isCustomArray ? custom.slice(1) : []
                const customModelProps = custom
                  ? isCustomArray
                    ? get(
                        layerContextWithGetters,
                        `services[${custom[0]}].getModelProps`
                      )
                    : get(
                        layerContextWithGetters,
                        `services[${custom}].getModelProps`
                      )
                  : undefined
                if (custom && !customModelProps) {
                  throw new Error(
                    `Configuration requires that Model named ${modelName} receive a model props from ${custom}`
                  )
                }
                const partialModelProps: PartialModelProps = customModelProps
                  ? (customModelProps as GetModelPropsFunc)(
                      layerContextWithGetters as ServicesContext,
                      // @ts-ignore (Cross layer props comes automatically)
                      ...customArgs
                    )
                  : defaultModelProps
                if (!constructor.create) {
                  throw new Error(
                    'Model constructor must have a create function'
                  )
                }

                const getModel = modelGetter(
                  context,
                  getCoreDomains(context.config[CoreNamespace.root]),
                  partialModelProps
                )

                const modelProps: ModelProps = {
                  context: layerContextWithGetters,
                  ...partialModelProps,
                  getModel,
                  getPrimaryKeyProperty: getPrimaryKeyProperty(context),
                  getForeignKeyProperty: getForeignKeyProperty(context),
                }

                const instance = constructor.create(modelProps)
                return Object.assign({}, acc, {
                  [modelName]: instance,
                })
              },
              {} as Record<string, ModelType<any>>
            )
            return modelsObj
          })

          const serviceCruds = context.config['@node-in-layers/core'].modelCruds
            ? Object.keys(models).reduce((acc, name) => {
                const factory = _resolveCrudsFactory(
                  currentLayer,
                  domain.name,
                  name
                )
                return Object.assign({}, acc, {
                  [name]: factory(
                    () => getModels()[name],
                    layerContextWithGetters
                  ),
                })
              }, {})
            : undefined

          const withServiceCruds = serviceCruds
            ? mergeLayerRecords(layerContextWithGetters, {
                services: {
                  [domain.name]: {
                    cruds: serviceCruds,
                  },
                },
              })
            : layerContextWithGetters

          return mergeLayerRecords(withServiceCruds, {
            models: {
              [domain.name]: {
                getModels,
              },
            },
          })
        } else if (
          currentLayer === 'features' &&
          context.config['@node-in-layers/core'].modelCruds
        ) {
          // We need to add the feature wrappers over service level wrappers.
          const serviceWrappers: [string, ModelCrudsFunctions<any>][] =
            // @ts-ignore
            Object.entries(
              get(layerContextWithGetters, `services.${domain.name}.cruds`, {})
            )
          // @ts-ignore
          const featureWrappers = serviceWrappers.reduce(
            (acc, [name, cruds]) => {
              const factory = _resolveCrudsFactory(
                currentLayer,
                domain.name,
                name
              )
              return Object.assign({}, acc, {
                [name]: factory<any>(
                  () => cruds.getModel(),
                  layerContextWithGetters,
                  {
                    overrides: cruds,
                  }
                ),
              })
            },
            {}
          )

          return mergeLayerRecords(layerContextWithGetters, {
            features: {
              [domain.name]: {
                cruds: featureWrappers,
              },
            },
          })
        }
      }
      return layerContextWithGetters
    }

    const _loadLayer = async (
      domain: Domain,
      currentLayer: string,
      commonContext: LayerContext,
      previousLayer: LayerRecord | undefined
    ): Promise<LayerRecord> => {
      const layerContext1 = _getModelLoadedContext(
        domain,
        currentLayer,
        _getLayerContext(commonContext, previousLayer)
      )
      const layerLogger = context.rootLogger
        .getLogger(layerContext1)
        .getDomainLogger(domain.name)
        .getLayerLogger(currentLayer)
      const layerContext = Object.assign({}, layerContext1, {
        log: layerLogger,
      }) as LayerContext

      const ignoreLayerFunctions = getEffectiveIgnoreLayerFunctions(
        commonContext.config
      )
      const crossLayerMergeOpts = getOtelForwardBaggageFromConfig(
        commonContext.config
      )

      if (
        !commonContext.config[CoreNamespace.root].noModelLogWrap &&
        layerContext[currentLayer]?.[domain.name]?.cruds
      ) {
        if (!isLayerIgnored(ignoreLayerFunctions, domain.name, currentLayer)) {
          const crudsContainer = layerContext[currentLayer][domain.name].cruds
          Object.entries(crudsContainer).forEach(([modelName, crudsObj]) => {
            if (
              !isModelCrudsIgnored(
                ignoreLayerFunctions,
                domain.name,
                currentLayer,
                modelName
              )
            ) {
              Object.entries(crudsObj as object).forEach(([funcName, func]) => {
                if (
                  !isModelCrudsFunctionIgnored(
                    ignoreLayerFunctions,
                    domain.name,
                    currentLayer,
                    modelName,
                    funcName
                  ) &&
                  typeof func === 'function' &&
                  funcName !== 'getModel'
                ) {
                  const wireupLoggingOptions = getFunctionLoggingOptions(func)
                  const newFunc = merge(
                    layerLogger._logWrap(
                      `cruds:${modelName}:${funcName}`,
                      merge((log, ...args2) => {
                        const [argsNoCrossLayer, crossLayer] =
                          extractCrossLayerProps(args2)
                        // @ts-ignore
                        return func(
                          ...argsNoCrossLayer,
                          createCrossLayerProps(
                            log,
                            crossLayer,
                            crossLayerMergeOpts
                          )
                        )
                      }, func),
                      { model: modelName },
                      wireupLoggingOptions
                    ),
                    func
                  )
                  // eslint-disable-next-line functional/immutable-data
                  crudsContainer[modelName][funcName] = newFunc
                }
              })
            }
          })
        }
      }

      const wrappedContext = _buildWrappedContextForLoad(
        layerContext,
        layerLogger,
        ignoreLayerFunctions,
        crossLayerMergeOpts
      )

      const layer = context.services[CoreNamespace.layers].loadLayer(
        domain,
        currentLayer,
        // @ts-ignore
        //layerContext
        wrappedContext
      )
      // We need to wrap all the layer functions so that they automatically pass trace information
      const theLayer = isPromise<GenericLayer>(layer) ? await layer : layer

      if (!theLayer) {
        return {}
      }

      const layerWithInjectedMembers = _withContextInjectedLayerMembers(
        domain.name,
        currentLayer,
        layerContext,
        theLayer
      )
      assertNoContextProperty(
        domain.name,
        currentLayer,
        layerWithInjectedMembers
      )

      // Are we going to ignore any log wrapping for this domain's whole layer??
      const shouldIgnore = isLayerIgnored(
        ignoreLayerFunctions,
        domain.name,
        currentLayer
      )

      const finalLayer = shouldIgnore
        ? layerWithInjectedMembers
        : _wrapLoadedLayerFunctions(
            domain.name,
            currentLayer,
            layerWithInjectedMembers,
            layerLogger,
            ignoreLayerFunctions,
            crossLayerMergeOpts
          )

      const layerResult = {
        [currentLayer]: {
          [domain.name]: finalLayer,
        },
      }
      const modelsForDomain = get(layerContext, `models.${domain.name}`) as
        | Record<string, any>
        | undefined
      return currentLayer === 'services' && modelsForDomain
        ? mergeLayerRecords(layerResult, {
            models: {
              [domain.name]: modelsForDomain,
            },
          })
        : layerResult
    }

    const _loadCompositeLayer = async (
      domain: Domain,
      currentLayer: readonly string[],
      commonContext: LayerContext,
      previousLayer: LayerRecord | undefined,
      antiLayers: (layer: string) => readonly string[]
    ): Promise<LayerRecord> => {
      return currentLayer.reduce(
        async (previousSubLayersP, layer) => {
          const previousSubLayers = isPromise(previousSubLayersP)
            ? await previousSubLayersP
            : previousSubLayersP

          const layersToRemove = antiLayers(layer)
          // We need common context PLUS the previous layers.
          const theContext1 = omit(
            mergeLayerRecords(commonContext, previousSubLayers),
            layersToRemove
          )
          const layerLogger = context.rootLogger
            // @ts-ignore
            .getLogger(theContext1)
            .getDomainLogger(domain.name)
            .getLayerLogger(layer)
          const theContext = Object.assign({}, theContext1, {
            log: layerLogger,
          })
          const layerContext = _addFinalizedDomainGetters(
            _getLayerContext(theContext as LayerContext, previousLayer),
            layer
          )

          const ignoreLayerFunctions = getEffectiveIgnoreLayerFunctions(
            commonContext.config
          )
          const crossLayerMergeOpts = getOtelForwardBaggageFromConfig(
            commonContext.config
          )

          const wrappedContext = _buildWrappedContextForLoad(
            layerContext,
            layerLogger,
            ignoreLayerFunctions,
            crossLayerMergeOpts
          )

          const loadedLayer = context.services[CoreNamespace.layers].loadLayer(
            domain,
            layer,
            // @ts-ignore
            wrappedContext
          )
          if (!loadedLayer) {
            return previousSubLayers
          }

          const theLayer =
            (isPromise(loadedLayer)
              ? ((await loadedLayer) as GenericLayer | undefined)
              : loadedLayer) || {}
          assertNoContextProperty(domain.name, layer, theLayer)

          // Are we going to ignore any log wrapping for this domain's whole layer??
          const shouldIgnore = isLayerIgnored(
            ignoreLayerFunctions,
            domain.name,
            layer
          )

          const finalLayer = shouldIgnore
            ? theLayer
            : _wrapLoadedLayerFunctions(
                domain.name,
                layer,
                theLayer,
                layerLogger,
                ignoreLayerFunctions,
                crossLayerMergeOpts
              )

          // We have to create a NEW context to be passed along each time. If we put acc as the first arg, all the other sub-layers will magically get things they can't have.
          const result = mergeLayerRecords(previousSubLayers, {
            [layer]: {
              [domain.name]: finalLayer,
            },
          })
          return result
        },
        Promise.resolve({} as LayerRecord)
      )
    }

    const loadLayers = (): Promise<FeaturesContext> => {
      const layersInOrder = context.config[CoreNamespace.root].layerOrder
      const antiLayers = getLayersUnavailable(layersInOrder)
      const coreLayersToIgnore = [CoreNamespace.layers, CoreNamespace.globals]
        .map(l => `services.${l}`)
        .concat(
          [CoreNamespace.layers, CoreNamespace.globals].map(
            l => `features.${l}`
          )
        )
      const startingContext = omit(context, coreLayersToIgnore) as CommonContext

      // @ts-ignore
      return getCoreDomains(context.config[CoreNamespace.root]).reduce<
        Promise<FeaturesContext>
      >(
        async (existingLayersP, domain): Promise<FeaturesContext> => {
          const existingLayers = await existingLayersP
          type R = [LayerContext, LayerRecord]
          const result = await layersInOrder.reduce<Promise<R>>(
            async (accP, layer): Promise<R> => {
              const acc = await accP
              const [existingLayers2, previousLayer] = acc
              const layersToRemove = Array.isArray(layer)
                ? // Remove the composite layers from the anti-layers, this will be handled in the composite layer
                  flatten(layer.map(antiLayers)).filter(
                    x => layer.find(y => x === y) === false
                  )
                : antiLayers(layer as string)

              // We have to remove existing layers that we don't want to be exposed.
              const correctContext = omit(
                existingLayers2,
                layersToRemove.concat('log')
              ) as LayerContext
              const layerInstance = await (Array.isArray(layer)
                ? _loadCompositeLayer(
                    domain,
                    layer as string[],
                    correctContext,
                    previousLayer,
                    antiLayers
                  )
                : _loadLayer(
                    domain,
                    layer as string,
                    correctContext,
                    previousLayer
                  ))
              if (!layerInstance) {
                return [existingLayers2, {}]
              }
              const newContext: LayerContext = mergeLayerRecords(
                existingLayers2,
                layerInstance
              )
              // @ts-ignore
              // eslint-disable-next-line
              delete newContext.log
              return [newContext, layerInstance as LayerRecord]
            },
            Promise.resolve([existingLayers, {}]) as Promise<
              [LayerContext, LayerRecord]
            >
          )
          const finalContext = _addFinalizedDomainGetters(
            result[0] as LayerContext,
            'features'
          ) as FeaturesContext
          finalizedServicesDomains = finalContext.services
          finalizedFeaturesDomains = finalContext.features
          return finalContext
        },
        Promise.resolve(startingContext) as Promise<FeaturesContext>
      ) as Promise<FeaturesContext>
    }
    return {
      loadLayers,
    }
  },
}
