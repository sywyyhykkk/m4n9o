<script setup lang="ts">
import type { Account, Dashboard } from '#shared/ridt'

const props = defineProps<{
  data: Dashboard
  busy: boolean
  error: string
  submit: (payload: Record<string, unknown>) => Promise<boolean>
}>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const tab = ref<'login' | 'register' | 'accounts' | 'profile' | 'logs'>(props.data.accounts ? 'accounts' : props.data.user ? 'profile' : 'login')
const name = ref(props.data.user?.name ?? '')
const current = ref('')
const password = ref('')
const notice = ref('')
const pending = computed(() => props.data.accounts?.filter(a => a.status === 'pending') ?? [])
const editing = ref<Partial<Account>>()
const days = ref(7)
function date(time: number) {
  return new Date(time * 1000).toLocaleString('en-GB')
}
function edit(user?: Account) {
  password.value = ''
  days.value = 7
  editing.value = user ? { ...user } : { name: '', status: 'approved' }
}
async function save() {
  const row = editing.value
  const action = row ? row.id ? 'edit' : 'add' : tab.value
  if (await props.submit({ ...row, action, name: row ? row.name : name.value, password: password.value, current: current.value, days: days.value })) {
    password.value = current.value = ''
    editing.value = undefined
    if (action === 'profile') notice.value = 'Profile saved.'
  }
}
function decide(status: string, accounts: Account[]) {
  if (accounts.length > 1 && !confirm(`Set all ${accounts.length} pending accounts to ${status}?`)) return
  props.submit({ action: 'decide', status, ids: accounts.map(a => a.id) })
}
function remove(account: Account) {
  if (confirm(`Delete the account for ${account.name}? Their reviews will remain.`))
    props.submit({ action: 'remove', id: account.id })
}
watch(() => props.data.user?.id, () => emit('close'))
watch(tab, () => {
  password.value = current.value = notice.value = ''
  editing.value = undefined
})
onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" :class="{ wide: data.accounts }" aria-label="RIDT account" @close="emit('close')">
    <div class="spread">
      <h2>{{ data.user?.name ?? 'RIDT account' }}</h2>
      <button class="outline" @click="dialog?.close()">Close</button>
    </div>
    <nav v-if="!data.user">
      <button :aria-pressed="tab === 'login'" @click="tab = 'login'">Sign in</button>
      <button :aria-pressed="tab === 'register'" @click="tab = 'register'">Register</button>
    </nav>
    <nav v-else-if="data.accounts">
      <button v-for="t in (['accounts', 'logs', 'profile'] as const)" :key="t" :aria-pressed="tab === t" @click="tab = t">{{ t }}</button>
    </nav>
    <p v-if="error" role="alert">{{ error }}</p>
    <fieldset :disabled="busy">
      <template v-if="tab === 'accounts'">
        <div class="spread">
          <b>Pending ({{ pending.length }})</b>
          <div v-if="pending.length" class="inline">
            <button @click="decide('approved', pending)">Approve all</button>
            <button @click="decide('rejected', pending)">Reject all</button>
          </div>
        </div>
        <div v-for="a in pending" :key="a.id" class="spread row">
          {{ a.name }}
          <div class="inline">
            <button @click="decide('approved', [a])">Approve 7 days</button>
            <button @click="decide('rejected', [a])">Reject</button>
          </div>
        </div>
        <div class="spread row">
          <b>All accounts</b>
          <button class="outline" @click="edit()">Add account</button>
        </div>
        <form v-if="editing" @submit.prevent="save">
          <label>Username<input v-model="editing.name" required maxlength="32"></label>
          <label v-if="!editing.id">Initial password<input v-model="password" required minlength="10" type="password" autocomplete="new-password"></label>
          <label>Status<select v-model="editing.status"><option>pending</option><option>approved</option><option>rejected</option></select></label>
          <label v-if="editing.status === 'approved' && !editing.id">Trial days<input v-model.number="days" required type="number" min="1" max="365"></label>
          <button class="primary">Save account</button>
          <button type="button" @click="editing = undefined">Cancel</button>
        </form>
        <div v-for="a in data.accounts" :key="a.id" class="spread row">
          <span>{{ a.name }} · {{ a.status }} {{ a.expires ? date(a.expires) : '' }}</span>
          <div class="inline">
            <button v-if="a.status === 'approved'" @click="submit({ action: 'renew', id: a.id, days: 7 })">+7 days</button>
            <button @click="edit(a); dialog?.scrollTo(0, 0)">Edit</button>
            <button @click="remove(a)">Delete</button>
          </div>
        </div>
      </template>
      <template v-else-if="tab === 'logs'">
        <p v-for="(log, i) in data.logs" :key="i" class="row">{{ date(log.time) }} · {{ log.actor }} · {{ log.event }}</p>
      </template>
      <form v-else @submit.prevent="save">
        <p v-if="tab === 'register'">Your seven-day trial starts when an administrator approves your account.</p>
        <p v-if="data.user && !data.accounts">
          {{ data.user.status === 'pending' ? 'Waiting for approval.' : data.user.status === 'rejected' ? 'Trial request declined.' : `Trial ${data.member ? 'ends' : 'ended'} ${date(data.user.expires)}.` }}
        </p>
        <label>Username<input v-model="name" autocomplete="username" :readonly="!!data.accounts" required minlength="3" maxlength="32"></label>
        <label v-if="data.user">Current password<input v-model="current" type="password" autocomplete="current-password" required></label>
        <label>{{ data.user ? 'New password (optional)' : 'Password' }}
          <input v-model="password" type="password" :autocomplete="tab === 'login' ? 'current-password' : 'new-password'" :required="!data.user" minlength="10" maxlength="128" placeholder="At least 10 characters">
        </label>
        <button class="primary">{{ data.user ? 'Save profile' : tab === 'login' ? 'Sign in' : 'Request trial' }}</button>
        <p role="status">{{ notice }}</p>
      </form>
      <button v-if="data.user" class="outline" @click="submit({ action: 'logout' })">Sign out</button>
    </fieldset>
  </dialog>
</template>
