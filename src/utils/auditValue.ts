export function auditValue(value: unknown): string {
  if (value == null || value === '') return '(boş)';
  if (typeof value !== 'object') return String(value);
  if (Array.isArray(value)) return value.map(auditValue).join(', ') || '(boş)';
  return Object.entries(value).map(([key, item]) =>
    (key === 'verificationStatus' ? 'Onay durumu' : key) + ': ' + auditValue(item)
  ).join(', ') || '(boş)';
}
