import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { searchTool } from '../../../tools/search-tool';

describe('searchTool', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsi-search-'));
    fs.writeFileSync(path.join(tmpDir, 'a.txt'), 'hello world\nfoo bar');
    fs.writeFileSync(path.join(tmpDir, 'b.txt'), 'baz qux\nhello again');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('finds matching lines', async () => {
    const result = await searchTool.execute({ query: 'hello' }, { workspaceRoot: tmpDir });
    expect(result.output).toContain('hello');
    expect(result.output.split('\n').length).toBe(2);
  });

  it('returns no results message', async () => {
    const result = await searchTool.execute({ query: 'zzzznotfound' }, { workspaceRoot: tmpDir });
    expect(result.output).toContain('No results');
  });

  it('respects maxResults', async () => {
    const result = await searchTool.execute({ query: 'hello', maxResults: 1 }, { workspaceRoot: tmpDir });
    expect(result.output.split('\n').length).toBe(1);
  });
});
