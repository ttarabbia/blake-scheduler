export type Nurse = 'Alice' | 'Bethany' | 'Catherine' | 'Diana' | 'Elise' | 'Fatima' | 'Gwen';

export const NURSES: Nurse[] = ['Alice', 'Bethany', 'Catherine', 'Diana', 'Elise', 'Fatima', 'Gwen'];

export type ConstraintType =
  | 'sick'
  | 'vacation'
  | 'off_shift1'
  | 'off_shift2'
  | 'off_both_shifts'
  | 'requested_both_off'
  | 'requested_shift1_off'
  | 'requested_shift2_off'
  | 'requested_shift1'
  | 'requested_shift2';

export type AssignmentType = 'scheduled_shift1' | 'scheduled_shift2' | 'unassigned';

export type CellStatus = ConstraintType | AssignmentType;

export interface DaySchedule {
  date: string;
  isHoliday: boolean;
  isWeekend: boolean;
  assignments: Record<Nurse, CellStatus>;
  requiredShift1: number;
  requiredShift2: number;
}

export interface Schedule {
  days: DaySchedule[];
}

export interface OptimizerResult {
  schedule: Schedule;
  cost: number;
  feasible: boolean;
  message?: string;
}

export interface OptimizerConfig {
  weights: {
    consecutiveShiftsPenalty: number;
    holidaySpreadPenalty: number;
    lastHolidayPenalty: number;
    clumpingBonus: number;
    coveragePenalty: number;
    requestedOffPenalty: number;
    requestedShiftBonus: number;
    nonPreferredDayPenalty: number;
  };
  nurseDayPreferences?: Record<Nurse, number[]>;
}

export const DEFAULT_CONFIG: OptimizerConfig = {
  weights: {
    consecutiveShiftsPenalty: 1000,
    holidaySpreadPenalty: 100,
    lastHolidayPenalty: 50,
    clumpingBonus: -10,
    coveragePenalty: 10000,
    requestedOffPenalty: 20,
    requestedShiftBonus: -15,
    nonPreferredDayPenalty: 10,
  },
};
