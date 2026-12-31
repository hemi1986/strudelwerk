// Its own window for the stream. It must never load the player or the link to the DJ: the newest page gets the music.
import { createRoot } from 'react-dom/client'
import '../ui/style.css'
import { Stage } from './Stage'
import './stage.css'

createRoot(document.getElementById('root')!).render(<Stage />)
