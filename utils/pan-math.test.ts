import { describe, expect, it } from 'vitest';
import { clampPan, gainCompensationFor, rotateX, rotateY, type Vec3 } from './pan-math';

describe('clampPan', () => {
    it('passes through values in [-1, 1]', () => {
        expect(clampPan(0)).toBe(0);
        expect(clampPan(0.5)).toBe(0.5);
        expect(clampPan(-1)).toBe(-1);
        expect(clampPan(1)).toBe(1);
    });

    it('clamps overflow on both sides', () => {
        expect(clampPan(1.5)).toBe(1);
        expect(clampPan(-2)).toBe(-1);
    });
});

describe('gainCompensationFor', () => {
    it('is 1.0 at center and 0.5 at full pan', () => {
        expect(gainCompensationFor(0)).toBe(1.0);
        expect(gainCompensationFor(1)).toBeCloseTo(0.5, 12);
    });

    it('decreases monotonically with pan amount', () => {
        let previous = gainCompensationFor(0);
        for (let m = 0.1; m <= 1.0; m += 0.1) {
            const current = gainCompensationFor(m);
            expect(current).toBeLessThan(previous);
            previous = current;
        }
    });
});

describe('rotateX / rotateY', () => {
    const forward: Vec3 = [0.0, 0.0, -1.0];

    const expectVec = (actual: Vec3, expected: Vec3) => {
        expect(actual[0]).toBeCloseTo(expected[0], 12);
        expect(actual[1]).toBeCloseTo(expected[1], 12);
        expect(actual[2]).toBeCloseTo(expected[2], 12);
    };

    it('is the identity at s = 0', () => {
        expectVec(rotateX(forward, 0), forward);
        expectVec(rotateY(forward, 0), forward);
    });

    it('rotateY moves the forward vector to the side at s = ±π/2', () => {
        expectVec(rotateY(forward, Math.PI / 2), [1.0, 0.0, 0.0]);
        expectVec(rotateY(forward, -Math.PI / 2), [-1.0, 0.0, 0.0]);
    });

    it('rotateX moves the forward vector vertically at s = ±π/2', () => {
        expectVec(rotateX(forward, Math.PI / 2), [0.0, -1.0, 0.0]);
        expectVec(rotateX(forward, -Math.PI / 2), [0.0, 1.0, 0.0]);
    });
});
