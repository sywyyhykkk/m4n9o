import assert from 'node:assert/strict'
import test from 'node:test'
import { Crossing, difficulty, edge, replay } from '../shared/crossing-game.ts'

test('one 60 ms buffer, latest direction wins, no automatic third hop', () => {
  const game = new Crossing(43)
  assert.ok(game.move('right'))
  game.advanceTo(9)
  assert.equal(game.move('right'), false)
  game.advanceTo(10)
  assert.ok(game.move('right'))
  game.advanceTo(15)
  assert.ok(game.move('left'))
  game.advanceTo(16)
  assert.equal(game.x, 1)
  assert.equal(game.hop.dx, -1)
  game.advanceTo(60)
  assert.equal(game.x, 0)
  assert.equal(game.hop, null)
  assert.equal(game.best, 0)
})

test('rendering ahead leaves the replay unchanged and only a fatal run settles', () => {
  for (let seed = 0; seed < 100; seed++) {
    const game = new Crossing(seed)
    game.lane(100)
    const inputs = [[0, 'right'], [10, 'left'], [26, 'up']]
    for (const [tick, dir] of inputs) {
      game.advanceTo(tick)
      assert.ok(game.move(dir))
    }
    for (let tick = 27; tick <= 1200 && game.alive; tick += 3) game.advanceTo(tick)
    assert.equal(game.alive, false)
    assert.equal(replay(seed, inputs, game.tick), game.best)
    assert.equal(replay(seed, inputs, game.tick - 1), null)
    assert.equal(replay(seed, inputs, game.tick + 1), null)
    assert.equal(replay(seed, [...inputs, [game.tick, 'up']], game.tick + 1), null)
  }
})

test('reject impossible replays and blocked hops', () => {
  for (const inputs of [[[0, 'down']], [[1, 'fly']], [[-1, 'up']], [[0, 'up'], [1, 'left']], [[0, 'right'], [0, 'up']]])
    assert.equal(replay(1, inputs, 300), null)
  const game = new Crossing(2)
  for (let i = 0; i < 2; i++) {
    game.move('left')
    game.advanceTo(game.tick + 16)
  }
  assert.equal(game.move('left'), false)
  assert.equal(game.move('down'), false)
})

test('difficulty ramps up, vehicles have gaps and each median has a path through it', () => {
  assert.deepEqual([15, 35, 65, 100, 150, 220, 500].map(row => difficulty(row).speed), [1, 1.15, 1.35, 1.6, 1.85, 2.1, 2.1])
  const kinds = new Set()
  const widths = new Set()
  for (let seed = 0; seed < 50; seed++) {
    const game = new Crossing(seed)
    let blocked = new Set()
    let width = 0
    for (let r = 1; r <= 300; r++) {
      const road = game.lane(r)
      if (road.grass) {
        if (width) widths.add(width)
        width = 0
        for (const obstacle of road.obstacles) blocked.add(obstacle.x)
        assert.ok(blocked.size < 2 * edge + 1)
        continue
      }
      blocked = new Set()
      assert.ok(++width <= difficulty(r).max)
      for (const [i, car] of road.cars.entries()) {
        kinds.add(car.kind)
        const next = road.cars[(i + 1) % road.cars.length]
        const gap = (next.offset - car.offset + road.period) % road.period - (car.length + next.length) / 2
        assert.ok(gap > 1.79)
      }
    }
  }
  assert.deepEqual(kinds, new Set(['car', 'truck', 'bus', 'racer']))
  assert.deepEqual(widths, new Set([1, 2, 3, 4, 5, 6]))
})

test('crossing quotas bound each client and the entire minute, then reset', async () => {
  const { crossingQuota } = await import('../server/utils/crossing-quota.ts')
  const quota = crossingQuota()
  for (let i = 0; i < 30; i++) assert.equal(quota('client', 0), 0)
  assert.equal(quota('client', 1100), 59)
  for (let i = 0; i < 270; i++) assert.equal(quota(String(i), 1200), 0)
  assert.equal(quota('new client', 59999), 1)
  assert.equal(quota('client', 60000), 0)
})
