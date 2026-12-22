import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
    // One setting for both sides: PORT (shell or backend/.env); the default matches
    // backend/config/env.js. The 'PORT' prefix keeps the backend's secrets out.
    const backendDir = fileURLToPath(new URL('../backend', import.meta.url))
    const port = loadEnv(mode, backendDir, 'PORT').PORT || 3001

    return {
        plugins: [react()],
        server: {
            host: true,
            proxy: {
                '/api': {
                    target: `http://127.0.0.1:${port}`,
                    changeOrigin: true,
                    secure: false,
                },
            },
        },
    }
})
