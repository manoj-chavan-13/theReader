// The room's clock: real time plus whatever offset the reader has set (saved between visits).
let offset = +localStorage.clockOffset || 0 // minutes
const save = m => { offset = ((Math.round(m) % 1440) + 1440) % 1440; localStorage.clockOffset = offset }
export const roomNow = () => new Date(Date.now() + offset * 60000)
export const setRoomTime = (h, m) => { const d = new Date(); save(h * 60 + m - d.getHours() * 60 - d.getMinutes()) }
export const shiftRoomTime = minutes => save(offset + minutes)
export const resetRoomTime = () => save(0)
export const isTimeChanged = () => offset !== 0
// 0 in daylight, 1 at night, sliding through dawn and dusk
export const nightAt = h => h < 5 ? 1 : h < 6.5 ? 1 - (h - 5) / 1.5 : h < 17.5 ? 0 : h < 19 ? (h - 17.5) / 1.5 : 1
