/*
 * TunePad
 */

import { TrackWorkspace } from "./workspace";

export class TrackRuler extends HTMLElement {

    static readonly ELEMENT = "track-ruler";

    private workspace! : TrackWorkspace;

    /** parent element for the ruler */
    private root : HTMLDivElement;

    /** graspable playhead handle */
    private shuttle : HTMLDivElement;


    constructor() {
        super();
        this.root = document.createElement('div');
        this.root.className = 'daw-ruler';

        this.shuttle = document.createElement('div');
        this.shuttle.className = 'shuttle';

        this.append(this.root);
    }


    connectedCallback() {
        this.workspace = document.querySelector('track-workspace') as TrackWorkspace;

        this.redraw();

        let down = false;
        let lastX = 0;
        let pos = 0;

        this.root.addEventListener('pointerdown', e => {
            const bcr = this.root.getBoundingClientRect();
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
        this.shuttle.style.left = `${this.workspace.playhead * this.workspace.pixelsPerBeat - 15}px`;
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
        this.root.innerHTML = '';
        this.root.style.width = `${this.workspace.pixelWidth}px`;

        for (let i=0; i<this.workspace.bars; i++) {
            const marker = document.createElement('div');
            marker.className = 'bar-marker';
            marker.style.width = `${this.workspace.pixelsPerBar}px`;
            this.root.append(marker);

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
        this.root.append(this.shuttle);
        this.reposition();
    }
}
