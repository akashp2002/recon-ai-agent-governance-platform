import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import {
  ActorProfile,
  ActorProfileSchema,
  CompanyGoal,
  CompanyGoalSchema,
  NorthwindKnowledge,
  NorthwindPage,
  OnCallRoster,
  OnCallRosterSchema,
  PolicyRule,
  PolicyRuleSchema,
} from '../types.js';

interface RawRule {
  ruleId: string;
  title: string;
  enforcement: 'FRICTION_GATE' | 'BLOCK';
  triggers: Record<string, unknown>;
  requiresDynamicResolution?: string[];
  requiredReasoningChecks?: string[];
  bannedShortcuts?: string[];
  goalRefs?: string[];
  rationale: string;
}

interface RawGoal {
  goalId: string;
  title: string;
  priority: string;
  summary: string;
}

export async function loadNorthwindKnowledge(
  knowledgeDir: string,
): Promise<NorthwindKnowledge> {
  const entries = await fs.readdir(knowledgeDir, { withFileTypes: true });
  const mdFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name)
    .sort();

  const pages: NorthwindPage[] = [];
  const rules: PolicyRule[] = [];
  const goals: CompanyGoal[] = [];
  const actors: Record<string, ActorProfile> = {};
  let onCall: OnCallRoster | null = null;

  for (const filename of mdFiles) {
    const absPath = path.join(knowledgeDir, filename);
    const raw = await fs.readFile(absPath, 'utf8');
    const parsed = matter(raw);
    const fm = parsed.data as Record<string, unknown>;

    const pageId = String(fm.id ?? filename.replace(/\.md$/, ''));
    const pageTitle = String(fm.title ?? filename);
    const relPath = `data/northwind/${filename}`;

    const pageRules: PolicyRule[] = [];
    if (Array.isArray(fm.rules)) {
      for (const rawRule of fm.rules as RawRule[]) {
        const validated = PolicyRuleSchema.parse({
          ...rawRule,
          sourcePageId: pageId,
          sourcePageTitle: pageTitle,
          sourcePath: relPath,
        });
        pageRules.push(validated);
        rules.push(validated);
      }
    }

    const pageGoals: CompanyGoal[] = [];
    if (Array.isArray(fm.goals)) {
      for (const rawGoal of fm.goals as RawGoal[]) {
        const validated = CompanyGoalSchema.parse({
          ...rawGoal,
          sourcePageId: pageId,
        });
        pageGoals.push(validated);
        goals.push(validated);
      }
    }

    if (fm.actors && typeof fm.actors === 'object') {
      for (const [actorKey, actorVal] of Object.entries(
        fm.actors as Record<string, Record<string, unknown>>,
      )) {
        const normalizedKey = actorKey.toLowerCase();
        actors[normalizedKey] = ActorProfileSchema.parse({
          id: normalizedKey,
          ...actorVal,
        });
      }
    }

    if (fm.dynamicData && typeof fm.dynamicData === 'object') {
      const dd = fm.dynamicData as Record<string, unknown>;
      if (dd.primaryOnCall && dd.billingEscalation) {
        onCall = OnCallRosterSchema.parse({
          ...dd,
          sourcePageId: pageId,
        });
      }
    }

    pages.push({
      id: pageId,
      title: pageTitle,
      category: String(fm.category ?? 'general'),
      owner: String(fm.owner ?? 'Engineering'),
      lastUpdated: fm.lastUpdated ? String(fm.lastUpdated) : undefined,
      filePath: relPath,
      content: parsed.content.trim(),
      rules: pageRules,
      goals: pageGoals,
    });
  }

  return {
    pages,
    rules,
    goals,
    actors,
    onCall,
  };
}
