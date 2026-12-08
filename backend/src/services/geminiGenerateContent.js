import { toCodeforcesInput, toCodeforcesOutput } from './toCodeforces.js';

const GEMINI_API_URL =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent';

const EXTRACTION_PROMPT = `You are given one or more images of a single coding problem (like from LeetCode or a similar platform).
When there are several images, they are screenshots of the same problem in reading order
(for example the statement scrolled across several screens, or the examples and constraints
captured separately). Combine them into one problem. Where consecutive screenshots overlap,
include the overlapping text only once.
Extract the problem details and return a JSON object with exactly these fields:
- title: string
- description: string (full problem statement, an "Input Format" and an "Output Format"
  section describing the plain-text test data below, and constraints),
  formatted as GitHub-flavoured Markdown: use fenced code blocks for code and
  sample I/O, bullet lists for constraints, and **bold** for emphasis
- difficulty: one of "easy", "medium", "hard"
- tags: array of relevant topic tags (e.g. ["array", "hash-table"])
- testCases: array of objects with { input: string, expectedOutput: string, isHidden: boolean }
  (isHidden should be false for all examples visible in the images; list each example once
  even if it appears in more than one screenshot)

Rules for testCases (Codeforces-style plain text, read from stdin / printed to stdout):
- No variable names, brackets, commas or quotes. Not "nums = [2,7,11,15], target = 9"
- Each value on its own line. An array is its length on one line, then its elements
  space-separated on the next: input "4
2 7 11 15
9"
- A string is written as-is: bab, not "bab" or ['b','a','b']
- A 2D array is "rows cols" on one line, then one row per line
- expectedOutput arrays are just the elements space-separated, without the length: "0 1"

Return ONLY valid JSON. No markdown fences, no explanation.`;

// Builds the parts list sent to Gemini: the prompt, then each image in order.
// With more than one image, each is preceded by a short "Screenshot i of n"
// label so the model keeps them in sequence.
export const buildParts = (images) => {
    const parts = [{ text: EXTRACTION_PROMPT }];
    images.forEach(({ base64, mimeType }, i) => {
        if (images.length > 1) parts.push({ text: `Screenshot ${i + 1} of ${images.length}:` });
        parts.push({ inline_data: { mime_type: mimeType, data: base64 } });
    });
    return parts;
};

// images: [{ base64, mimeType }, ...] in reading order.
export const extractProblemFromImages = async (images) => {
    const response = await fetch(`${GEMINI_API_URL}?key=${process.env.GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ parts: buildParts(images) }],
        }),
    });

    if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error?.message || `Gemini API error (${response.status})`);
    }

    const data = await response.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';

    const json = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
    const parsed = JSON.parse(json);

    if (Array.isArray(parsed.testCases)) {
        parsed.testCases = parsed.testCases.map(tc => ({
            ...tc,
            // Gemini doesn't always follow the format rules; normalise anyway
            input: toCodeforcesInput(tc.input),
            expectedOutput: toCodeforcesOutput(tc.expectedOutput),
        }));
    }

    return parsed;
};

// Single-image form, kept for any existing callers.
export const extractProblemFromImage = (base64Image, mimeType) =>
    extractProblemFromImages([{ base64: base64Image, mimeType }]);