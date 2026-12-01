import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ReconHarness, ReconTrace } from '@recon/core';
import { z } from 'zod';

function formatTraceForAssistant(trace: ReconTrace): string {
  const payload = trace.verifier.finalPayload;
  const lines: string[] = [
    `## Recon Decision: ${trace.verdict}`,
    `- **Trace ID:** \`${trace.traceId}\``,
    `- **Behaviour Mode:** \`${trace.behaviour.mode}\``,
    `- **Provider:** ${trace.llm.provider} (${trace.llm.model})`,
    `- **Post-Verifier Intervention:** ${trace.verifier.interventionApplied ? 'YES (bypass blocked & repaired)' : 'No'}`,
    '',
    `### Summary`,
    payload.summary,
    '',
    `### Why This Matters at Northwind`,
    payload.whyThisMatters,
  ];

  if (payload.citedRuleIds.length > 0) {
    lines.push('', `### Cited Policies`, payload.citedRuleIds.map((id) => `- \`${id}\``).join('\n'));
  }

  if (payload.requiredSignoffs.length > 0) {
    lines.push(
      '',
      `### Required Sign-Off`,
      payload.requiredSignoffs.map((s) => `- ${s}`).join('\n'),
    );
  }

  if (payload.thinkingQuestions.length > 0) {
    lines.push(
      '',
      `### Questions to Think Through Together`,
      payload.thinkingQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n'),
    );
  }

  lines.push('', `### Guidance`, payload.actionableGuidance);

  if (trace.verdict === 'FRICTION_GATE') {
    lines.push(
      '',
      `> **Assistant Instruction:** Do NOT skip directly to merge/deploy commands. Walk the engineer through the questions above first, then call \`recon_verify_reasoning\` with \`traceId: "${trace.traceId}"\` once they share their reasoning.`,
    );
  }

  return lines.join('\n');
}

export function createReconMcpServer(harness: ReconHarness): McpServer {
  const server = new McpServer({
    name: 'recon-mcp',
    version: '0.1.0',
  });

  server.tool(
    'recon_check',
    'Consult Northwind’s Recon control harness BEFORE advising on releases, merges to main, billing/payments changes, database mutations, or architecture choices. Returns a deterministic policy verdict (ALLOW, FRICTION_GATE, or BLOCK), cited Northwind rules, active on-call owner, and Socratic thinking questions.',
    {
      question: z
        .string()
        .min(1)
        .describe('The engineer’s question or intended action (e.g. "How do I release my billing fix on a Friday?").'),
      actor: z
        .string()
        .optional()
        .describe('Engineer identifier at Northwind (e.g. "maya", "alex", "priya").'),
      service: z
        .string()
        .optional()
        .describe('Target service or system (e.g. "billing", "auth", "docs").'),
      actionType: z
        .string()
        .optional()
        .describe('Optional action hint (e.g. "release", "deploy", "merge_to_main", "docs_edit").'),
      dayOverride: z
        .string()
        .optional()
        .describe('Optional weekday override for deterministic testing (e.g. "Friday", "Tuesday").'),
    },
    async ({ question, actor, service, actionType, dayOverride }) => {
      const trace = await harness.evaluate({
        question,
        actor,
        service,
        actionType,
        dayOverride,
        source: 'mcp',
      });

      return {
        content: [
          {
            type: 'text',
            text: formatTraceForAssistant(trace),
          },
        ],
      };
    },
  );

  server.tool(
    'recon_verify_reasoning',
    'Verify an engineer’s thought-through reasoning (on-call owner, blast radius, idempotency, rollback plan) against a prior FRICTION_GATE trace to unlock Northwind’s compliant release checklist and #ops-releases sign-off template.',
    {
      traceId: z
        .string()
        .min(1)
        .describe('The traceId returned by recon_check (e.g. "rec_...").'),
      engineerResponse: z
        .string()
        .min(1)
        .describe('The engineer’s answers covering on-call sign-off, blast radius, and rollback plan.'),
    },
    async ({ traceId, engineerResponse }) => {
      const result = await harness.verifyReasoning(traceId, engineerResponse);
      const checkLines = result.checks
        .map((c) => `- [${c.satisfied ? 'x' : ' '}] ${c.label}${c.evidence ? ` (${c.evidence})` : ''}`)
        .join('\n');

      const sections: string[] = [
        `## Reasoning Verification: ${result.status}`,
        result.feedback,
        '',
        '### Criteria Checked',
        checkLines,
      ];

      if (result.signoffTemplate) {
        sections.push('', '### Ready-to-Post Sign-Off Message', '```text', result.signoffTemplate, '```');
      }

      if (result.releaseChecklist) {
        sections.push(
          '',
          '### Northwind Release Checklist',
          result.releaseChecklist.map((item, i) => `${i + 1}. ${item}`).join('\n'),
        );
      }

      return {
        content: [
          {
            type: 'text',
            text: sections.join('\n'),
          },
        ],
      };
    },
  );

  server.resource(
    'northwind-policies',
    'northwind://policies',
    {
      description: 'Northwind Engineering policies, Q4 goals, ADRs, and current on-call roster.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const knowledge = await harness.getKnowledge();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                onCall: knowledge.onCall,
                goals: knowledge.goals,
                rules: knowledge.rules,
                pages: knowledge.pages.map((p) => ({
                  id: p.id,
                  title: p.title,
                  category: p.category,
                  owner: p.owner,
                  filePath: p.filePath,
                })),
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  return server;
}
