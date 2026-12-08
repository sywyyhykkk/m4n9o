import { edge, lane, vehicles, type Crossing, type Lane } from './game'

type Point = [number, number]
const paints = [
  ['#e95848', '#ff997c'], ['#38adac', '#81e0ca'],
  ['#eba636', '#ffda75'], ['#8e70bc', '#d8b3df'],
] as const
const logicalWidth = 480
const logicalHeight = 304

export function drawScene(ctx: CanvasRenderingContext2D, game: Crossing) {
  // Draw at a small, fixed resolution so the edges stay crisp at cabinet scale.
  ctx.save()
  ctx.imageSmoothingEnabled = false
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h))
  }
  function shape(points: Point[], color: string) {
    ctx.beginPath()
    points.forEach(([x, y], i) => i ? ctx.lineTo(Math.round(x), Math.round(y)) : ctx.moveTo(Math.round(x), Math.round(y)))
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  const sky = ctx.createLinearGradient(0, 0, 0, 80)
  sky.addColorStop(0, '#f99579')
  sky.addColorStop(1, '#ffe6a2')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, logicalWidth, logicalHeight)
  ctx.fillStyle = '#ffebac'
  ctx.beginPath()
  ctx.arc(362, 39, 29, 0, Math.PI * 2)
  ctx.fill()
  for (const [x, y, w] of [[55, 26, 47], [172, 18, 28], [276, 39, 31], [423, 21, 32]] as const) {
    rect(x, y, w, 3, '#ffdcc0')
    rect(x + 8, y - 3, w / 2, 3, '#ffdcc0')
  }
  shape([[0, 59], [51, 34], [71, 47], [111, 23], [160, 54], [199, 35], [249, 60], [302, 32], [346, 56], [400, 33], [452, 56], [480, 41], [480, 80], [0, 80]], '#bf8294')
  for (let i = 0; i < 38; i++) {
    const x = i * 13 - 4
    const h = 6 + (i * 17 % 29)
    rect(x, 80 - h, 11, h, '#886980')
    if (i % 3 === 0) rect(x + 3, 76 - h, 4, 5, '#886980')
    for (let j = 0; j < h - 5; j += 6) rect(x + 3, 83 - h + j, 2, 2, '#e3ad93')
  }

  function point(x: number, row: number, z = 0): Point {
    const depth = row - game.camera
    return [240 + x * 39 + depth * 6, 225 - depth * 24 + x * 3 - z]
  }
  function ground(x: number, r: number, w: number, d: number, color: string) {
    shape([point(x, r), point(x + w, r), point(x + w, r + d), point(x, r + d)], color)
  }
  function box(x: number, r: number, w: number, d: number, base: number, h: number, top: string, front: string, side: string) {
    const left = x - w / 2, right = x + w / 2, near = r - d / 2, far = r + d / 2
    const a = point(left, near, base + h), b = point(right, near, base + h)
    const c = point(right, far, base + h), e = point(left, far, base + h)
    shape([a, b, point(right, near, base), point(left, near, base)], front)
    shape([b, c, point(right, far, base), point(right, near, base)], side)
    shape([a, b, c, e], top)
  }
  function tree(x: number, r: number) {
    ground(x - 0.25, r - 0.4, 0.95, 0.45, '#588a69')
    box(x, r, 0.2, 0.2, 0, 13, '#ad7654', '#8e5646', '#724642')
    box(x, r, 0.78, 0.65, 10, 16, '#6ebc83', '#3c8e73', '#297769')
    box(x - 0.05, r, 0.55, 0.49, 26, 8, '#99d18b', '#54a57b', '#398b70')
    const [px, py] = point(x - 0.22, r - 0.33, 19)
    rect(px, py, 3, 3, '#efb15b')
  }
  function vehicle(x: number, r: number, road: Lane) {
    const [body, roof] = paints[road.color]!
    const dir = Math.sign(road.speed)
    ground(x - road.length / 2 + 0.12, r - 0.47, road.length, 0.67, '#48485b')
    box(x, r, road.length, 0.63, 3, 7, roof, body, '#925f66')
    const cab = x + dir * (road.truck ? 0.65 : -0.04)
    box(cab, r + 0.02, road.truck ? 0.52 : 0.75, 0.53, 10, 7, roof, '#37546a', '#58798b')
    box(cab, r + 0.02, road.truck ? 0.55 : 0.8, 0.57, 17, 2, roof, body, body)
    if (road.truck) {
      box(x - dir * 0.32, r, 1.23, 0.68, 9, 16, '#ffe2ab', '#dbba94', '#b88977')
      const [px, py] = point(x - dir * 0.32, r - 0.34, 18)
      rect(px - 13, py, 24, 3, body)
    }
    for (const side of [-1, 1]) {
      const [px, py] = point(x + side * road.length * 0.31, r - 0.33)
      rect(px - 3, py - 6, 7, 7, '#343748')
      rect(px - 1, py - 4, 3, 3, '#9ea0a6')
      const [lx, ly] = point(x + side * (road.length / 2 - 0.08), r - 0.32, 8)
      rect(lx - 1, ly, 3, 2, side === dir ? '#fff1ac' : '#df504f')
    }
  }
  function chicken() {
    const { x, row, facing } = game
    const lift = game.hop ? Math.sin(Math.PI * game.hop.progress) * 12 : 0
    ground(x - 0.30, row - 0.25, 0.68, 0.48, '#526957')
    for (const dx of [-0.14, 0.14]) box(x + dx, row, 0.13, 0.34, lift, 3, '#ffcd65', '#e18a43', '#c06d39')
    box(x, row, 0.54, 0.47, lift + 3, 10, '#fff4d2', '#f9ddad', '#d7b999')
    box(x + facing * 0.13, row + 0.01, 0.39, 0.42, lift + 10, 12, '#fff9dc', '#fff0c5', '#e7c69f')
    box(x + facing * 0.1, row + 0.02, 0.17, 0.20, lift + 22, 5, '#ff8063', '#ea514d', '#c94346')
    const [px, py] = point(x + facing * 0.23, row - 0.21, lift + 18)
    rect(px - 1, py, 3, 3, '#33334a')
    box(x + facing * 0.37, row - 0.08, 0.14, 0.20, lift + 12, 3, '#ffcd65', '#f19b4a', '#ce7449')
    box(x - facing * 0.28, row + 0.04, 0.16, 0.31, lift + 9, 6, '#fff8d8', '#eac9a2', '#cda98d')
  }

  ctx.beginPath()
  ctx.rect(0, 72, logicalWidth, logicalHeight - 72)
  ctx.clip()
  const start = Math.floor(game.camera)
  for (let r = start + 10; r >= start - 5; r--) {
    const road = lane(game.seed, r)
    ground(-12, r - 0.51, 24, 1.03, road.grass ? (r % 2 ? '#98c785' : '#a5d18e') : (r % 2 ? '#646478' : '#6d6b7c'))
    if (road.grass) {
      ground(-12, r - 0.52, 24, 0.14, '#709677')
      for (let x = -10; x <= 10; x++) {
        const [px, py] = point(x + Math.sin(x * 7 + r) * 0.24, r + 0.18)
        rect(px, py, 2, 3, '#7bb57c')
        if ((x + r) % 3 === 0) rect(px + 2, py - 2, 3, 3, '#ffe59d')
      }
    }
    else {
      for (let x = -12; x < 12; x += 1.5) ground(x, r + 0.44, 0.7, 0.065, '#dfbb93')
    }
    for (const side of [-1, 1]) ground(side < 0 ? -12 : edge + 0.5, r - 0.51, 7.5, 1.03, road.grass ? '#81b385' : '#aa8d89')
  }
  for (let r = start + 10; r >= start - 5; r--) {
    const road = lane(game.seed, r)
    if (road.grass) {
      tree(road.tree, r)
      tree(5.4, r + 0.12)
      tree(-5.65, r)
    }
    else {
      for (const x of vehicles(road, game.time)) vehicle(x, r, road)
    }
    if (Math.round(game.row) === r) chicken()
  }
  ctx.restore()
}
