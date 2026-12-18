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
import { TrackRuler } from './ruler';
import { showTracksDialog } from './dialogs';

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
    audio : TunePadAudio;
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
 * Clock subscribers receive events when clock properties change.
 */
interface ClockSubscriber {
    onPlayStart?() : void;
    onAllPause?() : void;
    onClockReset() : void;
    onClockTimeChange() : void;
    onTempoChange() : void;
    onKeyChange() : void;
    onTimeSignatureChange() : void;
}


abstract class TunePadAudio {

    abstract get bpm() : number;
    abstract get bars() : number;
    abstract get meter() : string;
    abstract get beatsPerMeasure() : number;
    abstract get beatValue() : number;

    /// current time of the audio context
    get contextTime() { return this.context.currentTime; }

    /// elapsed time in seconds since we last called play
    abstract get time() : number;

    /// elapsed time as hh:mm:ss string
    abstract get timeString() : string;

    /// elapsed time in beats
    abstract get beats() : number;

    /// underlying implementation uses the audio context timer
    abstract context : AudioContext;

    /// is the clock paused?
    abstract get isPaused() : boolean;

    abstract addSubscriber(subscriber : ClockSubscriber) : void;
    abstract removeSubscriber(subscriber : ClockSubscriber) : void;
    abstract isPlaying(subscriber : ClockSubscriber) : boolean;
    abstract play(subscriber : ClockSubscriber) : void;
    abstract pause(subscriber : ClockSubscriber) : void;
    abstract stopAll() : void;
    abstract setTime(elapsedBeats : number) : void;
}




/**
 * <track-workspace></track-workspace>
 */
export class TrackWorkspace extends HTMLElement implements ClockSubscriber {

    static readonly ELEMENT = "track-workspace";

    static observedAttributes = [ "zoom", "hidden" ];

    private root : ShadowRoot;
    private observer : MutationObserver;
    private project : TunePadProject;
    private ruler : TrackRuler;


    get playhead(): number { return this.audio.beats; }
    set playhead(p : number) { this.audio.setTime(Math.max(0.0, Math.min(p, this.maxBeats))); }

    get audio() : TunePadAudio { return this.project.audio; }

    get isPlaying(): boolean { return this.audio.isPlaying(this); }

    get isVisible(): boolean { return !this.isHidden; }

    get isHidden(): boolean { return this.getAttribute('hidden') === 'true'; }

    get context(): AudioContext | undefined { return this.audio.context; }

    get contextTime(): number { return this.audio.contextTime; }

    get readonly(): boolean { return this.project.readonly; }

    get pixelsPerBeat(): number { return Math.round(8 + this.zoomFactor * 100); }

    get pixelsPerBar(): number { return this.pixelsPerBeat * this.beatsPerMeasure; }

    get bpm(): number { return this.project.bpm; }

    get beatsPerMeasure(): number { return this.project.beatsPerMeasure; }

    get bars(): number { return this.audio.bars; }
    
    get maxBeats(): number { return this.bars * this.beatsPerMeasure; }

    get pixelWidth() : number { return this.maxBeats * this.pixelsPerBeat; }

    get tracks() { return this.root.querySelectorAll('track-body'); }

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
        this.ruler = this.root.querySelector('track-ruler') as TrackRuler;
        this.audio.addSubscriber(this);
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


    connectedCallback() {
        const project = this.root.host.parentElement as HTMLElement;
        this.observer.observe(project, { childList: true, subtree: true, attributes: true });

        const zslider = this.root.querySelector('#zoom-level') as HTMLInputElement;
        zslider.addEventListener('input', e => { this.zoom(); });

        this.ruler.addEventListener('move', e => {
            this.pause();
            this.playhead = (e as CustomEvent).detail.value;
        });

        this.ruler.addEventListener('scrub', e => {
            const delta = (e as CustomEvent).detail.value;
            this.playhead = Math.max(0, this.playhead + delta);
            this.pause();
            if (this.context) {
                const duration = 0.2;
                if (duration > 0) {
                    this.tracks.forEach((track) => {
                        (track as TrackBody).scrubAudio(this.playhead, duration, this.context!.destination);
                    });
                }
            }
        });

        this.root.querySelector('#daw')?.addEventListener('pointerdown', e => {
            this.classList.remove('editing');
            document.querySelectorAll('tunepad-cell').forEach(cell => {
                cell.classList.remove('popup');
            });
        });

        this.root.querySelector('#add-track-button')?.addEventListener('click', e => {
            showTracksDialog(this.root.querySelectorAll('track-controls'));
        });

        this.root.querySelector('.right-column')?.addEventListener('scroll', () => {
            const tracks = this.root.querySelector('#track-body-container');
            window.requestAnimationFrame(() => {
                const bcr = tracks?.getBoundingClientRect();
                if (bcr) this.ruler.scrollX = bcr.left;
            });
        }, { passive: true });

        const projectMenu = document.querySelector('tunepad-project-menu');
        projectMenu?.addEventListener('action', this.#menuEvents);
    }


    disconnectedCallback() {
        this.observer.disconnect();
        const projectMenu = document.querySelector('tunepad-project-menu');
        projectMenu?.removeEventListener('action', this.#menuEvents);
        this.audio.removeSubscriber(this);
    }


    attributeChangedCallback(name : string, oldValue : string, newValue : string) {
        if (oldValue === newValue) return;
        if (name === 'zoom') {
            this.zoomFactor = (toNum(newValue, 0.5));
        } else if (name === 'hidden') {
            if (this.isVisible) {
                this.tracks.forEach(t => (t as TrackBody).reload());
            }
        }
    }


    private play() {
        if (!this.isPlaying && this.isVisible && this.context) {
            this.audio.play(this);
            this.tracks.forEach(t => (t as TrackBody).play(this.context!.destination));
            window.requestAnimationFrame(this.cueAudio);
        }
    }

    private pause() {
        if (this.isPlaying) {
            this.audio.pause(this);
            this.tracks.forEach(t => (t as TrackBody).pause());
        }
    }

    private stop() {
        this.pause();
        this.ruler.reposition();
        this.root.querySelector('.right-column')?.scrollTo(0, 0);
    }

    private cueAudio = (t : number) => {
        if (this.isPlaying && this.context) {
            this.ruler.reposition();
            this.autoscroll();
            this.tracks.forEach(t => (t as TrackBody).cueAudio(this.context!.destination!));
            window.requestAnimationFrame(this.cueAudio);
            if (this.playhead >= this.maxBeats) {
                this.pause();
                this.playhead = this.maxBeats;
            }
        }
    }

    #menuEvents = (e : Event) => {
        if (this.isVisible) {
            const { action } = (e as CustomEvent).detail;
            if (action === 'play') {
                e.stopImmediatePropagation(); // important! prevent cells from playing as they usually would
                this.play();
            }
            else if (action === 'pause') {
                this.pause();
            }
            else if (action === 'stop') {
                this.stop();
                //this.audio.stopAll();
            }
        }
    };

    private autoscroll() {
        const container = this.root.querySelector('.right-column') as HTMLDivElement;
        const bcr = container.getBoundingClientRect();
        container.scrollTo(this.playhead * this.pixelsPerBeat - bcr.width * 0.5, 0);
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


    //------------------------------------------------------------------------
    // PLAY CLOCK CALLBACKS -- ClockSubscriber Interface
    //------------------------------------------------------------------------
    onTempoChange() {
        this.stop();
        this.tracks.forEach(t => (t as TrackBody).reload());
    }
    onTimeSignatureChange() {
        this.stop();
        this.tracks.forEach(track => (track as TrackBody).resize());
        this.ruler.redraw();
    }
    onClockReset() { this.stop(); }
    onClockTimeChange() { this.ruler.reposition(); }
    onKeyChange() { }
    onBarsChange() {
        this.tracks.forEach(track => (track as TrackBody).resize());
        this.ruler.redraw();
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
            const y = b.top + b.height * 0.5;
            const tracks = this.root.querySelectorAll(selector);
            for (const t of tracks) {
                const bcr = t.getBoundingClientRect();
                if (t !== track && bcr.height > 0) {
                    const y0 = bcr.top;
                    const y1 = bcr.top + bcr.height;
                    if (y > y0 && y < y1) return t as HTMLElement;
                }
            }
        }
        return null;
    }


    private attribToNum(attrib : string, defValue : number) {
        if (this.hasAttribute(attrib)) {
            return toNum(this.getAttribute(attrib), defValue);
        } else {
            return defValue;
        }
    }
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