import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// Styles in <head> keep the page blank until they arrive. Placed after the
// loading screen, they let it show at once; scripts still wait for them.
const stylesAfterLoadingScreen = {
  name: 'styles-after-loading-screen',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const styles = html.match(/^\s*<link rel="stylesheet"[^>]*href="\/assets\/[^>]*>\s*$/gm) ?? []
      return styles
        .reduce((result, tag) => result.replace(tag, ''), html)
        .replace('</body>', `${styles.map((tag) => tag.trim()).join('\n')}\n  </body>`)
    },
  },
}

// Same as the rewrite in vercel.json: the 3D campus under this site's address.
const campusProxy = {
  '/campus-3d': {
    target: 'https://ajou-tashkent-3d.vercel.app',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/campus-3d/, ''),
  },
}

export default defineConfig({
  plugins: [react(), stylesAfterLoadingScreen],
  server: { proxy: campusProxy },
  preview: { proxy: campusProxy },
})
