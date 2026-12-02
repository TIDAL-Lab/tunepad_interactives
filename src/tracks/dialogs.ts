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


function setHTML(parent : HTMLElement, selector : string, content : string) {
    const e = parent.querySelector(selector);
    if (e) e.innerHTML = content;
}

