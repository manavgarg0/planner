import { describe, expect, it } from 'vitest';
import { addDays, nextDue, occursOn, stepRepeat, today } from './dates';

describe('repeating', () => {
  it('steps to the next date in each pattern', () => {
    expect(stepRepeat('2027-01-01', 'daily')).toBe('2027-01-02');
    expect(stepRepeat('2027-01-01', 'weekdays')).toBe('2027-01-04');   // Friday -> Monday
    expect(stepRepeat('2027-01-01', 'weekly')).toBe('2027-01-08');
    expect(stepRepeat('2027-01-31', 'monthly')).toBe('2027-02-28');
    expect(stepRepeat('2026-12-15', 'monthly')).toBe('2027-01-15');
    expect(stepRepeat('2028-02-29', 'yearly')).toBe('2029-02-28');
  });
  it('gives a late to-do its next date in the future, on the same pattern', () => {
    const t = today();
    expect(nextDue(t, 'daily')).toBe(addDays(t, 1));
    expect(nextDue(addDays(t, -10), 'weekly')).toBe(addDays(t, 4));
    expect(nextDue(addDays(t, 3), 'daily')).toBe(addDays(t, 4));
    expect(nextDue(null, 'weekly')).toBe(addDays(t, 7));
  });
  it('knows which days a repeating event falls on', () => {
    expect(occursOn('2027-01-04', null, null, '2027-01-04')).toBe(true);
    expect(occursOn('2027-01-04', null, null, '2027-01-11')).toBe(false);
    expect(occursOn('2027-01-04', 'weekly', null, '2027-01-11')).toBe(true);
    expect(occursOn('2027-01-04', 'weekly', null, '2027-01-12')).toBe(false);
    expect(occursOn('2027-01-04', 'weekly', null, '2026-12-28')).toBe(false);   // not before it starts
    expect(occursOn('2027-01-04', 'weekly', '2027-01-20', '2027-01-25')).toBe(false);   // not after it ends
    expect(occursOn('2027-01-04', 'weekdays', null, '2027-01-09')).toBe(false);   // Saturday
    expect(occursOn('2027-01-31', 'monthly', null, '2027-02-28')).toBe(true);
    expect(occursOn('2027-01-31', 'monthly', null, '2027-03-30')).toBe(false);
    expect(occursOn('2027-01-26', 'yearly', null, '2028-01-26')).toBe(true);
    expect(occursOn('2027-01-26', 'yearly', null, '2027-02-26')).toBe(false);
  });
});
