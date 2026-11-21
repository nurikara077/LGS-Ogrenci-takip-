import {useEffect, useState} from 'react';

type ExamResultsFeatureStatus = {
  enabled: boolean | null;
  loading: boolean;
};

let cachedEnabled: boolean | null = null;
let inFlight: Promise<boolean> | null = null;

async function fetchExamResultsFeatureStatus(): Promise<boolean> {
  if (cachedEnabled !== null) return cachedEnabled;
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const response = await fetch('/api/exam-results?action=status', {
        credentials: 'same-origin',
      });
      const payload = await response.json() as {
        success?: boolean;
        data?: {enabled?: boolean};
      };
      const enabled = response.ok && payload.success === true && payload.data?.enabled === true;
      cachedEnabled = enabled;
      return enabled;
    } catch {
      return false;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export function useExamResultsFeatureStatus(): ExamResultsFeatureStatus {
  const [enabled, setEnabled] = useState<boolean | null>(cachedEnabled);

  useEffect(() => {
    let cancelled = false;
    void fetchExamResultsFeatureStatus().then((value) => {
      if (!cancelled) setEnabled(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return {enabled, loading: enabled === null};
}
