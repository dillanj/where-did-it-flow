import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { defaultClientConditions, defaultServerConditions } from 'vite'

export default defineConfig({
  plugins: [react()],
  resolve: {
    conditions: [...defaultClientConditions, '@bc-monorepo/source']
  },
  ssr: {
    resolve: {
      conditions: [...defaultServerConditions, '@bc-monorepo/source']
    }
  },
  server: {
    port: 5173
  },
  test: {
    exclude: ['node_modules/**', 'dist/**', '@tcn/state/**']
  }
})
