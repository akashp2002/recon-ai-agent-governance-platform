import { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';
import { NorthwindKnowledgeResponse } from '@/types';
import { Badge, Button } from './ui/primitives';

interface PolicyModalProps {
  open: boolean;
  onClose: () => void;
  knowledge?: NorthwindKnowledgeResponse;
}

export function PolicyModal({ open, onClose, knowledge }: PolicyModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="northwind-kb-title"
    >
      <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-indigo-400" />
            <div>
              <h2 id="northwind-kb-title" className="text-base font-semibold text-zinc-100">
                Northwind Knowledge Base ({knowledge?.pages.length ?? 0} pages)
              </h2>
              <p className="text-xs text-zinc-400">
                Typed Markdown + YAML frontmatter rules evaluated deterministically by Recon
              </p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {knowledge?.onCall && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-3.5 text-xs">
              <div className="font-semibold text-indigo-200">
                Active On-Call Roster ({knowledge.onCall.currentWeek})
              </div>
              <div className="mt-1 text-zinc-300">
                Primary On-Call: <strong>{knowledge.onCall.primaryOnCall.name}</strong> (
                {knowledge.onCall.primaryOnCall.slack}) in{' '}
                {knowledge.onCall.primaryOnCall.channel ?? '#ops-releases'} · Billing
                Escalation: <strong>{knowledge.onCall.billingEscalation.name}</strong> (
                {knowledge.onCall.billingEscalation.slack})
              </div>
            </div>
          )}

          {knowledge?.pages.map((page) => (
            <div
              key={page.id}
              className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-indigo-300">{page.id}</span>
                    <h3 className="text-sm font-semibold text-zinc-100">{page.title}</h3>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Owner: {page.owner} · File: <code>{page.filePath}</code>
                  </p>
                </div>
                <Badge variant="outline">{page.category}</Badge>
              </div>
              <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3 font-sans text-xs leading-relaxed text-zinc-300">
                {page.content}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
