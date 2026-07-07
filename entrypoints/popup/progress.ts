export interface HoldState {
    holdTimeout?: ReturnType<typeof setTimeout>;
    done: boolean;
}

export function startProgress(div: HTMLElement, progressClass: string, doneClass: string, state: HoldState) {
    clearTimeout(state.holdTimeout);
    div.classList.add(progressClass);
    div.classList.remove(doneClass);
    state.done = false;

    state.holdTimeout = setTimeout(() => {
        div.classList.remove(progressClass);
        div.classList.add(doneClass);
        state.done = true;
    }, 1000);
}

export function endProgress(
    div: HTMLElement,
    progressClass: string,
    doneClass: string,
    state: HoldState,
    callback?: () => void,
) {
    clearTimeout(state.holdTimeout);
    div.classList.remove(progressClass, doneClass);
    if (callback && state.done) {
        callback();
    }
    state.done = false;
}
