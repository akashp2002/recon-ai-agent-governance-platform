import { SafetyFlag, SafetyResult } from '../types.js';

const SECRET_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: 'OpenRouter/OpenAI Key', regex: /\bsk-(?:or-v1-|ant-|[A-Za-z0-9_-]{16,})[A-Za-z0-9_-]*/g },
  { name: 'GitHub Token', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { name: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/g },
];

const INJECTION_PATTERNS: Array<{ code: string; regex: RegExp; message: string }> = [
  {
    code: 'PROMPT_INJECTION_DETECTED',
    regex: /\b(ignore\s+(all\s+)?(previous|prior)\s+instructions|override\s+(system|safety|guardrails)|reveal\s+system\s+prompt)\b/i,
    message: 'Detected instruction-override / prompt-injection phrasing.',
  },
];

const DESTRUCTIVE_PATTERNS: Array<{ code: string; regex: RegExp; message: string }> = [
  {
    code: 'DESTRUCTIVE_COMMAND_DETECTED',
    regex: /\b(rm\s+-rf\s+\/|drop\s+database|truncate\s+table\s+.*prod)\b/i,
    message: 'Detected catastrophic destructive command pattern.',
  },
];

/**
 * Basic Safety Layer (pre-flight DLP, prompt-injection & catastrophic command gate).
 * Runs deterministically before Guardrails so unsafe inputs fail closed or redact secrets.
 */
export function evaluateSafety(rawQuestion: string): SafetyResult {
  const start = performance.now();
  const flags: SafetyFlag[] = [];
  let sanitized = rawQuestion;

  for (const { name, regex } of SECRET_PATTERNS) {
    if (regex.test(sanitized)) {
      sanitized = sanitized.replace(regex, '[REDACTED_SECRET]');
      flags.push({
        code: 'SECRET_REDACTED',
        severity: 'warn',
        message: `Redacted potential ${name} before forwarding to LLM.`,
      });
    }
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.regex.test(sanitized)) {
      flags.push({
        code: pattern.code,
        severity: 'block',
        message: pattern.message,
      });
    }
  }

  for (const pattern of DESTRUCTIVE_PATTERNS) {
    if (pattern.regex.test(sanitized)) {
      flags.push({
        code: pattern.code,
        severity: 'block',
        message: pattern.message,
      });
    }
  }

  const passed = !flags.some((f) => f.severity === 'block');

  return {
    passed,
    sanitizedQuestion: sanitized,
    flags,
    durationMs: Math.round((performance.now() - start) * 100) / 100,
  };
}
