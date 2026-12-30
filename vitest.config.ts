import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // The obsidian package has no code to import, only types.
  resolve: {
    alias: { obsidian: fileURLToPath(new URL('./tests/obsidian-settings.ts', import.meta.url)) },
  },
  test: {
    environment: 'node',
  },
})
