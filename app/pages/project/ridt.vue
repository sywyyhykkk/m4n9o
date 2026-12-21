<script setup lang="ts">
import type { Dashboard, Review } from '#shared/ridt'
import { galleryItems } from '#shared/ridt'

const title = 'RIDT'
const description = 'Explore hotel reviews, sentiment and recurring words in this interactive tourism dashboard.'
useSeoMeta({ title, description, ogTitle: title, ogDescription: description })
const data = shallowRef<Dashboard>()
const trials = ref<Review[]>([])
const busy = ref(false)
const error = ref('')
const route = useRoute()
const router = useRouter()
const view = computed(() => route.query.view)
const hotel = computed(() => data.value?.hotels.find(name => name === route.query.hotel))
const loginTabs = ['Login', 'Register', 'Admin Login']
const adminTabs = ['All Accounts', 'Waiting List', 'System Logs', 'Dashboard', 'View Comment']
const active = computed(() => view.value || 'View Comment')
const login = computed(() => !data.value?.user && loginTabs.includes(String(view.value)))
const username = ref('')
const password = ref('')
const reviews = computed(() => [...trials.value, ...data.value?.reviews ?? []])
const gallery = computed(() => galleryItems(data.value?.hotels ?? [], reviews.value))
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
    // Avoid rebuilding charts and collapsing expanded comments on an unchanged poll.
    if (!data.value || JSON.stringify(data.value) !== JSON.stringify(next)) data.value = next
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
    const sessionChanged = ['login', 'register', 'logout'].includes(String(payload.action))
    if (result.preview) trials.value = [result.preview, ...trials.value].slice(0, 50)
    else {
      if (sessionChanged) {
        data.value = undefined
        trials.value = []
      }
      await refresh()
    }
    if (sessionChanged) await router.replace({ query: {} })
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

function show(name: string) {
  return router.push({ query: name === 'View Comment' ? {} : { view: name } })
}
function authenticate() {
  if (view.value === 'Admin Login' && username.value.toLowerCase() !== 'admin') {
    error.value = 'Use the administrator account.'
    return
  }
  submit({ action: view.value === 'Register' ? 'register' : 'login', name: username.value, password: password.value })
}
watch(() => route.fullPath, () => {
  error.value = password.value = username.value = ''
  window.scrollTo(0, 0)
})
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
    <h1 class="sr-only">RIDT · Hotel reviews</h1>
    <p v-if="error" role="alert">
      {{ error }} <button v-if="!data" class="controller" @click="refresh">Retry</button>
    </p>
    <p v-if="!data && !error" role="status">Loading reviews…</p>
    <template v-if="data">
      <template v-if="hotel || view === 'Dashboard' || view === 'Reviews'">
        <nav class="back">
          <button @click="show(route.query.from === 'Dashboard' ? 'Dashboard' : 'View Comment')">Back</button>
          <button v-if="data.user" :disabled="busy" @click="submit({ action: 'logout' })">Logout</button>
          <button v-else @click="show('Login')">Login</button>
        </nav>
        <LazyRidtDashboard v-if="view === 'Dashboard' && !hotel" :reviews="reviews" :hotels="data.hotels" :user="data.user" :member="data.member" />
        <RidtComments
          v-else :key="route.fullPath" :hotel="hotel" :reviews="reviews" :hotels="data.hotels" :user="data.user"
          :member="data.member" :submit="submit" :busy="busy"
        />
      </template>
      <template v-else>
        <template v-if="data.accounts">
          <nav class="back">
            <button :disabled="busy" @click="submit({ action: 'logout' })">Logout</button>
          </nav>
          <h1 class="welcome">Hello <button title="Edit Profile" @click="show('Edit Profile')">{{ data.user?.name }}</button></h1>
          <nav class="controls">
            <button v-for="t in adminTabs" :key="t" class="controller" :aria-pressed="active === t" @click="show(t)">{{ t }}</button>
          </nav>
        </template>
        <template v-else-if="data.user">
          <div class="profile">
            <h1>Hello, {{ data.user.name }}</h1>
            <p>Your Account Status: {{ data.user.status }}</p>
            <p>Your Account Expire Time: {{ data.user.expires ? new Date(data.user.expires * 1000).toUTCString() : 'Disabled' }}</p>
            <p v-if="!data.member" class="danger">
              {{ data.user.status === 'pending' ? 'Your seven-day trial starts after approval.' : data.user.status === 'rejected' ? 'Trial request declined.' : 'Your trial has expired.' }}
            </p>
          </div>
          <nav class="controls">
            <button v-for="t in ['View Comment', 'Edit Profile', 'Dashboard']" :key="t" class="controller" :aria-pressed="active === t" @click="show(t)">{{ t }}</button>
            <button class="controller" :disabled="busy" @click="submit({ action: 'logout' })">Logout</button>
          </nav>
        </template>
        <nav v-else class="controls">
          <button v-for="t in loginTabs" :key="t" class="controller" :aria-pressed="view === t" @click="show(t)">{{ t }}</button>
        </nav>

        <form v-if="login" class="auth" @submit.prevent="authenticate">
          <h2>{{ view }}</h2>
          <label>Username:
            <input v-model.trim="username" required minlength="3" maxlength="32" autocomplete="username" placeholder="Username">
          </label>
          <label>Password:
            <input v-model="password" type="password" required minlength="10" maxlength="128" :autocomplete="view === 'Register' ? 'new-password' : 'current-password'" placeholder="Password">
          </label>
          <small v-if="view === 'Register'">Use at least 10 characters. Registration requires approval.</small>
          <button class="controller" :disabled="busy || !username || password.length < 10">{{ view === 'Register' ? 'Register' : 'Login' }}</button>
          <button class="controller" type="button" @click="show('View Comment')">Cancel</button>
        </form>
        <RidtAccount
          v-else-if="data.user && (view === 'Edit Profile' || (data.accounts && adminTabs.slice(0, 3).includes(String(view))))"
          :key="String(view)" :tab="String(view)" :data="data" :busy="busy" :error="error" :submit="submit"
        />
        <template v-else>
          <div v-if="!data.user" class="gallery-links">
            <NuxtLink to="/project">← Projects</NuxtLink>
            <span>Simulated reviews · Illustrative photos</span>
            <button @click="show('Dashboard')">Dashboard →</button>
          </div>
          <section class="gallery" aria-label="Hotels">
            <NuxtLink v-for="item in gallery" :key="item.name" :to="{ query: { hotel: item.name } }">
              <strong>{{ item.name }} ({{ item.count }})</strong>
              <img :src="item.photo" alt="" width="520" height="360" loading="lazy">
              <span aria-hidden="true">Go to <b>{{ item.name }}</b></span>
            </NuxtLink>
          </section>
          <small v-if="data.user">Simulated reviews · Illustrative photos</small>
          <div v-if="data.accounts"><button class="controller" @click="show('Edit Profile')">Edit Profile</button></div>
        </template>
      </template>
    </template>
  </main>
</template>

<style src="~/assets/css/ridt.css"></style>
