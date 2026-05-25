import { useState, useEffect, useCallback } from 'react';
import { Schedule, Nurse, CellStatus } from './types/global';
import { generateEmptySchedule, optimizeSchedule } from './optimizer';
import ScheduleTable from './components/ScheduleTable';
import Toolbar from './components/Toolbar';

const STATUS_OPTIONS: { value: CellStatus; label: string }[] = [
  { value: 'unassigned', label: 'Unassigned' },
  { value: 'scheduled_shift1', label: 'Shift 1 (12h AM)' },
  { value: 'scheduled_shift2', label: 'Shift 2 (12h PM)' },
  { value: 'sick', label: 'Sick' },
  { value: 'vacation', label: 'Vacation' },
  { value: 'off_both_shifts', label: 'Off Both Shifts' },
  { value: 'requested_both_off', label: 'Requested Both Off' },
  { value: 'requested_shift1_off', label: 'Requested Shift 1 Off' },
  { value: 'requested_shift2_off', label: 'Requested Shift 2 Off' },
  { value: 'off_shift1', label: 'Off Shift 1' },
  { value: 'off_shift2', label: 'Off Shift 2' },
  { value: 'requested_shift1', label: 'Wants Shift 1' },
  { value: 'requested_shift2', label: 'Wants Shift 2' },
];

function App() {
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [startDate, setStartDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [numDays, setNumDays] = useState(28);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [lastCost, setLastCost] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = useCallback(async () => {
    try {
      const newSchedule = generateEmptySchedule(new Date(startDate), numDays);
      setSchedule(newSchedule);
      setLastCost(null);
      setError(null);
    } catch (e) {
      setError(`Failed to generate schedule: ${e}`);
    }
  }, [startDate, numDays]);

  const handleOptimize = useCallback(async () => {
    if (!schedule) return;
    
    setIsOptimizing(true);
    setError(null);
    
    try {
      const result = optimizeSchedule(schedule);
      
      if (result.feasible) {
        setSchedule(result.schedule);
        setLastCost(result.cost);
      } else {
        setError(result.message || 'Optimization failed');
      }
    } catch (e) {
      setError(`Optimization error: ${e}`);
    } finally {
      setIsOptimizing(false);
    }
  }, [schedule]);

  const handleToggleHoliday = useCallback(async (dayIndex: number) => {
    if (!schedule) return;
    
    const updated = { ...schedule };
    updated.days = [...updated.days];
    updated.days[dayIndex] = { ...updated.days[dayIndex], isHoliday: !updated.days[dayIndex].isHoliday };
    setSchedule(updated);
  }, [schedule]);

  const handleToggleWeekend = useCallback(async (dayIndex: number) => {
    if (!schedule) return;
    
    const updated = { ...schedule };
    updated.days = [...updated.days];
    updated.days[dayIndex] = { ...updated.days[dayIndex], isWeekend: !updated.days[dayIndex].isWeekend };
    setSchedule(updated);
  }, [schedule]);

  const handleAssignmentChange = useCallback(async (dayIndex: number, nurse: Nurse, status: CellStatus) => {
    if (!schedule) return;
    const updated = { ...schedule };
    updated.days = [...updated.days];
    updated.days[dayIndex] = { ...updated.days[dayIndex], assignments: { ...updated.days[dayIndex].assignments, [nurse]: status } };
    setSchedule(updated);
  }, [schedule]);

  const handleExport = useCallback(async () => {
    if (!schedule) return;
    const blob = new Blob([JSON.stringify(schedule, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `schedule-${startDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [startDate, schedule]);

  const handleImport = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const text = await file.text();
    const data = JSON.parse(text) as Schedule;
    setSchedule(data);
    setError(null);
  }, []);

  useEffect(() => {
    handleGenerate();
  }, []);

  return (
    <div style={{ padding: '20px', fontFamily: 'system-ui, sans-serif' }}>
      <h1>Nurse Schedule Optimizer</h1>
      
      <Toolbar
        startDate={startDate}
        numDays={numDays}
        onStartDateChange={setStartDate}
        onNumDaysChange={setNumDays}
        onGenerate={handleGenerate}
        onOptimize={handleOptimize}
        onExport={handleExport}
        onImport={handleImport}
        isOptimizing={isOptimizing}
        canOptimize={!!schedule}
        lastCost={lastCost}
      />
      
      {error && (
        <div style={{ padding: '10px', background: '#fee', border: '1px solid #f00', marginBottom: '10px', borderRadius: '4px' }}>
          {error}
        </div>
      )}
      
      {schedule && (
        <ScheduleTable
          schedule={schedule}
          statusOptions={STATUS_OPTIONS}
          onToggleHoliday={handleToggleHoliday}
          onToggleWeekend={handleToggleWeekend}
          onAssignmentChange={handleAssignmentChange}
        />
      )}
    </div>
  );
}

export default App;
