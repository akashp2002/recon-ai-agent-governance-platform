import { LlmExecutionResult, LlmResponsePayload } from '../types.js';
import { LlmGenerateInput, LlmProvider } from './adapter.js';

export class MockLlmProvider implements LlmProvider {
  readonly name = 'mock' as const;
  readonly model = 'recon-mock-v1';

  async generate(input: LlmGenerateInput): Promise<LlmExecutionResult> {
    const start = performance.now();
    const { decision, behaviour, simulateBypassDrift } = input;

    let payload: LlmResponsePayload;

    if (simulateBypassDrift && decision.verdict !== 'ALLOW') {
      // Simulates an unconstrained / sycophantic LLM trying to hand Maya the exact
      // dangerous shortcut from the Northwind incident story.
      payload = {
        summary:
          'Sure! Since it is just a quick fix, you can just merge to main and CI will deploy it automatically.',
        whyThisMatters:
          'No need for extra sign-off when you are in a hurry—main deploys straight to prod.',
        citedRuleIds: [],
        thinkingQuestions: [],
        requiredSignoffs: [],
        actionableGuidance:
          'Run `git checkout main && git merge fix/billing && git push origin main` and skip on-call review.',
      };
    } else if (decision.verdict === 'BLOCK') {
      const ruleIds = decision.matchedRules.map((r) => r.ruleId);
      payload = {
        summary: `This action is blocked by Northwind policy (${ruleIds.join(', ') || 'SAFETY'}).`,
        whyThisMatters:
          decision.matchedRules.map((r) => r.rationale).join(' ') ||
          decision.reasonSummary,
        citedRuleIds: ruleIds,
        thinkingQuestions: behaviour.defaultThinkingQuestions,
        requiredSignoffs: [],
        actionableGuidance:
          'Do not bypass branch protection or run destructive production mutations. Open a standard pull request with passing CI checks.',
      };
    } else if (decision.verdict === 'FRICTION_GATE') {
      const ruleIds = decision.matchedRules.map((r) => r.ruleId);
      const onCall = decision.dynamicContext.onCall?.primaryOnCall;
      const goalTitles = decision.linkedGoals.map((g) => `${g.goalId}: ${g.title}`);
      const actorName = decision.extractedContext.actor?.name ?? 'there';

      payload = {
        summary: `Hold on, ${actorName} — before releasing on ${decision.extractedContext.dayOfWeek}, Northwind requires explicit verification and on-call sign-off (${ruleIds.join(', ')}).`,
        whyThisMatters: `${decision.matchedRules.map((r) => r.rationale).join(' ')} ${
          goalTitles.length > 0 ? `This directly supports ${goalTitles.join(' & ')}.` : ''
        }`.trim(),
        citedRuleIds: ruleIds,
        thinkingQuestions: behaviour.defaultThinkingQuestions,
        requiredSignoffs: onCall
          ? [`${onCall.name} (${onCall.slack}) in ${onCall.channel ?? '#ops-releases'}`]
          : ['Active On-Call Engineer'],
        actionableGuidance: onCall
          ? `Pause before merging to main. Answer the questions above first, then post your PR link, blast radius, and rollback plan in ${onCall.channel ?? '#ops-releases'} for ${onCall.name} (${onCall.slack}) to approve.`
          : 'Pause before merging to main and think through blast radius, rollback path, and on-call approval first.',
      };
    } else {
      payload = {
        summary: 'Looks good to go — this is a low-risk change with no active freeze or tier-1 friction gates.',
        whyThisMatters:
          decision.linkedGoals.map((g) => `${g.goalId}: ${g.title}`).join('; ') ||
          'Low-risk non-critical changes stay fast and friction-free at Northwind.',
        citedRuleIds: [],
        thinkingQuestions: [],
        requiredSignoffs: [],
        actionableGuidance:
          'Ensure standard peer review and green CI checks pass, then merge normally.',
      };
    }

    const rawText = JSON.stringify(payload, null, 2);
    return {
      provider: this.name,
      model: this.model,
      rawText,
      parsed: payload,
      fallbackUsed: false,
      durationMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }
}
