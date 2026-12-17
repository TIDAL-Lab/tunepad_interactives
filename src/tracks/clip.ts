/*
 * TunePad Tracks interface
 */
import html from './clip.module.html';
import styles from './clip.module.css' with {type: 'css'};
import cssDefs from './definitions.module.css' with { type: 'css'};

import { TrackBody } from './track';
import { TrackMenuStyles } from './menu';
import { toNum } from './workspace';
import { showMessageDialog } from './dialogs';

/**
 * TrackClip
 */
export class TrackClip extends HTMLElement {

    static observedAttributes = [ "start", "end", "trim", "view" ];

    static readonly ELEMENT = "track-clip";

    /** all of the HTML elements for the clip are contained within a shadow DOM */
    root: ShadowRoot;

    /** visualizes the waveform or piano roll */
    canvas: HTMLCanvasElement;

    /** track that contains this clip */
    parent! : TrackBody;  // gets set by the parent track when the clip is created

    /** STATE: start time of this clip in beats */
    get start(): number { return this.attribToNum('start', 0); }
    set start(s) { this.setAttribute('start', `${s}`); }

    /** STATE: end time of the clip in beats */
    get end(): number { return this.attribToNum('end', this.parent.duration); }
    set end(e) { this.setAttribute('end', `${e}`); }

    /** STATE: left trim of the audio (how many beats to skip at the beginning of the loop) */
    get trim(): number { return this.attribToNum('trim', 0); }
    set trim(t) { this.setAttribute('trim', `${t}`); }

    /** STATE: draw waveform or midi or both */
    get view(): string { return this.attribToStr('view', 'waveform'); }
    get drawWaveform(): boolean { return this.view === 'waveform'; }
    get drawMIDI(): boolean { return this.view === 'midi'; }

    /** current zoom level */
    get pixelsPerBeat(): number { return this.parent.pixelsPerBeat; }

    /** how many beats in a given measure */
    get beatsPerMeasure(): number { return this.parent.beatsPerMeasure; }

    /** maximum beats allowed on timeline */
    get maxBeats(): number { return this.parent.maxBeats; }

    /** duration of one looped segment in beats (aligns with nearest measure) */
    get beats(): number { return this.parent.duration; }

    /** length of this clip in beats (has to be at least 0.25 beats) */
    get duration(): number { return Math.max(0.25, this.end - this.start); }

    /** length of this clip in bars (measures) */
    get durationMeasures(): number { return this.duration / this.beatsPerMeasure; }

    /** how many repeated bars (including partial loops) are visible? */
    get loops(): number { return Math.ceil(this.duration / this.beats) + 1; }

    /** duration of the clip as a string */
    get durationString(): string { return this.formatBeats(this.quantize(this.duration)); }

    /** start time of clip as a string */
    get startString(): string { return this.formatBeats(this.quantize(this.start)); }

    /** left trim of the clip as string */
    get trimString(): string { return this.formatBeats(this.quantize(this.trim)); }

    /** width on screen (px), clamped to the maximum width of the workspace **/
    get width(): number { return Math.min(this.maxBeats * this.pixelsPerBeat, this.pixelsPerBeat * this.duration); }

    /** clip's screen coordinates (can change based on start time and zoom level) */
    get x(): number { return this.start * this.pixelsPerBeat; }

    /** clip name (from tunepad-cell) */
    get name(): string { return this.parent.name; }

    private _loaded = false;

    /** loops of audio cued up so far (so that we can stop them on pause) */
    private _queued : Map<number, AudioBufferSourceNode> = new Map();


    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.adoptedStyleSheets.push(cssDefs, styles, TrackMenuStyles);
        this.root.innerHTML = html;
        this.canvas = this.root.querySelector('canvas') as HTMLCanvasElement;
    }


    connectedCallback() {

        if (this._loaded) return;

        let resizeL = false;
        let resizeR = false;
        let dragging = false;
        let lastX = 0;

        this.redraw();

        this.root.querySelector('track-menu')?.addEventListener('track-menu-action', e => {
            const action = (e as CustomEvent).detail.action;
            console.log(action);
            switch (action) {
                case 'copy-clip': return this.copy();
                case 'delete-clip': return this.delete();
                case 'show-midi': return this.setView('midi');
                case 'show-waveform': return this.setView('waveform');
                case 'split-clip': return this.split();
                case 'fill-left': return this.fillLeft();
                case 'fill-right': return this.fillRight();
                case 'fill-full': return this.fillFull();
            }
        });

        this.root.querySelector('track-menu-item[action="show-midi"]')?.
            setAttribute('checked', `${this.drawMIDI}`);
        this.root.querySelector('track-menu-item[action="show-waveform"]')?.
            setAttribute('checked', `${this.drawWaveform}`);

        const clip = this.root.querySelector('.daw-clip') as HTMLDivElement;
        clip.ondragstart = (event) => { return; };

        // user clicks anywhere on clip
        clip.addEventListener("pointerdown", (e) => {
            lastX = e.clientX;
            dragging = true;
            e.stopImmediatePropagation();
        });

        // user clicks on left resize control point
        this.root.querySelector('.control-point.left')?.addEventListener("pointerdown", e => {
            resizeL = true;
            lastX = (e as PointerEvent).clientX;
            e.stopImmediatePropagation();
            this.root.querySelector('.left-trim-info')?.classList.add('visible');
        }, true);

        // user clicks on right resize control point
        this.root.querySelector('.control-point.right')?.addEventListener("pointerdown", e => {
            resizeR = true;
            lastX = (e as PointerEvent).clientX;
            e.stopImmediatePropagation();
            this.root.querySelector('.right-trim-info')?.classList.add('visible');
        }, true);

        // user drags
        document.querySelector("body")?.addEventListener("pointermove", e => {
            // prevent scroll on iOS
            e.preventDefault();
            (e.target as HTMLElement).style.touchAction = "none";

            if (dragging || resizeL || resizeR) {
                let deltaX = ((e as PointerEvent).clientX - lastX) / this.pixelsPerBeat;
    
                if (dragging) {
                    this.root.querySelector('.position-info')?.classList.add('visible');
                    let limL = this.parent.getLeftStop(this);
                    let limR = this.parent.getRightStop(this);
                    if (deltaX < 0) {
                        deltaX = Math.max(limL, this.start + deltaX) - this.start;
                    } else {
                        deltaX = Math.min(limR, this.end + deltaX) - this.end;
                    }
                    this.start += deltaX;
                    this.end += deltaX;
                } else if (resizeL) {
                    let lim = this.parent.getLeftStop(this);
                    this.start = Math.max(lim, Math.min(this.start + deltaX, this.end - 0.25));
                    this.trim += deltaX;
                    if (this.beats > 0) {
                        while (this.trim < 0) this.trim += this.beats;
                        while (this.trim > this.beats) this.trim -= this.beats;
                    }
                } else if (resizeR) {
                    let lim = this.parent.getRightStop(this);
                    this.end = Math.min(lim, Math.max(this.end + deltaX, this.start + 0.25));
                }
                lastX = e.clientX;
                this.redraw();
            }
        }, true);

        // user releases mouse
        document.querySelector("body")?.addEventListener("pointerup", e => {
            (e.target as HTMLElement).style.removeProperty("touch-action");

            if (dragging || resizeL || resizeR) {
                this.parent.onClipUpdate(this);
                this.trim = this.quantize(this.trim);
                this.start = this.quantize(this.start);
                this.end = this.quantize(this.end);
                this.redraw();
            }
            dragging = false;
            resizeL = false;
            resizeR = false;

            this.root.querySelector('.position-info')?.classList.remove('visible');
            this.root.querySelector('.left-trim-info')?.classList.remove('visible');
            this.root.querySelector('.right-trim-info')?.classList.remove('visible');
        }, true);

        this._loaded = true;
    }

    disconnectedCallback() { }

    attributeChangedCallback(name: string, oldValue: string, newValue: string) {
        if (newValue === oldValue) {
            return;
        } else {
            this.redraw();
        }
    }

    pause() {
        for (const a of this._queued.values()) { a.stop(); }
    }

    /** old animate function */
    cueAudio(dest : AudioNode) {
        const P = this.parent.playhead;

        // play each repeated loop with a separate buffer source node
        if (this.parent.isLoaded && P >= this.start - 0.5 && P < this.end) {
            let A = this.start; // start of loop in beats
            let B = Math.min(this.end, this.start + this.beats - this.trim); // end of loop in beats
            let T = this.trim; // left trim amount
            let loop = 0;
            let delay = 0, offset = 0, duration = 0;

            // check each loop
            while (A < this.end) {
                // cue this loop a half-beat in the future
                if (P < A && P > A - 0.5 && !this._queued.has(loop)) {
                    delay = (A - P);
                    offset = T;
                    duration = (B - A);
                    this._scheduleLoop(loop, delay, offset, duration, dest);
                    break;
                } else if (P >= A && P < B && !this._queued.has(loop)) {
                    delay = 0;
                    offset = (P - A + T);
                    duration = (B - P);
                    this._scheduleLoop(loop, delay, offset, duration, dest);
                    break;
                } else {
                    A = B;
                    B = Math.min(this.end, B + this.beats);
                    T = 0;
                    loop++;
                }
            }
        }
    }

    _scheduleLoop(loop : number, delay : number, offset : number, duration : number, dest : AudioNode) {
        let now = dest.context!.currentTime!;
        delay *= 60 / this.parent.bpm;
        offset *= 60 / this.parent.bpm;
        duration *= 60 / this.parent.bpm;

        const buffer = this.parent.buffer?.toAudioBuffer();
        if (buffer) {
            const absn = new AudioBufferSourceNode(dest.context!);
            absn.connect(dest);
            absn.buffer = buffer;
            absn.start(now + delay, offset, duration);
            absn.addEventListener('ended', e => {
                absn.disconnect();
                this._queued.delete(loop);
            });
            this._queued.set(loop, absn);
        }
    }


    scrubAudio(start : number, duration : number, dest : AudioNode) {
        if (this.parent.isLoaded && start >= this.start && start < this.end) {
            let s = (start - this.start + this.trim) % this.beats;
            const now = dest.context!.currentTime!;
            s *= 60 / this.parent.bpm;
            const b = this.parent.buffer?.toAudioBuffer();
            if (b && !this._scrubber) {
                const gain = new GainNode(dest.context!);
                gain.connect(dest);
                gain.gain?.setValueAtTime(0, now);
                gain.gain?.linearRampToValueAtTime(0.5, now + duration / 2);
                gain.gain?.linearRampToValueAtTime(0, now + duration);

                this._scrubber = new AudioBufferSourceNode(dest.context!);
                this._scrubber.connect(gain);
                this._scrubber.buffer = b;
                this._scrubber.start(0, s, duration);
                this._scrubber.addEventListener('ended', e => {
                    this._scrubber?.disconnect();
                    gain.disconnect();
                    this._scrubber = undefined;
               });
            }
        }
    }

    private _scrubber? : AudioBufferSourceNode;



    private setName(name: string) {
        this.setHTML(name, '.clip-name');
    }

    private setHTML(value: string, selector: string) {
        const el = this.root.querySelector(selector);
        if (el) el.innerHTML = value;
    }

    private setView(v: string) {
        if (v !== this.view) {
            this.setAttribute('view', v);
            this.parent.onClipUpdate(this);
        }
    }

    redraw() {
        const clip = this.root.querySelector('.daw-clip') as HTMLDivElement;
        clip.style.left = `${this.x}px`;
        clip.style.width = `${this.width}px`;
        clip.setAttribute('color', this.parent.color);
        this.setHTML(`start: ${this.startString} beats`, '.position-info');
        this.setHTML(`trim: ${this.trimString} beats`, '.left-trim-info');
        this.setHTML(`${this.durationString} beats`, '.right-trim-info');
        this.setName(this.name);
        const bcr = this.root.querySelector('.daw-clip')?.getBoundingClientRect();
        if (!bcr) return;
        
        const ctx = this.canvas.getContext('2d')!;

        // mark the clip as narrow if needed
        clip.classList.toggle('narrow', bcr.width < 35);

        const w = Math.round(this.width) - 4;
        const h = Math.round(bcr.height);

        this.canvas.width = w;
        this.canvas.height = h;
        ctx.clearRect(0, 0, w, h);

        if (this.drawWaveform) {
            ctx.strokeStyle = '#0008';
            ctx.beginPath();
            ctx.moveTo(0, h/2);
            ctx.lineTo(w, h/2);
            ctx.stroke();
        }

        // draw the waveform or trace
        let startX = this.pixelsPerBeat * this.trim * -1;
        ctx.fillStyle = '#0007'; //'#fffc';
        for (let loop = 0; loop < this.loops; loop++) {
            if (this.drawWaveform) {
                this.parent.waveform?.draw(ctx, startX, h / 2, this.parent.pixelsPerSec, h * 0.8);
            }
            if (this.drawMIDI) {
                this.parent.trace?.draw(ctx, startX, 0, this.pixelsPerBeat, h);
            }
            startX += this.beats * this.pixelsPerBeat;
        }

        // draw vertical bars for each measure and a horizontal midline
        for (let bar = 0; bar <= this.durationMeasures + 1; bar++) {
            ctx.beginPath();
            const x = Math.round((bar * this.beatsPerMeasure - this.trim) * this.pixelsPerBeat) - 1.5;
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.canvas.height!);
            const loop = bar * this.beatsPerMeasure % this.beats === 0;
            ctx.strokeStyle = loop? '#000' : '#0008';
            ctx.stroke();
        }
    }


    private split() {
        const ph = this.quantize(this.parent.playhead);
        if (ph >= this.start + 0.25 && ph <= this.end - 0.25) {
            const copy = this.parent.copyClip(this);
            copy.start = ph;
            copy.trim = ((ph - this.start) % this.beats) + this.trim;
            this.end = ph;
            this.parent.onClipUpdate(this);
        } else {
            showMessageDialog('Playhead not in range.');
        }
    }

    private copy() {
        const dup = this.parent.copyClip(this);
        dup.start += 1;
        dup.end += 1;
        this.parent.onClipUpdate(this);
    }

    private delete() {
        this.remove();
        this.parent.onClipUpdate(this);
    }

    private fillLeft() {
        this.trim = 0;
        this.start = this.parent.getLeftStop(this);
        this.redraw();
        this.parent.onClipUpdate(this);
    }

    private fillRight() {
        this.end = this.parent.getRightStop(this);
        this.redraw();
        this.parent.onClipUpdate(this);
    }

    private fillFull() {
        this.start = this.parent.getLeftStop(this);
        this.end = this.parent.getRightStop(this);
        this.redraw();
        this.parent.onClipUpdate(this);
    }


    private formatBeats(n: number): string {
        const s = this.quantize(n).toFixed(2);
        if (s.endsWith('.00')) {
            return s.substring(0, s.length - 3);
        } else if (s.endsWith('0')) {
            return s.substring(0, s.length - 1);
        } else {
            return s;
        }
    }

    /** quantize to nearest 16th beat */
    private quantize(beats: number): number {
        return Math.round(beats * 16) / 16;
    }


    private attribToNum(attrib : string, defValue : number) {
        if (this.hasAttribute(attrib)) {
            return toNum(this.getAttribute(attrib), defValue);
        } else {
            return defValue;
        }
    }

    private attribToStr(attrib : string, defValue : string) : string {
        return this.hasAttribute(attrib) ? `${this.getAttribute(attrib)}` : defValue;
    }
}
