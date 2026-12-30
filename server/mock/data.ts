/** An invented company's Jira. Everything is generated in memory, so restarting resets it. */

export interface MockUser {
  accountId: string;
  name: string;
  displayName: string;
  emailAddress: string;
  token: string;
}

export interface MockWorklog {
  id: string;
  author: MockUser;
  started: string;
  timeSpentSeconds: number;
  comment: string;
}

export interface MockComment {
  id: string;
  author: MockUser;
  body: string;
  created: string;
  updated: string;
}

export interface MockIssue {
  id: string;
  key: string;
  project: MockProject;
  type: (typeof TYPES)[number];
  summary: string;
  description: string;
  status: (typeof STATUSES)[number];
  priority: (typeof PRIORITIES)[number];
  assignee: MockUser | null;
  reporter: MockUser;
  created: string;
  updated: string;
  duedate: string | null;
  labels: string[];
  component: string;
  fixVersion: string;
  storyPoints: number | null;
  sprints: MockSprint[];
  parent: MockIssue | null;
  estimate: number;
  remaining: number;
  comments: MockComment[];
  worklogs: MockWorklog[];
  history: {
    id: string;
    author: MockUser;
    created: string;
    field: string;
    from: string;
    to: string;
  }[];
  attachments: {
    id: string;
    filename: string;
    mimeType: string;
    content: string;
    author: MockUser;
    created: string;
  }[];
  links: { id: string; other: MockIssue; inward: boolean }[];
}

export interface MockProject {
  id: string;
  key: string;
  name: string;
  description: string;
  lead: MockUser;
  boardType: 'scrum' | 'kanban';
  boardId: number;
  nextNumber: number;
}

export interface MockSprint {
  id: number;
  boardId: number;
  name: string;
  state: 'active' | 'future' | 'closed';
  startDate: string;
  endDate: string;
  goal: string;
}

export const STATUSES = [
  { id: '1', name: 'To Do', statusCategory: { key: 'new', name: 'To Do' } },
  { id: '3', name: 'In Progress', statusCategory: { key: 'indeterminate', name: 'In Progress' } },
  { id: '4', name: 'In Review', statusCategory: { key: 'indeterminate', name: 'In Progress' } },
  { id: '5', name: 'Done', statusCategory: { key: 'done', name: 'Done' } },
];

export const PRIORITIES = [
  { id: '1', name: 'Highest' },
  { id: '2', name: 'High' },
  { id: '3', name: 'Medium' },
  { id: '4', name: 'Low' },
  { id: '5', name: 'Lowest' },
];

export const TYPES = [
  { id: '10', name: 'Story', subtask: false },
  { id: '11', name: 'Task', subtask: false },
  { id: '12', name: 'Bug', subtask: false },
  { id: '13', name: 'Epic', subtask: false },
  { id: '14', name: 'Sub-task', subtask: true },
];

const PEOPLE = [
  'Mara Ilves',
  'Tomas Berg',
  'Priya Nair',
  'Jonas Weber',
  'Elena Costa',
  'Sam Okafor',
];

export const users: MockUser[] = PEOPLE.map((displayName) => {
  const name = displayName.split(' ')[0].toLowerCase();
  return {
    accountId: `acc-${name}`,
    name,
    displayName,
    emailAddress: `${name}@demo.test`,
    token: `demo-${name}`,
  };
});

let seed = Number(process.env['SEED'] ?? 42);
/** Small seeded generator, so the same SEED gives the same data. */
function random(): number {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
}
const int = (max: number) => Math.floor(random() * max);
const pick = <T>(list: readonly T[]): T => list[int(list.length)];

const DAY = 86_400_000;
const now = Date.now();

function at(daysAgo: number, hour = 9 + int(8)): Date {
  const date = new Date(now - daysAgo * DAY);
  date.setHours(hour, int(4) * 15, 0, 0);
  return date;
}

export function timestamp(date: Date): string {
  return date.toISOString().replace('Z', '+0000');
}

const day = (date: Date) => date.toISOString().slice(0, 10);

let id = 10000;
export const nextId = () => String(++id);

export const projects: MockProject[] = (
  [
    ['ORB', 'Orbit Web Shop', 'Storefront, checkout and payments.', 'scrum'],
    ['PAY', 'Payments Platform', 'Card processing, refunds and reconciliation.', 'scrum'],
    ['APP', 'Mobile App', 'The customer app for phones and tablets.', 'scrum'],
    ['OPS', 'Operations', 'Infrastructure, on-call and incidents.', 'kanban'],
    ['SUP', 'Customer Support', 'Escalations from the support desk.', 'kanban'],
  ] as const
).map(([key, name, description, boardType], i) => ({
  id: nextId(),
  key,
  name,
  description,
  boardType,
  boardId: i + 1,
  lead: users[(i + 2) % users.length],
  nextNumber: 1,
}));

export const sprints: MockSprint[] = [];
for (const project of projects.filter((p) => p.boardType === 'scrum')) {
  for (let n = 0; n < 4; n++) {
    const start = -35 + n * 14;
    sprints.push({
      id: project.boardId * 100 + n,
      boardId: project.boardId,
      name: `${project.key} Sprint ${n + 11}`,
      state: n < 2 ? 'closed' : n === 2 ? 'active' : 'future',
      startDate: new Date(now + start * DAY).toISOString(),
      endDate: new Date(now + (start + 13) * DAY).toISOString(),
      goal: pick([
        'Make checkout faster',
        'Close the open security findings',
        'Ship the new onboarding',
        'Reduce support tickets',
      ]),
    });
  }
}

const VERBS = [
  'Add',
  'Fix',
  'Improve',
  'Refactor',
  'Investigate',
  'Document',
  'Remove',
  'Speed up',
  'Redesign',
  'Test',
];
const THINGS = [
  'login form',
  'invoice export',
  'search results',
  'retry logic',
  'push notifications',
  'address validation',
  'refund flow',
  'dark mode',
  'rate limiting',
  'audit log',
  'image upload',
  'password reset',
  'order history',
  'health checks',
  'discount codes',
  'CSV import',
];
const DETAILS = [
  'on small screens',
  'for guest users',
  'after the last release',
  'in the admin area',
  'when the network is slow',
  'for large accounts',
  '',
  '',
];
const NOTES = [
  'Reproduced on staging. Looking into the root cause.',
  'Can you check this against the latest build?',
  'Pushed a first version, review welcome.',
  'Blocked until the API change is deployed.',
  'Works for me now. Moving on.',
  'The customer confirmed it happens every Monday morning.',
];
const WORK = [
  'Implementation',
  'Code review',
  'Testing',
  'Pairing session',
  'Debugging',
  'Planning and refinement',
  'Writing docs',
];
const COMPONENTS = ['Backend', 'Frontend', 'API', 'Database', 'Infrastructure'];
const LABELS = ['tech-debt', 'customer', 'security', 'performance', 'ux', 'quick-win'];

export const issues: MockIssue[] = [];

export function addWorklog(
  issue: MockIssue,
  author: MockUser,
  started: Date,
  seconds: number,
  comment: string,
): MockWorklog {
  const log = {
    id: nextId(),
    author,
    started: timestamp(started),
    timeSpentSeconds: seconds,
    comment,
  };
  issue.worklogs.push(log);
  return log;
}

for (const project of projects) {
  const boardSprints = sprints.filter((s) => s.boardId === project.boardId);
  const epics: MockIssue[] = [];
  const stories: MockIssue[] = [];
  for (let n = 0; n < 48; n++) {
    const type = n < 3 ? TYPES[3] : n > 40 ? TYPES[4] : pick(TYPES.slice(0, 3));
    const sprintIndex = boardSprints.length && type.name !== 'Epic' ? int(5) - 1 : -1;
    const sprint = sprintIndex >= 0 ? boardSprints[sprintIndex] : undefined;
    const status =
      sprint?.state === 'closed'
        ? STATUSES[3]
        : sprint?.state === 'future' || (!sprint && project.boardType === 'scrum')
          ? STATUSES[0]
          : pick(STATUSES);
    const ageDays = 8 + int(70);
    const updatedDays = int(Math.min(ageDays, status.name === 'Done' ? 30 : 9));
    const estimate = (2 + int(15)) * 3600;
    // The first three people get more issues, so their dashboards are well filled.
    const assignee = random() < 0.08 ? null : users[random() < 0.55 ? int(3) : int(users.length)];
    const reporter = pick(users);
    const parent = type.subtask ? pick(stories) : null;
    const thing = pick(THINGS);
    const issue: MockIssue = {
      id: nextId(),
      key: `${project.key}-${project.nextNumber++}`,
      project,
      type,
      summary:
        type.name === 'Epic'
          ? `${project.name}: ${thing} overhaul`
          : `${pick(VERBS)} ${thing} ${pick(DETAILS)}`.trim(),
      description: `As a user of ${project.name} I want the ${thing} to behave predictably.\n\nAcceptance criteria:\n* Works on desktop and mobile\n* Errors are shown in plain language\n* Covered by automated tests`,
      status,
      priority: PRIORITIES[Math.min(4, int(3) + int(3))],
      assignee,
      reporter,
      created: timestamp(at(ageDays)),
      updated: timestamp(at(updatedDays)),
      duedate: random() < 0.35 ? day(at(int(30) - 8)) : null,
      labels: random() < 0.6 ? [pick(LABELS)] : [],
      component: pick(COMPONENTS),
      fixVersion: `${2 + int(2)}.${int(4)}`,
      storyPoints: type.name === 'Story' ? pick([1, 2, 3, 5, 8, 13]) : null,
      sprints: sprint ? [sprint] : [],
      parent:
        parent ?? (type.name !== 'Epic' && epics.length && random() < 0.5 ? pick(epics) : null),
      estimate,
      remaining: status.name === 'Done' ? 0 : Math.round((estimate * random()) / 1800) * 1800,
      comments: [],
      worklogs: [],
      history: [],
      attachments: [],
      links: [],
    };
    for (let c = int(4); c > 0; c--) {
      const created = timestamp(at(updatedDays + c));
      issue.comments.push({
        id: nextId(),
        author: pick(users),
        body: pick(NOTES),
        created,
        updated: created,
      });
    }
    if (status.name !== 'To Do') {
      for (let w = 1 + int(4); w > 0; w--) {
        const author = assignee && random() < 0.65 ? assignee : pick(users);
        addWorklog(issue, author, at(updatedDays + int(10)), (1 + int(6)) * 1800, pick(WORK));
      }
      issue.history.push({
        id: nextId(),
        author: assignee ?? reporter,
        created: issue.updated,
        field: 'status',
        from: 'To Do',
        to: status.name,
      });
    }
    if (random() < 0.2) {
      issue.attachments.push({
        id: nextId(),
        filename: pick(['server-log.txt', 'steps-to-reproduce.txt', 'notes.txt']),
        mimeType: 'text/plain',
        content: `Attachment for ${issue.key}\n\n1. Open the ${thing}\n2. Submit twice\n3. Watch the error\n`,
        author: reporter,
        created: issue.created,
      });
    }
    issues.push(issue);
    if (type.name === 'Epic') {
      epics.push(issue);
    } else if (!type.subtask) {
      stories.push(issue);
    }
  }
}

for (let n = 0; n < 40; n++) {
  const from = pick(issues);
  const to = pick(issues);
  if (from !== to && !from.links.some((l) => l.other === to)) {
    const linkId = nextId();
    from.links.push({ id: linkId, other: to, inward: false });
    to.links.push({ id: linkId, other: from, inward: true });
  }
}

// Make sure every demo user has logged something on each recent working day.
for (const user of users) {
  const own = issues.filter((i) => i.assignee === user && i.status.name !== 'To Do');
  const pool = own.length ? own : issues;
  for (let ago = 0; ago < 21; ago++) {
    if (![0, 6].includes(new Date(now - ago * DAY).getDay())) {
      addWorklog(pick(pool), user, at(ago, 9), (2 + int(5)) * 1800, pick(WORK));
      addWorklog(pick(pool), user, at(ago, 13), (2 + int(5)) * 1800, pick(WORK));
    }
  }
}
