import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import './ui/style.css'
import { feedScreens } from './visuals/feed'

createRoot(document.getElementById('root')!).render(<App />)
feedScreens()
