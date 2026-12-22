import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'

const agentPort = process.env.AGENT_PORT ?? '8787'

export default defineConfig({
  plugins: [solid()],
  server: {
    port: 5180,
    // Proxy the agent backend WebSocket so the browser connects same-origin.
    // The page's own Origin is passed on because the backend checks it.
    proxy: {
      '/agents': {
        target: `ws://127.0.0.1:${agentPort}`,
        ws: true
      }
    }
  }
})
