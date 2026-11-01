import React, {useReducer, useState} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {
  bootstrapStatusReducer,
  getVerifiedPendingCount,
  initialBootstrapStatuses,
  type BootstrapStatusAction,
  type BootstrapStatuses,
} from '../context/bootstrapStatus';

const completionOrders: Array<{
  name: string;
  actions: BootstrapStatusAction[];
  expectedCount: number | null;
}> = [
  {
    name: 'snapshot succeeds before scoped snapshot succeeds',
    actions: [
      {source: 'shared', status: 'READY'},
      {source: 'scoped', status: 'READY'},
    ],
    expectedCount: 2,
  },
  {
    name: 'scoped snapshot succeeds before snapshot succeeds',
    actions: [
      {source: 'scoped', status: 'READY'},
      {source: 'shared', status: 'READY'},
    ],
    expectedCount: 2,
  },
  {
    name: 'snapshot succeeds before scoped snapshot fails',
    actions: [
      {source: 'shared', status: 'READY'},
      {source: 'scoped', status: 'FAILED'},
    ],
    expectedCount: null,
  },
  {
    name: 'scoped snapshot fails before snapshot succeeds',
    actions: [
      {source: 'scoped', status: 'FAILED'},
      {source: 'shared', status: 'READY'},
    ],
    expectedCount: null,
  },
  {
    name: 'snapshot fails before scoped snapshot succeeds',
    actions: [
      {source: 'shared', status: 'FAILED'},
      {source: 'scoped', status: 'READY'},
    ],
    expectedCount: 2,
  },
  {
    name: 'scoped snapshot succeeds before snapshot fails',
    actions: [
      {source: 'scoped', status: 'READY'},
      {source: 'shared', status: 'FAILED'},
    ],
    expectedCount: 2,
  },
];

function renderCounterAfter(actions: BootstrapStatusAction[]) {
  let pendingCount: number | null = null;
  let finalStatuses: BootstrapStatuses | undefined;

  function StatusHarness() {
    const [statuses, dispatch] = useReducer(bootstrapStatusReducer, initialBootstrapStatuses);
    const [nextAction, setNextAction] = useState(0);

    if (nextAction < actions.length) {
      dispatch(actions[nextAction]);
      setNextAction(nextAction + 1);
    }

    finalStatuses = statuses;
    pendingCount = getVerifiedPendingCount(2, true, statuses.scoped);
    return <output>{pendingCount ?? 'unverified'}</output>;
  }

  const markup = renderToStaticMarkup(<StatusHarness />);
  return {markup, pendingCount, finalStatuses};
}

describe('öğretmen kontrol bekleyen sayacı bootstrap yarışı', () => {
  it.each(completionOrders)('$name', ({actions, expectedCount}) => {
    const result = renderCounterAfter(actions);

    expect(result.pendingCount).toBe(expectedCount);
    expect(result.markup).toContain(expectedCount === null ? 'unverified' : String(expectedCount));
    expect(result.finalStatuses?.shared).toBe(actions.find((action) => action.source === 'shared')?.status);
    expect(result.finalStatuses?.scoped).toBe(actions.find((action) => action.source === 'scoped')?.status);
  });
});
