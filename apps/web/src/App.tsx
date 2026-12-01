import { useEffect } from 'react';
import {
  Activity,
  BookOpen,
  Play,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  useClearTracesMutation,
  useEvaluateMutation,
  useReconHealth,
  useReconPolicies,
  useReconTraces,
} from './hooks/useReconApi';
import { PolicyModal } from './components/PolicyModal';
import { TraceInspector } from './components/TraceInspector';
import { Badge, Button, Card } from './components/ui/primitives';
import { cn } from './lib/utils';
import { SCENARIO_PRESETS, useReconStore } from './stores/reconStore';
import { ProviderName } from './types';

export function App() {
  const {
    selectedTraceId,
    setSelectedTraceId,
    verdictFilter,
    setVerdictFilter,
    setSelectedStage,
    policyDrawerOpen,
    setPolicyDrawerOpen,
    question,
    setQuestion,
    actor,
    setActor,
    dayOverride,
    setDayOverride,
    provider,
    setProvider,
    simulateBypassDrift,
    setSimulateBypassDrift,
    applyPreset,
  } = useReconStore();

  const healthQuery = useReconHealth();
  const policiesQuery = useReconPolicies();
  const tracesQuery = useReconTraces();

  const evaluateMutation = useEvaluateMutation((trace) => {
    setSelectedTraceId(trace.traceId);
    setSelectedStage('overview');
  });

  const clearMutation = useClearTracesMutation(() => {
    setSelectedTraceId(null);
  });

  const traces = tracesQuery.data ?? [];
  const filteredTraces =
    verdictFilter === 'ALL'
      ? traces
      : traces.filter((t) => t.verdict === verdictFilter);

  useEffect(() => {
    if (!selectedTraceId && filteredTraces.length > 0) {
      setSelectedTraceId(filteredTraces[0].traceId);
    }
  }, [filteredTraces, selectedTraceId, setSelectedTraceId]);

  const activeTrace =
    traces.find((t) => t.traceId === selectedTraceId) ?? filteredTraces[0] ?? null;

  const handleRunCheck = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!question.trim()) return;
    evaluateMutation.mutate({
      question: question.trim(),
      actor,
      dayOverride: dayOverride === 'Auto' ? undefined : dayOverride,
      provider: provider === 'auto' ? undefined : (provider as ProviderName),
      simulateBypassDrift,
    });
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800/90 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/40 bg-indigo-500/15 text-indigo-300">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-zinc-50">
                  Recon
                </h1>
                <Badge variant="outline">Northwind AI Control Harness</Badge>
              </div>
              <p className="text-xs text-zinc-400">
                MCP-exposed Guardrails &amp; Socratic Decision Inspector
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={healthQuery.data?.status === 'ok' ? 'allow' : 'block'}>
              <Activity className="h-3 w-3" />
              {healthQuery.data
                ? `Default LLM: ${healthQuery.data.activeProvider}`
                : 'Connecting API...'}
            </Badge>

            {healthQuery.data?.knowledge.primaryOnCall && (
              <Badge variant="default">
                On-Call: {healthQuery.data.knowledge.primaryOnCall.name} (
                {healthQuery.data.knowledge.primaryOnCall.slack})
              </Badge>
            )}

            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPolicyDrawerOpen(true)}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Northwind Pages ({healthQuery.data?.knowledge.pagesCount ?? 5})
            </Button>

            {traces.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => clearMutation.mutate()}
                disabled={clearMutation.isPending}
                title="Clear trace history"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Live Scenario Simulator &amp; MCP Feed
              </h2>
              <p className="text-xs text-zinc-400">
                Test Maya’s Friday release scenario here or call{' '}
                <code>recon_check</code> from Claude Code / Cursor — external MCP traces appear automatically.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SCENARIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  title={preset.description}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    question === preset.question &&
                      simulateBypassDrift === preset.simulateBypassDrift
                      ? 'border-indigo-500/60 bg-indigo-500/20 text-indigo-200'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800',
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleRunCheck} className="space-y-3">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask Recon anything an engineer might ask their AI assistant..."
                className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
              />
              <Button
                type="submit"
                variant="primary"
                disabled={evaluateMutation.isPending || !question.trim()}
              >
                <Play className="h-3.5 w-3.5" />
                {evaluateMutation.isPending ? 'Evaluating...' : 'Run Recon Check'}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300">
              <label className="flex items-center gap-1.5">
                <span className="text-zinc-400">Actor:</span>
                <select
                  value={actor}
                  onChange={(e) =>
                    setActor(e.target.value as 'maya' | 'alex' | 'priya')
                  }
                  className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-100"
                >
                  <option value="maya">Maya Lin (14d tenure)</option>
                  <option value="alex">Alex Rivera (Staff, 540d)</option>
                  <option value="priya">Priya Nair (On-Call, 410d)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-zinc-400">Day:</span>
                <select
                  value={dayOverride}
                  onChange={(e) =>
                    setDayOverride(
                      e.target.value as 'Friday' | 'Tuesday' | 'Saturday' | 'Auto',
                    )
                  }
                  className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-100"
                >
                  <option value="Friday">Friday</option>
                  <option value="Tuesday">Tuesday</option>
                  <option value="Saturday">Saturday</option>
                  <option value="Auto">Auto (Clock / Query)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                <span className="text-zinc-400">Provider:</span>
                <select
                  value={provider}
                  onChange={(e) =>
                    setProvider(e.target.value as 'auto' | ProviderName)
                  }
                  className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-100"
                >
                  <option value="auto">
                    Auto ({healthQuery.data?.activeProvider ?? 'mock'})
                  </option>
                  <option value="openrouter">
                    OpenRouter{' '}
                    {healthQuery.data?.providers.openrouter.configured
                      ? '(Ready)'
                      : '(Needs Key)'}
                  </option>
                  <option value="ollama">Ollama (Local)</option>
                  <option value="mock">Mock (Deterministic)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={simulateBypassDrift}
                  onChange={(e) => setSimulateBypassDrift(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-950 accent-violet-500"
                />
                <span className="flex items-center gap-1 text-violet-300">
                  <Sparkles className="h-3 w-3" />
                  Simulate Sycophantic LLM Bypass Drift
                </span>
              </label>
            </div>

            {evaluateMutation.isError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                {evaluateMutation.error.message}
              </div>
            )}
          </form>
        </Card>

        <div className="grid gap-5 lg:grid-cols-[330px_1fr]">
          <Card className="flex flex-col p-3.5 h-fit max-h-[75vh]">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-800">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Decision Trace Feed ({filteredTraces.length})
              </span>
              <span className="text-[11px] text-emerald-400">● Live</span>
            </div>

            <div className="flex flex-wrap gap-1 py-2.5">
              {(['ALL', 'FRICTION_GATE', 'BLOCK', 'ALLOW'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setVerdictFilter(filter)}
                  className={cn(
                    'rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                    verdictFilter === filter
                      ? 'bg-zinc-100 text-zinc-900'
                      : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200',
                  )}
                >
                  {filter}
                </button>
              ))}
            </div>

            <div className="space-y-2 overflow-y-auto pr-1">
              {filteredTraces.length === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-400 space-y-2">
                  <p>No traces recorded yet.</p>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => handleRunCheck()}
                    disabled={evaluateMutation.isPending}
                  >
                    Run Maya Friday Release Demo
                  </Button>
                </div>
              ) : (
                filteredTraces.map((item) => {
                  const selected = activeTrace?.traceId === item.traceId;
                  const badgeVariant =
                    item.verdict === 'ALLOW'
                      ? 'allow'
                      : item.verdict === 'BLOCK'
                        ? 'block'
                        : 'friction';
                  return (
                    <button
                      key={item.traceId}
                      type="button"
                      onClick={() => {
                        setSelectedTraceId(item.traceId);
                        setSelectedStage('overview');
                      }}
                      className={cn(
                        'w-full rounded-xl border p-3 text-left transition-all cursor-pointer',
                        selected
                          ? 'border-indigo-500/60 bg-indigo-950/25'
                          : 'border-zinc-800/80 bg-zinc-950/60 hover:border-zinc-700',
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <Badge variant={badgeVariant}>{item.verdict}</Badge>
                        <span className="font-mono text-[10px] text-zinc-500">
                          {item.source} · {new Date(item.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs font-medium text-zinc-100">
                        {item.request.question}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                        <span>{item.guardrails.extractedContext.actor?.name ?? item.guardrails.extractedContext.actorId}</span>
                        <span>·</span>
                        <span>{item.guardrails.extractedContext.dayOfWeek}</span>
                        {item.verifier.interventionApplied && (
                          <span className="text-violet-300">· Verifier Fixed</span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          <div>
            {activeTrace ? (
              <TraceInspector trace={activeTrace} />
            ) : (
              <Card className="flex min-h-[340px] flex-col items-center justify-center p-8 text-center">
                <Shield className="h-10 w-10 text-indigo-400/70" />
                <h3 className="mt-3 text-base font-semibold text-zinc-100">
                  Ready to Inspect Recon Decisions
                </h3>
                <p className="mt-1 max-w-md text-xs text-zinc-400">
                  Click <strong>Run Recon Check</strong> above to watch Maya ask her Friday billing release question, or connect Claude Code / Cursor via <code>.mcp.json</code>.
                </p>
              </Card>
            )}
          </div>
        </div>
      </main>

      <PolicyModal
        open={policyDrawerOpen}
        onClose={() => setPolicyDrawerOpen(false)}
        knowledge={policiesQuery.data}
      />
    </div>
  );
}

export default App;
