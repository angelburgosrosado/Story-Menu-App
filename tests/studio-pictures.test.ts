import { describe, expect, it } from 'vitest';
import { drawnFrame } from '../studio/pictures';

/** A mid-gray picture, with bands painted in from every edge */
const picture = (bands: [number, number][], w = 400, h = 300, sides = 'ltrb') => {
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const depth = Math.min(...[...sides].map(s => ({ l: x, t: y, r: w - 1 - x, b: h - 1 - y })[s]!));
        let [shade, end] = [120, 0];
        for (const [size, tone] of bands) { end += size; if (depth < end) { shade = tone; break; } }
        data.fill(shade, (y * w + x) * 4, (y * w + x) * 4 + 3);
    }
    return drawnFrame(data, w, h);
};

describe('a frame drawn inside the picture', () => {
    it('is found when a black line runs inside a white margin on all four sides', () => {
        const found = picture([[8, 250], [3, 10]])!;
        for (const side of Object.values(found)) { expect(side).toBeGreaterThanOrEqual(11); expect(side).toBeLessThanOrEqual(14); }
    });
    it('is found when the line has soft edges', () => {
        expect(picture([[8, 250], [1, 130], [3, 10], [1, 60]])).not.toBeNull();
    });
    it('is found when the line runs along the very edge', () => {
        expect(picture([[4, 10]])).not.toBeNull();
    });
    it('is not mistaken for ordinary pictures', () => {
        expect(picture([])).toBeNull();
        expect(picture([[400, 250]])).toBeNull(); // a blank background, like a character sheet
        expect(picture([[400, 10]])).toBeNull(); // night
        expect(picture([[8, 250]])).toBeNull(); // snow or sky at the edge, no line
        expect(picture([[8, 250], [3, 10]], 400, 300, 'ltr')).toBeNull(); // a doorway, open at the bottom
        expect(picture([[60, 250], [3, 10]])).toBeNull(); // a window well inside the picture
    });
});
