import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createWorkspace } from './server/workspace.mjs'
import { resolve } from 'node:path'
import { imageryMiddleware } from './server/imagery.mjs'

const localWorkspace = () => {
  const attach = server => {
    server.middlewares.use(imageryMiddleware);
    const workspace = createWorkspace({ filename: resolve('data/workspace.sqlite') });
    server.middlewares.use(workspace.middleware);
    server.httpServer?.once('close', () => workspace.close());
  };
  return { name: 'local-workspace', configureServer: attach, configurePreviewServer: attach };
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localWorkspace()],
  server: {
    host: '127.0.0.1',
    proxy: {
      '/catastro': {
        target: 'https://ovc.catastro.meh.es',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/catastro/, ''),
        secure: false,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': '*/*',
          'Origin': 'https://ovc.catastro.meh.es',
          'Referer': 'https://ovc.catastro.meh.es/'
        }
      }
    }
  }
})
