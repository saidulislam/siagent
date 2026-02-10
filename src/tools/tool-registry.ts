import { Tool, ToolResult, ToolContext, JSONSchema } from './types';

export interface ToolSchema {
  name: string;
  description: string;
  parameters: JSONSchema;
}

export class ToolRegistry {
  private tools = new Map<string, Tool>();

  register(tool: Tool): void {
    this.tools.set(tool.name, tool);
  }

  get(name: string): Tool {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool "${name}" not found. Available: ${[...this.tools.keys()].join(', ')}`);
    }
    return tool;
  }

  list(): Tool[] {
    return [...this.tools.values()];
  }

  getSchemas(): ToolSchema[] {
    return this.list().map(t => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));
  }

  async execute(name: string, args: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    try {
      const tool = this.get(name);
      return await tool.execute(args, context);
    } catch (error) {
      return {
        output: '',
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
