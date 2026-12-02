import { GoogleGenAI, type Content, type FunctionDeclaration, type GenerateContentResponse } from '@google/genai';
import { db } from '../db/database';

export interface AIRequestMeta {
  provider: string;
  model: string;
  taskType: string;
  latencyMs: number;
  estimatedTokens: number;
}

export interface AIProvider {
  readonly name: string;
  readonly defaultModel: string;
  generateText(params: {
    prompt: string;
    systemInstruction?: string;
    taskType: string;
  }): Promise<{ text: string; meta: AIRequestMeta }>;
  generateJson<T>(params: {
    prompt: string;
    systemInstruction?: string;
    responseSchema: Record<string, unknown>;
    taskType: string;
    images?: { mimeType: string; base64Data: string }[];
  }): Promise<{ data: T; meta: AIRequestMeta }>;
  chatWithTools(params: {
    contents: Content[];
    systemInstruction: string;
    functionDeclarations: FunctionDeclaration[];
    executeTool: (name: string, args: Record<string, unknown>) => Promise<unknown>;
    taskType: string;
  }): Promise<{ text: string; toolsUsed: string[]; meta: AIRequestMeta }>;
}

const DEFAULT_MODEL = 'gemini-4-hydrogen';

// Simple per-minute sliding-window rate limiter for AI endpoints
const recentCalls: number[] = [];
const MAX_CALLS_PER_MINUTE = 30;

function checkRateLimit(): void {
  const now = Date.now();
  while (recentCalls.length > 0 && now - recentCalls[0] > 60_000) {
    recentCalls.shift();
  }
  if (recentCalls.length >= MAX_CALLS_PER_MINUTE) {
    throw new Error('AI rate limit reached (30 requests/minute). Please wait a moment and try again.');
  }
  recentCalls.push(now);
}

function logAIRequest(
  provider: string,
  model: string,
  taskType: string,
  latencyMs: number,
  estimatedTokens: number,
  status: 'ok' | 'error',
  errorMessage?: string
): void {
  try {
    db.prepare(`
      INSERT INTO ai_request_logs (provider, model, task_type, latency_ms, estimated_tokens, status, error_message)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(provider, model, taskType, latencyMs, estimatedTokens, status, errorMessage ?? null);
  } catch {
    // Logging must never crash primary request flow
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do not retry auth or invalid argument errors
      if (/API_KEY|PERMISSION_DENIED|INVALID_ARGUMENT|400|403|404/i.test(msg)) {
        throw err;
      }
      if (attempt < maxAttempts) {
        const delayMs = 400 * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

class GeminiAIProvider implements AIProvider {
  readonly name = 'gemini';
  readonly defaultModel = DEFAULT_MODEL;

  private getClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new Error(
        'GEMINI_API_KEY is not configured on the server. Please add a valid Gemini API key in Settings > Secrets.'
      );
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  async generateText(params: {
    prompt: string;
    systemInstruction?: string;
    taskType: string;
  }): Promise<{ text: string; meta: AIRequestMeta }> {
    checkRateLimit();
    const start = Date.now();
    try {
      const ai = this.getClient();
      const response: GenerateContentResponse = await withRetry(() =>
        ai.models.generateContent({
          model: this.defaultModel,
          contents: params.prompt,
          config: params.systemInstruction
            ? { systemInstruction: params.systemInstruction }
            : undefined,
        })
      );
      const text = (response.text ?? '').trim();
      const latencyMs = Date.now() - start;
      const estimatedTokens =
        response.usageMetadata?.totalTokenCount ?? Math.ceil((params.prompt.length + text.length) / 4);
      logAIRequest(this.name, this.defaultModel, params.taskType, latencyMs, estimatedTokens, 'ok');
      return {
        text,
        meta: {
          provider: this.name,
          model: this.defaultModel,
          taskType: params.taskType,
          latencyMs,
          estimatedTokens,
        },
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown AI error';
      logAIRequest(this.name, this.defaultModel, params.taskType, Date.now() - start, 0, 'error', msg);
      throw err;
    }
  }

  async generateJson<T>(params: {
    prompt: string;
    systemInstruction?: string;
    responseSchema: Record<string, unknown>;
    taskType: string;
    images?: { mimeType: string; base64Data: string }[];
  }): Promise<{ data: T; meta: AIRequestMeta }> {
    checkRateLimit();
    const start = Date.now();
    try {
      const ai = this.getClient();
      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      for (const img of params.images ?? []) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.base64Data,
          },
        });
      }
      parts.push({ text: params.prompt });

      const response: GenerateContentResponse = await withRetry(() =>
        ai.models.generateContent({
          model: this.defaultModel,
          contents: { parts },
          config: {
            systemInstruction: params.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: params.responseSchema as never,
          },
        })
      );

      const raw = (response.text ?? '{}').trim();
      const data = JSON.parse(raw) as T;
      const latencyMs = Date.now() - start;
      const estimatedTokens =
        response.usageMetadata?.totalTokenCount ?? Math.ceil((params.prompt.length + raw.length) / 4);
      logAIRequest(this.name, this.defaultModel, params.taskType, latencyMs, estimatedTokens, 'ok');

      return {
        data,
        meta: {
          provider: this.name,
          model: this.defaultModel,
          taskType: params.taskType,
          latencyMs,
          estimatedTokens,
        },
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown AI JSON generation error';
      logAIRequest(this.name, this.defaultModel, params.taskType, Date.now() - start, 0, 'error', msg);
      throw err;
    }
  }

  async chatWithTools(params: {
    contents: Content[];
    systemInstruction: string;
    functionDeclarations: FunctionDeclaration[];
    executeTool: (name: string, args: Record<string, unknown>) => Promise<unknown>;
    taskType: string;
  }): Promise<{ text: string; toolsUsed: string[]; meta: AIRequestMeta }> {
    checkRateLimit();
    const start = Date.now();
    const toolsUsed: string[] = [];
    let totalTokens = 0;

    try {
      const ai = this.getClient();
      const conversation: Content[] = [...params.contents];

      // Up to 5 tool-calling rounds
      for (let round = 0; round < 5; round++) {
        const response: GenerateContentResponse = await withRetry(() =>
          ai.models.generateContent({
            model: this.defaultModel,
            contents: conversation,
            config: {
              systemInstruction: params.systemInstruction,
              tools: [{ functionDeclarations: params.functionDeclarations }],
            },
          })
        );

        totalTokens += response.usageMetadata?.totalTokenCount ?? 0;

        const calls = response.functionCalls;
        const candidateContent = response.candidates?.[0]?.content;

        if (!calls || calls.length === 0) {
          const text = (response.text ?? '').trim();
          const latencyMs = Date.now() - start;
          logAIRequest(this.name, this.defaultModel, params.taskType, latencyMs, totalTokens, 'ok');
          return {
            text,
            toolsUsed: Array.from(new Set(toolsUsed)),
            meta: {
              provider: this.name,
              model: this.defaultModel,
              taskType: params.taskType,
              latencyMs,
              estimatedTokens: totalTokens,
            },
          };
        }

        if (candidateContent) {
          conversation.push(candidateContent);
        }

        const responseParts = [];
        for (const call of calls) {
          const toolName = call.name ?? '';
          toolsUsed.push(toolName);
          const args = (call.args as Record<string, unknown>) ?? {};
          const result = await params.executeTool(toolName, args);
          responseParts.push({
            functionResponse: {
              id: call.id,
              name: toolName,
              response: { result },
            },
          });
        }

        conversation.push({
          role: 'user',
          parts: responseParts,
        });
      }

      const latencyMs = Date.now() - start;
      logAIRequest(this.name, this.defaultModel, params.taskType, latencyMs, totalTokens, 'ok');
      return {
        text: 'I gathered your fitness data, please ask a more specific follow-up question so I can summarize cleanly.',
        toolsUsed: Array.from(new Set(toolsUsed)),
        meta: {
          provider: this.name,
          model: this.defaultModel,
          taskType: params.taskType,
          latencyMs,
          estimatedTokens: totalTokens,
        },
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown AI tool chat error';
      logAIRequest(this.name, this.defaultModel, params.taskType, Date.now() - start, totalTokens, 'error', msg);
      throw err;
    }
  }
}

let activeProvider: AIProvider = new GeminiAIProvider();

export function getAIProvider(): AIProvider {
  return activeProvider;
}

export function setAIProvider(provider: AIProvider): void {
  activeProvider = provider;
}

export function getAIUsageSummary(): {
  total_requests: number;
  total_tokens: number;
  avg_latency_ms: number;
  provider: string;
  model: string;
} {
  const row = db
    .prepare(`
      SELECT COUNT(*) as cnt, COALESCE(SUM(estimated_tokens), 0) as toks, COALESCE(AVG(latency_ms), 0) as lat
      FROM ai_request_logs
      WHERE status = 'ok'
    `)
    .get() as { cnt: number; toks: number; lat: number };

  return {
    total_requests: row.cnt,
    total_tokens: row.toks,
    avg_latency_ms: Math.round(row.lat),
    provider: activeProvider.name,
    model: activeProvider.defaultModel,
  };
}
