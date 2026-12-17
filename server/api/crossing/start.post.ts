export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  limitCrossing(event, 'start')
  const body = await readBody(event)
  return startCrossing(event, body?.name)
})
