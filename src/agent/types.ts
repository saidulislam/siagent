export interface AgentConfig {
  maxIterations: number;
  autoApprove: 'none' | 'reads' | 'all';
}

export type AgentEvent =
  | { type: 'response'; text: string }
  | { type: 'toolCall'; name: string; args: Record<string, unknown> }
  | { type: 'toolResult'; name: string; output: string; error?: string }
  | { type: 'error'; message: string }
  | { type: 'complete' }
  | { type: 'thinking' };
