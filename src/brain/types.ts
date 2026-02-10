export interface Message {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  stop?: string[];
  signal?: AbortSignal;
}

export interface LLMProvider {
  id: string;
  name: string;
  chat(messages: Message[], options?: ChatOptions): Promise<string>;
  streamChat?(messages: Message[], options?: ChatOptions): AsyncIterable<string>;
  dispose(): void;
}
