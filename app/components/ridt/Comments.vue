<script setup lang="ts">
import type { Account, Review } from '#shared/ridt'
import { moods, sentiment, terms } from '#shared/ridt'

const props = defineProps<{
  reviews: Review[]
  hotel?: string
  hotels: string[]
  member: boolean
  user: Account | null
  busy: boolean
  submit: (payload: Record<string, unknown>) => Promise<boolean>
}>()
const route = useRoute()
const target = ref(props.hotel || props.hotels[0])
const text = ref('')
const preview = ref(false)
const notice = ref('')
const keyword = ref(String(route.query.word || ''))
const mood = ref(String(route.query.mood || ''))
const source = ref(String(route.query.source || ''))
const period = ref(String(route.query.period || ''))
const expanded = ref(new Set<Review>())
const rows = computed(() => props.reviews.filter(r =>
  (!source.value || (source.value === 'sample' ? r.sample : !r.sample))
  && (!props.hotel || r.hotel === props.hotel) && r.date.startsWith(period.value)
  && (!mood.value || sentiment(r) === mood.value)
  && (!keyword.value || terms(r.content).includes(keyword.value.toLowerCase().trim())),
))
const periods = computed(() => [...new Set(props.reviews.map(r => r.date.slice(0, 7)))].sort().reverse())
async function send() {
  if (!text.value.trim() || (!props.member && !preview.value)) return
  if (await props.submit({ action: 'review', hotel: target.value, content: text.value, preview: !props.member })) {
    text.value = source.value = mood.value = period.value = keyword.value = ''
    notice.value = props.member ? 'Comment saved.' : 'Preview added. Reload to clear it.'
  }
}
</script>

<template>
  <h1 class="welcome">{{ hotel || 'All Comments' }}</h1>
  <h2 v-if="user">Hello, {{ user.name }}</h2>
  <form class="comment-form" @submit.prevent="send">
    <select v-if="!hotel" v-model="target" aria-label="Hotel"><option v-for="name in hotels" :key="name">{{ name }}</option></select>
    <input v-model="text" aria-label="Write a comment" placeholder="Write a comment" :disabled="!member && !preview" maxlength="200">
    <div v-if="!member" class="danger">
      <template v-if="!user">
        You need to log in to save comments. <NuxtLink :to="{ query: { view: 'Login' } }">Login</NuxtLink>/<NuxtLink :to="{ query: { view: 'Register' } }">Register</NuxtLink>
      </template>
      <template v-else>An active trial is required to save comments.</template>
      · <button type="button" @click="preview = !preview">{{ preview ? 'Exit preview' : 'Try a preview' }}</button>
    </div>
    <div class="controls">
      <button class="controller" type="button" @click="text = notice = ''">Clear</button>
      <button class="controller" :disabled="busy || !text.trim() || (!member && !preview)">{{ preview && !member ? 'Preview' : 'Submit' }}</button>
    </div>
    <p v-if="notice" role="status">{{ notice }}</p>
  </form>
  <details class="filters" :open="!!(route.query.word || route.query.mood || route.query.period || route.query.source)">
    <summary>{{ rows.length }} comments · Filter</summary>
    <select v-if="member" v-model="source" aria-label="Data source">
      <option value="">All sources</option><option value="sample">Simulated</option><option value="member">Members</option>
    </select>
    <input v-model="keyword" aria-label="Keyword" placeholder="Keyword" type="search">
    <select v-model="mood" aria-label="Sentiment">
      <option value="">All sentiments</option><option v-for="m in moods" :key="m">{{ m }}</option>
    </select>
    <select v-model="period" aria-label="Period">
      <option value="">All dates</option>
      <option v-if="period && !periods.includes(period)">{{ period }}</option>
      <option v-for="m in periods" :key="m">{{ m }}</option>
    </select>
  </details>
  <div class="comments">
    <article v-for="(r, i) in rows" :key="i">
      <b v-if="!hotel">{{ r.hotel }}<br></b>
      <strong>ID: {{ i + 1 }} Date: {{ r.date }}</strong>
      <span class="stars" :aria-label="r.rating / 10 + ' out of 5'"> {{ '★'.repeat(r.rating / 10) }}</span>
      <p>{{ expanded.has(r) || r.content.length <= 200 ? r.content : r.content.slice(0, 200) + '…' }}</p>
      <button @click="expanded.has(r) ? expanded.delete(r) : expanded.add(r)">{{ expanded.has(r) ? 'View Less' : 'View More' }}</button>
      <small v-if="expanded.has(r)">{{ sentiment(r) }} · {{ r.sample ? 'Simulated' : member ? 'Member' : 'Preview' }}</small>
    </article>
  </div>
  <p v-if="!rows.length">No matching comments.</p>
</template>
