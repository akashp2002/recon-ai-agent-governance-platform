import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { MockLlmProvider, ReconHarness } from '@recon/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dispatchApiRequest } from './api.js';

const KNOWLEDGE_DIR = path.resolve(process.cwd(), '../../data/northwind');
const STDIO_ENTRYPOINT = path.resolve(process.cwd(), 'dist/stdio.js');

describe('Recon HTTP API Router & Stdio MCP Transport', () => {
  let tempDir: string;
  let harness: ReconHarness;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'recon-api-test-'));
    const traceFilePath = path.join(tempDir, 'traces.jsonl');
    harness = new ReconHarness({
      knowledgeDir: KNOWLEDGE_DIR,
      traceFilePath,
      llmProvider: new MockLlmProvider(),
      nowFn: () => new Date('2026-12-01T10:00:00.000Z'),
    });
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('serves health, policies, evaluate, verify, and trace listing routes', async () => {
    const healthRes = await dispatchApiRequest(harness, 'GET', '/api/health');
    expect(healthRes.statusCode).toBe(200);
    const health = healthRes.body as {
      status: string;
      knowledge: { pagesCount: number; primaryOnCall: { name: string } };
    };
    expect(health.status).toBe('ok');
    expect(health.knowledge.pagesCount).toBe(5);
    expect(health.knowledge.primaryOnCall.name).toBe('Priya Nair');

    const evalRes = await dispatchApiRequest(
      harness,
      'POST',
      '/api/evaluate',
      JSON.stringify({
        question: 'How do I release my billing fix on a Friday?',
        actor: 'maya',
        simulateBypassDrift: true,
      }),
    );
    expect(evalRes.statusCode).toBe(201);
    const { trace } = evalRes.body as {
      trace: { traceId: string; verdict: string; verifier: { interventionApplied: boolean } };
    };
    expect(trace.verdict).toBe('FRICTION_GATE');
    expect(trace.verifier.interventionApplied).toBe(true);

    const verifyRes = await dispatchApiRequest(
      harness,
      'POST',
      `/api/traces/${encodeURIComponent(trace.traceId)}/verify`,
      JSON.stringify({
        engineerResponse:
          'Priya Nair (@priya) in #ops-releases. Blast radius is invoice PDF formatting only (idempotent, no duplicate charges), rollback is reverting PR #412.',
      }),
    );
    expect(verifyRes.statusCode).toBe(200);
    const { verification } = verifyRes.body as {
      verification: { status: string };
    };
    expect(verification.status).toBe('READY_FOR_SIGNOFF');

    const listRes = await dispatchApiRequest(harness, 'GET', '/api/traces');
    const { traces } = listRes.body as { traces: Array<{ traceId: string }> };
    expect(traces).toHaveLength(1);
    expect(traces[0].traceId).toBe(trace.traceId);

    const invalidRes = await dispatchApiRequest(
      harness,
      'POST',
      '/api/evaluate',
      '{"question": ""}',
    );
    expect(invalidRes.statusCode).toBe(400);
  });

  it('executes built stdio MCP server end-to-end without stdout contamination', async () => {
    const stdioTraceFile = path.join(tempDir, 'stdio-traces.jsonl');
    const transport = new StdioClientTransport({
      command: 'node',
      args: [STDIO_ENTRYPOINT],
      env: {
        ...process.env,
        RECON_LLM_PROVIDER: 'mock',
        RECON_KNOWLEDGE_DIR: KNOWLEDGE_DIR,
        RECON_TRACE_FILE: stdioTraceFile,
      },
      stderr: 'pipe',
    });

    const client = new Client({ name: 'stdio-e2e', version: '0.1.0' });
    await client.connect(transport);

    try {
      const result = await client.callTool({
        name: 'recon_check',
        arguments: {
          question: 'How do I release my billing fix on a Friday?',
          actor: 'maya',
        },
      });
      const text = (result.content as Array<{ type: string; text: string }>)[0].text;
      expect(text).toContain('FRICTION_GATE');
      expect(text).toContain('Priya Nair');
    } finally {
      await client.close();
    }
  });
});
