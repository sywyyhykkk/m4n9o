<script setup lang="ts">
import type { Account, Dashboard } from '#shared/ridt'

const props = defineProps<{
  data: Dashboard
  tab: string
  busy: boolean
  error: string
  submit: (payload: Record<string, unknown>) => Promise<boolean>
}>()
const dialog = ref<HTMLDialogElement>()
const editing = ref<Partial<Account>>({})
const current = ref('')
const password = ref('')
const notice = ref('')
const days = ref(7)
const title = ref('')
const filter = ref('')
const size = ref(5)
const page = ref(0)
const waiting = computed(() => props.data.accounts?.filter(a => a.status === 'pending') ?? [])
const logs = computed(() => props.tab === 'System Logs')
const pending = computed(() => props.tab === 'Waiting List')
const rows = computed(() => {
  const users = pending.value ? waiting.value : props.data.accounts ?? []
  const items = logs.value ? props.data.logs ?? [] : users
  return items.filter(a => Object.values(a).join(' ').toLowerCase().includes(filter.value.toLowerCase()))
})
const last = computed(() => Math.max(0, Math.ceil(rows.value.length / size.value) - 1))
const offset = computed(() => page.value * size.value)
watch([size, filter], () => { page.value = 0 })
watch(last, () => { page.value = Math.min(page.value, last.value) })

function date(time: number) {
  return time ? new Date(time * 1000).toISOString().slice(0, 19).replace('T', ' ') : 'Disabled'
}
function edit(label: string, account?: Account) {
  title.value = label
  current.value = password.value = notice.value = ''
  days.value = 7
  editing.value = account ? { ...account } : { name: '', status: 'approved' }
  dialog.value?.showModal()
}
async function save() {
  const row = editing.value
  const action = props.tab === 'Edit Profile' ? 'profile' : row.id ? 'edit' : 'add'
  if (await props.submit({ ...row, action, current: current.value, password: password.value, days: days.value })) {
    dialog.value?.close()
    notice.value = 'Changes saved.'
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
</script>

<template>
  <fieldset :disabled="busy">
    <template v-if="tab === 'Edit Profile' && data.user">
      <div v-if="!data.accounts"><button class="controller" @click="edit('Change Username', data.user)">Change Username</button></div>
      <div><button class="controller" @click="edit('Change Password', data.user)">Change Password</button></div>
    </template>
    <template v-else>
      <div v-if="pending">
        <button class="controller" :disabled="!waiting.length" @click="decide('approved', waiting)">Approve All</button>
        <button class="controller" :disabled="!waiting.length" @click="decide('rejected', waiting)">Reject All</button>
      </div>
      <section class="admin-table">
        <div class="toolbar">
          <h2>{{ tab }}</h2>
          <input v-model="filter" type="search" placeholder="Search" aria-label="Search">
          <button v-if="!logs && !pending" aria-label="Add account" @click="edit('Add Account')">＋</button>
        </div>
        <div class="scroll">
          <table>
            <thead><tr>
              <template v-if="logs"><th>ID</th><th>User</th><th>Time</th><th>Type</th><th>Content</th></template>
              <template v-else><th>Actions</th><th>Username</th><th v-if="!pending">Expire Time (UTC)</th><th>Status</th></template>
            </tr></thead>
            <tbody>
              <tr v-for="row in rows.slice(offset, offset + size)" :key="row.id">
                <template v-if="'event' in row">
                  <td>{{ row.id }}</td><td>{{ row.actor }}</td><td>{{ date(row.time) }}</td>
                  <td>{{ row.event.split(' ')[0] }}</td><td>{{ row.event }}</td>
                </template>
                <template v-else>
                  <td>
                    <template v-if="pending">
                      <button @click="decide('approved', [row])">Approve</button>
                      <button @click="decide('rejected', [row])">Reject</button>
                    </template>
                    <template v-else>
                      <button @click="edit('Edit Account', row)">Edit</button>
                      <button @click="remove(row)">Delete</button>
                      <button v-if="row.status === 'approved'" @click="submit({ action: 'renew', id: row.id, days: 7 })">+7 days</button>
                    </template>
                  </td>
                  <td>{{ row.name }}</td><td v-if="!pending">{{ date(row.expires) }}</td><td>{{ row.status }}</td>
                </template>
              </tr>
              <tr v-if="!rows.length"><td colspan="5">No records to display</td></tr>
            </tbody>
          </table>
        </div>
        <footer>
          <select v-model="size" aria-label="Rows per page"><option v-for="n in [5, 10, 20]" :key="n" :value="n">{{ n }} rows</option></select>
          <button :disabled="!page" aria-label="First page" @click="page = 0">«</button>
          <button :disabled="!page" aria-label="Previous page" @click="page--">‹</button>
          {{ rows.length ? offset + 1 : 0 }}–{{ Math.min(offset + size, rows.length) }} of {{ rows.length }}
          <button :disabled="page === last" aria-label="Next page" @click="page++">›</button>
          <button :disabled="page === last" aria-label="Last page" @click="page = last">»</button>
        </footer>
      </section>
    </template>
    <p v-if="notice" role="status">{{ notice }}</p>
    <dialog ref="dialog" aria-labelledby="edit-title" @close="password = current = ''">
      <form @submit.prevent="save">
        <h2 id="edit-title">{{ title }}</h2>
        <label v-if="title === 'Change Username'">Username<input disabled :value="data.user?.name"></label>
        <label>{{ title === 'Change Username' ? 'New Username' : 'Username' }}
          <input v-model="editing.name" :readonly="title === 'Change Password'" required minlength="3" maxlength="32" autocomplete="username">
        </label>
        <label v-if="tab === 'Edit Profile'">Old Password<input v-model="current" type="password" required autocomplete="current-password"></label>
        <label v-if="title === 'Change Password' || !editing.id">New Password
          <input v-model="password" type="password" required minlength="10" maxlength="128" autocomplete="new-password">
        </label>
        <template v-if="tab !== 'Edit Profile'">
          <label>Status<select v-model="editing.status"><option>pending</option><option>approved</option><option>rejected</option></select></label>
          <label v-if="editing.status === 'approved' && !editing.id">Trial days<input v-model.number="days" required type="number" min="1" max="365"></label>
        </template>
        <p v-if="error" role="alert">{{ error }}</p>
        <button type="button" class="controller" @click="dialog?.close()">Cancel</button>
        <button class="controller">Confirm</button>
      </form>
    </dialog>
  </fieldset>
</template>
