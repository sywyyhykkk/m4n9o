import type { CrossingRun, CrossingResult, CrossingScore } from '#shared/crossing'
import { playerName } from '#shared/crossing'
import { replay, tickMs } from '#shared/crossing-game'
import type { H3Event } from 'h3'
import { crossingQuota } from './crossing-quota'

const quotas = { start: crossingQuota(), submit: crossingQuota() }

export function limitCrossing(event: H3Event, action: keyof typeof quotas) {
  const peer = event.node.req.socket.remoteAddress ?? 'unknown'
  // Both site proxies overwrite this header with a single client address.
  const local = peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1'
  const client = getRequestIP(event, { xForwardedFor: local }) ?? peer
  const retry = quotas[action](client)
  if (retry) {
    setHeader(event, 'Retry-After', retry)
    throw createError({ statusCode: 429, statusMessage: 'Too many runs' })
  }
}

const lifetime = 2 * 60 * 60 * 1000

const encoder = new TextEncoder()

function signingKey(event: H3Event) {
  const { headers } = siteServiceConfig(event, '/crossing/v2')
  return crypto.subtle.importKey('raw', encoder.encode(headers['x-clipboard-token']),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

function runData(run: Omit<CrossingRun, 'signature'>) {
  return encoder.encode(JSON.stringify(['crossing-v2', run.name, run.seed, run.issued, run.id]))
}

export async function startCrossing(event: H3Event, value: unknown): Promise<CrossingRun> {
  const name = playerName(value)
  if (!name) throw createError({ statusCode: 400, statusMessage: 'Invalid player name' })
  const run = { name, seed: crypto.getRandomValues(new Uint32Array(1))[0]!, issued: Date.now(), id: crypto.randomUUID() }
  const signature = await crypto.subtle.sign('HMAC', await signingKey(event), runData(run))
  return { ...run, signature: btoa(String.fromCharCode(...new Uint8Array(signature))) }
}

export async function verifyCrossing(event: H3Event, run: CrossingRun, inputs: unknown, end: number) {
  const invalid = createError({ statusCode: 400, statusMessage: 'Invalid or expired run' })
  if (!run || typeof run.signature !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(run.signature)) throw invalid
  const signature = Uint8Array.from(atob(run.signature), char => char.charCodeAt(0))
  if (!await crypto.subtle.verify('HMAC', await signingKey(event), signature, runData(run))) throw invalid

  const elapsed = Date.now() - run.issued
  if (elapsed < 0 || elapsed > lifetime || !Number.isSafeInteger(end) || end * tickMs > elapsed + 100) throw invalid
  const score = replay(run.seed, inputs, end)
  if (score === null) throw invalid
  return { name: run.name, score, id: run.id, expires: run.issued + lifetime }
}

export async function crossingLeaderboard(event: H3Event, legacy: boolean) {
  const { url, headers } = siteServiceConfig(event, legacy ? '/crossing' : '/crossing/v2')
  try {
    return await $fetch<CrossingScore[]>(url, { headers, timeout: 5000 })
  }
  catch {
    throw createError({ statusCode: 503, statusMessage: 'Leaderboard unavailable' })
  }
}

export async function submitCrossing(event: H3Event, entry: Awaited<ReturnType<typeof verifyCrossing>>) {
  const { url, headers } = siteServiceConfig(event, '/crossing/v2')
  try {
    return await $fetch<CrossingResult>(url, { headers, method: 'POST', body: entry, timeout: 5000 })
  }
  catch (error) {
    const statusCode = (error as { statusCode?: number }).statusCode
    if (statusCode === 507)
      throw createError({ statusCode, statusMessage: 'Leaderboard full' })
    if (statusCode === 409)
      throw createError({ statusCode: 409, statusMessage: 'Run already submitted' })
    throw createError({ statusCode: 503, statusMessage: 'Leaderboard unavailable' })
  }
}
