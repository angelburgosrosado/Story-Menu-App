/** Photos, drawings and sound, turned into the sizes and formats the app sends and keeps. */
import type { Area } from './types';

export const toDataUrl = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});
export const toBase64 = async (blob: Blob): Promise<string> => (await toDataUrl(blob)).split(',')[1] || '';

type Sides = { left: number; top: number; right: number; bottom: number };

/** Drawing services sometimes add their own comic frame: a thin black line on all four sides, often inside a white margin. Returns how much to cut off. */
export const drawnFrame = (data: Uint8ClampedArray, width: number, height: number): Sides | null => {
    const inset = (length: number, across: number, pixel: (depth: number, along: number) => number): number | null => {
        const from = Math.round(across * 0.1);
        const share = (depth: number, test: (shade: number) => boolean) => {
            let hits = 0;
            for (let along = from; along < across - from; along++) {
                const at = pixel(depth, along) * 4;
                if (test((data[at] + data[at + 1] + data[at + 2]) / 3)) hits++;
            }
            return hits / (across - 2 * from);
        };
        const isLight = (depth: number) => share(depth, shade => shade > 200) > 0.85;
        const isDark = (depth: number) => share(depth, shade => shade < 90) > 0.85;
        const [deepest, soft] = [Math.round(length * 0.05), Math.max(2, Math.round(length * 0.008))];
        let depth = 0;
        while (depth < deepest && isLight(depth)) depth++;
        const margin = depth;
        while (depth < margin + soft && !isDark(depth)) depth++;
        if (depth >= deepest || !isDark(depth)) return null;
        while (depth < deepest && isDark(depth)) depth++;
        // A thicker band than this is part of the picture
        return depth >= deepest ? null : depth + Math.ceil(soft / 2);
    };
    const left = inset(width, height, (d, a) => a * width + d);
    const right = inset(width, height, (d, a) => a * width + width - 1 - d);
    const top = inset(height, width, (d, a) => d * width + a);
    const bottom = inset(height, width, (d, a) => (height - 1 - d) * width + a);
    return left && right && top && bottom ? { left, top, right, bottom } : null;
};

/** Redraws a picture as a JPEG no longer than `longest`. This also drops the location and camera details stored in a photo. */
export const shrink = async (source: Blob, longest: number, quality = 0.88, cutFrame = false): Promise<Blob> => {
    const url = URL.createObjectURL(source);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const scale = Math.min(1, longest / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const { width, height } = canvas;
        ctx.drawImage(img, 0, 0, width, height);
        const frame = cutFrame && drawnFrame(ctx.getImageData(0, 0, width, height).data, width, height);
        if (frame) {
            // What is left is enlarged to the same size, so the shape of the picture stays the same
            const kept = Math.min((width - frame.left - frame.right) / width, (height - frame.top - frame.bottom) / height);
            const x = (width + frame.left - frame.right - width * kept) / 2;
            const y = (height + frame.top - frame.bottom - height * kept) / 2;
            ctx.drawImage(img, x / scale, y / scale, width * kept / scale, height * kept / scale, 0, 0, width, height);
        }
        const out = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (!out) throw new Error('The picture could not be read.');
        return out;
    } finally {
        URL.revokeObjectURL(url);
    }
};

/** A close-up of one area. Small ones are enlarged, because drawing services overlook faces that are only a few pixels wide. */
export const cutOut = async (source: Blob, { x, y, w, h }: Area, longest: number): Promise<Blob> => {
    const picture = await createImageBitmap(source);
    try {
        const [width, height] = [Math.max(1, w * picture.width), Math.max(1, h * picture.height)];
        const scale = longest / Math.max(width, height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(picture, x * picture.width, y * picture.height, width, height, 0, 0, canvas.width, canvas.height);
        const out = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
        if (!out) throw new Error('The picture could not be read.');
        return out;
    } finally { picture.close(); }
};

export const sizeOf = async (picture: Blob): Promise<{ width: number; height: number }> => {
    const bitmap = await createImageBitmap(picture), { width, height } = bitmap;
    bitmap.close();
    return { width, height };
};

/** iPhone photos (HEIC) only open in some browsers, so they are converted first. */
export const readPhoto = async (file: File): Promise<Blob> => {
    let source: Blob = file;
    if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
        const convert = (await import('heic2any')).default;
        const out = await convert({ blob: file, toType: 'image/jpeg', quality: 0.9 });
        source = Array.isArray(out) ? out[0] : out;
    }
    // Large enough that a face further away still has some detail
    return shrink(source, 2400);
};

export const fromDataUrl = (url: string): Blob => {
    const match = url.match(/^data:([^;,]+)[^,]*;base64,(.+)$/s);
    if (!match) throw new Error('The drawing could not be read.');
    return new Blob([bytesOf(match[2])], { type: match[1] });
};

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), c => c.charCodeAt(0));

/** Narration arrives as bare 24 kHz mono samples. Browsers need a WAV header in front to play it. */
export const toWav = (base64: string): Blob => {
    const pcm = bytesOf(base64);
    const header = new DataView(new ArrayBuffer(44));
    const ascii = (at: number, s: string) => [...s].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
    ascii(0, 'RIFF'); header.setUint32(4, 36 + pcm.length, true); ascii(8, 'WAVEfmt ');
    header.setUint32(16, 16, true); header.setUint16(20, 1, true); header.setUint16(22, 1, true);
    header.setUint32(24, 24000, true); header.setUint32(28, 48000, true); header.setUint16(32, 2, true); header.setUint16(34, 16, true);
    ascii(36, 'data'); header.setUint32(40, pcm.length, true);
    return new Blob([header.buffer, pcm], { type: 'audio/wav' });
};
