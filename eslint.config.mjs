import tsparser from '@typescript-eslint/parser'
import tseslint from 'typescript-eslint'
import { defineConfig } from 'eslint/config'
import obsidianmd from 'eslint-plugin-obsidianmd'

export default defineConfig([
  {
    ignores: ['main.js', 'node_modules/**'],
  },
  ...obsidianmd.configs.recommended,
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      parser: tsparser,
      parserOptions: {
        project: './tsconfig.json',
      },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
    },
    rules: {
      'no-undef': 'off',           // TypeScript handles this via tsc
      'no-console': 'off',
      'no-irregular-whitespace': 'error',
      'obsidianmd/ui/sentence-case': ['error', { brands: ['Plex', 'Plex Web', 'X-Plex-Token', 'Steam', 'Steam Web API', 'Steam ID', 'Steam Store', 'Public', 'SteamGridDB', 'SteamGridDB API', 'HowLongToBeat', 'API', 'OMDb', 'OMDb API', 'Open Library', 'IMDb', 'Google Books', 'Google Books API', 'Google Cloud', 'Books API', 'Last.fm', 'Last.fm API', 'ListenBrainz', 'Spotify', 'Plex Pass', 'Swarm', 'Better Calendars'], ignoreWords: ['Get', 'View', 'XML', 'TV'], ignoreRegex: ['"[^"]*"'] }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/require-await': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['warn', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      }],
    },
  },
])
