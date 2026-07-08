import { limitRate, value } from '@/utils/settings';
import { endProgress, type HoldState, startProgress } from './progress';

export function createRow(rowClass: string): HTMLDivElement {
    const div = document.createElement('div');
    div.classList.add(rowClass);
    return div;
}

export function createLabel(cellClass: string, label = ''): HTMLDivElement {
    const div = document.createElement('div');
    div.classList.add(cellClass);
    div.innerHTML = label;
    return div;
}

export function createToggle(
    cellClass: string,
    toggleClass: string,
    labelClass: string,
    key: string,
    checked: boolean | undefined,
    defaultValue: boolean,
): { div: HTMLDivElement; input: HTMLInputElement } {
    const div = document.createElement('div');
    div.classList.add(cellClass);

    const input = document.createElement('input');
    input.id = key;
    input.classList.add(toggleClass);
    input.type = 'checkbox';
    input.checked = value(checked, defaultValue);

    input.setAttribute('defaultValue', String(defaultValue));
    input.addEventListener('change', () => {
        chrome.storage.local.set({ [key]: input.checked });
    });
    div.appendChild(input);

    const label = document.createElement('label');
    label.classList.add(labelClass);
    label.setAttribute('for', key);
    div.appendChild(label);

    return { div, input };
}

export function createNumberStepInput(
    cellClass: string,
    inputClass: string,
    key: string,
    initialValue: number | undefined,
    defaultValue: number,
    minRate: number,
    maxRate: number,
    stepRate: number,
): HTMLDivElement {
    const div = document.createElement('div');
    div.classList.add(cellClass);

    const input = document.createElement('input');
    input.id = key;
    input.classList.add(inputClass);
    input.type = 'number';
    input.value = String(limitRate(initialValue, defaultValue, minRate, maxRate, stepRate));
    input.setAttribute('defaultValue', String(defaultValue));
    input.min = String(minRate);
    input.max = String(maxRate);
    input.step = String(stepRate);
    input.addEventListener('change', () => {
        chrome.storage.local.set({ [key]: limitRate(input.value, defaultValue, minRate, maxRate, stepRate) });
    });
    div.appendChild(input);

    return div;
}

const state: HoldState = { done: false };

export function registerResetButton(
    resetButton: HTMLInputElement,
    progressDiv: HTMLElement,
    progressClass: string,
    doneClass: string,
    toggleClass: string,
    inputClass: string,
) {
    const reset = () => resetSettings(toggleClass, inputClass);

    resetButton.addEventListener('mousedown', () => startProgress(progressDiv, progressClass, doneClass, state));
    resetButton.addEventListener('touchstart', () => startProgress(progressDiv, progressClass, doneClass, state));

    resetButton.addEventListener('mouseleave', () => endProgress(progressDiv, progressClass, doneClass, state));
    resetButton.addEventListener('touchmove', (event) => {
        const touch = event.touches[0];
        if (touch === undefined) {
            return;
        }
        const target = document.elementFromPoint(touch.clientX, touch.clientY);
        if (target !== resetButton) {
            endProgress(progressDiv, progressClass, doneClass, state);
        }
    });
    resetButton.addEventListener('touchcancel', () => endProgress(progressDiv, progressClass, doneClass, state));

    resetButton.addEventListener('mouseup', () => endProgress(progressDiv, progressClass, doneClass, state, reset));
    resetButton.addEventListener('touchend', (event) => {
        event.preventDefault();
        endProgress(progressDiv, progressClass, doneClass, state, reset);
    });
}

function resetSettings(toggleClass: string, inputClass: string) {
    for (const input of document.body.querySelectorAll<HTMLInputElement>(`input.${toggleClass}`)) {
        input.checked = input.getAttribute('defaultValue') === 'true';
    }

    for (const input of document.body.querySelectorAll<HTMLInputElement>(`input.${inputClass}`)) {
        input.value = input.getAttribute('defaultValue') ?? '';
    }

    chrome.storage.local.clear();
}
