import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const keyPath = path.join(dir, 'certs', 'key.pem')
const certPath = path.join(dir, 'certs', 'cert.pem')

// Serve dev over HTTPS when a local cert exists. This matters because the
// chat relies on the Web Crypto API (crypto.subtle / crypto.randomUUID),
// which browsers only expose in a "secure context" — i.e. HTTPS or
// localhost. Plain http://<LAN-IP> is NOT secure, so the app would break on
// other devices. Generate the cert once with:
//   npm run gen-cert
// If no cert is present (e.g. a fresh clone), we fall back to HTTP so the
// dev server still starts.
const httpsCert =
  fs.existsSync(keyPath) && fs.existsSync(certPath)
    ? { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) }
    : undefined

// base: './' keeps asset paths relative, so the app works on any
// GitHub Pages URL (user.github.io/<repo>/) without editing config.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    // Listen on 0.0.0.0 so other devices on the same Wi-Fi/LAN can connect.
    // Vite prints a "Network:" URL you open from your phone/other machine.
    host: true,
    https: httpsCert,
  },
  preview: {
    host: true,
    https: httpsCert,
  },
})
