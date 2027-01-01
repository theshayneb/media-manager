// Exercise videos on the dashboard and in notes: the Randomizer's Exercise, and the daily note's three
// yoga picks (`card: yoga-picks`). Drawn with the dashboard's own classes; rules in exercise.ts.
import { Notice, type App } from 'obsidian'
import type { DashCards } from './dashboard-cards'
import { exerciseChoices, exerciseDetail, EXERCISE_LENGTHS, fitsExercise, NO_EQUIPMENT, nextPick, PICK_ROWS, playText, START_FILTER, YOGA_GOAL, yogaDays, yogaPicks, type ExerciseEntry, type ExerciseFilter, type PickRow } from './exercise'
import type { ExerciseLog } from './exercise-log'
import type PlexMediaNotesPlugin from './main'
import { compareTitles } from './notes'
import { pickOne } from './randomizer'
import { PlexSync } from './sync'

export const exerciseLog = (plugin: PlexMediaNotesPlugin): ExerciseLog => new PlexSync(plugin.app, plugin.settings, () => plugin.saveSettings()).exerciseLog()

/** A video's small picture with its minutes on it; clicked, it plays the video where its link goes. */
export function exercisePicture(app: App, parent: HTMLElement, entry: ExerciseEntry): void {
  const play = playText(entry.link)
  const box = play ? parent.createEl('a', { cls: 'pmn-exercise-picture', attr: { 'href': entry.link, 'aria-label': play, 'target': '_blank', 'rel': 'noopener' } }) : parent.createDiv('pmn-exercise-picture')
  const file = entry.image ? app.metadataCache.getFirstLinkpathDest(entry.image, entry.path) : null
  const src = file ? app.vault.getResourcePath(file) : /^https?:\/\//.test(entry.image) ? entry.image : ''
  if (src) box.createEl('img', { attr: { src, alt: '', loading: 'lazy' } })
  if (entry.minutes) box.createSpan({ cls: 'pmn-exercise-minutes', text: `${entry.minutes} min` })
}

/** The Randomizer's Exercise: its filters, the pick, and everything that fits (`pick` is kept by the cards). */
export function exerciseRandomizer(el: HTMLElement, plugin: PlexMediaNotesPlugin, cards: DashCards, redraw: () => void): void {
  const settings = plugin.settings
  const entries = exerciseLog(plugin).entries()
  const filter = settings.exerciseFilter
  const change = (next: ExerciseFilter) => {
    settings.exerciseFilter = next
    cards.pick = undefined
    void plugin.saveSettings()
    redraw()
  }
  const choices = exerciseChoices(entries)
  const filters = el.createDiv('pmn-pick-filters')
  const choose = (label: string, key: keyof ExerciseFilter, options: [string, string][]) => {
    const box = filters.createDiv('pmn-pick-filter')
    box.createDiv({ cls: 'pmn-dash-metric-label', text: label })
    const select = box.createEl('select', { cls: 'dropdown' })
    // A choice no note has any more is still shown while chosen.
    const gone: [string, string][] = filter[key] && !options.some(([v]) => v === filter[key]) ? [[filter[key], filter[key]]] : []
    for (const [value, text] of [['', 'Any'], ...options, ...gone]) select.createEl('option', { value, text })
    select.value = filter[key]
    select.addEventListener('change', () => change({ ...filter, [key]: select.value }))
  }
  const same = (values: string[]): [string, string][] => values.map(v => [v, v])
  choose('Type', 'type', same(choices.types))
  choose('Focus', 'focus', same(choices.focus))
  choose('Length', 'length', EXERCISE_LENGTHS.map(n => [n, `Up to ${n} minutes`]))
  choose('Highlights', 'highlight', same(choices.highlights))
  choose('Equipment', 'equipment', [[NO_EQUIPMENT, 'None'], ...same(choices.equipment)])
  if ((Object.keys(START_FILTER) as (keyof ExerciseFilter)[]).some(k => filter[k] !== START_FILTER[k])) {
    filters.createEl('button', { cls: 'pmn-pick-clear', text: 'Clear' }).addEventListener('click', () => change({ ...START_FILTER }))
  }

  const fitting = entries.filter(e => fitsExercise(e, filter)).sort((a, b) => compareTitles(a.title, b.title))
  const grid = el.createDiv('pmn-dash-grid')
  const card = grid.createDiv('pmn-card pmn-pick-card')
  card.createDiv({ cls: 'pmn-card-title', text: 'Your pick' })
  const picked = fitting.find(e => e.path === cards.pick)
  if (!fitting.length) card.createEl('p', { cls: 'pmn-dash-empty', text: 'Nothing fits all of that. Try "Any" for one of them.' })
  else {
    if (picked) {
      const line = card.createDiv('pmn-pick-chosen')
      cards.link(line, picked.title, picked.path)
      const about = exerciseDetail(picked)
      if (about) line.createDiv({ cls: 'pmn-rec-why', text: about })
    }
    const buttons = card.createDiv('pmn-rec-buttons')
    const play = picked ? playText(picked.link) : ''
    if (picked && play) buttons.createEl('button', { text: play }).addEventListener('click', () => window.open(picked.link, '_blank'))
    buttons.createEl('button', { text: picked ? 'Pick another' : 'Pick one for me' }).addEventListener('click', () => {
      cards.pick = pickOne(fitting, cards.pick)?.path
      redraw()
    })
  }
  cards.listCard(grid, `${fitting.length} ${fitting.length === 1 ? 'fits' : 'fit'}`, fitting.map(e => ({ title: e.title, path: e.path, detail: [e.focus.join(', '), e.minutes ? `${e.minutes}m` : ''].filter(Boolean).join(' · ') || undefined })), 'Nothing fits all of that.')
  const unknown = filter.length ? entries.filter(e => e.minutes === undefined && fitsExercise(e, { ...filter, length: '' })).length : 0
  if (unknown) grid.lastElementChild?.createEl('p', { cls: 'pmn-dash-empty', text: `${unknown} more would fit, but their notes have no length.` })
}

const dayText = (at: Date) => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`

/**
 * Tonight's yoga in a daily note: three picks that stay the same all day, and how many days this week
 * had yoga. Nothing in an earlier day's note (what was done is listed there already); a day goes on
 * until 4 in the morning. Draws only when something it shows changed (`shown`: what it drew last).
 */
export function yogaPicksCard(el: HTMLElement, plugin: PlexMediaNotesPlugin, cards: DashCards, sourcePath: string, redraw: () => void, shown = ''): string {
  const { app, settings } = plugin
  const log = exerciseLog(plugin)
  const now = new Date()
  const today = dayText(now)
  const day = log.dayOf(sourcePath) ?? today
  if (day < dayText(new Date(now.getTime() - 4 * 3600 * 1000))) {
    el.empty()
    return ''
  }
  const entries = log.entries()
  const swapped = Object.fromEntries(PICK_ROWS.map(([row]) => [row, settings.yogaSwaps[`${day}|${row}`]]).filter(([, path]) => path)) as Partial<Record<PickRow, string>>
  const picks = yogaPicks(entries, day, swapped)
  const count = yogaDays(entries, day, d => log.notedYoga(d))
  const state = JSON.stringify([day, day <= today, count, picks])
  if (state === shown) return shown
  el.empty()
  const head = el.createDiv('pmn-yoga-head')
  head.createSpan({ cls: 'pmn-yoga-title', text: 'Tonight\'s yoga' })
  head.createSpan({ cls: 'pmn-rec-why', text: `${count} of ${YOGA_GOAL} this week` })
  if (!picks.length) el.createDiv({ cls: 'pmn-dash-note', text: `No yoga notes in "${settings.exerciseFolder}".` })
  for (const { row, entry } of picks) {
    const line = el.createDiv('pmn-yoga-row')
    exercisePicture(app, line, entry)
    const text = line.createDiv('pmn-exercise-text')
    text.createDiv({ cls: 'pmn-rec-why', text: PICK_ROWS.find(([r]) => r === row)![1] })
    cards.link(text, entry.title, entry.path)
    const about = exerciseDetail(entry, false)
    if (about) text.createDiv({ cls: 'pmn-rec-why', text: about })
    const buttons = line.createDiv('pmn-yoga-buttons')
    const done = entry.dates.includes(day)
    if (day <= today) {
      const button = buttons.createEl('button', { cls: done ? '' : 'mod-cta', text: done ? 'Done ✓' : 'Did it', attr: { 'aria-pressed': String(done) } })
      button.addEventListener('click', () => {
        button.disabled = true
        void didIt(plugin, log, entry, day, done).catch(err => new Notice(`Couldn't change it: ${err instanceof Error ? err.message : String(err)}`)).then(redraw)
      })
    }
    if (!done) {
      buttons.createEl('button', { text: 'Swap', attr: { 'aria-label': `Another one instead of ${entry.title}` } }).addEventListener('click', () => {
        const next = nextPick(entries, day, row, picks)
        if (!next) {
          new Notice('There\'s no other video for this row')
          return
        }
        settings.yogaSwaps[`${day}|${row}`] = next
        const old = dayText(new Date(now.getTime() - 3 * 86400 * 1000))
        for (const key of Object.keys(settings.yogaSwaps)) if (key < old) delete settings.yogaSwaps[key]
        void plugin.saveSettings()
        redraw()
      })
    }
  }
  return state
}

/** "Did it": logged as when Plex says so; pressed again, what it added is taken back. */
async function didIt(plugin: PlexMediaNotesPlugin, log: ExerciseLog, entry: ExerciseEntry, day: string, done: boolean): Promise<void> {
  if (done) {
    if (!await log.undo(day, entry.path)) new Notice(`This was logged by hand: take ${day} out of the video's Dates to undo it`)
  } else {
    const how = await log.log(entry, day, log.dailyNote(day), 'hand')
    if (how === 'missing') new Notice(`There's no daily note for ${day} yet`)
  }
  await plugin.saveSettings()
  // The notes' new properties reach Obsidian's cache a moment later.
  await new Promise<void>(resolve => { window.setTimeout(resolve, 300) })
}
