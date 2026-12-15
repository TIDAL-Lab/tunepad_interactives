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
import cssDefs from './definitions.module.css' with { type: 'css'};

import html from './workspace.module.html';

import { TrackControls, TrackBody } from './track';
import { TrackMenuStyles } from './menu';
import { TrackRuler } from './ruler';
import { showHideTracksDialog } from './dialogs';

export interface TunePadCell {
    get uuid() : string;
    get code() : string;
    get durationMeasures() : number;
    name : string;
    instrument : string;
    duration : number;
    beatsPerMeasure : number;
    bpm : number;
    beatsPerSec : number;
    secsPerBeat : number;
    generateWaveform(increment : number, progress : () => void) : Promise<any>;
    generateAudio(progress : (perc : number) => void) : Promise<GrowableAudioBuffer>;
    setAttribute(attrib: string, value: string) : void;
    hasAttribute(attrib: string) : boolean;
    getAttribute(attrib: string) : string | null;
    recompile() : void;
}

export interface TunePadProject {
    get beatsPerMeasure() : number;
    get bpm() : number;
    get readonly() : boolean;
}

export interface MusicTrace {
    get length(): number;
    get isEmpty(): boolean;
    get beats(): number;
    get minNote() : number;
    get minOctave(): number;
    get maxNote(): number;
    get maxOctave(): number;
    get noteRange(): number;
    get octaveRange(): number;
    get noteCount(): number;
    get messages(): any; // iterable
    get warnings(): any; // iterable
    draw(ctx : CanvasRenderingContext2D, startX : number, startY : number, pixelsPerBeat : number, height : number) : void;
}

export interface WaveformData {
    get waveRate() : number;
    get isEmpty() : boolean;
    get duration() : number;
    get samples() : number;
    get wavepath() : SVGPathElement;
    draw(ctx: CanvasRenderingContext2D, startX: number, centerY: number, pixelsPerSec: number, height: number) : void;
}

export interface GrowableAudioBuffer {
    toAudioBuffer() : AudioBuffer;
    toWAV() : Uint8Array;
    downloadWAV(filename : string) : void;
    toWAVBase64() : string;
    toWaveform() : WaveformData;
}


/**
 * <track-workspace></track-workspace>
 */
export class TrackWorkspace extends HTMLElement {

    static readonly ELEMENT = "track-workspace";

    static observedAttributes = [ "zoom" ];

    private root : ShadowRoot;
    private observer : MutationObserver;
    private project : TunePadProject;

    private ph = 4.0;
    get playhead(): number { return this.ph; }
    set playhead(p : number) { this.ph = p; }

    get readonly(): boolean { return this.project.readonly; }

    get pixelsPerBeat(): number { return Math.round(8 + this.zoomFactor * 100); }

    get pixelsPerBar(): number { return this.pixelsPerBeat * this.beatsPerMeasure; }

    get bpm(): number { return this.project.bpm; }

    get beatsPerMeasure(): number { return this.project.beatsPerMeasure; }

    get bars(): number { return 30; } //return this.project.bars; }
    
    get maxBeats(): number { return this.bars * this.beatsPerMeasure; }

    get pixelWidth() : number { return this.maxBeats * this.pixelsPerBeat; }

    /** STATE: zoom factor */
    get zoomFactor() : number { return this.attribToNum('zoom', 0.5); }
    set zoomFactor(z : number) {
        this.setAttribute('zoom', `${z}`);
        const zslider = this.root.querySelector('#zoom-level') as HTMLInputElement;
        zslider.value = `${Math.round(z * 10)}`;
    }


    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.adoptedStyleSheets.push(cssDefs, styles);
        this.root.innerHTML = html;
        this.observer = new MutationObserver(this.projectUpdated);
        this.project = document.querySelector('tunepad-project') as unknown as TunePadProject;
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

        const zslider = this.root.querySelector('#zoom-level') as HTMLInputElement;
        zslider.addEventListener('input', e => { this.zoom(); });

        const ruler = this.root.querySelector('track-ruler') as TrackRuler;
        ruler.addEventListener('move', e => {
            // this.pause();
            this.playhead = (e as CustomEvent).detail.value;
        });

        ruler.addEventListener('scrub', e => {
            const delta = (e as CustomEvent).detail.value;
            this.playhead += delta;
            /*
                this.pause();
                if (context != null) {
                    num duration = 0.2;
                    if (duration > 0) {
                        tracks.forEach((track) {
                            track.scrubAudio(playhead, duration, context!.destination!);
                        });
                    }
                }
            */
        });

        this.root.querySelector('#daw')?.addEventListener('pointerdown', e => {
            this.classList.remove('editing');
            document.querySelectorAll('tunepad-cell').forEach(cell => {
                cell.classList.remove('popup');
            });
        });

        this.root.querySelector('.add-track-button')?.addEventListener('click', e => {
            showHideTracksDialog(this.root.querySelectorAll('track-controls'));
        });

        this.root.querySelector('.right-column')?.addEventListener('scroll', () => {
            const track = this.root.querySelector('track-body:nth-child(1 of track-body)');
            window.requestAnimationFrame(() => {
                const bcr = track?.getBoundingClientRect();
                if (bcr) {
                    ruler.scrollX = bcr.left;
                }
            });
        }, { passive: true });
    }


    disconnectedCallback() {
        this.observer.disconnect();
    }

    attributeChangedCallback(name : string, oldValue : string, newValue : string) {
        if (oldValue === newValue) return;
        if (name === 'zoom') {
            this.zoomFactor = (toNum(newValue, 0.5));
        }
    }


    private updateTrack(cell : Node) {
        const name = cell.nodeName.toLowerCase();
        if (name === 'tunepad-cell' || name === 'tunepad-sample') {
            //console.log('updated', cell);
        }
    }

    private removeTrack(cell : Node) {
        const name = cell.nodeName.toLowerCase();
        if (name === 'tunepad-cell' || name === 'tunepad-sample') {
            cell.removeEventListener('recompile', this.recompileEvent);
            const controls = this.root.querySelector(`track-controls[uuid="${(cell as HTMLElement).getAttribute('uuid')}"]`);
            const body = this.root.querySelector(`track-body[uuid="${(cell as HTMLElement).getAttribute('uuid')}"]`);
            controls?.remove();
            body?.remove();
        }
    }

    private addTrack(cell : Node) {
        const name = cell.nodeName.toLowerCase();
        if (name === 'tunepad-cell' || name === 'tunepad-sample') {
            const controls = document.createElement('track-controls') as TrackControls;
            controls.workspace = this;
            controls.cell = cell as unknown as TunePadCell;
            controls.setAttribute('uuid', `${(cell as HTMLElement).getAttribute('uuid')}`);

            const body = document.createElement('track-body') as TrackBody;
            body.controls = controls;
            body.setAttribute('uuid', `${(cell as HTMLElement).getAttribute('uuid')}`);
            controls.clips = body;

            this.root.querySelector('#track-controls-container')?.append(controls);
            this.root.querySelector('#track-body-container')?.append(body);

            cell.addEventListener('recompile', this.recompileEvent);

            controls.addEventListener('update', e => {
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
        const scount = this.root.querySelectorAll('track-controls[solo="true"]').length;
        this.root.querySelectorAll('track-controls').forEach(t => {
            const track = t as TrackControls;
            track.soloMute = (scount > 0 && !track.solo);
        });
    }

    private soloTrack() {
        this.root.querySelectorAll('track-controls').forEach(t => {
            const track = t as TrackControls;
            track.soloMute = !track.solo;
        }); 
    }

    private reorderTracks() {
        const tracks = this.root.querySelectorAll('track-controls');
        for (let i = 0; i < tracks.length; i++) {
            const track = tracks[i] as TrackControls;
            track.zIndex = 10 + tracks.length - i;
        }
        (this.root.querySelector('.playline') as HTMLElement).style.zIndex = `${11 + tracks.length}`;
    }

    private zoom() {
        var z = this.root.querySelector('#zoom-level') as HTMLInputElement;
        this.zoomFactor = toNum(z.value, 5) / 10;
        (this.root.querySelector('track-ruler') as TrackRuler).onZoom();
        const tracks = this.root.querySelectorAll('track-body').forEach(t => {
            (t as TrackBody).onZoom();
        });
        this.emitUpdate('zoom');
    }


    moveTrackUp(controls : TrackControls) {
        let container = this.root.querySelector('#track-controls-container') as HTMLElement;
        let prev = null;
        for (let i = 0; i < container.children.length; i++) {
            const target = container.children[i] as TrackControls;
            if (target !== controls && target.visible) {
                prev = target;
            } else if (target === controls) {
                if (prev) container.insertBefore(controls, prev);
                break;
            }
        }

        container = this.root.querySelector('#track-body-container') as HTMLElement;
        prev = null;
        for (let i = 0; i < container.children.length; i++) {
            const target = container.children[i] as TrackBody;
            if (target !== controls.clips && target.visible) {
                prev = target;
            } else if (target === controls.clips) {
                if (prev) container.insertBefore(controls.clips, prev);
                return;
            }
        }
    }

    moveTrackDown(controls : TrackControls) {
        let container = this.root.querySelector('#track-controls-container') as HTMLElement;
        let next = null;
        for (let i = container.children.length - 1; i >= 0; i--) {
            const target = container.children[i] as TrackControls;
            if (target !== controls && target.visible) {
                next = target;
            } else if (target === controls) {
                if (next) next.after(controls);
                break;
            }
        }
        container = this.root.querySelector('#track-body-container') as HTMLElement;
        next = null;
        for (let i = container.children.length - 1; i >= 0; i--) {
            const target = container.children[i] as TrackBody;
            if (target !== controls.clips && target.visible) {
                next = target;
            } else if (target === controls.clips) {
                if (next) next.after(controls.clips);
                return;
            }
        }
    }


    private emitUpdate(action : string, value : any = null) {
        this.dispatchEvent(new CustomEvent("update", {
            bubbles: false,
            composed: true,
            detail: { action, value }
        }));
    }

    /**
     * For track recording when a track is being dragged or dropped
     */
    public findInsertPoint(track : HTMLElement, selector : string) : HTMLElement | null {
        const b = track.getBoundingClientRect();
        if (b) {
            const y = b.top + b.height * 0.75;
            const tracks = this.root.querySelectorAll(selector);
            for (const t of tracks) {
                const bcr = t.getBoundingClientRect();
                if (t !== track && bcr.height > 0) {
                    const y0 = bcr.top + 5;
                    const y1 = bcr.top + bcr.height - 5;
                    if (y > y0 && y < y1) return t as HTMLElement;
                }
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

    private attribToNum(attrib : string, defValue : number) {
        if (this.hasAttribute(attrib)) {
            return toNum(this.getAttribute(attrib), defValue);
        } else {
            return defValue;
        }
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