import { buildSheet, toCsv } from './timesheet';
import { Worklog } from './types';

const log = (over: Partial<Worklog>): Worklog => ({
  id: '1',
  issueId: '1',
  issueKey: 'ORB-1',
  summary: 'Checkout',
  authorId: 'a',
  authorName: 'Ada',
  started: '2026-01-05T09:00:00',
  day: '2026-01-05',
  seconds: 3600,
  comment: '',
  ...over,
});

describe('timesheet', () => {
  it('groups by person and totals each day', () => {
    const sheet = buildSheet(
      [log({}), log({ day: '2026-01-06' }), log({ authorId: 'b', authorName: 'Bo' })],
      true,
    );
    expect(sheet.rows.map((r) => [r.label, r.total])).toEqual([
      ['Ada', 7200],
      ['Checkout', 7200],
      ['Bo', 3600],
      ['Checkout', 3600],
    ]);
    expect(sheet.days['2026-01-05']).toBe(7200);
    expect(sheet.total).toBe(10800);
  });

  it('escapes quotes and neutralises spreadsheet formulas in CSV', () => {
    const csv = toCsv([log({ summary: 'Say "hi"', comment: '=HYPERLINK("x")' })]);
    expect(csv).toContain('"Say ""hi"""');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
