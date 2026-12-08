import type { CrossingScore } from '#shared/crossing'
import type { H3Event } from 'h3'

export async function crossingLeaderboard(event: H3Event, entry?: CrossingScore) {
  setHeader(event, 'Cache-Control', 'no-store')
  const { url, headers } = siteServiceConfig(event, '/crossing')
  try {
    return await $fetch<CrossingScore[]>(url, {
      headers,
      method: entry ? 'POST' : 'GET',
      body: entry,
      timeout: 5000,
    })
  }
  catch (error) {
    if ((error as { statusCode?: number }).statusCode === 400)
      throw createError({ statusCode: 400, statusMessage: 'Invalid name or score' })
    throw createError({ statusCode: 503, statusMessage: 'Leaderboard unavailable' })
  }
}
