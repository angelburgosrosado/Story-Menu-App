/** Puts files into one .zip without squeezing them: pictures are small already, and an e-book is a zip too. */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (bytes: Uint8Array): number => {
    let c = 0xFFFFFFFF;
    for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
};
const numbers = (...parts: [value: number, bytes: 2 | 4][]): Uint8Array<ArrayBuffer> => {
    const out = new Uint8Array(parts.reduce((sum, [, n]) => sum + n, 0)), view = new DataView(out.buffer);
    let at = 0;
    for (const [value, n] of parts) { if (n === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += n; }
    return out;
};

export const zip = async (files: { name: string; data: Blob | string }[], type = 'application/zip'): Promise<Blob> => {
    const body: Uint8Array<ArrayBuffer>[] = [], index: Uint8Array<ArrayBuffer>[] = [];
    const size = (parts: Uint8Array[]) => parts.reduce((sum, p) => sum + p.length, 0);
    for (const { name, data } of files) {
        const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(await data.arrayBuffer());
        const path = new TextEncoder().encode(name), at = size(body);
        // Names are UTF-8, nothing is squeezed, and every file is dated 1 January 1980
        const about: [number, 2 | 4][] = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [crc(bytes), 4], [bytes.length, 4], [bytes.length, 4], [path.length, 2], [0, 2]];
        body.push(numbers([0x04034B50, 4], ...about), path, bytes);
        index.push(numbers([0x02014B50, 4], [20, 2], ...about, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), path);
    }
    const end = numbers([0x06054B50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size(index), 4], [size(body), 4], [0, 2]);
    return new Blob([...body, ...index, end], { type });
};
