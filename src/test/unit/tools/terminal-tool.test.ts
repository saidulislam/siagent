import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { terminalTool } from '../../../tools/terminal-tool';

describe('terminalTool', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsi-term-'));
  const ctx = { workspaceRoot: tmpDir };

  it('executes a command', async () => {
    const result = await terminalTool.execute({ command: 'echo hello' }, ctx);
    expect(result.output.trim()).toBe('hello');
  });

  it('captures stderr on failure', async () => {
    const result = await terminalTool.execute({ command: 'ls /nonexistent_dir_xyz' }, ctx);
    expect(result.error).toBeTruthy();
  });

  it('blocks dangerous commands', async () => {
    const result = await terminalTool.execute({ command: 'rm -rf /' }, ctx);
    expect(result.error).toContain('Blocked');
  });

  it('respects timeout', async () => {
    const result = await terminalTool.execute({ command: 'sleep 10', timeout: 100 }, ctx);
    // execSync throws on timeout, error should be captured
    expect(result.error || result.output).toBeTruthy();
  });
});
