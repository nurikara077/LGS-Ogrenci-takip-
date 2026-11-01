export type BootstrapLoadStatus = 'IDLE' | 'LOADING' | 'READY' | 'FAILED';

export interface BootstrapStatuses {
  shared: BootstrapLoadStatus;
  scoped: BootstrapLoadStatus;
}

export type BootstrapStatusAction = {
  source: keyof BootstrapStatuses;
  status: BootstrapLoadStatus;
};

export const initialBootstrapStatuses: BootstrapStatuses = {
  shared: 'IDLE',
  scoped: 'IDLE',
};

export function bootstrapStatusReducer(
  state: BootstrapStatuses,
  action: BootstrapStatusAction,
): BootstrapStatuses {
  return {...state, [action.source]: action.status};
}

export function getVerifiedPendingCount(
  count: number,
  isSupabaseProvider: boolean,
  scopedStatus: BootstrapLoadStatus,
): number | null {
  return !isSupabaseProvider || scopedStatus === 'READY' ? count : null;
}
