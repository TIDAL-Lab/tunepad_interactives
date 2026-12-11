/*
 * TunePad
 */
import html from './dial.module.html';
import styles from './dial.module.css' with { type: 'css' };
import cssDefs from './definitions.module.css' with { type: 'css' };

import { toNum } from './workspace';

/**
 * Effects dial widget used by the recording studio
 */
export class TrackDial extends HTMLElement {

    static observedAttributes = [ "min", "max", "value", "name" ];

    static readonly ELEMENT = "track-dial";

    /** all of the HTML elements for the clip are contained within a shadow DOM */
    private root: ShadowRoot;

    /** size of the dial in SVG coordinates */
    private width = 100;
    private height = 120;

    /** minimum possible value of the dial */
    get minValue(): number { return this.attribToNum('min', 0.0); }

    /** maximum possible value of the dial */
    get maxValue(): number { return this.attribToNum('max', 1.0); }

    /** range of the dial from min to max */
    get range(): number { return this.maxValue - this.minValue; }

    /** radius of the track */
    private readonly trackRadius = 39;

    /** radius of the knob */
    private readonly knobRadius = 27;

    /** angular sweep of the dial in radians */
    private readonly sweep = 3 * Math.PI / 2;

    /** current value of the dial */
    get value(): number { return this.attribToNum('value', 0.0); }
    get normalizedValue(): number { return clamp((this.value - this.minValue) / this.range, 0.0, 1.0); }


    /** draw indicator arc from the center outward? */
    get centered(): boolean { return this.getAttribute('center') === 'true'; }


    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });
        this.root.adoptedStyleSheets.push(cssDefs, styles);
        this.root.innerHTML = html;
    }


    connectedCallback() {
        let dragging = false;
        let touchY = -1;

        const knob = this.root.querySelector('.dial-knob') as SVGCircleElement;

        const overlay = this.root.querySelector('#overlay') as SVGCircleElement;
        overlay.addEventListener("pointerdown", e => {
            dragging = true;
            touchY = e.clientY;
            knob.setAttribute('fill', "#ccc");
        });

        document.querySelector("body")?.addEventListener("pointerup", e => {
            (e.target as HTMLElement).style.removeProperty("touch-action");
            if (dragging) this.emitEvent('changed');
            knob.setAttribute('fill', "none");
            dragging = false;
        });

        document.querySelector("body")?.addEventListener("pointermove", e => {
            // prevent scroll on iOS
            e.preventDefault();
            (e.target as HTMLElement).style.touchAction = "none";

            if (dragging) {
                const deltaY = touchY - e.clientY;
                touchY = e.clientY;
                const nv = this.value + deltaY / 50.0;
                this.setAttribute('value', `${this.clampValue(nv)}`);
                this.emitEvent('adjusted');
                this.redraw();
            }
        });

        this.redraw();
    }

    disconnectedCallback() { }

    attributeChangedCallback(name: string, oldValue: string, newValue: string) {
        if (newValue === oldValue) {
            return;
        } else {
            this.redraw();
        }
    }

    private emitEvent(action : string) {
        const value = this.value;
        this.dispatchEvent(new CustomEvent(action, {
            bubbles: false,
            composed: true,
            detail: { value }
        }));
    }

    private describeArc(
        r : number,
        startAngle : number,
        endAngle : number,
        large : boolean) : string 
    {
        const sx = r * Math.cos(endAngle);
        const sy = r * Math.sin(endAngle);
        const ex = r * Math.cos(startAngle);
        const ey = r * Math.sin(startAngle);
        //int large = (endAngle >= pi) ? 1 : 0;
        return ["M", ex, ey, "A", r, r, 0, large ? 1 : 0, 1, sx, sy].join(" ");
    }


    private redraw() {
        const nv = this.normalizedValue;

        const track = this.root.querySelector('.dial-track') as SVGPathElement;
        track.setAttribute('d', this.describeArc(this.trackRadius, 0, this.sweep, true));

        const line = this.root.querySelector('.dial-pointer') as SVGLineElement;
        line.setAttribute("x1", "0");
        line.setAttribute("y1", "0");
        line.setAttribute("x2", `${this.polarX(nv, this.knobRadius - 2)}`);
        line.setAttribute("y2", `${this.polarY(nv, this.knobRadius - 2)}`);

        const arc = this.root.querySelector('.dial-track-fill') as SVGPathElement;
        const anchor = this.centered ? 0.5 : 0.0;
        const sa = (nv < anchor) ? nv : anchor;
        const ea = (nv < anchor) ? anchor : nv;
        const large = !this.centered && (ea * this.sweep >= Math.PI);
        arc.setAttribute('d', this.describeArc(this.trackRadius, sa * this.sweep, ea * this.sweep, large));

        const name = this.root.querySelector('.dial-text') as SVGTextElement;
        name.innerHTML = this.getAttribute('name') ?? '';
    }


    private polarX(v : number, r: number) { return r * Math.cos(v * this.sweep); }
    private polarY(v : number, r: number) { return r * Math.sin(v * this.sweep); }


    private attribToNum(attrib : string, defValue : number) {
        if (this.hasAttribute(attrib)) {
            return toNum(this.getAttribute(attrib), defValue);
        } else {
            return defValue;
        }
    }

    private clampValue(v : number) {
        return clamp(v, this.minValue, this.maxValue);
    }
}


function clamp(v : number, minV : number, maxV : number) {
    return Math.max(minV, Math.min(maxV, v));
}