import {afterEach, describe, expect, it, vi} from 'vitest';
import {getLocalToday, getMondayOfWeek, getWeekDates, offsetWeekMonday, tasksForWeek} from '../utils/dateUtils';
afterEach(() => vi.useRealTimers());
describe('live calendar', () => {
  it('uses the actual date and finds the current Sunday across month boundaries', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 9, 4, 12));
    expect(getLocalToday()).toBe('2026-10-04');
    const monday = getMondayOfWeek(getLocalToday());
    expect(monday).toBe('2026-09-28');
    expect(getWeekDates(monday).find((day) => day.isToday)).toMatchObject({dayOfWeek:'Pazar', formattedShort:'4 Ekim'});
    expect(offsetWeekMonday(monday, 1)).toBe('2026-10-05');
  });
  it('does not show another weeks Monday task, another student, or deleted work', () => {
    const tasks = [
      {id:'current',studentId:'a',taskDate:'2026-09-28'},
      {id:'next',studentId:'a',taskDate:'2026-10-05'},
      {id:'previous',studentId:'a',taskDate:'2026-09-21'},
      {id:'foreign',studentId:'b',taskDate:'2026-09-28'},
      {id:'deleted',studentId:'a',taskDate:'2026-09-28',isDeleted:true},
    ];
    expect(tasksForWeek(tasks,'a','2026-09-28').map((task)=>task.id)).toEqual(['current']);
    expect(tasksForWeek(tasks,'a','2026-10-05').map((task)=>task.id)).toEqual(['next']);
  });
});