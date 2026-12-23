import { WORD } from './path'

// The original wordmark, traced from the supplied logo.
export const Wordmark = ({ className }) => (
  <svg viewBox="44 32 515 146" className={className} role="img" aria-label="the reader" fill="currentColor"><path d={WORD} fillRule="evenodd" /></svg>
)
