export interface Review {
  hotel: string
  content: string
  date: string
  rating: number
  sample?: number
}

export interface Account {
  id: number
  name: string
  status: 'pending' | 'approved' | 'rejected' | 'admin'
  expires: number
}

export interface Dashboard {
  member: boolean
  user: Account | null
  hotels: string[]
  reviews: Review[]
  accounts?: Account[]
  logs?: { id: number, time: number, actor: string, event: string }[]
}

export const moods = ['Positive', 'Neutral', 'Negative'] as const
export type Mood = typeof moods[number]
export function sentiment({ rating }: Review): Mood {
  return rating > 30 ? 'Positive' : rating === 30 ? 'Neutral' : 'Negative'
}

export function counts(reviews: Review[]) {
  const totals = { Total: reviews.length, Positive: 0, Neutral: 0, Negative: 0 }
  for (const review of reviews) totals[sentiment(review)]++
  return totals
}

const skip = new Set('a an and are as at be been but by for from had has have i in is it its my of on or our that the there this to too us very was we were will with you'.split(' '))
export function terms(content: string) {
  return content.toLowerCase().match(/[a-z]{3,}/g)?.filter(word => !skip.has(word)) ?? []
}

export function frequencies(reviews: Review[]) {
  const words = new Map<string, number>()
  for (const review of reviews) {
    for (const word of terms(review.content)) words.set(word, (words.get(word) ?? 0) + 1)
  }
  return [...words].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
}

// Keep photo assignments independent of sorting and changes to review counts.
const covers = 'HEDJFKLABCIGM'
export function galleryItems(hotels: string[], reviews: Review[]) {
  const totals = new Map<string, number>()
  for (const r of reviews) totals.set(r.hotel, (totals.get(r.hotel) ?? 0) + 1)
  return hotels.map((name, index) => ({
    name, photo: '/ridt/hotel' + covers[index % covers.length] + '.jpg', count: totals.get(name) ?? 0,
  })).sort((a, b) => a.count - b.count)
}

export function dailyCounts(reviews: Review[]) {
  const series = new Map<string, ReturnType<typeof counts>>()
  for (const r of reviews) {
    const day = series.get(r.date) ?? counts([])
    day.Total++
    day[sentiment(r)]++
    series.set(r.date, day)
  }
  const dates = [...series.keys()].sort()
  const end = dates.at(-1)
  const recent = end
    ? Array.from({ length: 10 }, (_, i) => {
        const day = new Date(Date.parse(end) - (9 - i) * 86400000).toISOString().slice(0, 10)
        return series.get(day) ?? counts([])
      })
    : []
  return { dates, recent, values: dates.map(date => series.get(date)!) }
}
