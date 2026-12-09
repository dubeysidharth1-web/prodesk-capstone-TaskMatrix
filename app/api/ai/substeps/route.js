import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { createClient } from '@/lib/supabase/server';
import {
  buildSubstepsPrompt,
  parseSubstepsResponse,
  validateSubstepsRequest,
} from '@/lib/ai/substeps';

const FALLBACK_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
];
const MODEL_REQUEST_TIMEOUT_MS = 12000;

async function generateWithFallback(genAI, modelCandidates, systemInstruction, userPrompt) {
  let lastError = null;

  for (const modelName of modelCandidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MODEL_REQUEST_TIMEOUT_MS);

    try {
      const model = genAI.getGenerativeModel(
        {
          model: modelName,
          systemInstruction,
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.4,
          },
        },
        { signal: controller.signal }
      );

      const result = await model.generateContent(userPrompt);
      const rawText = result?.response?.text?.() || '';
      return parseSubstepsResponse(rawText);
    } catch (err) {
      lastError = err;
      const msg = String(err?.message || '').toLowerCase();
      // Do not retry other models if authentication itself is rejected
      if (msg.includes('api key') || msg.includes('api_key_invalid')) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error('All configured Gemini models failed to respond.');
}

export async function POST(request) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to generate AI sub-steps.' },
        { status: 401 }
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const validation = validateSubstepsRequest(body);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim().replace(/^['"]|['"]$/g, '');
    if (!apiKey || apiKey === 'your-gemini-api-key') {
      return NextResponse.json(
        {
          error:
            'GEMINI_API_KEY is not configured. Add it to .env.local (local) or Vercel Environment Variables (production).',
        },
        { status: 503 }
      );
    }

    const { systemInstruction, userPrompt } = buildSubstepsPrompt(validation.value);
    const configuredModel = process.env.GEMINI_MODEL?.trim();
    const modelCandidates = configuredModel
      ? [configuredModel, ...FALLBACK_GEMINI_MODELS.filter((m) => m !== configuredModel)]
      : FALLBACK_GEMINI_MODELS;

    const genAI = new GoogleGenerativeAI(apiKey);
    const substeps = await generateWithFallback(
      genAI,
      modelCandidates,
      systemInstruction,
      userPrompt
    );

    return NextResponse.json({ substeps }, { status: 200 });
  } catch (err) {
    console.error('[TaskMatrix AI Substeps] Generation error:', err);
    return NextResponse.json(
      {
        error:
          err?.message && !err.message.toLowerCase().includes('api key')
            ? `Failed to generate sub-steps: ${err.message}`
            : 'Unable to generate sub-steps right now. Please try again.',
      },
      { status: 502 }
    );
  }
}
