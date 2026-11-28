import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * Política de seguridad de contenido (CSP): el navegador solo deja que la página hable con Google.
 * Aunque una dependencia fuera maliciosa, no podría mandar tus datos a otro sitio.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "connect-src 'self' https://gmail.googleapis.com https://accounts.google.com https://oauth2.googleapis.com",
  "frame-src https://accounts.google.com",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

function politicaDeSeguridad(): Plugin {
  return {
    name: 'csp',
    transformIndexHtml: (html) =>
      html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  }
}

// `npm run build:demo` genera un único index.html autocontenido (para publicar la demo, sin Gmail).
export default defineConfig(({ mode, command }) => ({
  plugins:
    mode === 'demo' ? [react(), viteSingleFile()] : command === 'build' ? [react(), politicaDeSeguridad()] : [react()],
  base: './',
  build: mode === 'demo' ? { outDir: 'dist-demo' } : {},
}))
