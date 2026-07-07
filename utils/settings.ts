export interface Settings {
    enabled: boolean;
    panRate: number;
    pan2d: boolean;
    multimonitor: boolean;
    multimonitor_all: boolean;
    gainCompensation: boolean;
}

export const storageKeys: (keyof Settings)[] = [
    'enabled',
    'panRate',
    'pan2d',
    'multimonitor',
    'multimonitor_all',
    'gainCompensation',
];

export const defaultEnabled = true;

export const defaultPanRate = 1.6;
export const minPanRate = 0.05;
export const maxPanRate = 8.0;
export const stepPanRate = 0.05;

export const defaultPan2d = false;
export const defaultMultimonitor = false;
export const defaultMultimonitor_all = false;
export const defaultGainCompensation = true;

export function value<T>(value: T | undefined, defaultValue: T): T {
    return value === undefined ? defaultValue : value;
}

export function limitRate(
    value: unknown,
    defaultValue: number,
    minRate: number,
    maxRate: number,
    stepRate: number,
): number {
    return step(range(normalize(value, defaultValue), minRate, maxRate), stepRate);
}

function isNumber(value: unknown): boolean {
    return Number.isFinite(parseFloat(value as string));
}

function normalize(value: unknown, defaultValue: number): number {
    return isNumber(value) ? Number(value) : defaultValue;
}

function range(value: number, minRate: number, maxRate: number): number {
    return Math.min(Math.max(value, minRate), maxRate);
}

function step(value: number, stepRate: number): number {
    const step = 1.0 / stepRate;
    return Math.round(value * step) / step;
}
