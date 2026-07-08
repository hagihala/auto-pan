export type Vec3 = [number, number, number];

export function clampPan(value: number): number {
    return Math.min(1.0, Math.max(-1.0, value));
}

// At extreme pan, StereoPanner sums the opposite channel into one output, so the combined
// signal can clip and distort. Attenuate by the pan amount m ([0,1]) to prevent clipping even
// in the worst case (highly correlated source): 1.0x at center (m=0), 0.5x at full pan (m=1).
export function gainCompensationFor(m: number): number {
    return 1.0 / (1.0 + Math.sin((m * Math.PI) / 2.0));
}

export function rotateX(p: Vec3, s: number): Vec3 {
    return [p[0], p[1] * Math.cos(s) + p[2] * Math.sin(s), p[1] * -Math.sin(s) + p[2] * Math.cos(s)];
}

export function rotateY(p: Vec3, s: number): Vec3 {
    return [p[0] * Math.cos(s) + p[2] * -Math.sin(s), p[1], p[0] * Math.sin(s) + p[2] * Math.cos(s)];
}
