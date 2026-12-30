import { isoDay, duration, parseDuration, fieldText, jiraTimestamp, weekStart } from './format';

describe('parseDuration', () => {
  it('reads units, decimals and bare hours', () => {
    expect(parseDuration('1h 30m')).toBe(5400);
    expect(parseDuration('45m')).toBe(2700);
    expect(parseDuration('1,5h')).toBe(5400);
    expect(parseDuration('2')).toBe(7200);
    expect(parseDuration('1w 1d')).toBe(172800);
  });

  it('rejects anything it would have to guess at', () => {
    for (const text of ['', '0', 'soon', '1h and a bit', '-1h', '30x']) {
      expect(parseDuration(text)).toBeNull();
    }
  });
});

describe('formatting', () => {
  it('formats seconds as hours and minutes', () => {
    expect(duration(5400)).toBe('1h 30m');
    expect(duration(36000)).toBe('10h');
    expect(duration(0)).toBe('');
  });

  it('starts weeks on Monday, including from a Sunday', () => {
    expect(isoDay(weekStart(new Date(2026, 0, 4)))).toBe('2025-12-29');
    expect(isoDay(weekStart(new Date(2026, 0, 5)))).toBe('2026-01-05');
  });

  it('writes timestamps with the offset format Jira requires', () => {
    expect(jiraTimestamp(new Date(2026, 0, 5, 9, 30))).toMatch(
      /^2026-01-05T09:30:00\.000[+-]\d{4}$/,
    );
  });

  it('turns custom field shapes into readable text', () => {
    expect(fieldText([{ name: 'Sprint 1' }, { name: 'Sprint 2' }])).toBe('Sprint 1, Sprint 2');
    expect(fieldText(['com.atlassian.greenhopper.Sprint@1f[id=1,state=ACTIVE,name=Alpha]'])).toBe(
      'Alpha',
    );
    expect(fieldText({ value: 'EU', child: { value: 'Estonia' } })).toBe('EU / Estonia');
    expect(fieldText(null)).toBe('');
  });
});
