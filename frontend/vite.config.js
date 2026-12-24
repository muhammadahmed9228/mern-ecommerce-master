import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const escapeHtml = (value) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

// Fills the %STORE_*% placeholders in index.html.
const storeHtml = ({ title, description }) => ({
  name: 'store-html',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html
      .replaceAll('%STORE_TITLE%', () => escapeHtml(title))
      .replaceAll('%STORE_DESCRIPTION%', () => escapeHtml(description)),
  },
})

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => {
  // storeConfig reads process.env in Node, so load .env before importing it.
  const added = Object.entries(loadEnv(mode, import.meta.dirname, 'VITE_')).filter(([name]) => !(name in process.env))
  Object.assign(process.env, Object.fromEntries(added))
  const { pageSeo } = await import('./src/config/seo.js')
  // Left in place, they would override .env when the dev server reloads it
  for (const [name] of added) delete process.env[name]

  return {
    plugins: [storeHtml(pageSeo.home), tailwindcss(), react()],
  }
})
