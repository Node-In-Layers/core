import { describe, it } from 'mocha'
import { assert } from 'chai'
import { PropertyType } from 'functional-models'
import { getPrimaryKeyDataType } from '../../../src/models/libs.js'
import { CoreNamespace } from '../../../src/types.js'

describe('/src/models/libs.ts', () => {
  describe('#getPrimaryKeyDataType()', () => {
    it('should return the model-specific property type from modelNameToIdPropertyType when present', () => {
      const context = {
        config: {
          [CoreNamespace.root]: {
            modelNameToIdPropertyType: {
              'app/Users': PropertyType.Integer,
            },
            modelIdPropertyType: PropertyType.Text,
          },
        },
      } as any
      const actual = getPrimaryKeyDataType(context, 'app', 'Users')
      const expected = PropertyType.Integer
      assert.equal(actual, expected)
    })

    it('should fall back to modelIdPropertyType when modelNameToIdPropertyType has no match', () => {
      const context = {
        config: {
          [CoreNamespace.root]: {
            modelNameToIdPropertyType: {
              'app/Other': PropertyType.Integer,
            },
            modelIdPropertyType: PropertyType.Text,
          },
        },
      } as any
      const actual = getPrimaryKeyDataType(context, 'app', 'Users')
      const expected = PropertyType.Text
      assert.equal(actual, expected)
    })

    it('should default to PropertyType.UniqueId when neither override is configured', () => {
      const context = {
        config: {
          [CoreNamespace.root]: {},
        },
      } as any
      const actual = getPrimaryKeyDataType(context, 'app', 'Users')
      const expected = PropertyType.UniqueId
      assert.equal(actual, expected)
    })
  })
})
