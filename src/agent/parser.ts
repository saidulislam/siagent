import { ToolCall } from '../brain/types';

let callIdCounter = 0;

function nextId(): string {
  return `call_${++callIdCounter}`;
}

/**
 * Parse tool calls from LLM response text.
 * Supports:
 * 1. JSON tool_calls array
 * 2. XML-style <tool_call> blocks
 * 3. Markdown ```tool_call code blocks
 */
export function parseToolCalls(text: string): ToolCall[] {
  // Try JSON format: {"tool_calls": [...]}
  const jsonMatch = text.match(/\{"tool_calls"\s*:\s*(\[[\s\S]*?\])\s*\}/);
  if (jsonMatch) {
    try {
      const calls = JSON.parse(jsonMatch[1]) as Array<{ name: string; args: Record<string, unknown> }>;
      return calls.map(c => ({ id: nextId(), name: c.name, args: c.args ?? {} }));
    } catch { /* fall through */ }
  }

  // Try XML format: <tool_call name="...">{"arg": "val"}</tool_call>
  const xmlCalls: ToolCall[] = [];
  const xmlRegex = /<tool_call\s+name="([^"]+)">([\s\S]*?)<\/tool_call>/g;
  let xmlMatch;
  while ((xmlMatch = xmlRegex.exec(text)) !== null) {
    try {
      const args = JSON.parse(xmlMatch[2].trim());
      xmlCalls.push({ id: nextId(), name: xmlMatch[1], args });
    } catch {
      xmlCalls.push({ id: nextId(), name: xmlMatch[1], args: {} });
    }
  }
  if (xmlCalls.length) { return xmlCalls; }

  // Try markdown code block: ```tool_call\n{"name": "...", "args": {...}}\n```
  const mdCalls: ToolCall[] = [];
  const mdRegex = /```tool_call\n([\s\S]*?)```/g;
  let mdMatch;
  while ((mdMatch = mdRegex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(mdMatch[1].trim()) as { name: string; args: Record<string, unknown> };
      mdCalls.push({ id: nextId(), name: parsed.name, args: parsed.args ?? {} });
    } catch { /* skip malformed */ }
  }
  if (mdCalls.length) { return mdCalls; }

  return [];
}

export function resetCallIdCounter(): void {
  callIdCounter = 0;
}
