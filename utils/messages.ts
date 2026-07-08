// Message protocol between the content script and the background service worker.
// The wire shape must stay stable across extension updates: a page loaded with an
// old content script may message a new background worker after an update.

export interface GetCurrentWindowRequest {
    msg: 'GetCurrentWindow';
}

export interface GetCenterPrimaryRequest {
    msg: 'GetCenterPrimary';
    center_x: number;
    center_y: number;
}

export interface GetCenterAllRequest {
    msg: 'GetCenterAll';
    screen_left: number;
    screen_top: number;
    screen_width: number;
    screen_height: number;
}

export type BackgroundRequest = GetCurrentWindowRequest | GetCenterPrimaryRequest | GetCenterAllRequest;

export interface CenterResponse {
    center_x: number;
    center_y: number;
    width: number;
    height: number;
}

// Sent by the background worker when window bounds or the display configuration change.
export interface GeometryChangedMessage {
    msg: 'GeometryChanged';
}
