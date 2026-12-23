export const THEMES = { Studio: 'bg-[radial-gradient(ellipse_at_50%_30%,#ececee,#c9c9cd)] text-slate-900', Light: 'bg-linear-to-br from-sky-100 via-white to-violet-100 text-slate-900', Sepia: 'bg-linear-to-br from-amber-200 via-orange-50 to-rose-200 text-stone-900', Dark: 'bg-linear-to-br from-indigo-950 via-slate-950 to-fuchsia-950 text-white' }
export const isWide = () => innerWidth >= 900 && innerWidth > innerHeight
const stored = k => { try { return JSON.parse(localStorage[k]) } catch { return null } }
export const theme = () => THEMES[stored('look')] || THEMES.Studio
export const spreadStep = () => (stored('view') ?? 'two') === 'two' && isWide() ? 2 : 1
// Page 1 is the front cover and the last page is the back cover, so reading runs between them.
export const range = total => total > 2 ? [2, total - 1] : [1, total]
export const spreadStart = (page, total, step) => { const [lo, hi] = range(total), v = Math.min(hi, Math.max(lo, page)); return v - (step === 2 ? (v - lo) % 2 : 0) }
