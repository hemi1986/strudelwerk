import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { djBridge } from './server/bridge'
import { kitShelf } from './server/kits'
import { momentShelf } from './server/moments'
import { pairBook } from './server/pairs'
import { sampleCache } from './server/samples'

export default defineConfig({ define: { 'import.meta.env.TWITCH': JSON.stringify(process.env.TWITCH ?? '') }, plugins: [react(), djBridge(), sampleCache(), kitShelf(), momentShelf(), pairBook()], build: { rolldownOptions: { input: ['index.html', 'visuals.html', 'stream.html'] } }, server: { port: Number(process.env.PORT ?? 5199), strictPort: true } })
