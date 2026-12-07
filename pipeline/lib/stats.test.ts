import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lift, wilson } from './stats.ts'

test('wilson interval contains the observed rate', () => {
  const [l, u] = wilson(7, 10)
  assert.ok(l < 0.7 && u > 0.7)
  assert.ok(l > 0.3 && u < 0.95)
})

test('small samples are not significant', () => {
  assert.equal(lift(3, 3, 1, 3).significant, false)
})

test('large clear gap is significant', () => {
  const r = lift(28, 30, 10, 30)
  assert.equal(r.significant, true)
  assert.ok(r.low > 0)
})

test('no difference is not significant', () => {
  const r = lift(15, 30, 15, 30)
  assert.equal(r.lift, 0)
  assert.equal(r.significant, false)
})
