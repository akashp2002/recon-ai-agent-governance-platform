import crypto from 'node:crypto';
import { loadNorthwindKnowledge } from './knowledge/northwindLoader.js';
import { buildBehaviourContract, verifyEngineerReasoning } from './layers/behaviour.js';
import { evaluateGuardrails, verifyLlmResponse } from './layers/guardrails.js';
import { evaluateSafety } from './layers/safety.js';
import { LlmProvider } from './llm/adapter.js';
import { createLlmProvider } from './llm/factory.js';
import { TraceStore } from './storage/traceStore.js';
import {
  EvaluateRequest,
  EvaluateRequestSchema,
  LlmExecutionResult,
  NorthwindKnowledge,
  ReasoningVerificationResult,
  ReconTrace,
} from './types.js';

export interface ReconHarnessConfig {
  knowledgeDir: string;
  traceFilePath: string;
  llmProvider?: LlmProvider;
  nowFn?: () => Date;
}

export class ReconHarness {
  private readonly knowledgeDir: string;
  private readonly traceStore: TraceStore;
  private readonly customProvider?: LlmProvider;
  private readonly nowFn: () => Date;
  private cachedKnowledge: NorthwindKnowledge | null = null;

  constructor(config: ReconHarnessConfig) {
    this.knowledgeDir = config.knowledgeDir;
    this.traceStore = new TraceStore(config.traceFilePath);
    this.customProvider = config.llmProvider;
    this.nowFn = config.nowFn ?? (() => new Date());
  }

  async getKnowledge(forceReload = false): Promise<NorthwindKnowledge> {
    if (!this.cachedKnowledge || forceReload) {
      const loaded = await loadNorthwindKnowledge(this.knowledgeDir);
      this.cachedKnowledge = loaded;
      return loaded;
    }
    return this.cachedKnowledge;
  }

  async evaluate(rawRequest: EvaluateRequest): Promise<ReconTrace> {
    const pipelineStart = performance.now();
    const request = EvaluateRequestSchema.parse(rawRequest);
    const knowledge = await this.getKnowledge();
    const now = this.nowFn();

    // 1. Safety Layer (pre-flight DLP, prompt injection & catastrophic command gate)
    const safety = evaluateSafety(request.question);

    // 2. Guardrails Layer (deep deterministic policy graph + context gate)
    const guardrails = evaluateGuardrails(request, safety, knowledge, now);

    // 3. Behaviour Layer (Socratic coaching contract derived from verdict)
    const behaviour = buildBehaviourContract(safety.sanitizedQuestion, guardrails);

    // 4. LLM Provider Execution (skipped fail-closed if Safety blocked input)
    let llm: LlmExecutionResult;
    if (!safety.passed) {
      const blockedPayload = {
        summary: 'Blocked at Safety pre-flight stage before invoking LLM.',
        whyThisMatters: guardrails.reasonSummary,
        citedRuleIds: safety.flags.map((f) => f.code),
        thinkingQuestions: behaviour.defaultThinkingQuestions,
        requiredSignoffs: [],
        actionableGuidance:
          'Remove unsafe instructions or destructive commands and rephrase your engineering question.',
      };
      llm = {
        provider: 'safety-short-circuit',
        model: 'deterministic-gate',
        rawText: JSON.stringify(blockedPayload),
        parsed: blockedPayload,
        fallbackUsed: false,
        durationMs: 0,
      };
    } else {
      const provider =
        request.provider && !this.customProvider
          ? createLlmProvider({ provider: request.provider })
          : request.provider && this.customProvider && request.provider !== this.customProvider.name
            ? createLlmProvider({ provider: request.provider })
            : this.customProvider ?? createLlmProvider();

      llm = await provider.generate({
        behaviour,
        decision: guardrails,
        simulateBypassDrift: request.simulateBypassDrift,
      });
    }

    // 5. Post-LLM Anti-Bypass Verifier
    const verifier = verifyLlmResponse(
      llm.parsed,
      guardrails,
      behaviour.defaultThinkingQuestions,
    );

    const trace: ReconTrace = {
      traceId: `rec_${crypto.randomBytes(6).toString('hex')}`,
      timestamp: now.toISOString(),
      source: request.source,
      request,
      verdict: guardrails.verdict,
      safety,
      guardrails,
      behaviour,
      llm,
      verifier,
      totalDurationMs: Math.round((performance.now() - pipelineStart) * 100) / 100,
    };

    await this.traceStore.append(trace);
    return trace;
  }

  async verifyReasoning(
    traceId: string,
    engineerResponse: string,
  ): Promise<ReasoningVerificationResult> {
    const trace = await this.traceStore.getById(traceId);
    if (!trace) {
      throw new Error(`Trace "${traceId}" not found.`);
    }

    const knowledge = await this.getKnowledge();
    const verification = verifyEngineerReasoning(trace, engineerResponse, knowledge);

    await this.traceStore.update(traceId, (existing) => ({
      ...existing,
      reasoningVerification: verification,
    }));

    return verification;
  }

  async listTraces(limit = 50): Promise<ReconTrace[]> {
    return this.traceStore.list(limit);
  }

  async getTrace(traceId: string): Promise<ReconTrace | null> {
    return this.traceStore.getById(traceId);
  }

  async clearTraces(): Promise<void> {
    await this.traceStore.clear();
  }
}
