import { describe, expect, it } from 'vitest';
import { latestUpdateByProject, notStartedTasks, weekStartISO } from '../src/lib/logic.js';

describe('weekly updates', () => {
  it('starts the week on Sunday, like the database', () => {
    expect(weekStartISO('2026-12-06')).toBe('2026-12-06'); // Sunday
    expect(weekStartISO('2026-12-10')).toBe('2026-12-06'); // Thursday
    expect(weekStartISO('2026-12-12')).toBe('2026-12-06'); // Saturday
    expect(weekStartISO('2027-01-01')).toBe('2026-12-27'); // Friday across the year
  });
  it('picks the most recent week per project', () => {
    const updates = [
      { id: 1, project_id: 'a', week_start: '2026-11-29' },
      { id: 2, project_id: 'a', week_start: '2026-12-06' },
      { id: 3, project_id: 'b', week_start: '2026-11-22' },
    ];
    const latest = latestUpdateByProject(updates);
    expect(latest.a.id).toBe(2);
    expect(latest.b.id).toBe(3);
    expect(latestUpdateByProject([])).toEqual({});
  });
});

describe('tasks that should have started', () => {
  const TODAY = '2026-12-08';
  const tasks = [
    { id: 'a', status: 'new', start_date: '2026-12-01' },
    { id: 'b', status: 'new', start_date: '2026-12-08' },
    { id: 'c', status: 'new', start_date: '2026-12-09' },
    { id: 'd', status: 'in_progress', start_date: '2026-11-01' },
    { id: 'e', status: 'new', start_date: null },
    { id: 'f', status: 'done', start_date: '2026-11-01' },
    { id: 'g', status: 'new', start_date: '2026-11-20' },
  ];
  it('lists new tasks whose start date has arrived, oldest first', () => {
    expect(notStartedTasks(tasks, TODAY).map((t) => [t.id, t.daysSinceStart])).toEqual([['g', 18], ['a', 7], ['b', 0]]);
  });
});
