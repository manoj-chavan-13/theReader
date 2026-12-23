import RoomControls from './RoomControls'
import { useEffect, useRef, useState } from 'react'
import { Upload, Search, Heart, Trash2, Pencil, Check, ChevronLeft, ChevronRight, List, X, Undo2 } from 'lucide-react'
import { allBooks, putBook, removeBook } from './db'
import { openPdf, renderPage } from './pdf'
import Reader from './Reader.jsx'
import Intro from './brand/Intro.jsx'
import { Wordmark } from './brand/Logo.jsx'
import { spreadStep, spreadStart } from './layout'
import { World, LAST } from './world/World'
import { play, needsTap, unlock, setMuted, listenForClicks } from './sound'
import SoundButton from './SoundButton.jsx'

const dataUrl = blob => new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(blob) })
const pageOf = b => Number(localStorage['page:' + b.id]) || 1
const percent = b => Math.round(pageOf(b) / b.pages * 100)
const forget = id => { localStorage.removeItem('page:' + id); localStorage.removeItem('marks:' + id) }
const STOPS = ['Home', 'Almari', 'Reading desk']
const pill = 'pointer-events-auto inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 font-semibold transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-amber-300'
const gold = `${pill} bg-amber-300 text-stone-950 shadow-lg shadow-black/30 hover:bg-amber-200`
const ghost = `${pill} border border-white/25 bg-black/30 text-white hover:bg-white/15`
const round = 'pointer-events-auto grid size-10 shrink-0 place-items-center rounded-full border border-white/20 bg-[#0f1a17]/85 text-white hover:bg-white/20 disabled:opacity-30'

export default function App() {
  const [books, setBooks] = useState([]), [loaded, setLoaded] = useState(false), [current, setCurrent] = useState(null), [status, setStatus] = useState('')
  const [query, setQuery] = useState(''), [sort, setSort] = useState('recent'), [favOnly, setFavOnly] = useState(false)
  const [station, setStation] = useState(0), [heldId, setHeld] = useState(null), [busy, setBusy] = useState(false), [hover, setHover] = useState('')
  const [look, setLook] = useState(null), [almariOpen, setAlmariOpen] = useState(true)
  const [shelf, setShelf] = useState({ page: 0, pages: 1, matches: 0 }), [dragging, setDragging] = useState(false), [list, setList] = useState(false)
  const [edit, setEdit] = useState(null), [removed, setRemoved] = useState(null), [finished, setFinished] = useState('')
  const [ready, setReady] = useState(false), [open, setOpen] = useState(false), [flat, setFlat] = useState(false)
  const [intro, setIntro] = useState(true), [gate, setGate] = useState(needsTap)
  useEffect(listenForClicks, [])
  const canvas = useRef(null), world = useRef(null), panels = useRef([]), rail = useRef(null), booksRef = useRef([]), leaving = useRef(false), timer = useRef(0)
  booksRef.current = books

  const refresh = () => allBooks().then(setBooks).catch(() => setStatus('This browser is blocking local storage.')).finally(() => setLoaded(true))

  async function discarded(id) {
    const book = booksRef.current.find(b => b.id === id)
    clearTimeout(timer.current)
    setRemoved(old => { if (old) forget(old.id); return book })
    await removeBook(id); await refresh()
    timer.current = setTimeout(() => setRemoved(old => { if (old) forget(old.id); return null }), 8000)
  }
  const undo = async () => { clearTimeout(timer.current); const book = removed; setRemoved(null); await putBook(book); refresh() }

  // Dragged to a different shelf: remember which row it belongs on.
  async function reshelved(id, row) {
    const book = booksRef.current.find(b => b.id === id)
    if (!book || book.shelf === row) return
    await putBook({ ...book, shelf: row }); await refresh()
  }

  // Build the room once the lettering font is available, so spines are drawn with it.
  useEffect(() => {
    let dead = false
    const font = Promise.race([document.fonts.load('600 52px Newsreader'), new Promise(r => setTimeout(r, 2500))]).catch(() => {})
    refresh()
    font.then(async () => {
      if (dead) return
      try {
        world.current = new World(canvas.current, {
          station: setStation, look: setLook, almari: setAlmariOpen, held: id => { setHeld(id); setEdit(null) }, busy: setBusy, hover: setHover, shelf: setShelf, dragging: setDragging,
          discard: discarded, reshelf: reshelved, finished: title => { play('chime'); setFinished(title); setTimeout(() => setFinished(''), 3500) },
          // Panels slide sideways with the camera. Styled directly, to avoid re-rendering every frame.
          frame: (p, isBusy) => {
            panels.current.forEach((el, i) => {
              if (!el) return
              const away = i - p, o = Math.max(0, 1 - Math.abs(away) * 2.2)
              el.style.transform = `translate3d(${away * 70}vw,0,0)`
              el.style.opacity = o; el.style.visibility = o > .01 ? 'visible' : 'hidden'
              el.inert = o < .5 || (isBusy && i !== 1)
            })
            if (rail.current) rail.current.style.width = `${p / LAST * 100}%`
          },
        })
      } catch (e) { console.error(e); setFlat(true); setList(true) }
      if (!dead) setReady(true)
    })
    return () => { dead = true; world.current?.dispose(); world.current = null }
  }, [])

  useEffect(() => {
    if (!ready || !loaded) return
    // hold the room still (and the doors shut) while the logo animation plays
    if (intro) { world.current?.run(false); world.current?.frame(performance.now()); return }
    world.current?.run(true)
    // the interface appears as the doors finish opening
    if (!world.current) { setOpen(true); return }
    const wait = setTimeout(() => { world.current?.start() }, 350), show = setTimeout(() => setOpen(true), 1800)
    return () => { clearTimeout(wait); clearTimeout(show) }
  }, [ready, loaded, intro])
  useEffect(() => { if (ready) world.current?.setBooks(books, { query, fav: favOnly, sort }) }, [ready, books, query, favOnly, sort])

  const update = async book => { await putBook(book); await refresh() }
  const go = n => { setList(false); world.current?.go(n) }

  async function add(files) {
    const failed = [], added = []
    if (!files.length) return
    go(1)
    for (const file of files) {
      setStatus(`Adding ${file.name}…`)
      try {
        const pdf = await openPdf(file), box = (await pdf.getPage(1)).getViewport({ scale: 1 })
        const cover = await dataUrl(await renderPage(pdf, 1, 420))
        const id = crypto.randomUUID()
        await putBook({ id, title: file.name.replace(/\.pdf$/i, ''), file, cover, pages: pdf.numPages, ratio: box.width / box.height, added: Date.now() })
        added.push(id)
        pdf.destroy()
      } catch (e) { failed.push(`${file.name}: ${e.name === 'PasswordException' ? 'password protected' : e.name === 'QuotaExceededError' ? 'not enough storage' : 'could not be opened as a PDF'}`) }
    }
    setStatus(failed.join('. ')); setQuery(''); setFavOnly(false); await refresh()
  }

  const shots = async (pdf, numbers) => Promise.all(numbers.map(n => n ? renderPage(pdf, n, 900).then(dataUrl) : undefined))

  // Take the book to the desk, open it there, then hand over to the reader.
  async function read(book) {
    if (leaving.current) return
    leaving.current = true; setList(false); setStatus('')
    try {
      if (book.done && pageOf(book) >= book.pages - 1) localStorage['page:' + book.id] = 1
      const pdf = await openPdf(book.file), step = spreadStep(), first = spreadStart(pageOf(book), book.pages, step)
      const second = step === 2 && first + 1 < book.pages ? first + 1 : null
      // draw the pages while the book is being carried
      const drawing = shots(pdf, step === 2 ? [first, second] : [first > 2 ? first - 1 : null, first])
      await world.current?.read(book.id, drawing.catch(() => []))
      const [a, b] = await drawing
      const initial = step === 2 ? { [first]: a, ...(second && { [second]: b }) } : { [first]: b }
      const opened = { ...book, opened: Date.now() }
      world.current?.run(false)
      setCurrent({ book: opened, pdf, initial })
      update(opened)
    } catch (e) { console.error(e); setStatus('Could not open this book.') }
    leaving.current = false
  }

  async function leave(done, [left, right]) {
    if (leaving.current) return
    leaving.current = true
    const { book, pdf } = current
    if (done) { localStorage['page:' + book.id] = book.pages; await update({ ...book, done: true }) }
    const [a, b] = await shots(pdf, [left, right]).catch(() => [])
    pdf.destroy(); setCurrent(null)
    world.current?.run(true)
    await world.current?.giveBack(book.id, { left: a, right: b }, done)
    leaving.current = false
  }

  const held = books.find(b => b.id === heldId)
  const last = books.filter(b => b.opened).sort((a, b) => b.opened - a.opened)[0]
  const shown = books.filter(b => (!favOnly || b.fav) && b.title.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : (b.opened || b.added) - (a.opened || a.added))
  const picker = <input type="file" accept="application/pdf,.pdf" multiple className="sr-only" onChange={e => { add([...e.target.files]); e.target.value = '' }} />
  const panel = i => ({ ref: el => { panels.current[i] = el }, style: { visibility: 'hidden' } })

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#14201d] text-stone-200" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!current) add([...e.dataTransfer.files]) }}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing" aria-label="3D reading room with your almari and reading desk" />
      <div className="vignette pointer-events-none absolute inset-0" />

      <header className={`absolute inset-x-0 top-0 z-20 flex items-center gap-3 px-4 py-4 md:px-8 ${open ? 'slide-in' : 'opacity-0'}`}>
        <button onClick={() => go(0)} aria-label="the reader, home" className="shrink-0 text-[#f4ead5]"><Wordmark className="h-7 w-auto md:h-9" /></button>
        <nav className={`ml-auto ${look ? 'invisible' : ''} flex gap-1 rounded-full border border-white/15 bg-[#0f1a17]/85 p-1`} aria-label="Main">
          {STOPS.map((n, i) => <button key={n} onClick={() => go(i)} disabled={busy || !!heldId} aria-current={station === i ? 'page' : undefined}
            className={`rounded-full px-3 py-1.5 text-sm transition md:px-4 ${station === i ? 'bg-amber-300 font-semibold text-stone-950' : 'text-stone-200 hover:bg-white/10'} ${i === 2 ? 'max-[420px]:hidden' : ''}`}>{i === 2 ? <><span className="md:hidden">Desk</span><span className="hidden md:inline">{n}</span></> : n}</button>)}
        </nav>
        <SoundButton className={round} />
      </header>

      {/* Home */}
      <section {...panel(0)} hidden={!!look} className="pointer-events-none absolute inset-0 flex items-end px-5 pb-24 md:items-center md:px-14 md:pb-0">
        <div className={`max-w-xl ${open ? 'hero-in' : 'opacity-0'}`}>
          <h1 className="font-serif text-5xl leading-[.98] tracking-tight text-white drop-shadow-lg md:text-7xl"><span>A quiet shelf</span><span><em className="text-amber-100">for every book.</em></span></h1>
          <p className="mt-5 max-w-md text-base text-stone-200 drop-shadow md:text-lg">Walk to the almari, take a book in your hands, carry it to the desk and read.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button className={gold} onClick={() => go(1)}>Walk to the almari<ChevronRight size={18} /></button>
            <label className={`${ghost} cursor-pointer`}><Upload size={18} />Add PDF{picker}</label>
          </div>
          {last && (
            <button onClick={() => read(last)} disabled={busy} className="pointer-events-auto mt-6 flex items-center gap-4 rounded-2xl border border-white/15 bg-[#0f1a17]/85 p-3 pr-6 text-left transition hover:translate-x-1">
              <img src={last.cover} alt="" className="h-16 rounded shadow" />
              <span><span className="block text-xs text-amber-200">Continue reading</span><b className="block max-w-52 truncate font-serif text-lg text-white">{last.title}</b><span className="text-xs">Page {pageOf(last)} of {last.pages}</span></span>
            </button>
          )}
        </div>
      </section>

      {/* Almari */}
      <section {...panel(1)} hidden={!!look} className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end px-3 pb-16">
        {!held && !busy && !dragging && (
          <div className="flex max-w-full flex-col items-center gap-2">
            <p className="rounded-full bg-[#0f1a17]/85 px-4 py-1 text-center text-sm">
              {hover || (!books.length ? 'Your almari is empty. Add a PDF to place your first book.' : !shelf.matches ? 'No books match your search.' : 'Tap a book to take it out. Drag it to another shelf to move it, or into the basket to remove it.')}
            </p>
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-3xl border border-white/15 bg-[#0f1a17]/80 p-2">
              {shelf.pages > 1 && <><button className={round} aria-label="Previous shelves" disabled={!shelf.page} onClick={() => world.current.setShelfPage(shelf.page - 1)}><ChevronLeft size={18} /></button><span className="text-sm tabular-nums">{shelf.page + 1}/{shelf.pages}</span><button className={round} aria-label="Next shelves" disabled={shelf.page >= shelf.pages - 1} onClick={() => world.current.setShelfPage(shelf.page + 1)}><ChevronRight size={18} /></button></>}
              <label className="flex items-center gap-2 rounded-full border border-white/20 bg-black/30 px-3 py-2"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search books" aria-label="Search books" className="w-28 bg-transparent outline-none" /></label>
              <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort" className="rounded-full border border-white/20 bg-[#0f1a17] px-3 py-2"><option value="recent">Recent</option><option value="title">Title</option></select>
              <button className={`${round} ${favOnly ? '!bg-rose-600' : ''}`} aria-pressed={favOnly} aria-label="Show favourites" title="Favourites" onClick={() => setFavOnly(!favOnly)}><Heart size={17} /></button>
              <button className={round} aria-label="Book list" title="Book list" onClick={() => setList(!list)}><List size={17} /></button>
              <label className={`${gold} cursor-pointer !py-2`}><Upload size={16} />Add PDF{picker}</label>
            </div>
          </div>
        )}
        {held && !busy && (
          <div className="rise pointer-events-auto flex max-w-full flex-col items-center gap-3 rounded-3xl border border-white/15 bg-[#0f1a17]/85 p-4 text-center">
            {edit !== null ? (
              <form className="flex gap-2" onSubmit={e => { e.preventDefault(); update({ ...held, title: edit.trim() || held.title }); setEdit(null) }}>
                <input autoFocus value={edit} onChange={e => setEdit(e.target.value)} aria-label="Book title" className="rounded-full bg-white px-4 text-stone-900" />
                <button className={round} aria-label="Save title"><Check size={17} /></button>
              </form>
            ) : <b className="max-w-72 truncate font-serif text-2xl text-white">{held.title}</b>}
            <p className="text-sm">{percent(held)}% read · {held.pages} pages · drag to turn it around</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button autoFocus className={gold} onClick={() => read(held)}>Read at the desk</button>
              <button className={ghost} onClick={() => world.current.putBack()}>Put back</button>
              <button className={round} aria-label="Rename" title="Rename" onClick={() => setEdit(held.title)}><Pencil size={16} /></button>
              <button className={round} aria-label="Favourite" title="Favourite" aria-pressed={!!held.fav} onClick={() => update({ ...held, fav: !held.fav })}><Heart size={16} className={held.fav ? 'fill-rose-500 text-rose-500' : ''} /></button>
              <button className={`${round} hover:!bg-red-600`} aria-label="Remove from almari" title="Remove from almari" onClick={() => world.current.discard(held.id)}><Trash2 size={16} /></button>
            </div>
          </div>
        )}
        {dragging && <p className="rounded-full bg-red-700 px-5 py-2 font-semibold text-white">Drop on the basket to remove</p>}
      </section>

      {/* Desk */}
      <section {...panel(2)} hidden={!!look} className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end px-4 pb-16 text-center">
        {!busy && (
          <div className="rounded-3xl border border-white/15 bg-[#0f1a17]/80 p-4">
            <h2 className="font-serif text-3xl text-white">The reading desk</h2>
            <p className="mb-3 text-sm">{last ? `${last.title} is waiting at page ${pageOf(last)}.` : 'Choose a book from the almari and bring it here.'}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {last && <button className={gold} onClick={() => read(last)}>Continue reading</button>}
              <button className={last ? ghost : gold} onClick={() => go(1)}><ChevronLeft size={18} />Back to the almari</button>
            </div>
          </div>
        )}
      </section>

      {open && !busy && !heldId && !flat && <RoomControls world={world} station={station} look={look} almariOpen={almariOpen} />}
      {open && !look && !busy && !heldId && !flat && (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 flex items-center gap-3 md:inset-x-8">
          <button className={round} aria-label="Walk left" disabled={station === 0} onClick={() => go(station - 1)}><ChevronLeft size={18} /></button>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15"><div ref={rail} className="h-full bg-amber-300" /></div>
          <span className="hidden text-xs text-stone-300 md:block">Scroll or swipe to walk</span>
          <button className={round} aria-label="Walk right" disabled={station === LAST} onClick={() => go(station + 1)}><ChevronRight size={18} /></button>
        </div>
      )}

      {list && !heldId && (
        <aside data-scroll className="slide-in absolute inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col gap-2 overflow-y-auto bg-[#0f1a17]/97 p-4 shadow-2xl">
          <div className="flex items-center justify-between"><h2 className="font-serif text-2xl text-white">{flat ? 'Your books' : 'Book list'}</h2>
            {flat ? <label className={`${gold} cursor-pointer !py-2`}><Upload size={16} />Add PDF{picker}</label> : <button className={round} aria-label="Close list" onClick={() => setList(false)}><X size={18} /></button>}</div>
          {flat && <p className="text-sm">3D graphics are not available in this browser, so here is your library as a list.</p>}
          {!shown.length && <p className="py-6 text-center text-sm">No books here yet.</p>}
          {shown.map(b => (
            <div key={b.id} className="flex items-center gap-3 rounded-2xl bg-white/5 p-2">
              <img src={b.cover} alt="" className="h-14 rounded" />
              <button className="min-w-0 flex-1 text-left" onClick={() => flat ? read(b) : (setList(false), world.current.take(b.id))}><b className="block truncate text-white">{b.title}</b><span className="text-xs">Page {pageOf(b)} of {b.pages}</span></button>
              <button className={`${round} hover:!bg-red-600`} aria-label={`Remove ${b.title}`} onClick={() => { play('basket'); discarded(b.id) }}><Trash2 size={15} /></button>
            </div>
          ))}
        </aside>
      )}

      {(status || removed || finished) && (
        <div role="status" className="rise absolute left-1/2 top-20 z-30 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-full bg-white px-5 py-2.5 text-sm text-stone-900 shadow-2xl">
          {finished ? <b className="font-serif text-lg">★ You finished {finished}</b> : removed ? <>
            <span className="truncate">Removed “{removed.title}”</span><button className="flex items-center gap-1 font-semibold text-amber-700" onClick={undo}><Undo2 size={15} />Undo</button>
          </> : <><span>{status}</span><button aria-label="Dismiss" onClick={() => setStatus('')}><X size={15} /></button></>}
        </div>
      )}

      {current && <Reader {...current} onClose={s => leave(false, s)} onFinish={s => leave(true, s)} />}
      <div className={`splash ${ready && loaded ? 'splash-gone' : ''}`} aria-hidden="true" />
      {intro && ready && loaded && !gate && <Intro onDone={() => setIntro(false)} />}
      {gate && ready && loaded && (
        <div className="absolute inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-[#0f1a17] px-6 text-center">
          <Wordmark className="h-12 w-auto text-[#f4ead5]" />
          <button autoFocus className={`${gold} mt-4`} onClick={() => unlock().then(() => setGate(false))}>Enter the reading room</button>
          <button className="text-sm text-stone-300 underline" onClick={() => { setMuted(true); setGate(false) }}>Enter without sound</button>
        </div>
      )}
    </div>
  )
}
