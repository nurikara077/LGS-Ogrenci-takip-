import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const appState = vi.hoisted(() => ({examResultsEnabled: null as boolean | null}));
const fetchMock = vi.hoisted(() => vi.fn());

vi.mock('../context/AppContext', () => ({
  useApp: () => ({examResultsEnabled: appState.examResultsEnabled}),
}));

import {useExamResultsFeatureStatus} from '../hooks/useExamResultsFeatureStatus';

function FeatureStatusProbe() {
  const {enabled, loading} = useExamResultsFeatureStatus();
  return <span>{`${enabled}:${loading}`}</span>;
}

describe('exam results feature status', () => {
  beforeEach(() => {
    appState.examResultsEnabled = null;
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('uses the verified session flag immediately without making a feature-status request', () => {
    appState.examResultsEnabled = true;

    expect(renderToStaticMarkup(<FeatureStatusProbe />)).toBe('<span>true:false</span>');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('remains fail-closed when the authenticated response has no flag', () => {
    expect(renderToStaticMarkup(<FeatureStatusProbe />)).toBe('<span>null:true</span>');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
