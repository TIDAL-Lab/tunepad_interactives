/*
 * TunePad
 *
 * Michael S. Horn
 * Northwestern University
 * michael-horn@northwestern.edu
 * Copyright 2022, Michael S. Horn
 *
 * This project was funded by the National Science Foundation (grant DRL-1612619).
 * Any opinions, findings and conclusions or recommendations expressed in this
 * material are those of the author(s) and do not necessarily reflect the views
 * of the National Science Foundation (NSF).
 */

/*
class DAWRuler {

  /// parent workspace
  final DAWWorkspace workspace;

  /// parent element for the ruler
  DivElement root = DivElement();

  /// graspable playhead handle
  DivElement shuttle = DivElement() .. className = "shuttle";

  /// event streams
  StreamController<num> _scrub_stream = StreamController<num>.broadcast();
  Stream<num> get onScrub => _scrub_stream.stream;

  StreamController<num> _move_stream = StreamController<num>.broadcast();
  Stream<num> get onMove => _move_stream.stream;

  /// how many bars showing currently
  int currentBars = -1;


  DAWRuler(this.workspace) {
    this.root = querySelector('.daw-ruler') as DivElement;
    shuttle.innerHtml = '<i class="fas fa-caret-down"></i><div class="playline"></div>';
    redraw();

    bool _down = false;
    num _lastX = 0;
    num pos = 0;

    root.onMouseDown.listen((e) {
      var bcr = root.getBoundingClientRect();
      var offset = max(0, e.client.x - bcr.left);
      _move_stream.add(offset / workspace.pixelsPerBeat);
    });

    shuttle.onMouseDown.listen((e) {
      _down = true;
      _lastX = e.client.x;
      e.stopImmediatePropagation();
      e.preventDefault();
    });
    document.onMouseMove.listen((e) {
      if (_down) {
        num deltaX = e.client.x - _lastX;
        _scrub_stream.add(deltaX / workspace.pixelsPerBeat);
        _lastX += deltaX;
      }
    });
    document.onMouseUp.listen((e) {
      _down = false;
    });
  }

  void reposition() {
    shuttle.style.left = '${workspace.playhead * workspace.pixelsPerBeat - 6.5}px';
  }

  void onZoomStart() { }

  void onZoomEnd() { redraw(); }

  void onZoom() { redraw(); }

  void onResize() { redraw(); }

  void redraw() {
    root.children.clear();
    root.style.width = '${workspace.pixelWidth}px';
    currentBars = workspace.bars;
    for (int i=0; i<workspace.bars; i++) {
      DivElement marker = DivElement()
      .. className = 'bar-marker'
      //.. innerHtml = '${i + 1}'
      .. style.width = '${workspace.pixelsPerBar}px';
      root.append(marker);
      for (int b=0; b<workspace.beatsPerMeasure; b++) {
        DivElement m2 = DivElement()
        .. className = 'beat-marker'
        .. style.width = '${workspace.pixelsPerBeat}px'
        .. attributes['draggable'] = 'false';
        marker.append(m2);
      }
      DivElement label = DivElement()
      .. className = 'bar-label'
      .. innerHtml = '${i + 1}'
      .. attributes['draggable'] = 'false';
      marker.append(label);
    }
    root.append(shuttle);
    reposition();
  }
}
*/