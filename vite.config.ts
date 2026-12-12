import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

const DEV_API = 'http://localhost:8000'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, 'VITE_')
  const apiBase = env.VITE_API_BASE_URL ?? ''

  // A production bundle bakes this address in at build time; there is no
  // chance to correct it afterwards, and a deployed app calling localhost
  // fails for every user with a CORS or connection error that looks like a
  // server fault. So refuse to build one.
  if (mode === 'production' && !process.env.ALLOW_LOCALHOST_API) {
    if (!apiBase) {
      throw new Error(
        'VITE_API_BASE_URL is not set for the production build.\n' +
        'Set it in frontend/.env.production (e.g. ' +
        'https://cmapi.bidsnap.in/api/v1).')
    }
    if (/localhost|127\.0\.0\.1|0\.0\.0\.0/.test(apiBase)) {
      throw new Error(
        `The production build would call ${apiBase}, which only exists on ` +
        'this machine.\nSet VITE_API_BASE_URL in frontend/.env.production ' +
        '(e.g. https://cmapi.bidsnap.in/api/v1), or set ALLOW_LOCALHOST_API=1 ' +
        'if a local build is genuinely what you want.')
    }
    // eslint-disable-next-line no-console
    console.log(`\n  building for ${apiBase}\n`)
  }

  return {
    plugins: [react()],
    resolve: { alias: { '@': path.resolve(__dirname, './src') } },
    server: {
      port: 5173,
      strictPort: true,
      // Development only. The built bundle calls VITE_API_BASE_URL directly.
      proxy: {
        '/api': { target: DEV_API, changeOrigin: true },
      },
    },
  }
})
