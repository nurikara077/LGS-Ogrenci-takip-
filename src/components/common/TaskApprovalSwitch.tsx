import React, {useRef, useState} from 'react';

export interface TaskApprovalResult {
  success: boolean;
  error?: string;
}

export async function executeTaskApprovalRequest(
  inFlight: {current: boolean},
  onChange: (approved: boolean) => Promise<TaskApprovalResult>,
  approved: boolean,
): Promise<TaskApprovalResult | null> {
  if (inFlight.current) return null;
  inFlight.current = true;
  try {
    return await onChange(approved);
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Onay durumu kaydedilemedi.',
    };
  } finally {
    inFlight.current = false;
  }
}

interface TaskApprovalSwitchProps {
  taskLabel: string;
  isCompleted: boolean;
  allowDirect?: boolean;
  isApproved: boolean;
  onChange: (approved: boolean) => Promise<TaskApprovalResult>;
}

export const TaskApprovalSwitch: React.FC<TaskApprovalSwitchProps> = ({
  taskLabel,
  isCompleted,
  allowDirect = false,
  isApproved,
  onChange,
}) => {
  const inFlight = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const disabled = (!isCompleted && !allowDirect) || isSaving;

  const handleChange = async () => {
    if (disabled || inFlight.current) return;
    setIsSaving(true);
    setError('');
    const result = await executeTaskApprovalRequest(inFlight, onChange, !isApproved);
    setIsSaving(false);
    if (result && !result.success) setError(result.error || 'Onay durumu kaydedilemedi.');
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        role="switch"
        aria-label={`Onay Şalteri: ${taskLabel}`}
        aria-checked={isApproved}
        aria-busy={isSaving}
        title={!isCompleted && !allowDirect ? 'Öğrenci ödevi tamamladığında etkinleşir.' : undefined}
        disabled={disabled}
        onClick={() => void handleChange()}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:border-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="whitespace-nowrap">{allowDirect && !isCompleted ? 'Yaptı olarak onayla' : 'Onay Şalteri'}</span>
        <span
          aria-hidden="true"
          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
            isApproved ? 'bg-emerald-500' : 'bg-slate-300'
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
              isApproved ? 'translate-x-4' : 'translate-x-0.5'
            }`}
          />
        </span>
        <span className={isApproved ? 'text-emerald-700' : 'text-slate-600'}>
          {isSaving ? 'Kaydediliyor…' : isApproved ? 'Onaylandı' : allowDirect && !isCompleted ? '' : 'Onaylanmadı'}
        </span>
      </button>
      {!isCompleted && !allowDirect && (
        <span className="text-[11px] text-slate-500">Öğrenci tamamladığında etkinleşir.</span>
      )}
      {error && <span role="alert" className="max-w-56 text-[11px] font-medium text-rose-700">{error}</span>}
    </div>
  );
};
