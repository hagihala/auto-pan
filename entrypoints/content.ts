import { defineContentScript } from 'wxt/utils/define-content-script';
import type { CenterResponse, GeometryChangedMessage } from '@/utils/messages';
import { clampPan, gainCompensationFor, rotateX, rotateY } from '@/utils/pan-math';
import {
    defaultEnabled,
    defaultGainCompensation,
    defaultMultimonitor,
    defaultMultimonitor_all,
    defaultPan2d,
    defaultPanRate,
    limitRate,
    maxPanRate,
    minPanRate,
    type Settings,
    stepPanRate,
    storageKeys,
    value,
} from '@/utils/settings';

export default defineContentScript({
    matches: ['*://*/*'],
    runAt: 'document_start',
    allFrames: true,
    main() {
        function loadSettings() {
            chrome.storage.local.get(storageKeys, (data: Partial<Settings>) => {
                enabled = value(data.enabled, defaultEnabled);
                panRate = limitRate(data.panRate, defaultPanRate, minPanRate, maxPanRate, stepPanRate);
                pan2d = value(data.pan2d, defaultPan2d);
                multimonitor = value(data.multimonitor, defaultMultimonitor);
                multimonitor_all = value(data.multimonitor_all, defaultMultimonitor_all);
                gainCompensation = value(data.gainCompensation, defaultGainCompensation);

                setPannerOrStereoPanner();

                if (enabled) {
                    scanExistingMedia();
                    updatePan();
                } else {
                    resetPan();
                }
            });
        }

        function setPannerOrStereoPanner() {
            if (pan2d) {
                setPanner();
            } else {
                setStereoPanner();
            }
        }

        function setPanner() {
            if (panner) {
                if ('pan' in panner) {
                    // if panner is StereoPanner then
                    panner.disconnect();
                    const newPanner = createPanner();
                    for (const source of sources.values()) {
                        source.connect(newPanner);
                    }
                }
            } else {
                createPanner();
            }
        }

        function createPanner(): PannerNode {
            const newPanner = context.createPanner();
            newPanner.panningModel = 'HRTF';
            newPanner.distanceModel = 'linear';
            newPanner.connect(gain);
            panner = newPanner;
            return newPanner;
        }

        function setStereoPanner() {
            if (panner) {
                if ('positionX' in panner) {
                    // if panner is Panner then
                    panner.disconnect();
                    const newPanner = createStereoPanner();
                    for (const source of sources.values()) {
                        source.connect(newPanner);
                    }
                }
            } else {
                createStereoPanner();
            }
        }

        function createStereoPanner(): StereoPannerNode {
            const newPanner = context.createStereoPanner();
            newPanner.connect(gain);
            panner = newPanner;
            return newPanner;
        }

        function scanExistingMedia() {
            for (const media of document.querySelectorAll<HTMLMediaElement>('video, audio')) {
                attemptAttach(media);
            }
        }

        function observeMedia() {
            new MutationObserver((mutations) => {
                for (const mutation of mutations) {
                    for (const node of mutation.addedNodes) {
                        if (!(node instanceof Element)) {
                            continue;
                        }
                        if (node instanceof HTMLMediaElement) {
                            attemptAttach(node);
                        }
                        for (const media of node.querySelectorAll<HTMLMediaElement>('video, audio')) {
                            attemptAttach(media);
                        }
                    }
                }
            }).observe(document, { childList: true, subtree: true });
        }

        function attemptAttach(media: HTMLMediaElement) {
            if (!enabled || media.hasAttribute('_auto-pan') || sources.has(media)) {
                return;
            }

            context.resume().then(() => {
                setMediaElementSource(media);
            });

            // The element may not have a source yet; retry once it starts loading/playing.
            if (!media.hasAttribute('_auto-pan-pending')) {
                media.setAttribute('_auto-pan-pending', '');
                for (const event of ['loadstart', 'loadedmetadata', 'play']) {
                    media.addEventListener(event, () => attemptAttach(media), { once: true });
                }
            }
        }

        function setMediaElementSource(media: HTMLMediaElement) {
            if (panner && hasSrc(media) && isSameOriginMedia(media)) {
                media.setAttribute('_auto-pan', '');
                const source = context.createMediaElementSource(media);
                sources.set(media, source);
                source.connect(panner);
            }
        }

        function hasSrc(media: HTMLMediaElement): boolean {
            if (media.srcObject) {
                return true;
            }

            if (media.currentSrc && media.currentSrc !== '') {
                return true;
            }

            if (media.src && media.src !== '') {
                return true;
            }

            return false;
        }

        function isSameOriginMedia(media: HTMLMediaElement): boolean {
            if (media.srcObject) {
                return true;
            }

            if (isSameOriginUrl(media.currentSrc)) {
                return true;
            }

            if (isSameOriginUrl(media.src)) {
                return true;
            }

            return false;
        }

        function isSameOriginUrl(src: string): boolean {
            if (src && src !== '') {
                const url = new URL(src);
                if (url.protocol === 'blob:') {
                    return true;
                }
                return url.hostname === window.location.hostname;
            }
            return true;
        }

        function updatePan() {
            if (enabled) {
                try {
                    chrome.runtime
                        .sendMessage({ msg: 'GetCurrentWindow' })
                        .then((currentWindow: chrome.windows.Window) => {
                            updateWindowPan(currentWindow);
                        });
                } catch {
                    // service_worker not ready
                }
            } else {
                resetPan();
            }
        }

        function updateWindowPan(targetWindow: chrome.windows.Window) {
            if (
                panner &&
                targetWindow.state !== 'minimized' &&
                targetWindow.left !== undefined &&
                targetWindow.top !== undefined &&
                targetWindow.width !== undefined &&
                targetWindow.height !== undefined
            ) {
                const window_center_x = targetWindow.left + targetWindow.width / 2.0;
                const window_center_y = targetWindow.top + targetWindow.height / 2.0;

                if (multimonitor) {
                    chrome.runtime
                        .sendMessage({ msg: 'GetCenterPrimary', center_x: window_center_x, center_y: window_center_y })
                        .then((response: CenterResponse | undefined) => {
                            const screen_center_x = response
                                ? response.center_x
                                : screen.availLeft + screen.availWidth / 2.0;
                            const screen_center_y = response
                                ? response.center_y
                                : screen.availTop + screen.availHeight / 2.0;
                            const screen_width = response ? response.width : screen.availWidth;
                            const screen_height = response ? response.height : screen.availHeight;

                            applyPan(
                                window_center_x,
                                window_center_y,
                                screen_center_x,
                                screen_center_y,
                                screen_width,
                                screen_height,
                            );
                        });
                } else if (multimonitor_all) {
                    chrome.runtime
                        .sendMessage({
                            msg: 'GetCenterAll',
                            screen_left: screen.availLeft,
                            screen_top: screen.availTop,
                            screen_width: screen.availWidth,
                            screen_height: screen.availHeight,
                        })
                        .then((response: CenterResponse | undefined) => {
                            const screen_center_x = response
                                ? response.center_x
                                : screen.availLeft + screen.availWidth / 2.0;
                            const screen_center_y = response
                                ? response.center_y
                                : screen.availTop + screen.availHeight / 2.0;
                            const screen_width = response ? response.width : screen.availWidth;
                            const screen_height = response ? response.height : screen.availHeight;

                            applyPan(
                                window_center_x,
                                window_center_y,
                                screen_center_x,
                                screen_center_y,
                                screen_width,
                                screen_height,
                            );
                        });
                } else {
                    const screen_center_x = screen.availLeft + screen.availWidth / 2.0;
                    const screen_center_y = screen.availTop + screen.availHeight / 2.0;
                    const screen_width = screen.availWidth;
                    const screen_height = screen.availHeight;

                    applyPan(
                        window_center_x,
                        window_center_y,
                        screen_center_x,
                        screen_center_y,
                        screen_width,
                        screen_height,
                    );
                }
            }
        }

        function setGainCompensation(m: number) {
            gain.gain.value = gainCompensation ? gainCompensationFor(m) : 1.0;
        }

        function applyPan(
            window_center_x: number,
            window_center_y: number,
            screen_center_x: number,
            screen_center_y: number,
            screen_width: number,
            screen_height: number,
        ) {
            if (!panner) {
                return;
            }
            const s = clampPan(((window_center_x - screen_center_x) / (screen_width / 2.0)) * panRate);
            if ('pan' in panner) {
                panner.pan.value = s;
                setGainCompensation(Math.abs(s));
            } else {
                const t = clampPan(((window_center_y - screen_center_y) / (screen_height / 2.0)) * panRate);
                [panner.positionX.value, panner.positionY.value, panner.positionZ.value] = rotateX(
                    rotateY([0.0, 0.0, -1.0], s),
                    t,
                );
                setGainCompensation(Math.max(Math.abs(s), Math.abs(t))); // HRTF: approximate by lateral amount
            }
        }

        function resetPan() {
            if (panner) {
                if ('pan' in panner) {
                    panner.pan.value = 0.0;
                } else {
                    [panner.positionX.value, panner.positionY.value, panner.positionZ.value] = [0.0, 0.0, 0.0];
                }
            }
            gain.gain.value = 1.0;
        }

        let enabled = defaultEnabled;
        let panRate = defaultPanRate;
        let pan2d = defaultPan2d;
        let multimonitor = defaultMultimonitor;
        let multimonitor_all = defaultMultimonitor_all;
        let gainCompensation = defaultGainCompensation;
        const context = new AudioContext();
        const gain = context.createGain();
        gain.connect(context.destination);
        let panner: StereoPannerNode | PannerNode | undefined;
        const sources = new Map<HTMLMediaElement, MediaElementAudioSourceNode>();

        chrome.storage.onChanged.addListener(loadSettings);

        // background pings when the window bounds or display configuration change.
        chrome.runtime.onMessage.addListener((message: GeometryChangedMessage) => {
            if (message.msg === 'GeometryChanged') {
                updatePan();
            }
        });

        observeMedia();
        loadSettings();
    },
});
