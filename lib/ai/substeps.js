
/**
 * Pure utilities for TaskMatrix AI sub-step generation and formatting.
 * Kept framework-agnostic so both the Next.js Route Handler and unit tests share one code path.
 */

const ALLOWED_PRIORITIES = new Set(['low', 'medium', 'high', 'urgent']);
const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_SUBSTEPS = 6;

/**
 * Validates and normalizes the request payload for POST /api/ai/substeps.
 *
 * @param {unknown} body
 * @returns {{ valid: true, value: { title: string, description: string, priority: string } } | { valid: false, error: string }}
 */
export function validateSubstepsRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
  if (!rawTitle) {
    return { valid: false, error: 'Task title is required to generate sub-steps.' };
  }

  const rawDescription =
    typeof body.description === 'string' ? body.description.trim() : '';
  const rawPriority =
    typeof body.priority === 'string' ? body.priority.trim().toLowerCase() : 'medium';

  return {
    valid: true,
    value: {
      title: rawTitle.slice(0, MAX_TITLE_LENGTH),
      description: rawDescription.slice(0, MAX_DESCRIPTION_LENGTH),
      priority: ALLOWED_PRIORITIES.has(rawPriority) ? rawPriority : 'medium',
    },
  };
}

/**
 * Builds strict JSON generation instructions for Gemini.
 *
 * @param {{ title: string, description: string, priority: string }} input
 * @returns {{ systemInstruction: string, userPrompt: string }}
 */
export function buildSubstepsPrompt({ title, description, priority }) {
  const systemInstruction =
    'You are an API. You must respond ONLY with a valid, parsable JSON object matching this exact schema: ' +
    '{"substeps": ["string"]}. Return 4 to 5 concise, actionable Agile task sub-steps (max 120 characters each). ' +
    'Do not include markdown wrappers, code fences, backticks, or extra keys.';

  const lines = [
    `Task Title: ${title}`,
    `Priority: ${priority}`,
  ];
  if (description) {
    lines.push(`Context: ${description}`);
  }

  return {
    systemInstruction,
    userPrompt: lines.join('\n'),
  };
}

/**
 * Extracts and validates a clean list of sub-step strings from raw LLM output.
 *
 * @param {string} rawText
 * @returns {string[]}
 */
export function parseSubstepsResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('AI returned an empty response.');
  }

  // Defensively strip markdown fences if the model wrapped the JSON block
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('AI returned malformed JSON output.');
  }

  const candidateList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray(parsed.substeps)
      ? parsed.substeps
      : null;

  if (!candidateList) {
    throw new Error('AI response is missing a valid "substeps" array.');
  }

  const seen = new Set();
  const normalized = [];
  for (const item of candidateList) {
    if (typeof item !== 'string') continue;
    const step = item.replace(/^[-*\d.)\s]+/, '').trim();
    if (!step) continue;
    const key = step.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(step);
    if (normalized.length >= MAX_SUBSTEPS) break;
  }

  if (normalized.length === 0) {
    throw new Error('AI did not generate any usable sub-steps.');
  }

  return normalized;
}

/**
 * Formats generated sub-steps as Markdown checklist items and appends them
 * without erasing any existing task description text.
 *
 * @param {string} existingDescription
 * @param {string[]} substeps
 * @returns {string}
 */
export function formatSubstepsIntoDescription(existingDescription, substeps) {
  const checklist = (Array.isArray(substeps) ? substeps : [])
    .map((step) => `- [ ] ${String(step).trim()}`)
    .filter((line) => line !== '- [ ]')
    .join('\n');

  if (!checklist) {
    return typeof existingDescription === 'string' ? existingDescription : '';
  }

  const trimmedExisting =
    typeof existingDescription === 'string' ? existingDescription.trim() : '';

  if (!trimmedExisting) {
    return `Sub-steps:\n${checklist}`;
  }

  if (trimmedExisting.includes('Sub-steps:')) {
    return `${trimmedExisting}\n${checklist}`;
  }

  return `${trimmedExisting}\n\nSub-steps:\n${checklist}`;
}
