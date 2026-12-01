import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createDefaultHarness } from './env.js';
import { createReconMcpServer } from './mcp.js';

async function main() {
  const { harness } = createDefaultHarness();
  const server = createReconMcpServer(harness);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[recon-mcp] Running on stdio transport');
}

main().catch((err) => {
  console.error('[recon-mcp] Fatal error:', err);
  process.exit(1);
});
