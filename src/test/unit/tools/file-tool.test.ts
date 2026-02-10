import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { readFileTool, writeFileTool, editFileTool } from '../../../tools/file-tool';
import { ToolContext } from '../../../tools/types';

describe('File Tools', () => {
  let tmpDir: string;
  let ctx: ToolContext;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsi-test-'));
    ctx = { workspaceRoot: tmpDir };
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('readFileTool', () => {
    it('reads a file', async () => {
      fs.writeFileSync(path.join(tmpDir, 'test.txt'), 'hello');
      const result = await readFileTool.execute({ path: 'test.txt' }, ctx);
      expect(result.output).toBe('hello');
    });

    it('reads line range', async () => {
      fs.writeFileSync(path.join(tmpDir, 'lines.txt'), 'a\nb\nc\nd');
      const result = await readFileTool.execute({ path: 'lines.txt', startLine: 2, endLine: 3 }, ctx);
      expect(result.output).toBe('b\nc');
    });

    it('returns error for missing file', async () => {
      const result = await readFileTool.execute({ path: 'nope.txt' }, ctx);
      expect(result.error).toBeTruthy();
    });

    it('blocks path traversal', async () => {
      await expect(readFileTool.execute({ path: '../../../etc/passwd' }, ctx)).rejects.toThrow('traversal');
    });
  });

  describe('writeFileTool', () => {
    it('writes a new file', async () => {
      const result = await writeFileTool.execute({ path: 'new.txt', content: 'data' }, ctx);
      expect(result.output).toContain('written');
      expect(fs.readFileSync(path.join(tmpDir, 'new.txt'), 'utf-8')).toBe('data');
    });

    it('creates directories', async () => {
      await writeFileTool.execute({ path: 'sub/dir/file.txt', content: 'deep' }, ctx);
      expect(fs.readFileSync(path.join(tmpDir, 'sub/dir/file.txt'), 'utf-8')).toBe('deep');
    });

    it('appends to file', async () => {
      fs.writeFileSync(path.join(tmpDir, 'app.txt'), 'a');
      await writeFileTool.execute({ path: 'app.txt', content: 'b', append: 'true' }, ctx);
      expect(fs.readFileSync(path.join(tmpDir, 'app.txt'), 'utf-8')).toBe('ab');
    });
  });

  describe('editFileTool', () => {
    it('replaces text in file', async () => {
      fs.writeFileSync(path.join(tmpDir, 'edit.txt'), 'hello world');
      const result = await editFileTool.execute({ path: 'edit.txt', oldText: 'world', newText: 'there' }, ctx);
      expect(result.output).toContain('edited');
      expect(fs.readFileSync(path.join(tmpDir, 'edit.txt'), 'utf-8')).toBe('hello there');
    });

    it('returns error when text not found', async () => {
      fs.writeFileSync(path.join(tmpDir, 'edit.txt'), 'hello');
      const result = await editFileTool.execute({ path: 'edit.txt', oldText: 'nope', newText: 'x' }, ctx);
      expect(result.error).toContain('not found');
    });
  });
});
