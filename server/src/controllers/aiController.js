require('express-async-errors');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const BrandKit = require('../models/BrandKit');

const HF_API_BASE = 'https://router.huggingface.co/v1/chat/completions';
const DEFAULT_HF_MODEL = process.env.HUGGING_FACE_MODEL || 'Qwen/Qwen2.5-72B-Instruct';

const CARD_TEMPLATES = {
  social: { width: 1200, height: 675, label: 'social media card' },
  business: { width: 1050, height: 600, label: 'business card' },
};

function resolveTemplate(templateKey) {
  return CARD_TEMPLATES[templateKey] || CARD_TEMPLATES.social;
}

/**
 * Resolve the Gemini model. Returns null (and logs a warning) if the
 * GEMINI_API_KEY is missing so callers can fall back gracefully.
 */
function getGeminiModels() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.warn('[AI] GEMINI_API_KEY is not configured — AI features unavailable');
    return [];
  }
  try {
    const genAI = new GoogleGenerativeAI(key);
    const configured = process.env.GEMINI_MODEL;
    const retiredModels = new Set(['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-1.5-flash-latest']);
    const candidates = ['gemini-3.6-flash', 'gemini-flash-latest'];
    if (configured && !retiredModels.has(configured)) candidates.push(configured);

    return candidates.map((modelName) => ({
      name: modelName,
      model: genAI.getGenerativeModel({ model: modelName }),
    }));
  } catch (err) {
    console.warn('[AI] Failed to initialize Gemini model:', err.message);
    return [];
  }
}

function getHuggingFaceConfig() {
  const token = process.env.HUGGING_FACE_API_KEY;
  if (!token) {
    return null;
  }

  return {
    token,
    model: process.env.HUGGING_FACE_MODEL || DEFAULT_HF_MODEL,
  };
}

function getProviderOrder() {
  const configured = String(process.env.AI_PROVIDER || '').trim().toLowerCase();
  if (configured === 'huggingface') return ['huggingface'];
  if (configured === 'gemini') return ['gemini'];
  if (getHuggingFaceConfig()) return ['huggingface', 'gemini'];
  return ['gemini', 'huggingface'];
}

function extractJsonCandidate(text) {
  if (!text) return null;

  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : text).trim();
  const arrayMatch = candidate.match(/\[[\s\S]*\]/);
  const objectMatch = candidate.match(/\{[\s\S]*\}/);
  return [candidate, arrayMatch?.[0], objectMatch?.[0]].find(Boolean) || null;
}

/**
 * Parse a JSON array/object out of a Gemini text response.
 * Gemini sometimes wraps output in markdown fences or extra prose,
 * so we extract the first `[...]` block.
 */
function parseJsonFromResponse(text) {
  const candidate = extractJsonCandidate(text);
  if (!candidate) return null;

  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

async function callHuggingFaceTextGeneration(prompt, options = {}, attempt = 0) {
  const config = getHuggingFaceConfig();
  if (!config) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);
  const response = await fetch(HF_API_BASE, {
    method: 'POST',
    signal: controller.signal,
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.model,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: options.max_new_tokens || 600,
      temperature: options.temperature ?? 0.35,
      top_p: options.top_p ?? 0.95,
    }),
  }).finally(() => clearTimeout(timeout));

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const errorMessage = typeof payload?.error === 'string'
      ? payload.error
      : payload?.error?.message || payload?.message || response.statusText || 'Hugging Face request failed';
    throw new Error(errorMessage);
  }

  return String(payload?.choices?.[0]?.message?.content || '').trim();
}

async function generateCardViaHuggingFace(kit, prompt, templateKey) {
  const hfPrompt = `${buildCardDesignPrompt(kit, prompt, templateKey)}\n\nRespond with ONLY the JSON array.`;
  const text = await callHuggingFaceTextGeneration(hfPrompt, { max_new_tokens: 600, temperature: 0.35 });
  const parsed = parseJsonFromResponse(text);
  const elements = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.elements) ? parsed.elements : null;

  if (!Array.isArray(elements) || elements.length === 0) {
    throw new Error('Hugging Face did not return a valid design. Please try a different prompt.');
  }

  return elements;
}

async function generateCardCopyViaHuggingFace(kit, prompt, tone, templateKey) {
  const hfPrompt = `${buildCardCopyPrompt(kit, prompt, tone, templateKey)}\n\nRespond with ONLY the JSON object.`;
  const text = await callHuggingFaceTextGeneration(hfPrompt, { max_new_tokens: 350, temperature: 0.4 });
  const parsed = parseJsonFromResponse(text);

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Hugging Face did not return valid copy. Please try again.');
  }

  return parsed;
}

/**
 * Build the design-generation prompt for Gemini.
 * Injects the brand kit palette/fonts so the AI produces on-brand output.
 */
function buildCardDesignPrompt(kit, userPrompt, templateKey) {
  const template = resolveTemplate(templateKey);
  const colors = kit?.colors?.length ? kit.colors.join(', ') : '#1A1A1A, #FFFFFF, #E74C3C';
  const headingFont = kit?.fonts?.heading || 'Poppins';
  const bodyFont = kit?.fonts?.body || 'Inter';
  const kitName = kit?.name || 'Brand';

  return `You are a senior brand designer creating a production-ready ${template.label} for "${kitName}".

Create a polished, visually balanced ${template.label} (${template.width}x${template.height} px) based on this request:
"${userPrompt}"

Use ONLY these brand colors: ${colors}
Use font family "${headingFont}" for headings and "${bodyFont}" for body text.

Return a STRICT JSON array of 6 to 14 Fabric.js elements. Each element must be one of:
1. {"type":"rect","left":0,"top":0,"width":1200,"height":675,"fill":"#COLOR"} — background (always include first)
2. {"type":"rect","left":N,"top":N,"width":N,"height":N,"fill":"#COLOR","rx":N} — accent shape
3. {"type":"text","left":N,"top":N,"text":"...","fontSize":N,"fontFamily":"Poppins","fill":"#COLOR","fontWeight":700,"width":1000}

Rules:
- First element MUST be a full-bleed background rect.
- Infer concise, useful copy from the request; never use placeholder text such as "Your headline" or "Lorem ipsum".
- Use a clear visual system: one dominant headline, supporting copy, a CTA or contact line, and 2 to 5 purposeful accent shapes.
- Use strong contrast, generous whitespace, consistent alignment, and a deliberate reading order.
- Coordinates and object bounds must fit within 0..${template.width} and 0..${template.height}; leave at least 40px edge padding.
- For business cards, prioritize name, role, contact details, and a compact brand mark.
- For social cards, prioritize a scroll-stopping headline, supporting line, CTA, and a strong focal shape.
- Use rounded rectangles for pills, buttons, or panels with rx between 8 and 40.
- Return ONLY the JSON array, no markdown, no explanation.`;
}

/**
 * Build the copywriting prompt for Gemini.
 */
function buildCardCopyPrompt(kit, userPrompt, tone, templateKey) {
  const template = resolveTemplate(templateKey);
  const kitName = kit?.name || 'Brand';
  const headingFont = kit?.fonts?.heading || 'Poppins';

  return `You are a marketing copywriter for the brand "${kitName}".

Write ${template.label} copy for this topic: "${userPrompt}"
Tone: ${tone || 'professional'}.

Return a STRICT JSON object with exactly these keys:
{"headline":"<8 words max, attention-grabbing>","subheadline":"<12 words max, supporting line>","cta":"<4 words max, call to action>"}

Use only the "${headingFont}" font family. Return ONLY the JSON object, no markdown.`;
}

/**
 * POST /api/ai/generate-card
 * Body: { brandKitId?, prompt }
 * Generates a complete card design (Fabric elements) from a text prompt.
 */
const generateCard = async (req, res) => {
  const { prompt, brandKitId, template: templateKey } = req.body;
  const template = resolveTemplate(templateKey);

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400);
    throw new Error('A "prompt" is required to generate a card');
  }

  // Load the brand kit (colors/fonts) if provided; fall back to defaults
  let kit = null;
  if (brandKitId) {
    try {
      kit = await BrandKit.findById(brandKitId).lean();
    } catch {
      kit = null;
    }
  }

  try {
    let elements = null;
    let provider = 'demo';

    for (const selectedProvider of getProviderOrder()) {
      if (selectedProvider === 'huggingface' && getHuggingFaceConfig()) {
        try {
          elements = await generateCardViaHuggingFace(kit, prompt.trim(), templateKey);
          provider = 'huggingface';
        } catch (err) {
          console.warn('[AI] Hugging Face generateCard failed:', err.message || JSON.stringify(err));
        }
      } else if (selectedProvider === 'gemini') {
        for (const candidate of getGeminiModels()) {
          try {
            const result = await candidate.model.generateContent(buildCardDesignPrompt(kit, prompt.trim(), templateKey));
            const parsed = parseJsonFromResponse(result.response.text());
            elements = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.elements) ? parsed.elements : null;
            if (elements?.length) {
              provider = 'gemini';
              break;
            }
          } catch (err) {
            console.warn(`[AI] Gemini ${candidate.name} generateCard failed:`, err.message);
          }
        }
      }
      if (elements) break;
    }

    if (!elements) {
      elements = buildFallbackDesign(prompt, template, kit);
      provider = 'demo';
    }

    // Sanitize elements — guarantee a background, clamp coords, force safe types
    const sanitized = sanitizeElements(elements, kit, template);

    res.json({
      elements: sanitized,
      name: prompt.trim().split(/\s+/).slice(0, 4).join(' '),
      ai: provider !== 'demo',
      provider,
      dimensions: { width: template.width, height: template.height },
      note: provider === 'huggingface'
        ? 'Generated with Hugging Face and rendered into the canvas.'
        : provider === 'gemini'
          ? 'Generated with Gemini and rendered into the canvas.'
          : 'AI providers are temporarily unavailable. A branded fallback design was generated.',
    });
  } catch (err) {
    console.error('[AI] Card generation failed after provider fallback:', err.message);
    const fallback = sanitizeElements(buildFallbackDesign(prompt, template, kit), kit, template);
    return res.json({
      elements: fallback,
      name: prompt.trim().split(/\s+/).slice(0, 4).join(' '),
      ai: false,
      provider: 'demo',
      dimensions: { width: template.width, height: template.height },
      note: 'AI providers are temporarily unavailable. A branded fallback design was generated.',
    });
  }
};

/**
 * POST /api/ai/generate-card-copy
 * Body: { brandKitId?, prompt, tone? }
 * Generates headline/subheadline/CTA copy for a card.
 */
const generateCardCopy = async (req, res) => {
  const { prompt, tone, brandKitId, template: templateKey } = req.body;
  const template = resolveTemplate(templateKey);

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400);
    throw new Error('A "prompt" is required to generate copy');
  }

  let kit = null;
  if (brandKitId) {
    try {
      kit = await BrandKit.findById(brandKitId).lean();
    } catch {
      kit = null;
    }
  }

  try {
    let copy = null;
    let provider = 'demo';

    for (const selectedProvider of getProviderOrder()) {
      if (selectedProvider === 'huggingface' && getHuggingFaceConfig()) {
        try {
          copy = await generateCardCopyViaHuggingFace(kit, prompt.trim(), tone, templateKey);
          provider = 'huggingface';
        } catch (err) {
          console.warn('[AI] Hugging Face generateCardCopy failed:', err.message);
        }
      } else if (selectedProvider === 'gemini') {
        for (const candidate of getGeminiModels()) {
          try {
            const result = await candidate.model.generateContent(buildCardCopyPrompt(kit, prompt.trim(), tone, templateKey));
            copy = parseJsonFromResponse(result.response.text());
            if (copy && typeof copy === 'object' && !Array.isArray(copy)) {
              provider = 'gemini';
              break;
            }
          } catch (err) {
            console.warn(`[AI] Gemini ${candidate.name} generateCardCopy failed:`, err.message);
          }
        }
      }
      if (copy && typeof copy === 'object' && !Array.isArray(copy)) break;
    }

    if (!copy || typeof copy !== 'object' || Array.isArray(copy)) {
      copy = {
        headline: 'Great Design Starts Here',
        subheadline: `Turn any idea into an on-brand ${template.label} with BrandOS AI.`,
        cta: 'Get Started',
      };
      provider = 'demo';
    }

    res.json({
      headline: copy.headline || 'Great Design Starts Here',
      subheadline: copy.subheadline || '',
      cta: copy.cta || '',
      ai: provider !== 'demo',
      provider,
    });
  } catch (err) {
    res.status(502);
    throw new Error('AI copy generation failed. Please try again.');
  }
};

/**
 * POST /api/ai/health
 * Lightweight check — is the Gemini key configured?
 */
const aiHealth = (req, res) => {
  res.json({
    configured: !!(process.env.HUGGING_FACE_API_KEY || process.env.GEMINI_API_KEY),
    provider: process.env.HUGGING_FACE_API_KEY ? 'huggingface' : process.env.GEMINI_API_KEY ? 'gemini' : 'demo',
    model: process.env.HUGGING_FACE_API_KEY
      ? (process.env.HUGGING_FACE_MODEL || DEFAULT_HF_MODEL)
      : (process.env.GEMINI_MODEL || 'gemini-3.6-flash'),
  });
};

/**
 * Ensure the elements array is safe for the Fabric.js canvas:
 *  - Always prepend a full-bleed background
 *  - Clamp coordinates to canvas bounds
 *  - Force known element types (text/rect)
 *  - Default text color to white for contrast on dark backgrounds
 */
function sanitizeElements(elements, kit, template) {
  const width = template?.width || 1200;
  const height = template?.height || 675;
  const bgColor = kit?.colors?.[0] || '#1A1A1A';
  const accentColor = kit?.colors?.[1] || '#FF4D4D';
  const headingFont = kit?.fonts?.heading || 'Poppins';
  const bodyFont = kit?.fonts?.body || 'Inter';

  const result = [
    {
      type: 'rect',
      left: 0,
      top: 0,
      width,
      height,
      fill: bgColor,
      rx: 0,
    },
  ];

  for (const el of elements.slice(0, 12)) {
    if (el.type === 'rect') {
      // Skip full-bleed rects from the AI (we already added one)
      if (el.width >= width && el.height >= height) continue;
      const left = clampNum(el.left, 0, width - 20);
      const top = clampNum(el.top, 0, height - 20);
      result.push({
        type: 'rect',
        left,
        top,
        width: clampNum(el.width, 20, width - left),
        height: clampNum(el.height, 20, height - top),
        fill: /^#[0-9A-Fa-f]{3,8}$/.test(el.fill || '') ? el.fill : accentColor,
        rx: clampNum(el.rx, 0, 60),
      });
    } else if (el.type === 'text' || el.type === 'textbox' || el.type === 'i-text') {
      const maxTextLength = template?.label === 'business card' ? 72 : 140;
      const text = String(el.text || '').trim().replace(/[\r\n]+/g, ' ').slice(0, maxTextLength);
      if (!text) continue;
      const left = clampNum(el.left, 0, width - 40);
      const opacity = el.opacity == null ? 1 : clampNum(el.opacity, 0.35, 1);
      const maxFontSize = template?.label === 'business card' ? 64 : 96;
      result.push({
        type: 'text',
        left,
        top: clampNum(el.top, 0, height - 40),
        text,
        fontSize: clampNum(el.fontSize, 14, maxFontSize),
        fontFamily: el.fontFamily || (el.fontWeight > 600 ? headingFont : bodyFont),
        fill: /^#[0-9A-Fa-f]{3,8}$/.test(el.fill || '') ? el.fill : '#FFFFFF',
        fontWeight: clampNum(el.fontWeight, 400, 900) || 700,
        width: clampNum(el.width, 200, width - left),
        textAlign: el.textAlign || 'center',
        angle: 0,
        opacity,
        backgroundColor: /^#[0-9A-Fa-f]{3,8}$/.test(el.backgroundColor || '') ? el.backgroundColor : undefined,
        padding: clampNum(el.padding, 0, 20),
      });
    }
  }

  return result;
}

function clampNum(val, min, max) {
  const n = Number(val);
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}

/**
 * Deterministic fallback design used when Gemini is not configured.
 * Produces a reasonable card so the feature is never a dead-end.
 */
function buildFallbackDesign(prompt, template, kit) {
  const title = prompt.trim().split(/\s+/).slice(0, 5).join(' ') || 'Your Brand';
  const width = template?.width || 1200;
  const height = template?.height || 675;
  const colors = kit?.colors?.length ? kit.colors : ['#1A1A1A', '#E74C3C', '#FFFFFF', '#FFD166'];
  const headingFont = kit?.fonts?.heading || 'Poppins';
  const bodyFont = kit?.fonts?.body || 'Inter';
  if (template?.label === 'business card') {
    return [
      { type: 'rect', left: 0, top: 0, width, height, fill: colors[0], rx: 44 },
      { type: 'rect', left: 0, top: 0, width: 300, height, fill: colors[1], rx: 44 },
      { type: 'rect', left: 330, top: 78, width: 84, height: 8, fill: colors[1], rx: 4 },
      { type: 'text', left: 60, top: 72, text: 'BK', fontSize: 68, fontFamily: headingFont, fill: colors[2], fontWeight: 800, width: 160, textAlign: 'center' },
      { type: 'text', left: 340, top: 120, text: title, fontSize: title.length > 20 ? 42 : 52, fontFamily: headingFont, fill: colors[2], fontWeight: 800, width: 620, textAlign: 'left' },
      { type: 'text', left: 340, top: 242, text: 'Founder | Brand Consultant', fontSize: 24, fontFamily: bodyFont, fill: colors[3] || colors[2], fontWeight: 600, width: 620, textAlign: 'left' },
      { type: 'text', left: 340, top: 340, text: 'hello@brandos.com   |   +91 90000 00000', fontSize: 22, fontFamily: bodyFont, fill: colors[2], fontWeight: 500, width: 620, textAlign: 'left' },
      { type: 'text', left: 340, top: 430, text: 'BUILD BOLD. STAY MEMORABLE.', fontSize: 16, fontFamily: bodyFont, fill: colors[3] || colors[2], fontWeight: 700, width: 500, textAlign: 'left' },
    ];
  }
  return [
    { type: 'rect', left: 0, top: 0, width, height, fill: colors[0], rx: 0 },
    { type: 'rect', left: 850, top: 0, width: 350, height, fill: colors[1], rx: 0 },
    { type: 'rect', left: 80, top: 80, width: 200, height: 12, fill: colors[1], rx: 6 },
    { type: 'text', left: 80, top: 140, text: title, fontSize: 72, fontFamily: headingFont, fill: colors[2], fontWeight: 800, width: 700, textAlign: 'left' },
    { type: 'text', left: 80, top: 300, text: 'Make your next move memorable.', fontSize: 28, fontFamily: bodyFont, fill: colors[3] || colors[2], fontWeight: 500, width: 700, textAlign: 'left' },
    { type: 'rect', left: 80, top: 430, width: 220, height: 58, fill: colors[1], rx: 29 },
    { type: 'text', left: 100, top: 448, text: 'LEARN MORE', fontSize: 16, fontFamily: headingFont, fill: colors[2], fontWeight: 700, width: 180, textAlign: 'center' },
  ];
}

module.exports = { generateCard, generateCardCopy, aiHealth };

