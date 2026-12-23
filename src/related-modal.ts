// "Add to Related?": the shows and movies Plex says you watched, offered for their days' daily
// notes' Related property, ticked, to say yes or no to before anything goes in.
import { App, Modal, moment } from 'obsidian'
import type { RelatedOffer } from './config'
import { flowTitle, renderCheckInSteps } from './check-in-steps'

/** 'later' is "Not now"; 'closed' is closed without an answer (Escape). */
export type RelatedAnswer = { yes: RelatedOffer[], no: RelatedOffer[] } | 'later' | 'closed'

export class RelatedModal extends Modal {
  private pmnAnswered = false

  constructor(app: App, private readonly pmnOffers: RelatedOffer[], private readonly pmnProperty: string, private readonly pmnDone: (answer: RelatedAnswer) => void, private readonly pmnReading = '') {
    super(app)
  }

  onOpen(): void {
    this.titleEl.setText(flowTitle() ?? 'Add to your daily notes?')
    this.modalEl.addClass('pmn-related')
    this.modalEl.addClass('pmn-review')
    // A click beside it doesn't close it: only its buttons (or Escape) do.
    this.containerEl.addClass('pmn-related-container')
    const { contentEl } = this
    renderCheckInSteps(contentEl)
    const days = new Map<string, RelatedOffer[]>()
    for (const offer of this.pmnOffers) days.set(offer.path, [...days.get(offer.path) ?? [], offer])
    const links = this.pmnOffers.length
    contentEl.createDiv({ cls: 'pmn-review-sub', text: `${links} link${links === 1 ? '' : 's'} for ${days.size} daily note${days.size === 1 ? '' : 's'}` })
    const ticked = new Set(this.pmnOffers)
    const scroll = contentEl.createDiv('pmn-review-scroll')
    const count = createSpan({ cls: 'pmn-review-count' })
    const add = createEl('button', { cls: 'mod-cta' })
    const counted = () => {
      count.setText(`${ticked.size} of ${this.pmnOffers.length} ticked`)
      add.setText(ticked.size ? `Add ${ticked.size}` : 'Done')
    }
    for (const offers of days.values()) {
      const card = scroll.createDiv('pmn-review-card')
      const head = card.createDiv('pmn-review-head')
      head.createSpan({ cls: 'pmn-review-prop', text: moment.unix(offers[0].viewedAt).format('dddd D MMMM') })
      head.createSpan({ cls: 'pmn-review-flow', text: `→ ${this.pmnProperty}` })
      for (const offer of offers) {
        const row = card.createEl('label', { cls: 'pmn-related-item' })
        const box = row.createEl('input', { type: 'checkbox' })
        box.checked = true
        box.addEventListener('change', () => {
          if (box.checked) ticked.add(offer)
          else ticked.delete(offer)
          counted()
        })
        const text = row.createSpan({ cls: 'pmn-related-text' })
        text.createSpan({ text: offer.title })
        const what = offer.kind === 'show' ? 'TV show' : offer.kind === 'game' ? 'Game' : offer.kind === 'book' ? 'Book' : 'Movie'
        text.createDiv({ cls: 'pmn-add-detail', text: [what, sourceOf(offer), offer.kind === 'book' && this.pmnReading ? `adds ${this.pmnReading}` : ''].filter(Boolean).join(' · ') })
      }
    }
    const foot = contentEl.createDiv('pmn-review-foot')
    foot.appendChild(count)
    foot.createEl('button', { text: 'Later', attr: { 'aria-label': 'Leave them for now: asked again next time' } }).addEventListener('click', () => this.pmnAnswer('later'))
    foot.createEl('button', { text: 'Skip', attr: { 'aria-label': 'None of these: never offered again' } }).addEventListener('click', () => this.pmnAnswer({ yes: [], no: [...this.pmnOffers] }))
    foot.appendChild(add)
    add.addEventListener('click', () => {
      this.pmnAnswer({ yes: this.pmnOffers.filter(o => ticked.has(o)), no: this.pmnOffers.filter(o => !ticked.has(o)) })
    })
    counted()
  }

  private pmnAnswer(answer: RelatedAnswer): void {
    this.pmnAnswered = true
    this.pmnDone(answer)
    this.close()
  }

  onClose(): void {
    this.contentEl.empty()
    if (!this.pmnAnswered) this.pmnDone('closed')
  }
}

/** Where an offer was seen: Plex's history, Steam, or the book reader's page count. */
function sourceOf(offer: RelatedOffer): string {
  return offer.kind === 'game' ? 'Steam' : offer.kind === 'book' ? 'Book reader' : 'Plex'
}
