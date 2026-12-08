export interface CrossingScore {
  name: string
  score: number
}

export function playerName(value: unknown): string {
  if (typeof value !== 'string') return ''
  const name = value.trim().normalize('NFC')
  // Match the score service's printable-character rule, including ordinary spaces.
  return [...name].length <= 20 && !/[\p{C}\p{Z}]/u.test(name.replaceAll(' ', '')) ? name : ''
}
