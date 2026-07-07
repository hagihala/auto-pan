import(chrome.runtime.getURL('common.js')).then(common => {
    main(common);
});

function main(common) {
    function loadSettings() {
        chrome.storage.local.get(common.storage, data => {
            enabled = common.value(data.enabled, common.defaultEnabled);
            panRate = common.limitRate(data.panRate, common.defaultPanRate, common.minPanRate, common.maxPanRate, common.stepPanRate);
            pan2d = common.value(data.pan2d, common.defaultPan2d);
            multimonitor = common.value(data.multimonitor, common.defaultMultimonitor);
            multimonitor_all = common.value(data.multimonitor_all, common.defaultMultimonitor_all);
            gainCompensation = common.value(data.gainCompensation, common.defaultGainCompensation);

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
            if (panner.pan) { // if panner is StereoPanner then
                panner.disconnect();
                createPanner();
                for (const source of sources.values()) {
                    source.connect(panner);
                }
            }
        } else {
            createPanner();
        }
    }

    function createPanner() {
        panner = context.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'linear';
        panner.connect(gain);
    }

    function setStereoPanner() {
        if (panner) {
            if (panner.positionX) { // if panner is Panner then
                panner.disconnect();
                createStereoPanner();
                for (const source of sources.values()) {
                    source.connect(panner);
                }
            }
        } else {
            createStereoPanner();
        }
    }

    function createStereoPanner() {
        panner = context.createStereoPanner();
        panner.connect(gain);
    }

    function scanExistingMedia() {
        for (const media of document.querySelectorAll('video, audio')) {
            attemptAttach(media);
        }
    }

    function observeMedia() {
        new MutationObserver(mutations => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeType !== Node.ELEMENT_NODE) {
                        continue;
                    }
                    if (node.matches('video, audio')) {
                        attemptAttach(node);
                    }
                    for (const media of node.querySelectorAll('video, audio')) {
                        attemptAttach(media);
                    }
                }
            }
        }).observe(document, { childList: true, subtree: true });
    }

    function attemptAttach(media) {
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

    function setMediaElementSource(media) {
        if (hasSrc(media) && isSameOriginMedia(media)) {
            media.setAttribute('_auto-pan', '');
            const source = context.createMediaElementSource(media);
            sources.set(media, source);
            source.connect(panner);
        }
    }

    function hasSrc(media) {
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

    function isSameOriginMedia(media) {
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

    function isSameOriginUrl(src) {
        if (src && src !== '') {
            const url = new URL(src);
            if (url.protocol === 'blob:') {
                return true;
            } else if (url.hostname === window.location.hostname) {
                return true;
            } else {
                return false;
            }
        } else {
            return true;
        }
    }

    function updatePan() {
        if (enabled) {
            try {
                chrome.runtime.sendMessage({ msg: 'GetCurrentWindow' }).then(currentWindow => {
                    updateWindowPan(currentWindow);
                });
            } catch {
                // service_worker not ready
            }
        } else {
            resetPan();
        }
    }

    function updateWindowPan(targetWindow) {
        if (panner && targetWindow.state !== 'minimized') {
            const window_center_x = targetWindow.left + targetWindow.width / 2.0;
            const window_center_y = targetWindow.top + targetWindow.height / 2.0;

            if (multimonitor) {
                chrome.runtime.sendMessage({ msg: 'GetCenterPrimary', center_x: window_center_x, center_y: window_center_y }).then(responce => {
                    const screen_center_x = responce ? responce.center_x : screen.availLeft + screen.availWidth / 2.0;
                    const screen_center_y = responce ? responce.center_y : screen.availTop + screen.availHeight / 2.0;
                    const screen_width = responce ? responce.width : screen.availWidth;
                    const screen_height = responce ? responce.height : screen.availHeight;

                    applyPan(window_center_x, window_center_y, screen_center_x, screen_center_y, screen_width, screen_height);
                });
            } else if (multimonitor_all) {
                chrome.runtime.sendMessage({ msg: 'GetCenterAll', screen_left: screen.availLeft, screen_top: screen.availTop, screen_width: screen.availWidth, screen_height: screen.availHeight }).then(responce => {
                    const screen_center_x = responce ? responce.center_x : screen.availLeft + screen.availWidth / 2.0;
                    const screen_center_y = responce ? responce.center_y : screen.availTop + screen.availHeight / 2.0;
                    const screen_width = responce ? responce.width : screen.availWidth;
                    const screen_height = responce ? responce.height : screen.availHeight;

                    applyPan(window_center_x, window_center_y, screen_center_x, screen_center_y, screen_width, screen_height);
                });
            } else {
                const screen_center_x = screen.availLeft + screen.availWidth / 2.0;
                const screen_center_y = screen.availTop + screen.availHeight / 2.0;
                const screen_width = screen.availWidth;
                const screen_height = screen.availHeight;

                applyPan(window_center_x, window_center_y, screen_center_x, screen_center_y, screen_width, screen_height);
            }
        }
    }

    function clampPan(value) {
        return Math.min(1.0, Math.max(-1.0, value));
    }

    // At extreme pan, StereoPanner sums the opposite channel into one output, so the combined
    // signal can clip and distort. Attenuate by the pan amount m ([0,1]) to prevent clipping even
    // in the worst case (highly correlated source): 1.0x at center (m=0), 0.5x at full pan (m=1).
    function setGainCompensation(m) {
        gain.gain.value = gainCompensation ? 1.0 / (1.0 + Math.sin(m * Math.PI / 2.0)) : 1.0;
    }

    function applyPan(window_center_x, window_center_y, screen_center_x, screen_center_y, screen_width, screen_height) {
        const s = clampPan((window_center_x - screen_center_x) / (screen_width / 2.0) * panRate);
        if (panner.pan) {
            panner.pan.value = s;
            setGainCompensation(Math.abs(s));
        } else {
            const t = clampPan((window_center_y - screen_center_y) / (screen_height / 2.0) * panRate);
            [panner.positionX.value, panner.positionY.value, panner.positionZ.value] = rotateX(rotateY([0.0, 0.0, -1.0], s), t);
            setGainCompensation(Math.max(Math.abs(s), Math.abs(t))); // HRTF: approximate by lateral amount
        }
    }

    function resetPan() {
        if (panner) {
            if (panner.pan) {
                panner.pan.value = 0.0;
            } else {
                [panner.positionX.value, panner.positionY.value, panner.positionZ.value] = [0.0, 0.0, 0.0];
            }
        }
        gain.gain.value = 1.0;
    }

    function rotateX(p, s) {
        return [
            p[0],
            p[1] * Math.cos(s) + p[2] * Math.sin(s),
            p[1] * -Math.sin(s) + p[2] * Math.cos(s)
        ];
    }

    function rotateY(p, s) {
        return [
            p[0] * Math.cos(s) + p[2] * -Math.sin(s),
            p[1],
            p[0] * Math.sin(s) + p[2] * Math.cos(s)
        ];
    }

    let enabled = common.defaultEnabled;
    let panRate = common.defaultPanRate;
    let pan2d = common.defaultPan2d;
    let multimonitor = common.defaultMultimonitor;
    let multimonitor_all = common.defaultMultimonitor_all;
    let gainCompensation = common.defaultGainCompensation;
    let context = new AudioContext();
    let gain = context.createGain();
    gain.connect(context.destination);
    let panner;
    let sources = new Map();

    chrome.storage.onChanged.addListener(loadSettings);

    // background pings when the window bounds or display configuration change.
    chrome.runtime.onMessage.addListener(message => {
        if (message.msg === 'GeometryChanged') {
            updatePan();
        }
    });

    observeMedia();
    loadSettings();
}