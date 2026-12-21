import assert from 'node:assert/strict'
import test from 'node:test'
import { counts, frequencies, terms } from '../shared/ridt.ts'

test('RIDT keeps the original rating bands and counts every keyword occurrence', () => {
  const reviews = [10, 20, 30, 40, 50].map(rating => ({ rating, hotel: 'Hotel Flora', date: '2019-01-02', content: 'The room, the ROOM and breakfast.' }))
  assert.deepEqual(counts(reviews), { Total: 5, Negative: 2, Neutral: 1, Positive: 2 })
  assert.deepEqual(frequencies(reviews), [['room', 10], ['breakfast', 5]])
  assert.deepEqual(terms('...'), [])
  assert.equal(counts([]).Total, 0)
})
