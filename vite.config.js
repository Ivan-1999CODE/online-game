import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { friendServer } from './scripts/friend-server.mjs'
import { triviaServer } from './scripts/trivia-server.mjs'

export default defineConfig(({ command, mode }) => {
    const trial = command === 'serve' && mode === 'duel'
    const local = fileURLToPath(new URL('./scripts/duel-local.js', import.meta.url))
    return {
        plugins: [react(), trial && friendServer(), trial && triviaServer()],
        server: {
            watch: { ignored: ['**/.trivia-local/**'] },
            fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.trivia-local/**'] }
        },
        define: { __DUEL_TRIAL__: JSON.stringify(trial) },
        ...(trial && {
            cacheDir: 'node_modules/.vite-duel',
            resolve: { alias: [
                { find: /^firebase\/(auth|firestore)$/, replacement: local },
                { find: /^\.{1,2}\/config\/firebase(?:\.js)?$/, replacement: local }
            ] }
        })
    }
})
