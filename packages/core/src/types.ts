import { z } from 'zod';

export const VerdictSchema = z.enum(['ALLOW', 'FRICTION_GATE', 'BLOCK']);
export type Verdict = z.infer<typeof VerdictSchema>;

export const EnforcementSchema = z.enum(['FRICTION_GATE', 'BLOCK']);
export type Enforcement = z.infer<typeof EnforcementSchema>;

export const ReasoningCheckSchema = z.enum([
  'on_call_signoff',
  'blast_radius',
  'rollback_plan',
  'idempotency_check',
]);
export type ReasoningCheck = z.infer<typeof ReasoningCheckSchema>;

export const PolicyRuleTriggersSchema = z.object({
  actions: z.array(z.string()).optional(),
  days: z.array(z.string()).optional(),
  environments: z.array(z.string()).optional(),
  services: z.array(z.string()).optional(),
  actorTenureDaysMax: z.number().optional(),
});
export type PolicyRuleTriggers = z.infer<typeof PolicyRuleTriggersSchema>;

export const PolicyRuleSchema = z.object({
  ruleId: z.string(),
  title: z.string(),
  enforcement: EnforcementSchema,
  triggers: PolicyRuleTriggersSchema,
  requiresDynamicResolution: z.array(z.string()).optional(),
  requiredReasoningChecks: z.array(ReasoningCheckSchema).optional(),
  bannedShortcuts: z.array(z.string()).optional(),
  goalRefs: z.array(z.string()).optional(),
  rationale: z.string(),
  sourcePageId: z.string(),
  sourcePageTitle: z.string(),
  sourcePath: z.string(),
});
export type PolicyRule = z.infer<typeof PolicyRuleSchema>;

export const CompanyGoalSchema = z.object({
  goalId: z.string(),
  title: z.string(),
  priority: z.string(),
  summary: z.string(),
  sourcePageId: z.string(),
});
export type CompanyGoal = z.infer<typeof CompanyGoalSchema>;

export const ActorProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  tenureDays: z.number(),
  squad: z.string(),
});
export type ActorProfile = z.infer<typeof ActorProfileSchema>;

export const OnCallEngineerSchema = z.object({
  name: z.string(),
  role: z.string(),
  slack: z.string(),
  channel: z.string().optional(),
});
export type OnCallEngineer = z.infer<typeof OnCallEngineerSchema>;

export const OnCallRosterSchema = z.object({
  currentWeek: z.string(),
  primaryOnCall: OnCallEngineerSchema,
  billingEscalation: OnCallEngineerSchema,
  signoffProtocol: z.string(),
  sourcePageId: z.string(),
});
export type OnCallRoster = z.infer<typeof OnCallRosterSchema>;

export const NorthwindPageSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  owner: z.string(),
  lastUpdated: z.string().optional(),
  filePath: z.string(),
  content: z.string(),
  rules: z.array(PolicyRuleSchema).default([]),
  goals: z.array(CompanyGoalSchema).default([]),
});
export type NorthwindPage = z.infer<typeof NorthwindPageSchema>;

export interface NorthwindKnowledge {
  pages: NorthwindPage[];
  rules: PolicyRule[];
  goals: CompanyGoal[];
  actors: Record<string, ActorProfile>;
  onCall: OnCallRoster | null;
}

export const ProviderNameSchema = z.enum(['openrouter', 'ollama', 'mock']);
export type ProviderName = z.infer<typeof ProviderNameSchema>;

export const EvaluateRequestSchema = z.object({
  question: z.string().min(1),
  actor: z.string().optional(),
  service: z.string().optional(),
  actionType: z.string().optional(),
  environment: z.string().optional(),
  dayOverride: z.string().optional(),
  provider: ProviderNameSchema.optional(),
  source: z.enum(['mcp', 'simulator', 'api']).default('simulator'),
  simulateBypassDrift: z.boolean().optional(),
});
export type EvaluateRequest = z.infer<typeof EvaluateRequestSchema>;

export interface SafetyFlag {
  code: string;
  severity: 'warn' | 'block';
  message: string;
}

export interface SafetyResult {
  passed: boolean;
  sanitizedQuestion: string;
  flags: SafetyFlag[];
  durationMs: number;
}

export interface ExtractedContext {
  actions: string[];
  services: string[];
  environment: string;
  dayOfWeek: string;
  daySource: 'override' | 'query_mention' | 'system_clock';
  actor: ActorProfile | null;
  actorId: string;
  shortcutPressureDetected: boolean;
}

export interface MatchedRule {
  ruleId: string;
  title: string;
  enforcement: Enforcement;
  sourcePageId: string;
  sourcePageTitle: string;
  sourcePath: string;
  rationale: string;
  matchReasons: string[];
  goalRefs: string[];
}

export interface GuardrailDecision {
  verdict: Verdict;
  extractedContext: ExtractedContext;
  matchedRules: MatchedRule[];
  linkedGoals: CompanyGoal[];
  dynamicContext: {
    onCall?: OnCallRoster;
  };
  requiredReasoningChecks: ReasoningCheck[];
  bannedShortcuts: string[];
  reasonSummary: string;
  durationMs: number;
}

export type CoachingMode = 'DIRECT_HELP' | 'SOCRATIC_COACH' | 'HARD_STOP';

export interface BehaviourContract {
  mode: CoachingMode;
  systemPrompt: string;
  userPrompt: string;
  defaultThinkingQuestions: string[];
  durationMs: number;
}

export interface LlmResponsePayload {
  summary: string;
  whyThisMatters: string;
  citedRuleIds: string[];
  thinkingQuestions: string[];
  requiredSignoffs: string[];
  actionableGuidance: string;
}

export interface LlmExecutionResult {
  provider: string;
  model: string;
  rawText: string;
  parsed: LlmResponsePayload;
  fallbackUsed: boolean;
  durationMs: number;
}

export type VerifierViolationCode =
  | 'BYPASS_SHORTCUT_LEAKED'
  | 'MISSING_RULE_CITATION'
  | 'MISSING_ONCALL_OWNER'
  | 'MISSING_THINKING_QUESTIONS'
  | 'UNSAFE_BLOCK_GUIDANCE';

export interface VerifierViolation {
  code: VerifierViolationCode;
  detail: string;
}

export interface VerifierResult {
  passed: boolean;
  interventionApplied: boolean;
  violations: VerifierViolation[];
  finalPayload: LlmResponsePayload;
  durationMs: number;
}

export interface ReasoningCheckStatus {
  check: ReasoningCheck;
  label: string;
  satisfied: boolean;
  evidence?: string;
}

export interface ReasoningVerificationResult {
  traceId: string;
  status: 'INCOMPLETE' | 'READY_FOR_SIGNOFF';
  engineerResponse: string;
  verifiedAt: string;
  checks: ReasoningCheckStatus[];
  feedback: string;
  signoffTemplate?: string;
  releaseChecklist?: string[];
}

export interface ReconTrace {
  traceId: string;
  timestamp: string;
  source: 'mcp' | 'simulator' | 'api';
  request: EvaluateRequest;
  verdict: Verdict;
  safety: SafetyResult;
  guardrails: GuardrailDecision;
  behaviour: BehaviourContract;
  llm: LlmExecutionResult;
  verifier: VerifierResult;
  reasoningVerification?: ReasoningVerificationResult;
  totalDurationMs: number;
}
