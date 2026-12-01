import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  HealthResponse,
  NorthwindKnowledgeResponse,
  ProviderName,
  ReasoningVerificationResult,
  ReconTrace,
} from '../types';

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export function useReconHealth() {
  return useQuery({
    queryKey: ['recon', 'health'],
    queryFn: () => apiFetch<HealthResponse>('/api/health'),
    refetchInterval: 10_000,
  });
}

export function useReconPolicies() {
  return useQuery({
    queryKey: ['recon', 'policies'],
    queryFn: () => apiFetch<NorthwindKnowledgeResponse>('/api/policies'),
    staleTime: 60_000,
  });
}

export function useReconTraces() {
  return useQuery({
    queryKey: ['recon', 'traces'],
    queryFn: async () => {
      const data = await apiFetch<{ traces: ReconTrace[] }>('/api/traces');
      return data.traces;
    },
    // Live polling so external MCP calls from Claude Code / Cursor appear automatically
    refetchInterval: 2_000,
  });
}

export interface EvaluateInput {
  question: string;
  actor: string;
  dayOverride?: string;
  provider?: ProviderName;
  simulateBypassDrift?: boolean;
}

export function useEvaluateMutation(onSuccessTrace?: (trace: ReconTrace) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: EvaluateInput) => {
      const data = await apiFetch<{ trace: ReconTrace }>('/api/evaluate', {
        method: 'POST',
        body: JSON.stringify({ ...input, source: 'simulator' }),
      });
      return data.trace;
    },
    onSuccess: (trace) => {
      queryClient.invalidateQueries({ queryKey: ['recon', 'traces'] });
      onSuccessTrace?.(trace);
    },
  });
}

export function useVerifyReasoningMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      traceId,
      engineerResponse,
    }: {
      traceId: string;
      engineerResponse: string;
    }) => {
      const data = await apiFetch<{ verification: ReasoningVerificationResult }>(
        `/api/traces/${encodeURIComponent(traceId)}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({ engineerResponse }),
        },
      );
      return data.verification;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recon', 'traces'] });
    },
  });
}

export function useClearTracesMutation(onCleared?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<{ cleared: boolean }>('/api/traces', { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recon', 'traces'] });
      onCleared?.();
    },
  });
}
