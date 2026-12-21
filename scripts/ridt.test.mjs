import assert from 'node:assert/strict'
import test from 'node:test'
import { counts, dailyCounts, frequencies, galleryItems, terms } from '../shared/ridt.ts'

test('RIDT keeps the original rating bands and counts every keyword occurrence', () => {
  const reviews = [10, 20, 30, 40, 50].map(rating => ({ rating, hotel: 'Hotel Flora', date: '2019-01-02', content: 'The room, the ROOM and breakfast.' }))
  assert.deepEqual(counts(reviews), { Total: 5, Negative: 2, Neutral: 1, Positive: 2 })
  assert.deepEqual(frequencies(reviews), [['room', 10], ['breakfast', 5]])
  assert.deepEqual(terms('...'), [])
  assert.equal(counts([]).Total, 0)
})

test('gallery keeps the same 13 photos when review counts change', () => {
  const hotels = Array.from({ length: 13 }, (_, i) => 'Hotel ' + i)
  const gallery = galleryItems(hotels, [])
  assert.equal(new Set(gallery.map(h => h.photo)).size, 13)
  const next = galleryItems(hotels, [{ hotel: hotels[0] }, { hotel: hotels[0] }])
  assert.deepEqual(next.at(-1), { ...gallery[0], count: 2 })
})

test('sparklines include quiet days in the last ten calendar days', () => {
  const series = dailyCounts([{ date: '2019-12-01', rating: 10 }, { date: '2020-01-01', rating: 50 }])
  assert.equal(series.recent.length, 10)
  assert.equal(series.recent[8].Total, 0)
  assert.equal(series.recent[9].Positive, 1)
  assert.equal(series.values[0].Negative, 1)
})
