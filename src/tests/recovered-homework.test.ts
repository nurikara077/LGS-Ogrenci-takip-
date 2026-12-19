import {describe, it, expect} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {TestHomeworkProgress} from '../components/common/TestHomeworkProgress';
import {testHomeworkProgress} from '../utils/testHomeworkProgress';
import {limitCatalogueTestLabel} from '../utils/limitCataloguePreview';
import type {DailyTask} from '../types';

describe('test homework progress', () => {
  const row = {id: 'a', origin: 'ASSIGNED', testNumber: 2, questionCount: 10};
  const task = {taskType: 'TEST_TARGET', tests: [
    {...row, progress: {correct: 6, incorrect: 2, blank: 2}},
    {...row, id: 'b', progress: {withdrawn: true, actualQuestionCount: 10}},
  ]} as DailyTask;
  it('excludes withdrawn results from submitted and solved counts', () => {
    expect(testHomeworkProgress(task)).toEqual({total: 2, completed: 1, percent: 50});
    expect(renderToStaticMarkup(createElement(TestHomeworkProgress, {task})))
      .toContain('8 / 20 soru çözüldü · 1 / 2 test teslim edildi');
  });
  it('keeps legacy tasks without tests unchanged', () => {
    expect(renderToStaticMarkup(createElement(TestHomeworkProgress, {task: {} as DailyTask}))).toBe('');
  });
  it('formats a catalogue entry with a page range', () => {
    expect(limitCatalogueTestLabel({id:'t', topic:'Kuvvet', number:1, questions:8, firstPage:3, lastPage:4}))
      .toBe('Kuvvet · Test 1 · 8 soru · s. 3–4');
  });
});
