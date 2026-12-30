import { assert } from 'chai'
import * as sinon from 'sinon'
import {
  createKeyModelName,
  createModelCruds,
  getForeignKeyProperty,
  getPrimaryKeyGenerator,
  getPrimaryKeyProperty,
} from '../../../src/models/internal-libs.js'
import { CoreNamespace } from '../../../src/types.js'
import {
  DataDescription,
  OrmModel,
  OrmModelInstance,
  OrmSearch,
  PropertyType,
  ToObjectResult,
} from 'functional-models'

// Mock interfaces for testing
interface TestData extends DataDescription {
  id: string
  name: string
}

describe('/src/models/internal-libs.ts', () => {
  let modelStub: sinon.SinonStubbedInstance<OrmModel<TestData>>
  let instanceStub: sinon.SinonStubbedInstance<OrmModelInstance<TestData>>

  beforeEach(() => {
    instanceStub = {
      save: sinon.stub().resolvesThis(),
      toObject: sinon.stub().returns({ id: '1', name: 'test' }),
    } as any

    modelStub = {
      create: sinon.stub().returns(instanceStub),
      retrieve: sinon.stub().resolves(instanceStub),
      delete: sinon.stub().resolves(),
      bulkInsert: sinon.stub().resolves(),
      bulkDelete: sinon.stub().resolves(),
      search: sinon.stub().resolves({ items: [instanceStub], total: 1 }),
      getModelDefinition: sinon.stub().returns({ primaryKeyName: 'id' }),
    } as any
  })

  afterEach(() => {
    sinon.restore()
  })

  describe('#createModelCruds()', () => {
    it('should create CRUD functions with model instance', () => {
      const cruds = createModelCruds<TestData>(modelStub)
      assert.isFunction(cruds.getModel)
      assert.isFunction(cruds.create)
      assert.isFunction(cruds.retrieve)
      assert.isFunction(cruds.update)
      assert.isFunction(cruds.delete)
      assert.isFunction(cruds.search)
    })

    it('should create a getModel function', () => {
      const modelFactory = sinon.stub().returns(modelStub)
      const cruds = createModelCruds<TestData>(modelFactory)
      assert.isFunction(cruds.getModel)
    })

    it('should memoize model creation', () => {
      const modelFactory = sinon.stub().returns(modelStub)
      const cruds = createModelCruds<TestData>(modelFactory)
      cruds.getModel()
      cruds.getModel()
      assert.isTrue(
        modelFactory.calledOnce,
        'Factory should be called only once'
      )
    })

    describe('#bulkInsert()', () => {
      it('should bulk insert instances', async () => {
        const cruds = createModelCruds<TestData>(modelStub)
        const data = [{ name: 'test' }, { name: 'test2' }]
        await cruds.bulkInsert(data)
      })
    })

    describe('#bulkDelete()', () => {
      it('should bulk delete instances', async () => {
        const cruds = createModelCruds<TestData>(modelStub)
        const data = [{ id: '1' }, { id: '2' }]
        await cruds.bulkDelete(data)
      })
    })

    describe('#create()', () => {
      it('should create and save an instance', async () => {
        const cruds = createModelCruds<TestData>(modelStub)
        const data = { name: 'test' }
        const result = await cruds.create(data)

        assert.isTrue(modelStub.create.calledOnceWith(data))
        assert.isTrue(instanceStub.save.calledOnce)
        assert.equal(result, instanceStub)
      })

      it('should create from ToObjectResult input', async () => {
        const cruds = createModelCruds<TestData>(modelStub)
        const data = { id: '2', name: 'test' } as ToObjectResult<TestData>
        const result = await cruds.create(data)

        assert.equal(result, instanceStub)
      })
    })

    describe('#retrieve()', () => {
      it('should retrieve an instance by primary key', async () => {
        const cruds = createModelCruds<TestData>(modelStub)
        const result = await cruds.retrieve('1')

        assert.isTrue(modelStub.retrieve.calledOnceWith('1'))
        assert.equal(result, instanceStub)
      })
    })

    describe('#update()', () => {
      it('should update an instance with merged data', async () => {
        const cruds = createModelCruds<TestData>(modelStub)
        const data = { name: 'updated' }
        const result = await cruds.update('1', data)

        assert.isTrue(
          modelStub.create.calledOnceWith({ id: '1', name: 'updated' })
        )
        assert.isTrue(instanceStub.save.calledOnce)
        assert.equal(result, instanceStub)
      })

      it('should handle ToObjectResult input', async () => {
        const cruds = createModelCruds<TestData>(modelStub)
        const data = { id: '2', name: 'updated' } as ToObjectResult<TestData>
        const result = await cruds.update('1', data)

        assert.equal(result, instanceStub)
      })
    })

    describe('#delete()', () => {
      it('should delete an instance by primary key', async () => {
        const cruds = createModelCruds<TestData>(modelStub)
        await cruds.delete('1')

        assert.isTrue(modelStub.delete.calledOnceWith('1'))
      })
    })

    describe('#search()', () => {
      it('should search using OrmSearch', async () => {
        const cruds = createModelCruds<TestData>(modelStub)
        const search: OrmSearch = { query: 'test' }
        const result = await cruds.search(search)

        assert.isTrue(modelStub.search.calledOnceWith(search))
        assert.deepEqual(result, { items: [instanceStub], total: 1 })
      })
    })

    describe('with overrides', () => {
      it('should apply overrides to CRUD functions', async () => {
        const overrideCreate = sinon.stub().resolves(instanceStub)
        const cruds = createModelCruds<TestData>(modelStub, {
          overrides: {
            create: overrideCreate,
          },
        })

        await cruds.create({ name: 'test' })
        assert.isTrue(overrideCreate.calledOnce)
        assert.isFalse(modelStub.create.called)
      })

      it('should preserve non-overridden functions', async () => {
        const cruds = createModelCruds<TestData>(modelStub, {
          overrides: {
            create: sinon.stub().resolves(instanceStub),
          },
        })

        await cruds.retrieve('1')
        assert.isTrue(modelStub.retrieve.calledOnce)
      })

      it('should invoke override for retrieve when provided', async () => {
        const overrideRetrieve = sinon.stub().resolves(instanceStub)
        const cruds = createModelCruds<TestData>(modelStub, {
          overrides: { retrieve: overrideRetrieve },
        })
        const crossLayerProps = { logging: { ids: [{ reqId: 'r1' }] } }
        const actual = await cruds.retrieve('1', crossLayerProps)
        assert.strictEqual(actual, instanceStub)
        assert.isTrue(overrideRetrieve.calledOnceWith('1', crossLayerProps))
        assert.isFalse(modelStub.retrieve.called)
      })

      it('should invoke override for search when provided', async () => {
        const searchResult = { instances: [instanceStub], page: undefined }
        const overrideSearch = sinon.stub().resolves(searchResult)
        const cruds = createModelCruds<TestData>(modelStub, {
          overrides: { search: overrideSearch },
        })
        const query = { query: [] } as OrmSearch
        const actual = await cruds.search(query)
        assert.deepEqual(actual, searchResult)
        assert.isTrue(overrideSearch.calledOnceWith(query, undefined))
        assert.isFalse(modelStub.search.called)
      })

      it('should invoke override for bulkInsert when provided', async () => {
        const overrideBulkInsert = sinon.stub().resolves()
        const cruds = createModelCruds<TestData>(modelStub, {
          overrides: { bulkInsert: overrideBulkInsert },
        })
        const rows = [{ id: '1', name: 'a' }]
        const actual = await cruds.bulkInsert(rows)
        assert.isUndefined(actual)
        assert.isTrue(overrideBulkInsert.calledOnceWith(rows, undefined))
        assert.isFalse(modelStub.bulkInsert.called)
      })

      it('should invoke override for bulkDelete when provided', async () => {
        const overrideBulkDelete = sinon.stub().resolves()
        const cruds = createModelCruds<TestData>(modelStub, {
          overrides: { bulkDelete: overrideBulkDelete },
        })
        const keys = ['1', '2']
        const actual = await cruds.bulkDelete(keys)
        assert.isUndefined(actual)
        assert.isTrue(overrideBulkDelete.calledOnceWith(keys, undefined))
        assert.isFalse(modelStub.bulkDelete.called)
      })

      it('should invoke override for update when provided', async () => {
        const overrideUpdate = sinon.stub().resolves(instanceStub)
        const cruds = createModelCruds<TestData>(modelStub, {
          overrides: { update: overrideUpdate },
        })
        const data = { id: '1', name: 'updated' }
        const actual = await cruds.update('1', data)
        assert.strictEqual(actual, instanceStub)
        assert.isTrue(overrideUpdate.calledOnceWith('1', data, undefined))
        assert.isFalse(modelStub.create.called)
      })

      it('should invoke override for delete when provided', async () => {
        const overrideDelete = sinon.stub().resolves()
        const cruds = createModelCruds<TestData>(modelStub, {
          overrides: { delete: overrideDelete },
        })
        const actual = await cruds.delete('1')
        assert.isUndefined(actual)
        assert.isTrue(overrideDelete.calledOnceWith('1', undefined))
        assert.isFalse(modelStub.delete.called)
      })
    })

    describe('edge cases', () => {
      it('should handle undefined options', () => {
        const cruds = createModelCruds<TestData>(modelStub, undefined)
        assert.isFunction(cruds.create)
        assert.isFunction(cruds.retrieve)
        assert.isFunction(cruds.update)
        assert.isFunction(cruds.delete)
        assert.isFunction(cruds.search)
      })

      it('should handle empty overrides', () => {
        const cruds = createModelCruds<TestData>(modelStub, { overrides: {} })
        assert.isFunction(cruds.create)
        assert.isFunction(cruds.retrieve)
        assert.isFunction(cruds.update)
        assert.isFunction(cruds.delete)
        assert.isFunction(cruds.search)
      })
    })
  })

  describe('#createKeyModelName()', () => {
    it('should combine domain and plural model name with a slash', () => {
      const actual = createKeyModelName('auth', 'Users')
      const expected = 'auth/Users'
      assert.equal(actual, expected)
    })
  })

  describe('#getPrimaryKeyGenerator()', () => {
    it('should return the model-specific generator when configured', () => {
      const modelGen = () => 'model-id'
      const defaultGen = () => 'default-id'
      const context = {
        config: {
          [CoreNamespace.root]: {
            modelNameToPrimaryKeyGenerator: {
              'auth/Users': modelGen,
            },
            primaryKeyGenerator: defaultGen,
          },
        },
      } as any
      const actual = getPrimaryKeyGenerator(context, 'auth', 'Users')
      assert.strictEqual(actual, modelGen)
    })

    it('should fall back to default primaryKeyGenerator when model-specific entry is missing', () => {
      const defaultGen = () => 'default-id'
      const context = {
        config: {
          [CoreNamespace.root]: {
            primaryKeyGenerator: defaultGen,
          },
        },
      } as any
      const actual = getPrimaryKeyGenerator(context, 'auth', 'Users')
      assert.strictEqual(actual, defaultGen)
    })
  })

  describe('#getPrimaryKeyProperty()', () => {
    it('should create a PrimaryKeyProperty with resolved dataType and generator', () => {
      const generator = () => 'pk-1'
      const context = {
        config: {
          [CoreNamespace.root]: {
            modelNameToIdPropertyType: {
              'auth/Users': PropertyType.Text,
            },
            modelNameToPrimaryKeyGenerator: {
              'auth/Users': generator,
            },
          },
        },
      } as any
      const prop = getPrimaryKeyProperty(context)('auth', 'Users', {
        required: true,
      })
      const actual = {
        propertyType: prop.getPropertyType(),
        required: (prop.getConfig() as Record<string, unknown>).required,
        dataType: (prop.getConfig() as Record<string, unknown>).dataType,
      }
      const expected = {
        propertyType: PropertyType.Text,
        required: true,
        dataType: PropertyType.Text,
      }
      assert.deepEqual(actual, expected)
    })
  })

  describe('#getForeignKeyProperty()', () => {
    it('should create a ForeignKeyProperty with resolved dataType', () => {
      const context = {
        config: {
          [CoreNamespace.root]: {
            modelNameToIdPropertyType: {
              'auth/Users': PropertyType.Integer,
            },
          },
        },
      } as any
      const fakeModel = { getName: () => 'Users' } as any
      const prop = getForeignKeyProperty(context)('auth', 'Users', fakeModel, {
        required: true,
      })
      const actual = {
        propertyType: prop.getPropertyType(),
        required: (prop.getConfig() as Record<string, unknown>).required,
        dataType: (prop.getConfig() as Record<string, unknown>).dataType,
      }
      const expected = {
        propertyType: PropertyType.Integer,
        required: true,
        dataType: PropertyType.Integer,
      }
      assert.deepEqual(actual, expected)
    })
  })
})
