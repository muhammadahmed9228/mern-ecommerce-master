import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const escapeHtml = (value) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

// Fills the %STORE_*% and %HERO_PRELOAD% placeholders in index.html.
const storeHtml = ({ title, description, theme, heroPreload }) => ({
  name: 'store-html',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html
      .replaceAll('%STORE_TITLE%', () => escapeHtml(title))
      .replaceAll('%STORE_DESCRIPTION%', () => escapeHtml(description))
      .replaceAll('%STORE_THEME%', () => theme)
      .replaceAll('%HERO_PRELOAD%', () => heroPreload),
  },
})

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => {
  // storeConfig reads process.env in Node, so load .env before importing it.
  const added = Object.entries(loadEnv(mode, import.meta.dirname, 'VITE_')).filter(([name]) => !(name in process.env))
  Object.assign(process.env, Object.fromEntries(added))
  const { pageSeo } = await import('./src/config/seo.js')
  const { storeConfig } = await import('./src/config/storeConfig.js')
  const { getThemeLayout, isThemePreset, resolveThemePreset, THEME_PRESETS } = await import('./src/config/theme.js')
  const { getHeroPreloadScript } = await import('./src/utils/heroPreload.js')
  const { getImageAttributes } = await import('./src/utils/image.js')
  const requestedTheme = process.env.VITE_STORE_THEME
  if (requestedTheme?.trim() && !isThemePreset(requestedTheme)) {
    console.warn(`VITE_STORE_THEME="${requestedTheme}" is ignored. Use one of: ${THEME_PRESETS.join(', ')}.`)
  }
  const apiBaseUrl = process.env.VITE_API_BASE_URL?.replace(/\/$/, '')
  const heroPreload = apiBaseUrl ? getHeroPreloadScript({
    slidesUrl: `${apiBaseUrl}/home/hero-slides?limit=10`,
    sizesByTheme: Object.fromEntries(THEME_PRESETS.map((preset) => [preset, getThemeLayout(preset).heroImageSizes])),
    getImageAttributes,
  }) : ''
  // Left in place, they would override .env when the dev server reloads it
  for (const [name] of added) delete process.env[name]

  return {
    plugins: [storeHtml({ ...pageSeo.home, theme: resolveThemePreset(storeConfig.themePreset), heroPreload }), tailwindcss(), react()],
  }
})
