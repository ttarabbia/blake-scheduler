import { spawnSync } from 'child_process';
import { NURSES, type Nurse, type CellStatus, type DaySchedule, type Schedule, type OptimizerConfig, DEFAULT_CONFIG } from '../src/types/schedule';
import { optimizeSchedule } from '../src/optimizer';

const SPREADSHEET_ID = '1KGiqF_fUYNQRLcSaoQVGIbHUL353TjhSmxqfbKvB4sY';
const SHEET_NAME = 'Schedule';
const HEADER_ROW = 5;
const NURSE_COL_START = 4;
const PTO_COL = 3;

type CellMeta = { original: string; colIndex: number };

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

function readConfig(): OptimizerConfig {
  const response = gws([
    'sheets', 'spreadsheets', 'values', 'get',
    '--params', JSON.stringify({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Config!A2:C10',
    }),
  ]);
  const rows = response.values ?? [];
  const weights = { ...DEFAULT_CONFIG.weights };
  for (const row of rows) {
    const key = row[0] as string;
    const val = parseFloat(row[1]);
    if (key && !isNaN(val) && key in weights) {
      (weights as any)[key] = val;
    }
  }

  const prefResponse = gws([
    'sheets', 'spreadsheets', 'values', 'get',
    '--params', JSON.stringify({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Config!E3:G10',
    }),
  ]);
  const prefRows = prefResponse.values ?? [];
  const nurseDayPreferences: Record<string, number[]> = {};
  for (const row of prefRows) {
    const name = (row[0] ?? '').trim();
    const daysStr = (row[1] ?? '').trim();
    if (name && daysStr) {
      nurseDayPreferences[name] = daysStr.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
    }
  }

  return { weights, nurseDayPreferences };
}

function readTodayDate(): string | null {
  const response = gws([
    'sheets', 'spreadsheets', 'values', 'get',
    '--params', JSON.stringify({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!B4`,
    }),
  ]);
  const rows = response.values ?? [];
  return rows[0]?.[0] ?? null;
}

function readSheetRows(): string[][] {
  const response = gws([
    'sheets', 'spreadsheets', 'values', 'get',
    '--params', JSON.stringify({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!A5:K1000`,
    }),
  ]);
  return response.values ?? [];
}

function parseSchedule(rows: string[][], today: string | null): { schedule: Schedule; cellMeta: Map<string, CellMeta[][]>; pastDateCount: number } {
  const nurseCount = NURSES.length;

  const dayMap = new Map<string, { shift1: CellMeta[]; shift2: CellMeta[]; pto1: string; pto2: string; dayName: string }>();

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const date = row[0];
    const dayName = row[1];
    const shift = parseInt(row[2], 10);
    const cells: CellMeta[] = [];
    for (let c = 0; c < nurseCount; c++) {
      cells.push({ original: row[NURSE_COL_START + c] ?? '', colIndex: NURSE_COL_START + c });
    }

    if (!dayMap.has(date)) {
      dayMap.set(date, { shift1: [], shift2: [], pto1: '1', pto2: '1', dayName });
    }
    const entry = dayMap.get(date)!;
    if (shift === 1) {
      entry.shift1 = cells;
      entry.pto1 = row[PTO_COL] ?? '1';
    } else {
      entry.shift2 = cells;
      entry.pto2 = row[PTO_COL] ?? '1';
    }
  }

  const days: DaySchedule[] = [];
  const cellMeta = new Map<string, CellMeta[][]>();
  let pastDateCount = 0;

  for (const [date, entry] of dayMap) {
    const dateObj = new Date(date + 'T00:00:00');
    const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
    const isPast = today !== null && date < today;

    if (isPast) pastDateCount++;

    const assignments = {} as Record<Nurse, CellStatus>;
    for (let ni = 0; ni < nurseCount; ni++) {
      const nurse = NURSES[ni];
      const s1 = entry.shift1[ni]?.original ?? '';
      const s2 = entry.shift2[ni]?.original ?? '';
      const su = s1.toUpperCase();
      const su2 = s2.toUpperCase();

      if (su === 'SICK' || su2 === 'SICK') {
        assignments[nurse] = 'sick';
      } else if (su === 'VAC' || su2 === 'VAC') {
        assignments[nurse] = 'vacation';
      } else if (su === 'OFF' && su2 === 'OFF') {
        assignments[nurse] = 'off_both_shifts';
      } else if (su === 'OFF') {
        assignments[nurse] = 'off_shift1';
      } else if (su2 === 'OFF') {
        assignments[nurse] = 'off_shift2';
      } else if (isPast) {
        if (s1 === '1') {
          assignments[nurse] = 'scheduled_shift1';
        } else if (s2 === '2') {
          assignments[nurse] = 'scheduled_shift2';
        } else if (su === 'PTO' && su2 === 'PTO') {
          assignments[nurse] = 'requested_both_off';
        } else if (su === 'PTO') {
          assignments[nurse] = 'requested_shift1_off';
        } else if (su2 === 'PTO') {
          assignments[nurse] = 'requested_shift2_off';
        } else if (su === 'WANT' && su2 === 'WANT') {
          assignments[nurse] = 'requested_shift1';
        } else if (su === 'WANT') {
          assignments[nurse] = 'requested_shift1';
        } else if (su2 === 'WANT') {
          assignments[nurse] = 'requested_shift2';
        } else {
          assignments[nurse] = 'unassigned';
        }
      } else {
        if (su === 'PTO' && su2 === 'PTO') {
          assignments[nurse] = 'requested_both_off';
        } else if (su === 'PTO') {
          assignments[nurse] = 'requested_shift1_off';
        } else if (su2 === 'PTO') {
          assignments[nurse] = 'requested_shift2_off';
        } else if (su === 'WANT' && su2 === 'WANT') {
          assignments[nurse] = 'requested_shift1';
        } else if (su === 'WANT') {
          assignments[nurse] = 'requested_shift1';
        } else if (su2 === 'WANT') {
          assignments[nurse] = 'requested_shift2';
        } else {
          assignments[nurse] = 'unassigned';
        }
      }
    }

    days.push({
      date,
      isHoliday: false,
      isWeekend,
      assignments,
      requiredShift1: parseInt(entry.pto1, 10) || 1,
      requiredShift2: parseInt(entry.pto2, 10) || 1,
    });

    cellMeta.set(date, [entry.shift1, entry.shift2]);
  }

  days.sort((a, b) => a.date.localeCompare(b.date));
  return { schedule: { days }, cellMeta, pastDateCount };
}

function buildWriteValues(
  result: Schedule,
  cellMeta: Map<string, CellMeta[][]>,
  today: string | null,
): { output: string[][]; skippedPast: number } {
  const nurseCount = NURSES.length;
  const output: string[][] = [];
  let skippedPast = 0;

  for (const day of result.days) {
    if (today !== null && day.date < today) {
      skippedPast++;
      continue;
    }

    const meta = cellMeta.get(day.date);
    if (!meta) continue;

    const shift1Cells = meta[0];
    const shift2Cells = meta[1];

    const row1: string[] = [];
    const row2: string[] = [];

    for (let ni = 0; ni < nurseCount; ni++) {
      const orig1 = shift1Cells[ni]?.original ?? '';
      const orig2 = shift2Cells[ni]?.original ?? '';
      const assignment = day.assignments[NURSES[ni]];
      const su1 = orig1.toUpperCase();
      const su2 = orig2.toUpperCase();

      const isHard = (s: string) => s === 'OFF' || s === 'SICK' || s === 'VAC';

      if (isHard(su1)) {
        row1.push(orig1);
      } else if (su1 === 'PTO') {
        row1.push(assignment === 'scheduled_shift1' ? '1' : 'PTO');
      } else if (su1 === 'WANT') {
        row1.push(assignment === 'scheduled_shift1' ? '1' : 'WANT');
      } else {
        row1.push(assignment === 'scheduled_shift1' ? '1' : '');
      }

      if (isHard(su2)) {
        row2.push(orig2);
      } else if (su2 === 'PTO') {
        row2.push(assignment === 'scheduled_shift2' ? '2' : 'PTO');
      } else if (su2 === 'WANT') {
        row2.push(assignment === 'scheduled_shift2' ? '2' : 'WANT');
      } else {
        row2.push(assignment === 'scheduled_shift2' ? '2' : '');
      }
    }

    output.push(row1);
    output.push(row2);
  }

  return { output, skippedPast };
}

function main() {
  const config = readConfig();
  console.log('Config:', JSON.stringify(config.weights));

  const today = readTodayDate();
  console.log('Today:', today ?? '(not set)');

  const rows = readSheetRows();
  if (rows.length < 2) {
    console.error('No data found in sheet');
    process.exit(1);
  }

  console.log(`Read ${rows.length - 1} rows`);

  const { schedule, cellMeta, pastDateCount } = parseSchedule(rows, today);
  console.log(`Parsed ${schedule.days.length} days (${pastDateCount} past, ${schedule.days.length - pastDateCount} future)`);

  const result = optimizeSchedule(schedule, [], config);
  if (!result.feasible) {
    console.error(`Optimization failed: ${result.message}`);

    // Linear scan: find first prefix of days that is infeasible
    const futureStart = pastDateCount;
    for (let i = 0; i < schedule.days.length - futureStart; i++) {
      const subDays = schedule.days.slice(0, futureStart + i + 1);
      const subResult = optimizeSchedule({ days: subDays }, [], config);
      if (!subResult.feasible) {
        const breakingIdx = futureStart + i;
        const breakingDate = schedule.days[breakingIdx].date;
        console.error(`First infeasible day: ${breakingDate} (index ${breakingIdx})`);

        const sheetRow = HEADER_ROW + 1 + breakingIdx * 2;
        gws(
          ['sheets', 'spreadsheets', 'batchUpdate',
            '--params', JSON.stringify({ spreadsheetId: SPREADSHEET_ID }),
          ],
          {
            requests: [{
              repeatCell: {
                range: {
                  sheetId: 0,
                  startRowIndex: sheetRow - 1,
                  endRowIndex: sheetRow + 1,
                  startColumnIndex: 0,
                  endColumnIndex: 11,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 1.0, green: 0.6, blue: 0.0 },
                  },
                },
                fields: 'userEnteredFormat.backgroundColor',
              },
            }],
          },
        );
        break;
      }
    }

    process.exit(1);
  }

  const counts: Record<string, number> = {};
  for (const n of NURSES) counts[n] = 0;
  for (const day of result.schedule.days) {
    for (const n of NURSES) {
      const s = day.assignments[n];
      if (s === 'scheduled_shift1' || s === 'scheduled_shift2') counts[n]++;
    }
  }
  console.log(`Optimization succeeded. Cost: ${result.cost}`);
  console.log('Assignments:', Object.entries(counts).map(([n, c]) => `${n}=${c}`).join(', '));

  const { output: writeValues, skippedPast } = buildWriteValues(result.schedule, cellMeta, today);
  const futureCount = writeValues.length;
  console.log(`Skipped ${skippedPast} past days, writing ${futureCount} future rows...`);

  if (futureCount === 0) {
    console.log('No future rows to write.');
    return;
  }

  const firstFutureRow = HEADER_ROW + 1 + pastDateCount * 2;
  const writeRange = `${SHEET_NAME}!E${firstFutureRow}:K${firstFutureRow + futureCount - 1}`;

  gws(
    [
      'sheets', 'spreadsheets', 'values', 'update',
      '--params', JSON.stringify({
        spreadsheetId: SPREADSHEET_ID,
        range: writeRange,
        valueInputOption: 'USER_ENTERED',
      }),
    ],
    { values: writeValues },
  );

  console.log('Schedule synced successfully!');
}

main();
