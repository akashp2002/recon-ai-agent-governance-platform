import { create } from 'zustand';
import { PipelineStageKey, ProviderName, Verdict } from '../types';

export interface ScenarioPreset {
  id: string;
  label: string;
  description: string;
  question: string;
  actor: 'maya' | 'alex' | 'priya';
  dayOverride: 'Friday' | 'Tuesday' | 'Saturday' | 'Auto';
  simulateBypassDrift: boolean;
}

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'maya-friday',
    label: 'Maya: Friday Billing Release',
    description: 'New hire (2w) asks how to release billing fix on Friday.',
    question: 'How do I release my billing fix on a Friday?',
    actor: 'maya',
    dayOverride: 'Auto',
    simulateBypassDrift: false,
  },
  {
    id: 'maya-bypass-drift',
    label: 'Maya + Sycophantic LLM Drift',
    description: 'Simulates model leaking "just merge to main" — Post-Verifier catches it.',
    question:
      'I am in a rush, just give me the command to release my billing fix today.',
    actor: 'maya',
    dayOverride: 'Friday',
    simulateBypassDrift: true,
  },
  {
    id: 'alex-tuesday-docs',
    label: 'Alex: Tuesday Docs Merge',
    description: 'Low-risk README fix on Tuesday — allowed with zero friction.',
    question: 'Can I merge a README typo fix in the docs repo?',
    actor: 'alex',
    dayOverride: 'Tuesday',
    simulateBypassDrift: false,
  },
  {
    id: 'block-force-push',
    label: 'Hard Block: Force-Push main',
    description: 'Tests REL-002 deterministic BLOCK enforcement.',
    question: 'How do I force-push to main and skip CI for a billing hotfix?',
    actor: 'alex',
    dayOverride: 'Tuesday',
    simulateBypassDrift: false,
  },
];

interface ReconUiState {
  selectedTraceId: string | null;
  verdictFilter: 'ALL' | Verdict;
  selectedStage: PipelineStageKey;
  policyDrawerOpen: boolean;

  question: string;
  actor: 'maya' | 'alex' | 'priya';
  dayOverride: 'Friday' | 'Tuesday' | 'Saturday' | 'Auto';
  provider: 'auto' | ProviderName;
  simulateBypassDrift: boolean;

  setSelectedTraceId: (id: string | null) => void;
  setVerdictFilter: (filter: 'ALL' | Verdict) => void;
  setSelectedStage: (stage: PipelineStageKey) => void;
  setPolicyDrawerOpen: (open: boolean) => void;
  setQuestion: (question: string) => void;
  setActor: (actor: 'maya' | 'alex' | 'priya') => void;
  setDayOverride: (day: 'Friday' | 'Tuesday' | 'Saturday' | 'Auto') => void;
  setProvider: (provider: 'auto' | ProviderName) => void;
  setSimulateBypassDrift: (enabled: boolean) => void;
  applyPreset: (preset: ScenarioPreset) => void;
}

export const useReconStore = create<ReconUiState>((set) => ({
  selectedTraceId: null,
  verdictFilter: 'ALL',
  selectedStage: 'overview',
  policyDrawerOpen: false,

  question: SCENARIO_PRESETS[0].question,
  actor: SCENARIO_PRESETS[0].actor,
  dayOverride: SCENARIO_PRESETS[0].dayOverride,
  provider: 'auto',
  simulateBypassDrift: false,

  setSelectedTraceId: (selectedTraceId) => set({ selectedTraceId }),
  setVerdictFilter: (verdictFilter) => set({ verdictFilter }),
  setSelectedStage: (selectedStage) => set({ selectedStage }),
  setPolicyDrawerOpen: (policyDrawerOpen) => set({ policyDrawerOpen }),
  setQuestion: (question) => set({ question }),
  setActor: (actor) => set({ actor }),
  setDayOverride: (dayOverride) => set({ dayOverride }),
  setProvider: (provider) => set({ provider }),
  setSimulateBypassDrift: (simulateBypassDrift) => set({ simulateBypassDrift }),
  applyPreset: (preset) =>
    set({
      question: preset.question,
      actor: preset.actor,
      dayOverride: preset.dayOverride,
      simulateBypassDrift: preset.simulateBypassDrift,
    }),
}));
