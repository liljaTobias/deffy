import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

import type { Connect } from 'vite'

const routePage = (port: number) => {
  const journal = new URL(process.env.APP_ORIGIN || 'http://localhost:' + port).host
  const origin = process.env.ADMIN_ORIGIN ?? 'http://admin.localhost:' + port
  const admin = origin && new URL(origin).host
  const route: Connect.NextHandleFunction = (req, res, next) => {
    const host = req.headers.host?.toLowerCase()
    const path = req.url?.split('?')[0] || '/'
    const entry = host === admin ? '/admin.html' : '/index.html'
    if ((host !== admin && host !== journal) || (path.endsWith('.html') && path !== entry)) {
      res.writeHead(404).end()
      return
    }
    if (
      !path.startsWith('/api/') &&
      (path === '/' || path === '/admin' || req.headers.accept?.includes('text/html'))
    ) {
      req.url = entry
    }
    next()
  }
  return route
}

export default defineConfig({
  appType: 'mpa',
  build: { rollupOptions: { input: ['index.html', 'admin.html'] } },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { globIgnores: ['admin.html', 'assets/admin-*.js'] },
      includeAssets: ['favicon*', 'apple-touch-icon*.png', 'safari-pinned-tab.svg'],
      manifest: {
        name: 'Deffy',
        short_name: 'Deffy',
        lang: 'sv-SE',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#faf8f0',
        theme_color: '#faf8f0',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: '/icons/maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/monochrome-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'monochrome',
          },
          {
            src: '/icons/monochrome-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'monochrome',
          },
        ],
      },
    }),
    {
      name: 'deffy-hosts',
      enforce: 'post',
      configureServer: server => {
        server.middlewares.use(routePage(server.config.server.port))
      },
      configurePreviewServer: server => {
        server.middlewares.use(routePage(server.config.preview.port))
      },
      // The PWA plugin injects journal install tags into every HTML entry.
      transformIndexHtml: {
        order: 'post',
        handler: (html, ctx) => {
          if (ctx.path !== '/admin.html') return html
          return html
            .replace(/<link rel="manifest"[^>]*>/, '')
            .replace(/<script id="vite-plugin-pwa:register-sw"[^>]*><\/script>/, '')
        },
      },
    },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src/client', import.meta.url)) } },
  server: {
    strictPort: true,
    // Keep the browser's Host so Express can compare it with Origin on writes.
    proxy: { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: false } },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/*.sqlite*'] },
  },
})
