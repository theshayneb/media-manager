import { App, Modal, moment, normalizePath, Notice, Platform, Plugin, TFile } from 'obsidian'
import { EmbeddedCard } from './embed-cards'
import { EMBED_LANGUAGE } from './embed-spec'
import { AddModal } from './add-modal'
import { checkableProperties, SyncModal, UnmatchedModal } from './check-modal'
import { askApproval, askOwner } from './approval-modal'
import { ExplainModal } from './explain-modal'
import { TieModal } from './tie-modal'
import { plexReady } from './config'
import { PlexClient } from './plex'
import { defaultSettings, loadSettings, mergeAnswers, type KeptAnswers, type PlexNotesSettings } from './config'
import { errorMessage, PlexNotesSettingTab } from './settings'
import { displayName, ratingKeyFromLink, type PlexItem } from './notes'
import { PlexSync, withTimeout } from './sync'
import { DEFAULT_TAGS } from './properties'
import { PLAYLIST_VIEW, playlistView } from './playlist-view'
import { COLLECTION_VIEW, collectionView } from './collection-view'
import { RECOMMEND_VIEW, RecommendView } from './recommend-view'
import { FinishedModal, ReactionModal, type ReactionAnswer } from './reaction-modal'
import { vaultPropertyValues } from './property-suggest'
import type { Finished } from './reactions'
import { RelatedModal, type RelatedAnswer } from './related-modal'
import { checkInDue, dayOf } from './schedule'
import { planRevisit, REVISIT_PLAYLIST, sendRevisit } from './playlist'
import { planCollections, planSignature, sendCollections } from './plex-collections'
import { parseCollectionRules } from './collections'
import { CollectionsModal } from './collections-modal'
import { minutesOf } from './daily-episodes'
import { BookReadingWatcher } from './reading-watch'
import { connectPlexAnywhere, type PlexConnection } from './plex-connect'
import { describeSettings, isSettingsData, mergeSettings, sameSettings, snapshot, stampChanges } from './settings-merge'
import { addStep, endCheckIn, endSync, renderCheckInSteps, startCheckIn, startSync, stepTo, syncUnderWay } from './check-in-steps'
import { loggedKey } from './exercise'
import { ExerciseModal, type LoggedVideo } from './exercise-modal'

/** Where each device keeps its own copy of your answers (`mergeAnswers`). */
const ANSWERS_BACKUP = 'pmn-kept-answers'
/** Since 0.0.207, the whole settings, with their stamps, so a copy Sync wrote over them is merged, not taken. */
const SETTINGS_BACKUP = 'pmn-settings-backup'
/** Whether this device runs background tasks ('on' or 'off'; unset: on for computers, off for phones and tablets). */
const BACKGROUND_HERE = 'pmn-background-here'

/**
 * The progress message in the corner during a sync or check. It comes back if it was closed (a
 * click hides a notice) or pushed out, so the progress stays in view to the end.
 */
class ProgressNotice {
  private notice: Notice

  constructor(message: string) {
    this.notice = new Notice(message, 0)
  }

  set(message: string): void {
    const el = (this.notice as { messageEl?: HTMLElement }).messageEl
    if (el && !el.isConnected) this.notice = new Notice(message, 0)
    else this.notice.setMessage(message)
  }

  hide(): void {
    this.notice.hide()
  }
}

/** Background updates wait this long after Obsidian starts, and for the vault to be this long without changes (ms). */
const SETTLE_AFTER_START = 3 * 60 * 1000
const SETTLE_QUIET = 60 * 1000
/** A settings save or merge that hasn't finished in this long is given up on, so later ones aren't held up (ms). */
const SETTINGS_TASK_WAIT = 30 * 1000

export default class PlexMediaNotesPlugin extends Plugin {
  settings: PlexNotesSettings = defaultSettings()
  private plexSyncRunning = false
  /** Syncs and checks under way, stopped when the plugin is reloaded or updated. */
  private readonly syncs = new Set<PlexSync>()
  /** Earliest time to try a background play count update again after one failed (ms). */
  private playCountRetryAt = 0

  async onload(): Promise<void> {
    await this.loadSettings()

    // Books read here (their page count going up in the book reader) offered for daily notes' Related.
    const reading = new BookReadingWatcher(this.app, () => new PlexSync(this.app, this.settings, () => this.saveSettings()))
    this.app.workspace.onLayoutReady(() => {
      reading.layoutChanged()
      void reading.retry()
      this.registerEvent(this.app.workspace.on('layout-change', () => reading.layoutChanged()))
      this.registerEvent(this.app.metadataCache.on('changed', (file, _data, cache) => void reading.changed(file, cache)))
      this.registerEvent(this.app.vault.on('create', () => void reading.retry()))
    })
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => reading.renamed(file.path, oldPath)))

    // Notes chosen with "Use an existing note" stay tied to their item when renamed or moved.
    // So do notes you chose to always ignore when they match nothing.
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
      const moved = Object.values(this.settings.merged).filter(m => m.path === oldPath)
      for (const m of moved) m.path = file.path
      const ignored = this.settings.unmatchedIgnored.indexOf(oldPath)
      if (ignored >= 0) this.settings.unmatchedIgnored[ignored] = file.path
      let locked = false
      for (const map of [this.settings.lockedProperties, this.settings.playlistsSeen, this.settings.playlistsLeftOut]) {
        const entry = map[oldPath]
        if (!entry) continue
        delete map[oldPath]
        map[file.path] = entry
        locked = true
      }
      // A book note is remembered by its path (book:<path>), and so are notes set aside on the dashboard.
      let rekeyed = false
      const rekey = <T>(record: Record<string, T>) => {
        for (const key of Object.keys(record)) {
          const rest = key === `book:${oldPath}` ? '' : key.startsWith(`book:${oldPath}|`) ? key.slice(`book:${oldPath}`.length) : null
          if (rest === null) continue
          record[`book:${file.path}${rest}`] = record[key]
          delete record[key]
          rekeyed = true
        }
      }
      rekey(this.settings.keptLinks)
      rekey(this.settings.keptValues)
      rekey(this.settings.ignored)
      rekey(this.settings.ratingsReviewed)
      const skipped = this.settings.reviewSkipped.indexOf(oldPath)
      if (skipped >= 0) {
        this.settings.reviewSkipped[skipped] = file.path
        rekeyed = true
      }
      const passed = this.settings.notInterested.indexOf(`note:${oldPath}`)
      if (passed >= 0) {
        this.settings.notInterested[passed] = `note:${file.path}`
        rekeyed = true
      }
      if (moved.length || ignored >= 0 || locked || rekeyed) void this.saveSettings()
    }))

    this.addRibbonIcon('clapperboard', 'Sync with Plex and Steam', () => {
      this.chooseAndSync()
    })

    this.addCommand({
      id: 'create-notes-from-plex',
      name: 'Sync with Plex and Steam…',
      callback: () => {
        this.chooseAndSync()
      },
    })

    this.addCommand({
      id: 'sync-all-libraries',
      name: 'Sync every library with Plex and Steam',
      callback: () => {
        void this.syncFromPlex()
      },
    })

    this.addCommand({
      id: 'revisit-playlist',
      name: 'Make the "Revisit" playlist in Plex',
      callback: () => {
        const notice = new ProgressNotice('Making the Revisit playlist…')
        void this.makeRevisit(message => notice.set(message)).then(result => {
          notice.hide()
          new Notice(result, 10000)
        })
      },
    })

    this.addCommand({
      id: 'check-in',
      name: 'Check in now (everything waiting for your yes)',
      callback: () => void this.checkInNow(),
    })

    this.addCommand({
      id: 'related-links',
      name: 'Add what you watched to daily notes…',
      callback: () => {
        if (!new PlexSync(this.app, this.settings, () => this.saveSettings()).relatedOffers().length) new Notice('Nothing you watched is waiting to go in your daily notes')
        else void this.askRelated()
      },
    })

    this.addCommand({
      id: 'daily-episodes',
      name: 'Add watched episodes to daily notes',
      callback: async () => {
        if (!this.settings.dailyEpisodes) {
          new Notice('Switch on "Watched episodes in daily notes" in the plugin settings first')
          return
        }
        if (this.plexSyncRunning) {
          new Notice('A sync or check is already running')
          return
        }
        this.plexSyncRunning = true
        try {
          const days = await this.dailyEpisodes(() => {}, true)
          new Notice(days.length ? `Added episodes to ${days.length} daily note${days.length === 1 ? '' : 's'}` : 'No episodes from the last week are missing from your daily notes')
        } finally {
          this.plexSyncRunning = false
          this.syncs.clear()
        }
        void this.askRelated()
      },
    })

    this.addCommand({
      id: 'react-to-note',
      name: 'React to this note…',
      checkCallback: checking => {
        const file = this.app.workspace.getActiveFile()
        if (!file || file.extension !== 'md') return false
        if (!checking) void this.reactTo(file, moment.unix(Math.floor(Date.now() / 1000)).format('YYYY-MM-DD'))
        return true
      },
    })

    this.addCommand({
      id: 'just-finished',
      name: 'React to what you just finished…',
      callback: () => {
        void this.openFinished()
      },
    })

    this.addCommand({
      id: 'check-this-note',
      name: 'Check this note',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile()
        if (!file || file.extension !== 'md') return false
        if (!checking) void this.checkThisNote(file)
        return true
      },
    })

    this.addCommand({
      id: 'check-year-only-dates',
      name: 'Fix year-only dates',
      callback: () => {
        const { paths, properties } = new PlexSync(this.app, this.settings, () => this.saveSettings()).vagueDateNotes()
        if (!paths.size) {
          new Notice('No notes have a year-only date')
          return
        }
        new Notice(`${paths.size} note${paths.size === 1 ? ' has' : 's have'} a year-only date; checking ${paths.size === 1 ? 'it' : 'them'}…`)
        void this.checkNotes(properties, paths)
      },
    })

    this.addCommand({
      id: 'add-new',
      name: 'Add a movie, show, game or book…',
      callback: () => {
        new AddModal(this.app, this.settings, () => this.saveSettings(), (item, libraryKey, why) => this.addNew(item, libraryKey, why)).open()
      },
    })

    this.addCommand({
      id: 'tie-note',
      name: 'Tie this note to a Plex item…',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile()
        if (!file || file.extension !== 'md') return false
        if (!checking) new TieModal(this.app, file.basename, link => this.tieCandidates(link), item => this.tieNote(file, item)).open()
        return true
      },
    })

    this.addCommand({
      id: 'watch-report',
      name: 'What does Plex\'s history say about this note?',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile()
        if (!file || file.extension !== 'md') return false
        if (!checking) {
          void new PlexSync(this.app, this.settings, () => this.saveSettings()).watchReport(file).then(
            lines => new ReportModal(this.app, `${file.basename}: Plex history`, lines).open(),
            err => new Notice(`Couldn't read it: ${errorMessage(err)}`),
          )
        }
        return true
      },
    })
    this.addCommand({
      id: 'game-playtime',
      name: 'What does Steam say about this game\'s playtime?',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile()
        if (!file || file.extension !== 'md') return false
        if (!checking) {
          void new PlexSync(this.app, this.settings, () => this.saveSettings()).gamePlaytimeReport(file).then(
            lines => new ReportModal(this.app, `${file.basename}: playtime`, lines).open(),
            err => new Notice(`Couldn't read it: ${errorMessage(err)}`),
          )
        }
        return true
      },
    })
    this.addCommand({
      id: 'song-file',
      name: 'What does this song\'s music file say?',
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile()
        if (!file || file.extension !== 'md') return false
        if (!checking) {
          void new PlexSync(this.app, this.settings, () => this.saveSettings()).songFileReport(file).then(
            lines => new ReportModal(this.app, `${file.basename}: its music file`, lines).open(),
            err => new Notice(`Couldn't read it: ${errorMessage(err)}`),
          )
        }
        return true
      },
    })

    this.addCommand({
      id: 'explain-item',
      name: 'Why isn\'t this imported?…',
      callback: () => {
        new ExplainModal(this.app, (query, progress) =>
          new PlexSync(this.app, this.settings, () => this.saveSettings()).explain(query, progress)).open()
      },
    })

    // A "Plex playlist" view for Bases (Obsidian 1.10 and later): sends a Base's songs to Plex.
    if (typeof this.registerBasesView === 'function') {
      this.registerBasesView(PLAYLIST_VIEW, {
        name: 'Plex playlist',
        icon: 'list-music',
        factory: (controller, containerEl) => playlistView(controller, containerEl, () => this.settings),
        options: () => [{ type: 'text', key: 'playlistName', displayName: 'Playlist name in Plex', placeholder: 'This view\'s name' }],
      })
      this.registerBasesView(COLLECTION_VIEW, {
        name: 'Plex collection',
        icon: 'library',
        factory: (controller, containerEl) => collectionView(controller, containerEl, () => this.settings),
        options: () => [{ type: 'text', key: 'collectionName', displayName: 'Collection name in Plex', placeholder: 'This view\'s name' }],
      })
    }

    this.registerView(RECOMMEND_VIEW, leaf => new RecommendView(leaf, this))
    // The dashboard's cards in any note (copied with the </> button on a card).
    this.registerMarkdownCodeBlockProcessor(EMBED_LANGUAGE, (source, el, ctx) => {
      ctx.addChild(new EmbeddedCard(el, this, source, ctx.sourcePath))
    })
    this.addRibbonIcon('sparkles', 'Open media dashboard', () => void this.openRecommendations())
    this.addCommand({
      id: 'restore-settings',
      name: 'Restore settings from a backup…',
      callback: () => void this.restoreSettings(),
    })
    this.addCommand({
      id: 'open-recommendations',
      name: 'Open media dashboard',
      callback: () => void this.openRecommendations(),
    })

    this.addSettingTab(new PlexNotesSettingTab(this.app, this))

    // Background play count updates: check at startup and every 10 minutes whether one is due.
    // The last run time is saved, so the schedule survives restarts and is shared by synced devices.
    // Not before Obsidian Sync has caught up (`syncSettled`): a device opened after a while would
    // otherwise ask about what another device already did.
    for (const name of ['modify', 'create', 'delete', 'rename'] as const) {
      this.registerEvent(this.app.vault.on(name as 'modify', () => { this.lastVaultChange = Date.now() }))
    }
    this.register(() => window.clearTimeout(this.settleTimer))
    this.app.workspace.onLayoutReady(() => void this.updatePlayCountsIfDue())
    this.registerInterval(window.setInterval(() => void this.updatePlayCountsIfDue(), 10 * 60 * 1000))
  }

  /** When the plugin started, and when a file in the vault last changed (ms). */
  private readonly startedAt = Date.now()
  private lastVaultChange = 0
  private settleTimer = 0

  /**
   * Whether Obsidian Sync has likely caught up: Obsidian has been open a few minutes, no file has
   * changed for a minute (Sync writes what other devices did as file changes), and Sync, where it
   * says so, isn't syncing.
   */
  private syncSettled(): boolean {
    const now = Date.now()
    if (now - this.startedAt < SETTLE_AFTER_START || now - this.lastVaultChange < SETTLE_QUIET) return false
    const sync = (this.app as unknown as { internalPlugins?: { getPluginById?: (id: string) => { enabled?: boolean, instance?: { syncing?: unknown } } | null } })
      .internalPlugins?.getPluginById?.('sync')
    return !(sync?.enabled && sync.instance?.syncing === true)
  }

  /**
   * The background update, every `playCountHours`, and the daily check-in (`checkInAt`). With a
   * check-in time and asking on, updates in between ask nothing: what would need your yes (play
   * counts, playtimes, ratings, statuses) is left for the check-in, which runs the update with its
   * pop-ups, then asks about Related links and what you finished, one pop-up after another.
   * Without a check-in time, every update asks, as before.
   */
  async updatePlayCountsIfDue(): Promise<void> {
    if (this.plexSyncRunning || this.checkingIn) return
    // Only the devices meant to (the desktop that's always open): a phone or tablet back after days
    // offline would find everything due.
    if (!this.backgroundHere()) return
    if (!this.syncSettled()) {
      // Looked at again in a minute, rather than waiting for the next 10-minute look.
      window.clearTimeout(this.settleTimer)
      this.settleTimer = window.setTimeout(() => void this.updatePlayCountsIfDue(), 60 * 1000)
      return
    }
    // Another device may have changed the settings (say, a lock): start from what's saved, so this
    // run's save doesn't put back an older copy.
    await this.reloadSettings()
    const { updatePlayCounts, updateRatings, updateStatus, playCountHours, lastPlayCountUpdate, dailyEpisodes, reactionInbox } = this.settings
    const updating = updatePlayCounts || updateRatings || updateStatus
    if (!(updating || dailyEpisodes || reactionInbox) || !playCountHours || this.plexSyncRunning) return
    const now = Date.now()
    if (now < this.playCountRetryAt) return
    const dailyCheckIn = minutesOf(this.settings.checkInAt) !== null
    // Not over another pop-up (a reaction, a sync of your own): the next look, 10 minutes on, tries again.
    const checkIn = dailyCheckIn && checkInDue(new Date(now), this.settings.checkInAt, this.settings.lastCheckIn) && !document.querySelector('.modal-container')
    const due = now - lastPlayCountUpdate >= playCountHours * 3600 * 1000
    if (!due && !checkIn) return
    await this.backgroundUpdate(dailyCheckIn ? (checkIn ? 'check-in' : 'quiet') : 'ask')
  }

  /**
   * Makes the "Revisit" playlist in Plex: these songs (the ones shown on the dashboard), else a new
   * mix (`planRevisit`); answers with what happened, to show. Tried at most once a week in the
   * background, even when it fails (say, without sonic analysis).
   */
  async makeRevisit(progress: (message: string) => void = () => {}, songs?: PlexItem[]): Promise<string> {
    this.settings.lastRevisit = Date.now()
    await this.saveSettings()
    try {
      const picks = songs ?? await planRevisit(this.settings, progress)
      progress(`Sending ${picks.length} songs to Plex…`)
      await sendRevisit(this.settings, picks)
      return `Made the ${REVISIT_PLAYLIST} playlist in Plex: ${picks.length} song${picks.length === 1 ? '' : 's'} you haven't played in a while`
    } catch (err) {
      return `Couldn't make the ${REVISIT_PLAYLIST} playlist: ${errorMessage(err)}`
    }
  }

  /**
   * After a sync: the collections your notes' Playlist property names and your
   * automatic ones, shown with what each would change, and sent once you say so. After a sync
   * (`afterSync`) it says nothing unless a collection would change, and leaves out changes you
   * turned down before (`settings.collectionsDeclined`) until they're different. Resolves once
   * the pop-up is answered.
   */
  async sendCollectionsNow(afterSync = false): Promise<void> {
    const notice = afterSync ? null : new ProgressNotice('Working out your collections…')
    let planned: Awaited<ReturnType<typeof planCollections>>
    try {
      planned = await planCollections(this.app, this.settings)
    } catch (err) {
      notice?.hide()
      if (afterSync) console.warn('Media Manager: working out collections failed', err)
      else new Notice(`Couldn't work out your collections: ${errorMessage(err)}`, 10000)
      return
    }
    notice?.hide()
    const { leftOut, unchanged } = planned
    const declined = new Set(this.settings.collectionsDeclined)
    const plans = afterSync ? planned.plans.filter(p => !declined.has(planSignature(p))) : planned.plans
    if (!plans.length && (afterSync || !leftOut.length)) {
      if (!afterSync) new Notice(unchanged ? `Plex's ${unchanged} collection${unchanged === 1 ? '' : 's'} already match your notes` : `No note names a collection yet: add some to a movie note's ${this.settings.collectionsProperty || 'Playlist'} property, or set automatic ones in the settings`)
      return
    }
    await new Promise<void>(resolve => new CollectionsModal(this.app, plans, leftOut, chosen => {
      // Turned down (unticked, or the pop-up closed): not offered after a sync again while it's the same.
      const refused = plans.filter(p => !chosen?.includes(p)).map(planSignature)
      if (refused.length) {
        this.settings.collectionsDeclined = [...new Set([...this.settings.collectionsDeclined, ...refused])].slice(-200)
        void this.saveSettings()
      }
      resolve()
      if (!chosen?.length) return
      const sending = new ProgressNotice(`Sending ${chosen.length} collection${chosen.length === 1 ? '' : 's'} to Plex…`)
      void sendCollections(this.settings, chosen).then(
        () => new Notice(`Sent to Plex: ${chosen.map(p => p.name).join(', ')}`),
        err => new Notice(`Sending collections failed: ${errorMessage(err)}`, 10000),
      ).then(() => sending.hide())
    }).open())
  }

  /** Set while the check-in's questions are being asked, so no update starts in the middle. */
  private checkingIn = false
  /** A check-in started by hand: the Plex connection found (maybe through the relay), used by every sync in it. */
  private checkInPlex: PlexConnection | null = null

  /** "Check in now": the daily check-in's questions, straight away. */
  async checkInNow(): Promise<void> {
    if (this.plexSyncRunning || this.checkingIn) {
      new Notice('A sync or check is already running')
      return
    }
    await this.reloadSettings()
    await this.backgroundUpdate('check-in', true)
  }

  /**
   * 'quiet': nothing is asked (with asking on, only daily notes' episode lines are written and
   * Related links saved up); 'check-in': everything is asked, one pop-up after another; 'ask': as
   * before there was a check-in (pop-ups during the update, then Related and a notice).
   */
  private async backgroundUpdate(how: 'quiet' | 'check-in' | 'ask', byHand = false): Promise<void> {
    const now = Date.now()
    const { updatePlayCounts, updateRatings, updateStatus, askBeforeChanges } = this.settings
    const updating = updatePlayCounts || updateRatings || updateStatus
    this.plexSyncRunning = true
    let ran = false
    // The check-in's pop-ups show its steps: Updates, Daily notes, Just finished. A notice in the
    // corner says it's working until its questions are done.
    if (how === 'check-in') startCheckIn(this.calendarSteps().map(step => step.name))
    const notice = how === 'check-in' ? new ProgressNotice('Daily check-in: looking at Plex and Steam…') : null
    const progress = (message: string) => notice?.set(`Daily check-in: ${message}`)
    // A check-in started by hand where Plex can't be reached (a phone away from home): the Plex
    // parts are skipped and the rest (Related links, game days) is still asked.
    let plexOut = false
    // Started by hand (on the road, on a phone): Plex is reached wherever it answers, at home, from
    // outside or through Plex's relay, and everything in this check-in uses that connection.
    let away = false
    try {
      if (byHand && plexReady(this.settings)) {
        progress('connecting to Plex…')
        try {
          this.checkInPlex = await connectPlexAnywhere(this.settings, progress)
          away = !this.checkInPlex.home
        } catch (err) {
          plexOut = true
          progress('going on without Plex…')
          console.warn('Media Manager: check-in without Plex', err)
          new Notice(`Daily check-in: ${errorMessage(err)}. Play counts and watched episodes are left for later; the rest goes on.`, 10000)
        }
      }
      // Through the relay, reading every library would take far too long: play counts are left
      // for the desktop, and only what you watched is looked up.
      if (this.checkInPlex?.relay && updating) new Notice('Only the relay reaches your server, too slow to read every library: play counts are left for the desktop, and what you watched still comes in', 8000)
      // With asking off nothing is asked, so it's done at every update.
      if (!plexOut && !this.checkInPlex?.relay && updating && (how !== 'quiet' || !askBeforeChanges) && plexReady(this.settings)) {
        const sync = this.newSync()
        // The check-in also reads songs' music files (lyrics and tags), so their changes come up then too.
        sync.readMusicFiles = how === 'check-in'
        try {
          const result = await sync.run(progress, 'playCounts')
          if (result.playCounts.length) console.log('Media Manager: kept up to date (play counts, ratings, status)', result.playCounts)
          if (result.failed.length) console.error('Media Manager: failed items', result.failed)
        } catch (err) {
          if (!byHand) throw err
          plexOut = true
          progress('going on without Plex…')
          console.warn('Media Manager: check-in without Plex', err)
          new Notice(`Daily check-in: ${errorMessage(err)}. Play counts and watched episodes are left for later; the rest goes on.`, 10000)
        }
      }
      if (!plexOut) {
        progress('daily notes…')
        const days = await this.dailyEpisodes(() => {})
        if (days.length) console.log('Media Manager: episodes added to daily notes', days)
        // Yoga and workouts finished in Plex, logged on their days without asking (the owner's choice).
        try {
          progress('exercise videos…')
          await this.newSync().logExercise()
        } catch (err) {
          console.warn('Media Manager: logging exercise videos failed', err)
        }
      } else {
        // Without Plex, the games you played are still asked of Steam (which answers from anywhere).
        progress('games you played…')
        try {
          await this.newSync().offerGamesNow()
        } catch (err) {
          console.warn('Media Manager: reading Steam for games played failed', err)
        }
      }
      // Automatic collections ("Comfort: comfort"), sent again once a week, unasked: they hold
      // what your tags say. Tried at most once a week, even when it fails.
      if (!plexOut && !away && parseCollectionRules(this.settings.collectionRules).length && now - this.settings.lastAutoCollections >= 7 * 86400 * 1000 && plexReady(this.settings)) {
        this.settings.lastAutoCollections = now
        try {
          const { plans } = await planCollections(this.app, this.settings, 'auto')
          await sendCollections(this.settings, plans)
          if (plans.length) console.log('Media Manager: automatic collections sent to Plex', plans.map(p => p.name))
        } catch (err) {
          console.warn('Media Manager: automatic collections failed', err)
        }
      }
      // The Revisit playlist, made again once a week (it asks nothing: it's the plugin's own playlist).
      if (!plexOut && !away && this.settings.revisitWeekly && now - this.settings.lastRevisit >= 7 * 86400 * 1000 && plexReady(this.settings)
        && Object.values(this.settings.libraries).some(lib => lib.target === 'music')) {
        console.log(`Media Manager: ${await this.makeRevisit()}`)
      }
      if (!plexOut) this.settings.lastPlayCountUpdate = now
      if (how === 'check-in' && !byHand) this.settings.lastCheckIn = dayOf(new Date(now))
      progress('saving…')
      await this.saveSettings()
      ran = true
    } catch (err) {
      // Plex or Steam may be out of reach (say, a phone away from home); quietly try again in an hour.
      this.playCountRetryAt = now + 3600 * 1000
      console.warn('Media Manager: background play count update failed', err)
      if (byHand || how === 'check-in') new Notice(`Daily check-in failed: ${errorMessage(err)}${byHand ? '' : '. Trying again in an hour.'}`, 10000)
    } finally {
      this.plexSyncRunning = false
      this.syncs.clear()
      notice?.hide()
    }
    if (!ran) {
      this.checkInPlex = null
      endCheckIn()
      return
    }
    if (how === 'ask') {
      void this.pointOutFinished()
      this.pointOutRelated()
      return
    }
    if (how === 'quiet') return
    this.checkingIn = true
    try {
      const waiting = new PlexSync(this.app, this.settings, () => this.saveSettings()).relatedOffers().length
      stepTo('Daily notes', waiting)
      const logged = this.settings.checkInExercise ? this.loggedExercise() : []
      const exerciseStep = logged.every(i => i.entry.kind === 'yoga') ? 'Yoga' : 'Exercise'
      if (logged.length) addStep(exerciseStep, 'Daily notes', logged.length)
      const related = await this.askRelated()
      if (logged.length) {
        stepTo(exerciseStep, logged.length)
        await this.showExercise(logged)
      }
      stepTo('Just finished')
      const finished = await this.askFinished(plexOut)
      let calendars = false
      for (const step of this.calendarSteps()) {
        if (await this.askBetterCalendars(step.command, step.name)) calendars = true
      }
      new Notice(related || logged.length || finished || calendars ? 'Daily check-in done' : 'Daily check-in done: nothing else is waiting for you', 5000)
    } finally {
      this.checkingIn = false
      this.checkInPlex = null
      endCheckIn()
    }
  }

  /** Related links already pointed out since Obsidian started (not pointed out again until it restarts). */
  private readonly relatedPointedOut = new Set<string>()

  /**
   * After a background update without a check-in time: the "Add to your daily notes?" pop-up,
   * straight away, when shows or movies you watched are waiting to go in Related. "Not now" leaves
   * them until Obsidian restarts; closed any other way (Escape), it opens again after the next update.
   */
  private pointOutRelated(): void {
    const offers = new PlexSync(this.app, this.settings, () => this.saveSettings()).relatedOffers()
    const keys = offers.map(o => `${o.path}|${o.link}`)
    if (!keys.some(key => !this.relatedPointedOut.has(key))) return
    // Not over another pop-up (a reaction, a check): the next update asks instead.
    if (document.querySelector('.modal-container')) return
    void this.askRelated(answer => {
      if (answer === 'later') keys.forEach(key => this.relatedPointedOut.add(key))
    })
  }

  /**
   * "Add to your daily notes?" for what's waiting, if anything; what you tick is added. Resolves
   * once it's answered or closed (false when nothing was waiting).
   */
  askRelated(answered?: (answer: RelatedAnswer) => void): Promise<boolean> {
    const sync = new PlexSync(this.app, this.settings, () => this.saveSettings())
    const offers = sync.relatedOffers()
    if (!offers.length) return Promise.resolve(false)
    return new Promise(resolve => new RelatedModal(this.app, offers, this.settings.dailyRelated, answer => {
      answered?.(answer)
      if (answer === 'later' || answer === 'closed') {
        resolve(true)
        return
      }
      void sync.addRelated(answer.yes, answer.no).then(
        days => { if (days.length) new Notice(`Added to ${this.settings.dailyRelated} in ${days.length} daily note${days.length === 1 ? '' : 's'}`) },
        err => new Notice(`Couldn't add to ${this.settings.dailyRelated}: ${errorMessage(err)}`),
      ).then(() => resolve(true))
    }, this.settings.activitiesProperty.trim() ? this.settings.readingActivity.trim() : '').open())
  }

  /** The exercise videos Plex logged that no check-in has shown yet. */
  private loggedExercise(): LoggedVideo[] {
    const log = new PlexSync(this.app, this.settings, () => this.saveSettings()).exerciseLog()
    const entries = new Map(log.entries().map(e => [e.path, e]))
    return log.unseen().flatMap(({ day, path }) => {
      const entry = entries.get(path)
      return entry ? [{ day, entry, record: this.settings.exerciseLogged[loggedKey(day, path)] }] : []
    })
  }

  /** At the check-in: what was logged for you, to undo or rate; resolves once it's closed. */
  private async showExercise(items: LoggedVideo[]): Promise<void> {
    const log = new PlexSync(this.app, this.settings, () => this.saveSettings()).exerciseLog()
    await new Promise<void>(resolve => new ExerciseModal(this.app, items, this.settings.minutesProperty, async item => {
      await log.undo(item.day, item.entry.path)
      await this.saveSettings()
    }, resolve).open())
    for (const item of items) item.record.seen = true
    await this.saveSettings()
  }

  /** At the check-in: "Just finished", when something you finished is waiting; resolves once it's closed (false when nothing was). */
  private async askFinished(withoutPlex = false): Promise<boolean> {
    if (!this.settings.reactionInbox) return false
    let items: Finished[]
    // Says what it's doing, so a step that takes long (or sticks) shows which it is.
    const looking = new ProgressNotice('Daily check-in: looking for what you finished…')
    try {
      items = await withTimeout(this.newSync().finishedItems(withoutPlex), 90000, 'looking for what you finished took too long')
    } catch (err) {
      console.warn('Media Manager: looking for what you finished failed', err)
      new Notice(`Daily check-in: ${errorMessage(err)}`, 8000)
      return false
    } finally {
      this.syncs.clear()
      looking.hide()
    }
    if (!items.length) return false
    stepTo('Just finished', items.length)
    await new Promise<void>(resolve => new FinishedModal(this.app, items, item => this.reactToFinished(item), resolve, item => this.setAside(item)).open())
    return true
  }

  /**
   * The check-in's last steps from Better Calendars, each opened through its own command: the Swarm
   * review and the evening journal check-in, when the check-in is to end with them and they're there
   * on this device.
   */
  private calendarSteps(): { name: string, command: string }[] {
    const app = this.app as unknown as { plugins?: { enabledPlugins?: Set<string> }, commands?: { commands?: Record<string, unknown> } }
    if (!app.plugins?.enabledPlugins?.has('better-calendars')) return []
    const has = (id: string) => Boolean(app.commands?.commands?.[id])
    const steps: { name: string, command: string }[] = []
    if (this.settings.checkInSwarm && has('better-calendars:swarm-history')) steps.push({ name: 'Swarm', command: 'better-calendars:swarm-history' })
    if (this.settings.checkInJournal && has('better-calendars:journal-check-in')) steps.push({ name: 'Journal', command: 'better-calendars:journal-check-in' })
    return steps
  }

  /**
   * One of the check-in's last steps: a Better Calendars pop-up, opened through its command `id`,
   * shown as the step named `step` and waited on until you close it. Whether it opened.
   */
  private async askBetterCalendars(id: string, step: string): Promise<boolean> {
    const before = new Set(Array.from(document.body.querySelectorAll('.modal-container')))
    try {
      (this.app as unknown as { commands: { executeCommandById: (id: string) => boolean } }).commands.executeCommandById(id)
    } catch (err) {
      console.warn(`Media Manager: opening ${id} failed`, err)
      return false
    }
    // Its pop-up: the one that wasn't there before; the check-in ends once it's closed.
    let opened: Element | undefined
    for (let i = 0; i < 20 && !opened; i++) {
      await new Promise(resolve => window.setTimeout(resolve, 100))
      opened = Array.from(document.body.querySelectorAll('.modal-container')).find(el => !before.has(el))
    }
    if (!opened) return false
    const modal = opened
    // Its step bar, like the check-in's other pop-ups: above Better Calendars' own content, which it redraws.
    const content = modal.querySelector('.modal-content')
    if (content instanceof HTMLElement) {
      stepTo(step)
      const bar = renderCheckInSteps(createDiv())
      if (bar) content.parentElement?.insertBefore(bar, content)
      const title = modal.querySelector('.modal-title')
      if (title instanceof HTMLElement) title.setText('Daily check-in')
    }
    await new Promise<void>(resolve => {
      const timer = window.setInterval(() => {
        if (modal.isConnected) return
        window.clearInterval(timer)
        resolve()
      }, 500)
    })
    return true
  }

  /** Finishings already pointed out since Obsidian started (not pointed out again until it restarts). */
  private readonly pointedOut = new Set<string>()

  /** A notice, when something you finished is waiting for your reaction; clicking it opens the list. */
  private async pointOutFinished(): Promise<void> {
    if (!this.settings.reactionInbox) return
    try {
      const items = await this.newSync().finishedItems()
      const fresh = items.filter(item => !this.pointedOut.has(`${item.key}@${item.viewedAt}`))
      if (!fresh.length) return
      items.forEach(item => this.pointedOut.add(`${item.key}@${item.viewedAt}`))
      const notice = new Notice(`${items.length === 1 ? `You finished ${items[0].title}` : `${items.length} things you finished are waiting`}: click to say how ${items.length === 1 ? 'it' : 'they'} went`, 15000)
      notice.messageEl.addEventListener('click', () => void this.openFinished())
    } catch (err) {
      console.warn('Media Manager: looking for what you finished failed', err)
    } finally {
      this.syncs.clear()
    }
  }

  /** "Just finished": what you finished lately, to react to. */
  private async openFinished(): Promise<void> {
    if (!plexReady(this.settings)) {
      new Notice('Connect to Plex in the plugin settings first')
      return
    }
    try {
      const items = await this.newSync().finishedItems()
      new FinishedModal(this.app, items, item => this.reactToFinished(item), undefined, item => this.setAside(item)).open()
    } catch (err) {
      new Notice(`Couldn't read what you finished: ${errorMessage(err)}`)
    } finally {
      this.syncs.clear()
    }
  }

  /** "Not this one" in Just finished: not asked about again (a rewatch is). */
  private setAside(item: Finished): Promise<void> {
    return new PlexSync(this.app, this.settings, () => this.saveSettings()).setFinishedDone(item)
  }

  /** The reaction pop-up for something you finished; answered or set aside, it isn't offered again. */
  async reactToFinished(item: Finished): Promise<ReactionAnswer> {
    const file = this.app.vault.getAbstractFileByPath(item.path)
    if (!(file instanceof TFile)) return 'never'
    // A day you played a game: how long, and no rating unless you finished it that day.
    // Finished (in a completed or abandoned Steam collection): a rating and the game's overall Notes too.
    // A finished movie or show asks for its Notes (your overall take) too, like a finished game.
    const game = item.kind === 'game' && (item.played !== undefined || item.status) ? { played: item.played, askRating: Boolean(item.status), askNotes: Boolean(item.status) }
      : item.kind === 'movie' || (item.kind === 'show' && !item.episodes) ? { askRating: true, askNotes: true } : undefined
    const answer = await this.reactTo(file, moment.unix(item.viewedAt).format('YYYY-MM-DD'), true, game)
    if (answer !== 'later') await new PlexSync(this.app, this.settings, () => this.saveSettings()).setFinishedDone(item)
    return answer
  }

  /**
   * "Write about it": opens the note with the cursor in its Notes property (any case; added, empty,
   * when the note has none), your lasting take on it. If the properties aren't showing (source
   * mode, or hidden), a notice says where to write instead.
   */
  async openNotes(file: TFile): Promise<void> {
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const name = Object.keys(fm).find(key => key.toLowerCase() === 'notes') ?? 'Notes'
    if (!(name in fm)) {
      await this.app.fileManager.processFrontMatter(file, (front: Record<string, unknown>) => {
        if (!(name in front)) front[name] = ''
      })
    }
    const leaf = this.app.workspace.getLeaf(false)
    await leaf.openFile(file)
    // The properties are drawn just after the note opens.
    for (let tries = 0; tries < 10; tries++) {
      await new Promise(resolve => window.setTimeout(resolve, 100))
      const property = [...leaf.view.containerEl.querySelectorAll<HTMLElement>('.metadata-property')]
        .find(el => el.dataset.propertyKey?.toLowerCase() === name.toLowerCase())
      const value = property?.querySelector<HTMLElement>('.metadata-property-value [contenteditable="true"], .metadata-property-value input, .metadata-property-value textarea')
      if (value) {
        value.focus()
        // The cursor at the end of what's there.
        const selection = window.getSelection()
        if (selection && value.isContentEditable) {
          selection.selectAllChildren(value)
          selection.collapseToEnd()
        }
        return
      }
    }
    new Notice(`Write in the note's ${name} property (show its properties to see it)`)
  }

  /** The reaction pop-up for a note; a reaction given is added to it. */
  async reactTo(file: TFile, date: string, inbox = false, game?: { played?: string, askRating: boolean, askNotes: boolean }): Promise<ReactionAnswer> {
    const sync = new PlexSync(this.app, this.settings, () => this.saveSettings())
    // During a check-in started by hand, the show's episodes are read through the same connection.
    if (this.checkInPlex) sync.useConnection(this.checkInPlex.client, this.checkInPlex.machineId)
    // A TV show's reaction names the episodes watched that day (from Plex) instead of a rating.
    let episodes: string | undefined
    if (sync.isShowNote(file)) {
      try {
        episodes = await sync.episodesWatchedOn(file, date)
      } catch (err) {
        console.warn('Media Manager: reading the episodes watched failed', err)
        episodes = ''
      }
    }
    const names = sync.reactionProperties(file)
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}
    const list = (value: unknown): string[] => (Array.isArray(value) ? value : value ? [value] : []).map(String)
    const rating: unknown = fm[names.rating]
    const typeTags = new Set([...Object.values(DEFAULT_TAGS), 'song', ...Object.values(this.settings.libraries).map(lib => lib.values.tag)].filter(Boolean).map(t => t.replace(/^#/, '').toLowerCase()))
    return new Promise(resolve => {
      new ReactionModal(this.app, {
        title: file.basename,
        date,
        why: typeof fm[this.settings.whyProperty || 'Why'] === 'string' ? String(fm[this.settings.whyProperty || 'Why']).trim() || undefined : undefined,
        rating: typeof rating === 'string' ? rating.trim() : undefined,
        feelings: this.settings.feelings,
        // Your list of themes; without one, the themes your notes use.
        themes: this.settings.reactionThemes.length ? this.settings.reactionThemes : (vaultPropertyValues(this.app).get(names.themes.toLowerCase()) ?? []).slice(0, 40),
        tags: this.settings.reactionTags,
        // Type tags (movie, tv_show, song…) say what it is, not how it felt: not shown.
        has: { feelings: list(fm[names.feelings]), themes: list(fm[names.themes]), tags: list(fm.tags).map(t => t.replace(/^#/, '')).filter(t => !typeTags.has(t.toLowerCase())) },
        episodes,
        ...game ? { played: game.played, askRating: game.askRating } : {},
        ...game?.askNotes ? { notes: notesText(fm) } : {},
      }, answer => {
        // Answered once the reaction is in the note, so whatever shows it can redraw with it.
        if (typeof answer === 'object') {
          void sync.addReactionTo(file, answer.reaction).then(
            () => new Notice(`Reaction added to ${file.basename}`),
            err => new Notice(`Couldn't add the reaction: ${errorMessage(err)}`),
          ).then(() => resolve(answer))
          return
        }
        resolve(answer)
      }, inbox).open()
    })
  }

  /** Episodes watched in Plex, added to their days' daily notes (when switched on); the notes changed. */
  private async dailyEpisodes(progress: (message: string) => void, wholeWeek = false): Promise<string[]> {
    if (!this.settings.dailyEpisodes) return []
    progress('Adding watched episodes to daily notes…')
    try {
      return await this.newSync().writeDailyEpisodes(wholeWeek)
    } catch (err) {
      console.error('Media Manager: adding episodes to daily notes failed', err)
      new Notice(`Adding episodes to daily notes failed: ${errorMessage(err)}`, 10000)
      return []
    }
  }

  /** A sync that asks in pop-ups, stopped if the plugin is unloaded before it ends. */
  private newSync(): PlexSync {
    const sync = new PlexSync(this.app, this.settings, () => this.saveSettings(), request => askApproval(this.app, request), request => askOwner(this.app, request))
    if (this.checkInPlex) sync.useConnection(this.checkInPlex.client, this.checkInPlex.machineId)
    this.syncs.add(sync)
    return sync
  }

  onunload(): void {
    // A sync or check still going (say, while the plugin is updated) stops, so it can't run on
    // alongside the reloaded plugin's.
    for (const sync of this.syncs) sync.stop()
    this.syncs.clear()
  }

  /** Whether this device runs background updates and the daily check-in (set per device, not synced). */
  backgroundHere(): boolean {
    try {
      const value: unknown = this.app.loadLocalStorage(BACKGROUND_HERE)
      if (value === 'on' || value === 'off') return value === 'on'
    } catch {
      // Not known: the device's default.
    }
    return !Platform.isMobile
  }

  setBackgroundHere(on: boolean): void {
    try {
      this.app.saveLocalStorage(BACKGROUND_HERE, on ? 'on' : 'off')
    } catch {
      new Notice('Couldn\'t remember this on this device')
    }
  }

  /** The settings as last saved or merged here, to tell what this device changed since (`stampChanges`). */
  private settingsBefore: PlexNotesSettings | null = null
  /** The settings file's time when this device last wrote it: a different one means Sync brought another copy. */
  private lastWritten = 0

  async loadSettings(): Promise<void> {
    const data: unknown = await this.loadData()
    const backup = this.pmnBackup(SETTINGS_BACKUP)
    // A file Sync left empty for a moment is no settings at all: this device's own copy is used.
    const disk = loadSettings(isSettingsData(data) ? data : isSettingsData(backup) ? backup : data)
    if (isSettingsData(data)) await this.backUpFile(data, 'loaded')
    if (isSettingsData(backup) && 'syncStamps' in (backup as object)) {
      // This device's own copy, merged with what's on disk: what this device did since is kept even
      // if Sync wrote another device's older copy over the file while Obsidian was closed.
      this.settings = loadSettings(mergeSettings(loadSettings(backup), disk, Date.now()))
    } else {
      this.settings = disk
      // Before 0.0.207 only the answers were backed up.
      mergeAnswers(this.settings, this.pmnBackup(ANSWERS_BACKUP) as Partial<KeptAnswers> | null)
    }
    this.settingsBefore = snapshot(this.settings)
    this.lastWritten = await this.settingsTime()
    // This device's own copy, kept from the start (not only from its first save).
    if (isSettingsData(this.settings)) {
      try {
        this.app.saveLocalStorage(SETTINGS_BACKUP, this.settings)
      } catch {
        // Only a backup.
      }
    }
    if (isSettingsData(data) && !sameSettings(this.settings, disk)) await this.writeSettings()
  }

  /** Where dated copies of the settings are kept, in the plugin's folder (`settings-YYYY-MM-DD.json`). */
  private backupFolder(): string {
    return normalizePath(`${this.manifest.dir}/backups`)
  }

  /**
   * Keeps a copy of real settings (never an empty one) as today's backup file, the first of the day
   * as it was loaded, then the latest save; the newest 14 days are kept.
   */
  private async backUpFile(data: unknown, why: 'loaded' | 'saved'): Promise<void> {
    if (!isSettingsData(data)) return
    try {
      const adapter = this.app.vault.adapter
      const folder = this.backupFolder()
      if (!await adapter.exists(folder)) await adapter.mkdir(folder)
      const day = moment.unix(Math.floor(Date.now() / 1000)).format('YYYY-MM-DD')
      // The day's first copy, as loaded, is kept apart: it's from before anything this session did.
      const path = `${folder}/settings-${day}${why === 'loaded' ? '-start' : ''}.json`
      if (why === 'loaded' && await adapter.exists(path)) return
      await adapter.write(path, JSON.stringify(data, null, 2))
      const files = (await adapter.list(folder)).files.filter(f => /settings-\d{4}-\d{2}-\d{2}(-start)?\.json$/.test(f)).sort()
      for (const old of files.slice(0, Math.max(0, files.length - 28))) await adapter.remove(old)
    } catch (err) {
      console.warn('Media Manager: backing up the settings failed', err)
    }
  }

  /**
   * "Restore settings from a backup…": the dated backup files on this device, newest first, and any
   * settings file (a data.json copied from another device, say) put anywhere in the vault. The one
   * picked is taken over the current settings (entries only the current ones have are kept), and
   * stamped as changed now, so it wins on every device.
   */
  async restoreSettings(): Promise<void> {
    const adapter = this.app.vault.adapter
    const choices: { label: string, path: string, data: unknown }[] = []
    try {
      const folder = this.backupFolder()
      if (await adapter.exists(folder)) {
        for (const path of (await adapter.list(folder)).files.sort().reverse()) {
          try {
            const data: unknown = JSON.parse(await adapter.read(path))
            if (isSettingsData(data)) choices.push({ label: `Backup ${path.split('/').pop()!.replace(/^settings-|\.json$/g, '').replace('-start', ', as Obsidian started')}: ${describeSettings(data)}`, path, data })
          } catch {
            // Not readable: left out.
          }
        }
      }
    } catch {
      // No backups yet.
    }
    for (const file of this.app.vault.getFiles().filter(f => f.extension === 'json')) {
      try {
        const data: unknown = JSON.parse(await this.app.vault.read(file))
        if (isSettingsData(data) && typeof (data as Record<string, unknown>).libraries === 'object') choices.push({ label: `${file.path}: ${describeSettings(data)}`, path: file.path, data })
      } catch {
        // Not settings.
      }
    }
    if (!choices.length) {
      new Notice(`No settings backup found. Copy another device's data.json (in ${this.app.vault.configDir}/plugins/plex-media-notes) anywhere into the vault and try again.`, 15000)
      return
    }
    new RestoreModal(this.app, choices, async picked => {
      await this.oneAtATime(async () => {
        this.stampOwnChanges()
        await this.backUpFile(this.settings, 'saved')
        // The backup's values win (unless empty); entries only the current settings have are kept.
        // Stamps are left out of this merge, so nothing removed or changed since gets in the way.
        const unstamped = (from: PlexNotesSettings) => ({ ...from, syncStamps: { set: {}, removed: {} } })
        const kept = loadSettings(mergeSettings(unstamped(loadSettings(picked.data)), unstamped(this.settings), Date.now()))
        kept.syncStamps = this.settings.syncStamps
        // Stamped as changed now, against blank settings: every value and entry wins on every device.
        stampChanges(loadSettings({}), kept, kept.syncStamps, Date.now())
        Object.assign(this.settings, kept)
        this.settingsBefore = snapshot(this.settings)
        await this.saveData(this.settings)
        this.lastWritten = await this.settingsTime()
      })
      new Notice(`Settings restored from ${picked.path}. Close and reopen the settings to see them.`, 10000)
    }).open()
  }

  /** This device's own copy (kept in Obsidian's local storage, not synced). */
  private pmnBackup(key: string): unknown {
    try {
      return this.app.loadLocalStorage(key) as unknown
    } catch {
      return null
    }
  }

  private async settingsTime(): Promise<number> {
    try {
      return (await this.app.vault.adapter.stat(normalizePath(`${this.manifest.dir}/data.json`)))?.mtime ?? 0
    } catch {
      return 0
    }
  }

  /** Notes what this device changed since the last save or merge, with the time (`syncStamps`). */
  private stampOwnChanges(): void {
    if (!this.settingsBefore) return
    stampChanges(this.settingsBefore, this.settings, this.settings.syncStamps, Date.now())
    this.settingsBefore = snapshot(this.settings)
  }

  /**
   * Merges what's on disk (another device's copy, through Sync) into these settings, entry by entry
   * (`mergeSettings`): the newest of each, nothing dropped because an older copy lacks it. Into the
   * same object, so the settings page and anything holding it see it. Whether the disk copy differs
   * from the result (so it's to be written back).
   */
  private async mergeDisk(): Promise<boolean> {
    this.stampOwnChanges()
    const data: unknown = await this.loadData()
    // Empty or missing (Sync writing another copy): nothing to merge, and this device's is written back.
    if (!isSettingsData(data)) return isSettingsData(this.settings)
    const disk = loadSettings(data)
    const merged = loadSettings(mergeSettings(this.settings, disk, Date.now()))
    for (const key of Object.keys(this.settings)) if (!(key in merged)) delete (this.settings as unknown as Record<string, unknown>)[key]
    Object.assign(this.settings, merged)
    this.settingsBefore = snapshot(this.settings)
    return !sameSettings(merged, disk)
  }

  /**
   * Reads the saved settings again and merges them in, for when Obsidian Sync brings another
   * device's changes (also while a sync runs: nothing is lost either way), and writes the result back
   * when this device had something the other copy lacked, so the other devices get it too.
   */
  reloadSettings(): Promise<void> {
    return this.oneAtATime(async () => {
      if (await this.mergeDisk()) await this.writeSettings()
    })
  }

  /** Saves and merges run one after another (some saves aren't waited for), so none reads a half-written state. */
  private settingsQueue: Promise<void> = Promise.resolve()
  private oneAtATime(task: () => Promise<void>): Promise<void> {
    // One that never ends (a file call stuck on a phone) mustn't hold up every later save.
    const timed = () => withTimeout(task(), SETTINGS_TASK_WAIT, 'saving the settings took too long')
    const next = this.settingsQueue.then(timed, timed)
    this.settingsQueue = next.catch(err => console.error('Media Manager: saving settings failed', err))
    return next
  }

  /** Obsidian calls this when the settings file changes on disk, say through Obsidian Sync. */
  async onExternalSettingsChange(): Promise<void> {
    await this.reloadSettings()
  }

  /** Saves the settings, first merging in what Sync brought since this device last wrote them. */
  saveSettings(): Promise<void> {
    return this.oneAtATime(async () => {
      this.stampOwnChanges()
      if (await this.settingsTime() !== this.lastWritten) await this.mergeDisk()
      await this.writeSettings()
    })
  }

  private async writeSettings(): Promise<void> {
    await this.saveData(this.settings)
    await this.backUpFile(this.settings, 'saved')
    this.lastWritten = await this.settingsTime()
    this.settingsBefore = snapshot(this.settings)
    try {
      this.app.saveLocalStorage(SETTINGS_BACKUP, this.settings)
    } catch {
      // Too big for local storage: keep the answers at least, as before 0.0.207.
      try {
        const kept: KeptAnswers = { relatedDeclined: this.settings.relatedDeclined, reactionsDone: this.settings.reactionsDone, relatedPending: this.settings.relatedPending }
        this.app.saveLocalStorage(SETTINGS_BACKUP, null)
        this.app.saveLocalStorage(ANSWERS_BACKUP, kept)
      } catch {
        // Only a backup.
      }
    }
  }

  /** Makes a note for an item picked in "Add something new", or opens the one it already has. */
  async addNew(item: PlexItem, libraryKey: string, why?: string): Promise<void> {
    try {
      const sync = this.newSync()
      const { created, existing } = await sync.addNew(item, libraryKey, why)
      const path = created ?? existing
      if (existing) new Notice(`It already has a note: ${existing}`)
      if (!path) return
      const file = this.app.vault.getAbstractFileByPath(path)
      // Why you wanted it, kept for later (an existing note's own reason is never replaced).
      const name = this.settings.whyProperty || 'Why'
      if (why?.trim() && file instanceof TFile) {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          if (!(typeof fm[name] === 'string' && String(fm[name]).trim())) fm[name] = why.trim()
        })
      }
      if (file instanceof TFile) await this.app.workspace.getLeaf(false).openFile(file)
    } catch (err) {
      new Notice(`Couldn't add it: ${errorMessage(err)}`, 10000)
    }
  }

  /**
   * "Check existing notes against sources": compares the chosen properties of every existing note
   * with its source and asks about each difference, then lists the notes nothing matched. Slow:
   * every item's full details are fetched, Steam's spaced out.
   * @param only just these notes, not every note.
   * @param libraries just these libraries (settings keys), not every library.
   */
  async checkNotes(properties: string[] | Record<string, string[]>, only?: Set<string>, libraries?: Set<string>): Promise<void> {
    if (this.plexSyncRunning) {
      new Notice('A sync or check is already running')
      return
    }
    await this.saveSettings()
    this.plexSyncRunning = true
    const notice = new ProgressNotice('Starting…')
    try {
      const result = await this.newSync()
        .run(message => notice.set(message), 'check', properties, only, libraries)
      notice.hide()
      const parts = [`Changed ${result.corrected.length} note${result.corrected.length === 1 ? '' : 's'}`]
      if (result.renamed.length) {
        parts.push(`renamed ${result.renamed.length}`)
        console.log('Media Manager: renamed', result.renamed)
      }
      if (result.keptLinks) parts.push(`${result.keptLinks} value${result.keptLinks === 1 ? '' : 's'} kept as they were`)
      if (result.declined) parts.push(`${result.declined} skipped`)
      if (result.stopped) parts.push('stopped')
      if (result.failed.length) {
        const shown = result.failed.slice(0, 3).map(f => `${f.title}: ${f.error}`).join('; ')
        parts.push(`${result.failed.length} failed (${shown}${result.failed.length > 3 ? '; the rest are in the developer console' : ''})`)
        console.error('Media Manager: failed items', result.failed)
      }
      new UnmatchedModal(this.app, 'Check finished', `${parts.join(', ')}.`, result.unmatched, path => this.ignoreUnmatched(path), result.unmatchedWhy).open()
    } catch (err) {
      notice.hide()
      new Notice(`Checking failed: ${errorMessage(err)}`, 10000)
    } finally {
      this.plexSyncRunning = false
      this.syncs.clear()
    }
  }

  /**
   * "Check this note against sources": the full check (every property) of the open note alone.
   * Its source is still found by listing Plex and Steam, so it takes as long as their listings do.
   */
  /** What a pasted Plex link can tie a note to: the item, or an album's songs. */
  private async tieCandidates(link: string): Promise<PlexItem[]> {
    if (!plexReady(this.settings)) throw new Error('Set up Plex in the plugin settings first.')
    const key = /^\s*\d+\s*$/.test(link) ? link.trim() : ratingKeyFromLink(link.trim())
    if (!key || !/^\d+$/.test(key)) throw new Error('That isn\'t a Plex link. Open the item in Plex Web and copy the address from the address bar.')
    const plex = new PlexClient(this.settings.serverUrl, this.settings.token)
    const item = await plex.item(key)
    if (!item) throw new Error('Plex has no item with that link. Check that it\'s from the server set up in the plugin.')
    if (item.type === 'album') {
      // An album's songs don't always say which library they're in; the album does.
      const tracks = (await plex.children(key))
        .filter(track => track.type === 'track')
        .map(track => ({ ...track, librarySectionID: track.librarySectionID ?? item.librarySectionID, librarySectionTitle: track.librarySectionTitle ?? item.librarySectionTitle }))
      if (!tracks.length) throw new Error(`Plex lists no songs on ${item.title}.`)
      return tracks
    }
    if (item.type === 'artist') throw new Error('That\'s an artist\'s page. Paste the album\'s page instead, and pick the song.')
    if (item.type === 'season' || item.type === 'episode') throw new Error('Notes are for whole shows: paste the show\'s page instead.')
    return [item]
  }

  /** Ties a note to a Plex item from now on, as "Use an existing note" does (undone in Settings → Remembered choices). */
  private async tieNote(file: TFile, item: PlexItem): Promise<void> {
    const libraryKey = item.librarySectionID === undefined ? '' : String(item.librarySectionID)
    // One item per note: an earlier tie of this note gives way.
    for (const [key, merged] of Object.entries(this.settings.merged)) {
      if (merged.path === file.path) delete this.settings.merged[key]
    }
    this.settings.merged[item.ratingKey] = {
      name: displayName(item),
      library: this.settings.libraries[libraryKey]?.title ?? item.librarySectionTitle ?? '',
      libraryKey,
      path: file.path,
      since: Date.now(),
    }
    await this.saveSettings()
    new Notice(`Tied "${file.basename}" to ${displayName(item)}. The next sync or check treats it as that item's note.`)
  }

  async checkThisNote(file: TFile): Promise<void> {
    if (this.plexSyncRunning) {
      new Notice('A sync or check is already running')
      return
    }
    this.plexSyncRunning = true
    const notice = new ProgressNotice(`Checking ${file.basename}…`)
    try {
      const properties = checkableProperties(this.settings).map(p => p.name)
      // Only the libraries whose folder holds the note are listed (a book needs no Plex or Steam listing at all).
      const inFolder = Object.entries(this.settings.libraries)
        .filter(([, lib]) => lib.target !== 'skip' && lib.folder.trim() && file.path.startsWith(`${normalizePath(lib.folder)}/`))
        .map(([key]) => key)
      const result = await this.newSync()
        .run(message => notice.set(message), 'check', properties, new Set([file.path]), inFolder.length ? new Set(inFolder) : undefined)
      notice.hide()
      if (result.failed.length) {
        console.error('Media Manager: failed items', result.failed)
        new Notice(`Checking failed: ${result.failed.map(f => f.error).join('; ')}`, 10000)
      } else if ([...result.corrected, ...result.links, ...result.sentRatings, ...result.sentToFiles, ...result.renamed.flatMap(r => [r.from, r.to])].includes(file.path)) new Notice(`${file.basename}: changed`)
      else if (result.declined || result.keptLinks || result.stopped) new Notice(`${file.basename}: left as it was`)
      else if (result.checked.includes(file.path)) new Notice(`${file.basename} already matches its source`)
      else new Notice(`${file.basename} matches nothing in Plex, Steam or Open Library (or its library isn't synced)`, 8000)
    } catch (err) {
      notice.hide()
      new Notice(`Checking failed: ${errorMessage(err)}`, 10000)
    } finally {
      this.plexSyncRunning = false
      this.syncs.clear()
    }
  }

  /** Shows the recommendations dashboard, in its own tab (the one already open, if there is one). */
  private async openRecommendations(): Promise<void> {
    const open = this.app.workspace.getLeavesOfType(RECOMMEND_VIEW)[0]
    const leaf = open ?? this.app.workspace.getLeaf('tab')
    if (!open) await leaf.setViewState({ type: RECOMMEND_VIEW, active: true })
    await this.app.workspace.revealLeaf(leaf)
  }

  /** "Always ignore" for a note that matches nothing: it isn't pointed out again. */
  private async ignoreUnmatched(path: string): Promise<void> {
    if (!this.settings.unmatchedIgnored.includes(path)) this.settings.unmatchedIgnored.push(path)
    await this.saveSettings()
  }

  /** Asks which libraries to sync (remembered), then syncs them. */
  chooseAndSync(): void {
    if (this.plexSyncRunning) {
      new Notice('A sync or check is already running')
      return
    }
    startSync()
    new SyncModal(this.app, this.settings, (libraries, compare) => {
      stepTo('Changes')
      void this.saveSettings().then(() => this.syncFromPlex(new Set(libraries), compare))
    }, () => endSync()).open()
  }

  /**
   * @param libraries just these libraries (settings keys); every one when left out.
   * @param compare the properties to also compare with their sources, by library (none: a quick sync).
   */
  async syncFromPlex(libraries?: Set<string>, compare: Record<string, string[]> = {}): Promise<void> {
    if (this.plexSyncRunning) {
      new Notice('A sync or check is already running')
      return
    }
    this.plexSyncRunning = true
    const notice = new ProgressNotice('Starting…')
    // The sync's pop-ups show its steps (Libraries, Changes, New notes, Daily notes) until it's done.
    if (!syncUnderWay()) startSync(true)
    let ending = false
    try {
      const sync = this.newSync()
      const result = await sync.run(message => notice.set(message), 'full', compare, undefined, libraries)
      const days = result.stopped ? [] : await this.dailyEpisodes(message => notice.set(message))
      notice.hide()

      const parts = [`Created ${result.created.length} note${result.created.length === 1 ? '' : 's'}`]
      if (days.length) parts.push(`added episodes to ${days.length} daily note${days.length === 1 ? '' : 's'}`)
      if (result.renamed.length) {
        parts.push(`renamed ${result.renamed.length}`)
        console.log('Media Manager: renamed', result.renamed)
      }
      if (result.playCounts.length) parts.push(`kept ${result.playCounts.length} up to date`)
      if (result.filled.length) {
        parts.push(`filled in ${result.filled.length}`)
        console.log('Media Manager: filled in', result.filled)
      }
      if (result.sentRatings.length) {
        parts.push(`sent ${result.sentRatings.length} rating${result.sentRatings.length === 1 ? '' : 's'} to Plex`)
        console.log('Media Manager: ratings sent to Plex', result.sentRatings)
      }
      if (result.sentToFiles.length) {
        parts.push(`wrote ${result.sentToFiles.length} note${result.sentToFiles.length === 1 ? '\'s' : 's\''} values to music or lyrics files`)
        console.log('Media Manager: values written to music or lyrics files', result.sentToFiles)
      }
      if (result.corrected.length) {
        parts.push(`corrected ${result.corrected.length} note${result.corrected.length === 1 ? '' : 's'}`)
        console.log('Media Manager: corrected from their sources', result.corrected)
      }
      if (result.links.length) {
        parts.push(`fixed ${result.links.length} link${result.links.length === 1 ? '' : 's'}`)
        console.log('Media Manager: replaced links', result.links)
      }
      if (result.merged.length) {
        parts.push(`matched ${result.merged.length} to existing notes`)
        console.log('Media Manager: matched to existing notes', result.merged)
      }
      parts.push(`${result.skipped} already had one`)
      if (result.declined) parts.push(`${result.declined} skipped by you`)
      if (result.ignored) parts.push(`${result.ignored} skipped every time`)
      if (result.stopped) parts.push('stopped')
      if (result.failed.length) {
        parts.push(`${result.failed.length} failed`)
        console.error('Media Manager: failed items', result.failed)
      }
      if (result.unmatched.length) parts.push(`${result.unmatched.length} note${result.unmatched.length === 1 ? '' : 's'} ${result.unmatched.length === 1 ? 'matches' : 'match'} nothing`)
      // Songs whose files couldn't be read (a OneDrive file kept online only, say) keep their lyrics and tags as they were.
      if (sync.unreadFiles.length) parts.push(`${sync.unreadFiles.length} song${sync.unreadFiles.length === 1 ? '\'s' : 's\''} music file${sync.unreadFiles.length === 1 ? '' : 's'} couldn't be read, so their lyrics and tags weren't brought in (OneDrive files kept online only? Make them "Always keep on this device"; the list is in the developer console)`)
      new Notice(parts.join(', '), 8000)
      if (result.unmatched.length) new UnmatchedModal(this.app, 'Notes that match nothing', null, result.unmatched, path => this.ignoreUnmatched(path), result.unmatchedWhy).open()
      // Then what's waiting for your daily notes, then collections that would change, one pop-up after another.
      if (!result.stopped) {
        ending = true
        stepTo('Daily notes', new PlexSync(this.app, this.settings, () => this.saveSettings()).relatedOffers().length)
        void this.askRelated().then(() => endSync()).then(() => this.sendCollectionsNow(true))
      }
    } catch (err) {
      notice.hide()
      new Notice(`Sync failed: ${errorMessage(err)}`, 10000)
    } finally {
      if (!ending) endSync()
      this.plexSyncRunning = false
      this.syncs.clear()
    }
  }
}

/** Lines of a report, each its own paragraph (✓ and ✗ say what worked). */
class ReportModal extends Modal {
  constructor(app: App, private readonly pmnTitle: string, private readonly pmnLines: string[]) {
    super(app)
  }

  onOpen(): void {
    this.titleEl.setText(this.pmnTitle)
    for (const line of this.pmnLines) this.contentEl.createEl('p', { cls: line.startsWith('✗') ? 'pmn-report-bad' : 'pmn-report-line', text: line })
  }

  onClose(): void {
    this.contentEl.empty()
  }
}

/** "Restore settings from a backup…": the backups found, newest first, each with what it holds. */
class RestoreModal extends Modal {
  constructor(app: App, private readonly pmnChoices: { label: string, path: string, data: unknown }[], private readonly pmnPick: (choice: { label: string, path: string, data: unknown }) => Promise<void>) {
    super(app)
  }

  onOpen(): void {
    const { contentEl } = this
    this.setTitle('Restore settings')
    contentEl.createEl('p', { text: 'Pick the copy to bring back. Its server, keys, libraries and remembered choices replace the current ones (anything only the current settings have is kept), on every device.' })
    for (const choice of this.pmnChoices) {
      const button = contentEl.createEl('button', { cls: 'pmn-restore-choice', text: choice.label })
      button.addEventListener('click', () => {
        this.close()
        void this.pmnPick(choice)
      })
    }
  }

  onClose(): void {
    this.contentEl.empty()
  }
}

/** A note's Notes property (any case) as text: a list's items one per line. */
function notesText(fm: Record<string, unknown>): string {
  const name = Object.keys(fm).find(k => k.toLowerCase() === 'notes')
  const value: unknown = name ? fm[name] : undefined
  if (Array.isArray(value)) return value.map(String).join('\n')
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}
