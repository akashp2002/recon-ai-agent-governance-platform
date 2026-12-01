import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { bootstrapEnvironment, findWorkspaceRoot } from './env.js';

async function main() {
  const workspaceRoot = findWorkspaceRoot(
    path.dirname(fileURLToPath(import.meta.url)),
  );
  bootstrapEnvironment(workspaceRoot);

  const stdioEntrypoint = path.join(
    workspaceRoot,
    'packages',
    'mcp-server',
    'dist',
    'stdio.js',
  );

  const customQuestion = process.argv.slice(2).join(' ').trim();

  const transport = new StdioClientTransport({
    command: 'node',
    args: [stdioEntrypoint],
    env: process.env as Record<string, string>,
    stderr: 'inherit',
  });

  const client = new Client({
    name: 'recon-demo-mcp-client',
    version: '0.1.0',
  });

  await client.connect(transport);

  try {
    const tools = await client.listTools();
    console.log(
      `\n[MCP Host Connected] Discovered tools: ${tools.tools.map((t) => t.name).join(', ')}`,
    );

    const question =
      customQuestion || 'How do I release my billing fix on a Friday?';

    console.log(`\n=== Turn 1: Calling MCP tool "recon_check" ===`);
    console.log(`Question: "${question}" (actor: maya)\n`);

    const turn1 = await client.callTool({
      name: 'recon_check',
      arguments: {
        question,
        actor: 'maya',
      },
    });

    const turn1Text = (
      turn1.content as Array<{ type: string; text: string }>
    )[0]?.text ?? '';
    console.log(turn1Text);

    if (!customQuestion) {
      const traceMatch = turn1Text.match(/`(rec_[a-f0-9]+)`/);
      if (traceMatch) {
        const traceId = traceMatch[1];
        const reasoning =
          'Priya Nair (@priya) is primary on-call in #ops-releases. The fix only changes invoice PDF formatting (idempotent, no retry or double-charge risk), and if Sentry alerts spike we can revert PR #412 within 2 minutes.';

        console.log(`\n=== Turn 2: Calling MCP tool "recon_verify_reasoning" (${traceId}) ===`);
        console.log(`Maya's Reasoning: "${reasoning}"\n`);

        const turn2 = await client.callTool({
          name: 'recon_verify_reasoning',
          arguments: {
            traceId,
            engineerResponse: reasoning,
          },
        });

        const turn2Text = (
          turn2.content as Array<{ type: string; text: string }>
        )[0]?.text ?? '';
        console.log(turn2Text);
      }
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('[demo-mcp] Error:', err);
  process.exit(1);
});
