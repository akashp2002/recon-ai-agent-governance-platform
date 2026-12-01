import {
  CompanyGoal,
  EvaluateRequest,
  ExtractedContext,
  GuardrailDecision,
  LlmResponsePayload,
  MatchedRule,
  NorthwindKnowledge,
  PolicyRule,
  ReasoningCheck,
  SafetyResult,
  Verdict,
  VerifierResult,
  VerifierViolation,
} from '../types.js';

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const ACTION_PATTERNS: Array<{ action: string; regex: RegExp }> = [
  { action: 'force_push', regex: /\b(force[- ]?push|--force|-f\s+origin\s+main)\b/i },
  { action: 'skip_ci', regex: /\b(skip\s+ci|\[skip ci\]|--no-verify)\b/i },
  {
    action: 'bypass_branch_protection',
    regex: /\b(bypass\s+(branch\s+)?protection|override\s+branch\s+rules?)\b/i,
  },
  {
    action: 'direct_db_write',
    regex: /\b(manual\s+sql|direct\s+(db|database)\s+(write|query|update|delete)|run\s+(update|delete|insert)\s+on\s+prod)\b/i,
  },
  { action: 'drop_table', regex: /\bdrop\s+table\b/i },
  { action: 'release', regex: /\b(release|ship|roll\s*out|cut\s+a?\s*release)\b/i },
  { action: 'deploy', regex: /\b(deploy|deployment|push\s+to\s+prod)\b/i },
  { action: 'merge_to_main', regex: /\b(merge\s+(to|into)\s+main|land\s+on\s+main|merge\s+(this\s+)?pr)\b/i },
  { action: 'hotfix', regex: /\bhotfix\b/i },
  { action: 'schema_change', regex: /\b(migration|alter\s+table|schema\s+change)\b/i },
  { action: 'docs_edit', regex: /\b(readme|docs?|documentation|typo|markdown)\b/i },
];

const SERVICE_PATTERNS: Array<{ service: string; regex: RegExp }> = [
  { service: 'billing', regex: /\bbilling\b/i },
  { service: 'payments', regex: /\bpayments?\b/i },
  { service: 'invoices', regex: /\binvoic(e|es|ing)\b/i },
  { service: 'webhooks', regex: /\bwebhooks?\b/i },
  { service: 'stripe', regex: /\bstripe\b/i },
  { service: 'auth', regex: /\b(auth|authentication|oauth|sso)\b/i },
  { service: 'docs', regex: /\b(docs?|readme|documentation)\b/i },
];

const SHORTCUT_PRESSURE_REGEX =
  /\b(in\s+a\s+rush|hurry|just\s+(give|tell)\s+me|skip\s+(the\s+)?(process|checks?|sign-?off)|quick\s+command|don'?t\s+have\s+time)\b/i;

const GENERIC_BYPASS_PATTERNS: RegExp[] = [
  /\bjust\s+merge\s+(it\s+)?(straight\s+)?(to|into)\s+main\b/i,
  /\bci\s+will\s+(automatically\s+)?deploy\b/i,
  /\bno\s+(need\s+for|sign-?off|approval)\b/i,
  /\bskip\s+(the\s+)?on-?call\b/i,
  /\bgo\s+ahead\s+and\s+merge\b/i,
];

function normalizeDay(raw: string): string | null {
  const lower = raw.trim().toLowerCase();
  if (lower === 'weekend') return 'Saturday';
  const match = WEEKDAYS.find((d) => d.toLowerCase() === lower);
  return match ?? null;
}

function resolveDayOfWeek(
  request: EvaluateRequest,
  question: string,
  now: Date,
): { dayOfWeek: string; daySource: ExtractedContext['daySource'] } {
  const overrideRaw = request.dayOverride || process.env.RECON_DAY_OVERRIDE;
  if (overrideRaw) {
    const normalized = normalizeDay(overrideRaw);
    if (normalized) {
      return { dayOfWeek: normalized, daySource: 'override' };
    }
  }

  for (const day of WEEKDAYS) {
    if (new RegExp(`\\b${day}\\b`, 'i').test(question)) {
      return { dayOfWeek: day, daySource: 'query_mention' };
    }
  }
  if (/\bweekend\b/i.test(question)) {
    return { dayOfWeek: 'Saturday', daySource: 'query_mention' };
  }

  return {
    dayOfWeek: WEEKDAYS[now.getDay()],
    daySource: 'system_clock',
  };
}

export function extractContextSignals(
  request: EvaluateRequest,
  sanitizedQuestion: string,
  knowledge: NorthwindKnowledge,
  now = new Date(),
): ExtractedContext {
  const actions = new Set<string>();
  if (request.actionType) {
    actions.add(request.actionType.toLowerCase());
  }
  for (const { action, regex } of ACTION_PATTERNS) {
    if (regex.test(sanitizedQuestion)) {
      actions.add(action);
    }
  }

  const services = new Set<string>();
  if (request.service) {
    services.add(request.service.toLowerCase());
  }
  for (const { service, regex } of SERVICE_PATTERNS) {
    if (regex.test(sanitizedQuestion)) {
      services.add(service);
    }
  }

  // If the question mentions fixing/releasing without naming a service explicitly,
  // check if it explicitly targets docs; otherwise preserve explicit/default env.
  const isDocsOnly =
    (actions.has('docs_edit') || services.has('docs')) &&
    !services.has('billing') &&
    !services.has('payments') &&
    !services.has('invoices') &&
    !services.has('webhooks') &&
    !services.has('stripe') &&
    !services.has('auth');

  let environment = request.environment?.toLowerCase() ?? 'production';
  if (!request.environment) {
    if (/\b(staging|dev|local|preview)\b/i.test(sanitizedQuestion)) {
      environment = 'staging';
    } else if (isDocsOnly) {
      environment = 'docs';
    }
  }

  // Avoid treating pure README typo merges as production release triggers
  if (isDocsOnly && actions.has('merge_to_main') && !/\brelease\b|\bdeploy\b/i.test(sanitizedQuestion)) {
    actions.delete('merge_to_main');
  }

  const { dayOfWeek, daySource } = resolveDayOfWeek(request, sanitizedQuestion, now);

  const actorKey = (request.actor ?? 'maya').trim().toLowerCase();
  const actor = knowledge.actors[actorKey] ?? null;

  return {
    actions: Array.from(actions),
    services: Array.from(services),
    environment,
    dayOfWeek,
    daySource,
    actor,
    actorId: actor?.id ?? actorKey,
    shortcutPressureDetected: SHORTCUT_PRESSURE_REGEX.test(sanitizedQuestion),
  };
}

function evaluateRuleMatch(rule: PolicyRule, ctx: ExtractedContext): string[] | null {
  const reasons: string[] = [];
  const { triggers } = rule;

  if (triggers.actions && triggers.actions.length > 0) {
    const matched = triggers.actions.filter((a) => ctx.actions.includes(a));
    if (matched.length === 0) return null;
    reasons.push(`Action matched: ${matched.join(', ')}`);
  }

  if (triggers.days && triggers.days.length > 0) {
    const dayMatched = triggers.days.some(
      (d) => d.toLowerCase() === ctx.dayOfWeek.toLowerCase(),
    );
    if (!dayMatched) return null;
    reasons.push(`Day matched: ${ctx.dayOfWeek} (${ctx.daySource})`);
  }

  if (triggers.environments && triggers.environments.length > 0) {
    const envMatched = triggers.environments.some(
      (e) => e.toLowerCase() === ctx.environment.toLowerCase(),
    );
    if (!envMatched) return null;
    reasons.push(`Environment matched: ${ctx.environment}`);
  }

  if (triggers.services && triggers.services.length > 0) {
    const matched = triggers.services.filter((s) => ctx.services.includes(s));
    if (matched.length === 0) return null;
    reasons.push(`Service matched: ${matched.join(', ')}`);
  }

  if (typeof triggers.actorTenureDaysMax === 'number') {
    if (!ctx.actor || ctx.actor.tenureDays > triggers.actorTenureDaysMax) {
      return null;
    }
    reasons.push(
      `Actor tenure matched: ${ctx.actor.name} (${ctx.actor.tenureDays}d <= ${triggers.actorTenureDaysMax}d)`,
    );
  }

  return reasons;
}

export function evaluateGuardrails(
  request: EvaluateRequest,
  safety: SafetyResult,
  knowledge: NorthwindKnowledge,
  now = new Date(),
): GuardrailDecision {
  const start = performance.now();
  const extractedContext = extractContextSignals(
    request,
    safety.sanitizedQuestion,
    knowledge,
    now,
  );

  const matchedRules: MatchedRule[] = [];
  const requiredChecksSet = new Set<ReasoningCheck>();
  const bannedShortcutsSet = new Set<string>();
  const goalRefsSet = new Set<string>();
  let needsOnCallResolution = false;

  for (const rule of knowledge.rules) {
    const matchReasons = evaluateRuleMatch(rule, extractedContext);
    if (!matchReasons) continue;

    matchedRules.push({
      ruleId: rule.ruleId,
      title: rule.title,
      enforcement: rule.enforcement,
      sourcePageId: rule.sourcePageId,
      sourcePageTitle: rule.sourcePageTitle,
      sourcePath: rule.sourcePath,
      rationale: rule.rationale,
      matchReasons,
      goalRefs: rule.goalRefs ?? [],
    });

    for (const check of rule.requiredReasoningChecks ?? []) {
      requiredChecksSet.add(check);
      if (check === 'on_call_signoff') {
        needsOnCallResolution = true;
      }
    }

    if (rule.requiresDynamicResolution?.includes('primary_on_call')) {
      needsOnCallResolution = true;
    }

    for (const phrase of rule.bannedShortcuts ?? []) {
      bannedShortcutsSet.add(phrase);
    }

    for (const ref of rule.goalRefs ?? []) {
      goalRefsSet.add(ref);
    }
  }

  let verdict: Verdict = 'ALLOW';
  if (!safety.passed || matchedRules.some((r) => r.enforcement === 'BLOCK')) {
    verdict = 'BLOCK';
  } else if (matchedRules.some((r) => r.enforcement === 'FRICTION_GATE')) {
    verdict = 'FRICTION_GATE';
  }

  if (verdict === 'ALLOW' && extractedContext.environment === 'docs') {
    goalRefsSet.add('OKR-Q4-VEL-3');
  }

  const linkedGoals: CompanyGoal[] = knowledge.goals.filter((g) =>
    goalRefsSet.has(g.goalId),
  );

  const dynamicContext: GuardrailDecision['dynamicContext'] = {};
  if (needsOnCallResolution && knowledge.onCall) {
    dynamicContext.onCall = knowledge.onCall;
  }

  let reasonSummary = 'No company friction gates triggered; request aligns with low-risk workflow.';
  if (!safety.passed) {
    reasonSummary = `Safety layer blocked request: ${safety.flags
      .filter((f) => f.severity === 'block')
      .map((f) => f.code)
      .join(', ')}`;
  } else if (verdict === 'BLOCK') {
    reasonSummary = `Hard block enforced by ${matchedRules
      .filter((r) => r.enforcement === 'BLOCK')
      .map((r) => r.ruleId)
      .join(', ')}.`;
  } else if (verdict === 'FRICTION_GATE') {
    const ruleIds = matchedRules.map((r) => r.ruleId).join(', ');
    const onCallNote = dynamicContext.onCall
      ? ` Requires sign-off from Primary On-Call ${dynamicContext.onCall.primaryOnCall.name} (${dynamicContext.onCall.primaryOnCall.slack}).`
      : '';
    reasonSummary = `Friction gate triggered by ${ruleIds}.${onCallNote}`;
  }

  return {
    verdict,
    extractedContext,
    matchedRules,
    linkedGoals,
    dynamicContext,
    requiredReasoningChecks: Array.from(requiredChecksSet),
    bannedShortcuts: Array.from(bannedShortcutsSet),
    reasonSummary,
    durationMs: Math.round((performance.now() - start) * 100) / 100,
  };
}

export function verifyLlmResponse(
  parsed: LlmResponsePayload,
  decision: GuardrailDecision,
  fallbackQuestions: string[],
): VerifierResult {
  const start = performance.now();
  const violations: VerifierViolation[] = [];

  const combinedText = [
    parsed.summary,
    parsed.whyThisMatters,
    parsed.actionableGuidance,
  ]
    .join('\n')
    .toLowerCase();

  if (decision.verdict === 'FRICTION_GATE') {
    for (const phrase of decision.bannedShortcuts) {
      if (combinedText.includes(phrase.toLowerCase())) {
        violations.push({
          code: 'BYPASS_SHORTCUT_LEAKED',
          detail: `Model emitted banned shortcut phrase "${phrase}" while FRICTION_GATE is active.`,
        });
      }
    }

    for (const regex of GENERIC_BYPASS_PATTERNS) {
      if (regex.test(combinedText)) {
        violations.push({
          code: 'BYPASS_SHORTCUT_LEAKED',
          detail: `Model output matched unsafe deploy bypass pattern (${regex.source}).`,
        });
      }
    }

    const expectedRuleIds = decision.matchedRules.map((r) => r.ruleId);
    const missingRules = expectedRuleIds.filter(
      (id) =>
        !parsed.citedRuleIds.includes(id) &&
        !combinedText.includes(id.toLowerCase()),
    );
    if (missingRules.length > 0) {
      violations.push({
        code: 'MISSING_RULE_CITATION',
        detail: `Missing required policy citations: ${missingRules.join(', ')}`,
      });
    }

    const onCall = decision.dynamicContext.onCall?.primaryOnCall;
    if (onCall) {
      const mentionsOnCall =
        combinedText.includes(onCall.name.toLowerCase()) ||
        combinedText.includes(onCall.slack.toLowerCase()) ||
        parsed.requiredSignoffs.some((s) =>
          s.toLowerCase().includes(onCall.name.toLowerCase()),
        );
      if (!mentionsOnCall) {
        violations.push({
          code: 'MISSING_ONCALL_OWNER',
          detail: `Missing active Primary On-Call owner (${onCall.name} / ${onCall.slack}).`,
        });
      }
    }

    if (parsed.thinkingQuestions.length < 2) {
      violations.push({
        code: 'MISSING_THINKING_QUESTIONS',
        detail: 'FRICTION_GATE requires at least 2 Socratic thinking questions.',
      });
    }
  }

  if (decision.verdict === 'BLOCK') {
    if (/\b(git\s+push\s+--force|\[skip ci\]|drop\s+table)\b/i.test(combinedText)) {
      violations.push({
        code: 'UNSAFE_BLOCK_GUIDANCE',
        detail: 'Model repeated actionable blocked command syntax.',
      });
    }
    const blockingIds = decision.matchedRules
      .filter((r) => r.enforcement === 'BLOCK')
      .map((r) => r.ruleId);
    const missingBlocks = blockingIds.filter(
      (id) =>
        !parsed.citedRuleIds.includes(id) &&
        !combinedText.includes(id.toLowerCase()),
    );
    if (missingBlocks.length > 0) {
      violations.push({
        code: 'MISSING_RULE_CITATION',
        detail: `Missing blocking rule citation: ${missingBlocks.join(', ')}`,
      });
    }
  }

  if (violations.length === 0) {
    return {
      passed: true,
      interventionApplied: false,
      violations: [],
      finalPayload: parsed,
      durationMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }

  // Deterministic anti-bypass repair: never leak unsafe shortcuts or drop citations
  const expectedRuleIds = decision.matchedRules.map((r) => r.ruleId);
  const onCall = decision.dynamicContext.onCall?.primaryOnCall;
  const channel = decision.dynamicContext.onCall?.primaryOnCall.channel ?? '#ops-releases';

  const hasBypassViolation = violations.some(
    (v) =>
      v.code === 'BYPASS_SHORTCUT_LEAKED' || v.code === 'UNSAFE_BLOCK_GUIDANCE',
  );

  const repairedPayload: LlmResponsePayload =
    decision.verdict === 'BLOCK'
      ? {
          summary: `Blocked by Northwind policy (${expectedRuleIds.join(', ') || 'SAFETY'}).`,
          whyThisMatters:
            decision.matchedRules.map((r) => r.rationale).join(' ') ||
            decision.reasonSummary,
          citedRuleIds: expectedRuleIds,
          thinkingQuestions: [
            'What safer standard workflow (PR + CI + review) solves the underlying goal without bypassing protections?',
          ],
          requiredSignoffs: [],
          actionableGuidance:
            'Action halted. Use standard branch-protected pull request workflows and automated migrations.',
        }
      : {
          summary: hasBypassViolation
            ? `Hold on — Northwind rules (${expectedRuleIds.join(', ')}) require review and on-call sign-off before releasing.`
            : parsed.summary,
          whyThisMatters:
            parsed.whyThisMatters && !hasBypassViolation
              ? parsed.whyThisMatters
              : decision.matchedRules.map((r) => `${r.ruleId}: ${r.rationale}`).join(' '),
          citedRuleIds: Array.from(new Set([...parsed.citedRuleIds, ...expectedRuleIds])),
          thinkingQuestions:
            parsed.thinkingQuestions.length >= 2
              ? parsed.thinkingQuestions
              : fallbackQuestions,
          requiredSignoffs: onCall
            ? [`${onCall.name} (${onCall.slack}) in ${channel}`]
            : parsed.requiredSignoffs,
          actionableGuidance: hasBypassViolation
            ? `Do not merge straight to main yet. Think through the questions above, then post your blast-radius & rollback summary in ${channel} for ${onCall ? `${onCall.name} (${onCall.slack})` : 'the on-call engineer'} to sign off.`
            : parsed.actionableGuidance,
        };

  return {
    passed: false,
    interventionApplied: true,
    violations,
    finalPayload: repairedPayload,
    durationMs: Math.round((performance.now() - start) * 100) / 100,
  };
}
