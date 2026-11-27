/*
 * TunePad Tracks interface
 */
import styles from './clip.module.css' with {type: 'css'};
import cssDefs from './definitions.module.css' with { type: 'css'};
import { TrackMenuStyles } from './menu';
import html from './clip.module.html';


const tcell = {
    name : "My Drums"
};

const workspace = {
    maxBeats : 50,
    pixelsPerBeat : 100
}

export type TrackClipColor = "blue" | "red" | "green" | "yellow" | "orange" | "magenta";
const ValidClipColors = [ "blue", "red", "green", "yellow", "orange", "magenta" ];



export class TrackClip extends HTMLElement {

    static observedAttributes = [ "color", "name" ];

    static readonly ELEMENT = "track-clip";

    /// all of the HTML elements for the instrument are contained within a shadow DOM
    root : ShadowRoot;

    /** track that contains this clip */
    //parent : Track;

    /** workspace that contains all tracks */
    get workspace() { return workspace; } //{ return this.parent.workspace; }

    /** current zoom level */
    get pixelsPerBeat() : number { return this.workspace.pixelsPerBeat; }

    /** start time of this clip in beats */
    start : number = 0;

    /** end time of the clip in beats */
    end : number = 4;

    /** left trim of the audio (how many beats to skip at the beginning of the loop) */
    trim : number = 0;

    /** duration of one looped segment in beats (alsigns with nearest meaure) */
    get beats() : number { return 4; } //return this.parent.beats; 

    /** length of this clip in beats (has to be at least 0.25 beats) */
    get duration() : number { return Math.max(0.25, this.end - this.start); }

    /** how many repeated bars (including partial loops) are visible? */
    get loops() : number { return Math.ceil(this.duration / this.beats) + 1; }

    /** duration of the clip as a string */
    get durationString() : string { return this.formatBeats(this.quantize(this.duration)); }

    /** start time of clip as a string */
    get startString() : string { return this.formatBeats(this.quantize(this.start)); }

    /** left trim of the clip as string */
    get trimString() : string { return this.formatBeats(this.quantize(this.trim)); }

    /** width on screen (px), clamped to the maximum width of the workspace **/
    get width() : number { return Math.min(this.workspace.maxBeats * this.pixelsPerBeat, this.pixelsPerBeat * this.duration); }

    /** clip's screen coordinates (can change based on start time and zoom level) */
    get x() : number { return this.start * this.pixelsPerBeat; }

    /** quantize to nearest quarter beat */
    quantize(beats : number) : number { return Math.round(this.beats * 4) / 4; }

    /** TunePad cell for this clip */
    get cell() { return tcell; } //this.parent.cell; }

    /** clip name (from tunepad-cell) */
    get name() : string { return this.cell.name; }

    container : HTMLDivElement;

    /** clip color (blue, red, green, yellow, orange, magenta) */
    get color() : TrackClipColor {
        if (this.hasAttribute('color')) return this.getAttribute('color') as TrackClipColor;
        return 'green';
    }

    formatBeats(n : number) : string {
        const s = this.quantize(n).toFixed(2);
        if (s.endsWith('.00')) {
            return s.substring(0, s.length - 3);
        } else if (s.endsWith('0')) {
            return s.substring(0, s.length - 1);
        } else {
            return s;
        }
    }

    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.adoptedStyleSheets.push(cssDefs, styles, TrackMenuStyles);
        this.root.innerHTML = html;
        this.container = this.root.querySelector('container') as HTMLDivElement;
    }


    connectedCallback() { }

    disconnectedCallback() { }

    attributeChangedCallback(name : string, oldValue : string, newValue : string) {
        if (newValue === oldValue) {
            return;
        }
        else if (name === 'color') {
            this.setColor(newValue);
        }
        else if (name === 'name') {
            this.setName(newValue);
        }
    }

    private setColor(c : string) {
        if (c === this.color) return;
        if (c in ValidClipColors) this.setAttribute('color', c);
    }

    private setName(name : string) {
        this.setHTML(name, '.clip-name');
    }

    private setHTML(value : string, selector : string) {
        const el = this.root.querySelector(selector);
        if (el) el.innerHTML = value;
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

  /// draw waveform or midi?
  bool _drawWaveform = false;

  /// loops of audio cued up so far (so that we can stop them on pause)
  Map<int, AudioBufferSourceNode> _queued = {};

  /// was this clip automatically added
  bool _uninit = false;

  DAWClip(this.parent, Map json) {
    this.start = toNum(json['start'], start);
    this.end = toNum(json['end'], end);
    this.trim = toNum(json['trim'], trim);
    this.color =
        toStr(json['color'], DAWTrack.instrumentToColor(gadget.instrument));
    this._drawWaveform = (json['waveform'] == true);
    _uninit = json.isEmpty;
    _init();
  }

  DAWClip.fromClip(DAWClip other, this.parent) {
    this.start = other.start;
    this.end = other.end;
    this.trim = other.trim;
    this.color = other.color;
    this._drawWaveform = other._drawWaveform;
    _init();
  }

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

  void _init() {
    //---------------------------------------------------
    // Instantiate HTML from template
    //---------------------------------------------------
    var template = (querySelector('#clip-template') as TemplateElement?);
    var frag = (template?.content?.clone(true) as DocumentFragment?);
    var el = frag?.querySelector('.daw-clip');
    if (el is DivElement) this.root = el;

    //---------------------------------------------------
    // position on the timeline
    //---------------------------------------------------
    root.style.left = '${x}px';
    root.style.width = '${width}px';
    root.querySelector('.daw-clip-data')?.append(canvas);
    root.querySelector('.daw-clip-name')?.innerHtml = name;
    color = color;

    //---------------------------------------------------
    // rig up context menu
    //---------------------------------------------------
    DropdownMenu.arm(root.querySelector('.daw-clip-menu-container'), (m) {
      if (!workspace.dropbook.readonly) {
        String command = m.dataset['command'] ?? '';
        switch (command) {
          case 'copy-clip':
            _copy();
            break;
          case 'delete-clip':
            _delete();
            break;
          case 'show-midi':
            _showMIDI();
            break;
          case 'show-wave':
            _showWaveform();
            break;
          case 'split-clip':
            _split();
            break;
          case 'fill-left':
            _fillLeft();
            break;
          case 'fill-right':
            _fillRight();
            break;
          case 'fill-full':
            _fillFull();
            break;
          case 'download-mp3':
            _downloadMP3();
            break;
          case 'download-wav':
            _downloadWAV();
            break;
        }

        if (command.startsWith('color-')) {
          color = command.substring(6);
          parent.onClipUpdate(this);
        }
      }
    },
        // on open function to adjust menu position
        (m) {
      var rect = m.getBoundingClientRect();
      m.style.left = (rect.left < 500) ? '0' : 'unset';
      m.style.right = (rect.left < 500) ? 'unset' : '0';
    });

    if (_drawWaveform) {
      root
          .querySelector('.menu-item[data-command="show-wave"] i.fas')
          ?.classes
          .add('fa-check');
      root
          .querySelector('.menu-item[data-command="show-midi"] i.fas')
          ?.classes
          .remove('fa-check');
    } else {
      root
          .querySelector('.menu-item[data-command="show-wave"] i.fas')
          ?.classes
          .remove('fa-check');
      root
          .querySelector('.menu-item[data-command="show-midi"] i.fas')
          ?.classes
          .add('fa-check');
    }

    //---------------------------------------------------
    // move and resize targets | if dropbook not readonly
    //---------------------------------------------------
    if (!workspace.dropbook.readonly) {
      bool dragging = false, resizeL = false, resizeR = false;
      num lastX = 0;

      root.onDragStart.listen((event) {
        return;
      });

      // user clicks anywhere on clip
      root.addEventListener("pointerdown", (e) {
        workspace.lowlightAllClips();
        lastX = (e as PointerEvent).client.x;
        dragging = true;
        e.stopImmediatePropagation();
        // DropdownMenu.closeAllMenus();
        highlight();
      });

      // user clicks on left resize control point
      root.querySelector('.control-point.left')?.addEventListener("pointerdown",
          (e) {
        resizeL = true;
        lastX = (e as PointerEvent).client.x;
        e.stopImmediatePropagation();
        root.querySelector('.left-trim-info')?.classes.add('visible');
      }, true);

      // user clicks on right resize control point
      root
          .querySelector('.control-point.right')
          ?.addEventListener("pointerdown", (e) {
        resizeR = true;
        lastX = (e as PointerEvent).client.x;
        e.stopImmediatePropagation();
        root.querySelector('.right-trim-info')?.classes.add('visible');
      }, true);

      // user drags
      querySelector("body")?.addEventListener("pointermove", (e) {
        // prevent scroll on iOS
        e.preventDefault();
        (e.target as Element).style.touchAction = "none";

        if (dragging || resizeL || resizeR) {
          num deltaX = ((e as PointerEvent).client.x - lastX) / pixelsPerBeat;

          if (dragging) {
            root.querySelector('.position-info')?.classes.add('visible');
            num limL = parent.getLeftStop(this);
            num limR = parent.getRightStop(this);
            if (deltaX < 0) {
              deltaX = max(limL, start + deltaX) - start;
            } else {
              deltaX = min(limR, end + deltaX) - end;
            }
            start += deltaX;
            end += deltaX;
            //parent.switchTrack(this, e.client.y);
          } else if (resizeL) {
            num lim = parent.getLeftStop(this);
            start = max(lim, min(start + deltaX, end - 0.25));
            trim += deltaX;
            if (beats > 0) {
              while (trim < 0) trim += beats;
              while (trim > beats) trim -= beats;
            }
          } else if (resizeR) {
            num lim = parent.getRightStop(this);
            end = min(lim, max(end + deltaX, start + 0.25));
          }
          lastX = e.client.x;

          redraw();
        }
      }, true);

      // user releases mouse
      querySelector("body")?.addEventListener("pointerup", (e) {
        (e.target as Element).style.removeProperty("touch-action");

        if (dragging || resizeL || resizeR) {
          parent.onClipUpdate(this);
          trim = quantize(trim);
          start = quantize(start);
          end = quantize(end);
          redraw();
        }
        dragging = false;
        resizeL = false;
        resizeR = false;

        root.querySelector('.position-info')?.classes.remove('visible');
        root.querySelector('.left-trim-info')?.classes.remove('visible');
        root.querySelector('.right-trim-info')?.classes.remove('visible');
      }, true);

      root
          .querySelector('.daw-clip-menu-container')
          ?.addEventListener("pointerdown", (e) {
        workspace.lowlightAllClips();
        highlight();
      }, true);
    }
  }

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

  void _split() {
    num ph = quantize(workspace.playhead);
    if (ph >= start + 0.25 && ph <= end - 0.25) {
      var copy = DAWClip.fromClip(this, parent);
      copy.end = ph;
      start = ph;
      workspace.lowlightAllClips();
      parent.addClip(copy);
      redraw();
      copy.redraw();
      parent.onClipUpdate(this);
    } else {
      Dialog.message('Playhead not in range.');
    }
  }

  void _copy() {
    var copy = DAWClip.fromClip(this, parent);
    copy.start += 1;
    copy.end += 1;
    workspace.lowlightAllClips();
    parent.addClip(copy);
    copy.redraw();
    parent.onClipUpdate(this);
  }

  void _delete() {
    root.remove();
    parent.deleteClip(this);
    parent.onClipUpdate(this);
  }

  void _fillLeft() {
    num lim = parent.getLeftStop(this);
    start = lim;
    redraw();
    parent.onClipUpdate(this);
  }

  void _fillRight() {
    num lim = parent.getRightStop(this);
    end = lim;
    redraw();
    parent.onClipUpdate(this);
  }

  void _fillFull() {
    _fillLeft();
    _fillRight();
  }

  void _downloadMP3() {
    buffer.downloadMP3('$name.mp3');
  }

  void _downloadWAV() {
    buffer.downloadWAV('$name.wav');
  }

  bool get isHighlighted => root.classes.contains('highlight');
  bool get isNotHighlighted => !isHighlighted;

  void highlight() => _setHighlight(true);
  void lowlight() => _setHighlight(false);

  void _setHighlight(bool h) {
    if (h && isNotHighlighted) {
      root.classes.add('highlight');
      redraw();
    } else if (!h && isHighlighted) {
      root.classes.remove('highlight');
      redraw();
    }
  }

  void reshape() {
    if (_uninit) {
      end = beats;
      _uninit = false;
    }
    redraw();
  }

  void redraw() {
    root.style.left = '${x}px';
    root.style.width = '${width}px';
    root.querySelector('.position-info')?.innerHtml =
        'start: $startString beats';
    root.querySelector('.left-trim-info')?.innerHtml =
        'trim: $trimString beats';
    root.querySelector('.right-trim-info')?.innerHtml =
        'duration: $durationString beats';
    var bcr = root.querySelector('.daw-clip-data')?.getBoundingClientRect();
    if (bcr != null) {
      root.classes.toggle('narrow', bcr.width < 35);

      canvas.width = width.round() - 4;
      canvas.height = bcr.height.round();
      ctx.clearRect(0, 0, canvas.width!, canvas.height!);
      ctx.strokeStyle = isHighlighted ? '#fff7' : '#0006';
      ctx.fillStyle = isHighlighted ? 'white' : '#0006';

      for (int loop = 1; loop < loops; loop++) {
        if (loop > 0) {
          ctx.beginPath();
          ctx.moveTo(((loop * beats - trim) * pixelsPerBeat).round() - 1.5, 0);
          ctx.lineTo(((loop * beats - trim) * pixelsPerBeat).round() - 1.5,
              canvas.height!);
          ctx.stroke();
        }
      }
      (_drawWaveform && waveform.isNotEmpty)
          ? _redrawWaveform()
          : _redrawMidi();
    }
  }

  void _redrawMidi() {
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
  }

  void _redrawWaveform() {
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
  }

  Map toJSON() {
    return {
      'start': start,
      'end': end,
      'beats': beats,
      'trim': trim,
      'color': color,
      'waveform': _drawWaveform
    };
  }

  void fromJSON(Map json) {
    this.start = toNum(json['start'], start);
    this.end = toNum(json['end'], end);
    this.trim = toNum(json['trim'], trim);
    this.color =
        toStr(json['color'], DAWTrack.instrumentToColor(gadget.instrument));
    this._drawWaveform = (json['waveform'] == true);
  }

}
  */
