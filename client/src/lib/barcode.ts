export function normalizeBarcode(value: string): string {
  return value.trim().replace(/[\s-]+/g, '')
}

const CODE39: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  '$': 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn',
}

export function code39Svg(value: string): string {
  const content = normalizeBarcode(value)
    .toUpperCase()
    .replace(/[^0-9A-Z.\- $/+%]/g, '')

  if (!content) return ''

  const encoded = `*${content}*`
  const narrow = 2
  const wide = 6
  const height = 72
  const quietZone = 12
  let x = quietZone
  const rects: string[] = []

  for (const char of encoded) {
    const pattern = CODE39[char]
    if (!pattern) continue

    pattern.split('').forEach((moduleWidth, index) => {
      const width = moduleWidth === 'w' ? wide : narrow
      if (index % 2 === 0) {
        rects.push(`<rect x="${x}" y="0" width="${width}" height="${height}" fill="#111" />`)
      }
      x += width
    })

    x += narrow
  }

  const width = x + quietZone
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${rects.join('')}</svg>`
}

function ean13CheckDigit(twelveDigits: string): string {
  const sum = twelveDigits
    .split('')
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0)
  return String((10 - (sum % 10)) % 10)
}

export function generateInternalBarcode(existingBarcodes: Array<string | undefined>): string {
  const existing = new Set(existingBarcodes.filter(Boolean).map(barcode => normalizeBarcode(barcode ?? '')))

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const seed = `${Date.now()}${Math.floor(Math.random() * 1000)}`
    const base = `260${seed.replace(/\D/g, '').slice(-9).padStart(9, '0')}`
    const barcode = `${base}${ean13CheckDigit(base)}`
    if (!existing.has(barcode)) return barcode
  }

  const fallbackBase = `260${String(Date.now()).slice(-9).padStart(9, '0')}`
  return `${fallbackBase}${ean13CheckDigit(fallbackBase)}`
}

export function formatBarcodeDisplay(barcode: string | undefined | null): string {
  if (!barcode) return ''
  const trimmed = barcode.trim()
  // Check if it matches a 3-letter prefix followed by 5 digits (e.g. ELE00001)
  const match = trimmed.match(/^([A-Z]{3})(\d{5})$/i)
  if (match) {
    return `${match[1].toUpperCase()}-${match[2]}`
  }
  return trimmed
}

