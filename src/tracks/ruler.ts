/*
 * TunePad
 */

import { TrackWorkspace } from "./workspace";

export class TrackRuler extends HTMLElement {

    static readonly ELEMENT = "track-ruler";

    private workspace! : TrackWorkspace;

    /** graspable playhead handle */
    private shuttle : HTMLDivElement;

    /** playline that extends over all tracks */
    private playline : HTMLDivElement;

    set scrollX(sx : number) {
        this.style.left = `${sx}px`;
        this.playline.style.display = (sx < 0) ? 'none' : 'block';
    }


    constructor() {
        super();
        this.shuttle = document.createElement('div');
        this.shuttle.className = 'shuttle';

        this.playline = document.createElement('div');
        this.playline.className = 'playline';

        this.append(this.shuttle);
        this.append(this.playline);
    }


    connectedCallback() {
        this.workspace = document.querySelector('track-workspace') as TrackWorkspace;

        this.redraw();

        let down = false;
        let lastX = 0;
        let pos = 0;

        this.addEventListener('pointerdown', e => {
            const bcr = this.getBoundingClientRect();
            const offset = Math.max(0, e.clientX - bcr.left);
            this.emitEvent('move', offset / this.workspace.pixelsPerBeat);
            this.reposition();
        });

        this.shuttle.addEventListener('pointerdown', e => {
            down = true;
            lastX = e.clientX;
            e.stopImmediatePropagation();
            e.preventDefault();
        });

        document.addEventListener('pointermove', e => {
            if (down) {
                const deltaX = e.clientX - lastX;
                this.emitEvent('scrub', deltaX / this.workspace.pixelsPerBeat);
                this.reposition();
                lastX += deltaX;
            }
        });

        document.addEventListener('pointerup', e => {
            down = false;
        })
    }


    private reposition() {
        const left = this.workspace.playhead * this.workspace.pixelsPerBeat - 15;
        this.shuttle.style.left = `${left}px`;
        this.playline.style.left = `${left + 12}px`;
    }


    onZoom() { this.redraw(); }

    onResize() { this.redraw(); }


    private emitEvent(action : "scrub" | "move", value : number) {
        this.dispatchEvent(new CustomEvent(action, {
            bubbles: false,
            composed: true,
            detail: { value }
        }));
    }

    private redraw() {
        this.innerHTML = '';
        this.style.width = `${this.workspace.pixelWidth}px`;

        for (let i=0; i<this.workspace.bars; i++) {
            const marker = document.createElement('div');
            marker.className = 'bar-marker';
            marker.style.width = `${this.workspace.pixelsPerBar}px`;
            this.append(marker);

            for (let b=0; b<this.workspace.beatsPerMeasure; b++) {
                const m2 = document.createElement('div');
                m2.className = 'beat-marker';
                m2.style.width = `${this.workspace.pixelsPerBeat}px`;
                m2.setAttribute('draggable', 'false');
                marker.append(m2);
            }

            const label = document.createElement('div');
            label.className = 'bar-label';
            label.innerHTML = `${i + 1}`;
            label.setAttribute('draggable', 'false');
            marker.append(label);
        }
        this.append(this.shuttle);
        this.append(this.playline);
        this.reposition();
    }
}
