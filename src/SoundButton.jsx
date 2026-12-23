import { useEffect, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { isMuted, setMuted, onMute } from './sound'

export default function SoundButton({ className }) {
  const [off, setOff] = useState(isMuted)
  useEffect(() => onMute(setOff), [])
  const label = off ? 'Turn sound effects on' : 'Turn sound effects off'
  return <button className={className} aria-label={label} title={label} aria-pressed={!off} onClick={() => setMuted(!off)}>{off ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
}
