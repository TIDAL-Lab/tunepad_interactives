import { TrackWorkspace } from './tracks/workspace';
import { TrackControls, TrackBody } from './tracks/track';
import { TrackClip } from './tracks/clip';
import { TrackMenu, TrackMenuItem } from './tracks/menu';
import { TrackRuler } from './tracks/ruler';
import { TrackDial } from './tracks/dial';

customElements.define(TrackWorkspace.ELEMENT, TrackWorkspace);
customElements.define(TrackControls.ELEMENT, TrackControls);
customElements.define(TrackBody.ELEMENT, TrackBody);
customElements.define(TrackClip.ELEMENT, TrackClip);
customElements.define(TrackMenu.ELEMENT, TrackMenu);
customElements.define(TrackMenuItem.ELEMENT, TrackMenuItem);
customElements.define(TrackRuler.ELEMENT, TrackRuler);
customElements.define(TrackDial.ELEMENT, TrackDial);
