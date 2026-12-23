/** Photos, drawings and sound, turned into the sizes and formats the app sends and keeps. */

export const toDataUrl = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});
export const toBase64 = async (blob: Blob): Promise<string> => (await toDataUrl(blob)).split(',')[1] || '';

/** Redraws a picture as a JPEG no longer than `longest`. This also drops the location and camera details stored in a photo. */
export const shrink = async (source: Blob, longest: number, quality = 0.88): Promise<Blob> => {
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
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const out = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (!out) throw new Error('The picture could not be read.');
        return out;
    } finally {
        URL.revokeObjectURL(url);
    }
};

/** iPhone photos (HEIC) only open in some browsers, so they are converted first. */
export const readPhoto = async (file: File): Promise<Blob> => {
    let source: Blob = file;
    if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
        const convert = (await import('heic2any')).default;
        const out = await convert({ blob: file, toType: 'image/jpeg', quality: 0.9 });
        source = Array.isArray(out) ? out[0] : out;
    }
    return shrink(source, 1600);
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
