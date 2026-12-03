/*
 * TunePad
 */
import styles from './track.module.css' with { type: 'css' };
import html from './track.module.html';

import { TrackClip } from './clip';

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


const workspace = {
    maxBeats: 50,
    playhead: 4,
    pixelsPerBeat: 50,
}


export class Track extends HTMLElement {
    
    static readonly ELEMENT = "track-track";

    static observedAttributes = [ ];

    private cell! : TunePadCell;  // TunePadCell

    private workspace = workspace;

    private root : ShadowRoot;

    get uuid() : string { return this.cell.uuid; }

    get name() : string { return this.cell.name; }

    get bpm() : number { return this.cell.bpm; }

    get pixelsPerSec() : number { return this.pixelsPerBeat * this.cell.beatsPerSec; }

    get duration() : number { return this.cell.duration; }

    get durationMeasures() : number { return this.cell.durationMeasures; }

    get beatsPerMeasure() : number { return this.cell.beatsPerMeasure; }  /// how many beats in each measure

    get color() : TrackColor { return this.instrumentToColor(this.cell.instrument); }

    /** current zoom level */
    get pixelsPerBeat(): number { return this.workspace.pixelsPerBeat; }

    /** maximum beats allowed on timeline */
    get maxBeats(): number { return this.workspace.maxBeats; }

    /** current position of playhead */
    get playhead(): number { return this.workspace.playhead; }

    /** waveform data for visualization */
    waveform? : WaveformData;

    /** music trace data for visualization */
    trace? : MusicTrace;


    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.adoptedStyleSheets.push(styles);
        this.root.innerHTML = html;
    }


    async connectedCallback() {
        this.showLoader('Loading...');

        await this.waitForWindowLoad();

        // the grand cast :) -- don't worry! this should always work because the track only gets
        // created from a corresponding tunepad-cell element
        this.cell = (document.querySelector(`tunepad-cell[uuid="${this.getAttribute('uuid')}"]`) as unknown) as TunePadCell;

        // create a default track-clip
        // eventually only do this once when the cell is created?
        (this.cell as unknown as HTMLElement).addEventListener('recompile', e => {
            this.hideLoader();
            this.addClip();
        }, { once: true });


        (this.cell as unknown as HTMLElement).addEventListener('recompile', async e => {
            this.trace = (e as CustomEvent).detail.trace;
            this.waveform = await this.cell.generateWaveform(this.beatsPerMeasure * 4, () => undefined);
            this.root.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
        });

        (this.cell as unknown as HTMLElement).addEventListener('update', e => {
            this.root.querySelectorAll('track-clip').forEach(c => (c as TrackClip).redraw());
        });
    }

    disconnectedCallback() { }

    attributeChangedCallback(name : string, oldValue : string, newValue : string) {  }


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

  DivElement spacer = DivElement()..className = 'daw-spacer';
  bool dragging = false;

  /// is this track visible? hidden tracks won't play
  bool get hidden => _hidden;
  bool get visible => !hidden;
  set hidden(bool h) {
    _hidden = h;
    root.classes.toggle('hidden', h);
  }

  bool _hidden = false;

  /// track is muted
  bool get mute => _mute;
  set mute(bool m) {
    _mute = m;
    root.classes.toggle('mute', m);
    muteNode?.gain?.setValueAtTime(silenced ? 0 : 1, 0);
  }

  bool _mute = false;

  /// track is solo'd
  bool get solo => _solo;
  set solo(bool s) {
    _solo = s;
    root.classes.toggle('solo', s);
    muteNode?.gain?.setValueAtTime(silenced ? 0 : 1, 0);
  }

  bool _solo = false;

  /// track is muted because another track is soloed
  bool get soloMute => _smute;
  set soloMute(bool s) {
    _smute = s;
    root.classes.toggle('solo-mute', s);
    muteNode?.gain?.setValueAtTime(silenced ? 0 : 1, 0);
  }

  bool _smute = false;

  /// muted or solo-muted and not soloed
  bool get silenced => ((mute || soloMute) && !solo);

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

  /// audio chain for this track
  GainNode? muteNode;
  GainNode? gainNode;
  StereoPannerNode? panNode;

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

  void onZoomStart() {
    if (!hidden) waveform.clear();
  }

  void onZoomEnd() {
    if (!hidden) {
      _generateWaveform();
      clips.forEach((c) {
        c.redraw();
      });
    }
  }

  void onZoom() {
    if (!hidden) {
      clips.forEach((c) {
        c.redraw();
      });
      root.querySelector('.track-timeline')?.style.width =
          '${workspace.pixelWidth}px';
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
    // reorder target
    //---------------------------------------------------
    var target = root.querySelector('.track-handle');
    num _lastY = -1;
    num _offY = -1;
    target?.addEventListener("pointerdown", (e) {
      if (!workspace.dropbook.readonly) {
        var boundsP = root.parent?.getBoundingClientRect();
        var boundsT = root.getBoundingClientRect();
        if (boundsP != null && boundsT != null) {
          this.dragging = true;
          root.classes.add('dragging');
          root.style.top = '${boundsT.top - boundsP.top + 30}px';
          _lastY = (e as PointerEvent).client.y;
          _offY = _lastY - (boundsT.top - boundsP.top + 30);
          _event_stream.add('drag-start');
        }
      }
    });
    querySelector("body")?.addEventListener("pointermove", (e) {
      if (!workspace.dropbook.readonly) {
        // prevent scroll on iOS
        e.preventDefault();
        (e.target as Element).style.touchAction = "none";

        if (dragging) {
          var boundsP = root.parent?.getBoundingClientRect();
          var boundsT = root.getBoundingClientRect();
          if (boundsP != null && boundsT != null) {
            num delta = (e as PointerEvent).client.y - _lastY;
            root.style.top = '${e.client.y - _offY}px';
            _lastY = e.client.y;
            _event_stream.add('drag-move');
          }
        }
      }
    });
    querySelector("body")?.addEventListener("pointerup", (e) {
      if (!workspace.dropbook.readonly) {
        (e.target as Element).style.removeProperty("touch-action");

        if (dragging) {
          root.classes.remove('dragging');
          _event_stream.add('drag-end');
          this.dragging = false;
        }
      }
    });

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

    root.querySelectorAll('.track-mute-button').onClick.listen((e) {
      if (!workspace.dropbook.readonly) {
        if (solo) {
          mute = true;
          solo = false;
          _event_stream.add('unsolo');
        } else {
          mute = !mute;
        }
        _event_stream.add('update');
      }
    });
    mute = mute; // should update the UI
    soloMute = soloMute;

    root.querySelectorAll('.track-solo-button').onClick.listen((e) {
      if (!workspace.dropbook.readonly) {
        solo = !solo;
        _event_stream.add(solo ? 'solo' : 'unsolo');
        _event_stream.add('update');
      }
    });
    solo = solo; // should update the UI

    var nameInput = root.querySelector('.track-title');
    if (nameInput is InputElement) {
      nameInput.value = name;

      nameInput.onBlur.listen((e) {
        if (!workspace.dropbook.readonly) {
          name = nameInput.value!;
          _event_stream.add('update');
        }
      });
      nameInput.onKeyPress.listen((e) {
        if (!workspace.dropbook.readonly) {
          if (e.keyCode == 13) {
            nameInput.blur();
          }
        }
      });
    }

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