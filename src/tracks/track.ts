/*
 * TunePad
 */
import html from './track.module.html';
import styles from './track.module.css' with { type: 'css' };
import cssDefs from './definitions.module.css' with { type: 'css'};

import { TrackMenuStyles } from './menu';
import { TrackClip } from './clip';
import { TrackWorkspace, toNum } from './workspace';

export type TrackColor = "blue" | "red" | "green" | "yellow" | "orange" | "magenta";
export const ValidColors = [ "blue", "red", "green", "yellow", "orange", "magenta" ];


interface TunePadCell {
    uuid : string;
    name : string;
    instrument : string;
    duration : number;
    durationMeasures : number;
    beatsPerMeasure : number;
    bpm : number;
    beatsPerSec : number;
    secsPerBeat : number;
    generateWaveform(increment : number, progress : () => void) : Promise<any>;
    setAttribute(attrib: string, value: string) : void;
    hasAttribute(attrib: string) : boolean;
    getAttribute(attrib: string) : string | null;
    recompile() : void;
}

export interface WaveformData {

    get waveRate() : number;

    get isEmpty() : boolean;

    // length of the waveform in seconds
    get duration() : number;

    // number of wave samples (segments)
    get samples() : number;

    get wavepath() : SVGPathElement;

    draw(ctx: CanvasRenderingContext2D, startX: number, centerY: number, pixelsPerSec: number, height: number) : void;
}

export interface MusicTrace {
    draw(ctx : CanvasRenderingContext2D, startX : number, startY : number, pixelsPerBeat : number, height : number) : void;
}



export class Track extends HTMLElement {
    
    static readonly ELEMENT = "track-track";

    static observedAttributes = [ "mute", "solo", "color" ];

    private cell! : TunePadCell;  // TunePadCell

    workspace! : TrackWorkspace;

    private root : ShadowRoot;

    get uuid() : string { return this.cell.uuid; }

    get name() : string { return this.cell.name; }

    get bpm() : number { return this.cell.bpm; }

    get pixelsPerSec() : number { return this.pixelsPerBeat * this.cell.beatsPerSec; }

    get duration() : number { return this.cell.duration; }

    get durationMeasures() : number { return this.cell.durationMeasures; }

    get beatsPerMeasure() : number { return this.cell.beatsPerMeasure; }  /// how many beats in each measure

    get color() : TrackColor {
        return this.hasAttribute('color') ?
            this.getAttribute('color') as TrackColor : 
            this.instrumentToColor(this.cell.instrument);
    }
    set color(c : TrackColor) { this.setAttribute('color', c); }

    /** current zoom level */
    get pixelsPerBeat(): number { return this.workspace.pixelsPerBeat; }

    /** maximum beats allowed on timeline */
    get maxBeats(): number { return this.workspace.maxBeats; }

    /** current position of playhead */
    get playhead(): number { return this.workspace.playhead; }

    /** is this track readonly? */
    get readonly(): boolean { return this.cell.getAttribute('readonly') === 'true'; }

    /** waveform data for visualization */
    waveform? : WaveformData;

    /** music trace data for visualization */
    trace? : MusicTrace;

    /** order of tracks from top to bottom */
    order : number = 0;

    set zIndex(i : number) {
        (this.root.querySelector('.track-header-wrapper') as HTMLElement).style.zIndex = `${i}`;
    }

    /** STATE track is muted */
    get mute() : boolean { return this.attribToBool('mute'); }
    set mute(m : boolean) {
        this.setAttribute('mute', `${m}`);
        this.muteNode?.gain?.setValueAtTime(this.silenced ? 0 : 1, 0);
    }

    /** STATE track is solo'd */
    get solo() : boolean { return this.attribToBool('solo'); }
    set solo(s : boolean) {
        this.setAttribute('solo', `${s}`);
        this.muteNode?.gain?.setValueAtTime(this.silenced ? 0 : 1, 0);
    }

    /** track is muted because another track is solo'd */
    get soloMute() : boolean { return this.attribToBool('solo-mute'); }
    set soloMute(s : boolean) {
        this.setAttribute('solo-mute', `${s}`);
        this.muteNode?.gain?.setValueAtTime(this.silenced ? 0 : 1, 0);
    }

    /** muted or solo-muted and not soloed */
    get silenced() : boolean { return (this.mute || this.soloMute) && !this.solo; }

    /** audio chain for this track */
    muteNode? : GainNode;
    gainNode? : GainNode;
    panNode? : StereoPannerNode;


    /** STATE hidden */
    get hidden(): boolean { return this.attribToBool('hidden'); }
    get visible(): boolean { return !this.hidden; }
    set hidden(h : boolean) { this.setAttribute('hidden', `${h}`); }


    private _loaded = false; // used to prevent multiple connectedCallbacks on reordering


    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.adoptedStyleSheets.push(cssDefs, styles, TrackMenuStyles);
        this.root.innerHTML = html;
    }


    async connectedCallback() {
        if (this._loaded) return;

        this.showLoader('Loading...');

        await this.waitForWindowLoad();
        this._loaded = true;

        // the grand cast :) -- don't worry! this should always work because the track only gets
        // created from a corresponding tunepad-cell element
        this.cell = (document.querySelector(`tunepad-cell[uuid="${this.getAttribute('uuid')}"]`) as unknown) as TunePadCell;

        // --------- DEFAULT CLIP ------------
        // create a default track-clip
        // eventually only do this once when the cell is created?
        (this.cell as unknown as HTMLElement).addEventListener('recompile', e => {
            this.hideLoader();
            this.addClip();
        }, { once: true });


        // --------- TIMELINE ------------
        const timeline = this.root.querySelector('.track-timeline') as HTMLElement;
        timeline.style.width = `${this.workspace.pixelWidth}px`;


        // --------- CONTEXT MENU ------------
        this.root.querySelector('track-menu')?.addEventListener('track-menu-action', e => {
            const action = (e as CustomEvent).detail.action;
            console.log(action);
            switch (action) {
                case 'edit-cell':
                    this.workspace.classList.add('editing');
                    (this.cell as unknown as HTMLElement).classList.add('popup');
                    (this.cell as unknown as HTMLElement).setAttribute('track-color', this.color);
                    this.cell.recompile();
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


        // --------- CELL RECOMPILE ------------
        (this.cell as unknown as HTMLElement).addEventListener('recompile', async e => {
            if (!this.hasAttribute('color')) this.setAttribute('default-color', this.color);
            this.setName(this.name);

            this.trace = (e as CustomEvent).detail.trace;
            this.waveform = await this.cell.generateWaveform(this.beatsPerMeasure * 4, () => undefined);
            this.root.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
        });


        // --------- CELL UPDATE ------------
        (this.cell as unknown as HTMLElement).addEventListener('update', e => {
            if (!this.hasAttribute('color')) this.setAttribute('default-color', this.color);
            this.setName(this.name);
            this.root.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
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

        // ---------- REORDER ----------
        if (!this.readonly) {
            const track = this.root.querySelector('.daw-track') as HTMLElement;
            let lastY = -1;
            let offY = -1;
            let dragging = false;
            const spacer = document.createElement('div');
            spacer.classList.add('daw-spacer');

            // drag start
            this.root.querySelector('.track-handle')?.addEventListener("pointerdown", (e) => {
                const boundsP = this.parentElement?.getBoundingClientRect();
                const boundsT = track.getBoundingClientRect();
                if (boundsP && boundsT) {
                    dragging = true;
                    track.classList.add('dragging');
                    track.style.top = `${boundsT.top - boundsP.top + 20}px`;
                    lastY = (e as PointerEvent).clientY;
                    offY = lastY - (boundsT.top - boundsP.top + 20);
                    this.parentElement?.insertBefore(spacer, this);
                }
            });

            // drag move
            document.querySelector('body')?.addEventListener('pointermove', e => {
                e.preventDefault();
                (e.target as HTMLElement).style.touchAction = 'none';
                if (dragging) {
                    const boundsP = this.parentElement?.getBoundingClientRect();
                    const boundsT = track.getBoundingClientRect();
                    if (boundsP && boundsT) {
                        const delta = e.clientY - lastY;
                        track.style.top = `${e.clientY - offY}px`
                        lastY = e.clientY;
                        const target = this.workspace.findInsertPoint(this, e.clientY + boundsT.height / 2);
                        if (target) {
                            this.parentElement?.insertBefore(spacer, target);
                        } else if (lastY > boundsP.bottom - boundsT.height / 2) {
                            this.parentElement?.append(spacer);
                        }
                    }
                }
            });

            // drag end
            document.querySelector('body')?.addEventListener('pointerup', e => {
                (e.target as HTMLElement).style.removeProperty("touch-action");
                if (dragging) {
                    this._loaded = true; // prevent multiple connectedCallbacks from firing
                    this.parentElement?.insertBefore(this, spacer);
                    spacer.remove();
                    track.classList.remove('dragging');
                    dragging = false;
                    this.emitUpdate('reorder');
                }
            });
        }
    }

    disconnectedCallback() { }

    attributeChangedCallback(name : string, oldValue : string, newValue : string) {
        if (oldValue === newValue) return;
        if (name === 'color' && ValidColors.includes(newValue)) {
            this.setColor(newValue as TrackColor);
        }
    }

    getDragY() : number {
        const track = this.root.querySelector('.daw-track') as HTMLElement;
        return toNum(track.style.top, track.getBoundingClientRect().top);
    }

    getLeftStop(clip : TrackClip) { 
        let lim = 0;
        const clips = this.root.querySelectorAll('track-clip');
        for (const c of clips) {
            if (c !== clip && (c as TrackClip).end <= clip.start) {
                lim = Math.max(lim, (c as TrackClip).end);
            }
        }
        return lim;
    }

    getRightStop(clip : TrackClip) {
        let lim = this.workspace.maxBeats;
        const clips = this.root.querySelectorAll('track-clip');
        for (const c of clips) {
            if (c !== clip && (c as TrackClip).start >= clip.end) {
                lim = Math.min(lim, (c as TrackClip).start);
            }
        }
        return lim;
    }

    onClipUpdate(clip : TrackClip) {
        // _event_stream.add('update');
    }

    addClip() : TrackClip {
        const clip = document.createElement('track-clip') as TrackClip;
        clip.parent = this;
        clip.start = 0;
        clip.end = this.cell.duration;
        this.root.querySelector('.track-timeline')?.append(clip);
        return clip;
    }

    copyClip(clip : TrackClip) : TrackClip {
        const copy = this.addClip();
        copy.start = clip.start;
        copy.end = clip.end;
        return copy;
    }

    onZoom() {
        if (!this.hidden) {
            this.root.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
        }
        const timeline = this.root.querySelector('.track-timeline') as HTMLElement;
        timeline.style.width = `${this.workspace.pixelWidth}px`;
    }


    private setColor(c : TrackColor) {
        this.color = c;
        this.removeAttribute('default-color');
        this.root.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
    }


    private emitUpdate(action : string, value : any = null) {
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

    private showLoader(message : string) {
        this.classList.add('loading');
        this.setHTML(message, '.track-loader');
    }

    private showError(message : string) {
        this.showLoader(`❗&nbsp;${message}`);
    }

    private hideLoader() {
        this.classList.remove('loading');
    }
}

/*

class DAWTrack {


  /// musical trace generated by python code from gadget
  Trace trace = Trace();

  /// audio buffer and waveform
  GrowableAudioBuffer buffer = GrowableAudioBuffer();

  List<List<num>> waveform = [];

  /// was audio successfully generated from compiled code?
  bool _loaded = false;
  bool get isLoaded => _loaded;

  /// parent element for this track
  DivElement root = DivElement();

  /// pan settings
  num get pan => panDial.value;
  set pan(num p) {
    panDial.value = p.clamp(-1.0, 1.0);
  }

  TimelineDial panDial = TimelineDial('PAN')
    ..minValue = -1
    ..maxValue = 1
    ..value = 0
    ..centered = true;

  /// gain settings
  num get gain => max(-100, valueTodB(gainDial.value));
  set gain(num g) {
    gainDial.value = dBToValue(g);
  }

  TimelineDial gainDial = TimelineDial('VOL')..value = dBToValue(0.0);

  /// track name (replace with gadget name)
  String name = 'New Track';

  /// one of blue, red, green, yellow, orange, magenta
  String get color => _color;
  set color(String s) {
    if (TRACK_COLORS.contains(s)) {
      _color = s;
      root.classes.clear();
      root.classes.add('daw-track');
      root.classes.add(s);
      if (hidden) root.classes.add('hidden');
    }
  }

  String _color = 'green';

  /// event stream
  StreamController<String> _event_stream = StreamController<String>.broadcast();
  Stream<String> get onEvent => _event_stream.stream;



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

  void play(AudioNode dest) {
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
      c.play(panNode!);
    });
  }

  void pause() {
    gainNode?.disconnect();
    panNode?.disconnect();
    muteNode?.disconnect();
    clips.forEach((c) {
      c.pause();
    });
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

  void animate(AudioNode dest) {
    if (!hidden && panNode != null && gainNode != null) {
      clips.forEach((c) {
        c.animate(panNode!);
      });
    }
  }


  void onResize() {
    root.querySelector('.track-timeline')?.style.width =
        '${workspace.pixelWidth}px';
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

  void scrubAudio(num start, num duration, AudioNode dest) {
    if (!mute && !hidden) {
      for (DAWClip clip in clips) {
        clip.scrubAudio(start, duration, dest);
      }
    }
  }

  void _init() {
    //---------------------------------------------------
    // PAN DIAL
    //---------------------------------------------------
    panDial.onAdjusted = (d, v) {
      if (!workspace.dropbook.readonly) {
        String dir = (v < 0) ? 'L' : 'R';
        v = (v.abs() * 100).round();
        d.label = (v == 0) ? 'BAL' : '$v% $dir';
        panNode?.pan?.setValueAtTime(pan, 0);
      }
    };

    panDial.onChanged = (d, v) {
      if (!workspace.dropbook.readonly) {
        d.label = 'PAN';
        gadget.idata['pan'] = v;
        _event_stream.add('update-gadget');
      }
    };

    //---------------------------------------------------
    // VOL DIAL
    //---------------------------------------------------
    gainDial.onAdjusted = (d, v) {
      if (!workspace.dropbook.readonly) {
        num dB = valueTodB(v);
        d.label = '${(dB < -60) ? -60 : dB.toStringAsFixed(1)} dB';
        gainNode?.gain?.setValueAtTime(dBToGain(dB), 0);
      }
    };
    gainDial.onChanged = (d, v) {
      if (!workspace.dropbook.readonly) {
        d.label = 'VOL';
        gadget.idata['gain'] = valueToGain(v);
        _event_stream.add('update-gadget');
      }
    };

    //---------------------------------------------------
    // Instantiate HTML from template
    //---------------------------------------------------
    var template = (querySelector('#track-template') as TemplateElement?);
    var frag = (template?.content?.clone(true) as DocumentFragment?);
    var el = frag?.querySelector('.daw-track');
    if (el is DivElement) this.root = el;

    // set visibility of this track
    if (hidden) root.classes.add('hidden');

    root.querySelector('.track-timeline')?.style.width =
        '${workspace.pixelWidth}px';

    panDial.buildUI(root.querySelector('.track-pan-container'));
    gainDial.buildUI(root.querySelector('.track-volume-container'));


    //---------------------------------------------------
    // Track dropdown menu
    //---------------------------------------------------
    DropdownMenu.arm(root.querySelector('.track-menu-container'), (m) {
      if (!workspace.dropbook.readonly) {
        String command = m.dataset['command'] ?? '';
        if (command.startsWith('color-')) {
          color = command.substring(6);
          _event_stream.add('update');
        } else {
          _event_stream.add(command);
        }
      }
    });
    color = color; // should update the UI


    //---------------------------------------------------
    // clip list
    //---------------------------------------------------
    for (DAWClip clip in clips) {
      addClip(clip);
    }

    //---------------------------------------------------
    // compile and render audio buffer
    //---------------------------------------------------
    _loadAudio(false);
  }

  void redraw() {
    pan = pan;
    gain = gain;
    color = color; // should update the UI
    mute = mute; // should update the UI
    soloMute = soloMute;
    solo = solo; // should update the UI

    InputElement? nameInput =
        root.querySelector('.track-title') as InputElement?;
    nameInput?.value = name;

    // set visibility of this track
    root.classes.toggle('hidden', hidden);

    root.classes.remove('dragging');

    root.querySelector('.track-timeline')?.style.width =
        '${workspace.pixelWidth}px';

    root.querySelector('.track-timeline')?.children.clear();

    clips.forEach((clip) {
      addClip(clip);
    });

    //---------------------------------------------------
    // compile and render audio buffer
    //---------------------------------------------------
    _loadAudio(false);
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

  DAWTrack fromJSON(Map data) {
    return new DAWTrack(gadget, workspace, data);
  }

  void addDefaultClip() {
    addClip(DAWClip(this, {}));
  }

  void _loadAudio(bool refreshAudio) {
    if (hidden) return;
    _loaded = false;
    Trace oldTrace = trace;
    trace.clear();
    waveform.clear();

    _showLoader('Compiling python...');
    workspace.requestTrace(gadget, (CompileResponse response) {
      if (response.hasErrors) {
        _showError('Error compiling python.');
      } else {
        this.trace = _buildTrace(response.outputs);

        // if the trace hasn't changed, we're done...
        if (trace.isEquivalent(oldTrace) && !refreshAudio) {
          _hideLoader();
          return;
        }

        clips.forEach((clip) {
          clip.reshape();
        });
        _showLoader('Generating audio...');
        workspace.requestAudio(gadget, trace, beats + 1,
            (p) => _showLoader('Generating audio (${(p * 100).round()}%)'),
            (b) {
          if (b == null) {
            _showError('Error loading audio.');
          } else {
            this.buffer = b;
            _generateWaveform();
            clips.forEach((clip) {
              clip.redraw();
            });
            _hideLoader();
            _loaded = true;
          }
        }, refreshAudio);
      }
    });
  }


  Trace _buildTrace(List<dynamic> outputs) {
    Trace t = Trace();
    for (var output in outputs) {
      if (output != null && output is String) {
        if (output.startsWith("**TRACE**")) {
          t.addTraceEvent(output.substring(9));
        } else if (output.trim() != '') {
          t.addPrint(output);
        }
      }
    }
    return t;
  }

  void _generateWaveform() {
    waveform.clear();
    buffer.generateWaveform((beats + 1) * workspace.pixelsPerBeat);
    waveform = List.from(buffer.waveform);
  }

  static num dBToGain(num dB) => pow(10, dB / 20).clamp(0.0, 3.5);
  static num gainTodB(num gain) => 20 * log(gain) / ln10;
  static num dBToValue(num dB) => pow(10, dB / 40) / 1.78;
  static num gainToValue(num gain) => dBToValue(gainTodB(gain));
  static num valueTodB(num value) => 40 * log(1.78 * value) / ln10;
  static num valueToGain(num value) => dBToGain(valueTodB(value));
}
*/