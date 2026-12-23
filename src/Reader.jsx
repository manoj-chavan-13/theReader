import { useCallback, useEffect, useRef, useState } from 'react'
import { renderPage } from './pdf'
import { THEMES, isWide, range, spreadStart } from './layout'
import { colorOf } from './colors'
import { play } from './sound'
import SoundButton from './SoundButton.jsx'
import { useNarrator, Lines, Player } from './Narrator.jsx'
import { Menu, X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Bookmark, Maximize, ArrowLeft, Volume2 } from 'lucide-react'

const PANEL = { Studio: 'bg-white text-slate-900 border-slate-200', Light: 'bg-white text-slate-900 border-sky-100', Sepia: 'bg-[#fbf3e2] text-stone-900 border-amber-200', Dark: 'bg-[#131a2b] text-slate-100 border-white/10' }
const SWATCH = { Studio: '#d9d9dd', Light: '#e6f0ff', Sepia: '#f1d9a8', Dark: '#171a3a' }
const VIEWS = { two: 'Two pages', one: 'One page', width: 'Fit width' }
const KEYS = [['← →, Space', 'Turn page'], ['Home, End', 'First, last page'], ['G', 'Go to page'], ['+  −  0', 'Zoom in, out, reset'], ['V', 'Change view'], ['T', 'Change theme'], ['B', 'Save page'], ['F', 'Full screen'], ['M, Esc', 'Open, close menu']]
const read = (key, fallback) => { try { return JSON.parse(localStorage[key]) ?? fallback } catch { return fallback } }
const next = (obj, k) => { const a = Object.keys(obj); return a[(a.indexOf(k) + 1) % a.length] }

export default function Reader({ pdf, book, onClose, onFinish, initial }) {
  const total = book.pages, RATIO = book.ratio, pageKey = 'page:' + book.id, markKey = 'marks:' + book.id
  const [page, setPage] = useState(() => Number(localStorage[pageKey]) || 1)
  const [theme, setTheme] = useState(() => THEMES[read('look')] ? read('look') : 'Studio')
  const [view, setView] = useState(() => VIEWS[read('view')] ? read('view') : 'two')
  const [marks, setMarks] = useState(() => read(markKey, []))
  const [wide, setWide] = useState(isWide), [zoom, setZoom] = useState(1), [menu, setMenu] = useState(false)
  const [flip, setFlip] = useState(null), [srcs, setSrcs] = useState(initial || {}), [jump, setJump] = useState('')
  const [error, setError] = useState(''), [retry, setRetry] = useState(0)
  const [tab, setTab] = useState('contents')
  const cache = useRef(new Map()), input = useRef(null), stage = useRef(null), downX = useRef(0)
  const [toc, setToc] = useState([]), [listen, setListen] = useState(false)
  useEffect(() => { // chapter list, when the PDF has one
    const walk = async (items, depth) => {
      const out = []
      for (const item of items || []) {
        try {
          const dest = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest
          if (dest) out.push({ title: item.title, depth, page: (typeof dest[0] === 'number' ? dest[0] : await pdf.getPageIndex(dest[0])) + 1 })
        } catch { /* skip broken entries */ }
        if (depth < 1) out.push(...await walk(item.items, depth + 1))
      }
      return out
    }
    pdf.getOutline().then(o => walk(o, 0)).then(setToc).catch(() => {})
  }, [pdf])
  const step = view === 'two' && wide ? 2 : 1
  const [lo, hi] = range(total), align = n => spreadStart(n, total, step)
  const first = align(page), last = Math.min(hi, first + step - 1)
  const visible = () => [step === 2 ? first : first - 1 >= lo ? first - 1 : null, step === 2 ? (first + 1 <= hi ? first + 1 : null) : first]

  const load = useCallback(n => {
    if (n < 1 || n > total || cache.current.has(n)) return cache.current.get(n)
    const job = renderPage(pdf, n, 1300).then(async blob => {
      const url = URL.createObjectURL(blob), img = new Image()
      img.src = url
      await img.decode().catch(() => {})
      if (cache.current.get(n) === job) setSrcs(s => ({ ...s, [n]: url }))
      return url
    })
    job.catch(() => cache.current.delete(n))
    cache.current.set(n, job)
    return job
  }, [pdf, total])

  useEffect(() => {
    localStorage[pageKey] = first; setError(''); stage.current.scrollTo(0, 0)
    const range = (from, count) => Array.from({ length: count }, (_, i) => load(from + i))
    let live = true
    // visible pages first, then two turns ahead and one back
    Promise.all(range(first, step))
      .then(() => live && Promise.all([...range(first + step, step), ...range(first - step, step)]))
      .catch(() => live && setError('Could not draw this page.'))
    for (const [n, job] of cache.current) if (Math.abs(n - first) > 6) {
      cache.current.delete(n); job.then(URL.revokeObjectURL, () => {}); setSrcs(s => ({ ...s, [n]: undefined }))
    }
    return () => { live = false }
  }, [first, step, retry, load])
  useEffect(() => () => cache.current.forEach(j => j.then(URL.revokeObjectURL, () => {})), [])
  useEffect(() => { localStorage.look = JSON.stringify(theme); localStorage.view = JSON.stringify(view); localStorage[markKey] = JSON.stringify(marks) }, [theme, view, marks])
  useEffect(() => { stage.current.focus() }, [])

  // The page number changes at once. The turn is only decoration, and only for ready neighbouring pages.
  function go(n) {
    if (n === first + step && n > hi) return onFinish(visible()) // next on the last page closes the book
    const to = align(n)
    if (to === first) return
    play('page')
    const ready = Math.abs(to - first) === step && srcs[to] && srcs[first] && !matchMedia('(prefers-reduced-motion: reduce)').matches
    setFlip(ready && view !== 'width' ? { from: first, to, step } : null)
    setPage(to)
  }
  const narrator = useNarrator({
    pdf, open: listen, pages: Array.from({ length: last - first + 1 }, (_, i) => first + i),
    turn: () => { if (first + step > hi) return false; go(first + step); return true },
  })
  const marked = marks.includes(first)
  const save = () => { play('place'); setMarks(marked ? marks.filter(m => m !== first) : [...marks, first].sort((a, b) => a - b)) }
  const scale = d => { setFlip(null); setZoom(z => d ? Math.min(3, Math.max(1, z + d)) : 1) }
  const changeView = v => { setFlip(null); setZoom(1); setView(v) }
  const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()

  useEffect(() => {
    const keys = e => {
      const k = e.key.toLowerCase()
      if (k === 'escape') { setMenu(false); return stage.current.focus() }
      if (e.ctrlKey || e.metaKey) { return }
      if (e.altKey || e.target.tagName === 'INPUT' || (k === ' ' && e.target.tagName === 'BUTTON')) return
      const run = {
        arrowright: () => go(first + step), pagedown: () => go(first + step), ' ': () => go(first + step),
        arrowleft: () => go(first - step), pageup: () => go(first - step), home: () => go(1), end: () => go(hi),
        '+': () => scale(.25), '=': () => scale(.25), '-': () => scale(-.25), 0: () => scale(0),
        v: () => changeView(next(VIEWS, view)), t: () => setTheme(next(THEMES, theme)), b: save, f: full,
        m: () => setMenu(!menu), g: () => { setMenu(true); setTimeout(() => input.current?.focus()) },
      }[k]
      if (run) { e.preventDefault(); if (!e.repeat) run() }
    }
    const resize = () => { setFlip(null); setWide(isWide()) }
    const events = { keydown: keys, resize }
    Object.entries(events).forEach(([k, f]) => addEventListener(k, f))
    return () => Object.entries(events).forEach(([k, f]) => removeEventListener(k, f))
  })

  const sheet = n => (
    <div className="relative grid h-full w-full place-items-center bg-white" style={n > hi ? { background: colorOf(book.id), boxShadow: 'inset 0 0 0 10px rgb(0 0 0 / .15)' } : undefined}>
      {srcs[n] ? <img key={n} src={srcs[n]} decoding="sync" alt={`Page ${n}`} draggable="false" className="pointer-events-none h-full w-full object-contain" />
        : n <= hi && !error && <span className="size-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-500" />}
      {listen && !flip && n >= first && n <= last && <Lines narrator={narrator} page={n} ratio={RATIO} />}
    </div>
  )
  const two = step === 2, fwd = flip && flip.to > flip.from
  const left = flip ? (two ? (fwd ? flip.from : flip.to) : (fwd ? flip.to : flip.from)) : first
  const right = flip ? (fwd ? flip.to : flip.from) + 1 : first + 1
  const leaf = flip && (two
    ? (fwd ? ['left-1/2 w-1/2 origin-left turn-next', flip.from + 1, flip.to] : ['left-0 w-1/2 origin-right turn-prev', flip.from, flip.to + 1])
    : ['left-0 w-full origin-left ' + (fwd ? 'turn-next' : 'turn-back'), fwd ? flip.from : flip.to])
  const width = view === 'width' ? 'min(100cqw, 1100px)' : `min(100cqw, ${100 * RATIO * step}cqh)`

  const icon = 'grid size-10 shrink-0 place-items-center rounded-full transition hover:bg-current/10 disabled:opacity-30'
  const chip = on => `rounded-xl border px-2 py-2 text-sm transition ${on ? 'border-amber-500 bg-amber-500/15 font-semibold' : 'border-current/15 hover:bg-current/10'}`
  const label = 'mb-2 text-[11px] font-semibold uppercase tracking-[.18em] opacity-60'
  const panel = PANEL[theme]

  return (
    <div className={`fade-in fixed inset-0 z-40 select-none overflow-hidden ${THEMES[theme]}`}>
      <div ref={stage} tabIndex="-1" className={`flex h-full w-full overflow-auto px-4 pt-4 outline-none md:px-16 ${listen ? 'pb-48' : 'pb-4'}`} style={{ containerType: 'size' }}>
        <div className={`relative m-auto flex shrink-0 perspective-[2500px] ${zoom === 1 ? 'touch-pan-y' : ''}`}
          style={{ aspectRatio: RATIO * step, width: `calc(${width} * ${zoom})` }}
          onPointerDown={e => { downX.current = e.clientX }}
          onPointerUp={e => {
            if (zoom !== 1) return
            const dx = e.clientX - downX.current, box = e.currentTarget.getBoundingClientRect()
            if (view === 'width' && Math.abs(dx) <= 40) return
            const forward = Math.abs(dx) > 40 ? dx < 0 : e.clientX > box.left + box.width / 2
            go(first + (forward ? step : -step))
          }}>
          <div className="fade-in absolute -z-20 rounded-md shadow-[0_30px_40px_-8px_rgba(0,0,0,.5)]" style={{ inset: '-7px -24px', background: colorOf(book.id) }} />
          {[['right-full', (first - lo) / (hi - lo || 1)], ['left-full', 1 - (first - lo) / (hi - lo || 1)]].map(([side, part]) => <div key={side} className={`fade-in pages absolute inset-y-0 -z-10 ${side}`} style={{ width: 3 + 15 * part }} />)}
          <div className="flex-1">{sheet(left)}</div>
          {theme === 'Sepia' && <div className="pointer-events-none absolute inset-0 z-10 bg-[#f4e8cc] mix-blend-multiply" />}
          {two && <div className="flex-1">{sheet(right)}</div>}
          {two && <div className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-[9%] -translate-x-1/2 bg-[linear-gradient(90deg,transparent,rgba(0,0,0,.06)_30%,rgba(0,0,0,.3)_50%,rgba(255,255,255,.3)_53%,rgba(0,0,0,.08)_70%,transparent)]" />}
          {leaf && (
            <div key={`${flip.from}-${flip.to}`} className={`absolute inset-y-0 transform-3d ${leaf[0]}`} onAnimationEnd={() => setFlip(null)}>
              <div className="absolute inset-0 backface-hidden">{sheet(leaf[1])}</div>
              <div className="absolute inset-0 rotate-y-180 backface-hidden">{leaf[2] ? sheet(leaf[2]) : <div className="h-full bg-stone-100" />}</div>
            </div>
          )}
        </div>
      </div>

      <button className={`absolute left-3 top-3 z-10 rounded-full border p-2.5 shadow-lg transition hover:scale-110 ${panel}`} aria-label="Back" title="Close book" onClick={() => onClose(visible())}><span className="flex"><ArrowLeft size={20} /></span></button>
      <button className={`absolute right-3 top-3 z-10 rounded-full border px-4 py-2 font-semibold shadow-lg transition hover:scale-105 ${panel}`} aria-expanded={menu} title="Menu (M)" onClick={() => setMenu(!menu)}><span className="flex items-center gap-2"><Menu size={18} />Menu</span></button>

      <SoundButton className={`absolute right-32 top-3 z-10 grid size-10 place-items-center rounded-full border shadow-lg transition hover:scale-105 ${panel}`} />

      {listen ? <Player narrator={narrator} panel={panel} onClose={() => setListen(false)} />
        : <button className={`absolute bottom-3 right-3 z-10 rounded-full border px-4 py-2 font-semibold shadow-lg transition hover:scale-105 ${panel}`} onClick={() => setListen(true)}><span className="flex items-center gap-2"><Volume2 size={18} />Listen</span></button>}
      {error && <p role="alert" className="absolute inset-x-4 top-16 z-10 rounded-lg bg-red-700 p-3 text-center text-white">{error} <button className="underline" onClick={() => setRetry(retry + 1)}>Retry</button></p>}

      {menu && <>
        <div className="fade-in absolute inset-0 z-20 bg-black/40" onClick={() => setMenu(false)} />
        <aside aria-label="Reader menu" className={`slide-in absolute inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l shadow-2xl ${panel}`}>
          <div className="flex items-start gap-3 border-b border-current/10 p-4">
            <img src={book.cover} alt="" className="h-16 rounded shadow" />
            <div className="min-w-0 flex-1">
              <b className="line-clamp-2 font-serif text-xl leading-tight">{book.title}</b>
              <p className="mt-1 text-xs opacity-60">Page {first} of {total} · {Math.round(first / total * 100)}%</p>
              <div className="mt-1.5 h-1 rounded-full bg-current/10"><div className="h-full rounded-full bg-amber-500" style={{ width: `${first / total * 100}%` }} /></div>
            </div>
            <button className={icon} aria-label="Close menu" onClick={() => { setMenu(false); stage.current.focus() }}><X size={20} /></button>
          </div>

          <div className="grid flex-1 content-start gap-5 overflow-y-auto p-4">
            <div className="grid grid-cols-3 gap-2">
              <button className={`${chip(false)} flex items-center justify-center disabled:opacity-30`} disabled={first === lo} onClick={() => go(first - step)} aria-label="Previous page"><ChevronLeft size={18} /></button>
              <button className={`${chip(marked)} flex items-center justify-center gap-1.5`} aria-pressed={marked} onClick={save}><Bookmark size={16} className={marked ? 'fill-amber-500 text-amber-500' : ''} />{marked ? 'Saved' : 'Save'}</button>
              <button className={`${chip(false)} flex items-center justify-center`} onClick={() => go(first + step)} aria-label={last === hi ? 'Close book' : 'Next page'}><ChevronRight size={18} /></button>
            </div>
            <form onSubmit={e => { e.preventDefault(); if (jump) { go(Number(jump)); setMenu(false) } setJump(''); stage.current.focus() }}>
              <p className={label}>Go to page</p>
              <div className="flex gap-2">
                <input ref={input} type="number" min="1" max={total} value={jump} onChange={e => setJump(e.target.value)} placeholder={`1 – ${total}`} aria-label="Page number" className="min-w-0 flex-1 rounded-xl border border-current/15 bg-transparent px-3 py-2" />
                <button className="rounded-xl bg-amber-500 px-5 font-semibold text-stone-950 hover:bg-amber-400">Go</button>
              </div>
            </form>
            <div>
              <p className={label}>Layout</p>
              <div className="grid grid-cols-3 gap-2">{Object.entries(VIEWS).map(([k, name]) => <button key={k} className={chip(view === k)} aria-pressed={view === k} onClick={() => changeView(k)}>{name}</button>)}</div>
              {view === 'two' && !wide && <p className="mt-1.5 text-xs opacity-60">Turn your screen sideways or widen the window to see two pages.</p>}
            </div>
            <div>
              <p className={label}>Theme</p>
              <div className="grid grid-cols-4 gap-2">{Object.keys(THEMES).map(t => <button key={t} className={`${chip(theme === t)} flex flex-col items-center gap-1.5`} aria-pressed={theme === t} onClick={() => setTheme(t)}><i className="size-6 rounded-full border border-current/20" style={{ background: SWATCH[t] }} />{t}</button>)}</div>
            </div>
            <div>
              <p className={label}>Zoom</p>
              <div className="flex items-center gap-2 rounded-xl border border-current/15 p-1">
                <button className={icon} disabled={zoom <= 1} onClick={() => scale(-.25)} aria-label="Zoom out"><ZoomOut size={18} /></button>
                <button className="flex-1 py-2 text-sm font-semibold tabular-nums" onClick={() => scale(0)} title="Reset zoom">{Math.round(zoom * 100)}%</button>
                <button className={icon} disabled={zoom >= 3} onClick={() => scale(.25)} aria-label="Zoom in"><ZoomIn size={18} /></button>
              </div>
              {document.fullscreenEnabled && <button className={`${chip(false)} mt-2 flex w-full items-center justify-center gap-2`} onClick={full}><Maximize size={16} />Full screen</button>}
            </div>
            <div>
              <div className="mb-2 flex gap-4 border-b border-current/10">
                {[['contents', 'Contents'], ['saved', `Saved (${marks.length})`], ['keys', 'Shortcuts']].map(([k, name]) => <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 pb-2 text-sm ${tab === k ? 'border-amber-500 font-semibold' : 'border-transparent opacity-60'}`}>{name}</button>)}
              </div>
              {tab === 'contents' && (toc.length ? <ul>{toc.map((t, i) => <li key={i}><button className="flex w-full justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-current/10" style={{ paddingLeft: 8 + t.depth * 14 }} onClick={() => { go(t.page); setMenu(false) }}><span>{t.title}</span><span className="opacity-60">{t.page}</span></button></li>)}</ul> : <p className="text-sm opacity-60">This PDF has no chapter list.</p>)}
              {tab === 'saved' && (marks.length ? <div className="flex flex-wrap gap-2">{marks.map(m => <button key={m} className={chip(m === first)} onClick={() => { go(m); setMenu(false) }}>Page {m}</button>)}</div> : <p className="text-sm opacity-60">No saved pages. Use Save above or press B.</p>)}
              {tab === 'keys' && <dl className="grid grid-cols-2 gap-y-1.5 text-sm">{KEYS.map(([k, d]) => [<dt key={k} className="font-semibold">{k}</dt>, <dd key={d} className="opacity-70">{d}</dd>])}</dl>}
            </div>
          </div>

          <div className="border-t border-current/10 p-4">
            <button className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-500 py-3 font-semibold text-stone-950 hover:bg-amber-400" onClick={() => onClose(visible())}><ArrowLeft size={17} />Close book</button>
          </div>
        </aside>
      </>}
    </div>
  )
}
