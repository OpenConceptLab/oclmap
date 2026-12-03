import test from 'node:test'
import assert from 'node:assert/strict'

import { createAILimit } from '../aiLimit.js'

const refusal = (scope, used) => ({error_code: 'example_limit_reached', capability: 'example', scope, used})

test('a run that meets no limit has nothing to tell', () => {
  const limit = createAILimit()
  assert.equal(limit.isStopped(), false)
  assert.equal(limit.getRefusal(), null)
  assert.deepEqual(limit.getRows(), [])
})

test('a refusal scoped to its request skips its row only, and the latest one is told', () => {
  const limit = createAILimit()
  limit.refuse(refusal('request', 10), 11)
  limit.refuse(refusal('request', 25), 4)
  assert.equal(limit.isStopped(), false)
  assert.deepEqual(limit.getRows(), [4, 11])
  assert.equal(limit.getRefusal().used, 25)
})

test('any other refusal stops the step, and the rows it leaves unasked count too', () => {
  for(const scope of ['account', undefined]) {
    const limit = createAILimit()
    limit.refuse(refusal('request', 10), 0)
    limit.refuse(refusal(scope, 30), 2)
    assert.equal(limit.isStopped(), true)
    limit.skip(3)
    limit.skip(10)
    assert.deepEqual(limit.getRows(), [0, 2, 3, 10])
    assert.equal(limit.getRefusal().used, 30)
  }
})

test('each run starts with no limit met, so one that was raised since is asked again', () => {
  createAILimit().refuse(refusal('account', 30), 0)
  assert.equal(createAILimit().isStopped(), false)
})
