import { LlmExecutionResult } from '../types.js';
import {
  buildProviderMessages,
  LlmGenerateInput,
  LlmProvider,
  parseStructuredLlmOutput,
} from './adapter.js';

export interface OpenRouterConfig {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  siteName?: string;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class OpenRouterProvider implements LlmProvider {
  readonly name = 'openrouter' as const;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly siteName: string;

  constructor(config: OpenRouterConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model || 'nvidia/nemotron-3.5-lightning:free';
    this.baseUrl = (config.baseUrl || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
    this.siteName = config.siteName || 'Recon AI Harness';
  }

  private async callCompletions(
    input: LlmGenerateInput,
    useJsonFormat: boolean,
  ): Promise<{ rawText: string; ok: boolean; status: number; errText: string }> {
    const body: Record<string, unknown> = {
      model: this.model,
      temperature: 0.2,
      messages: buildProviderMessages(input),
    };

    if (useJsonFormat) {
      body.response_format = { type: 'json_object' };
    }

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://github.com/northwind/recon',
        'X-Title': this.siteName,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000),
    });

    if (!response.ok) {
      return {
        rawText: '',
        ok: false,
        status: response.status,
        errText: await response.text(),
      };
    }

    const data = (await response.json()) as ChatCompletionResponse;
    const rawText = data.choices?.[0]?.message?.content?.trim() ?? '';
    return { rawText, ok: true, status: response.status, errText: '' };
  }

  async generate(input: LlmGenerateInput): Promise<LlmExecutionResult> {
    const start = performance.now();
    if (!this.apiKey) {
      throw new Error('OPENROUTER_API_KEY is not configured.');
    }

    let result = await this.callCompletions(input, true);
    if (!result.ok && result.status === 400) {
      // Retry without response_format for upstream models that reject json_object
      result = await this.callCompletions(input, false);
    }

    if (!result.ok) {
      throw new Error(
        `OpenRouter request failed (${result.status}): ${result.errText.slice(0, 300)}`,
      );
    }

    return {
      provider: this.name,
      model: this.model,
      rawText: result.rawText,
      parsed: parseStructuredLlmOutput(result.rawText),
      fallbackUsed: false,
      durationMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }
}
