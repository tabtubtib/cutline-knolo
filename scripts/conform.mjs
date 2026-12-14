import { readFileSync } from 'node:fs';
import { exportSrt, parseSrt, conform } from '../src/conform.mjs';
import { ledger } from '../src/ledger.mjs';

const [srt,cuts,mode] = process.argv.slice(2);
if (!srt || !cuts || !['--draft','--ledger'].includes(mode)) {
  console.error('Usage: node scripts/conform.mjs source.srt cuts.json --draft|--ledger');
  process.exitCode = 2;
} else {
  try {
    const cues = parseSrt(readFileSync(srt,'utf8'));
    let clips;
    try { clips = JSON.parse(readFileSync(cuts,'utf8')); }
    catch { throw new Error('Cannot read the clip list as JSON'); }
    if (mode === '--draft') {
      const {rows} = conform(cues, clips);
      const held = rows.filter(row=>row.status === 'review').length;
      if (held) console.error(held + ' partial intersection(s) need manual review.');
      process.stdout.write(exportSrt(rows));
    } else {
      const pin = JSON.parse(readFileSync(new URL('../evidence/pin.json',import.meta.url),'utf8'));
      process.stdout.write(JSON.stringify(ledger(cues, clips, pin),null,2)+'\n');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
