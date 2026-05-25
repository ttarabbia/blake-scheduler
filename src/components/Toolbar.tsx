import { useRef } from 'react';

interface Props {
  startDate: string;
  numDays: number;
  onStartDateChange: (date: string) => void;
  onNumDaysChange: (days: number) => void;
  onGenerate: () => void;
  onOptimize: () => void;
  onExport: () => void;
  onImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isOptimizing: boolean;
  canOptimize: boolean;
  lastCost: number | null;
}

function Toolbar({
  startDate,
  numDays,
  onStartDateChange,
  onNumDaysChange,
  onGenerate,
  onOptimize,
  onExport,
  onImport,
  isOptimizing,
  canOptimize,
  lastCost,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div style={{ marginBottom: '20px', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
      <div>
        <label style={{ marginRight: '5px' }}>Start Date:</label>
        <input
          type="date"
          value={startDate}
          onChange={(e) => onStartDateChange(e.target.value)}
          style={inputStyle}
        />
      </div>
      
      <div>
        <label style={{ marginRight: '5px' }}>Days:</label>
        <input
          type="number"
          value={numDays}
          onChange={(e) => onNumDaysChange(parseInt(e.target.value) || 28)}
          min={1}
          max={365}
          style={{ ...inputStyle, width: '60px' }}
        />
      </div>
      
      <button onClick={onGenerate} style={buttonStyle}>
        Generate
      </button>
      
      <button 
        onClick={onOptimize} 
        disabled={!canOptimize || isOptimizing}
        style={{ ...buttonStyle, background: isOptimizing ? '#ccc' : '#4caf50' }}
      >
        {isOptimizing ? 'Optimizing...' : 'Reoptimize'}
      </button>
      
      <button onClick={onExport} style={buttonStyle}>
        Export JSON
      </button>
      
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={onImport}
        style={{ display: 'none' }}
      />
      <button onClick={() => fileInputRef.current?.click()} style={buttonStyle}>
        Import JSON
      </button>
      
      {lastCost !== null && (
        <span style={{ marginLeft: '10px', color: '#666' }}>
          Cost: {lastCost.toFixed(2)}
        </span>
      )}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  padding: '6px 10px',
  border: '1px solid #ccc',
  borderRadius: '4px',
};

const buttonStyle: React.CSSProperties = {
  padding: '8px 16px',
  background: '#2196f3',
  color: 'white',
  border: 'none',
  borderRadius: '4px',
  cursor: 'pointer',
};

export default Toolbar;
