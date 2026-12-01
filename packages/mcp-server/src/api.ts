import http from 'node:http';
import { pathToFileURL } from 'node:url';
import {
  EvaluateRequestSchema,
  ReconHarness,
  getProviderHealthSnapshot,
} from '@recon/core';
import { z } from 'zod';
import { createDefaultHarness, refreshEnvironmentIfChanged } from './env.js';

const VerifyBodySchema = z.object({
  engineerResponse: z.string().min(1),
});

export interface ApiDispatchResult {
  statusCode: number;
  body: unknown;
}

export async function dispatchApiRequest(
  harness: ReconHarness,
  method: string,
  rawUrl: string,
  rawBody?: string,
): Promise<ApiDispatchResult> {
  refreshEnvironmentIfChanged();
  const url = new URL(rawUrl || '/', 'http://localhost');
  const pathname = url.pathname;

  try {
    if (method === 'GET' && pathname === '/api/health') {
      const knowledge = await harness.getKnowledge();
      const providerSnapshot = getProviderHealthSnapshot();
      return {
        statusCode: 200,
        body: {
          status: 'ok',
          ...providerSnapshot,
          knowledge: {
            pagesCount: knowledge.pages.length,
            rulesCount: knowledge.rules.length,
            goalsCount: knowledge.goals.length,
            primaryOnCall: knowledge.onCall?.primaryOnCall ?? null,
          },
        },
      };
    }

    if (method === 'GET' && pathname === '/api/policies') {
      const knowledge = await harness.getKnowledge();
      return { statusCode: 200, body: knowledge };
    }

    if (method === 'GET' && pathname === '/api/traces') {
      const limitParam = Number(url.searchParams.get('limit') ?? '50');
      const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 50;
      const traces = await harness.listTraces(limit);
      return { statusCode: 200, body: { traces } };
    }

    if (method === 'DELETE' && pathname === '/api/traces') {
      await harness.clearTraces();
      return { statusCode: 200, body: { cleared: true } };
    }

    const traceGetMatch = pathname.match(/^\/api\/traces\/([^/]+)$/);
    if (method === 'GET' && traceGetMatch) {
      const trace = await harness.getTrace(decodeURIComponent(traceGetMatch[1]));
      if (!trace) {
        return { statusCode: 404, body: { error: 'Trace not found' } };
      }
      return { statusCode: 200, body: { trace } };
    }

    if (method === 'POST' && pathname === '/api/evaluate') {
      const jsonBody = rawBody?.trim() ? (JSON.parse(rawBody) as unknown) : {};
      const parsed = EvaluateRequestSchema.parse(jsonBody);
      const trace = await harness.evaluate({
        ...parsed,
        source: parsed.source ?? 'simulator',
      });
      return { statusCode: 201, body: { trace } };
    }

    const verifyMatch = pathname.match(/^\/api\/traces\/([^/]+)\/verify$/);
    if (method === 'POST' && verifyMatch) {
      const jsonBody = rawBody?.trim() ? (JSON.parse(rawBody) as unknown) : {};
      const parsed = VerifyBodySchema.parse(jsonBody);
      const result = await harness.verifyReasoning(
        decodeURIComponent(verifyMatch[1]),
        parsed.engineerResponse,
      );
      return { statusCode: 200, body: { verification: result } };
    }

    return {
      statusCode: 404,
      body: { error: `Route not found: ${method} ${pathname}` },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const statusCode = err instanceof z.ZodError || err instanceof SyntaxError ? 400 : 500;
    return { statusCode, body: { error: message } };
  }
}

async function readRawBody(req: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  body: unknown,
): void {
  const json = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(json);
}

export function createApiServer(harness: ReconHarness): http.Server {
  return http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    const rawBody = method === 'POST' ? await readRawBody(req) : undefined;
    const result = await dispatchApiRequest(harness, method, req.url ?? '/', rawBody);
    sendJson(res, result.statusCode, result.body);
  });
}

const isEntrypoint =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const { harness } = createDefaultHarness({ overrideEnv: true });
  const port = Number(process.env.RECON_API_PORT || 3847);
  const server = createApiServer(harness);
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[recon-api] Port ${port} is already in use by another process. Stop that process first so the UI connects to this updated server.`,
      );
      process.exit(1);
    }
    throw err;
  });
  server.listen(port, () => {
    console.log(`[recon-api] Listening on http://localhost:${port}`);
  });
}
