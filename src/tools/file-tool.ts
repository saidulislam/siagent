import * as fs from 'fs';
import * as path from 'path';
import { Tool, ToolResult, ToolContext } from './types';

function resolveSafe(workspaceRoot: string, filePath: string): string {
  const resolved = path.resolve(workspaceRoot, filePath);
  if (!resolved.startsWith(workspaceRoot)) {
    throw new Error('Path traversal detected — access denied');
  }
  return resolved;
}

export const readFileTool: Tool = {
  name: 'read_file',
  description: 'Read contents of a file in the workspace',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: 'Relative path from workspace root' },
      startLine: { type: 'number', description: 'Start line (1-indexed)' },
      endLine: { type: 'number', description: 'End line (1-indexed)' },
    },
    required: ['path'],
  },
  async execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const filePath = resolveSafe(context.workspaceRoot, args['path'] as string);
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const startLine = args['startLine'] as number | undefined;
      const endLine = args['endLine'] as number | undefined;

      if (startLine || endLine) {
        const lines = content.split('\n');
        const start = (startLine ?? 1) - 1;
        const end = endLine ?? lines.length;
        return { output: lines.slice(start, end).join('\n') };
      }

      if (content.length > 100_000) {
        return { output: content.slice(0, 100_000) + '\n\n[Truncated — file exceeds 100KB]' };
      }
      return { output: content };
    } catch (err) {
      return { output: '', error: (err as Error).message };
    }
  },
};

export const writeFileTool: Tool = {
  name: 'write_file',
  description: 'Write content to a file in the workspace (creates directories as needed)',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: 'Relative path from workspace root' },
      content: { type: 'string', description: 'Content to write' },
      append: { type: 'string', description: 'If "true", append instead of overwrite' },
    },
    required: ['path', 'content'],
  },
  async execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const filePath = resolveSafe(context.workspaceRoot, args['path'] as string);
    const content = args['content'] as string;
    const append = args['append'] === 'true' || args['append'] === true;

    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      if (append) {
        fs.appendFileSync(filePath, content, 'utf-8');
      } else {
        fs.writeFileSync(filePath, content, 'utf-8');
      }
      return { output: `File written: ${args['path']}` };
    } catch (err) {
      return { output: '', error: (err as Error).message };
    }
  },
};

export const editFileTool: Tool = {
  name: 'edit_file',
  description: 'Find and replace text in a file',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: 'Relative path from workspace root' },
      oldText: { type: 'string', description: 'Exact text to find' },
      newText: { type: 'string', description: 'Replacement text' },
    },
    required: ['path', 'oldText', 'newText'],
  },
  async execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const filePath = resolveSafe(context.workspaceRoot, args['path'] as string);
    const oldText = args['oldText'] as string;
    const newText = args['newText'] as string;

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      if (!content.includes(oldText)) {
        return { output: '', error: 'Old text not found in file' };
      }
      const updated = content.replace(oldText, newText);
      fs.writeFileSync(filePath, updated, 'utf-8');
      return { output: `File edited: ${args['path']}` };
    } catch (err) {
      return { output: '', error: (err as Error).message };
    }
  },
};
