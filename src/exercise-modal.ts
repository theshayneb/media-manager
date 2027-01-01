// The check-in's Yoga step: the exercise videos Plex logged for you since the last one, each with
// what was added, an optional rating, and Undo. Nothing here has to be pressed for the log to count.
import { App, Modal, moment, Notice, TFile } from 'obsidian'
import { flowTitle, renderCheckInSteps } from './check-in-steps'
import { propertyOf, type ExerciseEntry, type ExerciseLogged } from './exercise'
import { exercisePicture } from './exercise-cards'

export interface LoggedVideo {
  day: string
  entry: ExerciseEntry
  record: ExerciseLogged
}

/** The ratings an exercise note can have (the owner's template's). */
const RATINGS = ['💣', '⭐⭐', '⭐⭐⭐', '⭐⭐⭐⭐', '🩷']

export class ExerciseModal extends Modal {
  constructor(app: App, private readonly pmnItems: LoggedVideo[], private readonly pmnMinutes: string, private readonly pmnUndo: (item: LoggedVideo) => Promise<void>, private readonly pmnClosed: () => void) {
    super(app)
  }

  onOpen(): void {
    this.titleEl.setText(flowTitle() ?? 'Logged from Plex')
    this.modalEl.addClass('pmn-review')
    this.modalEl.addClass('pmn-exercise')
    this.pmnRender()
  }

  onClose(): void {
    this.contentEl.empty()
    this.pmnClosed()
  }

  private pmnRender(): void {
    const { contentEl } = this
    contentEl.empty()
    renderCheckInSteps(contentEl)
    contentEl.createDiv({ cls: 'pmn-review-sub', text: 'Logged for you when Plex marked it finished. Nothing to do unless something\'s wrong.' })
    const scroll = contentEl.createDiv('pmn-review-scroll')
    const foot = createDiv('pmn-review-foot')
    foot.createSpan('pmn-review-count')
    for (const item of this.pmnItems) {
      const { entry, record, day } = item
      const card = scroll.createDiv('pmn-review-card')
      const top = card.createDiv('pmn-exercise-top')
      exercisePicture(this.app, top, entry)
      const text = top.createDiv('pmn-exercise-text')
      text.createEl('strong', { text: entry.title })
      text.createDiv({ cls: 'pmn-add-detail', text: [entry.brand, entry.focus.join(', ')].filter(Boolean).join(' · ') })
      const at = moment.unix(record.finished)
      text.createDiv({ cls: 'pmn-add-detail', text: `Finished ${at.format('dddd')} at ${at.format('h:mma')}` })
      const added = (what: string) => card.createDiv({ cls: 'pmn-exercise-added', text: record.undone ? what : `✓ ${what}` })
      if (record.undone) added('Undone: everything that was added is taken back')
      else {
        added(`${day} added to the video's Dates`)
        if (record.activity) added(`${record.activity} added to that day's Activities`)
        if (record.minutes) added(`${record.minutes} added to that day's ${this.pmnMinutes === 'Exercise_Manual' ? 'exercise minutes' : this.pmnMinutes}`)
        const rate = card.createEl('label', { cls: 'pmn-exercise-rate' })
        const question = rate.createSpan()
        question.createSpan({ text: 'How was it? ' })
        question.createSpan({ cls: 'pmn-add-detail', text: '(optional)' })
        const select = rate.createEl('select', { cls: 'dropdown' })
        select.createEl('option', { value: '', text: entry.rating ? `keep ${entry.rating}` : 'no rating' })
        for (const r of RATINGS) if (r !== entry.rating) select.createEl('option', { value: r, text: r })
        select.addEventListener('change', () => void this.pmnRate(entry, select.value || entry.rating))
        // One video: Undo beside Next; several: each has its own.
        const undo = (this.pmnItems.length === 1 ? foot : rate).createEl('button', { text: 'Undo' })
        undo.addEventListener('click', event => {
          event.preventDefault()
          undo.disabled = true
          void this.pmnUndo(item).then(() => this.pmnRender(), err => {
            new Notice(`Couldn't undo it: ${err instanceof Error ? err.message : String(err)}`)
            undo.disabled = false
          })
        })
      }
    }
    contentEl.appendChild(foot)
    foot.createEl('button', { cls: 'mod-cta', text: flowTitle() === 'Daily check-in' ? 'Next' : 'Done' }).addEventListener('click', () => this.close())
  }

  /** The rating picked, written at once (the one it had, put back, when "keep" is picked again). */
  private async pmnRate(entry: ExerciseEntry, rating: string): Promise<void> {
    const note = this.app.vault.getAbstractFileByPath(entry.path)
    if (!(note instanceof TFile)) return
    await this.app.fileManager.processFrontMatter(note, (fm: Record<string, unknown>) => {
      fm[propertyOf(fm, 'Rating').key] = rating || null
    })
  }
}
