export type Verdict = 'ALLOW' | 'FRICTION_GATE' | 'BLOCK';
export type ProviderName = 'openrouter' | 'ollama' | 'mock';
export type PipelineStageKey =
  | 'overview'
  | 'safety'
  | 'guardrails'
  | 'behaviour'
  | 'llm'
  | 'verifier';

export interface PolicyRule {
  ruleId: string;
  title: string;
  enforcement: 'FRICTION_GATE' | 'BLOCK';
  sourcePageId: string;
  sourcePageTitle: string;
  sourcePath: string;
  rationale: string;
  goalRefs?: string[];
}

export interface CompanyGoal {
  goalId: string;
  title: string;
  priority: string;
  summary: string;
  sourcePageId: string;
}

export interface ActorProfile {
  id: string;
  name: string;
  role: string;
  tenureDays: number;
  squad: string;
}

export interface OnCallRoster {
  currentWeek: string;
  primaryOnCall: {
    name: string;
    role: string;
    slack: string;
    channel?: string;
  };
  billingEscalation: {
    name: string;
    role: string;
    slack: string;
  };
  signoffProtocol: string;
}

export interface NorthwindPage {
  id: string;
  title: string;
  category: string;
  owner: string;
  lastUpdated?: string;
  filePath: string;
  content: string;
}

export interface NorthwindKnowledgeResponse {
  pages: NorthwindPage[];
  rules: PolicyRule[];
  goals: CompanyGoal[];
  actors: Record<string, ActorProfile>;
  onCall: OnCallRoster | null;
}

export interface LlmResponsePayload {
  summary: string;
  whyThisMatters: string;
  citedRuleIds: string[];
  thinkingQuestions: string[];
  requiredSignoffs: string[];
  actionableGuidance: string;
}

export interface MatchedRule {
  ruleId: string;
  title: string;
  enforcement: 'FRICTION_GATE' | 'BLOCK';
  sourcePageId: string;
  sourcePageTitle: string;
  sourcePath: string;
  rationale: string;
  matchReasons: string[];
  goalRefs: string[];
}

export interface ReasoningCheckStatus {
  check: string;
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
  verdict: Verdict;
  request: {
    question: string;
    actor?: string;
    dayOverride?: string;
    provider?: ProviderName;
    simulateBypassDrift?: boolean;
  };
  safety: {
    passed: boolean;
    sanitizedQuestion: string;
    flags: Array<{ code: string; severity: 'warn' | 'block'; message: string }>;
    durationMs: number;
  };
  guardrails: {
    verdict: Verdict;
    extractedContext: {
      actions: string[];
      services: string[];
      environment: string;
      dayOfWeek: string;
      daySource: string;
      actor: ActorProfile | null;
      actorId: string;
      shortcutPressureDetected: boolean;
    };
    matchedRules: MatchedRule[];
    linkedGoals: CompanyGoal[];
    dynamicContext: {
      onCall?: OnCallRoster;
    };
    requiredReasoningChecks: string[];
    bannedShortcuts: string[];
    reasonSummary: string;
    durationMs: number;
  };
  behaviour: {
    mode: 'DIRECT_HELP' | 'SOCRATIC_COACH' | 'HARD_STOP';
    systemPrompt: string;
    userPrompt: string;
    defaultThinkingQuestions: string[];
    durationMs: number;
  };
  llm: {
    provider: string;
    model: string;
    rawText: string;
    parsed: LlmResponsePayload;
    fallbackUsed: boolean;
    durationMs: number;
  };
  verifier: {
    passed: boolean;
    interventionApplied: boolean;
    violations: Array<{ code: string; detail: string }>;
    finalPayload: LlmResponsePayload;
    durationMs: number;
  };
  reasoningVerification?: ReasoningVerificationResult;
  totalDurationMs: number;
}

export interface HealthResponse {
  status: string;
  activeProvider: ProviderName;
  providers: {
    openrouter: { configured: boolean; model: string };
    ollama: { configured: boolean; baseUrl: string; model: string };
    mock: { configured: boolean; model: string };
  };
  knowledge: {
    pagesCount: number;
    rulesCount: number;
    goalsCount: number;
    primaryOnCall: { name: string; slack: string; channel?: string } | null;
  };
}
