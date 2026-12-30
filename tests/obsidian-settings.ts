// Enough of Obsidian to draw the settings tab in jsdom. It stands
// in for 'obsidian' in every test that doesn't mock it (see vitest.config).

/** Controls remember their value and callback; `use` does what a person would. */
export class Control {
	value: unknown = undefined;
	change: ((v: unknown) => unknown) | null = null;
	click: (() => unknown) | null = null;
	disabled = false;
	inputEl: HTMLInputElement;
	toggleEl: HTMLElement;
	options: Record<string, string> = {};
	constructor(public kind: string, parent: HTMLElement) {
		this.inputEl = parent.createEl(kind === 'dropdown' ? 'select' as 'input' : 'input');
		this.toggleEl = this.inputEl;
	}
	setValue(v: unknown) { this.value = v; return this; }
	getValue() { return this.value; }
	onChange(cb: (v: unknown) => unknown) { this.change = cb; return this; }
	onClick(cb: () => unknown) { this.click = cb; return this; }
	addOptions(o: Record<string, string>) { Object.assign(this.options, o); return this; }
	addOption(k: string, v: string) { this.options[k] = v; return this; }
	setDisabled(v: boolean) { this.disabled = v; return this; }
	setButtonText(t: string) { this.inputEl.setAttribute('data-text', t); return this; }
	setTooltip() { return this; }
	setIcon() { return this; }
	setCta() { return this; }
	setWarning() { return this; }
	setPlaceholder() { return this; }
	setLimits() { return this; }
	setDynamicTooltip() { return this; }
	async use(v?: unknown) { await (this.click ? this.click() : this.change?.(v)); }
}

/** The controls of each setting drawn, by its element. */
export const controls = new WeakMap<Element, Control[]>();

export class Setting {
	settingEl: HTMLElement;
	infoEl: HTMLElement;
	nameEl: HTMLElement;
	descEl: HTMLElement;
	controlEl: HTMLElement;
	private list: Control[] = [];
	constructor(parent: HTMLElement) {
		this.settingEl = parent.createDiv({ cls: 'setting-item' });
		this.infoEl = this.settingEl.createDiv({ cls: 'setting-item-info' });
		this.nameEl = this.infoEl.createDiv({ cls: 'setting-item-name' });
		this.descEl = this.infoEl.createDiv({ cls: 'setting-item-description' });
		this.controlEl = this.settingEl.createDiv({ cls: 'setting-item-control' });
		controls.set(this.settingEl, this.list);
	}
	setName(n: string | Node) { this.nameEl.replaceChildren(n); return this; }
	setDesc(d: string | Node) { this.descEl.replaceChildren(d); return this; }
	setHeading() { this.settingEl.classList.add('setting-item-heading'); return this; }
	setClass(c: string) { this.settingEl.classList.add(c); return this; }
	setDisabled(v: boolean) { this.settingEl.classList.toggle('is-disabled', v); return this; }
	private add(kind: string, cb: (c: never) => unknown) {
		const c = new Control(kind, this.controlEl);
		this.list.push(c);
		cb(c as never);
		return this;
	}
	addText(cb: (c: never) => unknown) { return this.add('text', cb); }
	addTextArea(cb: (c: never) => unknown) { return this.add('textarea', cb); }
	addSearch(cb: (c: never) => unknown) { return this.add('search', cb); }
	addToggle(cb: (c: never) => unknown) { return this.add('toggle', cb); }
	addDropdown(cb: (c: never) => unknown) { return this.add('dropdown', cb); }
	addSlider(cb: (c: never) => unknown) { return this.add('slider', cb); }
	addColorPicker(cb: (c: never) => unknown) { return this.add('color', cb); }
	addButton(cb: (c: never) => unknown) { return this.add('button', cb); }
	addExtraButton(cb: (c: never) => unknown) { return this.add('extra', cb); }
}

export class PluginSettingTab {
	containerEl = document.createElement('div');
	constructor(public app: unknown, public plugin: unknown) {}
	hide() {}
}
class Base { constructor(..._args: unknown[]) {} }
export class Component extends Base {}
export class Modal extends Base {}
export class FuzzySuggestModal extends Base {}
export class SuggestModal extends Base {}
export class AbstractInputSuggest extends Base {}
export class ItemView extends Base {}
export class FileView extends Base {}
export class MarkdownView extends Base {}
export class BasesView extends Base {}
export class Menu extends Base {}
export class Notice extends Base {}
export class TFile extends Base {}
export class TFolder extends Base {}
export class Scope extends Base {}
export const Platform = { isDesktopApp: true, isPhone: false, isMobile: false, isWin: true };
export const Keymap = { isModEvent: () => false };
export const normalizePath = (p: string) => p;
export const setIcon = (el: HTMLElement, icon: string) => el.setAttribute('data-icon', icon);
export const getIcon = () => null;
export const getIconIds = () => [];
export const getAllTags = () => [];
export const prepareFuzzySearch = () => () => null;
export const requestUrl = () => { throw new Error('not available in tests'); };
export const debounce = (f: unknown) => f;
