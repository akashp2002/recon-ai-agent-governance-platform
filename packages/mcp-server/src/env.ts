import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { ReconHarness } from '@recon/core';

let trackedEnvPath: string | null = null;
let trackedEnvMtimeMs = -1;

export function findWorkspaceRoot(startDir?: string): string {
  let current = startDir ?? path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    const candidate = path.join(current, 'data', 'northwind');
    if (fs.existsSync(candidate)) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return process.cwd();
}

export function bootstrapEnvironment(
  workspaceRoot: string,
  options: { override?: boolean } = {},
): void {
  const envPath = path.join(workspaceRoot, '.env');
  if (fs.existsSync(envPath)) {
    dotenv.config({
      path: envPath,
      override: options.override ?? false,
      quiet: true,
    });
    trackedEnvPath = envPath;
    trackedEnvMtimeMs = fs.statSync(envPath).mtimeMs;
  }
}

export function refreshEnvironmentIfChanged(): boolean {
  if (!trackedEnvPath || !fs.existsSync(trackedEnvPath)) {
    return false;
  }
  const currentMtime = fs.statSync(trackedEnvPath).mtimeMs;
  if (currentMtime !== trackedEnvMtimeMs) {
    dotenv.config({ path: trackedEnvPath, override: true, quiet: true });
    trackedEnvMtimeMs = currentMtime;
    return true;
  }
  return false;
}

export function createDefaultHarness(
  options: { overrideEnv?: boolean } = {},
): {
  harness: ReconHarness;
  workspaceRoot: string;
} {
  const workspaceRoot = findWorkspaceRoot();
  bootstrapEnvironment(workspaceRoot, { override: options.overrideEnv });

  const knowledgeDir =
    process.env.RECON_KNOWLEDGE_DIR ||
    path.join(workspaceRoot, 'data', 'northwind');
  const traceFilePath =
    process.env.RECON_TRACE_FILE ||
    path.join(workspaceRoot, 'data', 'traces', 'traces.jsonl');

  return {
    workspaceRoot,
    harness: new ReconHarness({
      knowledgeDir,
      traceFilePath,
    }),
  };
}
