import { extractProblemFromImages } from '../services/geminiGenerateContent.js';

const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
// All images together. Base64 adds about a third, so 7 MB of images is
// roughly 9.4 MB of JSON, inside the 10 MB express.json limit in server.js.
// Raise that limit before raising this one.
const MAX_TOTAL_BYTES = 7 * 1024 * 1024;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

const MB = (bytes) => `${bytes / (1024 * 1024)}MB`;

// Body: { images: [{ base64, mimeType }, ...] }, in reading order.
// The old single-image body { base64, mimeType } is still accepted.
export const extractProblemFromImageController = async (req, res) => {
    const body = req.body || {};
    const images = Array.isArray(body.images)
        ? body.images
        : body.base64 !== undefined || body.mimeType !== undefined
            ? [{ base64: body.base64, mimeType: body.mimeType }]
            : null;

    if (!images || images.length === 0) {
        return res.status(400).json({ error: 'Add at least one image' });
    }

    if (images.length > MAX_IMAGES) {
        return res.status(400).json({ error: `Up to ${MAX_IMAGES} images at a time` });
    }

    let totalBytes = 0;

    for (let i = 0; i < images.length; i++) {
        const { base64, mimeType } = images[i] || {};
        const label = images.length > 1 ? `Image ${i + 1}` : 'Image';

        if (typeof base64 !== 'string' || typeof mimeType !== 'string' || !base64 || !mimeType) {
            return res.status(400).json({ error: `${label}: base64 and mimeType are required` });
        }

        if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
            return res.status(400).json({
                error: `${label}: unsupported type. Allowed: ${ALLOWED_MIME_TYPES.join(', ')}`,
            });
        }

        if (!BASE64_PATTERN.test(base64)) {
            return res.status(400).json({ error: `${label} is not valid base64` });
        }

        const decodedBytes = Math.floor((base64.length * 3) / 4);

        if (decodedBytes > MAX_IMAGE_BYTES) {
            return res.status(413).json({ error: `${label} is too large (max ${MB(MAX_IMAGE_BYTES)})` });
        }

        totalBytes += decodedBytes;
    }

    if (totalBytes > MAX_TOTAL_BYTES) {
        return res.status(413).json({ error: `Images are too large together (max ${MB(MAX_TOTAL_BYTES)} in total)` });
    }

    try {
        const problemData = await extractProblemFromImages(
            images.map(({ base64, mimeType }) => ({ base64, mimeType }))
        );
        res.json(problemData);
    } catch (err) {
        console.error('Image extraction failed:', err);
        res.status(502).json({
            error: images.length > 1
                ? 'Could not read the problem from those images.'
                : 'Could not read the problem from that image.',
        });
    }
};