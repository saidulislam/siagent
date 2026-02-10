import * as fs from 'fs';
import * as path from 'path';
import { Tool, ToolResult, ToolContext } from './types';

function searchInDir(dir: string, query: string, results: string[], maxResults: number): void {
  if (results.length >= maxResults) { return; }
  
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (results.length >= maxResults) { break; }
    const fullPath = path.join(dir, entry.name);
    
    // Skip common non-interesting directories
    if (entry.isDirectory()) {
      if (['node_modules', '.git', 'dist', '.agentsi', '__pycache__', '.next'].includes(entry.name)) {
        continue;
      }
      searchInDir(fullPath, query, results, maxResults);
      continue;
    }

    if (!entry.isFile()) { continue; }

    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(query)) {
          results.push(`${fullPath}:${i + 1}: ${lines[i].trim()}`);
          if (results.length >= maxResults) { return; }
        }
      }
    } catch {
      // skip binary/unreadable files
    }
  }
}

export const searchTool: Tool = {
  name: 'search_workspace',
  description: 'Search for text across workspace files',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Text to search for' },
      maxResults: { type: 'number', description: 'Max results (default 20)' },
    },
    required: ['query'],
  },
  async execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const query = args['query'] as string;
    const maxResults = (args['maxResults'] as number) ?? 20;
    const results: string[] = [];
    
    searchInDir(context.workspaceRoot, query, results, maxResults);
    
    if (results.length === 0) {
      return { output: `No results found for "${query}"` };
    }
    
    // Make paths relative
    const relative = results.map(r => r.replace(context.workspaceRoot + path.sep, ''));
    return { output: relative.join('\n') };
  },
};
