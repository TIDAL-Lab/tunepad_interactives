/*
 * TunePad
 *
 * Michael S. Horn
 * Northwestern University
 * michael-horn@northwestern.edu
 * Copyright 2025, Michael S. Horn
 *
 * This project was funded by the National Science Foundation (grant DRL-1612619).
 * Any opinions, findings and conclusions or recommendations expressed in this
 * material are those of the author(s) and do not necessarily reflect the views
 * of the National Science Foundation (NSF).
 */

/**
 * Effects dial widget used by the recording studio

class TimelineDial {
  /// size of the dial in SVG coordinates
  num width = 100, height = 120;

  /// minimum possible value of the dial
  num minValue = 0.0;

  /// maximum possible value of the dial
  num maxValue = 1.0;

  /// range of the dial from min to max
  num get range => (maxValue - minValue);

  /// radius of the track
  num get trackRadius => 39;

  /// radius of the knob
  num get knobRadius => 27;

  /// angular sweep of the dial in radians
  num get sweep => 3 * pi / 2;

  /// current value of the dial
  num get value => (_value * range) + minValue;

  set value(num v) {
    v = (v - minValue) / range;
    _value = max(0.0, min(1.0, v));
    _updateDrawing();
  }

  /// draw indicator arc from the center outward?
  bool centered = false;

  /// gets called when the user is finished adjusting and releases the mouse
  Function? onChanged;

  /// gets called every time the dial is moved
  Function? onAdjusted;

  /// is the dial currently being adjusted
  bool _dragging = false;

  String get label => _text.innerHtml ?? '';
  set label(String l) => _text.innerHtml = l;

  /// current position of the dial from 0.0 to 1.0
  num _value = 0.0;

  num _touchY = 0.0;

  svg.PathElement _arc = svg.PathElement();
  svg.LineElement _line = svg.LineElement();
  svg.PathElement _track = svg.PathElement();
  svg.TextElement _text = svg.TextElement();
  svg.CircleElement knob = svg.CircleElement();

  TimelineDial(String name) {
    _track.attributes = {
      "class": "dial-track",
      "d": _describeArc(0, 0, trackRadius, 0, sweep, true)
    };
    _arc.attributes = {"class": "dial-track-fill"};
    _line.attributes = {
      "class": "dial-pointer",
      "x1": "0",
      "y1": "0",
      "x2": "${polarX(_value, knobRadius)}",
      "y2": "${polarY(_value, knobRadius)}"
    };
    _text.attributes = {"class": "dial-text", "x": "0", "y": "${height - 65}"};
    _text.innerHtml = name;
  }

  void buildUI(Element? container) {
    if (container == null) return;

    svg.SvgSvgElement parent = svg.SvgSvgElement()
      ..attributes = {
        "width": "100%",
        "viewBox": "0 0 $width $height",
        "preserveAspectRatio": "none"
      };

    svg.GElement widgetGroup = svg.GElement()
      ..attributes['transform'] = "translate(${width / 2}, ${width / 2})";

    svg.GElement knobGroup = svg.GElement()
      ..attributes['transform'] = "rotate(135, 0, 0)";

    widgetGroup.nodes.add(knobGroup);
    widgetGroup.append(_text);

    // gradient light grey dial
    knob.attributes = {
      "cx": "0",
      "cy": "0",
      "r": "${knobRadius}",
      "class": "dial-knob"
    };
    knobGroup.nodes.add(knob);

    knobGroup.nodes.add(_track);

    knobGroup.nodes.add(_arc);

    knobGroup.append(_line);

    svg.CircleElement overlay = new svg.CircleElement()
      ..attributes = {
        "cx": "0",
        "cy": "0",
        "r": "$trackRadius",
        "fill-opacity": "0.0"
      };
    overlay.style.cursor = "ns-resize";
    widgetGroup.nodes.add(overlay);

    parent.append(widgetGroup);
    container.append(parent);

    overlay.addEventListener("pointerdown", (e) {
      _dragging = true;
      _touchY = (e as PointerEvent).client.y;
      knob.attributes['fill'] = "#ccc";
    });

    querySelector("body")?.addEventListener("pointerup", (e) {
      (e.target as Element).style.removeProperty("touch-action");

      if (_dragging && onChanged != null) {
        onChanged?.call(this, value);
      }
      knob.attributes['fill'] = "none";
      _dragging = false;
    });

    querySelector("body")?.addEventListener("pointermove", (e) {
      // prevent scroll on iOS
      e.preventDefault();
      (e.target as Element).style.touchAction = "none";

      if (_dragging) {
        num deltaY = _touchY - (e as PointerEvent).client.y;
        _touchY = e.client.y;
        _value = max(0.0, min(1.0, _value + deltaY / 50.0));
        _updateDrawing();
        if (onAdjusted != null) {
          onAdjusted?.call(this, value);
        }
      }
    });

    _updateDrawing();
  }

  String _describeArc(
      num x, num y, num radius, num startAngle, num endAngle, bool large) {
    num sx = radius * cos(endAngle);
    num sy = radius * sin(endAngle);
    num ex = radius * cos(startAngle);
    num ey = radius * sin(startAngle);
    //int large = (endAngle >= pi) ? 1 : 0;
    //print(large);
    return ["M", ex, ey, "A", radius, radius, 0, large ? 1 : 0, 1, sx, sy]
        .join(" ");
  }

  void _updateDrawing() {
    if (_line != null) {
      _track.setAttribute("stroke-opacity", "0.5");
      _arc.setAttribute("stroke-opacity", "1.0");
      _line.setAttribute("x1", "0");
      _line.setAttribute("y1", "0");
      _line.setAttribute("x2", "${polarX(_value, knobRadius - 2)}");
      _line.setAttribute("y2", "${polarY(_value, knobRadius - 2)}");
    }
    if (_arc != null) {
      num anchor = centered ? 0.5 : 0.0;
      num sa = (_value < anchor) ? _value : anchor;
      num ea = (_value < anchor) ? anchor : _value;
      bool large = !centered && (ea * sweep >= pi);
      _arc.setAttribute(
          "d", _describeArc(0, 0, trackRadius, sa * sweep, ea * sweep, large));
    }
  }

  num polarX(num v, num r) => r * cos(v * sweep);
  num polarY(num v, num r) => r * sin(v * sweep);
}
*/