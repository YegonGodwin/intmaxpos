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

// Code 128-B supports the printable ASCII range used by IntMax internal and
// unit labels. It is denser than Code 39, which keeps labels legible at POS size.
const CODE128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'
]

export function code128Svg(value: string): string {
  const content = value.trim().replace(/[\r\n]/g, '')
  if (!content) return ''
  const values = [...content].map(char => Math.min(126, Math.max(32, char.charCodeAt(0))) - 32)
  let checksum = 104
  values.forEach((code, index) => { checksum += code * (index + 1) })
  const codes = [104, ...values, checksum % 103, 106]
  const module = 1.5
  const height = 72
  const quietZone = 12
  let x = quietZone
  const bars: string[] = []
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code]
    let isBar = true
    for (const widthUnits of pattern) {
      const width = Number(widthUnits) * module
      if (isBar) bars.push(`<rect x="${x}" y="0" width="${width}" height="${height}" fill="#111" />`)
      x += width
      isBar = !isBar
    }
  }
  const width = x + quietZone
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${bars.join('')}</svg>`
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
