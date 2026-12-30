/** The subset of JQL the app and its search box need. Unsupported clauses are reported. */
import type { MockIssue, MockUser } from './data.ts';

type Test = (issue: MockIssue) => boolean;

const PRIORITY_RANK = ['Highest', 'High', 'Medium', 'Low', 'Lowest'];

function unquote(value: string): string {
  return value.trim().replace(/^["']|["']$/g, '');
}

/** Resolves `2026-01-31` or a relative value such as `-14d` to `yyyy-MM-dd`. */
function date(value: string): string {
  const relative = /^-(\d+)d$/.exec(unquote(value));
  return relative
    ? new Date(Date.now() - Number(relative[1]) * 86_400_000).toISOString().slice(0, 10)
    : unquote(value);
}

function compare(actual: string, operator: string, expected: string): boolean {
  return operator === '>=' ? actual >= expected : actual <= expected;
}

function clause(text: string, me: MockUser): Test {
  let m: RegExpExecArray | null;
  if ((m = /^(assignee|reporter|watcher)\s*=\s*currentUser\(\)$/i.exec(text))) {
    const field = m[1].toLowerCase();
    if (field === 'assignee') return (i) => i.assignee === me;
    if (field === 'reporter') return (i) => i.reporter === me;
    return (i) => i.reporter === me || i.comments.some((c) => c.author === me);
  }
  if ((m = /^statusCategory\s*(!=|=)\s*Done$/i.exec(text))) {
    const done = m[1] === '=';
    return (i) => (i.status.name === 'Done') === done;
  }
  if ((m = /^status\s*=\s*(.+)$/i.exec(text))) {
    const name = unquote(m[1]).toLowerCase();
    return (i) => i.status.name.toLowerCase() === name;
  }
  if ((m = /^project\s*=\s*(.+)$/i.exec(text))) {
    const key = unquote(m[1]).toUpperCase();
    return (i) => i.project.key === key;
  }
  if ((m = /^labels\s*=\s*(.+)$/i.exec(text))) {
    const label = unquote(m[1]);
    return (i) => i.labels.includes(label);
  }
  if (/^sprint\s+in\s+openSprints\(\)$/i.test(text)) {
    return (i) => i.sprints.some((s) => s.state === 'active');
  }
  if ((m = /^text\s*~\s*(.+)$/i.exec(text))) {
    const needle = unquote(m[1]).toLowerCase();
    return (i) =>
      [i.key, i.summary, i.description, ...i.comments.map((c) => c.body)]
        .join(' ')
        .toLowerCase()
        .includes(needle);
  }
  if ((m = /^(id|key)\s+in\s*\((.*)\)$/i.exec(text))) {
    const field = m[1].toLowerCase() as 'id' | 'key';
    const wanted = new Set(m[2].split(',').map(unquote));
    return (i) => wanted.has(i[field]);
  }
  if ((m = /^(created|updated)\s*(>=|<=)\s*(.+)$/i.exec(text))) {
    const field = m[1].toLowerCase() as 'created' | 'updated';
    const [, , operator, value] = m;
    return (i) => compare(i[field].slice(0, 10), operator, date(value));
  }
  throw new Error(`The demo Jira does not understand "${text}".`);
}

export function search(all: MockIssue[], jql: string, me: MockUser): MockIssue[] {
  const [filter, order = 'updated DESC'] = jql.split(/\s*\bORDER\s+BY\b\s*/i);
  const tests: Test[] = [];
  const worklog: ((day: string, author: MockUser) => boolean)[] = [];

  // Split on AND, but not inside a quoted value.
  for (const part of filter.split(/\s+AND\s+(?=(?:[^"]*"[^"]*")*[^"]*$)/i)) {
    const text = part.trim();
    if (!text) continue;
    let m: RegExpExecArray | null;
    if ((m = /^worklogDate\s*(>=|<=)\s*(.+)$/i.exec(text))) {
      const [, operator, value] = m;
      worklog.push((d) => compare(d, operator, date(value)));
    } else if (/^worklogAuthor\s*=\s*currentUser\(\)$/i.test(text)) {
      worklog.push((_, author) => author === me);
    } else {
      tests.push(clause(text, me));
    }
  }
  if (worklog.length) {
    // All work log conditions must hold for the same entry.
    tests.push((i) =>
      i.worklogs.some((w) => worklog.every((test) => test(w.started.slice(0, 10), w.author))),
    );
  }

  const [field, direction = 'ASC'] = order.trim().split(/\s+/);
  const value = (i: MockIssue): string | number => {
    switch (field.toLowerCase()) {
      case 'priority':
        return -PRIORITY_RANK.indexOf(i.priority.name);
      case 'status':
        return i.status.id;
      case 'created':
        return i.created;
      case 'key':
        return Number(i.id);
      default:
        return i.updated;
    }
  };
  const sign = direction.toUpperCase() === 'DESC' ? -1 : 1;
  return all
    .filter((issue) => tests.every((test) => test(issue)))
    .sort((a, b) => (value(a) < value(b) ? -1 : value(a) > value(b) ? 1 : 0) * sign);
}
