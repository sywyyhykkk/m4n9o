import { playerName } from '#shared/crossing'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const name = playerName(body?.name)
  if (!name || !Number.isInteger(body?.score) || body.score < 0 || body.score > 1000000)
    throw createError({ statusCode: 400, statusMessage: 'Invalid name or score' })
  return crossingLeaderboard(event, { name, score: body.score })
})
