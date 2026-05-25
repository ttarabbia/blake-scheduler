import { Nurse, DaySchedule, Schedule, OptimizerResult, OptimizerConfig, DEFAULT_CONFIG, CellStatus } from './types/schedule';

const solver = require('javascript-lp-solver');

export function optimizeSchedule(
  inputSchedule: Schedule,
  previousHolidayNurses: Nurse[] = [],
  config: OptimizerConfig = DEFAULT_CONFIG
): OptimizerResult {
  const { days } = inputSchedule;
  const nurses: Nurse[] = ['Alice', 'Bethany', 'Catherine', 'Diana', 'Elise', 'Fatima', 'Gwen'];

  const model: any = {
    optimize: 'cost',
    opType: 'min',
    constraints: {},
    variables: {},
    ints: {},
  };

  for (let d = 0; d < days.length; d++) {
    const day = days[d];

    model.constraints[`coverage_d${d}_s1`] = { equal: day.requiredShift1 ?? 1 };
    model.constraints[`coverage_d${d}_s2`] = { equal: day.requiredShift2 ?? 1 };

    for (const nurse of nurses) {
      const status = day.assignments[nurse];

      const v1 = `x_d${d}_s1_${nurse}`;
      const v2 = `x_d${d}_s2_${nurse}`;

      let canWork1 = true;
      let canWork2 = true;

      if (status === 'scheduled_shift1') {
        model.constraints[`fixed_${v1}`] = { equal: 1 };
        model.variables[v1] = { [`fixed_${v1}`]: 1, [`coverage_d${d}_s1`]: 1, cost: 0 };
        model.ints[v1] = 1;
        canWork1 = false;
      } else if (status === 'scheduled_shift2') {
        model.constraints[`fixed_${v2}`] = { equal: 1 };
        model.variables[v2] = { [`fixed_${v2}`]: 1, [`coverage_d${d}_s2`]: 1, cost: 0 };
        model.ints[v2] = 1;
        canWork2 = false;
      }

      if (status === 'sick' || status === 'vacation' || status === 'off_both_shifts') {
        model.constraints[`blocked_${v1}`] = { max: 0 };
        model.constraints[`blocked_${v2}`] = { max: 0 };
        model.variables[v1] = { [`blocked_${v1}`]: 1, cost: 0 };
        model.variables[v2] = { [`blocked_${v2}`]: 1, cost: 0 };
        model.ints[v1] = 1;
        model.ints[v2] = 1;
        canWork1 = false;
        canWork2 = false;
      } else if (status === 'off_shift1') {
        model.constraints[`blocked_${v1}`] = { max: 0 };
        model.variables[v1] = { [`blocked_${v1}`]: 1, cost: 0 };
        model.ints[v1] = 1;
        canWork1 = false;
      } else if (status === 'off_shift2') {
        model.constraints[`blocked_${v2}`] = { max: 0 };
        model.variables[v2] = { [`blocked_${v2}`]: 1, cost: 0 };
        model.ints[v2] = 1;
        canWork2 = false;
      }

      if (canWork1 && status !== 'scheduled_shift1') {
        let cost1 = 0;
        if (status === 'requested_shift1_off' || status === 'requested_both_off') {
          cost1 += config.weights.requestedOffPenalty;
        }
        if (status === 'requested_shift1') {
          cost1 += config.weights.requestedShiftBonus;
        }
        model.variables[v1] = { [`coverage_d${d}_s1`]: 1, cost: cost1 };
        model.ints[v1] = 1;
      }
      if (canWork2 && status !== 'scheduled_shift2') {
        let cost2 = 0;
        if (status === 'requested_shift2_off' || status === 'requested_both_off') {
          cost2 += config.weights.requestedOffPenalty;
        }
        if (status === 'requested_shift2') {
          cost2 += config.weights.requestedShiftBonus;
        }
        model.variables[v2] = { [`coverage_d${d}_s2`]: 1, cost: cost2 };
        model.ints[v2] = 1;
      }
    }
  }

  for (let d = 0; d < days.length; d++) {
    for (const nurse of nurses) {
      model.constraints[`noconsec_d${d}_${nurse}`] = { max: 1 };
      if (d === 0) {
        const v1 = `x_d${d}_s1_${nurse}`;
        const v2 = `x_d${d}_s2_${nurse}`;
        if (model.variables[v1]) model.variables[v1][`noconsec_d${d}_${nurse}`] = 1;
        if (model.variables[v2]) model.variables[v2][`noconsec_d${d}_${nurse}`] = 1;
      } else {
        const vPrev = `x_d${d-1}_s2_${nurse}`;
        const v1 = `x_d${d}_s1_${nurse}`;
        const v2 = `x_d${d}_s2_${nurse}`;
        if (model.variables[vPrev]) model.variables[vPrev][`noconsec_d${d}_${nurse}`] = 1;
        if (model.variables[v1]) model.variables[v1][`noconsec_d${d}_${nurse}`] = 1;
        if (model.variables[v2]) model.variables[v2][`noconsec_d${d}_${nurse}`] = 1;
      }
    }
  }

  const holidayIndices = days.map((d, i) => d.isHoliday ? i : -1).filter(i => i >= 0);

  for (const nurse of nurses) {
    for (const d of holidayIndices) {
      const v1 = `x_d${d}_s1_${nurse}`;
      const v2 = `x_d${d}_s2_${nurse}`;
      if (model.variables[v1]) {
        model.variables[v1].cost += config.weights.holidaySpreadPenalty;
      }
      if (model.variables[v2]) {
        model.variables[v2].cost += config.weights.holidaySpreadPenalty;
      }
    }
  }

  for (const nurse of previousHolidayNurses) {
    for (const d of holidayIndices) {
      const v1 = `x_d${d}_s1_${nurse}`;
      const v2 = `x_d${d}_s2_${nurse}`;
      if (model.variables[v1]) {
        model.variables[v1].cost += config.weights.lastHolidayPenalty;
      }
      if (model.variables[v2]) {
        model.variables[v2].cost += config.weights.lastHolidayPenalty;
      }
    }
  }

  for (let d = 1; d < days.length; d++) {
    for (const nurse of nurses) {
      const v1 = `x_d${d}_s1_${nurse}`;
      const v2 = `x_d${d}_s2_${nurse}`;

      if (model.variables[v1]) {
        model.variables[v1].cost += Math.abs(config.weights.clumpingBonus);
      }
      if (model.variables[v2]) {
        model.variables[v2].cost += Math.abs(config.weights.clumpingBonus);
      }
    }
  }

  // Each nurse must work at least 3 shifts per ISO week
  const weekDays = new Map<string, number[]>();
  for (let d = 0; d < days.length; d++) {
    const date = new Date(days[d].date + 'T00:00:00');
    const dayNum = date.getDay();
    date.setDate(date.getDate() + (4 - dayNum));
    const year = date.getFullYear();
    const week = Math.ceil((((date.getTime() - new Date(year, 0, 1).getTime()) / 86400000) + 1) / 7);
    const wk = `${year}-W${String(week).padStart(2, '0')}`;
    if (!weekDays.has(wk)) weekDays.set(wk, []);
    weekDays.get(wk)!.push(d);
  }
  for (const [wk, dayIndices] of weekDays) {
    for (const nurse of nurses) {
      let maxPossible = 0;
      for (const d of dayIndices) {
        const status = days[d].assignments[nurse];
        if (status === 'sick' || status === 'vacation' || status === 'off_both_shifts') continue;
        maxPossible++;
      }
      if (maxPossible < 3) continue;
      model.constraints[`weekly_${wk}_${nurse}`] = { min: 3 };
      for (const d of dayIndices) {
        for (const prefix of ['s1', 's2']) {
          const v = `x_d${d}_${prefix}_${nurse}`;
          if (model.variables[v]) {
            model.variables[v][`weekly_${wk}_${nurse}`] = 1;
          }
        }
      }
    }
  }

  const prefs = config.nurseDayPreferences;
  if (prefs) {
    for (let d = 0; d < days.length; d++) {
      const dow = new Date(days[d].date + 'T00:00:00').getDay();
      for (const nurse of nurses) {
        const preferred = prefs[nurse];
        if (!preferred || preferred.includes(dow)) continue;
        const v1 = `x_d${d}_s1_${nurse}`;
        const v2 = `x_d${d}_s2_${nurse}`;
        if (model.variables[v1]) {
          model.variables[v1].cost += config.weights.nonPreferredDayPenalty;
        }
        if (model.variables[v2]) {
          model.variables[v2].cost += config.weights.nonPreferredDayPenalty;
        }
      }
    }
  }

  const totalSlots = days.reduce((sum, d) => sum + (d.requiredShift1 ?? 1) + (d.requiredShift2 ?? 1), 0);
  const idealPerNurse = totalSlots / nurses.length;

  for (const nurse of nurses) {
    let availableDays = 0;
    let fixedDays = 0;

    for (const day of days) {
      const status = day.assignments[nurse];
      const blocked = status === 'sick' || status === 'vacation' || status === 'off_both_shifts';
      const fixed = status === 'scheduled_shift1' || status === 'scheduled_shift2';

      if (blocked) continue;
      if (fixed) { fixedDays++; continue; }

      const canWorkS1 = status === 'unassigned' || status === 'requested_shift1_off' || status === 'requested_both_off' || status === 'off_shift2' || status === 'requested_shift1' || status === 'requested_shift2';
      const canWorkS2 = status === 'unassigned' || status === 'requested_shift2_off' || status === 'requested_both_off' || status === 'off_shift1' || status === 'requested_shift1' || status === 'requested_shift2';
      if (canWorkS1 || canWorkS2) availableDays++;
    }

    const maxShifts = Math.min(fixedDays + availableDays, Math.ceil(idealPerNurse * 1.2));
    const minShifts = Math.max(fixedDays, Math.floor(idealPerNurse * 0.8));

    if (minShifts <= maxShifts) {
      model.constraints[`total_${nurse}`] = { min: minShifts, max: maxShifts };
      for (let d = 0; d < days.length; d++) {
        for (const prefix of ['s1', 's2']) {
          const v = `x_d${d}_${prefix}_${nurse}`;
          if (model.variables[v]) {
            model.variables[v][`total_${nurse}`] = 1;
          }
        }
      }
    }
  }

  try {
    const result = solver.Solve(model);

    if (!result.feasible) {
      return {
        schedule: inputSchedule,
        cost: Infinity,
        feasible: false,
        message: 'No feasible solution found. Check constraints.',
      };
    }

    const optimizedDays: DaySchedule[] = days.map((day, d) => {
      const newAssignments: Record<Nurse, CellStatus> = { ...day.assignments };

      for (const nurse of nurses) {
        const currentStatus = day.assignments[nurse];
        if (currentStatus === 'scheduled_shift1' || currentStatus === 'scheduled_shift2') {
          continue;
        }

        const v1 = `x_d${d}_s1_${nurse}`;
        const v2 = `x_d${d}_s2_${nurse}`;

        const works1 = result[v1] === 1;
        const works2 = result[v2] === 1;

        if (works1 && works2) {
          newAssignments[nurse] = 'scheduled_shift1';
        } else if (works1) {
          newAssignments[nurse] = 'scheduled_shift1';
        } else if (works2) {
          newAssignments[nurse] = 'scheduled_shift2';
        } else {
          newAssignments[nurse] = 'unassigned';
        }
      }

      return {
        ...day,
        assignments: newAssignments,
      };
    });

    return {
      schedule: { days: optimizedDays },
      cost: result.result,
      feasible: true,
    };
  } catch (error) {
    return {
      schedule: inputSchedule,
      cost: Infinity,
      feasible: false,
      message: `Optimization error: ${error}`,
    };
  }
}

export function getHolidayNurses(schedule: Schedule): Nurse[] {
  const nurseSet = new Set<Nurse>();

  for (const day of schedule.days) {
    if (day.isHoliday) {
      for (const [nurse, status] of Object.entries(day.assignments)) {
        if (status === 'scheduled_shift1' || status === 'scheduled_shift2') {
          nurseSet.add(nurse as Nurse);
        }
      }
    }
  }

  return Array.from(nurseSet);
}

export function generateEmptySchedule(startDate: Date, numDays: number): Schedule {
  const days: DaySchedule[] = [];
  const nurses: Nurse[] = ['Alice', 'Bethany', 'Catherine', 'Diana', 'Elise', 'Fatima', 'Gwen'];

  for (let i = 0; i < numDays; i++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + i);

    const dayOfWeek = date.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    const assignments: Record<Nurse, CellStatus> = {} as Record<Nurse, CellStatus>;
    for (const nurse of nurses) {
      assignments[nurse] = 'unassigned';
    }

    days.push({
      date: date.toISOString().split('T')[0],
      isHoliday: false,
      isWeekend,
      assignments,
      requiredShift1: 1,
      requiredShift2: 1,
    });
  }

  return { days };
}

export function calculateStreakCost(schedule: Schedule, idealStreak: number = 4): number {
  const nurses: Nurse[] = ['Alice', 'Bethany', 'Catherine', 'Diana', 'Elise', 'Fatima', 'Gwen'];
  let totalCost = 0;

  for (const nurse of nurses) {
    let streak = 0;
    for (const day of schedule.days) {
      const status = day.assignments[nurse];
      const worked = status === 'scheduled_shift1' || status === 'scheduled_shift2';

      if (worked) {
        streak++;
      } else {
        if (streak > 0) {
          totalCost += Math.abs(streak - idealStreak) * 10;
        }
        streak = 0;
      }
    }
    if (streak > 0) {
      totalCost += Math.abs(streak - idealStreak) * 10;
    }
  }

  return totalCost;
}
