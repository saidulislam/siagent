import { describe, it, expect, beforeEach } from 'vitest';
import { parseToolCalls, resetCallIdCounter } from '../../../agent/parser';

describe('parseToolCalls', () => {
  beforeEach(() => resetCallIdCounter());

  it('returns empty for plain text', () => {
    expect(parseToolCalls('Just a normal response')).toEqual([]);
  });

  it('parses XML-style tool calls', () => {
    const text = 'Let me read the file.\n<tool_call name="read_file">{"path": "test.txt"}</tool_call>';
    const calls = parseToolCalls(text);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe('read_file');
    expect(calls[0].args).toEqual({ path: 'test.txt' });
  });

  it('parses multiple XML tool calls', () => {
    const text = '<tool_call name="a">{"x":1}</tool_call>\n<tool_call name="b">{"y":2}</tool_call>';
    const calls = parseToolCalls(text);
    expect(calls).toHaveLength(2);
  });

  it('parses JSON tool_calls format', () => {
    const text = '{"tool_calls": [{"name": "read_file", "args": {"path": "x"}}]}';
    const calls = parseToolCalls(text);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe('read_file');
  });

  it('parses markdown code block format', () => {
    const text = '```tool_call\n{"name": "write_file", "args": {"path": "a", "content": "b"}}\n```';
    const calls = parseToolCalls(text);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe('write_file');
  });

  it('handles malformed XML gracefully', () => {
    const text = '<tool_call name="test">not json</tool_call>';
    const calls = parseToolCalls(text);
    expect(calls).toHaveLength(1);
    expect(calls[0].args).toEqual({});
  });
});
