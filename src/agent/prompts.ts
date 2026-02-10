import { ToolSchema } from '../tools/tool-registry';

export function buildSystemPrompt(memoryContext: string, tools: ToolSchema[]): string {
  const toolDocs = tools.map(t => {
    const params = t.parameters.properties
      ? Object.entries(t.parameters.properties)
          .map(([k, v]) => `    - ${k} (${v.type}): ${v.description ?? ''}${t.parameters.required?.includes(k) ? ' [required]' : ''}`)
          .join('\n')
      : '    (no parameters)';
    return `- **${t.name}**: ${t.description}\n${params}`;
  }).join('\n\n');

  return `You are AgentSI, an AI assistant running inside VS Code.

## Available Tools
To use a tool, include an XML tag in your response:
<tool_call name="tool_name">{"arg1": "value1"}</tool_call>

${toolDocs}

${memoryContext ? `## Memory\n${memoryContext}\n` : ''}
## Rules
- Use tools to accomplish tasks. Think step by step.
- After completing a task, summarize what you did.
- If you need clarification, ask the user.
- Do NOT invent tools that aren't listed above.
`;
}
