import { defineBackground } from 'wxt/utils/define-background';
import type { BackgroundRequest, CenterResponse } from '@/utils/messages';

export default defineBackground(() => {
    chrome.runtime.onMessage.addListener((message: BackgroundRequest, sender, sendResponse) => {
        switch (message.msg) {
            case 'GetCurrentWindow': {
                const windowId = sender.tab?.windowId;
                if (windowId === undefined) {
                    return;
                }
                chrome.windows.get(windowId).then((response) => {
                    sendResponse(response);
                });
                break;
            }
            case 'GetCenterPrimary':
                chrome.system.display.getInfo().then((displays) => {
                    for (const display of displays) {
                        if (display.isPrimary) {
                            const response: CenterResponse = {
                                center_x: display.bounds.left + display.bounds.width / 2.0,
                                center_y: display.bounds.top + display.bounds.height / 2.0,
                                width: display.bounds.width,
                                height: display.bounds.height,
                            };
                            sendResponse(response);
                            return;
                        }
                    }

                    sendResponse(undefined); // primary display not found
                });
                break;
            case 'GetCenterAll':
                chrome.system.display.getInfo().then((displays) => {
                    let left = message.screen_left;
                    let top = message.screen_top;
                    let right = message.screen_left + message.screen_width;
                    let bottom = message.screen_top + message.screen_height;
                    for (const display of displays) {
                        left = Math.min(left, display.bounds.left);
                        top = Math.min(top, display.bounds.top);
                        right = Math.max(right, display.bounds.left + display.bounds.width);
                        bottom = Math.max(bottom, display.bounds.top + display.bounds.height);
                    }
                    const response: CenterResponse = {
                        center_x: (left + right) / 2.0,
                        center_y: (top + bottom) / 2.0,
                        width: Math.abs(left) + Math.abs(right),
                        height: Math.abs(top) + Math.abs(bottom),
                    };
                    sendResponse(response);
                });
                break;
        }
        return true;
    });

    function notifyTabs(tabs: chrome.tabs.Tab[]) {
        for (const tab of tabs) {
            if (tab.id === undefined) {
                continue;
            }
            chrome.tabs.sendMessage(tab.id, { msg: 'GeometryChanged' }).catch(() => {}); // no content script / restricted page
        }
    }

    // Window moved or resized (committed): recompute pan for tabs in that window.
    chrome.windows.onBoundsChanged.addListener((window) => {
        chrome.tabs.query({ windowId: window.id }).then(notifyTabs);
    });

    // Display configuration changed: the multi-monitor reference moves, so recompute for all tabs.
    chrome.system.display.onDisplayChanged.addListener(() => {
        chrome.tabs.query({}).then(notifyTabs);
    });
});
