import { spawnSync } from 'child_process';

const SPREADSHEET_ID = '1KGiqF_fUYNQRLcSaoQVGIbHUL353TjhSmxqfbKvB4sY';

let lastTrigger = '';

function gws(args: string[], jsonBody?: unknown): any {
  const allArgs = [...args];
  if (jsonBody !== undefined) {
    allArgs.push('--json', JSON.stringify(jsonBody));
  }
  const result = spawnSync('gws', allArgs, { encoding: 'utf-8' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`gws exited ${result.status}: ${result.stderr}`);
  }
  const out = result.stdout.trim();
  const jsonStart = out.indexOf('{');
  return JSON.parse(jsonStart >= 0 ? out.slice(jsonStart) : out);
}

function poll() {
  try {
    const res = gws([
      'sheets', 'spreadsheets', 'values', 'get',
      '--params', JSON.stringify({
        spreadsheetId: SPREADSHEET_ID,
        range: 'Config!B10',
        valueRenderOption: 'FORMATTED_VALUE',
      }),
    ]);
    const current = (res.values?.[0]?.[0] ?? '') as string;
    if (current && current !== lastTrigger) {
      lastTrigger = current;
      console.log(`\nTrigger changed at ${current}. Running sync...`);
      const sync = spawnSync('bun', ['run', 'scripts/sync-schedule.ts'], {
        encoding: 'utf-8',
        stdio: 'inherit',
      });
      if (sync.status === 0) {
        console.log('Sync completed successfully.');
      } else {
        console.error(`Sync exited with code ${sync.status}`);
      }
    }
  } catch (e: any) {
    // swallow gws errors on poll — sheet might not be ready
  }
}

console.log('Watching Config!B10 for changes (polling every 3s). Press Ctrl+C to stop.');
poll();
setInterval(poll, 3000);

process.on('SIGINT', () => {
  console.log('\nStopped.');
  process.exit(0);
});
