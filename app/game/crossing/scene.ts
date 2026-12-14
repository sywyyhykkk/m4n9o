import { carPosition, edge, type Crossing, type Road } from '#shared/crossing-game'

type Point = [number, number]
const paints = [
  ['#e95848', '#ff997c'], ['#38adac', '#81e0ca'],
  ['#eba636', '#ffda75'], ['#8e70bc', '#d8b3df'],
] as const
const logicalWidth = 480
const logicalHeight = 304

function project(x: number, depth: number, height = 0): Point {
  return [240 + x * 39 + depth * 6, 225 - depth * 24 + x * 3 - height]
}

export function impactPosition(game: Crossing) {
  const [x, y] = project(game.x, game.row - game.camera, 11)
  return { left: `${x / logicalWidth * 100}%`, top: `${y / logicalHeight * 100}%` }
}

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
  const night = Math.min(1, Math.max(0, (game.best - 12) / 98))
  const sky = ctx.createLinearGradient(0, 0, 0, 80)
  sky.addColorStop(0, '#f99579')
  sky.addColorStop(1, '#ffe6a2')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, logicalWidth, logicalHeight)
  ctx.fillStyle = '#ffebac'
  ctx.beginPath()
  ctx.arc(362, 39 + night * 56, 29, 0, Math.PI * 2)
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

  ctx.globalAlpha = night
  const dusk = ctx.createLinearGradient(0, 0, 0, 76)
  dusk.addColorStop(0, '#162148')
  dusk.addColorStop(1, '#975a88')
  ctx.fillStyle = dusk
  ctx.fillRect(0, 0, 480, 72)
  for (let i = 0; i < 46; i++) rect(i * 137 % 480, i * i * 17 % 48, 1, 1, '#ffefc8')
  ctx.beginPath()
  ctx.arc(115, 22, 12, 0, Math.PI * 2)
  ctx.fillStyle = '#fff5c7'
  ctx.fill()
  for (let i = 0; i < 38; i++) {
    const h = 6 + (i * 17 % 29)
    rect(i * 13 - 4, 80 - h, 12, h, '#343653')
    for (let j = 0; j < h - 5; j += 6) rect(i * 13, 83 - h + j, 3, 2, '#ffce7c')
  }
  ctx.globalAlpha = 1

  function point(x: number, row: number, z = 0): Point {
    return project(x, row - game.camera, z)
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
  function vehicle(x: number, r: number, road: Road, car: Road['cars'][number]) {
    const [body, roof] = paints[car.color]!
    const truck = car.kind === 'truck'
    const dir = Math.sign(road.speed)
    ground(x - car.length / 2 + 0.12, r - 0.47, car.length, 0.67, '#48485b')
    box(x, r, car.length, 0.63, 3, 7, roof, body, '#925f66')
    if (car.kind === 'bus') {
      box(x, r, 2.35, 0.65, 10, 10, roof, '#2d485e', '#58798b')
      box(x, r, 2.38, 0.67, 20, 3, roof, body, body)
      for (let i = -2; i <= 2; i++) {
        const [px, py] = point(x + i * 0.4, r - 0.33, 20)
        rect(px, py, 2, 10, body)
      }
    }
    else if (car.kind === 'racer') {
      box(x, r, 0.56, 0.52, 10, 4, '#80ccd3', '#26475a', '#335567')
      box(x - dir * 0.5, r, 0.1, 0.69, 10, 3, '#fff8d5', body, body)
    }
    else {
      const cab = x + dir * (truck ? 0.65 : -0.04)
      box(cab, r + 0.02, truck ? 0.52 : 0.75, 0.53, 10, 7, roof, '#37546a', '#58798b')
      box(cab, r + 0.02, truck ? 0.55 : 0.8, 0.57, 17, 2, roof, body, body)
      if (truck) {
        box(x - dir * 0.32, r, 1.23, 0.68, 9, 16, '#ffe2ab', '#dbba94', '#b88977')
        const [px, py] = point(x - dir * 0.32, r - 0.34, 18)
        rect(px - 13, py, 24, 3, body)
      }
    }
    for (const side of [-1, 1]) {
      const [px, py] = point(x + side * car.length * 0.31, r - 0.33)
      rect(px - 3, py - 6, 7, 7, '#343748')
      rect(px - 1, py - 4, 3, 3, '#9ea0a6')
      const [lx, ly] = point(x + side * (car.length / 2 - 0.08), r - 0.32, 8)
      rect(lx - 1, ly, 3, 2, side === dir ? '#fff1ac' : '#df504f')
      if (side === dir && night > 0) {
        ctx.globalAlpha = night * 0.43
        shape([[lx, ly], [lx + dir * 28, ly - 3], [lx + dir * 28, ly + 8]], '#fff6bd')
        ctx.globalAlpha = 1
      }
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
    const road = game.lane(r)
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
  ctx.globalAlpha = night * 0.53
  rect(0, 72, 480, 232, '#182549')
  ctx.globalAlpha = 1
  for (let r = start + 10; r >= start - 5; r--) {
    const road = game.lane(r)
    if (road.grass) {
      for (const { x, kind } of road.obstacles) {
        if (kind === 'tree') tree(x, r)
        else if (kind === 'rock') {
          box(x, r, 0.67, 0.58, 0, 7, '#ccc3b5', '#918b91', '#756e81')
          box(x + 0.04, r, 0.43, 0.42, 7, 5, '#e0d8c3', '#aca3a2', '#8c8792')
        }
        else {
          box(x, r, 0.75, 0.55, 0, 9, '#79b46c', '#437955', '#356959')
          box(x - 0.09, r, 0.43, 0.38, 9, 5, '#b3cf78', '#59995d', '#41805c')
          const [px, py] = point(x, r - 0.3, 7)
          rect(px, py, 3, 3, '#f6927b')
        }
      }
      tree(5.4, r + 0.12)
      tree(-5.65, r)
      if (r % 2 === 0) {
        const [x, y] = point(r % 4 ? -4.85 : 4.85, r)
        rect(x, y - 30, 2, 30, '#3c4951')
        rect(x - 3, y - 33, 8, 5, '#f5d88c')
        ctx.globalAlpha = night * 0.38
        shape([[x - 3, y - 28], [x + 5, y - 28], [x + 17, y], [x - 16, y]], '#ffe593')
        ctx.globalAlpha = 1
      }
    }
    else {
      for (const car of road.cars) vehicle(carPosition(road, car, game.time), r, road, car)
    }
    if (Math.round(game.row) === r) chicken()
  }
  // Draw warning signs last so passing traffic never covers the cue.
  for (let r = start + 8; r >= start - 2; r--) {
    const road = game.lane(r)
    if (road.grass || !road.highway) continue
    const side = -Math.sign(road.speed)
    const [x, y] = point(side * 4.85, r)
    const warning = road.cars.some(car => {
      const distance = side * carPosition(road, car, game.time) - car.length / 2 - edge
      return distance > 0 && distance < Math.abs(road.speed)
    })
    rect(x - 8, y - 7, 17, 12, '#312d42')
    for (const offset of [-4, 2]) {
      const tip = x + offset - side * 2
      shape([[tip + side * 4, y - 5], [tip, y - 1], [tip + side * 4, y + 3]], warning ? '#ff684e' : '#ffc779')
    }
  }
  ctx.restore()
}
