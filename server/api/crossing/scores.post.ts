export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  limitCrossing(event, 'submit')
  const body = await readBody(event)
  if (!body || body.score !== undefined)
    throw createError({ statusCode: 400, statusMessage: 'Submit a replay' })
  const entry = await verifyCrossing(event, body.run, body.inputs, body.end)
  return submitCrossing(event, entry)
})
