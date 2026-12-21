<script setup lang="ts">
import type { Dashboard, Review } from '#shared/ridt'

const title = 'RIDT · Tourism dashboard'
const description = 'Explore hotel reviews, sentiment and recurring words in this interactive tourism dashboard.'
useSeoMeta({ title, description, ogTitle: title, ogDescription: description })
const data = shallowRef<Dashboard>()
const trials = ref<Review[]>([])
const busy = ref(false)
const error = ref('')
const accountOpen = ref(false)
const workspace = computed(() => data.value?.member ? 'members' : 'demo')
const reviews = computed(() => [...trials.value, ...data.value?.reviews ?? []])
let timer: ReturnType<typeof setInterval>
let revision = 0

function request<T>(body: Record<string, unknown>) {
  return $fetch<T>('/api/ridt', { method: 'POST', headers: { 'x-ridt': '1' }, body })
}

function message(e: unknown) {
  return (e as { data?: { data?: { error?: string }, statusMessage?: string } }).data?.data?.error
    || (e as { data?: { statusMessage?: string } }).data?.statusMessage || 'Could not reach RIDT. Try again.'
}

async function refresh() {
  const id = ++revision
  try {
    const next = await request<Dashboard>({ action: 'view' })
    if (revision !== id) return
    if (data.value?.member !== next.member) trials.value = []
    data.value = next
    error.value = ''
  }
  catch (e) {
    if (revision === id) error.value = message(e)
  }
}

async function submit(payload: Record<string, unknown>) {
  if (busy.value) return false
  busy.value = true
  revision++
  error.value = ''
  try {
    const result = await request<{ preview?: Review }>(payload)
    if (result.preview) trials.value = [result.preview, ...trials.value].slice(0, 50)
    else {
      if (['login', 'register', 'logout'].includes(String(payload.action))) {
        data.value = undefined
        trials.value = []
      }
      await refresh()
    }
    if (payload.action === 'logout') accountOpen.value = false
    return true
  }
  catch (e) {
    error.value = message(e)
    return false
  }
  finally {
    busy.value = false
  }
}

onMounted(() => {
  refresh()
  timer = setInterval(() => {
    if (!busy.value && data.value?.user && !document.hidden) refresh()
  }, 30000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <main class="ridt">
    <div class="frame">
      <header class="spread">
        <div class="inline">
          <NuxtLink to="/project" aria-label="Back to projects">← Projects</NuxtLink>
          <span class="divider" />
          <strong>RIDT</strong>
        </div>
        <div class="inline">
          <a href="https://github.com/preenet/RIDT" target="_blank" rel="noopener noreferrer">2019 source ↗</a>
          <button class="outline" :disabled="!data" @click="accountOpen = true">{{ data?.user?.name || 'Sign in' }}</button>
        </div>
      </header>
      <section class="masthead">
        <RidtLandscape />
        <div>
          <p class="kicker">RIDT &nbsp; / &nbsp; Tourism analytics</p>
          <h1>Hotel reviews</h1>
          <p>Castelli Romani, Italy · {{ data?.hotels.length ?? 7 }} hotels</p>
        </div>
      </section>
      <p v-if="error && !accountOpen" role="alert" class="spread">
        {{ error }} <button class="outline" @click="refresh">Refresh</button>
      </p>
      <RidtDashboard v-if="data" :key="workspace" :reviews="reviews" :hotels="data.hotels" :member="data.member" :busy="busy" :submit="submit" />
      <p v-else-if="!error" role="status">Loading reviews…</p>
      <footer class="spread">
        <span>RIDT · A Real-Time Interactive Dashboard for Tourism</span>
        <span>Undergraduate project · 2019</span>
      </footer>
    </div>
    <RidtAccount
      v-if="accountOpen && data" :data="data" :busy="busy" :error="error" :submit="submit"
      @close="accountOpen = false; error = ''"
    />
  </main>
</template>

<style src="~/assets/css/ridt.css"></style>
