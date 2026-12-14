import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const tools = Object.fromEntries(['mcp','box','cli'].map(name => [
  name, join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', '@knolo', name, 'bin',
    name === 'cli' ? 'knolo.mjs' : 'knolo-' + name + '.mjs')
]));

// A single request is in flight. Ignore notifications while waiting for its ID.
export async function readRules({ config, env, cwd, queries, root }) {
  const server = spawn(process.execPath, [tools.mcp, '--config', config],
    { cwd, env, stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  const lines = createInterface({ input: server.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
  const stop = setTimeout(() => server.kill(), 30000);
  const send = (body) => server.stdin.write(JSON.stringify({ jsonrpc:'2.0', ...body }) + '\n');
  let next = 0;
  async function request(method, params) {
    const id = ++next;
    send({ method, id, params });
    for (;;) {
      const {value, done} = await lines.next();
      if (done) throw new Error('MCP stopped before ' + method);
      const msg = JSON.parse(value);
      if (msg.id !== id) continue;
      if (msg.error || msg.result.isError) throw new Error(JSON.stringify(msg.error ?? msg.result.content));
      return msg.result;
    }
  }
  const call = async (name, args) => (await request('tools/call', {name, arguments:args})).structuredContent;
  try {
    await request('initialize', { protocolVersion:'2025-11-25', capabilities:{},
      clientInfo:{ name:'cutline', version:'1.0.0' } });
    send({ method:'notifications/initialized' });
    const results = {};
    for (const [key, query] of Object.entries(queries)) {
      const found = await call('knolo_search', { query, imageIds:['skills'], limit:1 });
      const [hit] = found.hits;
      assert.equal(hit?.imageId, 'skills', key);
      assert.equal(hit.stateRoot, root);
      const item = await call('knolo_get', {
        imageId:hit.imageId, objectId:hit.objectId, stateRoot:hit.stateRoot
      });
      assert.match(found.receipts[0].receiptId, /^qr_[a-f0-9]+$/);
      results[key] = { text:item.content, id:found.receipts[0].receiptId, objectId:hit.objectId };
    }
    return results;
  } finally {
    clearTimeout(stop);
    server.stdin.end();
    server.kill();
  }
}
