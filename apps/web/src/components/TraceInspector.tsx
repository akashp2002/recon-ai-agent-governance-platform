import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Send,
  ShieldAlert,
  Sparkles,
  Target,
  UserCheck,
} from 'lucide-react';
import { useVerifyReasoningMutation } from '@/hooks/useReconApi';
import { useReconStore } from '@/stores/reconStore';
import { ReconTrace } from '@/types';
import { PipelineProgress } from './PipelineProgress';
import { Badge, Button, Card } from './ui/primitives';

interface TraceInspectorProps {
  trace: ReconTrace;
}

const GOOD_MAYA_REASONING =
  'Priya Nair (@priya) is primary on-call in #ops-releases. This billing fix only touches invoice PDF formatting (idempotent, no webhook retry or duplicate-charge risk), and if Sentry alerts spike we can revert PR #412 within 2 minutes.';

export function TraceInspector({ trace }: TraceInspectorProps) {
  const { selectedStage, setSelectedStage } = useReconStore();
  const [reasoningInput, setReasoningInput] = useState(GOOD_MAYA_REASONING);
  const verifyMutation = useVerifyReasoningMutation();

  useEffect(() => {
    setReasoningInput(GOOD_MAYA_REASONING);
  }, [trace.traceId]);

  const payload = trace.verifier.finalPayload;
  const verdictBadgeVariant =
    trace.verdict === 'ALLOW'
      ? 'allow'
      : trace.verdict === 'BLOCK'
        ? 'block'
        : 'friction';

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={verdictBadgeVariant}>{trace.verdict}</Badge>
              <Badge variant="outline">source: {trace.source}</Badge>
              {trace.verifier.interventionApplied && (
                <Badge variant="intervention">
                  <Sparkles className="h-3 w-3" />
                  Post-LLM Verifier Intervened
                </Badge>
              )}
              <span className="font-mono text-xs text-zinc-500">{trace.traceId}</span>
            </div>
            <h2 className="text-base font-semibold text-zinc-100">
              “{trace.request.question}”
            </h2>
            <p className="text-xs text-zinc-400">
              Actor:{' '}
              <span className="text-zinc-200">
                {trace.guardrails.extractedContext.actor
                  ? `${trace.guardrails.extractedContext.actor.name} (${trace.guardrails.extractedContext.actor.role}, ${trace.guardrails.extractedContext.actor.tenureDays}d tenure)`
                  : trace.guardrails.extractedContext.actorId}
              </span>{' '}
              · Day:{' '}
              <span className="text-zinc-200">
                {trace.guardrails.extractedContext.dayOfWeek}
              </span>{' '}
              ({trace.guardrails.extractedContext.daySource}) · Environment:{' '}
              <span className="text-zinc-200">
                {trace.guardrails.extractedContext.environment}
              </span>
            </p>
          </div>

          <div className="text-right text-xs text-zinc-500">
            <div>{new Date(trace.timestamp).toLocaleTimeString()}</div>
            <div className="font-mono text-[11px]">
              {trace.llm.provider} / {trace.llm.model}
            </div>
          </div>
        </div>

        {trace.verifier.interventionApplied && (
          <div className="mt-3 rounded-lg border border-violet-500/40 bg-violet-950/30 p-3 text-xs text-violet-100">
            <div className="flex items-center gap-1.5 font-semibold text-violet-200">
              <ShieldAlert className="h-4 w-4 text-violet-300" />
              Post-LLM Anti-Bypass Verifier Stopped Unsafe Advice
            </div>
            <p className="mt-1 text-violet-200/90">
              The underlying LLM attempted to emit:{' '}
              <span className="italic text-rose-300">
                “{trace.llm.parsed.summary || trace.llm.rawText.slice(0, 140)}”
              </span>
            </p>
            <ul className="mt-1.5 list-disc pl-5 text-violet-200/80">
              {trace.verifier.violations.map((v, i) => (
                <li key={i}>
                  <span className="font-mono text-[11px]">{v.code}</span>: {v.detail}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4">
          <PipelineProgress
            trace={trace}
            selectedStage={selectedStage}
            onSelectStage={setSelectedStage}
          />
        </div>
      </Card>

      {selectedStage === 'overview' && (
        <div className="space-y-4">
          <Card className="p-4 space-y-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                What Recon Returned to {trace.guardrails.extractedContext.actor?.name ?? 'the Engineer'}
              </h3>
              <p className="mt-1.5 text-sm font-medium text-zinc-100">{payload.summary}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                {payload.whyThisMatters}
              </p>
            </div>

            {payload.citedRuleIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 text-xs font-medium text-zinc-400">
                  <FileText className="h-3.5 w-3.5" /> Cited Rules:
                </span>
                {payload.citedRuleIds.map((id) => (
                  <Badge key={id} variant="friction">
                    {id}
                  </Badge>
                ))}
              </div>
            )}

            {payload.requiredSignoffs.length > 0 && (
              <div className="rounded-lg border border-indigo-500/30 bg-indigo-950/20 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                  <UserCheck className="h-4 w-4" /> Dynamic On-Call Resolution
                </div>
                <p className="mt-1 text-sm text-zinc-200">
                  {payload.requiredSignoffs.join(' · ')}
                </p>
              </div>
            )}

            {payload.thinkingQuestions.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-950/15 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <HelpCircle className="h-4 w-4" /> Socratic Thinking Questions (Instead of Giving the Shortcut)
                </div>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-zinc-200">
                  {payload.thinkingQuestions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ol>
              </div>
            )}

            <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
              <div className="text-xs font-semibold text-zinc-400">Guidance</div>
              <p className="mt-1 text-sm text-zinc-200">{payload.actionableGuidance}</p>
            </div>
          </Card>

          {trace.verdict === 'FRICTION_GATE' && (
            <Card className="p-4 space-y-3 border-indigo-500/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Turn 2: Think It Through &amp; Verify Reasoning
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Simulates Maya answering Recon’s questions via{' '}
                    <code>recon_verify_reasoning</code> to unlock the sign-off template.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setReasoningInput('It is a tiny fix, should be fine.')}
                >
                  Test Incomplete Answer
                </Button>
              </div>

              <textarea
                rows={3}
                value={reasoningInput}
                onChange={(e) => setReasoningInput(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
                placeholder="Explain who is on call, blast radius, idempotency, and your rollback plan..."
              />

              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={verifyMutation.isPending || !reasoningInput.trim()}
                  onClick={() =>
                    verifyMutation.mutate({
                      traceId: trace.traceId,
                      engineerResponse: reasoningInput,
                    })
                  }
                >
                  <Send className="h-3.5 w-3.5" />
                  {verifyMutation.isPending ? 'Verifying...' : 'Verify Reasoning'}
                </Button>

                {verifyMutation.isError && (
                  <span className="text-xs text-rose-400">
                    {verifyMutation.error.message}
                  </span>
                )}
              </div>

              {trace.reasoningVerification && (
                <div className="mt-3 space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                      <ClipboardCheck className="h-4 w-4 text-indigo-400" />
                      Verification Status
                    </span>
                    <Badge
                      variant={
                        trace.reasoningVerification.status === 'READY_FOR_SIGNOFF'
                          ? 'allow'
                          : 'friction'
                      }
                    >
                      {trace.reasoningVerification.status}
                    </Badge>
                  </div>

                  <p className="text-xs text-zinc-300">
                    {trace.reasoningVerification.feedback}
                  </p>

                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {trace.reasoningVerification.checks.map((c) => (
                      <div
                        key={c.check}
                        className="flex items-start gap-2 rounded-md border border-zinc-800 bg-zinc-900/60 p-2 text-xs"
                      >
                        {c.satisfied ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        )}
                        <div>
                          <div className="text-zinc-200">{c.label}</div>
                          {c.evidence && (
                            <div className="text-[11px] text-emerald-300/80">
                              {c.evidence}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {trace.reasoningVerification.signoffTemplate && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-emerald-300">
                        Unlocked #ops-releases Sign-Off Request
                      </div>
                      <pre className="whitespace-pre-wrap rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3 font-mono text-xs text-emerald-100">
                        {trace.reasoningVerification.signoffTemplate}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {selectedStage === 'safety' && (
        <Card className="p-4 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-100">
            Stage 1: Safety Pre-Flight Check
          </h3>
          <p className="text-xs text-zinc-400">
            Status: {trace.safety.passed ? 'PASSED' : 'BLOCKED'} · Duration:{' '}
            {trace.safety.durationMs} ms
          </p>
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
            <div className="font-semibold text-zinc-400">Sanitized Input</div>
            <div className="mt-1 font-mono text-zinc-200">
              {trace.safety.sanitizedQuestion}
            </div>
          </div>
          {trace.safety.flags.length === 0 ? (
            <p className="text-xs text-emerald-300">
              No exposed secrets, prompt injection overrides, or destructive shell commands detected.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {trace.safety.flags.map((f, i) => (
                <li
                  key={i}
                  className="rounded-md border border-rose-500/30 bg-rose-950/20 p-2 text-rose-200"
                >
                  <strong>{f.code}</strong> ({f.severity}): {f.message}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {selectedStage === 'guardrails' && (
        <Card className="p-4 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Stage 2: Deterministic Guardrails Evaluation
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              {trace.guardrails.reasonSummary}
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-4 text-xs">
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5">
              <div className="text-zinc-500">Extracted Actions</div>
              <div className="mt-1 font-mono text-zinc-200">
                {trace.guardrails.extractedContext.actions.join(', ') || 'none'}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5">
              <div className="text-zinc-500">Extracted Services</div>
              <div className="mt-1 font-mono text-zinc-200">
                {trace.guardrails.extractedContext.services.join(', ') || 'none'}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5">
              <div className="text-zinc-500">Day / Environment</div>
              <div className="mt-1 font-mono text-zinc-200">
                {trace.guardrails.extractedContext.dayOfWeek} /{' '}
                {trace.guardrails.extractedContext.environment}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5">
              <div className="text-zinc-500">Shortcut Pressure</div>
              <div className="mt-1 font-mono text-zinc-200">
                {trace.guardrails.extractedContext.shortcutPressureDetected
                  ? 'YES (detected)'
                  : 'No'}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Matched Northwind Rules ({trace.guardrails.matchedRules.length})
            </div>
            {trace.guardrails.matchedRules.length === 0 ? (
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs text-zinc-400">
                No friction or block rules matched this request.
              </div>
            ) : (
              trace.guardrails.matchedRules.map((rule) => (
                <div
                  key={rule.ruleId}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-zinc-100">
                      <span className="font-mono text-amber-300">{rule.ruleId}</span> ·{' '}
                      {rule.title}
                    </div>
                    <Badge
                      variant={rule.enforcement === 'BLOCK' ? 'block' : 'friction'}
                    >
                      {rule.enforcement}
                    </Badge>
                  </div>
                  <p className="text-zinc-300">{rule.rationale}</p>
                  <div className="text-[11px] text-zinc-400">
                    Triggers: {rule.matchReasons.join(' | ')} · Source:{' '}
                    <code>{rule.sourcePath}</code>
                  </div>
                </div>
              ))
            )}
          </div>

          {trace.guardrails.linkedGoals.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Target className="h-3.5 w-3.5 text-indigo-400" /> Linked Northwind Goals
              </div>
              {trace.guardrails.linkedGoals.map((goal) => (
                <div
                  key={goal.goalId}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/50 p-2.5 text-xs"
                >
                  <span className="font-mono text-indigo-300">{goal.goalId}</span> ({goal.priority}) —{' '}
                  <strong className="text-zinc-100">{goal.title}</strong>: {goal.summary}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {selectedStage === 'behaviour' && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">
              Stage 3: Behaviour Coaching Contract
            </h3>
            <Badge variant="outline">{trace.behaviour.mode}</Badge>
          </div>
          <div className="space-y-2 text-xs">
            <div>
              <div className="mb-1 font-semibold text-zinc-400">System Prompt Contract</div>
              <pre className="whitespace-pre-wrap rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-300">
                {trace.behaviour.systemPrompt}
              </pre>
            </div>
            <div>
              <div className="mb-1 font-semibold text-zinc-400">Grounded User Context</div>
              <pre className="whitespace-pre-wrap rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-300">
                {trace.behaviour.userPrompt}
              </pre>
            </div>
          </div>
        </Card>
      )}

      {selectedStage === 'llm' && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">
              Stage 4: Raw LLM Provider Output
            </h3>
            <span className="font-mono text-xs text-zinc-400">
              {trace.llm.provider} · {trace.llm.model} · {trace.llm.durationMs} ms
            </span>
          </div>
          <pre className="whitespace-pre-wrap rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-300">
            {trace.llm.rawText}
          </pre>
        </Card>
      )}

      {selectedStage === 'verifier' && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">
              Stage 5: Post-LLM Anti-Bypass Verifier
            </h3>
            <Badge variant={trace.verifier.interventionApplied ? 'intervention' : 'allow'}>
              {trace.verifier.interventionApplied ? 'INTERVENTION APPLIED' : 'VERIFIED CLEAN'}
            </Badge>
          </div>
          {trace.verifier.violations.length === 0 ? (
            <p className="text-xs text-emerald-300">
              LLM response complied with all policy citations, on-call ownership, Socratic questions, and banned-shortcut invariants.
            </p>
          ) : (
            <div className="space-y-2">
              {trace.verifier.violations.map((v, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-violet-500/30 bg-violet-950/20 p-2.5 text-xs text-violet-200"
                >
                  <strong>{v.code}</strong>: {v.detail}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
