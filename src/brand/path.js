import shapes from './shapes.json'

const ring = p => 'M' + p.map(q => q.join(' ')).join('L') + 'Z'
export const path = list => list.map(s => ring(s.outer) + s.holes.map(ring).join('')).join('')
export const WORD = path([...shapes.word.the, ...shapes.word.reader])
