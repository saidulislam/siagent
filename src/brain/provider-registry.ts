import { LLMProvider } from './types';

export class ProviderRegistry {
  private providers = new Map<string, LLMProvider>();
  private activeId: string | null = null;

  register(provider: LLMProvider): void {
    this.providers.set(provider.id, provider);
    if (!this.activeId) {
      this.activeId = provider.id;
    }
  }

  get(id: string): LLMProvider {
    const provider = this.providers.get(id);
    if (!provider) {
      throw new Error(`Provider "${id}" not found. Available: ${[...this.providers.keys()].join(', ')}`);
    }
    return provider;
  }

  getActive(): LLMProvider {
    if (!this.activeId) {
      throw new Error('No active provider set');
    }
    return this.get(this.activeId);
  }

  setActive(id: string): void {
    if (!this.providers.has(id)) {
      throw new Error(`Provider "${id}" not registered`);
    }
    this.activeId = id;
  }

  list(): Array<{ id: string; name: string }> {
    return [...this.providers.values()].map(p => ({ id: p.id, name: p.name }));
  }

  dispose(): void {
    for (const provider of this.providers.values()) {
      provider.dispose();
    }
    this.providers.clear();
    this.activeId = null;
  }
}
