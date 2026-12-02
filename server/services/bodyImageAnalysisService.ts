import { Type } from '@google/genai';
import { getAIProvider } from './aiProvider';
import type { BodyVisualAnalysis } from '../../src/types/fitness';

/**
 * MODULE 3: BodyImageAnalysisService
 * Provides optional, approximate visual coaching observations for single or before/after progress photos.
 * Strict safety & accuracy constraints:
 * - Never claims exact clinical body-fat percentages.
 * - Never diagnoses medical conditions.
 * - Explicitly notes lighting, pose, camera distance, hydration, and muscle pump confounders.
 */
export async function analyzeBodyProgressPhotos(params: {
  images: { mimeType: string; base64Data: string; label: string }[];
  pose: string;
  language: 'en' | 'fa';
}): Promise<BodyVisualAnalysis> {
  const provider = getAIProvider();
  const isComparison = params.images.length >= 2;

  const prompt = isComparison
    ? `Compare these two progress photos (${params.images.map((i) => i.label).join(' vs ')} — pose: ${params.pose}). Provide an objective, respectful bodybuilding coaching visual comparison covering shoulders, chest, arms, back, waist/abdomen, and legs (only regions visible in the pose), plus proportions, symmetry, posture notes, and potential confounders (lighting angle, camera distance, hydration, pump, posture). ${params.language === 'fa' ? 'Write all prose values in clear Persian (Farsi).' : 'Write all prose values in clear English.'}`
    : `Review this single progress photo (${params.images[0]?.label} — pose: ${params.pose}). Provide an objective, respectful bodybuilding visual baseline covering visible regions (shoulders, chest, arms, back, waist/abdomen, legs), proportions, symmetry, posture notes, and photography standardization tips. ${params.language === 'fa' ? 'Write all prose values in clear Persian (Farsi).' : 'Write all prose values in clear English.'}`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      summary: { type: Type.STRING },
      observations: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            region: { type: Type.STRING },
            observation: { type: Type.STRING },
            confidence: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
          },
          required: ['region', 'observation', 'confidence'],
        },
      },
      proportions_and_symmetry: { type: Type.STRING },
      posture_notes: { type: Type.STRING },
      confounders_and_uncertainty: { type: Type.STRING },
      disclaimer: { type: Type.STRING },
    },
    required: [
      'summary',
      'observations',
      'proportions_and_symmetry',
      'posture_notes',
      'confounders_and_uncertainty',
      'disclaimer',
    ],
  };

  const { data } = await provider.generateJson<Omit<BodyVisualAnalysis, 'analyzed_at'>>({
    prompt,
    systemInstruction: [
      'You are an evidence-based natural bodybuilding visual analyst.',
      'Rules:',
      '1. Clearly label all observations as approximate visual impressions, NOT clinical measurements.',
      '2. NEVER state an exact body-fat percentage from a photograph.',
      '3. NEVER diagnose medical conditions or recommend unsafe practices/PEDs.',
      '4. Always note if lighting, shadows, posture, camera distance, clothing, or muscle pump may distort apparent changes.',
      '5. If the uploaded image does not show a human physique/pose (for example a test image or object), honestly report that no physique is visible rather than inventing observations.',
    ].join('\n'),
    responseSchema,
    taskType: isComparison ? 'body_photo_comparison' : 'body_photo_analysis',
    images: params.images.map((i) => ({ mimeType: i.mimeType, base64Data: i.base64Data })),
  });

  return {
    ...data,
    disclaimer:
      data.disclaimer ||
      'Approximate visual observation only — not a clinical measurement or body-fat test. Lighting, posture, hydration, and pump significantly affect appearance.',
    analyzed_at: new Date().toISOString(),
  };
}
