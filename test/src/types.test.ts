import { describe, it } from 'mocha'
import { assert } from 'chai'
import { jsonAbleSchema, jsonObjSchema } from '../../src/types.js'

describe('/src/types.ts', () => {
  describe('#jsonAbleSchema()', () => {
    it('should parse primitive JSON-able values', () => {
      const input = ['hello', 42, true, null, undefined]
      const actual = input.map(value => jsonAbleSchema.safeParse(value).success)
      const expected = [true, true, true, true, true]
      assert.deepEqual(actual, expected)
    })

    it('should parse nested arrays and records', () => {
      const input = {
        name: 'test',
        items: [1, 'two', { nested: true }],
      }
      const actual = jsonAbleSchema.parse(input)
      const expected = input
      assert.deepEqual(actual, expected)
    })

    it('should reject non-JSON-able values like functions', () => {
      const input = () => 'nope'
      const actual = jsonAbleSchema.safeParse(input).success
      const expected = false
      assert.equal(actual, expected)
    })
  })

  describe('#jsonObjSchema()', () => {
    it('should parse a plain JSON object', () => {
      const input = {
        id: '123',
        count: 3,
        active: false,
        tags: ['a', 'b'],
      }
      const actual = jsonObjSchema.parse(input)
      const expected = input
      assert.deepEqual(actual, expected)
    })

    it('should reject non-object inputs', () => {
      const input = 'not-an-object'
      const actual = jsonObjSchema.safeParse(input).success
      const expected = false
      assert.equal(actual, expected)
    })
  })
})
