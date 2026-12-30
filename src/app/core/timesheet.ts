import { Worklog } from './types';

export interface SheetRow {
  id: string;
  label: string;
  /** Empty on the per-person heading rows. */
  issueKey: string;
  days: Record<string, number>;
  notes: Record<string, string>;
  total: number;
}

function row(id: string, label: string, issueKey: string): SheetRow {
  return { id, label, issueKey, days: {}, notes: {}, total: 0 };
}

function add(target: SheetRow, log: Worklog): void {
  target.days[log.day] = (target.days[log.day] ?? 0) + log.seconds;
  target.total += log.seconds;
  if (log.comment) {
    target.notes[log.day] = [target.notes[log.day], log.comment].filter(Boolean).join('\n');
  }
}

/** Rows per issue, or per person followed by that person's issues. */
export function buildSheet(logs: Worklog[], byPerson: boolean) {
  const totals = row('total', 'Total', '');
  const people = new Map<string, { heading: SheetRow; issues: Map<string, SheetRow> }>();
  for (const log of logs) {
    const personId = byPerson ? log.authorId : '';
    let person = people.get(personId);
    if (!person) {
      person = { heading: row(personId, log.authorName, ''), issues: new Map() };
      people.set(personId, person);
    }
    let issue = person.issues.get(log.issueKey);
    if (!issue) {
      issue = row(`${personId}:${log.issueKey}`, log.summary, log.issueKey);
      person.issues.set(log.issueKey, issue);
    }
    add(issue, log);
    add(person.heading, log);
    add(totals, log);
  }
  const rows = [...people.values()]
    .sort((a, b) => a.heading.label.localeCompare(b.heading.label))
    .flatMap(({ heading, issues }) => {
      const sorted = [...issues.values()].sort((a, b) => b.total - a.total);
      return byPerson ? [{ ...heading, notes: {} }, ...sorted] : sorted;
    });
  return { rows, days: totals.days, total: totals.total };
}

export function toCsv(logs: Worklog[]): string {
  const cell = (value: string | number) => {
    const text = String(value);
    // A leading quote stops spreadsheets from running text from Jira as a formula.
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = logs.map((log) =>
    [log.day, log.authorName, log.issueKey, log.summary, log.seconds / 3600, log.comment]
      .map(cell)
      .join(','),
  );
  return ['Date,Person,Issue,Summary,Hours,Description', ...lines].join('\r\n');
}
