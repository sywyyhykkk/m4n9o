<script setup lang="ts">
import { Crossing, tickMs, type Direction, type Input } from '#shared/crossing-game'
import { playerName, type CrossingRun, type CrossingResult, type CrossingScore } from '#shared/crossing'
import { drawScene, impactPosition } from '~/game/crossing/scene'

useSeoMeta({ title: 'Sunset Crossing — M4N9O', description: 'Hop through sunset traffic and chase a spot on the high score board.' })
const canvas = useTemplateRef('canvas')
const nameInput = useTemplateRef('nameInput')
const phase = ref<'ready' | 'starting' | 'playing' | 'crash' | 'over'>('ready')
const name = ref('')
const player = ref('')
const score = ref(0)
const entries = ref<CrossingScore[]>([])
const classic = ref(false)
const boardStatus = ref<'loading' | 'ready' | 'error'>('loading')
const saveStatus = ref<'idle' | 'saving' | 'saved' | 'error' | 'invalid' | 'full'>('idle')
const practice = ref(false)
const record = ref(false)
const milestone = ref(0)
const locked = computed(() => ['starting', 'playing', 'crash'].includes(phase.value) || saveStatus.value === 'saving')
const statusLabel = computed(() => {
  if (phase.value === 'starting') return 'Starting…'
  if (phase.value === 'playing') return practice.value ? 'Practice · offline' : 'On the road'
  return phase.value === 'ready' ? 'Ready to play' : 'Run complete'
})
const controls = [
  { dir: 'left', label: '←' }, { dir: 'up', label: '↑' },
  { dir: 'down', label: '↓' }, { dir: 'right', label: '→' },
] as const
const keys: Record<string, Direction> = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'up', a: 'left', s: 'down', d: 'right' }
let game = new Crossing(Math.floor(Math.random() * 2 ** 32))
let ctx: CanvasRenderingContext2D | null = null
let frame = 0
let startedAt = 0
let revision = 0
let run: CrossingRun | null = null
let inputs: Input[] = []
let crashTimer: number | undefined
let milestoneTimer: number | undefined
let disposed = false
const nameError = ref('')
const canvasError = ref(false)

async function refresh() {
  const request = ++revision
  boardStatus.value = 'loading'
  try {
    const data = await $fetch<CrossingScore[]>('/api/crossing/scores', {
      query: { season: classic.value ? 'classic' : 'current' },
    })
    if (request === revision) {
      entries.value = data
      boardStatus.value = 'ready'
    }
  }
  catch {
    if (request === revision) boardStatus.value = 'error'
  }
}

async function save() {
  if (!run || saveStatus.value === 'saving') return
  saveStatus.value = 'saving'
  try {
    const data = await $fetch<CrossingResult>('/api/crossing/scores', {
      method: 'POST', body: { run, inputs, end: game.tick }, timeout: 8000,
    })
    record.value = data.record
    if (!classic.value) {
      revision++
      entries.value = data.entries
      boardStatus.value = 'ready'
    }
    saveStatus.value = 'saved'
  }
  catch (error) {
    const status = (error as { statusCode?: number }).statusCode
    if (status === 507) saveStatus.value = 'full'
    else saveStatus.value = status === 400 || status === 409 ? 'invalid' : 'error'
  }
}

async function play() {
  if (locked.value || !ctx) return
  const trimmed = playerName(name.value)
  if (!trimmed) {
    nameError.value = 'Enter a name with 1–20 visible characters.'
    nameInput.value?.focus()
    return
  }
  nameError.value = ''
  name.value = player.value = trimmed
  try { localStorage.setItem('crossing-name', trimmed) }
  catch { /* The run also works without browser storage. */ }
  phase.value = 'starting'
  record.value = false
  saveStatus.value = 'idle'
  try {
    run = await $fetch<CrossingRun>('/api/crossing/start', { method: 'POST', body: { name: trimmed }, timeout: 5000 })
  }
  catch {
    run = null
  }
  if (disposed) return
  practice.value = !run
  game = new Crossing(run?.seed ?? Math.floor(Math.random() * 2 ** 32))
  inputs = []
  score.value = 0
  phase.value = 'playing'
  startedAt = performance.now()
  canvas.value?.focus({ preventScroll: true })
  canvas.value?.scrollIntoView({ block: 'nearest' })
  frame = requestAnimationFrame(animate)
}

function advance() {
  game.advanceTo(Math.floor((performance.now() - startedAt) / tickMs))
  if (score.value !== game.best) {
    score.value = game.best
    if (score.value % 25 === 0) {
      milestone.value = score.value
      window.clearTimeout(milestoneTimer)
      milestoneTimer = window.setTimeout(() => { milestone.value = 0 }, 1200)
    }
  }
}

function move(dir: Direction) {
  if (phase.value !== 'playing') return
  advance()
  if (!game.move(dir)) return
  // Simultaneous corrections replace the buffered direction for this tick.
  if (inputs.at(-1)?.[0] === game.tick) inputs.pop()
  inputs.push([game.tick, dir])
}

function onKey(event: KeyboardEvent) {
  if (phase.value !== 'playing' || event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLInputElement) return
  const dir = keys[event.key.toLowerCase()]
  if (!dir) {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
    return
  }
  event.preventDefault()
  if (!event.repeat) move(dir)
}

function animate() {
  advance()
  if (ctx) drawScene(ctx, game)
  if (!game.alive) {
    phase.value = 'crash'
    milestone.value = 0
    void save()
    crashTimer = window.setTimeout(() => { phase.value = 'over' }, 430)
    return
  }
  frame = requestAnimationFrame(animate)
}

onMounted(() => {
  try { name.value = localStorage.getItem('crossing-name') ?? '' }
  catch { /* Name entry remains available. */ }
  ctx = canvas.value?.getContext('2d') ?? null
  canvasError.value = !ctx
  if (ctx) drawScene(ctx, game)
  void refresh()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('keydown', onKey)
  window.clearTimeout(crashTimer)
  window.clearTimeout(milestoneTimer)
  cancelAnimationFrame(frame)
})
</script>

<template>
  <main class="arcade">
    <div class="wrap">
      <nav><NuxtLink to="/project">← Projects</NuxtLink><span>M4N9O / ARCADE</span></nav>
      <header class="marquee">
        <div><p class="game-type">Road crossing game</p><h1>Sunset <em>Crossing</em></h1></div>
        <div class="sun-stamp" aria-hidden="true"><i /></div>
      </header>

      <div class="arcade-grid">
        <section class="cabinet" aria-label="Game">
          <div class="cab-top">
            <strong><i class="lamp" /> {{ statusLabel }}</strong>
            <span>Score <b>{{ score.toString().padStart(3, '0') }}</b></span>
          </div>
          <div class="glass" :class="{ impact: phase === 'crash' }">
            <canvas ref="canvas" width="480" height="304" tabindex="-1" aria-label="Cross the roads with the arrow keys or the four direction buttons." />
            <span v-if="milestone" class="milestone" role="status">{{ milestone }} lanes!</span>
            <div
              v-if="phase === 'crash' || (phase === 'over' && record)"
              :key="phase"
              class="burst"
              :class="{ confetti: phase === 'over' }"
              :style="phase === 'crash' ? impactPosition(game) : undefined"
              aria-hidden="true"
            >
              <i v-for="n in 16" :key="n" :style="{ '--angle': (n * 22.5) + 'deg', '--distance': (n % 2 ? 60 : 90) + 'px' }" />
            </div>
            <div v-if="phase === 'over' || canvasError" class="result" role="status">
              <template v-if="canvasError">The game needs a browser with Canvas support.</template>
              <template v-else><small>{{ record ? 'New personal best!' : 'Game over' }}</small><b>{{ score }} {{ score === 1 ? 'lane' : 'lanes' }}</b></template>
            </div>
          </div>
          <div class="deck">
            <form @submit.prevent="play">
              <label for="player-name">Player name</label>
              <div class="entry">
                <input id="player-name" ref="nameInput" v-model="name" autocomplete="nickname" placeholder="Your nickname" :disabled="locked" :aria-invalid="!!nameError" @input="nameError = ''">
                <button class="start" :disabled="canvasError || locked">{{ phase === 'over' ? 'Play again' : phase === 'starting' ? 'Starting…' : locked ? 'Playing' : 'Start game' }}</button>
              </div>
              <p v-if="nameError" role="alert">{{ nameError }}</p>
            </form>
            <div class="pad" aria-label="Movement controls">
              <button
                v-for="key in controls"
                :key="key.dir"
                type="button"
                :aria-label="`Move ${key.dir}`"
                :disabled="phase !== 'playing'"
                @pointerdown.left.prevent="move(key.dir)"
                @click="!$event.detail && move(key.dir)"
              >
                {{ key.label }}
              </button>
            </div>
          </div>
        </section>
        <aside class="scores" aria-labelledby="scores-title">
          <div class="sign">
            <div class="checker" aria-hidden="true" />
            <h2 id="scores-title">High scores</h2>
            <p>{{ classic ? 'Classic' : 'Current' }} · Top 10</p>
            <button class="season" type="button" @click="classic = !classic; refresh()">{{ classic ? 'View current scores' : 'View classic scores' }}</button>
          </div>
          <div class="score-body">
            <div class="columns" aria-hidden="true"><span>Player</span><span>Lanes</span></div>
            <p v-if="boardStatus === 'loading'" class="empty">Fetching scores…</p>
            <p v-else-if="boardStatus === 'error'" class="empty">Board unavailable. <button type="button" @click="refresh">Try again</button></p>
            <p v-else-if="!entries.length" class="empty">{{ classic ? 'No classic scores yet.' : 'First one across? Finish a run to put your name here.' }}</p>
            <ol v-else>
              <li v-for="(entry, i) in entries" :key="entry.name" :class="{ mine: entry.name === player }">
                <small>{{ String(i + 1).padStart(2, '0') }}</small><span>{{ entry.name }}</span><b>{{ entry.score }}</b>
              </li>
            </ol>
            <div v-if="phase === 'over'" class="save" aria-live="polite">
              <span v-if="practice">Practice run. Scores are offline.</span>
              <span v-else-if="saveStatus === 'invalid'">This run couldn’t be verified.</span>
              <span v-else-if="saveStatus === 'saving'">Saving score…</span>
              <span v-else-if="saveStatus === 'full'">The board is full. New players can still practice.</span>
              <span v-else-if="saveStatus === 'saved' && !score">Cross at least one lane to save a score.</span>
              <span v-else-if="saveStatus === 'saved'">Current score saved for {{ player }}.</span>
              <template v-else-if="saveStatus === 'error'">Score couldn’t be saved. <button type="button" @click="save">Retry save</button></template>
            </div>
          </div>
        </aside>
      </div>
      <footer><p><b>How to play</b> Tap once per hop with the arrow keys, WASD, or the buttons. Tap just before landing to chain hops. Watch for red highway signals. Your furthest lane counts.</p>
        <a href="https://codepen.io/HunorMarton/pen/JwWLJo" target="_blank" rel="noopener noreferrer">Inspired by Hunor Márton’s Crossy Road ↗</a>
      </footer>
    </div>
  </main>
</template>

<style scoped>
.arcade {
  color-scheme: light; color: #253d3a; min-height: 100dvh; padding: 0 clamp(14px,4vw,64px) 48px;
  background-color: #f6edda;
  background-image: radial-gradient(#e1d6c0 0.7px, transparent 0.8px); background-size: 6px 6px;
}
.wrap { max-width: 1150px; margin: auto; }
nav, .cab-top, .deck, .columns, footer, .marquee { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
nav { min-height: 56px; border-bottom: 1px solid #bcb49d; font-size: 12px; }
nav span, .game-type, .cab-top strong, .sign p, .columns, label { font-weight: 700; letter-spacing: .11em; text-transform: uppercase; }
nav a:hover, footer a:hover { text-decoration: underline; }
.marquee { padding: clamp(20px,4vw,54px) 0 clamp(18px,3vw,38px); }
.game-type { color: #97503c; font-size: 11px; margin: 0 0 7px; }
h1,h2 { font-family: 'Arial Black', 'Avenir Next', system-ui, sans-serif; font-weight: 950; line-height: .98; }
h1 { font-size: clamp(40px,7.5vw,94px); letter-spacing: -.075em; margin: 0; text-shadow: 1px 3px #edc88d; }
h1 em { font-style: italic; color: #ae432f; }
.sun-stamp { width: clamp(56px,9vw,105px); aspect-ratio: 1; position: relative; overflow: hidden; border-radius: 50%; background: linear-gradient(#ffc579, #ed795c 70%); border: 3px solid #32443b; transform: rotate(-8deg); }
.sun-stamp::before { content: ''; position: absolute; inset: 57% -5% 0; background: repeating-linear-gradient(#304c46 0 4px, #f9c780 4px 7px); }
.sun-stamp i { position: absolute; left: 28%; top: 22%; width: 41%; aspect-ratio: 1; border-radius: 50%; background: #fff2c8; }
.arcade-grid { display: grid; grid-template-columns: minmax(0, 2.65fr) minmax(225px, 1fr); align-items: start; gap: clamp(14px,2vw,28px); }
.cabinet, .scores { border: 3px solid #293f3a; border-radius: 15px; box-shadow: 4px 6px #b8ad91; overflow: hidden; }
.cabinet { background: #254843; padding: 0 clamp(8px,1.2vw,16px); }
.cab-top { color: #fff0ca; padding: 9px 5px; font-size: 12px; }
.cab-top strong { display: flex; align-items: center; gap: 8px; font-size: 10px; }
.lamp { width: 8px; height: 8px; background: #fabb68; box-shadow: 0 0 8px #edba7466; border-radius: 50%; }
.cab-top b { color: #ffcf88; font-size: 18px; }
.glass { position: relative; border: 2px solid #132e30; border-radius: 5px; overflow: hidden; background: #ffc592; }
canvas { display: block; width: 100%; height: auto; image-rendering: pixelated; }
canvas:focus { outline: none; }
.season { margin-top: 5px; font-size: 12px; text-decoration: underline; text-underline-offset: 3px; }
.milestone { position: absolute; top: 6%; left: 50%; transform: translateX(-50%); background: #254843; color: #ffdf9b; padding: 5px 14px; border-radius: 6px; font-weight: 800; }
.impact canvas { animation: bump 240ms ease-out; }
.burst { position: absolute; z-index: 1; pointer-events: none; top: 50%; left: 50%; }
.burst i { position: absolute; width: 6px; height: 6px; background: #ffcc71; animation: fly 420ms ease-out both; }
.burst i:nth-child(3n) { background: #f37852; }
.burst i:nth-child(3n + 1) { background: #fff9cf; }
.confetti i { animation-duration: 1100ms; height: 11px; }
.confetti i:nth-child(even) { background: #86e6bc; }
@keyframes bump {
  25% { transform: translateX(-4px); }
  50% { transform: translateX(3px); }
  75% { transform: translateX(-2px); }
}
@keyframes fly {
  from { transform: rotate(var(--angle)) translateY(0); }
  to { transform: rotate(var(--angle)) translateY(var(--distance)); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .impact canvas { animation: none; }
  .burst { display: none; }
}
.result { position: absolute; inset: 0; display: grid; place-content: center; gap: 4px; text-align: center; color: #fff0ca; background: #203632a6; }
.result small { font-weight: 700; letter-spacing: .15em; text-transform: uppercase; }
.result b { font-size: clamp(22px,4vw,48px); }
.deck { padding: 15px 3px 18px; align-items: flex-end; flex-wrap: wrap; }
form { flex: 1 1 205px; }
label { display: block; font-size: 10px; margin-bottom: 5px; color: #e4dec3; }
.entry, .pad { display: flex; gap: 6px; }
.entry input, .start, .pad button { min-height: 42px; border-radius: 5px; border: 1px solid #102f2f; font: inherit; font-size: 13px; }
.entry input { width: 0; flex: 1; padding: 0 9px; color: #263f3a; background: #fff6e0; }
.entry input::placeholder { color: #657165; }
button { cursor: pointer; }
button:disabled { cursor: default; }
.start { padding: 0 13px; background: #ffbf6c; color: #26322b; font-weight: 750; }
.start:enabled:hover { background: #ffd397; }
.pad button { width: 42px; font-size: 19px; background: #c2d7bb; color: #243e38; box-shadow: 0 3px #142d2a; touch-action: manipulation; }
.pad button:enabled:active, .start:enabled:active { transform: translateY(2px); }
.arcade :focus-visible { outline: 3px solid #f28a51; outline-offset: 2px; }
form p { margin: 6px 0 0; font-size: 12px; color: #ffe2ab; }
.scores { background: #fffae9; }
.sign { background: #f6be68; text-align: center; padding: 15px 16px 17px; border-bottom: 3px solid #293f3a; }
.checker { width: 64px; height: 12px; margin: 0 auto 9px; background: repeating-conic-gradient(#35453c 0 25%,transparent 0 50%) 0/12px 12px; }
.sign h2 { font-size: clamp(30px,2.7vw,39px); letter-spacing: -.055em; }
.sign p, .columns { font-size: 10px; }
.sign p { margin: 6px 0 0; }
.score-body { padding: 16px; }
.columns, li { border-bottom: 1px dashed #c5bba2; padding-bottom: 8px; }
.empty, .save { font-size: 13px; line-height: 1.6; margin: 16px 0; }
.save { margin-bottom: 0; }
.score-body button, footer a { text-decoration: underline; text-underline-offset: 3px; }
li { display: grid; grid-template-columns: 2ch 1fr auto; gap: 12px; align-items: baseline; padding: 10px 0; font-size: 14px; }
li span, .save { overflow-wrap: anywhere; }
li small { color: #8e6250; }
li:first-child b, .mine { color: #a43d2a; }
footer { align-items: flex-start; margin-top: 22px; font-size: 12px; line-height: 1.6; }
footer p { max-width: 65ch; }
footer b { display: block; }
footer a { color: #6f5145; }
@media (max-width: 760px) {
  .arcade-grid { grid-template-columns: 1fr; }
  .deck { align-items: flex-end; }
  footer { flex-direction: column; }
}
@media (max-width: 520px) {
  nav { min-height: 42px; }
  .deck { gap: 11px; }
  form { flex-basis: 100%; }
  .pad { width: 100%; }
  .pad button { flex: 1; }
  .marquee { gap: 7px; }
  .sun-stamp { width: 42px; flex-shrink: 0; }
}
</style>
