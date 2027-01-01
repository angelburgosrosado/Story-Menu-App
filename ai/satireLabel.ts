/** Marks a picture as satire, in the picture itself, so the mark goes wherever the picture goes. */
import { LABEL, LABEL_EDGE, LABEL_WIDTH } from '../satireMark';
import { AiError, Picture } from './core';


/** Goes at the bottom, or at the top where the app puts words at the bottom. In the middle, because narrow screens cut off the sides of covers */
export const labelSatire = async (picture: Picture, atTop = false): Promise<Picture> => {
    try {
        const { default: sharp } = await import('sharp');
        const drawing = sharp(Buffer.from(picture.data, 'base64'), { limitInputPixels: 50_000_000 });
        const { width, height } = await drawing.metadata();
        const label = await sharp(Buffer.from(LABEL, 'base64')).resize({ width: Math.round(width * LABEL_WIDTH) }).png().toBuffer({ resolveWithObject: true });
        const edge = Math.round(width * LABEL_EDGE);
        const marked = await drawing.composite([{ input: label.data, left: Math.round((width - label.info.width) / 2), top: atTop ? edge : height - label.info.height - edge }]).jpeg({ quality: 92 }).toBuffer();
        return { mimeType: 'image/jpeg', data: marked.toString('base64') };
    } catch (e: any) {
        // Without its label this picture goes to nobody
        console.error('[ai] the satire label could not be added:', e.message);
        throw new AiError('failed', 'The satire label could not be added to this picture. Please try again.');
    }
};
