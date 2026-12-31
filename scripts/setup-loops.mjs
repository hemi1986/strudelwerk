// Fetches the studio loops and gets them ready: pnpm loops
// Started again it only downloads what is missing, then prepares everything anew.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const STEPS = [
  ['Downloading the loops from MusicRadar, several GB', 'packs.py'],
  ['Putting bands together', 'kits.py'],
  ['Making instruments out of single notes', 'synths.py'],
  ['Listening to every loop, so the DJ can search them', 'loops.py', 'index'],
]
const cwd = fileURLToPath(new URL('..', import.meta.url))
// Windows would otherwise write and print in an alphabet of its own.
const env = { ...process.env, PYTHONUTF8: '1' }

if (spawnSync('uv', ['--version']).error) {
  console.error('This needs uv, it brings its own Python: https://docs.astral.sh/uv/getting-started/installation/')
  process.exit(1)
}
for (const [i, [what, script, ...args]] of STEPS.entries()) {
  console.log(`\n[${i + 1}/${STEPS.length}] ${what}`)
  const { status } = spawnSync('uv', ['run', `scripts/${script}`, ...args], { cwd, env, stdio: 'inherit' })
  if (status !== 0) {
    console.error(`\n${script} stopped. Run pnpm loops again, it keeps what has been downloaded.`)
    process.exit(1)
  }
}
console.log('\nDone. Reload the app. The loops are for your music, they may not be passed on.')
