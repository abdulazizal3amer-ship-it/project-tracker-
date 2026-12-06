import { describe, expect, it } from 'vitest';
import { latestUpdateByProject, weekStartISO } from '../src/lib/logic.js';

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
