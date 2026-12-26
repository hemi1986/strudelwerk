import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { djBridge } from './server/bridge'
import { kitShelf } from './server/kits'
import { sampleCache } from './server/samples'

export default defineConfig({ plugins: [react(), djBridge(), sampleCache(), kitShelf()], server: { port: Number(process.env.PORT ?? 5199), strictPort: true } })
