import { describe, it } from 'mocha'
import { assert } from 'chai'
import sinon from 'sinon'
import {
  wrap,
  promiseWrap,
  memoizeValue,
  memoizeValueSync,
  requiresInitialization,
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
  describe('#timeCacheAsync()', () => {
    it('should return cached value without re-calling method before TTL expires', async () => {
      const input = {
        ttlSecondsFromNow: 60,
        method: sinon.stub().resolves(5),
      }
      const cached = timeCacheAsync(input.ttlSecondsFromNow, input.method)
      const first = await cached()
      const second = await cached()
      const actual = {
        first,
        second,
        callCount: input.method.callCount,
      }
      const expected = {
        first: 5,
        second: 5,
        callCount: 1,
      }
      assert.deepEqual(actual, expected)
    })

    it('should re-call method when TTL has expired', async () => {
      const input = {
        ttlSecondsFromNow: -1,
        method: sinon
          .stub()
          .onFirstCall()
          .resolves(5)
          .onSecondCall()
          .resolves(6),
      }
      const cached = timeCacheAsync(input.ttlSecondsFromNow, input.method)
      const first = await cached()
      const second = await cached()
      const actual = {
        first,
        second,
        callCount: input.method.callCount,
      }
      const expected = {
        first: 5,
        second: 6,
        callCount: 2,
      }
      assert.deepEqual(actual, expected)
    })
  })
  describe('#memoizeValue()', () => {
    it('should invoke async method once and return cached value on subsequent calls', async () => {
      const input = sinon.stub().resolves(42)
      const memoized = memoizeValue(input)
      const first = await memoized()
      const second = await memoized()
      const actual = {
        first,
        second,
        callCount: input.callCount,
      }
      const expected = {
        first: 42,
        second: 42,
        callCount: 1,
      }
      assert.deepEqual(actual, expected)
    })
  })
  describe('#requiresInitialization()', () => {
    it('should throw when getInstance() is called before initialize()', () => {
      const input = requiresInitialization(async () => ({ ok: true }))
      const actual = () => input.getInstance()
      const expected = 'Instance not initialized'
      assert.throws(actual, expected)
    })

    it('should return initialized instance and report isInitialized() true after initialize()', async () => {
      const expectedInstance = { ok: true }
      const input = requiresInitialization(async () => expectedInstance)
      const beforeInit = input.isInitialized()
      await input.initialize()
      const actual = {
        beforeInit,
        afterInit: input.isInitialized(),
        instance: input.getInstance(),
      }
      const expected = {
        beforeInit: false,
        afterInit: true,
        instance: expectedInstance,
      }
      assert.deepEqual(actual, expected)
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
