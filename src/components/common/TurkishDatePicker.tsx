import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { formatDateInputTR, getLocalToday, TURKISH_MONTHS } from '../../utils/dateUtils';

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

function parseDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year || new Date().getFullYear(), (month || 1) - 1, day || 1);
}

function toDateValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

interface TurkishDatePickerProps {
  value: string;
  min?: string;
  onChange: (value: string) => void;
  label: string;
}

export const TurkishDatePicker: React.FC<TurkishDatePickerProps> = ({ value, min, onChange, label }) => {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => parseDate(value || getLocalToday()));

  useEffect(() => {
    if (value) setMonth(parseDate(value));
  }, [value]);

  const days = useMemo(() => {
    const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (firstDay.getDay() + 6) % 7;
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(offset).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)];
  }, [month]);

  const selectDate = (day: number) => {
    const selected = toDateValue(new Date(month.getFullYear(), month.getMonth(), day));
    if (!min || selected >= min) {
      onChange(selected);
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm text-left focus:ring-2 focus:ring-blue-500 focus:outline-none flex items-center justify-between"
        aria-label={label}
      >
        <span>{formatDateInputTR(value)}</span>
        <CalendarDays className="w-4 h-4 text-slate-400" />
      </button>
      {open && (
        <div className="absolute z-20 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Önceki ay">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-semibold text-sm">{TURKISH_MONTHS[month.getMonth()]} {month.getFullYear()}</span>
            <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Sonraki ay">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-500 mb-1">
            {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((day, index) => {
              if (!day) return <span key={`empty-${index}`} />;
              const dateValue = toDateValue(new Date(month.getFullYear(), month.getMonth(), day));
              const disabled = Boolean(min && dateValue < min);
              return (
                <button
                  type="button"
                  key={dateValue}
                  disabled={disabled}
                  onClick={() => selectDate(day)}
                  className={`rounded-lg py-1.5 text-xs ${dateValue === value ? 'bg-blue-600 text-white' : 'hover:bg-blue-50'} ${disabled ? 'text-slate-300 cursor-not-allowed' : 'text-slate-700'}`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex justify-between border-t border-slate-100 pt-2 text-xs">
            <button type="button" className="text-slate-500 hover:text-slate-800" onClick={() => { onChange(''); setOpen(false); }}>Temizle</button>
            <button type="button" className="font-semibold text-blue-600 hover:text-blue-800" onClick={() => { onChange(getLocalToday()); setOpen(false); }}>Bugün</button>
          </div>
        </div>
      )}
    </div>
  );
};
