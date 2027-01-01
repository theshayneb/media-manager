import { App, normalizePath, Notice, Platform, PluginSettingTab, setIcon, Setting } from 'obsidian'
import type PlexMediaNotesPlugin from './main'
import { cleanOmdbKey } from './discover-data'
import { testGoogleBooks, testOmdbKey } from './discover'
import { steamGridCovers } from './steamgriddb'
import { wordList } from './reactions'
import {
  DEFAULT_FILE_NAMES,
  DEFAULT_FOLDERS,
  DEFAULT_MATCH_BY,
  BOOKS_LIBRARY,
  ensureSteamLibrary,
  mergeLibraries,
  retarget,
  STEAM_LIBRARY,
  type LibrarySetting,
} from './config'
import { OTHER_CHARS, ratingKeyFromLink, renderFileName, REPLACEABLE_CHARS, type LibraryTarget, type MatchBy, type PlexItem } from './notes'
import { PlexClient } from './plex'
import { SteamClient } from './steam'
import { readSteamCollections } from './steam-local'
import { PropertyNameSuggest } from './property-suggest'
import { defaultProperties, defaultValues, linkPropertyNames, sourcesFor, collectionStatusText, parseCollectionStatus, type FieldSource } from './properties'
import { groupByKind, keptEntries, kindOfLibrary, kindOfPath, OTHER_KIND, type KeptEntry } from './remembered'

const noteName = (path: string): string => path.split('/').pop()!.replace(/\.md$/, '')
const folderOf = (path: string): string => path.split('/').slice(0, -1).join('/')

const PREVIEW_ITEMS: PlexItem[] = [
  { ratingKey: '1', type: 'movie', title: 'Mission: Impossible' },
  { ratingKey: '2', type: 'movie', title: 'Face/Off' },
  { ratingKey: '3', type: 'movie', title: 'What About Bob?' },
]

const MATCH_LABELS: Record<MatchBy, string> = {
  loose: 'Link, title, title and year, or file name',
  format: 'Link or file name',
  link: 'Link only',
}

const PLAY_COUNT_SCHEDULE: Record<string, string> = {
  0: 'Off',
  2: 'Every 2 hours',
  6: 'Every 6 hours',
  12: 'Every 12 hours',
  24: 'Once a day',
}

const TARGET_LABELS: Record<LibraryTarget, string> = {
  movie: 'Movies',
  tv: 'TV shows',
  documentary: 'Documentaries',
  music: 'Music (one note per track)',
  game: 'Video games',
  book: 'Books',
  skip: 'Skip',
}

/** Which types each kind of library can be: Steam only holds games, Plex never does. */
function targetChoices(key: string): [string, string][] {
  const only = key === STEAM_LIBRARY ? 'game' : key === BOOKS_LIBRARY ? 'book' : null
  return Object.entries(TARGET_LABELS).filter(([target]) =>
    only ? target === only || target === 'skip' : target !== 'game' && target !== 'book')
}

/** Which settings headings are folded, on this device (local storage). */
const FOLDED_SETTINGS = 'pmn-folded-settings'

/** Each connection, library, "More" and long list starts closed; the main headings are open. */
function startsClosed(key: string): boolean {
  return key === 'remembered' || (key.includes('/') && !/^remembered\/[^/]+\/./.test(key))
}

/** "Saved: OMDb, SteamGridDB. Not set: ListenBrainz.", without showing any key. */
function savedText(connections: [name: string, value: string | undefined][]): string {
  const saved = connections.filter(([, value]) => value).map(([name]) => name)
  const missing = connections.filter(([, value]) => !value).map(([name]) => name)
  return [saved.length && `Saved: ${saved.join(', ')}.`, missing.length && `Not set: ${missing.join(', ')}.`].filter(Boolean).join(' ')
}

/** The parts of the page that the settings about syncing, daily notes and the check-in are drawn in. */
type Slots = Record<'device' | 'sync' | 'syncMore' | 'checkIn' | 'checkInAsk' | 'checkInEnd' | 'checkInMore' | 'daily' | 'dailyMore' | 'plex' | 'plexMore', HTMLElement>

export class PlexNotesSettingTab extends PluginSettingTab {
  /** The headings now on the page, for "Expand all" and "Collapse all". */
  private pmnHeadings: { key: string, show: (open: boolean) => void }[] = []

  constructor(app: App, private readonly plugin: PlexMediaNotesPlugin) {
    super(app, plugin)
  }

  private save(): Promise<void> {
    return this.plugin.saveSettings()
  }

  display(): void {
    const { containerEl } = this
    containerEl.empty()

    containerEl.addClass('pmn-settings')
    this.pmnHeadings = []
    const buttons = containerEl.createDiv({ cls: 'pmn-settings-buttons' })
    buttons.createEl('button', { text: 'Expand all' }).addEventListener('click', () => this.setAllOpen(true))
    buttons.createEl('button', { text: 'Collapse all' }).addEventListener('click', () => this.setAllOpen(false))

    // The headings first, in the page's order; each setting is then drawn under its own.
    const device = this.heading(containerEl, 'device', 'This device', { desc: 'Not synced, so each device can be set differently.' })
    this.displayConnections(this.heading(containerEl, 'connections', 'Connections'))
    this.displayLibraries(this.heading(containerEl, 'libraries', 'Libraries', { desc: 'What each library holds, where its notes go and what they contain.' }))
    const sync = this.heading(containerEl, 'syncing', 'Syncing', { desc: 'What a sync may change in your notes.' })
    const checkIn = this.heading(containerEl, 'check-in', 'Daily check-in', { desc: 'One time a day for everything waiting for your answer, and how what you finished felt.' })
    const daily = this.heading(containerEl, 'daily', 'Daily notes', { desc: 'What you watched and read, added to that day\'s note.' })
    const plex = this.heading(containerEl, 'plex', 'Plex playlist and collections')
    const at: Slots = {
      device,
      sync: sync.createDiv(),
      syncMore: this.more(sync, 'syncing'),
      checkIn: checkIn.createDiv(),
      checkInAsk: checkIn.createDiv(),
      checkInEnd: checkIn.createDiv(),
      checkInMore: this.more(checkIn, 'check-in'),
      daily: daily.createDiv(),
      dailyMore: this.more(daily, 'daily'),
      plex: plex.createDiv(),
      plexMore: this.more(plex, 'plex'),
    }
    this.displaySyncing(at)
    this.displayReactions(at)
    this.displayPlexLists(at)
    this.displayRemembered(this.heading(containerEl, 'remembered', 'Remembered choices', { desc: 'What the plugin remembers from your answers in pop-ups, to forget.' }))
    const advanced = this.heading(containerEl, 'advanced', 'Advanced')
    this.displayNewNotes(this.heading(advanced, 'advanced/new-notes', 'Genres, file names and images', { level: 2, desc: 'For new notes in every library.' }))
  }

  /**
   * A heading that folds what's under it; returns the element to draw that in. What's folded is
   * remembered under `key` on this device (local storage), not synced.
   */
  private heading(parent: HTMLElement, key: string, name: string, options: { level?: 1 | 2 | 3, desc?: string } = {}): HTMLElement {
    const { level = 1, desc } = options
    const setting = new Setting(parent).setName(name).setHeading().setClass('pmn-settings-heading')
    if (level > 1) setting.setClass('is-nested')
    if (desc) setting.setDesc(desc)
    const chevron = createSpan({ cls: 'pmn-settings-chevron' })
    setIcon(chevron, 'chevron-down')
    setting.nameEl.prepend(chevron)
    const body = parent.createDiv({ cls: 'pmn-settings-body' })

    const button = setting.infoEl
    button.setAttr('role', 'button')
    button.setAttr('tabindex', '0')
    let open = true
    const show = (value: boolean) => {
      open = value
      body.toggle(open)
      setting.settingEl.toggleClass('is-collapsed', !open)
      button.setAttr('aria-expanded', String(open))
    }
    show(!(this.folded()[key] ?? startsClosed(key)))
    const flip = () => {
      show(!open)
      this.app.saveLocalStorage(FOLDED_SETTINGS, { ...this.folded(), [key]: !open })
    }
    button.addEventListener('click', flip)
    button.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      flip()
    })
    this.pmnHeadings.push({ key, show })
    return body
  }

  /** The rarely needed settings of one part of the page. */
  private more(parent: HTMLElement, key: string): HTMLElement {
    return this.heading(parent, `${key}/more`, 'More', { level: 3 })
  }

  /** Which headings were folded (true) or unfolded (false) on this device. */
  private folded(): Record<string, boolean> {
    const stored: unknown = this.app.loadLocalStorage(FOLDED_SETTINGS)
    return stored && typeof stored === 'object' ? stored as Record<string, boolean> : {}
  }

  private setAllOpen(open: boolean): void {
    const folded = { ...this.folded() }
    for (const { key, show } of this.pmnHeadings) {
      show(open)
      folded[key] = !open
    }
    this.app.saveLocalStorage(FOLDED_SETTINGS, folded)
  }

  /** Everything needed to reach Plex, Steam and the databases "Add something new" searches. */
  private displayConnections(parent: HTMLElement): void {
    const { settings } = this.plugin
    const { steam } = settings
    this.displayPlex(this.heading(parent, 'connections/plex', 'Plex', { level: 2, desc: savedText([['server address', settings.serverUrl], ['token', settings.token]]) }))
    this.displaySteam(this.heading(parent, 'connections/steam', 'Steam', { level: 2, desc: savedText([['API key', steam.apiKey], ['account', steam.account]]) }))
    this.displayOtherSources(this.heading(parent, 'connections/other', 'Covers, movies, books and music', {
      level: 2,
      desc: savedText([['SteamGridDB', steam.gridKey], ['OMDb', settings.omdbKey], ['Google Books', settings.googleBooksKey], ['ListenBrainz', settings.listenbrainzUser]]),
    }))
  }

  private displayPlex(el: HTMLElement): void {
    const settings = this.plugin.settings

    new Setting(el)
      .setName('Server address')
      .setDesc('For example http://192.168.1.10:32400')
      .addText(text => text
        .setPlaceholder('http://192.168.1.10:32400')
        .setValue(settings.serverUrl)
        .onChange(async value => {
          settings.serverUrl = value.trim()
          await this.save()
        }))

    new Setting(el)
      .setName('Token')
      .setDesc('Your X-Plex-Token. In Plex Web, open any item, choose "Get info" and then "View XML", and copy the value after X-Plex-Token= in the address bar.')
      .addText(text => {
        text.inputEl.type = 'password'
        text
          .setValue(settings.token)
          .onChange(async value => {
            settings.token = value.trim()
            await this.save()
          })
      })

    new Setting(el)
      .setName('Test Plex')
      .setDesc('Connects to the server with the address and token, to check them.')
      .addButton(button => button
        .setButtonText('Test')
        .onClick(async () => {
          button.setDisabled(true)
          try {
            if (!settings.serverUrl || !settings.token) throw new Error('enter the server address and token first')
            const plex = new PlexClient(settings.serverUrl, settings.token)
            await plex.machineIdentifier()
            const libraries = await plex.libraries()
            new Notice(`Plex: connected, ${libraries.length} librar${libraries.length === 1 ? 'y' : 'ies'} found`, 8000)
          } catch (err) {
            new Notice(`Plex: ${errorMessage(err)}`, 10000)
          } finally {
            button.setDisabled(false)
          }
        }))
  }

  private displayLibraries(el: HTMLElement): void {
    new Setting(el)
      .setDesc('Load your Plex libraries, then open each one (and the Steam and books libraries) to choose what it holds, where its notes go and what they contain.')
      .addButton(button => button
        .setButtonText('Load libraries')
        .onClick(async () => {
          button.setDisabled(true)
          try {
            await this.loadLibraries()
            new Notice('Plex libraries loaded')
          } catch (err) {
            new Notice(`Could not reach Plex: ${errorMessage(err)}`)
          } finally {
            button.setDisabled(false)
            this.refresh()
          }
        }))

    const libraries = Object.entries(this.plugin.settings.libraries)
    const skipped = libraries.filter(([, lib]) => lib.target === 'skip')
    for (const [key, lib] of libraries) if (lib.target !== 'skip') this.displayLibrary(el, key, lib)
    if (!skipped.length) return
    const skippedEl = this.heading(el, 'libraries/skipped', `Skipped libraries (${skipped.length})`, { level: 2, desc: 'These get no notes.' })
    for (const [key, lib] of skipped) this.displayLibrary(skippedEl, key, lib)
  }

  private displayLibrary(parent: HTMLElement, key: string, lib: LibrarySetting): void {
    const body = this.heading(parent, `library/${key}`, lib.title, { level: 2, desc: lib.target === 'skip' ? undefined : `${TARGET_LABELS[lib.target]} · ${lib.folder}` })
    const el = body.createDiv()

    new Setting(el)
      .setName('Type')
      .setDesc('What this library holds. Skipped libraries get no notes.')
      .addDropdown(dropdown => {
        for (const [value, label] of targetChoices(key)) dropdown.addOption(value, label)
        dropdown
          .setValue(lib.target)
          .onChange(async value => {
            retarget(lib, value as LibraryTarget)
            await this.save()
            this.refresh()
          })
      })
    if (lib.target === 'skip') return
    const propertiesEl = this.heading(body, `library/${key}/properties`, 'Properties', { level: 3 })
    const more = this.more(body, `library/${key}`)
    const kind = lib.target
    const music = kind === 'music'
    const game = kind === 'game'
    const book = kind === 'book'

    new Setting(el)
      .setName('Folder')
      .setDesc('New notes go here. Existing notes are looked for here too, including subfolders.')
      .addText(text => text
        .setPlaceholder(DEFAULT_FOLDERS[kind])
        .setValue(lib.folder)
        .onChange(async value => {
          lib.folder = value.trim() || DEFAULT_FOLDERS[kind]
          await this.save()
        }))

    new Setting(el)
      .setName('File name')
      .setDesc(music
        ? 'Use {{artist}}, {{title}}, {{album}}, {{albumartist}}, {{track}}, {{disc}} and {{year}}. Empty brackets and dangling dashes are dropped.'
        : book
          ? 'Use {{title}}, {{author}} and {{year}}. Empty brackets are dropped when a book has no year, and a trailing "by" when it has no author.'
          : 'Use {{title}} and {{year}}. Empty brackets are dropped when an item has no year.')
      .addText(text => text
        .setPlaceholder(DEFAULT_FILE_NAMES[kind])
        .setValue(lib.fileNameFormat)
        .onChange(async value => {
          lib.fileNameFormat = value.trim() || DEFAULT_FILE_NAMES[kind]
          await this.save()
        }))

    new Setting(more)
      .setName('Recognise existing notes by')
      .setDesc('How a note already in the folder is recognised as this item, so no second note is made. The link is the Plex address or Steam Store page in the note. Case, accents and punctuation are ignored in names. A note linking to a different item never matches by name.')
      .addDropdown(dropdown => {
        for (const [value, label] of Object.entries(MATCH_LABELS)) dropdown.addOption(value, label)
        dropdown
          .setValue(lib.matchBy ?? DEFAULT_MATCH_BY[kind])
          .onChange(async value => {
            lib.matchBy = value as MatchBy
            await this.save()
          })
      })

    new Setting(el)
      .setName('Genres to leave out')
      .setDesc('Genres never written in this library, even ones in "Genres to keep" (under Advanced). Separate them with commas.')
      .addText(text => text
        .setPlaceholder('For example romance, horror')
        .setValue((lib.leaveOutGenres ?? []).join(', '))
        .onChange(async value => {
          lib.leaveOutGenres = [...new Set(value.split(',').map(g => g.trim()).filter(Boolean))]
          await this.save()
        }))

    this.displayProperties(propertiesEl, lib)

    const defaults = defaultValues(kind)
    if (book) {
      this.addValueSetting(more, 'New book', 'For "Watched or played status": the status a new book note starts with.',
        () => lib.values.unwatched, v => { lib.values.unwatched = v || defaults.unwatched })
    } else if (game) {
      this.addValueSetting(more, 'Played', 'For "Watched or played status": a game with any playtime. Steam can\'t tell when a game is finished, so set that by hand.',
        () => lib.values.started, v => { lib.values.started = v || defaults.started })
      this.addValueSetting(more, 'Not played', 'For "Watched or played status": a game never played.',
        () => lib.values.unwatched, v => { lib.values.unwatched = v || defaults.unwatched })
      new Setting(more)
        .setName('Status from Steam collections')
        .setDesc('One per line, "collection: status". A game in one of these Steam collections gets that status instead of the played or not played one, the first line that applies winning. A line ending in "(until started)" only counts for a game you haven\'t started (no playtime, and its status empty or not played), so a started game is never set back to, say, planned. A sync asks before changing a note\'s status this way, even backwards (say, completed to revisit); one you leave unticked isn\'t offered again until the collection changes. Collections are only read on a computer with Steam.')
        .addTextArea(text => {
          text.inputEl.rows = 6
          text.setPlaceholder('Collection: status')
            .setValue(collectionStatusText(lib.values.collectionStatus))
            .onChange(async value => {
              lib.values.collectionStatus = parseCollectionStatus(value)
              await this.save()
            })
        })
    } else if (!music) {
      this.addValueSetting(more, 'Watched', 'For "Watched or played status": a movie that has been played, or a show with every episode watched.',
        () => lib.values.watched, v => { lib.values.watched = v || defaults.watched })
      this.addValueSetting(more, 'Started', 'For "Watched or played status": a movie stopped part way, or a show with some episodes watched.',
        () => lib.values.started, v => { lib.values.started = v || defaults.started })
      this.addValueSetting(more, 'Not watched', 'For "Watched or played status": everything else.',
        () => lib.values.unwatched, v => { lib.values.unwatched = v || defaults.unwatched })
    }
    this.addValueSetting(more, 'Type tag', 'For "Type tag".',
      () => lib.values.tag, v => { lib.values.tag = v || defaults.tag })
  }

  private displayProperties(el: HTMLElement, lib: LibrarySetting): void {
    el.createEl('p', {
      cls: 'setting-item-description',
      text: 'What new notes contain, in this order. On each row: the property\'s name in your notes (start typing to pick one already in your vault), then where its value comes from (the source is in brackets). Ones the source has no value for are left empty. Switch on a row\'s toggle to also fill it in on existing notes where it\'s missing or empty.',
    })

    lib.properties.forEach((mapping, index) => {
      const row = new Setting(el)
        .addText(text => {
          text
            .setPlaceholder('Property name')
            .setValue(mapping.name)
            .onChange(async value => {
              mapping.name = value
              await this.save()
            })
          new PropertyNameSuggest(this.app, text.inputEl)
        })
        .addDropdown(dropdown => {
          // Only what this kind of library can use, A–Z (a row's own choice is always kept).
          for (const [value, label] of sourcesFor(lib.target, mapping.source)) dropdown.addOption(value, label)
          dropdown
            .setValue(mapping.source)
            .onChange(async value => {
              const typed = (source: string) => source === 'text' || source === 'fileTag'
              const textChanged = typed(mapping.source) !== typed(value)
              mapping.source = value as FieldSource
              await this.save()
              // Only the "Fixed text" choice changes the row's layout.
              if (textChanged) this.refresh()
            })
        })
      // Every row laid out the same: name, source, a slot for the tag name or fixed text, then the rest.
      row.settingEl.addClass('pmn-prop-row')
      if (mapping.source === 'text' || mapping.source === 'fileTag') {
        row.addText(text => {
          text
            .setPlaceholder(mapping.source === 'fileTag' ? 'Tag, e.g. TXXX/TEMPO' : 'Value')
            .setValue(mapping.text ?? '')
            .onChange(async value => {
              mapping.text = value
              await this.save()
            })
          text.inputEl.addClass('pmn-prop-extra')
        })
      } else row.controlEl.createDiv('pmn-prop-extra')
      row.addToggle(toggle => {
        toggle
          .setTooltip('Fill in on existing notes when empty')
          .setValue(mapping.fill ?? false)
          .onChange(async value => {
            mapping.fill = value
            await this.save()
          })
      })
      row
        .addExtraButton(button => button
          .setIcon('arrow-up')
          .setTooltip('Move up')
          .setDisabled(index === 0)
          .onClick(() => this.moveProperty(lib, index, -1)))
        .addExtraButton(button => button
          .setIcon('arrow-down')
          .setTooltip('Move down')
          .setDisabled(index === lib.properties.length - 1)
          .onClick(() => this.moveProperty(lib, index, 1)))
        .addExtraButton(button => button
          .setIcon('trash')
          .setTooltip('Remove')
          .onClick(async () => {
            lib.properties.splice(index, 1)
            await this.save()
            this.refresh()
          }))
    })

    new Setting(el)
      .addButton(button => button
        .setButtonText('Add property')
        .setCta()
        .onClick(async () => {
          lib.properties.push({ name: '', source: 'summary' })
          await this.save()
          this.refresh()
        }))
      .addButton(button => button
        .setButtonText('Reset to defaults')
        .onClick(async () => {
          if (lib.target === 'skip') return
          lib.properties = defaultProperties(lib.target)
          await this.save()
          this.refresh()
        }))
  }

  private displayNewNotes(containerEl: HTMLElement): void {
    const settings = this.plugin.settings

    new Setting(containerEl)
      .setName('Images folder')
      .setDesc('Plex posters are downloaded into this folder inside each library\'s folder, for properties set to "Poster image". The tracks of an album share one cover.')
      .addText(text => text
        .setPlaceholder('Images')
        .setValue(settings.imagesSubfolder)
        .onChange(async value => {
          settings.imagesSubfolder = value.trim() || 'Images'
          await this.save()
        }))

    const charsEl = this.heading(containerEl, 'advanced/new-notes/characters', 'Characters in file names', { level: 3 })
    const preview = charsEl.createEl('p', { cls: 'setting-item-description' })
    const updatePreview = () => {
      const naming = { format: '{{title}}', replacements: settings.fileNameReplacements }
      const examples = PREVIEW_ITEMS.map(item => `${item.title} → ${renderFileName(naming, item)}`)
      preview.setText(`These characters can't be in file names. Choose what each becomes, or leave it empty to drop it. For example: ${examples.join(';  ')}`)
    }
    updatePreview()

    const chars: { key: string, label: string }[] = [
      ...REPLACEABLE_CHARS.map(char => ({ key: char, label: `Replace ${char}` })),
      { key: 'other', label: `Replace ${OTHER_CHARS}` },
    ]
    for (const { key, label } of chars) {
      new Setting(charsEl)
        .setName(label)
        .addText(text => text
          .setPlaceholder('Dropped')
          .setValue(settings.fileNameReplacements[key] ?? '')
          .onChange(async value => {
            settings.fileNameReplacements[key] = value
            await this.save()
            updatePreview()
          }))
    }

    new Setting(containerEl)
      .setName('Genres to keep')
      .setDesc('Only these genres are written to notes; an item\'s others are left out (Drama, Sci-Fi and Family becomes just Sci-Fi). Other names count too, such as "Science fiction" for Sci-Fi. One per line or separated by commas; empty keeps every genre.')
      .addTextArea(text => {
        text.inputEl.rows = 8
        text.inputEl.addClass('pmn-genres')
        text
          .setValue(settings.allowedGenres.join('\n'))
          .onChange(async value => {
            settings.allowedGenres = [...new Set(value.split(/[\n,]/).map(g => g.trim()).filter(Boolean))]
            await this.save()
          })
      })
  }

  private displayReactions(at: Slots): void {
    const settings = this.plugin.settings
    new Setting(at.checkInAsk)
      .setName('Point out what you finish')
      .setDesc('After each background update, a notice lists the movies and shows (once every episode is watched) you finished lately, to react to. "React to what you just finished" and "React to this note" work either way.')
      .addToggle(toggle => toggle.setValue(settings.reactionInbox).onChange(async value => {
        settings.reactionInbox = value
        await this.save()
      }))
    new Setting(at.checkInAsk)
      .setName('Ask about every episode and game day')
      .setDesc('"Just finished" also lists each day you watched a show, with that day\'s episodes, whether or not the show is finished, and each day you played a game (Steam playtime going up, or a game linked in that day\'s daily note), with how long, so you can say how it felt. Off, a show is only listed once every episode is watched, and a game once it\'s in a completed or abandoned Steam collection.')
      .addToggle(toggle => toggle.setValue(settings.reactToEpisodes).onChange(async value => {
        settings.reactToEpisodes = value
        await this.save()
      }))
    new Setting(at.checkInAsk)
      .setName('Show the yoga and exercise logged for you')
      .setDesc('A step with what was added to your notes when Plex marked an exercise video finished, to take back or rate. Only on days with some.')
      .addToggle(toggle => toggle.setValue(settings.checkInExercise).onChange(async value => {
        settings.checkInExercise = value
        await this.save()
      }))
    const words = (name: string, desc: string, get: () => string[], set: (words: string[]) => void) => new Setting(at.checkInMore)
      .setName(name)
      .setDesc(desc)
      .addTextArea(text => {
        text.inputEl.rows = 6
        text.setValue(get().join('\n')).onChange(async value => {
          set(wordList(value))
          await this.save()
        })
      })
    words('Feelings to choose from', 'One per line. Taking one out only stops it being offered: notes that have it keep it.', () => settings.feelings, list => { settings.feelings = list })
    words('Themes to choose from', 'One per line. The pop-up also has a box for a theme of your own, just for that note. Taking one out only stops it being offered.', () => settings.reactionThemes, list => { settings.reactionThemes = list })
    words('Tags to choose from', 'Your own tags offered with them (added to the note\'s tags), one per line.', () => settings.reactionTags, list => { settings.reactionTags = list })
    const property = (name: string, get: () => string, set: (value: string) => void, fallback: string) => new Setting(at.checkInMore)
      .setName(name)
      .addText(text => text.setPlaceholder(fallback).setValue(get()).onChange(async value => {
        set(value.trim() || fallback)
        await this.save()
      }))
    property('Reactions property', () => settings.reactionsProperty, value => { settings.reactionsProperty = value }, 'Reactions')
    property('Feelings property', () => settings.feelingsProperty, value => { settings.feelingsProperty = value }, 'Feelings')
    property('Themes property', () => settings.themesProperty, value => { settings.themesProperty = value }, 'Themes')
    property('Why property', () => settings.whyProperty, value => { settings.whyProperty = value }, 'Why')
  }

  private displaySyncing(at: Slots): void {
    const settings = this.plugin.settings

    new Setting(at.daily)
      .setName('Watched episodes in daily notes')
      .setDesc('After each sync (and with the background update), the TV episodes you watched in Plex are added to that day\'s daily note, under the line set in "More" below: "▶️ [[Show]]: S02E05 – Title", one line per show, a second episode that day added to its line. Nothing in the note is changed or removed, nothing is added twice, and a daily note that doesn\'t exist isn\'t created (its day is tried again later, for up to a week).')
      .addToggle(toggle => toggle
        .setValue(settings.dailyEpisodes)
        .onChange(async value => {
          settings.dailyEpisodes = value
          await this.save()
        }))
    new Setting(at.dailyMore)
      .setName('Under the line')
      .setDesc('The daily note line episodes go under (and under the empty quote line right below it), as its text without quote markers, such as "[!writing] Journaling".')
      .addText(text => text
        .setPlaceholder('Callout line')
        .setValue(settings.dailyAnchor)
        .onChange(async value => {
          settings.dailyAnchor = value.trim() || '[!writing] Journaling'
          await this.save()
        }))
    new Setting(at.dailyMore)
      .setName('Quote markers')
      .setDesc('What each episode line starts with, before "- ▶️", such as "> >".')
      .addText(text => text
        .setPlaceholder('> >')
        .setValue(settings.dailyQuote)
        .onChange(async value => {
          settings.dailyQuote = value.trim()
          await this.save()
        }))
    new Setting(at.dailyMore)
      .setName('Link in a property')
      .setDesc('Every movie and show watched that day is also linked in this property of the daily note, added to what\'s there. Leave empty for none.')
      .addText(text => text
        .setPlaceholder('Related')
        .setValue(settings.dailyRelated)
        .onChange(async value => {
          settings.dailyRelated = value.trim()
          await this.save()
        }))
    new Setting(at.daily)
      .setName('Books you read')
      .setDesc('Also offer the books you read for that property: a book counts when its page count in the book reader goes up while it\'s open on this device. Reading that goes past midnight counts for the day you started.')
      .addToggle(toggle => toggle
        .setValue(settings.relatedBooks)
        .onChange(async value => {
          settings.relatedBooks = value
          await this.save()
        }))
    new Setting(at.daily)
      .setName('Yoga and exercise you finish')
      .setDesc('When Plex marks an exercise video finished, the day is added to its note\'s dates, and its activity and minutes to that day\'s daily note, without asking. Never twice, and a daily note that doesn\'t exist isn\'t created.')
      .addToggle(toggle => toggle
        .setValue(settings.logExercise)
        .onChange(async value => {
          settings.logExercise = value
          await this.save()
        }))
    new Setting(at.dailyMore)
      .setName('Exercise videos')
      .setDesc('The folder their notes are in, and the daily note property their minutes are added to.')
      .addText(text => text
        .setPlaceholder('Folder')
        .setValue(settings.exerciseFolder)
        .onChange(async value => {
          settings.exerciseFolder = value.trim()
          await this.save()
        }))
      .addText(text => text
        .setPlaceholder('Property')
        .setValue(settings.minutesProperty)
        .onChange(async value => {
          settings.minutesProperty = value.trim()
          await this.save()
        }))
    new Setting(at.dailyMore)
      .setName('Activity for a book you read')
      .setDesc('Added to the end of the daily note\'s list property named on the right when you add a book you read to its links, unless it\'s already there. Leave the activity empty for none.')
      .addText(text => text
        .setPlaceholder('📖 reading')
        .setValue(settings.readingActivity)
        .onChange(async value => {
          settings.readingActivity = value.trim()
          await this.save()
        }))
      .addText(text => text
        .setPlaceholder('Activities')
        .setValue(settings.activitiesProperty)
        .onChange(async value => {
          settings.activitiesProperty = value.trim()
          await this.save()
        }))
    new Setting(at.dailyMore)
      .setName('Daily notes folder and date format')
      .setDesc('Leave empty to use the settings of Obsidian\'s daily notes plugin. The format is the file name\'s, such as "YYYY-MM-DD".')
      .addText(text => text
        .setPlaceholder('Folder')
        .setValue(settings.dailyFolder)
        .onChange(async value => {
          settings.dailyFolder = value.trim()
          await this.save()
        }))
      .addText(text => text
        .setPlaceholder('Date format')
        .setValue(settings.dailyFormat)
        .onChange(async value => {
          settings.dailyFormat = value.trim()
          await this.save()
        }))

    new Setting(at.daily)
      .setName('Bedtime shows')
      .setDesc('Episodes of these shows watched between these times (someone else\'s bedtime viewing) aren\'t counted anywhere: not in daily notes, the dashboard\'s insights and habits, or what you just finished. One show per line; watched at other times, they count as usual.')
      .addTextArea(text => {
        text.inputEl.rows = 4
        text.setValue(settings.bedtimeShows.join('\n')).onChange(async value => {
          settings.bedtimeShows = wordList(value)
          await this.save()
        })
      })
    new Setting(at.daily)
      .setName('Between')
      .setDesc('24-hour times, such as 22:00 and 07:00 (overnight is fine).')
      .addText(text => text
        .setPlaceholder('22:00')
        .setValue(settings.bedtimeFrom)
        .onChange(async value => {
          settings.bedtimeFrom = value.trim()
          await this.save()
        }))
      .addText(text => text
        .setPlaceholder('07:00')
        .setValue(settings.bedtimeTo)
        .onChange(async value => {
          settings.bedtimeTo = value.trim()
          await this.save()
        }))

    new Setting(at.sync)
      .setName('Ask before every change')
      .setDesc('Show each new note, and each change to an existing one, in a pop-up to approve, untick or edit first. Checks against sources always ask.')
      .addToggle(toggle => toggle
        .setValue(settings.askBeforeChanges)
        .onChange(async value => {
          settings.askBeforeChanges = value
          await this.save()
        }))

    new Setting(at.sync)
      .setName('Start replacements ticked')
      .setDesc('When a pop-up offers to replace a value already in a note, it starts ticked, so applying uses it. Switched off, only clear-cut fixes start ticked (empty values, durations in hours, search links, genres) and other differences are kept unless you tick them.')
      .addToggle(toggle => toggle
        .setValue(settings.tickDifferences)
        .onChange(async value => {
          settings.tickDifferences = value
          await this.save()
        }))

    new Setting(at.sync)
      .setName('Rename notes to the file name format')
      .setDesc('Each sync renames existing notes whose name doesn\'t follow their library\'s file name format (for example, adding the year). A note that could belong to more than one item is left alone.')
      .addToggle(toggle => toggle
        .setValue(settings.renameExistingNotes)
        .onChange(async value => {
          settings.renameExistingNotes = value
          await this.save()
        }))

    new Setting(at.sync)
      .setName('Update play counts')
      .setDesc('Each sync copies play counts (and games\' playtime) from Plex and Steam into existing notes.')
      .addToggle(toggle => toggle
        .setValue(settings.updatePlayCounts)
        .onChange(async value => {
          settings.updatePlayCounts = value
          await this.save()
          this.refresh()
        }))

    new Setting(at.sync)
      .setName('Update ratings from Plex')
      .setDesc('Each sync copies a rating you changed in Plex into the note. A rating you changed in the note is never overwritten, and a note keeps its rating when Plex has none.')
      .addToggle(toggle => toggle
        .setValue(settings.updateRatings)
        .onChange(async value => {
          settings.updateRatings = value
          await this.save()
          this.refresh()
        }))

    new Setting(at.sync)
      .setName('Send ratings to Plex')
      .setDesc('When you change a rating in a note, or Plex has none, the pop-ups of syncs and the daily check-in offer to send it to Plex (so only with "Ask before every change" on).')
      .addToggle(toggle => toggle
        .setValue(settings.sendRatings)
        .onChange(async value => {
          settings.sendRatings = value
          await this.save()
        }))

    new Setting(at.syncMore)
      .setName('All ratings are in the star scale')
      .setDesc('Every note\'s rating is already 💣 ⭐⭐ ⭐⭐⭐ ⭐⭐⭐⭐ 🩷, so pop-ups never offer to convert one. Turn off only to bring back the offers for notes still in an older scale.')
      .addToggle(toggle => toggle
        .setValue(settings.allRatingsInStars)
        .onChange(async value => {
          settings.allRatingsInStars = value
          await this.save()
        }))

    new Setting(at.sync)
      .setName('Move statuses forward')
      .setDesc('Each sync moves a note\'s status forward as you watch or play: not watched, then started, then watched (games: not played, then played), using each library\'s status values. It never moves back, and a status of your own (such as revisit) is never changed.')
      .addToggle(toggle => toggle
        .setValue(settings.updateStatus)
        .onChange(async value => {
          settings.updateStatus = value
          await this.save()
          this.refresh()
        }))

    const kept = [settings.updatePlayCounts && 'play counts', settings.updateRatings && 'ratings', settings.updateStatus && 'statuses'].filter(Boolean)
    if (kept.length) {
      new Setting(at.sync)
        .setName('Update in the background')
        .setDesc(`Also update ${kept.join(' and ').replace(/ and (?=.* and )/, ', ')} (and Steam collections) while Obsidian is open. Nothing else happens in the background; new notes are only made when you sync.`)
        .addDropdown(dropdown => {
          for (const [value, label] of Object.entries(PLAY_COUNT_SCHEDULE)) dropdown.addOption(value, label)
          dropdown
            .setValue(String(settings.playCountHours))
            .onChange(async value => {
              settings.playCountHours = Number(value)
              await this.save()
              void this.plugin.updatePlayCountsIfDue()
            })
        })
    }
    new Setting(at.device)
      .setName('Run background tasks on this device')
      .setDesc('Background updates, the daily check-in and the weekly automatic collections and playlist only start on their own on devices where this is on. It\'s set for each device (on for computers, off for phones and tablets to begin with), so one device that\'s always open can do it for all. Syncs and commands you start yourself work everywhere.')
      .addToggle(toggle => toggle
        .setValue(this.plugin.backgroundHere())
        .onChange(value => {
          this.plugin.setBackgroundHere(value)
          if (value) void this.plugin.updatePlayCountsIfDue()
        }))
    new Setting(at.checkIn)
      .setName('Daily check-in')
      .setDesc('A 24-hour time, such as 19:00. Background updates then ask you nothing; everything waiting for your yes (play counts and playtimes to approve, links for your daily notes\' Related, what you finished) is asked once a day, from this time on, one pop-up after another. The command "Check in now" asks straight away. Leave it empty to be asked at every background update.')
      .addText(text => text
        .setPlaceholder('19:00')
        .setValue(settings.checkInAt)
        .onChange(async value => {
          settings.checkInAt = value.trim()
          await this.save()
        }))
    new Setting(at.checkInEnd)
      .setName('End the check-in with the Swarm review')
      .setDesc('Opens Better Calendars\' "Catch up on Swarm history" as the check-in\'s last step, and waits until you close it. Skipped on a device where Better Calendars isn\'t enabled.')
      .addToggle(toggle => toggle
        .setValue(settings.checkInSwarm)
        .onChange(async value => {
          settings.checkInSwarm = value
          await this.save()
        }))
    new Setting(at.checkInEnd)
      .setName('End the check-in with the journal')
      .setDesc('Opens Better Calendars\' evening check-in (how the day felt, one thing about it, one good thing) as the very last step, after the Swarm review, and waits until you close it. Skipped on a device where Better Calendars isn\'t enabled.')
      .addToggle(toggle => toggle
        .setValue(settings.checkInJournal)
        .onChange(async value => {
          settings.checkInJournal = value
          await this.save()
        }))
  }

  private displaySteam(containerEl: HTMLElement): void {
    const steam = this.plugin.settings.steam
    const changed = async () => {
      ensureSteamLibrary(this.plugin.settings)
      await this.save()
    }
    new Setting(containerEl)
      .setName('Steam Web API key')
      .setDesc('Get one at steamcommunity.com/dev/apikey (any domain name will do). Your profile\'s "Game details" privacy setting needs to be Public for Steam to list your games.')
      .addText(text => {
        text.inputEl.type = 'password'
        text.setValue(steam.apiKey).onChange(async value => {
          steam.apiKey = value.trim()
          await changed()
        })
      })
    new Setting(containerEl)
      .setName('Steam account')
      .setDesc('Your 17-digit Steam ID, your profile address, or your custom profile name.')
      .addText(text => text
        .setPlaceholder('steamcommunity.com/id/yourname')
        .setValue(steam.account)
        .onChange(async value => {
          steam.account = value.trim()
          await changed()
        }))
    new Setting(containerEl)
      .setName('Include free-to-play games')
      .setDesc('Also list free games in your library, played or not.')
      .addToggle(toggle => toggle
        .setValue(steam.includeFreeGames)
        .onChange(async value => {
          steam.includeFreeGames = value
          await this.save()
        }))
    new Setting(containerEl)
      .setName('Steam folder')
      .setDesc('Desktop only, for the "Games: your Steam collections" source: where Steam is installed on this computer, if it isn\'t in the usual place (Program Files on Windows, Application Support on a Mac). Your collections are read from Steam\'s own files there.')
      .addText(text => text
        .setPlaceholder('Usual place')
        .setValue(steam.folder ?? '')
        .onChange(async value => {
          steam.folder = value.trim()
          await this.save()
        }))
    new Setting(containerEl)
      .setName('Test Steam')
      .setDesc('Reads your games list once, to check the key and account, and adds the Steam library to the libraries below.')
      .addButton(button => button
        .setButtonText('Test')
        .onClick(async () => {
          button.setDisabled(true)
          try {
            const client = new SteamClient(steam.apiKey, steam.account, steam.includeFreeGames)
            const games = await client.ownedGames()
            ensureSteamLibrary(this.plugin.settings)
            await this.save()
            const collections = Platform.isDesktopApp ? readSteamCollections(await client.steamId(), steam.folder ?? '') : null
            const names = collections ? new Set([...collections.values()].flat()).size : 0
            new Notice(`Steam: found ${games.length} games${!Platform.isDesktopApp ? '' : collections ? `, and ${names} collection${names === 1 ? '' : 's'} on this computer` : '; your collections weren\'t found on this computer (check the Steam folder)'}`, 8000)
          } catch (err) {
            new Notice(`Steam: ${errorMessage(err)}`, 10000)
          } finally {
            button.setDisabled(false)
            this.refresh()
          }
        }))
  }

  /** Keys for the databases "Add something new" searches. */
  private displayOtherSources(containerEl: HTMLElement): void {
    const settings = this.plugin.settings
    const steam = settings.steam
    containerEl.createEl('p', {
      cls: 'setting-item-description',
      text: '"Add a movie, show, game or book" searches OMDb (movies and shows), Steam and HowLongToBeat (games) and Open Library (books, with summaries and dates from Google Books). Checks use them too.',
    })
    new Setting(containerEl)
      .setName('SteamGridDB API key')
      .setDesc('Optional. You can get a free key in your SteamGridDB profile preferences. With a key, the approval pop-up also offers covers from SteamGridDB to pick from, along with the Steam and HowLongToBeat covers. HowLongToBeat times need no key. They are looked up by name for the properties that use them, which are in the game defaults.')
      .addText(text => {
        text.inputEl.type = 'password'
        text.setValue(steam.gridKey ?? '').onChange(async value => {
          steam.gridKey = value.trim()
          await this.save()
        })
      })
      .addButton(button => button.setButtonText('Test').onClick(async () => {
        const key = (steam.gridKey ?? '').trim()
        if (!key) {
          new Notice('Paste your SteamGridDB API key first')
          return
        }
        button.setDisabled(true)
        try {
          const covers = await steamGridCovers(key, 620)
          new Notice(`SteamGridDB: the key works (${covers.length} covers for Portal 2)`, 8000)
        } catch (err) {
          new Notice(`SteamGridDB: ${errorMessage(err)}`, 10000)
        } finally {
          button.setDisabled(false)
        }
      }))
    new Setting(containerEl)
      .setName('OMDb API key')
      .setDesc('Needed for movies and TV shows. Get a free key at omdbapi.com, good for 1,000 searches a day. Paste the key or the link from OMDb\'s email; spaces and other stray characters are removed.')
      .addText(text => {
        text.setPlaceholder('For example a1b2c3d4').setValue(settings.omdbKey ?? '').onChange(async value => {
          settings.omdbKey = cleanOmdbKey(value)
          await this.save()
        })
      })
      .addButton(button => button.setButtonText('Test').onClick(async () => {
        button.setDisabled(true)
        new Notice(await testOmdbKey(settings.omdbKey ?? ''), 10_000)
        button.setDisabled(false)
      }))
    new Setting(containerEl)
      .setName('Google Books API key')
      .setDesc('Optional. Book summaries come from Google Books (the publisher\'s description), with Open Library\'s when Google Books has none. It works without a key; one (free, from the Google Cloud console, with the Books API enabled) only raises the daily limit.')
      .addText(text => text
        .setPlaceholder('Optional')
        .setValue(settings.googleBooksKey ?? '')
        .onChange(async value => {
          settings.googleBooksKey = value.trim()
          await this.save()
        }))
      .addButton(button => button.setButtonText('Test').onClick(async () => {
        button.setDisabled(true)
        new Notice(await testGoogleBooks(settings.googleBooksKey ?? ''), 10_000)
        button.setDisabled(false)
      }))
    new Setting(containerEl)
      .setName('ListenBrainz username')
      .setDesc('Optional. The media dashboard\'s recommendations then show the songs ListenBrainz recommends for you (from listeners with taste like yours) that you don\'t have. No key is needed.')
      .addText(text => text
        .setPlaceholder('Optional')
        .setValue(settings.listenbrainzUser ?? '')
        .onChange(async value => {
          settings.listenbrainzUser = value.trim()
          await this.save()
        }))
  }

  /** The playlist and collections the plugin makes in Plex. */
  private displayPlexLists(at: Slots): void {
    const settings = this.plugin.settings
    new Setting(at.plex)
      .setName('Revisit playlist every week')
      .setDesc('Makes a playlist in Plex called "Revisit" again each week: 50 songs you haven\'t played in six months that sound like your ⭐⭐⭐⭐ and 🩷 ones. It needs Plex Pass and sonic analysis switched on for your music library. Make it any time with the command "Make the Revisit playlist in Plex" or on the media dashboard.')
      .addToggle(toggle => toggle.setValue(settings.revisitWeekly).onChange(async value => {
        settings.revisitWeekly = value
        await this.save()
      }))
    new Setting(at.plexMore)
      .setName('Property naming collections')
      .setDesc('The property in movie and show notes that names the Plex collections they go in. After a sync, collections it names that would change in Plex are offered, to send.')
      .addText(text => text
        .setPlaceholder('Playlist')
        .setValue(settings.collectionsProperty)
        .onChange(async value => {
          settings.collectionsProperty = value.trim()
          await this.save()
        }))
    new Setting(at.plex)
      .setName('Automatic collections in Plex')
      .setDesc('One a line, "Name: tag or theme": a collection in Plex holding every movie or show note with that tag, or with it in its Themes (such as "Found family: found family"), sent again every week. Bases send their own collections with the "Plex collection" view\'s button.')
      .addTextArea(text => {
        text.setPlaceholder('Comfort: comfort')
          .setValue(settings.collectionRules)
          .onChange(async value => {
            settings.collectionRules = value
            await this.save()
          })
        text.inputEl.rows = 4
      })
  }

  /**
   * Everything remembered from answers in pop-ups, each to forget: one collapsible section per
   * kind of choice, its entries under their kind of media, in alphabetical order.
   */
  private displayRemembered(containerEl: HTMLElement): void {
    const settings = this.plugin.settings
    const notes = this.notesByItem()
    this.displayMerged(this.heading(containerEl, 'remembered/merged', `Notes you chose for items (${Object.keys(settings.merged).length})`, { level: 2, desc: 'Use an existing note, and Tie this note to a Plex item.' }))
    this.displayIgnored(this.heading(containerEl, 'remembered/ignored', `Skipped every time (${Object.keys(settings.ignored).length})`, { level: 2 }))
    this.displayUnmatchedIgnored(this.heading(containerEl, 'remembered/unmatched', `Notes that match nothing, ignored (${settings.unmatchedIgnored.length})`, { level: 2 }))
    const kept = keptEntries(settings.keptValues, settings.keptLinks)
    this.displayKept(this.heading(containerEl, 'remembered/kept', `Kept as they were (${kept.length})`, { level: 2 }), kept, notes)
    const locked = Object.values(settings.lockedProperties).reduce((sum, names) => sum + names.length, 0)
    this.displayLocked(this.heading(containerEl, 'remembered/locked', `Never changed (${locked})`, { level: 2 }))
    this.displayNotInterested(this.heading(containerEl, 'remembered/not-interested', `Not interested (${settings.notInterested.length})`, { level: 2 }))
  }

  /** A heading for one kind of media within a list of remembered choices. */
  private kindHeading(containerEl: HTMLElement, list: string, kind: string, count: number): HTMLElement {
    return this.heading(containerEl, `remembered/${list}/${kind}`, `${kind} (${count})`, { level: 3 })
  }

  /** The notes in the libraries' folders by the item their link (or a tie) points to. */
  private notesByItem(): Map<string, string> {
    const settings = this.plugin.settings
    const libraries = Object.values(settings.libraries).filter(lib => lib.target !== 'skip')
    const linkNames = [...new Set(libraries.flatMap(lib => linkPropertyNames(lib.properties)))]
    const folders = [...new Set(libraries.map(lib => normalizePath(lib.folder)))]
    const notes = new Map<string, string>()
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!folders.some(folder => file.path.startsWith(`${folder}/`))) continue
      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
      for (const name of linkNames) {
        const key = ratingKeyFromLink(frontmatter[name])
        if (key && !notes.has(key)) notes.set(key, file.path)
      }
    }
    for (const [key, item] of Object.entries(settings.merged)) notes.set(key, item.path)
    return notes
  }

  /** Properties you said never to change in a note ("Never for this note" in a pop-up), each to forget. */
  private displayLocked(containerEl: HTMLElement): void {
    const settings = this.plugin.settings
    const entries = Object.entries(settings.lockedProperties)
      .flatMap(([path, names]) => names.map(name => ({ path, name })))
    new Setting(containerEl).setDesc(entries.length
      ? 'Properties you locked in a pop-up: syncs and checks never change them in that note. Forget one to have it offered again.'
      : 'Nothing yet. Press the lock next to a line in a change pop-up to never change that property in that note.')
    for (const [kind, list] of groupByKind(entries, e => kindOfPath(settings.libraries, e.path), e => noteName(e.path), e => e.name)) {
      const kindEl = this.kindHeading(containerEl, 'locked', kind, list.length)
      for (const { path, name } of list) {
        new Setting(kindEl)
          .setName(noteName(path))
          .setDesc(`${name} · ${folderOf(path)}`)
          .addButton(button => button
            .setButtonText('Forget')
            .onClick(async () => {
              const left = (settings.lockedProperties[path] ?? []).filter(n => n !== name)
              if (left.length) settings.lockedProperties[path] = left
              else delete settings.lockedProperties[path]
              await this.save()
              this.refresh()
            }))
      }
    }
  }

  /** Recommendations you said "Not interested" to: notes by name, items without notes counted. */
  private displayNotInterested(containerEl: HTMLElement): void {
    const settings = this.plugin.settings
    const count = settings.notInterested.length
    new Setting(containerEl)
      .setDesc(count
        ? 'Suggestions you said "Not interested" to on the recommendations page aren\'t suggested again. Forget one to see it again.'
        : 'Nothing yet. Suggestions you say "Not interested" to on the recommendations page show up here.')
      .addButton(button => button
        .setButtonText('Forget all')
        .setDisabled(!count)
        .onClick(async () => {
          settings.notInterested = []
          await this.save()
          this.refresh()
        }))
    const paths = settings.notInterested.filter(id => id.startsWith('note:')).map(id => id.slice('note:'.length))
    for (const [kind, list] of groupByKind(paths, path => kindOfPath(settings.libraries, path), noteName)) {
      const kindEl = this.kindHeading(containerEl, 'not-interested', kind, list.length)
      for (const path of list) {
        new Setting(kindEl)
          .setName(noteName(path))
          .setDesc(folderOf(path))
          .addButton(button => button
            .setButtonText('Forget')
            .onClick(async () => {
              settings.notInterested = settings.notInterested.filter(id => id !== `note:${path}`)
              await this.save()
              this.refresh()
            }))
      }
    }
    const items = settings.notInterested.length - paths.length
    if (items) {
      new Setting(containerEl)
        .setName(`${items} item${items === 1 ? '' : 's'} without a note`)
        .setDesc('Plex items and Steam games you have no note for; only "Forget all" brings them back.')
    }
  }

  /** Values and links you chose to keep in pop-ups, which aren't offered again while they stay the same. */
  private displayKept(containerEl: HTMLElement, kept: KeptEntry[], notes: Map<string, string>): void {
    const settings = this.plugin.settings
    new Setting(containerEl)
      .setDesc(kept.length
        ? 'Values and links you left unticked in a pop-up are kept and not offered again while they stay the same. Forget one to have syncs and checks offer it again.'
        : 'Nothing yet. Values and links you leave unticked in a pop-up are kept, and listed here.')
      .addButton(button => button
        .setButtonText('Forget all')
        .setDisabled(!kept.length)
        .onClick(async () => {
          settings.keptValues = {}
          settings.keptLinks = {}
          await this.save()
          this.refresh()
        }))
    const pathOf = (entry: KeptEntry): string | null =>
      entry.item.startsWith('book:') ? entry.item.slice('book:'.length) : notes.get(entry.item) ?? null
    const nameOf = (entry: KeptEntry): string => {
      const path = pathOf(entry)
      return path ? noteName(path) : `Item ${entry.item} (no note found)`
    }
    const kindOf = (entry: KeptEntry): string => {
      const path = pathOf(entry)
      return path ? kindOfPath(settings.libraries, path) : OTHER_KIND
    }
    for (const [kind, list] of groupByKind(kept, kindOf, nameOf, e => e.property)) {
      const kindEl = this.kindHeading(containerEl, 'kept', kind, list.length)
      for (const entry of list) {
        const offer = entry.offered === null ? '' : ` over "${entry.offered}"`
        new Setting(kindEl)
          .setName(nameOf(entry))
          .setDesc(`${entry.property}: kept "${entry.kept}"${offer}`)
          .addButton(button => button
            .setButtonText('Forget')
            .onClick(async () => {
              if (entry.links) delete settings.keptLinks[entry.key]
              else delete settings.keptValues[entry.key]
              await this.save()
              this.refresh()
            }))
      }
    }
  }

  /** Items tied to existing notes with "Use an existing note", each with a button to undo it. */
  private displayMerged(containerEl: HTMLElement): void {
    const settings = this.plugin.settings
    const entries = Object.entries(settings.merged)
    new Setting(containerEl).setDesc(entries.length
      ? 'Items you chose "Use an existing note" for. Syncs treat that note as theirs (filling in, play counts and ratings as usual) and never rename it. Unmerge one to have syncs match it by name again, or offer to create it.'
      : 'Nothing yet. Choose "Use an existing note" in the approval pop-up to tie an item to a note you already have, when their names differ.')
    for (const [kind, list] of groupByKind(entries, ([, item]) => kindOfLibrary(settings.libraries, item.libraryKey, item.library), ([, item]) => item.name)) {
      const kindEl = this.kindHeading(containerEl, 'merged', kind, list.length)
      for (const [key, item] of list) {
        new Setting(kindEl)
          .setName(item.name)
          .setDesc(`${item.library} → ${item.path.replace(/\.md$/, '')}`)
          .addButton(button => button
            .setButtonText('Unmerge')
            .onClick(async () => {
              delete settings.merged[key]
              await this.save()
              this.refresh()
            }))
      }
    }
  }

  /** Items "Skip every time" was chosen for, each with a button to un-ignore it. */
  private displayIgnored(containerEl: HTMLElement): void {
    const settings = this.plugin.settings
    const entries = Object.entries(settings.ignored)
    const heading = new Setting(containerEl)
      .setDesc(entries.length
        ? 'Plex items you chose "Skip every time" for. Syncs pass over them completely: no new notes, renames, fill-ins or play counts. Un-ignore one to be asked about it again on the next sync.'
        : 'Nothing yet. Choose "Skip every time" in the approval pop-up to have syncs pass over an item.')
    if (entries.length > 1) {
      heading.addButton(button => button
        .setButtonText('Un-ignore all')
        .onClick(async () => {
          settings.ignored = {}
          await this.save()
          this.refresh()
        }))
    }
    for (const [kind, list] of groupByKind(entries, ([, item]) => kindOfLibrary(settings.libraries, undefined, item.library), ([, item]) => item.name)) {
      const kindEl = this.kindHeading(containerEl, 'ignored', kind, list.length)
      for (const [key, item] of list) {
        new Setting(kindEl)
          .setName(item.name)
          .setDesc(`${item.library}, since ${new Date(item.since).toLocaleDateString()}`)
          .addButton(button => button
            .setButtonText('Un-ignore')
            .onClick(async () => {
              delete settings.ignored[key]
              await this.save()
              this.refresh()
            }))
      }
    }
  }

  /** Notes "Always ignore" was chosen for when a sync said they match nothing, each to stop ignoring. */
  private displayUnmatchedIgnored(containerEl: HTMLElement): void {
    const settings = this.plugin.settings
    const notes = settings.unmatchedIgnored
    new Setting(containerEl).setDesc(notes.length
      ? 'Notes you chose "Always ignore" for when a sync pointed out that they match nothing in Plex, Steam or Open Library. Stop ignoring one to have it pointed out again.'
      : 'Nothing yet. Choose "Always ignore" for a note a sync says matches nothing to stop it being pointed out.')
    for (const [kind, list] of groupByKind(notes, path => kindOfPath(settings.libraries, path), noteName)) {
      const kindEl = this.kindHeading(containerEl, 'unmatched', kind, list.length)
      for (const path of list) {
        new Setting(kindEl)
          .setName(noteName(path))
          .setDesc(folderOf(path))
          .addButton(button => button
            .setButtonText('Stop ignoring')
            .onClick(async () => {
              settings.unmatchedIgnored = settings.unmatchedIgnored.filter(p => p !== path)
              await this.save()
              this.refresh()
            }))
      }
    }
  }

  /** Redraws the page without losing the scroll position. */
  private refresh(): void {
    const scrollers: HTMLElement[] = []
    for (let el: HTMLElement | null = this.containerEl; el; el = el.parentElement) {
      if (el.scrollTop > 0) scrollers.push(el)
    }
    const positions = scrollers.map(el => el.scrollTop)
    this.display()
    scrollers.forEach((el, i) => { el.scrollTop = positions[i] })
  }

  private async moveProperty(lib: LibrarySetting, index: number, by: number): Promise<void> {
    const [moved] = lib.properties.splice(index, 1)
    lib.properties.splice(index + by, 0, moved)
    await this.save()
    this.refresh()
  }

  private addValueSetting(el: HTMLElement, name: string, desc: string, get: () => string, set: (value: string) => void): void {
    new Setting(el)
      .setName(name)
      .setDesc(desc)
      .addText(text => text
        .setValue(get())
        .onChange(async value => {
          set(value.trim())
          await this.save()
        }))
  }

  private async loadLibraries(): Promise<void> {
    const { serverUrl, token } = this.plugin.settings
    if (!serverUrl || !token) throw new Error('enter the server address and token first')
    const libraries = await new PlexClient(serverUrl, token).libraries()
    mergeLibraries(this.plugin.settings, libraries)
    await this.save()
  }
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
