import { ProviderName } from '../types.js';
import { LlmProvider } from './adapter.js';
import { MockLlmProvider } from './mock.js';
import { OllamaProvider } from './ollama.js';
import { OpenRouterProvider } from './openrouter.js';

export interface ProviderFactoryConfig {
  provider?: ProviderName;
  openrouterApiKey?: string;
  openrouterModel?: string;
  openrouterBaseUrl?: string;
  openrouterSiteName?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
}

export function resolveProviderName(explicit?: ProviderName): ProviderName {
  if (explicit) return explicit;
  const envVal = process.env.RECON_LLM_PROVIDER?.trim().toLowerCase();
  if (envVal === 'openrouter' || envVal === 'ollama' || envVal === 'mock') {
    return envVal;
  }
  if (process.env.OPENROUTER_API_KEY?.trim()) {
    return 'openrouter';
  }
  return 'mock';
}

export function createLlmProvider(config: ProviderFactoryConfig = {}): LlmProvider {
  const providerName = resolveProviderName(config.provider);

  switch (providerName) {
    case 'openrouter':
      return new OpenRouterProvider({
        apiKey: config.openrouterApiKey ?? process.env.OPENROUTER_API_KEY ?? '',
        model: config.openrouterModel ?? process.env.OPENROUTER_MODEL,
        baseUrl: config.openrouterBaseUrl ?? process.env.OPENROUTER_BASE_URL,
        siteName: config.openrouterSiteName ?? process.env.OPENROUTER_SITE_NAME,
      });
    case 'ollama':
      return new OllamaProvider({
        baseUrl: config.ollamaBaseUrl ?? process.env.OLLAMA_BASE_URL,
        model: config.ollamaModel ?? process.env.OLLAMA_MODEL,
      });
    case 'mock':
    default:
      return new MockLlmProvider();
  }
}

export function getProviderHealthSnapshot() {
  const configuredDefault = resolveProviderName();
  return {
    activeProvider: configuredDefault,
    providers: {
      openrouter: {
        configured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
        model: process.env.OPENROUTER_MODEL || 'nvidia/nemotron-3.5-lightning:free',
      },
      ollama: {
        configured: true,
        baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
        model: process.env.OLLAMA_MODEL || 'llama3.2',
      },
      mock: {
        configured: true,
        model: 'recon-mock-v1',
      },
    },
  };
}
