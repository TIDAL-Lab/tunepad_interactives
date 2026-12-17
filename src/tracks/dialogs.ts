/*
 * TunePad
 *
 * Michael S. Horn
 * Northwestern University
 * michael-horn@northwestern.edu
 *
 * This project was funded by the National Science Foundation (grant DRL-1612619).
 * Any opinions, findings and conclusions or recommendations expressed in this
 * material are those of the author(s) and do not necessarily reflect the views
 * of the National Science Foundation (NSF).
 */
import messageHTML from './message-dialog.module.html';
import showHideHTML from './showhide-dialog.module.html';

import { TrackControls } from './track';

/**
 * Message dialog
 */
export function showMessageDialog(message : string) {

    const dialog = document.createElement('dialog') as HTMLDialogElement;
    dialog.innerHTML = messageHTML;
    setHTML(dialog, '.message', message)
    document.body.append(dialog);
    dialog.showModal();

    dialog.addEventListener('click', (event) => {
        dialog.close();
        dialog.remove();
        /*
        const r = dialog.getBoundingClientRect();
        const cx = event.clientX;
        const cy = event.clientY;
        if (cy < r.top || cy > r.bottom || cx < r.left || cx > r.right) {
            dialog.close();
            dialog.remove();
        }
        */
    });
}


export function showTracksDialog(trackList : any) {
    const dialog = document.createElement('dialog') as HTMLDialogElement;
    dialog.innerHTML = showHideHTML;
    document.body.append(dialog);
    dialog.showModal();
    dialog.addEventListener('click', (event) => {
        const r = dialog.getBoundingClientRect();
        const cx = event.clientX;
        const cy = event.clientY;
        if (cy < r.top || cy > r.bottom || cx < r.left || cx > r.right) {
            dialog.close();
            dialog.remove();
        }
    });
    dialog.querySelector('.close-button')?.addEventListener('click', e => {
        dialog.close();
        dialog.remove();
    });
    dialog.querySelector('.confirm-button')?.addEventListener('click', e => {
        dialog.close();
        dialog.remove();
    });


    const list = dialog.querySelector('.track-list') as HTMLUListElement;
    const anchor = dialog.querySelector('.button-container') as HTMLElement;
    const addButton = dialog.querySelector('.add-button') as HTMLButtonElement;

    trackList.forEach((track : TrackControls) => {
        const item = document.createElement('li');
        item.classList.add('track-item');
        const html = `
        <tunepad-icon icon="${track.icon}"></tunepad-icon>
        <div class="title" style="touch-action: none;">${track.name}</div>
        <div class="duration">(${track.duration} beats)</div>
        <input class="checkbox" ${track.visible ? "checked " : ""}type="checkbox" style="touch-action: none;">
        `;
        item.innerHTML = html;
        item.querySelector('input')?.addEventListener('change', e => {
            const checked = (e.target as HTMLInputElement).checked;
            if (checked) {
                track.removeAttribute('hidden');
                track.clips.classList.remove('hidden');
            } else {
                track.setAttribute('hidden', 'true');
                track.clips.classList.add('hidden');
            }
        });
        list.insertBefore(item, anchor);
    });
}


function setHTML(parent : HTMLElement, selector : string, content : string) {
    const e = parent.querySelector(selector);
    if (e) e.innerHTML = content;
}

