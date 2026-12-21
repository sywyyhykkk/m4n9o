<script setup lang="ts">
import { counts, frequencies, moods, sentiment, terms } from '#shared/ridt'
import type { Mood, Review } from '#shared/ridt'

const props = defineProps<{
  hotels: string[]
  reviews: Review[]
  member: boolean
  busy: boolean
  submit: (payload: Record<string, unknown>) => Promise<boolean>
}>()
const tabs = ['Overview', 'Word cloud', 'Heatmap', 'Reviews'] as const
const tab = ref<typeof tabs[number]>('Overview')
const hotel = ref('')
const period = ref('')
const source = ref('')
const mood = ref<Mood | 'Total'>('Total')
const day = ref('')
const word = ref('')
const limit = ref(12)
const focus = ref('')
const content = ref('')
const target = ref(props.hotels[0])
const notice = ref('')
const colors = { Total: '#225c54', Positive: '#288660', Neutral: '#c48124', Negative: '#c85d48' }
const all = computed(() => props.reviews.filter(r => !source.value || (source.value === 'sample' ? r.sample : !r.sample)))
const months = computed(() => [...new Set(props.reviews.map(r => r.date.slice(0, 7)))].sort())
const periods = computed(() => period.value ? [period.value] : months.value)
const filtered = computed(() => all.value.filter(r => (!hotel.value || hotel.value === r.hotel) && r.date.startsWith(period.value)))
const totals = computed(() => counts(filtered.value))
const words = computed(() => frequencies(filtered.value))
const cloud = computed(() => words.value.slice(0, 50).sort(([a], [b]) => a.localeCompare(b)))
const comparison = computed(() => (hotel.value ? [hotel.value] : props.hotels).map((name) => {
  const reviews = filtered.value.filter(r => r.hotel === name)
  return { name, ...counts(reviews), cells: periods.value.map((month) => {
    const group = reviews.filter(r => r.date.startsWith(month))
    const avg = group.length ? group.reduce((sum, r) => sum + r.rating, 0) / group.length / 10 : 0
    return { month, avg, total: group.length }
  }) }
}).sort((a, b) => b.Total - a.Total))
const trend = computed(() => {
  const labels = period.value
    ? [...new Set(filtered.value.map(r => r.date))].sort()
    : months.value
  return labels.map(date => ({ date, ...counts(filtered.value.filter(r => r.date.startsWith(date))) }))
})
const max = computed(() => Math.max(4, Math.ceil(Math.max(...trend.value.map(t => t.Total)) / 4) * 4))
const rows = computed(() => filtered.value.filter(r =>
  (!day.value || r.date === day.value)
  && (mood.value === 'Total' || sentiment(r) === mood.value)
  && (!word.value || terms(r.content).includes(word.value.toLowerCase().trim())),
))
const selected = computed(() => trend.value.find(t => t.date === focus.value))
const monthFormat = new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit', timeZone: 'UTC' })
function label(value: string) {
  return value.length === 7 ? monthFormat.format(new Date(value + '-01')) : value.slice(-2)
}
function points(key: Mood | 'Total', width: number, height: number, ceiling: number) {
  return trend.value.map((item, i, items) => {
    const x = items.length === 1 ? width / 2 : width * i / (items.length - 1)
    return `${x},${height * (1 - item[key] / ceiling)}`
  }).join(' ')
}
function openReviews(name = hotel.value, month = period.value, term = '', category: Mood | 'Total' = 'Total') {
  hotel.value = name
  period.value = month.slice(0, 7)
  day.value = month.length === 10 ? month : ''
  word.value = term
  mood.value = category
  tab.value = 'Reviews'
}
function reset() {
  hotel.value = period.value = source.value = word.value = day.value = ''
  mood.value = 'Total'
}
watch([hotel, period, source, word, mood, tab], () => {
  limit.value = 12
  focus.value = notice.value = ''
})
watch(tab, (value) => {
  if (value !== 'Reviews') {
    day.value = word.value = ''
    mood.value = 'Total'
  }
})
watch(hotel, (name) => { if (name) target.value = name })
async function add() {
  if (await props.submit({ action: 'review', content: content.value, hotel: target.value, preview: !props.member })) {
    content.value = ''
    reset()
    hotel.value = target.value ?? ''
    await nextTick()
    notice.value = props.member ? 'Review saved.' : 'Added to this preview. Reload to clear it.'
  }
}
</script>

<template>
  <div class="spread bar">
    <nav aria-label="Dashboard">
      <button v-for="item in tabs" :key="item" :aria-pressed="tab === item" @click="tab = item">{{ item }}</button>
    </nav>
    <div class="filters">
      <select v-if="member" v-model="source" aria-label="Data source">
        <option value="">All sources</option><option value="sample">Simulated</option><option value="member">Members</option>
      </select>
      <select v-model="hotel" aria-label="Hotel">
        <option value="">All hotels</option>
        <option v-for="name in props.hotels" :key="name">{{ name }}</option>
      </select>
      <select v-model="period" aria-label="Month" @change="day = ''">
        <option value="">All months</option>
        <option v-for="m in months" :key="m" :value="m">{{ label(m) }}</option>
      </select>
    </div>
  </div>
  <div class="spread caption">
    <span>{{ member ? 'Simulated data and member reviews' : 'Simulated reviews · Try adding your own in Reviews' }}</span>
    <button v-if="hotel || period || source || word || mood !== 'Total'" @click="reset">Clear filters ×</button>
  </div>
  <template v-if="tab === 'Overview'">
    <div class="metrics">
      <button
        v-for="key in (['Total', ...moods] as const)" :key="key"
        :style="{ '--tone': colors[key] }" @click="openReviews(hotel, period, '', key)"
      >
        <span class="small"><i />{{ key === 'Total' ? 'Total reviews' : key }}</span>
        <strong>{{ totals[key] }}</strong>
        <span v-if="key !== 'Total'">{{ (totals[key] / (totals.Total || 1) * 100).toFixed(1) }}%</span>
        <svg v-if="trend.length > 1" aria-hidden="true" viewBox="0 0 100 30" preserveAspectRatio="none">
          <polyline :points="points(key, 100, 30, Math.max(1, ...trend.map(t => t[key])))" fill="none" stroke="currentColor" stroke-width="1.8" />
        </svg>
      </button>
    </div>
    <div v-if="totals.Total" class="charts">
      <section class="panel line">
        <div class="spread">
          <h2>Review trends</h2>
          <span class="small">{{ period ? 'By day' : 'By month' }}</span>
        </div>
        <div class="legend">
          <span v-for="key in (['Total', ...moods] as const)" :key="key" :style="{ '--tone': colors[key] }"><i />{{ key }} {{ selected?.[key] }}</span>
        </div>
        <div class="plot" @mouseleave="focus = ''">
          <div v-for="i in 5" :key="i" class="gridline" :style="{ top: (i - 1) * 25 + '%' }"><span>{{ max * (5 - i) / 4 }}</span></div>
          <svg v-if="trend.length > 1" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#83b8a1" stop-opacity=".35" /><stop offset="1" stop-color="#83b8a1" stop-opacity=".03" /></linearGradient></defs>
            <polygon :points="'0,200 ' + points('Total', 600, 200, max) + ' 600,200'" fill="url(#wash)" />
            <polyline v-for="(color, key) in colors" :key="key" :points="points(key, 600, 200, max)" :stroke="color" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" fill="none" />
          </svg>
          <button
            v-for="(t, i) in trend" :key="t.date" :aria-label="t.date + ' · ' + t.Total + ' reviews'"
            :style="{ left: (trend.length === 1 ? 50 : i * 100 / (trend.length - 1)) + '%', width: 100 / Math.max(4, trend.length) + '%' }"
            @focus="focus = t.date" @blur="focus = ''" @mouseenter="focus = t.date"
            @click="openReviews(hotel, t.date)"
          >
            <i :style="{ top: 100 - t.Total * 100 / max + '%' }" />
            <span v-if="i % Math.ceil(trend.length / 7) === 0 || focus === t.date">{{ label(t.date) }}</span>
          </button>
        </div>
      </section>
      <section class="panel">
        <div class="spread">
          <h2>Top words</h2><button class="small" @click="tab = 'Word cloud'">View cloud ↗</button>
        </div>
        <button v-for="[term, n] in words.slice(0, 7)" :key="term" class="rank" @click="openReviews(hotel, period, term)">
          {{ term }}<span><i :style="{ width: n / (words[0]?.[1] || 1) * 100 + '%' }" /></span><b>{{ n }}</b>
        </button>
        <p v-if="!words.length">No English keywords found.</p>
      </section>
      <section class="panel compare">
        <div class="spread">
          <h2>Sentiment by hotel</h2>
          <div class="legend">
            <span v-for="key in moods" :key="key" :style="{ '--tone': colors[key] }"><i />{{ key }}</span>
          </div>
        </div>
        <button v-for="h in comparison" :key="h.name" class="rank" @click="openReviews(h.name)">
          {{ h.name }}
          <span>
            <i v-for="key in moods" :key="key" :title="key + ' · ' + h[key]" :style="{ background: colors[key], width: h[key] / (h.Total || 1) * 100 + '%' }" />
          </span>
          <b>{{ h.Total }}</b>
        </button>
      </section>
    </div>
    <p v-else class="panel">No reviews match these filters.</p>
  </template>
  <section v-if="tab === 'Word cloud'" class="panel">
    <h2>Word cloud</h2>
    <p>Size shows how often a word appears. Select a word to read the reviews.</p>
    <div v-if="cloud.length" class="cloud">
      <button
        v-for="([term, n], i) in cloud" :key="term" :title="n + ' mentions'"
        :style="{ fontSize: (1 + 2.6 * n / (words[0]?.[1] || 1)) + 'em', color: Object.values(colors)[i % 4] }"
        @click="openReviews(hotel, period, term)"
      >{{ term }}</button>
    </div>
    <p v-else>No English keywords found.</p>
  </section>
  <section v-if="tab === 'Heatmap'" class="panel">
    <h2>Monthly sentiment</h2>
    <p>Average score out of 5. Select a cell to read that month’s reviews.</p>
    <div class="heat">
      <table>
        <thead><tr><th>Hotel</th><th v-for="m in periods" :key="m">{{ label(m) }}</th></tr></thead>
        <tbody>
          <tr v-for="h in comparison" :key="h.name">
            <th>{{ h.name }}</th>
            <td v-for="cell in h.cells" :key="cell.month">
              <button
                :disabled="!cell.total" :title="cell.total + ' reviews'"
                :style="{ background: !cell.total ? '#efeee9' : cell.avg > 3 ? '#a5d5b7' : cell.avg < 3 ? '#f1b5a3' : '#f1dc9f' }"
                @click="openReviews(h.name, cell.month)"
              >{{ cell.avg ? cell.avg.toFixed(1) : '–' }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
  <div v-if="tab === 'Reviews'" class="charts reviews">
    <section class="panel">
      <div class="spread">
        <h2>Reviews ({{ rows.length }})</h2>
        <button v-if="day" @click="day = ''">{{ day }} ×</button>
        <div class="filters">
          <input v-model="word" type="search" placeholder="Find a keyword" aria-label="Keyword">
          <select v-model="mood" aria-label="Sentiment">
            <option value="Total">All sentiments</option><option v-for="key in moods" :key="key">{{ key }}</option>
          </select>
        </div>
      </div>
      <article v-for="(r, i) in rows.slice(0, limit)" :key="i" class="row">
        <div class="spread">
          <strong>{{ r.hotel }}</strong>
          <b :style="{ color: colors[sentiment(r)] }">{{ sentiment(r) }} · {{ r.rating / 10 }}/5</b>
        </div>
        <p>{{ r.content }}</p>
        <small>{{ r.date }} · {{ r.sample ? 'Simulated' : member ? 'Member' : 'Preview' }}</small>
      </article>
      <button v-if="rows.length > limit" class="outline" @click="limit += 12">Load more</button>
      <p v-if="!rows.length">No reviews match these filters.</p>
    </section>
    <form class="panel" @submit.prevent="add">
      <h2>Write a review</h2>
      <p>{{ member ? 'Members can read saved reviews.' : 'Preview your review here. Sign in with an active trial to save it.' }}</p>
      <select v-model="target" aria-label="Review hotel"><option v-for="name in props.hotels" :key="name">{{ name }}</option></select>
      <textarea v-model="content" required maxlength="200" rows="4" placeholder="Write in English for TextBlob sentiment analysis." aria-label="Review text" />
      <small>{{ content.length }} / 200</small>
      <button class="primary" :disabled="busy || !content.trim()">{{ member ? 'Save review' : 'Preview review' }}</button>
      <p v-if="notice" role="status">{{ notice }}</p>
    </form>
  </div>
</template>
