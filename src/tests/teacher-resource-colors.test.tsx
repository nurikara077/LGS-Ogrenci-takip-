import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it} from 'vitest';
import {PageColors} from '../components/teacher/StudentPageColors';
import type {DailyTask, StudyRecord} from '../types';

const task = {id:'a', studentId:'s', resourceId:'book', startPage:1, endPage:100, verificationStatus:'VERIFIED'} as DailyTask;
function render(tasks:DailyTask[], records:StudyRecord[] = []) {
  return renderToStaticMarkup(<PageColors tasks={tasks} records={records} topics={[]} studentId="s"
    resourceId="book" range={{startPage:1,endPage:101}}/>);
}
it('shows 100 verified pages and leaves 101 white despite other class members', () => {
  const html = render([task, {...task, studentId:'other', endPage:101}, {...task, resourceId:'other', endPage:101}]);
  expect(html.match(/bg-emerald-500/g)).toHaveLength(100);
  expect(html).toContain('Sayfa 101: Planlanmış / Boş (Beyaz)');
});
it('limits pending pages to visible work for this student', () => {
  const record = {studentId:'s', resourceId:'book', dailyTaskId:'a', completedStartPage:5, completedEndPage:6} as StudyRecord;
  const html = render([{...task, verificationStatus:'PENDING', dueDate:'2099-01-01'}],
    [record, {...record, dailyTaskId:'hidden', completedEndPage:90}, {...record, studentId:'other', completedEndPage:99}]);
  expect(html.match(/bg-amber-400/g)).toHaveLength(2);
});
