import { LlmExecutionResult } from '../types.js';
import {
  buildProviderMessages,
  LlmGenerateInput,
  LlmProvider,
  parseStructuredLlmOutput,
} from './adapter.js';

export interface OllamaConfig {
  baseUrl?: string;
  model?: string;
}

interface OllamaChatResponse {
  message?: {
    content?: string;
  };
}

export class OllamaProvider implements LlmProvider {
  readonly name = 'ollama' as const;
  readonly model: string;
  private readonly baseUrl: string;

  constructor(config: OllamaConfig = {}) {
    this.baseUrl = (config.baseUrl || 'http://localhost:11434').replace(/\/$/, '');
    this.model = config.model || 'llama3.2';
  }

  async generate(input: LlmGenerateInput): Promise<LlmExecutionResult> {
    const start = performance.now();
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        format: 'json',
        options: { temperature: 0.2 },
        messages: buildProviderMessages(input),
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Ollama request failed (${response.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await response.json()) as OllamaChatResponse;
    const rawText = data.message?.content?.trim() ?? '';

    return {
      provider: this.name,
      model: this.model,
      rawText,
      parsed: parseStructuredLlmOutput(rawText),
      fallbackUsed: false,
      durationMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }
}
