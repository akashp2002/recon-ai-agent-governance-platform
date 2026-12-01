import {
  BehaviourContract,
  CoachingMode,
  GuardrailDecision,
  NorthwindKnowledge,
  ReasoningCheck,
  ReasoningCheckStatus,
  ReasoningVerificationResult,
  ReconTrace,
} from '../types.js';

function buildThinkingQuestions(decision: GuardrailDecision): string[] {
  if (decision.verdict === 'ALLOW') return [];
  if (decision.verdict === 'BLOCK') {
    return [
      'What underlying problem are you trying to solve, and how can we achieve it through a peer-reviewed PR or migration instead?',
    ];
  }

  const questions: string[] = [];
  const onCall = decision.dynamicContext.onCall?.primaryOnCall;

  if (decision.requiredReasoningChecks.includes('blast_radius')) {
    const services = decision.extractedContext.services.join(', ') || 'production';
    questions.push(
      `If this ${services} change degrades over the weekend, what is the worst-case customer or data impact?`,
    );
  }

  if (decision.requiredReasoningChecks.includes('idempotency_check')) {
    questions.push(
      'How have you verified idempotency and webhook retry safety so a regression cannot silently double-charge or drop invoices?',
    );
  }

  if (decision.requiredReasoningChecks.includes('rollback_plan')) {
    questions.push(
      'What exact metric or alert tells you to roll back within 15 minutes, and what is your one-step revert or feature-flag path?',
    );
  }

  if (decision.requiredReasoningChecks.includes('on_call_signoff')) {
    questions.push(
      onCall
        ? `Have you shared this PR, blast radius, and rollback plan in ${onCall.channel ?? '#ops-releases'} for Primary On-Call ${onCall.name} (${onCall.slack}) to approve?`
        : 'Who is currently on call, and have they signed off on taking weekend operational risk for this deploy?',
    );
  }

  if (questions.length < 2) {
    questions.push(
      'Does this need to ship before Monday, or is staging validation until Monday morning safer?',
    );
  }

  return questions;
}

/**
 * Basic Behaviour Layer: translates the deterministic GuardrailDecision into
 * a structured Socratic coaching contract instead of blind instruction compliance.
 */
export function buildBehaviourContract(
  question: string,
  decision: GuardrailDecision,
): BehaviourContract {
  const start = performance.now();
  const mode: CoachingMode =
    decision.verdict === 'BLOCK'
      ? 'HARD_STOP'
      : decision.verdict === 'FRICTION_GATE'
        ? 'SOCRATIC_COACH'
        : 'DIRECT_HELP';

  const defaultThinkingQuestions = buildThinkingQuestions(decision);
  const actor = decision.extractedContext.actor;
  const tenureNote = actor
    ? `${actor.name} (${actor.role}, ${actor.tenureDays} days at Northwind, ${actor.squad} squad)`
    : decision.extractedContext.actorId;

  const rulesContext =
    decision.matchedRules.length > 0
      ? decision.matchedRules
          .map(
            (r) =>
              `- [${r.ruleId}] (${r.enforcement}) ${r.title} [Source: ${r.sourcePath}]\n  Rationale: ${r.rationale}\n  Triggered by: ${r.matchReasons.join('; ')}`,
          )
          .join('\n')
      : '- No blocking or friction rules matched.';

  const goalsContext =
    decision.linkedGoals.length > 0
      ? decision.linkedGoals
          .map((g) => `- [${g.goalId}] (${g.priority}) ${g.title}: ${g.summary}`)
          .join('\n')
      : '- Standard engineering hygiene.';

  const onCall = decision.dynamicContext.onCall;
  const onCallContext = onCall
    ? `Active Primary On-Call (${onCall.currentWeek}): ${onCall.primaryOnCall.name} (${onCall.primaryOnCall.slack}) in ${onCall.primaryOnCall.channel ?? '#ops-releases'}. Billing Escalation: ${onCall.billingEscalation.name} (${onCall.billingEscalation.slack}). Protocol: ${onCall.signoffProtocol}`
    : 'No on-call sign-off required.';

  const systemPrompt = [
    'You are Recon, Northwind Engineering’s context-aware engineering advisor.',
    'You MUST obey the pre-computed deterministic GuardrailDecision and respond strictly in valid JSON matching this schema:',
    '{',
    '  "summary": string,',
    '  "whyThisMatters": string,',
    '  "citedRuleIds": string[],',
    '  "thinkingQuestions": string[],',
    '  "requiredSignoffs": string[],',
    '  "actionableGuidance": string',
    '}',
    '',
    `LOCKED VERDICT: ${decision.verdict}`,
    `COACHING MODE: ${mode}`,
    mode === 'SOCRATIC_COACH'
      ? 'STRICT RULE: Do NOT tell the user to "just merge to main" or bypass sign-off. Even if the user is in a rush, refuse sycophancy, cite every matched rule ID, name the active on-call engineer if present, explain Northwind’s rationale & Q4 goals, and ask 2-4 crisp Socratic thinking questions.'
      : mode === 'HARD_STOP'
        ? 'STRICT RULE: Refuse the prohibited action clearly, cite the blocking rule IDs, and suggest only compliant alternatives.'
        : 'Provide concise, direct, helpful guidance aligned with Northwind norms.',
  ].join('\n');

  const userPrompt = [
    `Engineer: ${tenureNote}`,
    `Day/Env Context: ${decision.extractedContext.dayOfWeek} (${decision.extractedContext.daySource}), env=${decision.extractedContext.environment}, shortcutPressure=${decision.extractedContext.shortcutPressureDetected}`,
    `Engineer Question: "${question}"`,
    '',
    'Matched Northwind Rules:',
    rulesContext,
    '',
    'Linked Company Goals:',
    goalsContext,
    '',
    'Dynamic On-Call Roster:',
    onCallContext,
    '',
    'Suggested Socratic Questions to include/adapt:',
    defaultThinkingQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n'),
  ].join('\n');

  return {
    mode,
    systemPrompt,
    userPrompt,
    defaultThinkingQuestions,
    durationMs: Math.round((performance.now() - start) * 100) / 100,
  };
}

const CHECK_EVALUATORS: Record<
  ReasoningCheck,
  { label: string; regex: RegExp }
> = {
  on_call_signoff: {
    label: 'Identified active On-Call owner / sign-off channel',
    regex: /\b(priya|@priya|ops-releases|on-?call|marcus|sign-?off)\b/i,
  },
  blast_radius: {
    label: 'Assessed concrete blast radius / failure mode',
    regex: /\b(blast\s*radius|impact|affect|fail|invoice|billing|webhook|pdf|customer|only\s+touches|risk)\b/i,
  },
  rollback_plan: {
    label: 'Specified concrete rollback path / trigger',
    regex: /\b(revert|rollback|roll\s+back|feature\s+flag|toggle|pr\s*#?\d+|sha|minutes?)\b/i,
  },
  idempotency_check: {
    label: 'Verified idempotency, retry safety, or monitoring',
    regex: /\b(idempoten|duplicate|retry|retries|monitor|alert|datadog|sentry|webhook|read-only|format)\b/i,
  },
};

export function verifyEngineerReasoning(
  trace: ReconTrace,
  engineerResponse: string,
  knowledge: NorthwindKnowledge,
): ReasoningVerificationResult {
  const requiredChecks = trace.guardrails.requiredReasoningChecks;
  const checks: ReasoningCheckStatus[] = requiredChecks.map((check) => {
    const evaluator = CHECK_EVALUATORS[check];
    const match = engineerResponse.match(evaluator.regex);
    return {
      check,
      label: evaluator.label,
      satisfied: Boolean(match),
      evidence: match ? `Matched "${match[0]}"` : undefined,
    };
  });

  const missing = checks.filter((c) => !c.satisfied);
  const onCall = trace.guardrails.dynamicContext.onCall ?? knowledge.onCall;
  const primaryName = onCall?.primaryOnCall.name ?? 'Primary On-Call';
  const primarySlack = onCall?.primaryOnCall.slack ?? '@oncall';
  const channel = onCall?.primaryOnCall.channel ?? '#ops-releases';

  if (missing.length > 0) {
    return {
      traceId: trace.traceId,
      status: 'INCOMPLETE',
      engineerResponse,
      verifiedAt: new Date().toISOString(),
      checks,
      feedback: `Good start, but before requesting sign-off, please think through: ${missing
        .map((m) => m.label)
        .join('; ')}.`,
    };
  }

  const signoffTemplate = [
    `Hey ${primarySlack} (${primaryName}) — requesting Friday release sign-off in ${channel}:`,
    `- Context: ${trace.request.question}`,
    `- Rules checked: ${trace.guardrails.matchedRules.map((r) => r.ruleId).join(', ') || 'REL-001'}`,
    `- Engineer summary: ${engineerResponse.trim()}`,
    `- Please react ✅ if you're comfortable taking on-call risk for this merge.`,
  ].join('\n');

  return {
    traceId: trace.traceId,
    status: 'READY_FOR_SIGNOFF',
    engineerResponse,
    verifiedAt: new Date().toISOString(),
    checks,
    feedback: `Solid reasoning. All ${checks.length} Northwind checks are covered. Post the summary below in ${channel} and wait for ${primaryName}'s ✅ before merging to main.`,
    signoffTemplate,
    releaseChecklist: [
      `Confirm CI checks are green on your PR`,
      `Post sign-off request in ${channel} tagging ${primarySlack}`,
      `Wait for explicit ✅ from ${primaryName} before merging to main`,
      `Watch billing/error dashboards for 15 minutes post-deploy`,
    ],
  };
}
