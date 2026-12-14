export default defineEventHandler(event => {
  setHeader(event, 'Cache-Control', 'no-store')
  return crossingLeaderboard(event, getQuery(event).season === 'classic')
})
