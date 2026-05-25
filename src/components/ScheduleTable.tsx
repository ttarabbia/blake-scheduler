import { Schedule, Nurse, CellStatus, NURSES } from '../types/global';

interface Props {
  schedule: Schedule;
  statusOptions: { value: CellStatus; label: string }[];
  onToggleHoliday: (dayIndex: number) => void;
  onToggleWeekend: (dayIndex: number) => void;
  onAssignmentChange: (dayIndex: number, nurse: Nurse, status: CellStatus) => void;
}

function getStatusColor(status: CellStatus): string {
  switch (status) {
    case 'scheduled_shift1': return '#c8e6c9';
    case 'scheduled_shift2': return '#a5d6a7';
    case 'sick': return '#ffcdd2';
    case 'vacation': return '#e1bee7';
    case 'off_both_shifts': return '#ffecb3';
    case 'requested_both_off': return '#fff9c4';
    case 'requested_shift1_off': return '#f0f4c3';
    case 'requested_shift2_off': return '#f0f4c3';
    case 'requested_shift1': return '#c8e6ff';
    case 'requested_shift2': return '#b3d9ff';
    case 'off_shift1': return '#ffe0b2';
    case 'off_shift2': return '#ffe0b2';
    case 'unassigned': return '#f5f5f5';
    default: return '#ffffff';
  }
}

function ScheduleTable({ schedule, statusOptions, onToggleHoliday, onToggleWeekend, onAssignmentChange }: Props) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', fontSize: '12px', width: '100%' }}>
        <thead>
          <tr>
            <th style={thStyle}>Date</th>
            <th style={thStyle}>Holiday</th>
            <th style={thStyle}>Weekend</th>
            {NURSES.map(nurse => (
              <th key={nurse} style={thStyle}>{nurse}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {schedule.days.map((day, dayIndex) => (
            <tr key={day.date} style={{ background: day.isHoliday ? '#fff3e0' : day.isWeekend ? '#e3f2fd' : '#fff' }}>
              <td style={tdStyle}>{day.date}</td>
              <td style={tdStyle}>
                <input
                  type="checkbox"
                  checked={day.isHoliday}
                  onChange={() => onToggleHoliday(dayIndex)}
                />
              </td>
              <td style={tdStyle}>
                <input
                  type="checkbox"
                  checked={day.isWeekend}
                  onChange={() => onToggleWeekend(dayIndex)}
                />
              </td>
              {NURSES.map(nurse => (
                <td key={nurse} style={{ ...tdStyle, background: getStatusColor(day.assignments[nurse]) }}>
                  <select
                    value={day.assignments[nurse]}
                    onChange={(e) => onAssignmentChange(dayIndex, nurse, e.target.value as CellStatus)}
                    style={{ 
                      width: '100%', 
                      border: 'none', 
                      background: 'transparent',
                      fontSize: '10px',
                      padding: '2px',
                      cursor: 'pointer'
                    }}
                  >
                    {statusOptions.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  border: '1px solid #ccc',
  padding: '8px',
  background: '#f0f0f0',
  fontWeight: 'bold',
  position: 'sticky',
  top: 0,
  zIndex: 1,
};

const tdStyle: React.CSSProperties = {
  border: '1px solid #ccc',
  padding: '4px',
  textAlign: 'center',
  minWidth: '80px',
};

export default ScheduleTable;
