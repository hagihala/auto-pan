import { describe, expect, it } from 'vitest';
import { limitRate, value } from './settings';

describe('value', () => {
    it('returns the default when undefined', () => {
        expect(value(undefined, true)).toBe(true);
        expect(value(undefined, 1.6)).toBe(1.6);
    });

    it('keeps falsy-but-defined values', () => {
        expect(value(false, true)).toBe(false);
        expect(value(0, 1.6)).toBe(0);
    });
});

describe('limitRate', () => {
    const limit = (v: unknown) => limitRate(v, 1.6, 0.05, 8.0, 0.05);

    it('passes through in-range numbers', () => {
        expect(limit(1.6)).toBe(1.6);
        expect(limit(0.05)).toBe(0.05);
        expect(limit(8.0)).toBe(8.0);
    });

    it('accepts numeric strings (values coming from <input>)', () => {
        expect(limit('1.6')).toBe(1.6);
        expect(limit('0.2')).toBe(0.2);
    });

    it('falls back to the default for non-numeric input', () => {
        expect(limit(undefined)).toBe(1.6);
        expect(limit('abc')).toBe(1.6);
        expect(limit('')).toBe(1.6);
        expect(limit(null)).toBe(1.6);
    });

    it('clamps to min/max', () => {
        expect(limit(-3)).toBe(0.05);
        expect(limit(0)).toBe(0.05);
        expect(limit(100)).toBe(8.0);
    });

    it('rounds to the step', () => {
        expect(limit(1.63)).toBe(1.65);
        expect(limit(1.62)).toBe(1.6);
        expect(limit(0.07)).toBe(0.05);
    });
});
