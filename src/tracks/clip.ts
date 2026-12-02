/*
 * TunePad Tracks interface
 */
import html from './clip.module.html';
import styles from './clip.module.css' with {type: 'css'};
import cssDefs from './definitions.module.css' with { type: 'css'};

import { Track, WaveformData} from './track';
import { TrackMenuStyles } from './menu';
import { toNum } from './workspace';
import { showMessageDialog } from './dialogs';

/**
 * TODO:
 *   * deal with readonly!
 *   * loading indicator
 *   * track loading effect
 *   * generate events from internal user changes
 *   * draw waveform and midi
 */
export class TrackClip extends HTMLElement {

    static observedAttributes = [ "start", "end", "trim", "view" ];

    static readonly ELEMENT = "track-clip";

    /** all of the HTML elements for the clip are contained within a shadow DOM */
    root: ShadowRoot;

    /** track that contains this clip */
    parent! : Track;  // gets set by the parent track when the clip is created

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

    canvas: HTMLCanvasElement;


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



    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.adoptedStyleSheets.push(cssDefs, styles, TrackMenuStyles);
        this.root.innerHTML = html;
        this.canvas = this.root.querySelector('.daw-clip-data canvas') as HTMLCanvasElement;
    }


    connectedCallback() {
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
                case 'show-midi': break;
                case 'show-waveform': break;
                case 'split-clip': return this.split();
                case 'fill-left': return this.fillLeft();
                case 'fill-right': return this.fillRight();
                case 'fill-full': return this.fillFull();
                case 'download-mp3': break;
                case 'download-wav': break;
            }
        });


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
    }

    disconnectedCallback() { }

    attributeChangedCallback(name: string, oldValue: string, newValue: string) {
        if (newValue === oldValue) {
            return;
        } else {
            this.redraw();
        }
    }

    private setName(name: string) {
        this.setHTML(name, '.clip-name');
    }

    private setHTML(value: string, selector: string) {
        const el = this.root.querySelector(selector);
        if (el) el.innerHTML = value;
    }



    redraw() {
        const clip = this.root.querySelector('.daw-clip') as HTMLDivElement;
        clip.style.left = `${this.x}px`;
        clip.style.width = `${this.width}px`;
        clip.setAttribute('color', this.parent.color);
        this.setHTML(`start: ${this.startString} beats`, '.position-info');
        this.setHTML(`trim: ${this.trimString} beats`, '.left-trim-info');
        this.setHTML(`duration: ${this.durationString} beats`, '.right-trim-info');
        this.setName(this.name);
        const bcr = this.root.querySelector('.daw-clip-data')?.getBoundingClientRect();
        if (bcr) {
            const ctx = this.canvas.getContext('2d')!;

            // mark the clip as narrow if needed
            clip.classList.toggle('narrow', bcr.width < 35);

            const w = Math.round(this.width) - 4;
            const h = Math.round(bcr.height);

            this.canvas.width = w;
            this.canvas.height = h;
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = '#fffc';

            ctx.strokeStyle = '#fff8';
            ctx.beginPath();
            ctx.moveTo(0, h/2);
            ctx.lineTo(w, h/2);
            ctx.stroke();

            
            // draw vertical bars for each measure and a horizontal midline
            for (let bar = 0; bar <= this.durationMeasures + 1; bar++) {
                ctx.beginPath();
                const x = Math.round((bar * this.beatsPerMeasure - this.trim) * this.pixelsPerBeat) - 1.5;
                ctx.moveTo(x, 0);
                ctx.lineTo(x, this.canvas.height!);
                const loop = bar * this.beatsPerMeasure % this.beats === 0;
                ctx.strokeStyle = loop? '#fff' : '#fff8';
                ctx.stroke();
            }

            // draw the waveform
            if (this.parent.waveform) {
                let startX = this.pixelsPerBeat * this.trim * -1;
                for (let loop = 0; loop < this.loops; loop++) {
                    this.parent.waveform.draw(ctx, startX, h / 2, this.parent.pixelsPerSec, h * 0.85);
                    startX += this.beats * this.pixelsPerBeat;
                }
            }
            (this.view === "waveform") ? this._redrawWaveform() : this._redrawMidi();
        }
    }

    private _redrawMidi() {
        /*
        int w = canvas.width!;
        int m = 6;
        int h = canvas.height!;

        // compute dynamic range
        num minNote = 127, maxNote = 0;
            for (TraceEvent evt in trace.trace) {
                if (evt.command == TraceEvent.PLAY || evt.command == TraceEvent.SOUND) {
                    minNote = min(minNote, evt.note.note);
                    maxNote = max(maxNote, evt.note.note);
                }
            }
        int range = (((maxNote - minNote) / 12).ceil() * 12).clamp(12, 36);

        int nh = ((h - m * 2) / range).ceil();

        for (int loop = 0; loop < loops; loop++) {
            for (TraceEvent evt in trace.trace) {
                if (evt.command == TraceEvent.PLAY || evt.command == TraceEvent.SOUND) {
        num beat = evt.time - trim + loop * beats;
        num nx = (beat * pixelsPerBeat).round();
                    if (nx < w) {
            num nw = (evt.note.duration * pixelsPerBeat).round();
            num ny = (h - m - (evt.note.note % range) * nh);
                        ctx.fillRect(nx, ny, nw - 1, nh - 1);
                    }
                }
            }
        }
        */
    }

    private _redrawWaveform() {
        /*
        int w = canvas.width!;
        int h = canvas.height!;

        for (int loop = 0; loop < loops; loop++) {
            num lx = (loop * beats - trim) * pixelsPerBeat;
            ctx.beginPath();
            ctx.moveTo(lx, h / 2);
            for (int i = 0; i < waveform.length; i++) {
                if (lx + i < w) {
                    ctx.lineTo(lx + i, h / 2 + waveform[i][1] * h / 2);
                }
            }
            for (int i = waveform.length - 1; i >= 0; i--) {
                if (lx + i < w) {
                    ctx.lineTo(lx + i, h / 2 + waveform[i][0] * h / 2);
                }
            }
            ctx.closePath();
            ctx.fill();
        }
        */
    }

    private split() {
        const ph = this.quantize(this.parent.playhead);
        if (ph >= this.start + 0.25 && ph <= this.end - 0.25) {
            const copy = this.parent.copyClip(this);
            copy.start = ph;
            copy.trim = ((ph - this.start) % this.beats) + this.trim;
            this.end = ph;
            this.emitUpdate('split');
        } else {
            showMessageDialog('Playhead not in range.');
        }
    }

    private copy() {
        const dup = this.parent.copyClip(this);
        dup.start += 1;
        dup.end += 1;
        this.emitUpdate('copy');
    }

    private delete() {
        this.remove();
        this.emitUpdate('delete');
    }

    private fillLeft() {
        this.trim = 0;
        this.start = this.parent.getLeftStop(this);
        this.redraw();
        this.emitUpdate('fill-left');
    }

    private fillRight() {
        this.end = this.parent.getRightStop(this);
        this.redraw();
        this.emitUpdate('fill-right');
    }

    private fillFull() {
        this.start = this.parent.getLeftStop(this);
        this.end = this.parent.getRightStop(this);
        this.redraw();
        this.emitUpdate('fill-full');
    }

    private emitUpdate(action : string, value : any = null) {
        this.dispatchEvent(new CustomEvent("update", {
            bubbles: false,
            composed: true,
            detail: { action, value }
        }));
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






/*

  /// canvas for waveforms and piano roll
  CanvasElement canvas = CanvasElement();
  CanvasRenderingContext2D get ctx =>
      (canvas.getContext('2d') as CanvasRenderingContext2D);

  /// musical trace
  Trace get trace => parent.trace;

  /// Audio buffer and waveform
  GrowableAudioBuffer get buffer => parent.buffer;
  List<List<num>> get waveform => parent.waveform;

  /// has audio been rendered yet?
  bool get isLoaded => parent.isLoaded;


  void play(AudioNode dest) {
    _cueAudio(dest);
  }

  void pause() {
    for (AudioBufferSourceNode absn in _queued.values) {
      absn.stop();
    }
  }

  void exportAudio(AudioNode dest) {
    if (isLoaded) {
      num A = start; // start of loop in beats
      num B = min(end, start + beats - trim); // end of loop in beats
      num T = trim; // left trim amount
      int loop = 0;
      num delay = 0, offset = 0, duration = 0;

      // check each loop
      while (A < end) {
        delay = A;
        offset = T;
        duration = (B - A);
        _scheduleLoop(loop, delay, offset, duration, dest);
        A = B;
        B = min(end, B + beats);
        T = 0;
        loop++;
      }
    }
  }

  void animate(AudioNode dest) {
    _cueAudio(dest);
  }

  void _cueAudio(AudioNode dest) {
    num P = workspace.playhead;

    // play each repeated loop with a separate buffer source node
    if (isLoaded && P >= start - 0.5 && P < end) {
      num A = start; // start of loop in beats
      num B = min(end, start + beats - trim); // end of loop in beats
      num T = trim; // left trim amount
      int loop = 0;
      num delay = 0, offset = 0, duration = 0;

      // check each loop
      while (A < end) {
        // cue this loop a half-beat in the future
        if (P < A && P > A - 0.5 && _queued[loop] == null) {
          delay = (A - P);
          offset = T;
          duration = (B - A);
          _scheduleLoop(loop, delay, offset, duration, dest);
          break;
        } else if (P >= A && P < B && _queued[loop] == null) {
          delay = 0;
          offset = (P - A + T);
          duration = (B - P);
          _scheduleLoop(loop, delay, offset, duration, dest);
          break;
        } else {
          A = B;
          B = min(end, B + beats);
          T = 0;
          loop++;
        }
      }
    }
  }

  void _scheduleLoop(
      int loop, num delay, num offset, num duration, AudioNode dest) {
    num now = dest.context!.currentTime!;
    delay *= 60 / workspace.bpm;
    offset *= 60 / workspace.bpm;
    duration *= 60 / workspace.bpm;

    var absn = AudioBufferSourceNode(dest.context!);
    absn.connectNode(dest);
    absn.buffer = buffer.toAudioBuffer();
    absn.start(now + delay, offset, duration);
    absn.onEnded.listen((e) {
      absn.disconnect();
      _queued.remove(loop);
    });
    _queued[loop] = absn;
  }

  void scrubAudio(num start, num duration, AudioNode dest) {
    if (isLoaded && start >= this.start && start < this.end) {
      num s = (start - this.start + trim) % beats;
      num now = dest.context!.currentTime!;
      s *= 60 / workspace.bpm;
      AudioBuffer? b = buffer.toAudioBuffer();
      if (b != null && _scrubber == null) {
        GainNode gain = GainNode(dest.context!);
        gain.connectNode(dest);
        gain.gain?.setValueAtTime(0, now);
        gain.gain?.linearRampToValueAtTime(0.5, now + duration / 2);
        gain.gain?.linearRampToValueAtTime(0, now + duration);

        _scrubber = AudioBufferSourceNode(dest.context!);
        _scrubber?.connectNode(gain);
        _scrubber?.buffer = b;
        _scrubber?.start(0, s, duration);
        _scrubber?.onEnded.listen((e) {
          _scrubber?.disconnect();
          gain.disconnect();
          _scrubber = null;
        });
      }
    }
  }

  AudioBufferSourceNode? _scrubber;


  void _showMIDI() {
    root
        .querySelector('.menu-item[data-command="show-wave"] i.fas')
        ?.classes
        .remove('fa-check');
    root
        .querySelector('.menu-item[data-command="show-midi"] i.fas')
        ?.classes
        .add('fa-check');
    _drawWaveform = false;
    parent.onClipUpdate(this);
    redraw();
  }

  void _showWaveform() {
    root
        .querySelector('.menu-item[data-command="shsow-wave"] i.fas')
        ?.classes
        .add('fa-check');
    root
        .querySelector('.menu-item[data-command="show-midi"] i.fas')
        ?.classes
        .remove('fa-check');
    _drawWaveform = true;
    parent.onClipUpdate(this);
    redraw();
  }

  void _downloadMP3() {
    buffer.downloadMP3('$name.mp3');
  }

  void _downloadWAV() {
    buffer.downloadWAV('$name.wav');
  }

}
  */
