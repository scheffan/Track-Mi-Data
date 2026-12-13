import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * Política de seguridad de contenido (CSP): el código de la página solo puede hacer pedidos a Google.
 * Aunque una dependencia fuera maliciosa, no podría mandar tus datos a otro sitio con fetch.
 * Excepción acotada: formularios hacia https (form-action/frame-src), necesarios para la baja de
 * un clic (RFC 8058), que por definición va a la dirección https que publica cada empresa.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  // haveibeenpwned.com: solo la lista pública de filtraciones, y solo si tocás el botón.
  "connect-src 'self' https://gmail.googleapis.com https://accounts.google.com https://oauth2.googleapis.com https://haveibeenpwned.com",
  "frame-src https:",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action https:",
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
