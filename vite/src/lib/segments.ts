/**
 * Spread items across layout segments in order. Extra items go to the first
 * segments so a rail never starts with an empty slot.
 */
export function splitSegments<T>(items: readonly T[], segmentCount: number): T[][] {
    if (segmentCount <= 1 || items.length === 0) {
        return [items.slice()];
    }

    const base = Math.floor(items.length / segmentCount);
    let extra = items.length % segmentCount;
    const segments: T[][] = [];
    let cursor = 0;

    for (let index = 0; index < segmentCount; index++) {
        const size = base + (extra > 0 ? 1 : 0);
        if (extra > 0) {
            extra--;
        }

        segments.push(items.slice(cursor, cursor + size));
        cursor += size;
    }

    return segments;
}
