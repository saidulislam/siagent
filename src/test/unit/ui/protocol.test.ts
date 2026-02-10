import { describe, it, expect } from 'vitest';
import { ToWebview, ToExtension } from '../../../ui/protocol';

describe('UI Protocol types', () => {
  it('ToWebview addMessage has correct shape', () => {
    const msg: ToWebview = { type: 'addMessage', role: 'user', content: 'hello' };
    expect(msg.type).toBe('addMessage');
    expect(msg.role).toBe('user');
  });

  it('ToWebview streamChunk has correct shape', () => {
    const msg: ToWebview = { type: 'streamChunk', text: 'chunk' };
    expect(msg.type).toBe('streamChunk');
  });

  it('ToWebview toolExecution has correct shape', () => {
    const msg: ToWebview = { type: 'toolExecution', tool: 'read_file', status: 'start' };
    expect(msg.type).toBe('toolExecution');
  });

  it('ToWebview error has correct shape', () => {
    const msg: ToWebview = { type: 'error', message: 'oops' };
    expect(msg.type).toBe('error');
  });

  it('ToExtension sendMessage has correct shape', () => {
    const msg: ToExtension = { type: 'sendMessage', text: 'hi' };
    expect(msg.type).toBe('sendMessage');
  });

  it('ToExtension stopAgent has correct shape', () => {
    const msg: ToExtension = { type: 'stopAgent' };
    expect(msg.type).toBe('stopAgent');
  });
});
