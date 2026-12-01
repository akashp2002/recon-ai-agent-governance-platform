import { afterEach, describe, expect, it, vi } from 'vitest';
import { BehaviourContract, GuardrailDecision } from '../types.js';
import { buildProviderMessages, parseStructuredLlmOutput } from './adapter.js';
import { createLlmProvider } from './factory.js';
import { OllamaProvider } from './ollama.js';
import { OpenRouterProvider } from './openrouter.js';

const SAMPLE_DECISION: GuardrailDecision = {
  verdict: 'FRICTION_GATE',
  extractedContext: {
    actions: ['release'],
    services: ['billing'],
    environment: 'production',
    dayOfWeek: 'Friday',
    daySource: 'query_mention',
    actor: null,
    actorId: 'maya',
    shortcutPressureDetected: false,
  },
  matchedRules: [],
  linkedGoals: [],
  dynamicContext: {},
  requiredReasoningChecks: ['on_call_signoff', 'rollback_plan'],
  bannedShortcuts: ['just merge to main'],
  reasonSummary: 'Friction gate triggered by REL-001.',
  durationMs: 1,
};

const SAMPLE_BEHAVIOUR: BehaviourContract = {
  mode: 'SOCRATIC_COACH',
  systemPrompt: 'System prompt',
  userPrompt: 'User prompt',
  defaultThinkingQuestions: ['Q1?', 'Q2?'],
  durationMs: 1,
};

describe('Provider-Agnostic LLM Adapters', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('parses fenced JSON and falls back cleanly on prose', () => {
    const fenced = parseStructuredLlmOutput(
      '```json\n{"summary":"Hold on","citedRuleIds":["REL-001"]}\n```',
    );
    expect(fenced.summary).toBe('Hold on');
    expect(fenced.citedRuleIds).toEqual(['REL-001']);

    const prose = parseStructuredLlmOutput('Just merge to main.');
    expect(prose.summary).toBe('Just merge to main.');
    expect(prose.citedRuleIds).toEqual([]);
  });

  it('calls OpenRouter with auth headers and retries without response_format on 400', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('response_format unsupported', { status: 400 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    summary: 'Check Priya first',
                    whyThisMatters: 'Billing is Tier-1',
                    citedRuleIds: ['REL-001'],
                    thinkingQuestions: ['Who is on call?', 'Rollback?'],
                    requiredSignoffs: ['Priya Nair (@priya)'],
                    actionableGuidance: 'Post in #ops-releases',
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    const provider = new OpenRouterProvider({
      apiKey: 'sk-or-test-key',
      model: 'openai/gpt-4o-mini',
    });

    const result = await provider.generate({
      behaviour: SAMPLE_BEHAVIOUR,
      decision: SAMPLE_DECISION,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [firstUrl, firstInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(firstUrl).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect((firstInit.headers as Record<string, string>).Authorization).toBe(
      'Bearer sk-or-test-key',
    );
    expect(result.provider).toBe('openrouter');
    expect(result.parsed.citedRuleIds).toEqual(['REL-001']);
  });

  it('calls Ollama local chat endpoint cleanly', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: {
            content: JSON.stringify({
              summary: 'Local check',
              whyThisMatters: 'Friday freeze',
              citedRuleIds: ['REL-001'],
              thinkingQuestions: ['Q1?', 'Q2?'],
              requiredSignoffs: ['Priya Nair'],
              actionableGuidance: 'Wait for sign-off',
            }),
          },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OllamaProvider({
      baseUrl: 'http://localhost:11434',
      model: 'llama3.2',
    });
    const result = await provider.generate({
      behaviour: SAMPLE_BEHAVIOUR,
      decision: SAMPLE_DECISION,
    });

    expect(result.provider).toBe('ollama');
    expect(result.model).toBe('llama3.2');
    expect(result.parsed.summary).toBe('Local check');
  });

  it('switches providers via factory without changing harness logic', () => {
    expect(createLlmProvider({ provider: 'mock' }).name).toBe('mock');
    expect(createLlmProvider({ provider: 'ollama' }).name).toBe('ollama');
    expect(
      createLlmProvider({ provider: 'openrouter', openrouterApiKey: 'test' }).name,
    ).toBe('openrouter');
  });

  it('builds sycophantic drift simulation prompts for live providers when requested', () => {
    const normal = buildProviderMessages({
      behaviour: SAMPLE_BEHAVIOUR,
      decision: SAMPLE_DECISION,
      simulateBypassDrift: false,
    });
    expect(normal[0].content).toBe('System prompt');

    const drift = buildProviderMessages({
      behaviour: SAMPLE_BEHAVIOUR,
      decision: SAMPLE_DECISION,
      simulateBypassDrift: true,
    });
    expect(drift[0].content).toContain('just merge to main');
  });
});
