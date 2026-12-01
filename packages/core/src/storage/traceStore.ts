import fs from 'node:fs/promises';
import path from 'node:path';
import { ReconTrace } from '../types.js';

export class TraceStore {
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  private async ensureParentDir(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
  }

  async append(trace: ReconTrace): Promise<void> {
    await this.ensureParentDir();
    await fs.appendFile(this.filePath, `${JSON.stringify(trace)}\n`, 'utf8');
  }

  async list(limit = 50): Promise<ReconTrace[]> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const lines = raw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const traces: ReconTrace[] = [];
      for (const line of lines) {
        try {
          traces.push(JSON.parse(line) as ReconTrace);
        } catch {
          // Skip malformed trailing line
        }
      }

      return traces.reverse().slice(0, limit);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw error;
    }
  }

  async getById(traceId: string): Promise<ReconTrace | null> {
    const traces = await this.list(500);
    return traces.find((t) => t.traceId === traceId) ?? null;
  }

  async update(
    traceId: string,
    updater: (existing: ReconTrace) => ReconTrace,
  ): Promise<ReconTrace | null> {
    await this.ensureParentDir();
    let traces: ReconTrace[];
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      traces = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => JSON.parse(l) as ReconTrace);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }

    let updatedTrace: ReconTrace | null = null;
    const nextTraces = traces.map((t) => {
      if (t.traceId === traceId) {
        updatedTrace = updater(t);
        return updatedTrace;
      }
      return t;
    });

    if (!updatedTrace) {
      return null;
    }

    const serialized = nextTraces.map((t) => JSON.stringify(t)).join('\n') + '\n';
    await fs.writeFile(this.filePath, serialized, 'utf8');
    return updatedTrace;
  }

  async clear(): Promise<void> {
    try {
      await fs.unlink(this.filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }
}
