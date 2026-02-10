import { describe, it, expect } from 'vitest';
import { buildSystemPrompt } from '../../../agent/prompts';

describe('buildSystemPrompt', () => {
  it('includes tool descriptions', () => {
    const prompt = buildSystemPrompt('', [
      { name: 'read_file', description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string', description: 'File path' } }, required: ['path'] } },
    ]);
    expect(prompt).toContain('read_file');
    expect(prompt).toContain('Read a file');
    expect(prompt).toContain('path');
    expect(prompt).toContain('[required]');
  });

  it('includes memory context', () => {
    const prompt = buildSystemPrompt('Important fact here', []);
    expect(prompt).toContain('Memory');
    expect(prompt).toContain('Important fact here');
  });

  it('omits memory section when empty', () => {
    const prompt = buildSystemPrompt('', []);
    expect(prompt).not.toContain('## Memory');
  });

  it('includes AgentSI identity', () => {
    const prompt = buildSystemPrompt('', []);
    expect(prompt).toContain('AgentSI');
  });
});
