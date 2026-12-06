/*
 * TunePad
 *
 * Michael S. Horn
 * Northwestern University
 * michael-horn@northwestern.edu
 *
 * This project was funded by the National Science Foundation (grant DRL-1612619).
 * Any opinions, findings and conclusions or recommendations expressed in this
 * material are those of the author(s) and do not necessarily reflect the views
 * of the National Science Foundation (NSF).
 */

import styles from './workspace.module.css' with { type: 'css' };
import html from './workspace.module.html';

import { Track } from './track';
import { TrackMenuStyles } from './menu';

/**
 * ## TunePad code cell.
 * ```html
 * <tunepad-cell
 *    uuid = "{{ database UUID }}"
 *    name = "{{ valid python file }}"
 *    saved = "{{ date }}"
 *    readonly = "false"
 *    autocompile = "false"
 *    theme = "dark | light"
 *    timeline = "midi" | "waveform" | "score" | "canvas" | "none"
 *    patch = "grand-piano"
 *    canvas = "{{ canvas element selector }}"
 *    host = "https://api.tunepad.com"
 *    font-size = "13px"
 *    midi-out = "false"
 *    mini-in = "false">
 * playNote(30)  # default Python code here...
 * </tunepad-cell>
 * ```
 */
export interface TunePadCell {
    get uuid() : string;
    get code() : string;
    get durationMeasures() : number;

    // EVENTS
    // 'update-cell' --> code

    // FIXME
    // need a recompiled event
}


export interface MusicTrace {
    get length(): number;
    get isEmpty(): boolean;
    get beats(): number;
    //*[Symbol.iterator](): Iterator<TraceEvent>;
    get minNote() : number;
    get minOctave(): number;
    get maxNote(): number;
    get maxOctave(): number;
    get noteRange(): number;
    get octaveRange(): number;
    get noteCount(): number;
    get messages(): any; // iterable
    get warnings(): any; // iterable
}


/**
 * <track-workspace></track-workspace>
 */
export class TrackWorkspace extends HTMLElement {

    static readonly ELEMENT = "track-workspace";

    static observedAttributes = [ ];

    private root : ShadowRoot;
    private observer : MutationObserver;

    get maxBeats(): number { return 50; }
    get playhead(): number { return 4.0; }
    get pixelsPerBeat(): number { return 50; }
    get readonly(): boolean { return false; }


    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.adoptedStyleSheets.push(styles);
        this.root.innerHTML = html;
        this.observer = new MutationObserver(this.projectUpdated);
    }


    /**
     * Gets called whenever a tunepad-cell is added, deleted, or modified in the DOM
     */
    projectUpdated : MutationCallback = (mutations, observer) => {
        mutations.forEach(mutation => {
    
            // cell added
            mutation.addedNodes.forEach(node => this.addTrack(mutation.target));

            // cell removed
            mutation.removedNodes.forEach(node => this.removeTrack(node));

            // cell attribute updated
            if (mutation.attributeName !== null && mutation.attributeName !== 'class') {
                this.updateTrack(mutation.target);
            } 
            else if (mutation.type === 'characterData') {
                this.updateTrack(mutation.target);
            }
        });
    }



    async connectedCallback() {
        const project = this.root.host.parentElement as HTMLElement;
        this.observer.observe(project, { childList: true, subtree: true, attributes: true });
    }

    disconnectedCallback() {
        this.observer.disconnect();
    }

    attributeChangedCallback(name : string, oldValue : string, newValue : string) {  }


    private updateTrack(cell : Node) {
        const name = cell.nodeName.toLowerCase();
        if (name === 'tunepad-cell' || name === 'tunepad-sample') {
            console.log('updated', cell);
        }
    }

    private removeTrack(cell : Node) {
        const name = cell.nodeName.toLowerCase();
        if (name === 'tunepad-cell' || name === 'tunepad-sample') {
            cell.removeEventListener('recompile', this.recompileEvent);
            const track = this.root.querySelector(`track-track[uuid="${(cell as HTMLElement).getAttribute('uuid')}"]`);
            track?.remove();
        }
    }

    private addTrack(cell : Node) {
        const name = cell.nodeName.toLowerCase();
        if (name === 'tunepad-cell' || name === 'tunepad-sample') {
            const track = document.createElement('track-track') as Track;
            track.workspace = this;
            const container = this.root.querySelector('.tracks-row') as HTMLElement;
            track.setAttribute('uuid', `${(cell as HTMLElement).getAttribute('uuid')}`);
            container.append(track);
            cell.addEventListener('recompile', this.recompileEvent);

            track.addEventListener('update', e => {
                switch((e as CustomEvent).detail.action) {
                    case 'reorder': return this.reorderTracks();
                    case 'solo': return this.soloTrack();
                    case 'unsolo': return this.unsoloTrack();
                }
            });             
        }
        this.reorderTracks();
    }

    private unsoloTrack() {
        const scount = this.root.querySelectorAll('track-track[solo="true"]').length;
        this.root.querySelectorAll('track-track').forEach(t => {
            const track = t as Track;
            track.soloMute = (scount > 0 && !track.solo);
        });
    }

    private soloTrack() {
        this.root.querySelectorAll('track-track').forEach(t => {
            const track = t as Track;
            track.soloMute = !track.solo;
        }); 
    }

    private reorderTracks() {
        const tracks = this.root.querySelectorAll('track-track');
        for (let i = 0; i < tracks.length; i++) {
            const track = tracks[i] as Track;
            track.order = i;
            track.zIndex = 10 + tracks.length - i;
        }   
    }

    moveTrackUp(track : Track) {
        const tracks = this.root.querySelectorAll('track-track');
        const container = this.root.querySelector('.tracks-row') as HTMLElement;
        let prev = null;
        for (let i = 0; i < tracks.length; i++) {
            const target = tracks[i] as Track;
            if (target !== track && target.visible) {
                prev = target;
            } else if (target == track) {
                if (prev) container.insertBefore(track, prev);
                return;
            }
        }
    }

    moveTrackDown(track : Track) {
        const tracks = this.root.querySelectorAll('track-track');
        const container = this.root.querySelector('.tracks-row') as HTMLElement;
        let next = null;
        for (let i = tracks.length - 1; i >= 0; i--) {
            const target = tracks[i] as Track;
            if (target !== track && target.visible) {
                next = target;
            } else if (target == track) {
                if (next) next.after(track);
                return;
            }
        }
    }

    /*
    private reorder() {
        const p = this.root.querySelector('.tracks-row') as HTMLElement;
        const tracks = this.root.querySelectorAll('track-track');


        p.innerHTML = '';
        for (let i=0; i < TrackMenuStyles.)

    for (int i = 0; i < tracks.length; i++) {
      tracks[i].order = i;
      tracks[i].root.querySelector('.track-header-wrapper')?.style.zIndex =
          '${10 + tracks.length - i}';
      p?.append(tracks[i].root);
      if (tracks[i].dragging) {
        p?.append(tracks[i].spacer);
      }
    }
    _resizePlayline();
    }    
    */

    /**
     * For track recording when a track is being dragged or dropped
     */
    public findInsertPoint(track : Track, y : number) : Track | null {
        const tracks = this.root.querySelectorAll('track-track');
        for (const t of tracks) {
            const target = t as Track;
            if (target !== track && target.visible) {
                const bcr = target.getBoundingClientRect();
                const y0 = bcr.top + 5;
                const y1 = bcr.top + bcr.height;
                if (y > y0 && y < y1) return target;
            }
        }
        return null;
    }

    private recompileEvent : EventListener = (e :Event) => {
        /*
        console.log('recompile', (e as CustomEvent).detail);
        console.log((e as CustomEvent).detail.trace.patch.instrument);
        */
    }



/*
        const instrument = (cell instanceof TunePadCell) ? cell.instrument : 'sound';

        const li = document.createElement('li');
        li.classList.add('item', instrument);
        li.setAttribute('data-cell', `${cell.getAttribute('uuid')}`);

        const icon = document.createElement('div');
        icon.classList.add('icon');
        icon.setAttribute('draggable', 'false'); //iOS specific, suppresses drag preview image

        const name = document.createElement('input');
        name.classList.add('name');
        name.setAttribute('spellcheck', 'false');
        name.value = cell.getAttribute('name') || '[untitled]';
        if (cell instanceof TunePadCell) {
            name.addEventListener('blur', e => setName(name.value));
            name.addEventListener('keypress', e => { if (e.key === "Enter") name.blur() });
            name.addEventListener('pointerdown', e => { e.stopImmediatePropagation(); });
        } else {
            name.readOnly = true;
        }

        // prevent iOS from showing a drag preview image when (accidentally) dragging the name
        name.addEventListener('touchstart', (e) => {
            if (this.isReorderMode) e.preventDefault();
        }, { passive: false });

        li.append(icon, name);
        this.menu.append(li);
        if (cell.classList.contains('active')) {
            li.classList.add('active');
        }

        //-------------------------------------------------------------------
        // on pointer down we select the given cell
        //-------------------------------------------------------------------
        const DRAG_THRESHOLD = 5; // px
        let isDragging = false;
        let startY = 0;
        let spacer : HTMLElement | undefined;

        li.addEventListener('pointerdown', (e) => {
            if(e.pointerType === 'mouse' && e.button !== 0) return;

            isDragging = true;
            startY = e.clientY;// - li.offsetTop;

            // only capture pointer when in reorder mode
            if(this.isReorderMode) {
                li.setPointerCapture(e.pointerId);
            }

            document.querySelectorAll('tunepad-cell, tunepad-sample').forEach(c => c.classList.remove('active'));
            this.root.querySelectorAll('li').forEach(c => c.classList.remove('active'));
            cell.classList.add('active');
            li.classList.add('active');
            //cell.recompile(true);
        });

        //-------------------------------------------------------------------
        // on pointer drag see if there has been enough of a vertical change to reorder
        //-------------------------------------------------------------------
        li.addEventListener('pointermove', (e) => {
            if (!isDragging || !this.isReorderMode) return;

            e.preventDefault();
            e.stopPropagation();

            const deltaY = e.clientY - startY;
            const torn = li.classList.contains('dragging');

            if (Math.abs(deltaY) > DRAG_THRESHOLD && !torn) {
                li.classList.add('dragging');
                spacer = document.createElement('li');
                spacer.classList.add('spacer');
                li.after(spacer);
            }

            if (torn && spacer) {
                const y = e.clientY;
                li.style.top = `${y - 100}px`;
                this.menu.childNodes.forEach(node => {
                    const child = node as HTMLElement;
                    if (child.classList.contains('item')) {
                        const rect = child.getBoundingClientRect();
                        if (child === this.menu.childNodes[0] && y < rect.top + 20) {
                            spacer?.remove();
                            child.before(spacer!);
                        }
                        else if (y > rect.top + rect.height / 2 && y < rect.bottom) {
                            spacer?.remove();
                            child.after(spacer!);
                        }
                    }
                })
            }
        }, { passive: false }); // passive = false for iOS


        li.addEventListener('pointerup', (e) => {
            const wasReOrdering = li.classList.contains('dragging');
            const wasTap = isDragging && !wasReOrdering && !this.isReorderMode;

            if(li.hasPointerCapture(e.pointerId)) li.releasePointerCapture(e.pointerId);

            isDragging = false;
            li.classList.remove('dragging');
            spacer?.replaceWith(li);
            spacer?.remove();
            spacer = undefined;

            if(wasReOrdering){
                this.emitReorderEvent(`${li.getAttribute('data-cell')}`);
            } else if(wasTap) {
                cell.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        });

        li.addEventListener('pointercancel', (e) => {
            isDragging = false;
            li.classList.remove('dragging');
            spacer?.replaceWith(li);
            spacer?.remove();
            spacer = undefined;
        })

        li.addEventListener('contextmenu', (e) => {
           e.preventDefault();
        });

        // touch start and touch move prevent iOS/iPadOS specific UI elements from showing up during dragging-to-reorder
        li.addEventListener('touchstart', (e) => {
            if (this.isReorderMode) e.preventDefault();
        }, { passive: false });

        li.addEventListener('touchmove', (e) => {
            if (this.isReorderMode) e.preventDefault();
        }, { passive: false });
        */

/*
    private async waitForWindowLoad() : Promise<void> {
        return new Promise((resolve) => {
            if (document.readyState === 'complete') {
                resolve();
            } else {
                window.addEventListener('load', () => {
                    resolve();
                });
            }
        });
    }
*/
}

/**
 * Parses an int from an object (usually a string)
 * @param d - The input value to be parsed
 * @param defaultValue - The default value to return if the parsing fails
 * @returns The parsed integer value
 */
export function toInt(d: any, defaultValue: number = 0): number {
    const n = parseInt(d);
    return isNaN(n) ? defaultValue : n;
}

/**
 * Parses a number from an object (usually a string)
 * @param d - The input value to be parsed
 * @param defaultValue - The default value to return if the parsing fails
 * @returns The parsed number value
 */
export function toNum(d: any, defaultValue: number = 0): number {
    const n = parseFloat(d);
    return isNaN(n) ? defaultValue : n;
}