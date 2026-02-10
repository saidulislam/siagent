import { describe, it, expect, vi, beforeEach } from 'vitest';

const fileStore = new Map<string, Uint8Array>();

vi.mock('vscode', () => ({
  workspace: {
    fs: {
      readFile: async (uri: { fsPath: string }) => {
        const data = fileStore.get(uri.fsPath);
        if (!data) { throw new Error('File not found'); }
        return data;
      },
      writeFile: async (uri: { fsPath: string }, data: Uint8Array) => {
        fileStore.set(uri.fsPath, data);
      },
      readDirectory: async () => [],
      createDirectory: async () => {},
    },
  },
  Uri: {
    file: (p: string) => ({ fsPath: p, scheme: 'file', path: p }),
  },
}));

import { WorkspaceMemory } from '../../../memory/workspace-memory';

describe('WorkspaceMemory', () => {
  let memory: WorkspaceMemory;

  beforeEach(() => {
    fileStore.clear();
    memory = new WorkspaceMemory('/test/workspace');
  });

  it('read returns null for missing file', async () => {
    const result = await memory.read('nonexistent.md');
    expect(result).toBeNull();
  });

  it('write then read returns content', async () => {
    await memory.write('test.md', 'hello world');
    const result = await memory.read('test.md');
    expect(result).toBe('hello world');
  });

  it('initialize creates default memory', async () => {
    await memory.initialize();
    const content = await memory.read('memory.md');
    expect(content).not.toBeNull();
    expect(content!).toContain('AgentSI Memory');
  });

  it('appendHistory appends to daily file', async () => {
    await memory.appendHistory('user', 'test message');
    const today = new Date().toISOString().slice(0, 10);
    const content = await memory.read(`history/${today}.md`);
    expect(content).not.toBeNull();
    expect(content!).toContain('test message');
    expect(content!).toContain('user');
  });

  it('getContext returns formatted memory', async () => {
    await memory.write('memory.md', 'Important fact');
    const ctx = await memory.getContext();
    expect(ctx).toContain('Long-term Memory');
    expect(ctx).toContain('Important fact');
  });

  it('list returns empty for missing directory', async () => {
    const result = await memory.list('nonexistent');
    expect(result).toEqual([]);
  });
});
