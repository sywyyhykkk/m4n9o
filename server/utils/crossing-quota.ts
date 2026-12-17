// One fixed window per endpoint in the single Nuxt process. The global ceiling
// also bounds the number of addresses held in memory.
export function crossingQuota() {
  const clients = new Map<string, number>()
  let reset = 0
  let total = 0
  return (client: string, now = Date.now()) => {
    if (now >= reset) {
      reset = now + 60000
      clients.clear()
      total = 0
    }
    const used = clients.get(client) ?? 0
    if (used >= 30 || total >= 300) return Math.ceil((reset - now) / 1000)
    clients.set(client, used + 1)
    total++
    return 0
  }
}
