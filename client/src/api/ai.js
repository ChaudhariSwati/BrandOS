import api from './client';

/**
 * Generate a complete card design (Fabric.js elements) from a text prompt.
 * @param {string} prompt — what the card should say/show
 * @param {string} [brandKitId] — brand kit id for colors/fonts
 * @returns {Promise<{data: {elements: Array, name: string, ai: boolean}}>}
 */
export const generateCardDesign = (prompt, brandKitId, template) =>
  api.post('/ai/generate-card', { prompt, brandKitId, template });

/**
 * Generate headline/subheadline/CTA copy for a card.
 * @param {string} prompt — topic
 * @param {string} [tone] — e.g. 'professional', 'fun', 'luxury'
 * @param {string} [brandKitId]
 * @returns {Promise<{data: {headline: string, subheadline: string, cta: string, ai: boolean}}>}
 */
export const generateCardCopy = (prompt, tone, brandKitId, template) =>
  api.post('/ai/generate-card-copy', { prompt, tone, brandKitId, template });

/**
 * Check whether the AI service is configured (has a Gemini key).
 */
export const getAIHealth = () => api.get('/ai/health');
