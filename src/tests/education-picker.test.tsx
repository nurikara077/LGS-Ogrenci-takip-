import {it, expect, vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {TestHomeworkPicker} from '../components/common/TestHomeworkPicker';
import type {ResourceTest} from '../types';

vi.mock('../hooks/useEducationLevelPortal', () => ({educationLevelPortalEnabled:true}));

it('renders the pilot topic controls with their class completion status', () => {
  const row = {id:'test', resourceTopicId:'topic', topicName:'Enerji', questionCount:8} as ResourceTest;
  const html = renderToStaticMarkup(<TestHomeworkPicker
    catalog={{resourceId:'book',classId:'class',rows:[row],closedTopics:['topic']}}
    selected={[]} onSelectionChange={() => {}} />);
  expect(html).toContain('Enerji');
  expect(html).toContain('Konu tamamlandı');
  expect(html).toContain('aria-expanded="false"');
});
