import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readRules, tools } from './mount.mjs';
import { bindRule } from '../src/ledger.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const queries = {keep:'intact caption', review:'clipped speech', drop:'absent dialogue'};
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2)+'\n', {flag:'wx'});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const mode = process.argv[2];
assert.ok(['verify','replay','generate'].includes(mode));
const tmp = mkdtempSync(join(project, '.scratch-'));
const env = { HOME:tmp, USERPROFILE:tmp, TMP:tmp, TEMP:tmp, TMPDIR:tmp,
  ...(process.platform === 'win32' ? {SystemRoot:process.env.SystemRoot} : {}) };
const options = {cwd:tmp, env, windowsHide:true, timeout:30000, encoding:'utf8', stdio:['ignore','pipe','pipe']};
function run(tool, ...args) {
  try { return execFileSync(process.execPath, [tools[tool], ...args], options); }
  catch (error) { throw new Error(tool + ' ' + args[0] + ' failed: ' + (error.stderr || error.message)); }
}
const cli = (...args) => run('cli',...args);
const box = (...args) => run('box',...args);
const note = key => join(project,'notes',key,'SKILL.md');
const evidence = join(project,'evidence');
const filename = (dir, key) => join(dir, key+'.receipt.json');

async function build(dest) {
  const config = join(tmp, 'box.json');
  const skills = join(tmp, 'skills');
  const empty = join(tmp, 'empty');
  const output = join(tmp, 'export');
  mkdirSync(empty);
  mkdirSync(output);
  // Only these three files may enter a public image. No access to a real home.
  for (const key of Object.keys(queries)) {
    mkdirSync(join(skills,key), {recursive:true});
    copyFileSync(note(key), join(skills,key,'SKILL.md'));
  }
  box('init','--config',config,'--skills',skills,'--managed-skills',empty,'--agent','cutline');
  box('build','--config',config);
  box('export','--config',config,'--out',output,'--license','Apache-2.0');
  const image = join(dest, 'cutline.v5');
  const policy = join(dest, 'policy.json');
  copyFileSync(join(output,'skills.v5'),image);
  copyFileSync(join(tmp,'.knolo','box','policy.json'),policy);
  const {sha256,stateRoot} = read(join(tmp,'.knolo','box','pins.json')).scopes.skills;
  assert.equal(sha(readFileSync(image)),sha256);
  const mount = join(tmp,'mount.json');
  const audit = join(tmp,'audit');
  mkdirSync(audit);
  cli('mount','add','sha256:'+sha256,'--path',image,'--policy',policy,
    '--config',mount,'--id','skills','--agent','receiver','--audit-dir',audit);
  const rules = await readRules({ config:mount, env, cwd:tmp, queries, root:stateRoot });
  const index = {sha256,stateRoot,rules:{}};
  for (const [key,rule] of Object.entries(rules)) {
    const source = readFileSync(note(key),'utf8').trim();
    assert.ok(rule.text.includes(source), 'Different source retrieved for '+key+' '+rule.text.slice(0,100));
    const out = filename(dest,key);
    cli('receipt','export',rule.id,'--config',mount,'--redact','--out',out);
    index.rules[key] = { query:queries[key], objectId:rule.objectId, receiptId:rule.id,
      noteSha256:sha(source), bundleSha256:sha(readFileSync(out)) };
    for (const op of ['verify','cite']) {
      const result = JSON.parse(cli('receipt',op,out,'--pack',image));
      write(join(dest,key+'.'+op+'.json'),result);
    }
  }
  write(join(dest,'pin.json'),index);
  console.log('Built and mounted. Verified three redacted queries.', sha256, stateRoot);
}

function verify(dir) {
  const pin = read(join(dir,'pin.json'));
  const image = join(dir,'cutline.v5');
  const bytes = readFileSync(image);
  assert.equal(sha(bytes),pin.sha256);
  cli('verify',image);
  for (const [key,query] of Object.entries(queries)) {
    const file = filename(dir,key);
    const entry = pin.rules[key];
    const bundle = read(file);
    assert.equal(sha(readFileSync(file)),entry.bundleSha256);
    assert.equal(sha(readFileSync(note(key),'utf8').trim()),entry.noteSha256);
    assert.equal(entry.query,query);
    assert.deepEqual(bundle.policy,read(join(dir,'policy.json')));
    const check = JSON.parse(cli('receipt','verify',file,'--pack',image));
    assert.equal(check.ok,true);
    assert.equal(check.integrity,'record-and-replay');
    assert.equal(check.decision,'allow');
    assert.equal(check.redactedCaller,true);
    assert.equal(check.receiptId,entry.receiptId);
    assert.deepEqual(check,read(join(dir,key+'.verify.json')));
    bindRule(key,pin,entry,bundle);
    const citation = JSON.parse(cli('receipt','cite',file,'--pack',image));
    assert.deepEqual(citation,read(join(dir,key+'.cite.json')));
    assert.equal(citation.bundleSha256,'sha256-'+entry.bundleSha256);
    assert.deepEqual(citation.pack,{byteSha256:pin.sha256,stateRoot:pin.stateRoot});
    console.log(key,check.receiptId,check.integrity,check.decision,citation.bundleSha256);
  }
  const damaged = join(tmp,'changed.v5');
  bytes[bytes.length-1] ^= 1;
  writeFileSync(damaged,bytes);
  for (const op of ['verify','cite']) {
    assert.throws(() => cli('receipt',op,filename(dir,'keep'),'--pack',damaged), /failed/);
  }
  console.log('Changed image rejected for both verify and cite.');
  return pin;
}

try {
  if (mode === 'generate') await build(evidence);
  const original = verify(evidence);
  if (mode === 'replay') {
    const out = join(tmp,'fresh');
    mkdirSync(out);
    await build(out);
    const fresh = read(join(out,'pin.json'));
    assert.equal(fresh.sha256, original.sha256, 'Rebuild differs from pinned image');
    assert.equal(fresh.stateRoot, original.stateRoot);
    for (const key of Object.keys(queries)) {
      assert.equal(fresh.rules[key].objectId,original.rules[key].objectId);
      bindRule(key,fresh,fresh.rules[key],read(filename(out,key)));
    }
    console.log('Rebuilt image, state root and all three hits agree with the shipped pack.');
  }
} finally {
  rmSync(tmp, {recursive:true, force:true});
}
