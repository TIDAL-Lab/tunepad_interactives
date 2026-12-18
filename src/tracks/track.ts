/*
 * TunePad
 */
import html from './track.module.html';
import styles from './track.module.css' with { type: 'css' };
import cssDefs from './definitions.module.css' with { type: 'css'};

import { TrackMenuStyles } from './menu';
import { TrackClip } from './clip';
import { TrackWorkspace, TunePadCell, GrowableAudioBuffer, WaveformData, MusicTrace, toNum } from './workspace';
import { TrackDial } from './dial';

export type TrackColor = "blue" | "red" | "green" | "yellow" | "orange" | "magenta";
export const ValidColors = [ "blue", "red", "green", "yellow", "orange", "magenta" ];


/**
 * This element sits at the far left of each track and contains the name and controls for the track.
 */
export class TrackControls extends HTMLElement {
    
    static readonly ELEMENT = "track-controls";

    static observedAttributes = [ "mute", "solo", "color" ];

    cell! : TunePadCell;   // gets set by workspace

    clips! : TrackBody;

    workspace! : TrackWorkspace;   // gets set by workspace

    private root : ShadowRoot;

    get name() : string { return this.cell.name; }

    get duration() : number { return this.cell.duration; }

    get readonly(): boolean { return this.workspace.readonly; }

    get color() : TrackColor {
        return this.hasAttribute('color') ?
            this.getAttribute('color') as TrackColor : 
            this.instrumentToColor(this.cell.instrument);
    }
    set color(c : TrackColor) { this.setAttribute('color', c); }

    get icon() : string {
        switch (this.color) {
            case "blue": return "piano";
            case "red": return "microphone";
            case "green": return "drums";
            case "yellow": return "sample";
            case "orange": return "guitar";
            case "magenta": return "bass";
            default: return "piano";
        }
    }

    set zIndex(i : number) {
        (this.root.querySelector('.track') as HTMLElement).style.zIndex = `${i}`;
        this.clips.style.zIndex = `${i}`;
    }

    /** STATE track is muted */
    get mute() : boolean { return this.attribToBool('mute'); }
    set mute(m : boolean) {
        this.setAttribute('mute', `${m}`);
        this.clips.classList.toggle('silent', this.silenced);
        this.muteNode?.gain?.setValueAtTime(this.silenced ? 0 : 1, 0);
    }

    /** STATE track is solo'd */
    get solo() : boolean { return this.attribToBool('solo'); }
    set solo(s : boolean) {
        this.setAttribute('solo', `${s}`);
        this.clips.classList.toggle('silent', this.silenced);
        this.muteNode?.gain?.setValueAtTime(this.silenced ? 0 : 1, 0);
    }

    /** track is muted because another track is solo'd */
    get soloMute() : boolean { return this.attribToBool('solo-mute'); }
    set soloMute(s : boolean) {
        this.setAttribute('solo-mute', `${s}`);
        this.clips.classList.toggle('silent', this.silenced);
        this.muteNode?.gain?.setValueAtTime(this.silenced ? 0 : 1, 0);
    }

    /** muted or solo-muted and not soloed */
    get silenced() : boolean { return (this.mute || this.soloMute) && !this.solo; }

    /** pan setting from dial */
    get pan() { return toNum(this.root.querySelector('#pan-dial')?.getAttribute('value'), 0.0); }

    /** gain setting from dial */
    get gain() {
        return this.volume / 100.0;
        //return toNum(this.root.querySelector('#vol-dial')?.getAttribute('value'), 0.8);
        //return Math.max(-100, valueTodB(v));
    }

    /** volume slider setting (0 - 100) */
    get volume() : number {
        const slider = this.root.querySelector('#volume') as HTMLInputElement;
        return toNum(slider.value, 85)
    }

    /** audio chain for this track */
    muteNode? : GainNode;
    gainNode? : GainNode;
    panNode? : StereoPannerNode;

    /** STATE hidden */
    get hidden(): boolean { return this.attribToBool('hidden') || this.workspace.isHidden; }
    get visible(): boolean { return !this.hidden; }
    set hidden(h : boolean) {
        this.setAttribute('hidden', `${h}`);
        this.clips.classList.toggle('hidden', this.hidden);
    }


    private _loaded = false; // used to prevent multiple connectedCallbacks on reordering


    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.adoptedStyleSheets.push(cssDefs, styles, TrackMenuStyles);
        this.root.innerHTML = html;
    }

    attributeChangedCallback(name : string, oldValue : string, newValue : string) {
        if (oldValue === newValue) return;
        if (name === 'color' && ValidColors.includes(newValue)) {
            this.setColor(newValue as TrackColor);
        }
        else if (['mute', 'solo'].includes(name)) {
            this.clips.classList.toggle('silent', this.silenced);
        }
    }


    async connectedCallback() {
        if (this._loaded) return;

        this.addEventListener('dragstart', this.#handleDragStart);
        await this.waitForWindowLoad();
        this._loaded = true;

        // --------- CONTEXT MENU ------------
        this.root.querySelector('track-menu')?.addEventListener('track-menu-action', e => {
            const action = (e as CustomEvent).detail.action;
            switch (action) {
                case 'add-clip':
                    this.clips.addNewClip(this.workspace.playhead);
                    break;

                case 'hide-track':
                    this.hidden = true;
                    this.emitUpdate('hide');
                    break;

                case 'move-up':
                    this.workspace.moveTrackUp(this);
                    this.emitUpdate('reorder');
                    break;

                case 'move-down':
                    this.workspace.moveTrackDown(this);
                    this.emitUpdate('reorder');
                    break;

                case 'color-red':
                case 'color-blue':
                case 'color-green':
                case 'color-orange':
                case 'color-yellow':
                case 'color-magenta':
                    this.setColor(action.substring(6));
                    this.emitUpdate('color');
                    return;

                case 'download-audio':
                    this.clips.buffer?.downloadWAV(`${this.name}.wav`);
                    break;
            }
        });


        // --------- MUTE BUTTON ------------
        this.root.querySelector('.track-mute-button')?.addEventListener('click', e => {
            if (!this.readonly) {
                if (this.solo) {
                    this.mute = true;
                    this.solo = false;
                } else {
                    this.mute = !this.mute;
                }
                this.emitUpdate(this.mute ? 'mute' : 'unmute');
            }
        });

        // --------- SOLO BUTTON ------------
        this.root.querySelector('.track-solo-button')?.addEventListener('click', e => {
            if (!this.readonly) {
                this.solo = !this.solo;
                this.emitUpdate(this.solo ? 'solo' : 'unsolo');
            }
        });

        // --------- EDIT BUTTON ------------
        this.root.querySelector('.track-edit-button')?.addEventListener('click', e => {
            this.workspace.classList.add('editing');
            (this.cell as unknown as HTMLElement).classList.add('popup');
            (this.cell as unknown as HTMLElement).removeAttribute('hidden');
            this.cell.recompile();
        });

        // --------- CELL NAME ------------
        const nameInput = this.root.querySelector('#track-name') as HTMLInputElement;
        if (this.readonly) {
            nameInput.setAttribute('readonly', 'true');
        } else {
            nameInput.addEventListener('blur', e => this.cell.setAttribute('name', nameInput.value));
            nameInput.addEventListener('keypress', (e) => {
                if (e.key === "Enter") nameInput.blur();
            });
        }

        // ----------- PAN DIAL -----------
        /*
        const panDial = this.root.querySelector('track-dial#pan-dial') as TrackDial;
        panDial.addEventListener('adjusted', e => {
            let v = (e as CustomEvent).detail.value;
            const dir = (v < 0) ? 'L' : 'R';
            v = Math.round(Math.abs(v) * 100);
            panDial.setAttribute('name', v === 0 ? 'BAL' : `${v}% ${dir}`);
            this.panNode?.pan.setValueAtTime(this.pan, 0);
        });

        panDial.addEventListener('changed', e => {
            panDial.setAttribute('name', 'PAN');
            if (!this.readonly) this.emitUpdate('pan', this.pan);
        });
        */

        // ----------- GAIN DIAL -----------
        /*
        const gainDial = this.root.querySelector('track-dial#gain-dial') as TrackDial;
        gainDial.addEventListener('adjusted', e => {
            const v = (e as CustomEvent).detail.value;
            const dB = valueTodB(v);
            const name = `${(dB < -60) ? -60 : dB.toFixed(1)} dB`;
            gainDial.setAttribute('name', `${Math.round(v * 100)}%`);
            this.gainNode?.gain.setValueAtTime(this.gain, 0.8);
            //gainDial.setAttribute('name', name);
            //this.gainNode?.gain.setValueAtTime(dBToGain(this.gain), 0);
        });

        gainDial.addEventListener('changed', e => {
            gainDial.setAttribute('name', 'VOL');
            if (!this.readonly) this.emitUpdate('gain', this.gain);
        });
        */

        // ----------- VOLUME SLIDER -----------
        this.root.querySelector('#volume')?.addEventListener('input', e => {
            const now = this.workspace.contextTime;
            this.gainNode?.gain.linearRampToValueAtTime(this.gain, now + 0.01);
        });


        // ---------- REORDER ----------
        if (!this.readonly) {
            let offY = -1;
            let dragging = false;
            const leftSpacer = document.createElement('div');
            leftSpacer.classList.add('track-spacer');

            const rightSpacer = document.createElement('div');
            rightSpacer.classList.add('track-spacer');

            // drag start
            this.root.querySelector('.track-handle')?.addEventListener("pointerdown", e => {
                const boundsP = this.parentElement?.getBoundingClientRect();
                const boundsT = this.getBoundingClientRect();
                const clientY = (e as PointerEvent).clientY;

                if (boundsP && boundsT) {
                    dragging = true;

                    // 15px for a little offset when you first click
                    const top = `${boundsT.top - boundsP.top + 8}px`;

                    this.classList.add('dragging');
                    this.style.removeProperty('z-index');
                    this.style.top = top;
                    this.parentElement?.insertBefore(leftSpacer, this);

                    this.clips.classList.add('dragging');
                    this.clips.style.removeProperty('z-index');
                    this.clips.style.top = top;
                    this.clips.parentElement?.insertBefore(rightSpacer, this.clips);

                    offY = clientY - (boundsT.top - boundsP.top);

                }
            });

            // drag move
            document.addEventListener('pointermove', e => {
                e.preventDefault();
                (e.target as HTMLElement).style.touchAction = 'none';
                if (dragging) {
                    const boundsT = this.getBoundingClientRect();
                    const boundsP = this.parentElement?.getBoundingClientRect();
                    if (boundsP && boundsT) {
                        const top = `${e.clientY - offY + 8}px`;

                        this.style.top = top;
                        this.clips.style.top = top;

                        const leftTarget = this.workspace.findInsertPoint(this, 'track-controls');
                        const rightTarget = this.workspace.findInsertPoint(this.clips, 'track-body');
                        if (leftTarget && rightTarget) {
                            this.parentElement?.insertBefore(leftSpacer, leftTarget);
                            this.clips.parentElement?.insertBefore(rightSpacer, rightTarget);
                        } else if (e.clientY > boundsP.bottom - boundsT.height / 2) {
                            this.parentElement?.append(leftSpacer);
                            this.clips.parentElement?.append(rightSpacer);
                        }
                    }
                }
            });

            // drag end
            document.addEventListener('pointerup', e => {
                (e.target as HTMLElement).style.removeProperty("touch-action");
                if (dragging) {
                    this.parentElement?.insertBefore(this, leftSpacer);
                    leftSpacer.remove();
                    this.classList.remove('dragging');
                    this.style.removeProperty('top');

                    this.clips.parentElement?.insertBefore(this.clips, rightSpacer);
                    rightSpacer.remove();
                    this.clips.classList.remove('dragging');
                    this.clips.style.removeProperty('top');

                    dragging = false;
                    this.emitUpdate('reorder');
                }
            });
        }

        // --------- CELL RECOMPILE and UPDATE ------------
        (this.cell as unknown as HTMLElement).addEventListener('recompile', this.#cellRecompileEvent);
        (this.cell as unknown as HTMLElement).addEventListener('update-cell', this.#cellUpdateEvent);
    }

    disconnectedCallback() {
        this.removeEventListener('dragstart', this.#handleDragStart);
        (this.cell as unknown as HTMLElement).removeEventListener('update-cell', this.#cellUpdateEvent);
        (this.cell as unknown as HTMLElement).removeEventListener('recompile', this.#cellRecompileEvent);
    }


    #cellUpdateEvent = (e : Event) => {
        this.setDefaultColor();
        this.setName(this.name);
        const { property } = (e as CustomEvent).detail;
        if (property === 'patch') {
            this.clips.redraw(this.clips.trace);
        } else {
            this.clips.redraw();
        }
    }


    #cellRecompileEvent = (e : Event) => {
        this.setDefaultColor();
        this.setName(this.name);
        this.clips.redraw((e as CustomEvent).detail.trace);
    }


    getDragY() : number {
        const track = this.root.querySelector('.daw-track') as HTMLElement;
        return toNum(track.style.top, track.getBoundingClientRect().top);
    }

    private setColor(c : TrackColor) {
        this.color = c;
        this.removeAttribute('default-color');
        this.root.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
        this.root.querySelectorAll('track-dial').forEach(d => d.className = c);
    }

    private setDefaultColor() {
        if (!this.hasAttribute('color')) {
            this.setAttribute('default-color', this.color);
            this.root.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
            this.root.querySelectorAll('track-dial').forEach(d => d.className = this.color);
        }
    }

    emitUpdate(action : string, value : any = null) {
        this.dispatchEvent(new CustomEvent("update", {
            bubbles: false,
            composed: true,
            detail: { action, value }
        }));
    }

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

    private instrumentToColor(instrument: string) : TrackColor {
        switch (instrument) {
            case 'bass':    return 'magenta';
            case 'guitar':  return 'orange';
            case 'drums':   return 'green';
            case 'drumkit': return 'green';
            case 'piano':   return 'blue';
            default:        return 'red';
        }
    }

    private attribToBool(attrib : string) {
        return this.getAttribute(attrib) === 'true';        
    }

    private setName(name: string) {
        const el = this.root.querySelector('#track-name');
        if (el) {
            (el as HTMLInputElement).value = name;
        }
    }

    private setHTML(value: string, selector: string) {
        const el = this.root.querySelector(selector);
        if (el) el.innerHTML = value;
    }

    #handleDragStart = (e : Event) => { e.preventDefault() };
}



/**
 * This element is the right side of the track that contains clips
 */
export class TrackBody extends HTMLElement {
    
    static readonly ELEMENT = "track-body";

    controls! : TrackControls;

    get cell(): TunePadCell { return this.controls.cell; }

    get name(): string { return this.cell.name; }

    get workspace(): TrackWorkspace { return this.controls.workspace; }

    get bpm(): number { return this.workspace.bpm; }

    get pixelsPerBeat(): number { return this.workspace.pixelsPerBeat; }

    get maxBeats(): number { return this.workspace.maxBeats; }

    /** is this track readonly? */
    get readonly(): boolean { return this.workspace.readonly; }

    get pixelsPerSec() : number { return this.pixelsPerBeat * this.cell.beatsPerSec; }

    get duration() : number { return this.cell.duration; }

    get durationMeasures() : number { return this.cell.durationMeasures; }

    get beatsPerMeasure() : number { return this.cell.beatsPerMeasure; }

    get color() : TrackColor { return this.controls.color; }

    get playhead() : number { return this.workspace.playhead; }

    get isLoaded() : boolean { return this.buffer !== undefined; }

    /** audio buffer for playback */
    buffer? : GrowableAudioBuffer;

    /** waveform data for visualization */
    waveform? : WaveformData;

    /** music trace data for visualization */
    trace? : MusicTrace;

    /** muted or solo-muted and not soloed */
    get silenced() : boolean { return this.controls.silenced; }

    /** STATE hidden */
    get hidden(): boolean { return this.controls.hidden; }
    get visible(): boolean { return this.controls.visible; }

    get muteNode() : GainNode | undefined { return this.controls.muteNode; }
    get gainNode() : GainNode | undefined { return this.controls.gainNode; }
    get panNode() : StereoPannerNode | undefined { return this.controls.panNode; }

    get gain(): number { return this.controls.gain; }
    get pan(): number { return this.controls.pan; }


    private _loaded = false; // used to prevent multiple connectedCallbacks on reordering


    constructor() {
        super();
    }


    async connectedCallback() {
        if (this._loaded) return;
        this.showLoader('Loading...');
        await this.waitForWindowLoad();
        this._loaded = true;

        this.style.width = `${this.workspace.pixelWidth}px`;


        // --------- DEFAULT CLIP ------------
        // FIXME
        // create a default track-clip: eventually only do this once when the cell is created?
        (this.cell as unknown as HTMLElement).addEventListener('recompile', e => {
            this.hideLoader();
            this.addNewClip();
        }, { once: true });
    }

    disconnectedCallback() { }
    attributeChangedCallback(name : string, oldValue : string, newValue : string) { }


    resize() {
        this.style.width = `${this.workspace.pixelWidth}px`;
    }

    async reload() {
        this.showLoader('Loading...');
        this.buffer = await this.cell.generateAudio((perc : number) => { });
        this.waveform = this.buffer.toWaveform();
        this.hideLoader();
        this.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
    }


    play(dest : AudioNode) {
        if (this.hidden) return;
        this.controls.muteNode = new GainNode(dest.context!);
        this.controls.gainNode = new GainNode(dest.context!);
        this.controls.panNode = new StereoPannerNode(dest.context!);

        this.muteNode?.gain?.setValueAtTime(this.silenced ? 0 : 1, 0);
        this.gainNode?.gain?.setValueAtTime(this.gain, 0);
        this.panNode?.pan?.setValueAtTime(this.pan, 0);

        this.panNode?.connect(this.gainNode!);
        this.gainNode?.connect(this.muteNode!);
        this.muteNode?.connect(dest);
        this.querySelectorAll('track-clip').forEach(c => (c as TrackClip).cueAudio(this.panNode!));
    }

    pause() {
        this.gainNode?.disconnect();
        this.muteNode?.disconnect();
        this.panNode?.disconnect();
        this.querySelectorAll('track-clip').forEach(c => (c as TrackClip).pause());
    }

    cueAudio(dest : AudioNode) {
        if (!this.hidden && this.panNode) {
            this.querySelectorAll('track-clip').forEach(c => (c as TrackClip).cueAudio(this.panNode!));
        }
    }

    scrubAudio(start : number, duration : number, dest : AudioNode) {
        if (!this.silenced && !this.hidden) {
            this.querySelectorAll('track-clip').forEach(c => {
                (c as TrackClip).scrubAudio(start, duration, dest);
            });
        }
    }

    async redraw(trace : MusicTrace | null = null) {
        if (trace) this.trace = trace;

        if (this.visible) {
            if (trace) {
                this.buffer = await this.cell.generateAudio((perc : number) => { });
                this.waveform = this.buffer.toWaveform();
            }
            this.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
        }
    }

    getLeftStop(clip : TrackClip) { 
        let lim = 0;
        const clips = this.querySelectorAll('track-clip');
        for (const c of clips) {
            if (c !== clip && (c as TrackClip).end <= clip.start) {
                lim = Math.max(lim, (c as TrackClip).end);
            }
        }
        return lim;
    }

    getRightStop(clip : TrackClip) {
        let lim = this.maxBeats;
        const clips = this.querySelectorAll('track-clip');
        for (const c of clips) {
            if (c !== clip && (c as TrackClip).start >= clip.end) {
                lim = Math.min(lim, (c as TrackClip).start);
            }
        }
        return lim;
    }

    addNewClip(start : number = 0) : TrackClip {
        const clip = document.createElement('track-clip') as TrackClip;
        clip.parent = this;
        clip.start = start;
        clip.end = start + this.cell.duration;
        this.append(clip);
        return clip;
    }

    copyClip(clip : TrackClip) : TrackClip {
        const copy = this.addNewClip();
        copy.start = clip.start;
        copy.end = clip.end;
        return copy;
    }

    onZoom() {
        if (!this.hidden) {
            this.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
        }
        this.style.width = `${this.workspace.pixelWidth}px`;
    }

    onClipUpdate(clip : TrackClip) {
        if (!this.readonly) this.controls.emitUpdate('clip');
    }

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

    private showLoader(message : string) {
        this.classList.add('loading');
    }

    private hideLoader() {
        this.classList.remove('loading');
    }
}


function dBToGain(dB : number) { return clamp(Math.pow(10, dB / 20), 0.0, 3.5); }
function gainTodB(gain : number) { return 20 * Math.log(gain) / Math.LN10; }
function dBToValue(dB : number) { return Math.pow(10, dB / 40) / 1.78; }
function gainToValue(gain : number) { return dBToValue(gainTodB(gain)); }
function valueTodB(value : number) { return 40 * Math.log(1.78 * value) / Math.LN10; }
function valueToGain(value : number) { return dBToGain(valueTodB(value)); }

function clamp(v : number, minV : number, maxV : number) {
    return Math.max(minV, Math.min(maxV, v));
}


/*

class DAWTrack {


  /// was audio successfully generated from compiled code?
  bool _loaded = false;
  bool get isLoaded => _loaded;


  DAWTrack(this.gadget, this.workspace, Map data) {
    this.order = toInt(data['order'], 0);
    this.name = toStr(data['name'], gadget.name);
    this.color = toStr(data['color'], instrumentToColor(gadget.instrument));
    this.hidden = toBool(data['hidden'], false);
    this.pan = toNum(gadget.idata['pan'], 0);
    this.gain = gainTodB(toNum(gadget.idata['gain'], 1.0));
    this.mute = toBool(data['mute'], false);
    this.solo = toBool(data['solo'], false);
    this.soloMute = toBool(data['solo-mute'], false);
    if (data['clips'] is List && data['clips'].isNotEmpty) {
      for (var cd in data['clips']) {
        if (cd is Map) clips.add(DAWClip(this, cd));
      }
    } else {
      clips.add(DAWClip(this, {}));
    }
    clips.forEach((clip) {
      clip.redraw();
    });

    _init();
  }

  void updateFromJSON(Map data) {
    this.order = toInt(data['order'], 0);
    this.name = toStr(data['name'], this.name);
    this.color = toStr(data['color'], this.color);
    this.hidden = toBool(data['hidden'], this.hidden);
    this.pan = toNum(gadget.idata['pan'], this.pan);
    this.mute = toBool(data['mute'], this.mute);
    this.solo = toBool(data['solo'], this.solo);
    this.soloMute = toBool(data['solo-mute'], this.soloMute);

    this.clips.clear();
    if (data['clips'] is List && data['clips'].isNotEmpty) {
      for (var cd in data['clips']) {
        if (cd is Map) clips.add(DAWClip(this, cd));
      }
    } else {
      clips.add(DAWClip(this, {}));
    }

    redraw();
  }


  void exportAudio(AudioNode dest) {
    if (hidden) return;
    muteNode = GainNode(dest.context!);
    gainNode = GainNode(dest.context!);
    panNode = StereoPannerNode(dest.context!);

    muteNode?.gain?.setValueAtTime(silenced ? 0 : 1, 0);
    gainNode?.gain?.setValueAtTime(dBToGain(gain) * 0.85, 0);
    panNode?.pan?.setValueAtTime(pan, 0);

    panNode?.connectNode(gainNode!);
    gainNode?.connectNode(muteNode!);
    muteNode?.connectNode(dest);
    clips.forEach((c) {
      c.exportAudio(panNode!);
    });
  }


  void onGadgetUpdate(Gadget updated) {
    this.name = toStr(updated.name, name);
    this.color = toStr(instrumentToColor(updated.instrument), color);
    this.pan = toNum(gadget.idata['pan'], 0);
    this.gain = gainTodB(toNum(gadget.idata['gain'], 1.0));
    panNode?.pan?.setValueAtTime(pan, 0);
    gainNode?.gain?.setValueAtTime(dBToGain(gain), 0);
    bool codeChange = gadget.idata['python'] != updated.idata['python'];
    bool voiceChange = gadget.patchId != updated.patchId;
    this.gadget = updated;
    if (codeChange || voiceChange) _loadAudio(voiceChange);
  }


  Map toJSON() {
    List c = [];
    clips.forEach((clip) {
      c.add(clip.toJSON());
    });
    return {
      'id': id,
      'gadget_id': gadget.id,
      'order': order,
      'name': name,
      'hidden': hidden,
      'pan': pan,
      'gain': gain,
      'color': color,
      'mute': mute,
      'solo': solo,
      'solo-mute': soloMute,
      'clips': c
    };
  }


*/