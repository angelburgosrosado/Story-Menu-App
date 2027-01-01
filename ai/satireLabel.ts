/** Marks a picture as satire, in the picture itself, so the mark goes wherever the picture goes. */
import { AiError, Picture } from './core';

/** "AI SATIRE  Not a real event", 544 by 70. A picture of the words, because the server has no fonts. */
const LABEL = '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';
const SHARE_OF_WIDTH = 0.42;

/** Goes at the bottom, or at the top where the app puts words at the bottom. In the middle, because narrow screens cut off the sides of covers */
export const labelSatire = async (picture: Picture, atTop = false): Promise<Picture> => {
    try {
        const { default: sharp } = await import('sharp');
        const drawing = sharp(Buffer.from(picture.data, 'base64'), { limitInputPixels: 50_000_000 });
        const { width, height } = await drawing.metadata();
        const label = await sharp(Buffer.from(LABEL, 'base64')).resize({ width: Math.round(width * SHARE_OF_WIDTH) }).png().toBuffer({ resolveWithObject: true });
        const edge = Math.round(width * 0.025);
        const marked = await drawing.composite([{ input: label.data, left: Math.round((width - label.info.width) / 2), top: atTop ? edge : height - label.info.height - edge }]).jpeg({ quality: 92 }).toBuffer();
        return { mimeType: 'image/jpeg', data: marked.toString('base64') };
    } catch (e: any) {
        // Without its label this picture goes to nobody
        console.error('[ai] the satire label could not be added:', e.message);
        throw new AiError('failed', 'The satire label could not be added to this picture. Please try again.');
    }
};
