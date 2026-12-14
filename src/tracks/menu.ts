/*
 * TunePad
 *
 * Michael S. Horn
 * Northwestern University
 * michael-horn@northwestern.edu
 * Copyright 2024, Michael S. Horn
 *
 * This project was funded by the National Science Foundation (grant DRL-1612619).
 * Any opinions, findings and conclusions or recommendations expressed in this
 * material are those of the author(s) and do not necessarily reflect the views
 * of the National Science Foundation (NSF).
 */

/**
 * ## Creates a dropdown context menu.
 * 
 * ```html
 * <track-menu>
 *     <track-menu-item action="export" icon="export.svg" disabled="true" name="Export"></track-menu-item>
 *     <div class="menu-separator"></div>
 *     <track-menu-item name="Options">
 *         <track-menu>
 *             <track-menu-item action="theme" name="Dark Mode"><track-menu-item>
 *             <div class="menu-separator"></div>
 *             <track-menu-item radio-group="view" action="piano-roll" name="Show Piano Roll"><track-menu-item>
 *             <track-menu-item radio-group="view" action="waveform" name="Show Waveform"><track-menu-item>
 *             <track-menu-item radio-group="view" action="notes" name="Show Music Notation"><track-menu-item>
 *        </track-menu>
 *    </track-menu-item>
 * </track-menu>
 * ```
 */
import styles from './menu.module.css' with { type : 'css' }
//import iconCheck from '../icons/icon-check.svg';

export const TrackMenuStyles = styles;

export class TrackMenu extends HTMLElement {

    static readonly ELEMENT = "track-menu";
    private _loaded = false;

    constructor() {
        super();
        this.classList.add('hidden');
    }

    private emitEvent(name : string) {
        this.dispatchEvent(
            new CustomEvent(name, { bubbles: true, composed: true, detail: { origin : this } })
        );
    }

    private hide() {
        this.classList.add('hidden');
        this.parentElement?.style.removeProperty('z-index');
    }

    private show() {
        this.classList.remove('hidden');
        this.parentElement?.style.setProperty('z-index', '1000');
    }

    private toggle() {
        (this.classList.contains('hidden')) ? this.show() : this.hide();
    }

    async connectedCallback() {
        const container = this.parentElement!;
        if (this._loaded) return;

        container.addEventListener('pointerdown', (e) => {
            this.toggle();
            e.stopPropagation();
            this.emitEvent('track-menu-open');
        });
        document.addEventListener('pointerdown', (e) => {
            this.hide();
        });
        document.addEventListener('track-menu-open', (e) => {
            const origin = (e as CustomEvent).detail.origin;
            if (origin !== this) this.hide();
        });
        this.addEventListener('track-menu-action', (e) => {
            this.hide();
        });
        this._loaded = true;
    }
}

export class TrackMenuItem extends HTMLElement {

    static readonly ELEMENT = "track-menu-item";

    static observedAttributes = [ "name", "icon", "action", "disabled", "checked" ];

    private name : HTMLElement;
    private icon : HTMLElement;
    private expand : HTMLElement;
    private checkmark : HTMLElement;

    private get checked() { return this.getAttribute('checked') === 'true'; }
    private disabled = false;
    private get action() { return this.getAttribute('action'); }

    private _loaded = false;

    constructor() {
        super();
        this.name = document.createElement('div');
        this.name.classList.add('name');
        this.icon = document.createElement('div');
        this.icon.classList.add('icon');
        this.expand = document.createElement('div');
        this.expand.classList.add('expand');
        this.checkmark = document.createElement('div');
        this.checkmark.classList.add('checkmark');
    }


    private emitEvent(name : string) {
        this.dispatchEvent(
            new CustomEvent(name, { 
                bubbles: true,
                composed: true,
                detail: { 
                    origin : this,
                    action : this.action,
                    checked : this.checked
                }
            })
        );
    }


    async connectedCallback() {
        if (this._loaded) return;

        this.appendChild(this.icon);
        this.appendChild(this.name);
        const submenu = this.querySelector('track-menu');
        if (submenu) {
            this.appendChild(this.expand);
        } else {
            this.appendChild(this.checkmark);
            this.checkmark.innerHTML = '✔️'; //iconCheck;
        }

        this.addEventListener('pointerdown', (e) => e.stopImmediatePropagation());
        this.addEventListener('pointerup', (e) => {
            if (submenu) {
                this.parentElement?.querySelectorAll('track-menu').forEach(menu => menu.classList.add('hidden'));
                submenu.classList.remove('hidden');
            }
            else if (!this.disabled && !submenu) {
                this.toggleChecked();
                setTimeout(() => this.emitEvent('track-menu-action'), 100);
            }
        });

        this._loaded = true;
    }

    attributeChangedCallback(name : string, oldValue : string, newValue : string) {
        if (name === 'name') {
            this.name.innerHTML = newValue;
        }
        else if (name === 'icon') {
            this.icon.innerHTML = `<tunepad-icon icon="${newValue}"></tunepad-icon>`;
        }
        else if (name === 'disabled') {
            this.disabled = (newValue === 'true');
            this.classList.toggle('disabled', this.disabled);
        }
        else if (name === 'checked' && newValue === 'true') {
            this.setChecked();
        }
    }


    /**
     * Recursively uncheck any context menu item with the same radio-group attribute
     */
    private uncheckSiblings(radioGroup : string) {
        let ancestor = this.parentElement;
        let p = ancestor;
        while (p instanceof TrackMenu || p instanceof TrackMenuItem) {
            p = p.parentElement;
            if (p instanceof TrackMenu) ancestor = p;
        }
        ancestor?.querySelectorAll(`track-menu-item[radio-group=${radioGroup}]`)
            .forEach(item => {
                if (item instanceof TrackMenuItem && item !== this) {
                    (item as TrackMenuItem).setAttribute('checked', 'false');
                }
            }
        );
    }


    private setChecked() {
        if (this.hasAttribute('radio-group')) {
            const grp = this.getAttribute('radio-group')!;
            this.uncheckSiblings(grp);
        }
    }


    private toggleChecked() {
        if (this.hasAttribute('checked')) {
            this.setAttribute('checked', `${!this.checked}`);
        }
    }
}
