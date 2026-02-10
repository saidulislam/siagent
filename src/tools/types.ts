export interface JSONSchema {
  type: string;
  properties?: Record<string, JSONSchema & { description?: string }>;
  required?: string[];
  items?: JSONSchema;
  enum?: string[];
  default?: unknown;
  description?: string;
}

export interface ToolContext {
  workspaceRoot: string;
  signal?: AbortSignal;
}

export interface ToolResult {
  output: string;
  error?: string;
  artifacts?: Array<{ type: string; uri: string }>;
}

export interface Tool {
  name: string;
  description: string;
  parameters: JSONSchema;
  execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult>;
}
