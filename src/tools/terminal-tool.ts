import { execSync } from 'child_process';
import * as path from 'path';
import { Tool, ToolResult, ToolContext } from './types';

export const terminalTool: Tool = {
  name: 'run_command',
  description: 'Execute a shell command in the workspace',
  parameters: {
    type: 'object',
    properties: {
      command: { type: 'string', description: 'Shell command to execute' },
      cwd: { type: 'string', description: 'Working directory (relative to workspace root)' },
      timeout: { type: 'number', description: 'Timeout in milliseconds (default 30000)' },
    },
    required: ['command'],
  },
  async execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const command = args['command'] as string;
    const cwd = args['cwd']
      ? path.resolve(context.workspaceRoot, args['cwd'] as string)
      : context.workspaceRoot;
    const timeout = (args['timeout'] as number) ?? 30000;

    // Basic safety: block obviously dangerous commands
    const blocked = ['rm -rf /', 'sudo rm', 'mkfs', ':(){', 'dd if='];
    for (const b of blocked) {
      if (command.includes(b)) {
        return { output: '', error: `Blocked dangerous command pattern: "${b}"` };
      }
    }

    try {
      const result = execSync(command, {
        cwd,
        timeout,
        maxBuffer: 1024 * 1024, // 1MB
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      return { output: result.toString().slice(0, 100_000) };
    } catch (err: unknown) {
      const error = err as { stdout?: string; stderr?: string; message: string; killed?: boolean; signal?: string };
      const output = error.stdout ?? '';
      const stderr = error.stderr || error.message || (error.killed ? 'Process killed (timeout)' : 'Command failed');
      return { output: output.slice(0, 50_000), error: stderr.slice(0, 50_000) };
    }
  },
};
