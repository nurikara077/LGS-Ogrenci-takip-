import {useApp} from '../context/AppContext';

type ExamResultsFeatureStatus = {
  enabled: boolean | null;
  loading: boolean;
};

export function useExamResultsFeatureStatus(): ExamResultsFeatureStatus {
  const {examResultsEnabled: enabled} = useApp();
  return {enabled, loading: enabled === null};
}
