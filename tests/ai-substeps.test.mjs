import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateSubstepsRequest,
  buildSubstepsPrompt,
  parseSubstepsResponse,
  formatSubstepsIntoDescription,
} from '../lib/ai/substeps.js';

test('AI Substeps: validateSubstepsRequest rejects missing/blank title or non-object payload', () => {
  assert.equal(validateSubstepsRequest(null).valid, false);
  assert.equal(validateSubstepsRequest([]).valid, false);
  assert.equal(validateSubstepsRequest({ title: '   ' }).valid, false);

  const valid = validateSubstepsRequest({
    title: '  Build mobile hamburger menu  ',
    description: '  Keep accessible aria attributes  ',
    priority: 'HIGH',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.value, {
    title: 'Build mobile hamburger menu',
    description: 'Keep accessible aria attributes',
    priority: 'high',
  });
});

test('AI Substeps: validateSubstepsRequest defaults unknown priorities to medium', () => {
  const res = validateSubstepsRequest({ title: 'Ship Sprint 16', priority: 'extreme' });
  assert.equal(res.valid, true);
  assert.equal(res.value.priority, 'medium');
});

test('AI Substeps: buildSubstepsPrompt enforces strict JSON schema instructions', () => {
  const { systemInstruction, userPrompt } = buildSubstepsPrompt({
    title: 'Audit mobile viewport',
    description: 'Test on 390px iPhone 14 Pro',
    priority: 'urgent',
  });

  assert.match(systemInstruction, /valid, parsable JSON object/i);
  assert.match(systemInstruction, /"substeps"/);
  assert.match(userPrompt, /Audit mobile viewport/);
  assert.match(userPrompt, /Priority: urgent/);
  assert.match(userPrompt, /390px iPhone 14 Pro/);
});

test('AI Substeps: parseSubstepsResponse parses clean JSON and strips markdown fences defensively', () => {
  const clean = parseSubstepsResponse(
    JSON.stringify({
      substeps: [
        '1. Create API route handler',
        '- Validate JSON payload',
        'Render checklist in modal',
        'Render checklist in modal',
      ],
    })
  );
  assert.deepEqual(clean, [
    'Create API route handler',
    'Validate JSON payload',
    'Render checklist in modal',
  ]);

  const fenced = parseSubstepsResponse(
    '```json\n{"substeps": ["Verify 390px layout", "Test sonner toasts"]}\n```'
  );
  assert.deepEqual(fenced, ['Verify 390px layout', 'Test sonner toasts']);
});

test('AI Substeps: parseSubstepsResponse throws on empty or malformed output', () => {
  assert.throws(() => parseSubstepsResponse(''), /empty/i);
  assert.throws(() => parseSubstepsResponse('not-json'), /malformed JSON/i);
  assert.throws(() => parseSubstepsResponse('{"items": []}'), /substeps/i);
});

test('AI Substeps: formatSubstepsIntoDescription preserves existing text and appends checklist', () => {
  assert.equal(
    formatSubstepsIntoDescription('', ['Step A', 'Step B']),
    'Sub-steps:\n- [ ] Step A\n- [ ] Step B'
  );

  assert.equal(
    formatSubstepsIntoDescription('Initial acceptance criteria.', ['Step 1']),
    'Initial acceptance criteria.\n\nSub-steps:\n- [ ] Step 1'
  );
});
