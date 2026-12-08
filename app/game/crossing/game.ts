export type Direction = 'up' | 'down' | 'left' | 'right'
export const edge = 4
const deltas = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] } as const

// Each row can be regenerated independently when the player turns back.
function noise(seed: number, row: number, salt: number) {
  let n = seed ^ Math.imul(row, 0x45d9f3b) ^ Math.imul(salt, 0x27d4eb2d)
  n = Math.imul(n ^ n >>> 16, 0x45d9f3b)
  return ((n ^ n >>> 16) >>> 0) / 4294967296
}

export function lane(seed: number, row: number) {
  const sample = (salt: number) => noise(seed, row, salt)
  const grass = row <= 0 || row % 4 === 0 || (row > 2 && sample(1) < 0.2)
  const truck = sample(2) > 0.62
  return {
    grass, truck, length: truck ? 2.05 : 1.35,
    tree: row === 0 ? -3 : Math.floor(sample(3) * 9) - edge,
    speed: (row % 2 ? 1 : -1) * (0.95 + sample(4) * 1.05 + Math.min(1, Math.max(0, row) / 75)),
    offset: sample(5) * 6,
    spacing: 4.6 + sample(6) * 2,
    color: Math.floor(sample(7) * 4),
  }
}
export type Lane = ReturnType<typeof lane>
export function vehicles(road: Lane, time: number) {
  const offset = ((road.offset + time * road.speed) % road.spacing + road.spacing) % road.spacing
  return [-3, -2, -1, 0, 1, 2, 3].map(i => i * road.spacing + offset)
}

export class Crossing {
  seed = Math.floor(Math.random() * 2147483647)
  x = 0
  row = 0
  best = 0
  time = 0
  camera = 0
  alive = true
  facing = 1
  hop: { x: number, row: number, dx: number, dr: number, progress: number } | null = null

  move(direction: Direction) {
    if (this.hop || !this.alive) return
    const [dx, dr] = deltas[direction]
    const row = this.row + dr
    const x = this.x + dx
    const target = lane(this.seed, row)
    if (Math.abs(x) > edge || row < 0 || (target.grass && target.tree === x)) return
    if (dx) this.facing = dx
    this.hop = { x: this.x, row: this.row, dx, dr, progress: 0 }
  }

  tick(dt: number) {
    if (!this.alive) return
    this.time += dt
    if (this.hop) {
      const h = this.hop
      h.progress = Math.min(1, h.progress + dt / 0.16)
      this.x = h.x + h.dx * h.progress
      this.row = h.row + h.dr * h.progress
      if (h.progress === 1) {
        this.best = Math.max(this.best, this.row)
        this.hop = null
      }
    }
    this.camera += (this.row - this.camera) * (1 - Math.exp(-dt * 8))
    const road = lane(this.seed, Math.round(this.row))
    if (!road.grass && vehicles(road, this.time).some(x => Math.abs(x - this.x) < road.length / 2 + 0.18))
      this.alive = false
  }
}
