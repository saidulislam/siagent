import { LLMProvider, Message, ChatOptions } from './types';

export interface ApiProviderConfig {
  id: string;
  name: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  format: 'openai' | 'anthropic';
  timeout?: number;
}

const DEFAULT_MODELS: Record<string, { baseUrl: string; model: string; format: 'openai' | 'anthropic' }> = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o', format: 'openai' },
  claude: { baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-20250514', format: 'anthropic' },
  perplexity: { baseUrl: 'https://api.perplexity.ai', model: 'sonar', format: 'openai' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash', format: 'openai' },
};

export function getDefaultConfig(provider: string): { baseUrl: string; model: string; format: 'openai' | 'anthropic' } {
  return DEFAULT_MODELS[provider] ?? DEFAULT_MODELS['openai'];
}

export class ApiProvider implements LLMProvider {
  readonly id: string;
  readonly name: string;
  private config: ApiProviderConfig;

  constructor(config: ApiProviderConfig) {
    this.id = config.id;
    this.name = config.name;
    this.config = config;
  }

  async chat(messages: Message[], options?: ChatOptions): Promise<string> {
    if (this.config.format === 'anthropic') {
      return this.chatAnthropic(messages, options);
    }
    return this.chatOpenAI(messages, options);
  }

  private async chatOpenAI(messages: Message[], options?: ChatOptions): Promise<string> {
    const controller = new AbortController();
    if (options?.signal) {
      options.signal.addEventListener('abort', () => controller.abort());
    }
    const timeout = setTimeout(() => controller.abort(), (this.config.timeout ?? 60) * 1000);

    try {
      const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: messages.map(m => ({ role: m.role, content: m.content })),
          temperature: options?.temperature,
          max_tokens: options?.maxTokens,
          stop: options?.stop,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`API error ${response.status}: ${body}`);
      }

      const data = await response.json() as { choices: Array<{ message: { content: string } }> };
      return data.choices[0]?.message?.content ?? '';
    } finally {
      clearTimeout(timeout);
    }
  }

  private async chatAnthropic(messages: Message[], options?: ChatOptions): Promise<string> {
    const controller = new AbortController();
    if (options?.signal) {
      options.signal.addEventListener('abort', () => controller.abort());
    }
    const timeout = setTimeout(() => controller.abort(), (this.config.timeout ?? 60) * 1000);

    const systemMsg = messages.find(m => m.role === 'system');
    const nonSystemMessages = messages.filter(m => m.role !== 'system');

    try {
      const response = await fetch(`${this.config.baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.config.model,
          max_tokens: options?.maxTokens ?? 4096,
          system: systemMsg?.content,
          messages: nonSystemMessages.map(m => ({ role: m.role === 'tool' ? 'user' : m.role, content: m.content })),
          temperature: options?.temperature,
          stop_sequences: options?.stop,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Anthropic API error ${response.status}: ${body}`);
      }

      const data = await response.json() as { content: Array<{ text: string }> };
      return data.content.map(c => c.text).join('');
    } finally {
      clearTimeout(timeout);
    }
  }

  async *streamChat(messages: Message[], options?: ChatOptions): AsyncIterable<string> {
    // Simple non-streaming fallback - full streaming SSE would add complexity
    const result = await this.chat(messages, options);
    yield result;
  }

  dispose(): void {}
}
