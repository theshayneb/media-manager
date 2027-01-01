// @vitest-environment jsdom
import './dom'
import { describe, expect, it } from 'vitest'
import { visibleText } from './dom'
import { controls } from './obsidian-settings'
import { addLibrary, defaultSettings, type LibrarySetting } from '../src/config'
import { defaultProperties, defaultValues } from '../src/properties'
import { PlexNotesSettingTab } from '../src/settings'

const library = (title: string, target: 'movie' | 'tv' | 'music' | 'skip'): LibrarySetting => ({
  title,
  target,
  folder: `Media/${title}`,
  fileNameFormat: '{{title}}',
  properties: target === 'skip' ? [] : defaultProperties(target).slice(0, 2),
  values: defaultValues(target === 'skip' ? 'movie' : target),
}) as LibrarySetting

function setup() {
  const settings = defaultSettings()
  settings.libraries = { 1: library('Films', 'movie'), 2: library('Yoga', 'skip') }
  addLibrary(settings, 'game')
  addLibrary(settings, 'book')
  Object.assign(settings, { updatePlayCounts: true, token: 'secret-token', omdbKey: 'secret-key' })
  settings.ignored = { a: { name: 'Some film', library: 'Films', since: 0 } } as never
  const local = new Map<string, unknown>()
  const device = { background: false }
  const app = {
    loadLocalStorage: (k: string) => local.get(k) ?? null,
    saveLocalStorage: (k: string, v: unknown) => { if (v) local.set(k, v); else local.delete(k) },
    vault: { getMarkdownFiles: () => [] },
    metadataCache: { getFileCache: () => null },
  }
  let saves = 0
  const plugin = {
    app, settings,
    saveSettings: () => { saves++; return Promise.resolve() },
    backgroundHere: () => device.background,
    setBackgroundHere: (on: boolean) => { device.background = on },
    updatePlayCountsIfDue: () => Promise.resolve(),
  }
  const tab = new PlexNotesSettingTab(app as never, plugin as never)
  document.body.replaceChildren(tab.containerEl)
  tab.display()
  return { tab, el: tab.containerEl, settings, device, saves: () => saves }
}

const nameOf = (row: Element) => row.querySelector('.setting-item-name')?.textContent ?? ''
const headingsOf = (el: Element) => [...el.querySelectorAll<HTMLElement>('.setting-item-heading')]
const heading = (el: Element, name: string) => headingsOf(el).find(h => nameOf(h) === name)!
const bodyOf = (h: Element) => h.nextElementSibling as HTMLElement
const button = (h: Element) => h.querySelector<HTMLElement>('.setting-item-info')!
const expanded = (h: Element) => button(h).getAttribute('aria-expanded') === 'true'
const row = (el: Element, name: string) => [...el.querySelectorAll('.setting-item:not(.setting-item-heading)')].find(r => nameOf(r) === name)!

describe('settings screen', () => {
  it('has every setting, each under its heading', () => {
    const { el } = setup()
    // The path of headings above each row, then the row's name (or its button).
    const rows: Record<string, string[]> = {}
    for (const r of el.querySelectorAll('.setting-item:not(.setting-item-heading)')) {
      const path: string[] = []
      for (let b = r.closest('.pmn-settings-body'); b; b = b.parentElement!.closest('.pmn-settings-body')) path.unshift(nameOf(b.previousElementSibling!))
      const name = nameOf(r) || controls.get(r)!.filter(c => c.kind === 'button').map(c => c.inputEl.dataset.text).join(', ')
      if (name) (rows[path.join(' > ')] ??= []).push(name)
    }
    const lib = ['Type', 'Folder', 'File name', 'Genres to leave out']
    const steam = Object.values(defaultLibraries()).find(l => l.target === 'game')!.title
    const books = Object.values(defaultLibraries()).find(l => l.target === 'book')!.title
    expect(rows).toEqual({
      'This device': ['Run background tasks on this device'],
      'Connections > Plex': ['Server address', 'Token', 'Test Plex'],
      'Connections > Steam': ['Steam Web API key', 'Steam account', 'Include free-to-play games', 'Steam folder', 'Test Steam'],
      'Connections > Covers, movies, books and music': ['SteamGridDB API key', 'OMDb API key', 'Google Books API key', 'ListenBrainz username'],
      Libraries: ['Load libraries'],
      'Libraries > Films': lib,
      'Libraries > Films > Properties': ['Add property, Reset to defaults'],
      'Libraries > Films > More': ['Recognise existing notes by', 'Watched', 'Started', 'Not watched', 'Type tag'],
      [`Libraries > ${steam}`]: lib,
      [`Libraries > ${steam} > Properties`]: ['Add property, Reset to defaults'],
      [`Libraries > ${steam} > More`]: ['Recognise existing notes by', 'Played', 'Not played', 'Status from Steam collections', 'Type tag'],
      [`Libraries > ${books}`]: lib,
      [`Libraries > ${books} > Properties`]: ['Add property, Reset to defaults'],
      [`Libraries > ${books} > More`]: ['Recognise existing notes by', 'New book', 'Type tag'],
      'Libraries > Skipped libraries (1) > Yoga': ['Type'],
      Syncing: ['Ask before every change', 'Start replacements ticked', 'Rename notes to the file name format', 'Update play counts', 'Update ratings from Plex', 'Send ratings to Plex', 'Move statuses forward', 'Update in the background'],
      'Syncing > More': ['All ratings are in the star scale'],
      'Daily check-in': ['Daily check-in', 'Point out what you finish', 'Ask about every episode and game day', 'Show the yoga and exercise logged for you', 'End the check-in with the Swarm review', 'End the check-in with the journal'],
      'Daily check-in > More': ['Feelings to choose from', 'Themes to choose from', 'Tags to choose from', 'Reactions property', 'Feelings property', 'Themes property', 'Why property'],
      'Daily notes': ['Watched episodes in daily notes', 'Books you read', 'Yoga and exercise you finish', 'Bedtime shows', 'Between'],
      'Daily notes > More': ['Under the line', 'Quote markers', 'Link in a property', 'Exercise videos', 'Activity for a book you read', 'Daily notes folder and date format'],
      'Plex playlist and collections': ['Revisit playlist every week', 'Automatic collections in Plex'],
      'Plex playlist and collections > More': ['Property naming collections'],
      'Remembered choices > Not interested (0)': ['Forget all'],
      'Remembered choices > Kept as they were (0)': ['Forget all'],
      'Remembered choices > Skipped every time (1) > Movies (1)': ['Some film'],
      'Advanced > Genres, file names and images': ['Images folder', 'Genres to keep'],
      'Advanced > Genres, file names and images > Characters in file names': rows['Advanced > Genres, file names and images > Characters in file names'],
    })
    expect(rows['Advanced > Genres, file names and images > Characters in file names'].every(n => n.startsWith('Replace '))).toBe(true)
    expect(headingsOf(el).filter(h => bodyOf(h).parentElement === el).map(nameOf)).toEqual([
      'This device', 'Connections', 'Libraries', 'Syncing', 'Daily check-in', 'Daily notes', 'Plex playlist and collections', 'Remembered choices', 'Advanced',
    ])
  })

  it('every heading folds, by click and keyboard, and is remembered on this device', () => {
    const { el, tab } = setup()
    for (const h of headingsOf(el)) {
      const was = expanded(h)
      expect(bodyOf(h).style.display === 'none', nameOf(h)).toBe(!was)
      button(h).click()
      expect(expanded(h)).toBe(!was)
      expect(bodyOf(h).style.display === 'none').toBe(was)
      button(h).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      expect(expanded(h)).toBe(was)
    }
    button(heading(el, 'Films')).click()
    button(heading(el, 'Syncing')).click()
    tab.display()
    expect(expanded(heading(el, 'Films'))).toBe(true)
    expect(expanded(heading(el, 'Syncing'))).toBe(false)
    const [expand, collapse] = [...el.querySelectorAll<HTMLElement>('.pmn-settings-buttons button')]
    expand.click()
    expect(headingsOf(el).every(expanded)).toBe(true)
    collapse.click()
    expect(headingsOf(el).some(expanded)).toBe(false)
  })

  it('says what is saved for each connection, never the key itself', () => {
    const { el } = setup()
    const text = visibleText(el)
    expect(text).toContain('Saved: token. Not set: server address.')
    expect(text).toContain('Saved: OMDb. Not set: SteamGridDB, Google Books, ListenBrainz.')
    expect(el.textContent).not.toContain('secret-')
  })

  it('a library set to Skip moves to the skipped ones, and back', async () => {
    const { el, settings, saves } = setup()
    await controls.get(row(bodyOf(heading(el, 'Films')), 'Type'))![0].use('skip')
    expect(settings.libraries[1].target).toBe('skip')
    expect(bodyOf(heading(el, 'Skipped libraries (2)')).textContent).toContain('Films')
    await controls.get(row(bodyOf(heading(el, 'Films')), 'Type'))![0].use('tv')
    expect(heading(el, 'Skipped libraries (1)')).toBeTruthy()
    expect(saves()).toBe(2)
  })

  it('the background switch is per device and saves nothing', async () => {
    const { el, device, saves } = setup()
    await controls.get(row(el, 'Run background tasks on this device'))![0].use(true)
    expect(device.background).toBe(true)
    expect(saves()).toBe(0)
  })
})

function defaultLibraries() {
  const settings = defaultSettings()
  addLibrary(settings, 'game')
  addLibrary(settings, 'book')
  return settings.libraries
}
