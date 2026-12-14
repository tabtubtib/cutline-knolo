import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');
const code = path => read(path).replace(/^export /gm,'').replace(/^import .*;$/gm,'');
const data = {
  cues: read('demo/sample.srt'), clips:JSON.parse(read('demo/cuts.json')),
  pin:JSON.parse(read('evidence/pin.json')),
  notes:Object.fromEntries(['keep','review','drop'].map(key => [key,read('notes/'+key+'/SKILL.md')]))
};
const out = read('demo/template.html')
  .replace('/* ENGINE */', () => code('src/conform.mjs')+'\n'+code('src/ledger.mjs'))
  .replace('/* FIXTURE */', () => JSON.stringify(data).replaceAll('<','\\u003c'));
const path = fileURLToPath(new URL('../Cutline.html',import.meta.url));
if (process.argv.includes('--check')) {
  if (readFileSync(path,'utf8') !== out) throw new Error('Run npm run demo to rebuild Cutline.html.');
} else writeFileSync(path,out);
