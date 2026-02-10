import { LLMProvider, Message } from '../brain/types';
import { ToolRegistry } from '../tools/tool-registry';
import { MemoryStore } from '../memory/types';
import { AgentConfig, AgentEvent } from './types';
import { parseToolCalls } from './parser';
import { buildSystemPrompt } from './prompts';

export type AgentEventListener = (event: AgentEvent) => void;

export class Agent {
  private running = false;
  private iteration = 0;
  private history: Message[] = [];
  private listeners: AgentEventListener[] = [];
  private abortController: AbortController | null = null;

  constructor(
    private provider: LLMProvider,
    private tools: ToolRegistry,
    private memory: MemoryStore,
    private config: AgentConfig,
  ) {}

  on(listener: AgentEventListener): void {
    this.listeners.push(listener);
  }

  private emit(event: AgentEvent): void {
    for (const l of this.listeners) {
      try { l(event); } catch { /* swallow listener errors */ }
    }
  }

  isRunning(): boolean {
    return this.running;
  }

  async run(userMessage: string): Promise<void> {
    this.running = true;
    this.iteration = 0;
    this.abortController = new AbortController();

    this.emit({ type: 'thinking' });

    // Build system prompt
    const memoryContext = await this.memory.getContext();
    const systemPrompt = buildSystemPrompt(memoryContext, this.tools.getSchemas());

    this.history.push({ role: 'user', content: userMessage });

    const messages: Message[] = [
      { role: 'system', content: systemPrompt },
      ...this.history,
    ];

    try {
      while (this.running && this.iteration < this.config.maxIterations) {
        if (this.abortController.signal.aborted) { break; }

        const response = await this.provider.chat(messages, {
          signal: this.abortController.signal,
        });

        this.history.push({ role: 'assistant', content: response });
        messages.push({ role: 'assistant', content: response });
        this.emit({ type: 'response', text: response });

        // Parse tool calls
        const toolCalls = parseToolCalls(response);
        if (!toolCalls.length) {
          break; // No tools = task complete
        }

        for (const call of toolCalls) {
          if (this.abortController.signal.aborted) { break; }

          this.emit({ type: 'toolCall', name: call.name, args: call.args });

          const result = await this.tools.execute(call.name, call.args, {
            workspaceRoot: (await this.getWorkspaceRoot()),
            signal: this.abortController.signal,
          });

          const toolMessage: Message = {
            role: 'tool',
            content: result.error ? `Error: ${result.error}\n${result.output}` : result.output,
            toolCallId: call.id,
          };
          this.history.push(toolMessage);
          messages.push(toolMessage);

          this.emit({
            type: 'toolResult',
            name: call.name,
            output: result.output,
            error: result.error,
          });
        }

        this.iteration++;
      }
    } catch (err) {
      this.emit({ type: 'error', message: err instanceof Error ? err.message : String(err) });
    } finally {
      this.running = false;
      this.emit({ type: 'complete' });
    }

    // Save history
    await this.memory.write(
      `history/${new Date().toISOString().slice(0, 10)}.md`,
      this.history.map(m => `### ${m.role}\n${m.content}`).join('\n\n')
    );
  }

  stop(): void {
    this.running = false;
    this.abortController?.abort();
  }

  clearHistory(): void {
    this.history = [];
  }

  getHistory(): Message[] {
    return [...this.history];
  }

  private async getWorkspaceRoot(): Promise<string> {
    // Try to get from vscode workspace
    try {
      const vscode = await import('vscode');
      return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.cwd();
    } catch {
      return process.cwd();
    }
  }
}
