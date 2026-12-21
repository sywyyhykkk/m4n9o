import { crossingQuota } from '../utils/crossing-quota'
import { siteServiceConfig } from '../utils/clipboard'

const reads = crossingQuota()
const writes = crossingQuota()
const cookie = 'ridt-session'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  // A custom header forces cross-origin browsers through a preflight.
  const origin = getHeader(event, 'origin')
  if (getHeader(event, 'x-ridt') !== '1' || (origin && origin !== getRequestURL(event).origin))
    throw createError({ statusCode: 403, statusMessage: 'Invalid origin' })

  const length = Number(getHeader(event, 'content-length'))
  if (!(length > 0 && length <= 16384)) throw createError({ statusCode: 413 })
  const body = await readBody(event)
  if (typeof body?.action !== 'string') throw createError({ statusCode: 400 })
  const peer = event.node.req.socket.remoteAddress ?? 'unknown'
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer)
  const quota = body.action === 'view' ? reads : writes
  const retry = quota(getRequestIP(event, { xForwardedFor: local }) ?? peer)
  if (retry) {
    setHeader(event, 'Retry-After', retry)
    throw createError({ statusCode: 429, statusMessage: 'Try again in a minute' })
  }

  const { url, headers } = siteServiceConfig(event, '/ridt')
  const session = getCookie(event, cookie) ?? ''
  const response = await $fetch.raw<{ session?: string, error?: string }>(url, {
    method: 'POST',
    headers: { ...headers, 'x-ridt-session': /^[\w-]{43}$/.test(session) ? session : '' },
    body,
    ignoreResponseError: true,
    timeout: 8000,
  }).catch(() => { throw createError({ statusCode: 502, statusMessage: 'RIDT unavailable' }) })

  const { session: next, error, ...result } = response._data ?? {}
  if (!response.ok) throw createError({ statusCode: response.status, data: { error } })
  if (next !== undefined) {
    setCookie(event, cookie, next, {
      path: '/api/ridt', httpOnly: true, sameSite: 'strict',
      secure: getRequestURL(event).protocol === 'https:', maxAge: next ? 86400 : 0,
    })
  }
  return result
})
