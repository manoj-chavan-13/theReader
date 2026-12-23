import { useEffect, useRef, useState } from 'react'
import { Play, Pause, SkipBack, SkipForward, X, Settings2 } from 'lucide-react'
import { pageLines, sentences, voicesFor, langOf } from './speech'

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null
const saved = (key, fallback) => localStorage[key] || fallback

export function useNarrator({ pdf, pages, turn, open }) {
  const [text, setText] = useState({}), [queue, setQueue] = useState([]), [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false), [word, setWord] = useState(null), [note, setNote] = useState('')
  const [voices, setVoices] = useState([]), [rate, setRate] = useState(() => Number(saved('voice:rate', 1)))
  const [chosen, setChosen] = useState(() => ({ en: saved('voice:en', ''), mr: saved('voice:mr', '') }))
  const cache = useRef(new Map()), run = useRef(0), keep = useRef(null), turning = useRef(false), live = useRef(false)
  live.current = playing
  const key = pages.join(',')

  useEffect(() => {
    if (!synth) return
    const load = () => setVoices(synth.getVoices())
    load(); synth.addEventListener('voiceschanged', load)
    return () => { synth.removeEventListener('voiceschanged', load); run.current++; synth.cancel() }
  }, [])

  const get = n => {
    if (!cache.current.has(n)) cache.current.set(n, pageLines(pdf, n))
    return cache.current.get(n)
  }
  const build = async (startPage, line) => {
    const out = []
    for (const n of pages) if (n >= startPage) out.push(...sentences((await get(n)).lines, n, n === startPage ? line : 0))
    return out
  }

  // whenever the pages on screen change, read their text; keep going if we were reading
  useEffect(() => {
    if (!open) return
    let current = true
    const carryOn = turning.current || live.current
    turning.current = false
    run.current++; synth?.cancel(); setWord(null)
    Promise.all(pages.map(get)).then(async found => {
      if (!current) return
      setText(Object.fromEntries(pages.map((n, i) => [n, found[i]])))
      const list = await build(pages[0], 0)
      if (!current) return
      setQueue(list); setAt(0)
      setNote(list.length ? '' : 'No readable text here. This page may be a scanned picture.')
      if (carryOn && !list.length) return advance()
      setPlaying(carryOn)
    }).catch(() => setNote('Could not read the text of this page.'))
    return () => { current = false }
  }, [key, open])

  useEffect(() => { if (!open) { run.current++; synth?.cancel(); setPlaying(false) } }, [open])

  function advance() {
    turning.current = true
    if (!turn()) { turning.current = false; setPlaying(false); setNote('You have reached the end of the book.') }
  }

  // speak one sentence at a time, so the subtitle always matches the voice
  useEffect(() => {
    if (!synth) return
    const id = ++run.current
    synth.cancel(); setWord(null)
    const now = queue[at]
    if (!playing || !now) return
    const lang = langOf(now.text), list = voicesFor(voices, lang), voice = list.find(v => v.name === chosen[lang]) || list[0]
    if (lang === 'mr' && voices.length && !voice) { setPlaying(false); return setNote('This device has no Marathi or Hindi voice installed. See your system speech settings, or try Microsoft Edge.') }
    const say = new SpeechSynthesisUtterance(now.text)
    say.voice = voice || null; say.lang = voice?.lang || (lang === 'mr' ? 'mr-IN' : 'en-IN'); say.rate = rate
    say.onboundary = e => { if (id === run.current && e.name === 'word') setWord([e.charIndex, e.charLength || now.text.slice(e.charIndex).split(/\s/)[0].length]) }
    say.onend = () => { if (id !== run.current) return; if (at + 1 < queue.length) setAt(at + 1); else advance() }
    say.onerror = e => { if (id === run.current && !['interrupted', 'canceled'].includes(e.error)) { setPlaying(false); setNote('The voice stopped. Press play, or choose another voice.') } }
    keep.current = say // some browsers drop an utterance that nothing refers to
    const timer = setTimeout(() => synth.speak(say), 60)
    return () => clearTimeout(timer)
  }, [queue, at, playing, rate, chosen, voices])

  return {
    text, queue, at, playing, word, note, voices, rate, chosen, supported: !!synth,
    toggle: () => { if (queue.length) { setNote(''); setPlaying(!playing) } },
    step: d => setAt(Math.max(0, Math.min(queue.length - 1, at + d))),
    from: async (page, line) => { const list = await build(page, line); setQueue(list); setAt(0); setNote(''); setPlaying(true) },
    setRate: r => { localStorage['voice:rate'] = r; setRate(r) },
    setVoice: (lang, name) => { localStorage['voice:' + lang] = name; setChosen(c => ({ ...c, [lang]: name })) },
  }
}

// Line targets laid over a page: tap one to start there, the spoken lines light up.
export function Lines({ narrator, page, ratio }) {
  const data = narrator.text[page]
  if (!data) return null
  const now = narrator.queue[narrator.at]
  const stop = e => e.stopPropagation()
  return (
    <div className="pointer-events-none absolute inset-0 m-auto" style={{ aspectRatio: data.ratio, maxWidth: '100%', maxHeight: '100%', ...(data.ratio >= ratio ? { width: '100%' } : { height: '100%' }) }}>
      {data.lines.map((l, i) => (
        <button key={i} aria-label={`Read from: ${l.text}`} title="Read from this line" onPointerDown={stop} onPointerUp={stop} onClick={() => narrator.from(page, i)} style={l.box}
          className={`pointer-events-auto absolute rounded-sm ${now?.page === page && now.lines.includes(i) ? 'bg-amber-300/45' : 'hover:bg-sky-400/25'}`} />
      ))}
    </div>
  )
}

export function Player({ narrator, panel, onClose }) {
  const [settings, setSettings] = useState(false)
  const { queue, at, playing, word, note, voices, rate, chosen } = narrator
  const now = queue[at]
  const icon = 'grid size-10 place-items-center rounded-full hover:bg-current/10 disabled:opacity-30'
  return (
    <section aria-label="Voice reader" className={`rise absolute inset-x-2 bottom-2 z-10 mx-auto max-w-3xl rounded-3xl border p-3 shadow-2xl ${panel}`}>
      <p className="mb-2 max-h-24 overflow-y-auto px-2 text-center font-serif text-xl leading-snug" lang={now ? langOf(now.text) : undefined}>
        {!narrator.supported ? 'This browser cannot read aloud.' : note ? <span className="text-base">{note}</span> : !now ? 'Finding the words…'
          : word ? <>{now.text.slice(0, word[0])}<mark className="rounded bg-amber-300 text-stone-950">{now.text.slice(word[0], word[0] + word[1])}</mark>{now.text.slice(word[0] + word[1])}</> : now.text}
      </p>
      <div className="flex items-center justify-center gap-2">
        <span className="mr-auto hidden w-24 text-xs opacity-60 sm:block">Tap any line to start there</span>
        <button className={icon} aria-label="Previous sentence" disabled={!at} onClick={() => narrator.step(-1)}><SkipBack size={19} /></button>
        <button className="grid size-12 place-items-center rounded-full bg-amber-500 text-stone-950 hover:bg-amber-400 disabled:opacity-40" aria-label={playing ? 'Pause' : 'Play'} disabled={!queue.length || !narrator.supported} onClick={narrator.toggle}>{playing ? <Pause size={22} /> : <Play size={22} />}</button>
        <button className={icon} aria-label="Next sentence" disabled={at >= queue.length - 1} onClick={() => narrator.step(1)}><SkipForward size={19} /></button>
        <div className="ml-auto flex w-24 justify-end">
          <button className={icon} aria-label="Voice settings" aria-expanded={settings} onClick={() => setSettings(!settings)}><Settings2 size={19} /></button>
          <button className={icon} aria-label="Stop listening" onClick={onClose}><X size={19} /></button>
        </div>
      </div>
      {settings && (
        <div className="mt-2 grid gap-2 border-t border-current/10 pt-3 text-sm sm:grid-cols-3">
          {[['en', 'English voice'], ['mr', 'मराठी आवाज']].map(([lang, name]) => {
            const list = voicesFor(voices, lang)
            return (
              <label key={lang} className="grid gap-1">{name}
                <select value={chosen[lang] || list[0]?.name || ''} onChange={e => narrator.setVoice(lang, e.target.value)} disabled={!list.length} className={`min-w-0 rounded-lg border p-1.5 ${panel}`}>
                  {!list.length && <option value="">Not installed</option>}
                  {list.map(v => <option key={v.name} value={v.name}>{v.name}</option>)}
                </select>
              </label>
            )
          })}
          <label className="grid gap-1">Speed {rate.toFixed(1)}×<input type="range" min="0.6" max="1.6" step="0.1" value={rate} onChange={e => narrator.setRate(Number(e.target.value))} className="accent-amber-500" /></label>
        </div>
      )}
    </section>
  )
}
