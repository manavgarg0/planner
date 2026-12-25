import { describe, expect, it } from 'vitest';
import { addDays, fromIso, isoWeek, mondayOf, quarterOf, today, weekday } from './dates';
import { compact, money } from './format';
import { parseQuick } from './quickAdd';

describe('quick add', () => {
  it('reads a date, priority and area out of plain words', () => {
    expect(parseQuick('Call Priya tomorrow ! #business')).toEqual({ title: 'Call Priya', due_date: addDays(today(), 1), priority: 1, area: 'Business' });
  });
  it('understands explicit dates', () => {
    expect(parseQuick('Pay rent 5 jan 2027').due_date).toBe('2027-01-05');
    expect(parseQuick('Email by 12/01/2027 !low')).toMatchObject({ title: 'Email', due_date: '2027-01-12', priority: 3 });
    expect(parseQuick('Plan trip in 3 days #pers')).toMatchObject({ title: 'Plan trip', due_date: addDays(today(), 3), area: 'Personal' });
  });
  it('accepts the date first', () => {
    expect(parseQuick('today buy milk')).toMatchObject({ title: 'buy milk', due_date: today() });
  });
  it('lands "next monday" on a Monday after this week', () => {
    const r = parseQuick('Standup next monday');
    expect(r.title).toBe('Standup');
    expect(fromIso(r.due_date as string).getDay()).toBe(1);
    expect((r.due_date as string) > addDays(mondayOf(today()), 6)).toBe(true);
  });
  it('does not mistake ordinary words for dates', () => {
    expect(parseQuick('Read sun tzu')).toMatchObject({ title: 'Read sun tzu', due_date: undefined });
    expect(parseQuick('tomorrow')).toMatchObject({ title: 'tomorrow', due_date: undefined });
  });
  it('reads a time and a repeat', () => {
    expect(parseQuick('Call Priya tomorrow at 5pm')).toMatchObject({ title: 'Call Priya', due_date: addDays(today(), 1), due_time: '17:00' });
    expect(parseQuick('Standup 9:30am every weekday')).toMatchObject({ title: 'Standup', due_time: '09:30', repeat: 'weekdays' });
    expect(parseQuick('Pay rent 5 jan 2027 monthly')).toMatchObject({ title: 'Pay rent', due_date: '2027-01-05', repeat: 'monthly' });
    expect(parseQuick('Gym 18:15 today')).toMatchObject({ title: 'Gym', due_date: today(), due_time: '18:15' });
  });
  it('leaves numbers and ordinary words in the title', () => {
    const plain = parseQuick('Buy 2 chairs');
    expect(plain.title).toBe('Buy 2 chairs');
    expect(plain.due_time).toBeUndefined();
    expect(plain.repeat).toBeUndefined();
    expect(parseQuick('weekly').title).toBe('weekly');
    expect(parseQuick('weekly').repeat).toBeUndefined();
    expect(parseQuick('Meet at 25pm').title).toBe('Meet at 25pm');
  });
  it('treats "someday" as no date', () => {
    expect(parseQuick('Dream someday')).toMatchObject({ title: 'Dream', due_date: null });
  });
});

describe('dates and money', () => {
  it('starts weeks on Monday', () => {
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');   // 1 Jan 2027 is a Friday
    expect(weekday('2027-01-01')).toBe(4);
    expect(isoWeek('2027-01-04')).toBe(1);
    expect(quarterOf('2027-04-01')).toBe(2);
  });
  it('formats rupees the Indian way', () => {
    expect(money(1250000)).toBe('₹12,50,000');
    expect(compact(125000)).toBe('₹1.3L');
    expect(compact(24000000)).toBe('₹2.4Cr');
  });
});
