const btn = 'rounded-full border border-white/20 bg-[#0f1a17]/90 px-4 py-2 text-sm text-stone-100 hover:bg-white/10'
const NAMES = ['Dr. B. R. Ambedkar', 'Jyotirao Phule', 'Chhatrapati Shivaji Maharaj']

export default function RoomControls({ world, station, look, almariOpen }) {
  const w = () => world.current
  if (!look) return (
    <div className="absolute right-4 top-20 z-20 flex flex-col items-end gap-2 md:right-8">
      {station === 0 && <button className={btn} onClick={() => w().viewWindow()}>Look out the window</button>}
      {station === 1 && <button className={btn} onClick={() => w().toggleAlmari()}>{almariOpen ? 'Close almari' : 'Open almari'}</button>}
      {station === 2 && <button className={btn} onClick={() => w().holdPhoto(0)}>Pick up a photo</button>}
      {station > 0 && <button className={btn} onClick={() => w().viewClock()}>See the clock</button>}
    </div>
  )
  return (
    <div className="rise absolute inset-x-3 bottom-4 z-30 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-3xl border border-white/15 bg-[#0f1a17]/90 p-3 text-center text-stone-200">
      {look.type === 'window' && <button className={btn} onClick={() => w().toggleWindow()}>{look.open ? 'Close window' : 'Open window'}</button>}
      {look.type === 'clock' && <>
        <b className="w-full font-serif text-4xl tabular-nums text-white">{look.time}</b>
        <button className={btn} onClick={() => w().changeTime({ shift: -60 })}>− 1 hour</button>
        <input type="time" aria-label="Set the time" value={look.time} onChange={e => e.target.value && w().changeTime({ value: e.target.value })} className="rounded-full bg-white px-3 py-2 text-stone-900" />
        <button className={btn} onClick={() => w().changeTime({ shift: 60 })}>+ 1 hour</button>
        <button className={btn} disabled={!look.changed} onClick={() => w().changeTime({ reset: true })}>Reset to real time</button>
      </>}
      {look.type === 'photo' && <>
        <p className="w-full text-sm"><b className="text-white">{NAMES[look.index]}</b><br />{look.clean >= 100 ? 'The frame is clean.' : `Drag across the glass to wipe the dust. ${look.clean}% clean`}</p>
        <button className={btn} onClick={() => w().holdPhoto((look.index + 2) % 3)}>Previous photo</button>
        <button className={btn} onClick={() => w().holdPhoto((look.index + 1) % 3)}>Next photo</button>
      </>}
      <button className={`${btn} !border-amber-300 !bg-amber-300 font-semibold !text-stone-950`} onClick={() => w().leave()}>{look.type === 'photo' ? 'Put back' : 'Step back'}</button>
    </div>
  )
}
