// The steps of the daily check-in (Updates, Daily notes, Just finished, Swarm, Journal) and of a sync
// (Libraries, Changes, New notes, Daily notes), shown as a row of pills at the top of each of their
// pop-ups so you can tell where you are and what's left. Set by main.ts and sync.ts while one runs.

export interface CheckInStep {
  name: string
  /** How many are waiting in it, when known. */
  count?: number
  state: 'todo' | 'now' | 'done'
}

let steps: CheckInStep[] | null = null

function begin(names: string[]): void {
  steps = names.map((name, i) => ({ name, state: i ? 'todo' : 'now' }))
}

/** A check-in starts: its steps, the first under way, then `more` (Better Calendars' Swarm review, Journal). */
export function startCheckIn(more: string[] = []): void {
  begin(['Updates', 'Daily notes', 'Just finished', ...more])
}

/** A sync starts, at choosing its libraries; `chosen` when they're already chosen (every library). */
export function startSync(chosen = false): void {
  begin(['Libraries', 'Changes', 'New notes', 'Daily notes'])
  if (chosen) stepTo('Changes')
}

/** The pop-ups' title while a check-in or sync is under way. */
export function flowTitle(): string | null {
  if (!steps) return null
  return steps[0].name === 'Libraries' ? 'Sync with Plex and Steam' : 'Daily check-in'
}

/** Whether a sync's steps are showing. */
export function syncUnderWay(): boolean {
  return Boolean(steps?.[0]?.name === 'Libraries')
}

/** Moves on to step `index`, the ones before it done; `count` says how many are in it. */
export function checkInStep(index: number, count?: number): void {
  if (!steps || index >= steps.length) return
  steps.forEach((step, i) => { step.state = i < index ? 'done' : i === index ? 'now' : 'todo' })
  if (count !== undefined) steps[index].count = count
}

/** Moves on to the step named `name` (one of `names`), never back; nothing when there's no such step. */
export function stepTo(name: string, count?: number): void {
  const index = steps?.findIndex(step => step.name === name) ?? -1
  if (index < 0 || !steps) return
  if (steps.findIndex(step => step.state === 'now') <= index) checkInStep(index, count)
  else if (count !== undefined) steps[index].count = count
}

/** Puts a step in right after the one named `after` (say, Yoga, only on days with some). */
export function addStep(name: string, after: string, count: number): void {
  const index = steps?.findIndex(step => step.name === after) ?? -1
  if (steps && index >= 0 && !steps.some(step => step.name === name)) steps.splice(index + 1, 0, { name, count, state: 'todo' })
}

/** How many are waiting in the step named `name`, said ahead of reaching it. */
export function stepCount(name: string, count: number): void {
  const step = steps?.find(s => s.name === name)
  if (step) step.count = count
}

export function endCheckIn(): void {
  steps = null
}

export const endSync = endCheckIn

/** The step bar, when a check-in or sync is under way (nothing otherwise). */
export function renderCheckInSteps(el: HTMLElement): HTMLElement | null {
  if (!steps) return null
  const bar = el.createDiv('pmn-steps')
  for (const step of steps) {
    const text = step.count !== undefined && step.state !== 'done' ? `${step.name} ${step.count}` : step.name
    bar.createSpan({ cls: ['pmn-step', `is-${step.state}`], text })
  }
  return bar
}
