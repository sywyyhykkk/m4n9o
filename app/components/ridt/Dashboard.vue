<script setup lang="ts">
import type { ApexOptions } from 'apexcharts'
import type { Account, Review } from '#shared/ridt'
import { counts, dailyCounts, frequencies } from '#shared/ridt'

const props = defineProps<{ hotels: string[], reviews: Review[], user: Account | null, member: boolean }>()
const tabs = ['Summary', 'Word-Cloud', 'Heatmap']
const tab = ref('Summary')
const router = useRouter()
const source = ref('')
const hotel = ref('')
const month = ref('')
const months = computed(() => [...new Set(props.reviews.map(r => r.date.slice(0, 7)))].sort().reverse())
const reviews = computed(() => props.reviews.filter(r =>
  (!source.value || (source.value === 'sample' ? r.sample : !r.sample))
  && (!hotel.value || hotel.value === r.hotel) && r.date.startsWith(month.value),
))
const words = computed(() => frequencies(reviews.value))
const totals = computed(() => counts(reviews.value))
const ranking = computed(() => props.hotels.map(name => ({
  name, ...counts(reviews.value.filter(r => r.hotel === name)),
})).filter(h => h.Total).sort((a, b) => a.Total - b.Total).slice(-10))
const groups = ['Neutral', 'Positive', 'Negative'] as const
const metrics = ['Total', 'Positive', 'Negative', 'Neutral'] as const
const colors = ['#008ffb', '#00e396', '#feb019']
const years = computed(() => [...new Set(reviews.value.map(r => r.date.slice(0, 4)))].sort())
const daily = computed(() => dailyCounts(reviews.value))

function drill(params: Record<string, string>) {
  router.push({ query: { view: 'Reviews', from: 'Dashboard', hotel: hotel.value, period: month.value, source: source.value, ...params } })
}
function title(text: string): ApexOptions['title'] {
  return { text, align: 'center', style: { fontSize: '14px', fontWeight: 400 } }
}
const terms = computed<ApexOptions>(() => ({
  chart: { type: 'bar' }, title: title('Frequency of Words'),
  plotOptions: { bar: { horizontal: true } },
  xaxis: { categories: words.value.slice(0, 10).map(([term]) => term) },
  series: [{ name: 'Frequency', data: words.value.slice(0, 10).map(([, n]) => n) }],
}))
function bars(stacked: boolean): ApexOptions {
  return {
    chart: { type: 'bar', stacked, stackType: stacked ? '100%' : 'normal' },
    colors, fill: { opacity: 1 },
    plotOptions: { bar: { columnWidth: stacked ? '70%' : '55%' } },
    stroke: { width: stacked ? 0 : 2, colors: ['transparent'] },
    title: title((stacked ? 'Type' : 'Number') + ' of Comments for Each Hotel'),
    dataLabels: { enabled: stacked, formatter: value => Math.round(Number(value)) + '%' },
    legend: { position: 'top', labels: { useSeriesColors: true } },
    xaxis: {
      categories: ranking.value.map(h => h.name),
      labels: { rotate: -45, rotateAlways: true, trim: true, maxHeight: 95 },
    },
    series: groups.map(name => ({ name, data: ranking.value.map(h => h[name]) })),
  }
}
const grouped = computed(() => bars(false))
const stacked = computed(() => bars(true))
function selectHotel(point: number, series: number) {
  const name = ranking.value[point]?.name
  if (name) drill({ hotel: name, mood: groups[series] ?? '' })
}
const positive = computed<ApexOptions>(() => ({
  chart: { type: 'line' }, title: title('Positive Comments'), stroke: { curve: 'straight' },
  xaxis: { categories: years.value },
  series: [{ name: 'Positive comments', data: years.value.map(y => counts(reviews.value.filter(r => r.date.startsWith(y))).Positive) }],
}))
const sparks = computed(() => metrics.map((name) => {
  const data = daily.value.values.map(n => n[name])
  const last = daily.value.recent.map(n => n[name])
  const peak = Math.max(1, ...last)
  const options: ApexOptions = {
    chart: { type: 'area', height: 160, sparkline: { enabled: true } },
    title: { text: String(totals.value[name]), offsetX: 10, style: { fontSize: '24px', fontWeight: 400 } },
    subtitle: { text: name + ' Comments', offsetX: 10, style: { fontSize: '14px' } },
    colors: ['#dce6ec'], stroke: { curve: 'straight', width: 2 },
    xaxis: { categories: daily.value.dates },
    series: [{ name: 'Comments', data }],
  }
  return { name, options, last, peak, points: last.map((n, i) => `${i * 10},${32 - 29 * n / peak}`).join(' ') }
}))
const heatHotels = computed(() => hotel.value ? [hotel.value] : props.hotels.slice(0, 7))
const heat = computed<ApexOptions>(() => ({
  chart: { type: 'heatmap', height: 600 },
  title: title('HeatMap Chart with Color Range'),
  legend: { position: 'top', labels: { useSeriesColors: true } },
  plotOptions: { heatmap: { shadeIntensity: .5, colorScale: { ranges: [
    { from: 31, to: 50, name: 'Positive', color: '#00A100' },
    { from: 30, to: 30, name: 'Neutral', color: '#128FD9' },
    { from: 10, to: 29, name: 'Negative', color: '#FFB200' },
  ] } } },
  tooltip: { y: { formatter: n => n ? (n / 10).toFixed(1) + ' / 5' : 'No comments' } },
  series: heatHotels.value.map(name => ({
    name,
    data: years.value.map((year) => {
      const rows = reviews.value.filter(r => r.hotel === name && r.date.startsWith(year))
      return { x: year, y: rows.length ? Math.round(rows.reduce((n, r) => n + r.rating, 0) / rows.length) : null }
    }),
  })),
}))
</script>

<template>
  <h2 class="welcome">Current User: {{ user?.name ?? 'Guest' }}</h2>
  <nav class="controls">
    <button v-for="name in tabs" :key="name" class="controller" :aria-pressed="tab === name" @click="tab = name">{{ name }}</button>
  </nav>
  <p v-if="!reviews.length">No matching comments.</p>
  <div v-else-if="tab === 'Summary'" class="ridt-summary">
    <div>
      <RidtChart :options="terms" @select="i => drill({ word: words[i]?.[0] ?? '' })" />
      <RidtChart :options="grouped" @select="selectHotel" />
    </div>
    <div>
      <RidtChart v-for="spark in sparks.slice(0, 3)" :key="spark.name" :options="spark.options" />
      <table>
        <thead><tr><th>Comments</th><th>Percentage of Total</th><th>Last 10 days Increase</th><th>Volume</th></tr></thead>
        <tbody>
          <tr v-for="s in sparks" :key="s.name">
            <td><button :title="s.name + ' Comments'" @click="drill({ mood: s.name === 'Total' ? '' : s.name })">{{ totals[s.name] }}</button></td>
            <td>{{ +(totals[s.name] / totals.Total * 100).toFixed(1) }}%</td>
            <td>
              <svg viewBox="0 0 90 35" preserveAspectRatio="none"><polyline :points="s.points" stroke="#008ffb" vector-effect="non-scaling-stroke" stroke-width="2" fill="none" /></svg>
            </td>
            <td>
              <svg viewBox="0 0 100 35" preserveAspectRatio="none">
                <rect v-for="(n, i) in s.last" :key="i" :x="10 * i" :y="35 - n / s.peak * 35" width="8" :height="n / s.peak * 35" fill="#008ffb"><title>{{ n }}</title></rect>
              </svg>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div>
      <RidtChart :options="stacked" @select="selectHotel" />
      <RidtChart :options="positive" />
    </div>
  </div>
  <RidtCloud v-else-if="tab === 'Word-Cloud'" :words="words" @select="word => drill({ word })" />
  <div v-else class="heat">
    <RidtChart :options="heat" @select="(i, j) => drill({ period: month || years[i] || '', hotel: heatHotels[j] || '' })" />
  </div>
  <details class="filters">
    <summary>{{ member ? 'Simulated and member comments' : 'Simulated comments' }} · Filter</summary>
    <select v-if="member" v-model="source" aria-label="Data source">
      <option value="">All sources</option><option value="sample">Simulated</option><option value="member">Members</option>
    </select>
    <select v-model="hotel" aria-label="Hotel">
      <option value="">All hotels</option><option v-for="name in hotels" :key="name">{{ name }}</option>
    </select>
    <select v-model="month" aria-label="Month">
      <option value="">All months</option><option v-for="m in months" :key="m">{{ m }}</option>
    </select>
    <button @click="drill({})">View comments</button>
  </details>
</template>
