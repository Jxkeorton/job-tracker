import { describe, expect, it } from 'vitest';
import { jobStatusSchema, type Job, type JobBoard } from '@job-tracker/shared';
import { initials, moveJob, todayIso } from './board';

const job = (id: string, status: Job['status']): Job => ({
  id,
  siteId: crypto.randomUUID(),
  siteAddress: '1 Road',
  customerId: crypto.randomUUID(),
  customerName: 'Cust',
  title: id,
  description: null,
  status,
  startDate: null,
  dueDate: null,
  assignees: [],
  createdBy: crypto.randomUUID(),
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const board = (jobs: Job[], extraTotal = 0): JobBoard => ({
  columns: jobStatusSchema.options.map((status) => {
    const items = jobs.filter((j) => j.status === status);
    return { status, total: items.length + (status === 'booked' ? extraTotal : 0), items };
  }),
});

describe('todayIso', () => {
  it('uses the local date with zero padding', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(todayIso(new Date(2026, 10, 30, 0, 1))).toBe('2026-11-30');
  });
});

describe('initials', () => {
  it('takes the first and last word', () => {
    expect(initials('Jo Bloggs')).toBe('JB');
    expect(initials('  ada   king lovelace ')).toBe('AL');
    expect(initials('Madonna')).toBe('M');
    expect(initials('')).toBe('?');
  });
});

describe('moveJob', () => {
  it('moves a card to the top of the target column and fixes the totals', () => {
    const b = board([job('a', 'booked'), job('b', 'quoted'), job('c', 'quoted')], 5);
    const next = moveJob(b, 'a', 'quoted');
    const col = (s: string) => next.columns.find((c) => c.status === s)!;
    expect(col('booked')).toMatchObject({ total: 5, items: [] });
    expect(col('quoted').items.map((j) => j.id)).toEqual(['a', 'b', 'c']);
    expect(col('quoted').total).toBe(3);
    expect(col('quoted').items[0]?.status).toBe('quoted');
    // The input is not mutated.
    expect(b.columns.find((c) => c.status === 'booked')?.items).toHaveLength(1);
  });

  it('returns the same board for an unknown job or an unchanged status', () => {
    const b = board([job('a', 'booked')]);
    expect(moveJob(b, 'zzz', 'quoted')).toBe(b);
    expect(moveJob(b, 'a', 'booked')).toBe(b);
  });
});
