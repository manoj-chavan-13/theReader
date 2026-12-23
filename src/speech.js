// Reading aloud: pull the text lines out of a PDF page, cut them into sentences, pick a voice.
import { Util } from 'pdfjs-dist'

export const langOf = text => /[\u0900-\u097F]/.test(text) ? 'mr' : 'en'

export async function pageLines(pdf, n) {
  const page = await pdf.getPage(n), view = page.getViewport({ scale: 1 })
  const { items } = await page.getTextContent()
  const lines = []
  let line = null
  for (const item of items) {
    if (!item.str) continue
    const t = Util.transform(view.transform, item.transform)
    const x = t[4], y = t[5], h = Math.hypot(t[2], t[3]) || 10
    // a new line starts when the height changes or the text jumps to another column
    if (!line || Math.abs(y - line.y) > h * .6 || x < line.end - h * 2 || x > line.end + h * 5) {
      if (!item.str.trim()) continue
      lines.push(line = { text: '', x, y, h, end: x })
    } else if (x - line.end > h * .2 && !/\s$/.test(line.text)) line.text += ' '
    line.text += item.str
    line.end = Math.max(line.end, x + item.width)
    line.h = Math.max(line.h, h)
  }
  return {
    ratio: view.width / view.height,
    lines: lines.map(l => ({
      text: l.text.normalize('NFC').replace(/\s+/g, ' ').trim(),
      box: { left: `${l.x / view.width * 100}%`, top: `${(l.y - l.h) / view.height * 100}%`, width: `${(l.end - l.x) / view.width * 100}%`, height: `${l.h * 1.3 / view.height * 100}%` },
    })).filter(l => l.text),
  }
}

const MAX = 220 // long utterances get cut off by some browsers

// Sentences for one page, starting exactly at line `from`.
export function sentences(lines, page, from = 0) {
  const out = []
  let text = '', used = []
  const flush = () => { if (/[\p{L}\p{N}]/u.test(text)) out.push({ text: text.trim(), page, lines: used }); text = ''; used = [] }
  for (let i = from; i < lines.length; i++) {
    // split after . ! ? and the Devanagari danda, but not inside numbers like 3.5
    for (const piece of lines[i].text.split(/(?<=[.!?।॥]["'”’)]?)\s+/)) {
      if (text.length + piece.length > MAX) flush()
      if (/\p{L}-$/u.test(text)) text = text.slice(0, -1) + piece
      else text += (text ? ' ' : '') + piece
      if (!used.includes(i)) used.push(i)
      if (/[.!?।॥]["'”’)]?$/.test(piece)) flush()
    }
    // headings have no full stop, so give them their own breath
    const next = lines[i + 1]
    if (next && lines[i].text.length < 30 && !/[,;:-]$/.test(lines[i].text) && /^[\p{Lu}\u0900-\u097F]/u.test(next.text)) flush()
  }
  flush()
  return out
}

// Natural and neural voices sound closest to a person, so they come first.
const score = v => (/natural|neural/i.test(v.name) ? 8 : 0) + (/online|premium|enhanced/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (/[-_]IN/i.test(v.lang) ? 1 : 0)
export function voicesFor(all, lang) {
  const of = code => all.filter(v => v.lang.toLowerCase().startsWith(code)).sort((a, b) => score(b) - score(a))
  if (lang === 'en') return of('en')
  const marathi = of('mr')
  return marathi.length ? marathi : of('hi') // a Hindi voice can still read Devanagari
}
