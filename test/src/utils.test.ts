import { assert } from 'chai'
import sinon from 'sinon'
import {
  wrap,
  promiseWrap,
  memoizeValueSync,
  timeCacheAsync,
  maybe,
  state,
  stack,
} from '../../src/utils'

describe('/src/utils.ts', () => {
  describe('#maybe()', () => {
    it('should return an object that has a value of 1 when passed 1', () => {
      const maybeObj = maybe(1)
      assert.equal(maybeObj.hasValue(), true)
      assert.equal(maybeObj.instance(), 1)
    })
    it('should return false for hasValue() when passed undefined', () => {
      const maybeObj = maybe(undefined)
      assert.equal(maybeObj.hasValue(), false)
    })
  })
  describe('#state()', () => {
    it('should return an object that has no value when first created', () => {
      const stateObj = state<number>()
      assert.equal(stateObj.get().hasValue(), false)
      assert.equal(stateObj.get().instance(), undefined)
    })
    it('should return an object that has a value of 1 when set to 1', () => {
      const stateObj = state<number>()
      stateObj.set(1)
      assert.equal(stateObj.get().hasValue(), true)
      assert.equal(stateObj.get().instance(), 1)
    })
  })
  describe('#stack()', () => {
    it('should start empty when created with no initial items', () => {
      const stackObj = stack<string>()
      assert.equal(stackObj.length(), 0)
      assert.equal(stackObj.isEmpty(), true)
      assert.equal(stackObj.peek(), undefined)
      assert.equal(stackObj.pop(), undefined)
    })
    it('should put and pop items in LIFO order', () => {
      const stackObj = stack<string>()
      stackObj.put('first')
      stackObj.put('second')
      stackObj.put('third')

      assert.equal(stackObj.length(), 3)
      assert.equal(stackObj.isEmpty(), false)
      assert.equal(stackObj.peek(), 'third')
      assert.equal(stackObj.length(), 3)

      const actual = [
        stackObj.pop(),
        stackObj.pop(),
        stackObj.pop(),
        stackObj.pop(),
      ]
      const expected = ['third', 'second', 'first', undefined]
      assert.deepEqual(actual, expected)
      assert.equal(stackObj.length(), 0)
      assert.equal(stackObj.isEmpty(), true)
    })
    it('should support initial items without sharing mutable references to the input array', () => {
      const input = ['a', 'b']
      const stackObj = stack<string>(input)
      input.push('c')

      assert.equal(stackObj.length(), 2)
      assert.equal(stackObj.pop(), 'b')
      assert.equal(stackObj.pop(), 'a')
      assert.equal(stackObj.pop(), undefined)
    })
    it('should remove all items when clear() is called', () => {
      const stackObj = stack<number>([1, 2, 3])
      stackObj.clear()
      assert.equal(stackObj.length(), 0)
      assert.equal(stackObj.isEmpty(), true)
      assert.equal(stackObj.peek(), undefined)
      assert.equal(stackObj.pop(), undefined)
    })
  })
  describe('#timeCacheAsync()', { timeout: 5000 }, () => {
    it('should call the function twice when lazy called twice', () => {
      const func = sinon.stub().returns(5)
      const cached = timeCacheAsync(1, func)
      cached()
      cached()
      return new Promise(resolve => setTimeout(resolve, 2000))
      cached()
      const actual = func.callCount
      const expected = 2
      assert.equal(actual, expected)
    })
  })
  describe('#memorizeValueSync()', () => {
    it('should call the function twice when lazy called twice', () => {
      const func = sinon.stub().returns(5)
      const lazied = memoizeValueSync(func)
      lazied()
      lazied()
      const actual = func.callCount
      const expected = 1
      assert.equal(actual, expected)
    })
  })
  describe('#wrap()', () => {
    it('should pass every argument into the wrapped function', () => {
      const myFunc = sinon.stub()
      const func = wrap(myFunc)
      func('x', 'y', 'z')
      const actual = myFunc.getCall(0).args
      const expected = ['x', 'y', 'z']
      assert.deepEqual(actual, expected)
    })
  })
  describe('#promiseWrap()', () => {
    it('should pass every argument into the wrapped function', async () => {
      const myFunc = sinon.stub()
      const func = promiseWrap(myFunc)
      await func('x', 'y', 'z')
      const actual = myFunc.getCall(0).args
      const expected = ['x', 'y', 'z']
      assert.deepEqual(actual, expected)
    })
  })
})
