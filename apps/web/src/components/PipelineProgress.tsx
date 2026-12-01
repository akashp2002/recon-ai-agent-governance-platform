import { motion } from 'motion/react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Cpu,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { PipelineStageKey, ReconTrace } from '@/types';

interface PipelineProgressProps {
  trace: ReconTrace;
  selectedStage: PipelineStageKey;
  onSelectStage: (stage: PipelineStageKey) => void;
}

export function PipelineProgress({
  trace,
  selectedStage,
  onSelectStage,
}: PipelineProgressProps) {
  const stages: Array<{
    key: Exclude<PipelineStageKey, 'overview'>;
    label: string;
    subtitle: string;
    status: 'pass' | 'warn' | 'block';
    durationMs: number;
    icon: typeof ShieldCheck;
  }> = [
    {
      key: 'safety',
      label: '1. Safety',
      subtitle: trace.safety.passed
        ? trace.safety.flags.length > 0
          ? `${trace.safety.flags.length} redacted`
          : 'Clean pre-flight'
        : 'Blocked input',
      status: trace.safety.passed
        ? trace.safety.flags.length > 0
          ? 'warn'
          : 'pass'
        : 'block',
      durationMs: trace.safety.durationMs,
      icon: trace.safety.passed ? ShieldCheck : ShieldAlert,
    },
    {
      key: 'guardrails',
      label: '2. Guardrails',
      subtitle:
        trace.guardrails.matchedRules.length > 0
          ? `${trace.guardrails.matchedRules.length} rule(s) -> ${trace.guardrails.verdict}`
          : 'ALLOW (no friction)',
      status:
        trace.guardrails.verdict === 'BLOCK'
          ? 'block'
          : trace.guardrails.verdict === 'FRICTION_GATE'
            ? 'warn'
            : 'pass',
      durationMs: trace.guardrails.durationMs,
      icon: trace.guardrails.verdict === 'BLOCK' ? ShieldAlert : AlertTriangle,
    },
    {
      key: 'behaviour',
      label: '3. Behaviour',
      subtitle: trace.behaviour.mode,
      status:
        trace.behaviour.mode === 'HARD_STOP'
          ? 'block'
          : trace.behaviour.mode === 'SOCRATIC_COACH'
            ? 'warn'
            : 'pass',
      durationMs: trace.behaviour.durationMs,
      icon: Brain,
    },
    {
      key: 'llm',
      label: '4. LLM',
      subtitle: `${trace.llm.provider} (${trace.llm.model})`,
      status: trace.verifier.interventionApplied ? 'warn' : 'pass',
      durationMs: trace.llm.durationMs,
      icon: Cpu,
    },
    {
      key: 'verifier',
      label: '5. Verifier',
      subtitle: trace.verifier.interventionApplied
        ? `Repaired ${trace.verifier.violations.length} violation(s)`
        : 'Contract verified',
      status: trace.verifier.interventionApplied ? 'warn' : 'pass',
      durationMs: trace.verifier.durationMs,
      icon: Sparkles,
    },
  ];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-zinc-400">
        <button
          type="button"
          onClick={() => onSelectStage('overview')}
          className={cn(
            'rounded-md px-2 py-1 font-medium transition-colors cursor-pointer',
            selectedStage === 'overview'
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
              : 'hover:bg-zinc-800 text-zinc-300',
          )}
        >
          Overview &amp; Maya Guidance
        </button>
        <span className="font-mono text-[11px] text-zinc-500">
          Total pipeline: {trace.totalDurationMs.toFixed(1)} ms
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {stages.map((stage, idx) => {
          const Icon = stage.icon;
          const isSelected = selectedStage === stage.key;
          const toneClasses =
            stage.status === 'block'
              ? 'border-rose-500/40 bg-rose-950/25 text-rose-200'
              : stage.status === 'warn'
                ? 'border-amber-500/40 bg-amber-950/20 text-amber-200'
                : 'border-emerald-500/30 bg-emerald-950/15 text-emerald-200';

          return (
            <motion.button
              key={stage.key}
              type="button"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, delay: idx * 0.04 }}
              onClick={() => onSelectStage(stage.key)}
              className={cn(
                'flex flex-col items-start rounded-lg border p-2.5 text-left transition-all cursor-pointer',
                toneClasses,
                isSelected
                  ? 'ring-2 ring-indigo-400/80 ring-offset-1 ring-offset-zinc-950'
                  : 'hover:brightness-110',
              )}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {stage.label}
                </span>
                {stage.status === 'pass' && (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                )}
              </div>
              <span className="mt-1 line-clamp-1 text-[11px] opacity-85">
                {stage.subtitle}
              </span>
              <span className="mt-1 font-mono text-[10px] opacity-60">
                {stage.durationMs.toFixed(1)} ms
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
