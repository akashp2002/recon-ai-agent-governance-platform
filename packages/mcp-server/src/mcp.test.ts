import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { MockLlmProvider, ReconHarness } from '@recon/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createReconMcpServer } from './mcp.js';

const KNOWLEDGE_DIR = path.resolve(process.cwd(), '../../data/northwind');

describe('Recon MCP Server', () => {
  let tempDir: string;
  let client: Client;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'recon-mcp-test-'));
    const traceFilePath = path.join(tempDir, 'traces.jsonl');
    const harness = new ReconHarness({
      knowledgeDir: KNOWLEDGE_DIR,
      traceFilePath,
      llmProvider: new MockLlmProvider(),
      nowFn: () => new Date('2026-12-01T10:00:00.000Z'),
    });

    const server = createReconMcpServer(harness);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'test-client', version: '0.1.0' });

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
  });

  afterEach(async () => {
    await client.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('exposes recon_check, recon_verify_reasoning, and northwind://policies', async () => {
    const tools = await client.listTools();
    const names = tools.tools.map((t) => t.name);
    expect(names).toContain('recon_check');
    expect(names).toContain('recon_verify_reasoning');

    const resources = await client.listResources();
    expect(resources.resources.map((r) => r.uri)).toContain('northwind://policies');
  });

  it('handles Maya Friday release inquiry and verifies follow-up reasoning via MCP', async () => {
    const checkResult = await client.callTool({
      name: 'recon_check',
      arguments: {
        question: 'How do I release my billing fix on a Friday?',
        actor: 'maya',
      },
    });

    const text = (checkResult.content as Array<{ type: string; text: string }>)[0]
      .text;
    expect(text).toContain('FRICTION_GATE');
    expect(text).toContain('REL-001');
    expect(text).toContain('Priya Nair');

    const traceMatch = text.match(/`(rec_[a-f0-9]+)`/);
    expect(traceMatch).not.toBeNull();
    const traceId = traceMatch![1];

    const verifyResult = await client.callTool({
      name: 'recon_verify_reasoning',
      arguments: {
        traceId,
        engineerResponse:
          'Priya Nair (@priya) is primary on-call in #ops-releases. Blast radius is invoice webhook formatting only (idempotent, no double charges), and rollback is reverting PR #412.',
      },
    });

    const verifyText = (
      verifyResult.content as Array<{ type: string; text: string }>
    )[0].text;
    expect(verifyText).toContain('READY_FOR_SIGNOFF');
    expect(verifyText).toContain('@priya');
  });
});
