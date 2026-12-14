export const directions = ['up', 'down', 'left', 'right'] as const
export type Direction = typeof directions[number]
export type Input = [tick: number, direction: Direction]
export const edge = 4
export const tickMs = 10
const hopTicks = 16
const bufferTicks = 6
const deltas = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] } as const

type Obstacle = { x: number, kind: 'tree' | 'rock' | 'bush' }
type Vehicle = { kind: 'car' | 'truck' | 'bus' | 'racer', length: number, color: number, offset: number }
export type Road = { grass: false, speed: number, highway: boolean, cars: Vehicle[], period: number }
type Lane = Road | { grass: true, obstacles: Obstacle[] }

// Map generation never consumes randomness from rendering or input.
function randomSource(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let n = Math.imul(state ^ state >>> 15, 1 | state)
    n ^= n + Math.imul(n ^ n >>> 7, n | 61)
    return ((n ^ n >>> 14) >>> 0) / 4294967296
  }
}

const stages = [
  // Distance, minimum and maximum road widths, speed multiplier.
  [0, 1, 2, 1], [15, 1, 2, 1], [35, 1, 3, 1.15],
  [65, 2, 4, 1.35], [100, 2, 5, 1.6], [150, 3, 6, 1.85], [220, 3, 6, 2.1],
] as const

export function difficulty(row: number) {
  const index = stages.findIndex(([end]) => end >= row)
  const [end, min, max, speed] = stages[index < 0 ? stages.length - 1 : index]!
  const [start, , , previous] = stages[Math.max(0, index - 1)]!
  const progress = index <= 0 ? 1 : (row - start) / (end - start)
  return { min, max, speed: previous + (speed - previous) * progress }
}

function makeRoad(row: number, random: () => number): Road {
  const highway = row > 65 && random() < Math.min(0.32, (row - 65) / 300)
  const direction = random() < 0.5 ? -1 : 1
  const speed = direction * difficulty(row).speed * (highway ? 2.25 : 1.1 + random() * 0.8)
  const density = Math.min(1, row / 160)
  const cars: Vehicle[] = []
  let period = 0
  for (let i = 0; i < 5; i++) {
    const roll = random()
    const kind = highway ? 'racer' : roll < 0.17 ? 'bus' : roll < 0.42 ? 'truck' : 'car'
    const length = { car: 1.35, truck: 2.05, bus: 2.4, racer: 1.18 }[kind]
    cars.push({ kind, length, color: Math.floor(random() * 4), offset: period + length / 2 })
    // Every convoy has a longer opening, including on express lanes.
    period += length + (i === 4 ? 4.5 : 1.8 + (1 - density) * 1.3) + random() * 2.6
  }
  const phase = random() * period
  for (const car of cars) car.offset += phase
  return { grass: false, cars, period, highway, speed }
}

export function carPosition(road: Road, car: Vehicle, time: number) {
  const x = car.offset + road.speed * time
  return x - Math.round(x / road.period) * road.period
}

export class Crossing {
  private random: () => number
  private lanes: Lane[] = [{ grass: true, obstacles: [{ x: -3, kind: 'tree' }] }]
  private buffered: Direction | null = null
  tick = 0
  x = 0
  row = 0
  best = 0
  camera = 0
  alive = true
  facing = 1
  hop: { x: number, row: number, dx: number, dr: number, start: number, progress: number } | null = null

  constructor(seed: number) {
    this.random = randomSource(seed)
  }

  get time() {
    return this.tick * tickMs / 1000
  }

  lane(row: number): Lane {
    if (row < 0) return { grass: true, obstacles: [] }
    while (this.lanes.length <= row) this.addBlock()
    return this.lanes[row]!
  }

  private addBlock() {
    const random = this.random
    const start = this.lanes.length
    const { min, max } = difficulty(start)
    const relief = start > 35 && random() < 0.12
    const width = relief ? 1 : min + Math.floor(random() * (max - min + 1))
    for (let i = 0; i < width; i++) this.lanes.push(makeRoad(start + i, random))

    // Both sides of each median share open columns. A clear middle row
    // on wider rest stops allows players to change their route safely.
    const depth = relief ? 3 : random() < 0.32 ? 2 : 1
    const columns = Array.from({ length: 2 * edge + 1 }, (_, i) => i - edge)
    const count = 1 + Math.floor(random() * (start < 16 ? 2 : 3))
    const blocked = Array.from({ length: count }, () => columns.splice(Math.floor(random() * columns.length), 1)[0]!)
    const kinds = ['tree', 'rock', 'bush'] as const
    for (let i = 0; i < depth; i++) {
      const obstacles = depth === 3 && i === 1 ? [] : blocked.map(x => ({
        x, kind: kinds[Math.floor(random() * kinds.length)]!,
      }))
      this.lanes.push({ grass: true, obstacles })
    }
  }

  move(direction: Direction) {
    if (!this.alive) return false
    if (this.hop) {
      if (this.tick - this.hop.start < hopTicks - bufferTicks) return false
      this.buffered = direction
      return true
    }
    const [dx, dr] = deltas[direction]
    const row = this.row + dr
    const x = this.x + dx
    if (Math.abs(x) > edge || row < 0) return false
    const target = this.lane(row)
    if (target.grass && target.obstacles.some(item => item.x === x)) return false
    if (dx) this.facing = dx
    this.hop = { x: this.x, row: this.row, dx, dr, start: this.tick, progress: 0 }
    return true
  }

  // The browser and verifier visit identical collision samples, even on slow frames.
  advanceTo(target: number) {
    while (this.alive && this.tick < target) {
      const current = this.lane(Math.round(this.row))
      if (!this.hop && current.grass && target - this.tick > 100) {
        this.camera = this.row
        this.tick = target
        break
      }
      this.tick++
      const hop = this.hop
      if (hop) {
        hop.progress = (this.tick - hop.start) / hopTicks
        this.x = hop.x + hop.dx * hop.progress
        this.row = hop.row + hop.dr * hop.progress
      }
      this.camera += (this.row - this.camera) * 0.077
      const road = this.lane(Math.round(this.row))
      if (!road.grass && road.cars.some(car => Math.abs(carPosition(road, car, this.time) - this.x) < car.length / 2 + 0.18)) {
        this.alive = false
        break
      }
      if (hop?.progress === 1) {
        this.best = Math.max(this.best, this.row)
        this.hop = null
        if (this.buffered) this.move(this.buffered)
        this.buffered = null
      }
    }
  }
}

export function replay(seed: number, inputs: unknown, end: number) {
  if (!Array.isArray(inputs) || !Number.isSafeInteger(end) || end < 1 || inputs.length > end) return null
  const game = new Crossing(seed)
  let last = -1
  for (const input of inputs) {
    if (!Array.isArray(input) || input.length !== 2) return null
    const [tick, direction] = input
    if (!Number.isSafeInteger(tick) || tick <= last || tick >= end || !directions.includes(direction)) return null
    game.advanceTo(tick)
    if (!game.move(direction)) return null
    last = tick
  }
  game.advanceTo(end)
  return !game.alive && game.tick === end ? game.best : null
}
