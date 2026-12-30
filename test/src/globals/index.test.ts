import { describe, it } from 'mocha'
import { assert } from 'chai'
import { name, services, features } from '../../../src/globals/index.js'
import { CoreNamespace } from '../../../src/types.js'

describe('/src/globals/index.ts', () => {
  it('should export the globals namespace name', () => {
    const actual = name
    const expected = CoreNamespace.globals
    assert.equal(actual, expected)
  })

  it('should export services and features layer factories', () => {
    const actual = {
      hasServicesCreate: typeof services.create === 'function',
      hasFeaturesCreate: typeof features.create === 'function',
    }
    const expected = {
      hasServicesCreate: true,
      hasFeaturesCreate: true,
    }
    assert.deepEqual(actual, expected)
  })
})
