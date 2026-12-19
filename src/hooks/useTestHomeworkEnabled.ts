import {useEffect, useState} from 'react';
import {testHomeworkRequest} from '../repositories/supabase/TestHomeworkRepository';

const disabled = {enabled: false, legacySubmit: false};

export function useTestHomeworkCapability(active: boolean) {
  const [capability, setCapability] = useState(disabled);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    void testHomeworkRequest<{enabled: boolean; legacySubmit?: boolean}>('status', {}, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setCapability({enabled: value.enabled === true, legacySubmit: value.legacySubmit === true});
      })
      .catch(() => { if (!controller.signal.aborted) setCapability(disabled); });
    return () => controller.abort();
  }, [active]);
  return active ? capability : disabled;
}

export function useTestHomeworkEnabled(active: boolean): boolean {
  return useTestHomeworkCapability(active).enabled;
}
