/** A fake Jira (REST and Agile APIs), for trying the app. */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { readBody, sendJson } from '../proxy.ts';
import {
  PRIORITIES,
  STATUSES,
  TYPES,
  addWorklog,
  issues,
  nextId,
  projects,
  sprints,
  timestamp,
  users,
  type MockIssue,
  type MockProject,
  type MockUser,
  type MockWorklog,
} from './data.ts';
import { search } from './jql.ts';

class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const person = (u: MockUser | null) =>
  u && {
    accountId: u.accountId,
    name: u.name,
    displayName: u.displayName,
    emailAddress: u.emailAddress,
  };

const ref = (i: MockIssue) => ({
  id: i.id,
  key: i.key,
  fields: { summary: i.summary, status: i.status, issuetype: i.type },
});

const worklogJson = (i: MockIssue, w: MockWorklog) => ({
  id: w.id,
  issueId: i.id,
  author: person(w.author),
  started: w.started,
  timeSpentSeconds: w.timeSpentSeconds,
  comment: w.comment,
});

const spent = (i: MockIssue) => i.worklogs.reduce((sum, w) => sum + w.timeSpentSeconds, 0);

function fields(i: MockIssue, base: string): Record<string, unknown> {
  return {
    summary: i.summary,
    description: i.description,
    status: i.status,
    priority: i.priority,
    issuetype: i.type,
    project: { id: i.project.id, key: i.project.key, name: i.project.name },
    assignee: person(i.assignee),
    reporter: person(i.reporter),
    creator: person(i.reporter),
    created: i.created,
    updated: i.updated,
    duedate: i.duedate,
    resolution: i.status.name === 'Done' ? { name: 'Done' } : null,
    resolutiondate: i.status.name === 'Done' ? i.updated : null,
    labels: i.labels,
    components: [{ name: i.component }],
    versions: [],
    fixVersions: [{ name: i.fixVersion }],
    environment: i.type.name === 'Bug' ? 'Production, Firefox and Safari' : null,
    timespent: spent(i) || null,
    timeestimate: i.remaining,
    timeoriginalestimate: i.estimate,
    parent: i.parent ? ref(i.parent) : undefined,
    subtasks: issues.filter((s) => s.parent === i && s.type.subtask).map(ref),
    issuelinks: i.links.map((l) => ({
      id: l.id,
      type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
      [l.inward ? 'inwardIssue' : 'outwardIssue']: ref(l.other),
    })),
    votes: { votes: Number(i.id) % 4 },
    watches: { watchCount: watchers(i).length, isWatching: false },
    comment: {
      total: i.comments.length,
      comments: i.comments.map((c) => ({ ...c, author: person(c.author) })),
    },
    worklog: {
      total: i.worklogs.length,
      worklogs: i.worklogs.slice(0, 20).map((w) => worklogJson(i, w)),
    },
    attachment: i.attachments.map((a) => ({
      id: a.id,
      filename: a.filename,
      mimeType: a.mimeType,
      size: Buffer.byteLength(a.content),
      created: a.created,
      author: person(a.author),
      content: `${base}/secure/attachment/${a.id}/${encodeURIComponent(a.filename)}`,
    })),
    customfield_10001: i.sprints.map((s) => ({ id: s.id, name: s.name, state: s.state })),
    customfield_10002: i.storyPoints,
    customfield_10003: i.parent?.type.name === 'Epic' ? i.parent.key : null,
    customfield_10004: {
      value: i.component === 'Infrastructure' ? 'Platform team' : 'Product team',
    },
  };
}

const NAMES = {
  customfield_10001: 'Sprint',
  customfield_10002: 'Story Points',
  customfield_10003: 'Epic Link',
  customfield_10004: 'Team',
};

function issueJson(i: MockIssue, base: string, wanted?: string | null) {
  const all = fields(i, base);
  const names = wanted?.split(',');
  return {
    id: i.id,
    key: i.key,
    fields: names ? Object.fromEntries(names.map((n) => [n, all[n]])) : all,
  };
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Just enough of Jira's wiki markup rendering: paragraphs and bullet lists. */
function render(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split('\n').map(escape);
      const bullets = lines.filter((l) => l.startsWith('* '));
      const intro = lines.filter((l) => !l.startsWith('* ')).join('<br>');
      const list = bullets.length
        ? `<ul>${bullets.map((l) => `<li>${l.slice(2)}</li>`).join('')}</ul>`
        : '';
      return `${intro ? `<p>${intro}</p>` : ''}${list}`;
    })
    .join('');
}

function watchers(i: MockIssue): MockUser[] {
  return [...new Set([i.reporter, ...i.comments.map((c) => c.author)])];
}

function transitions(i: MockIssue) {
  return STATUSES.filter((s) => s.id !== i.status.id).map((s) => ({
    id: `t${s.id}`,
    name: s.name,
    to: s,
  }));
}

function findIssue(keyOrId: string): MockIssue {
  const issue = issues.find((i) => i.key === keyOrId.toUpperCase() || i.id === keyOrId);
  if (!issue) {
    throw new HttpError(404, 'Issue does not exist or you do not have permission to see it.');
  }
  return issue;
}

function findProject(key: string): MockProject {
  const project = projects.find((p) => p.key === key || p.id === key);
  if (!project) {
    throw new HttpError(404, 'No such project.');
  }
  return project;
}

const projectJson = (p: MockProject) => ({
  id: p.id,
  key: p.key,
  name: p.name,
  description: p.description,
  projectTypeKey: 'software',
  lead: person(p.lead),
  issueTypes: TYPES,
});

function page<T>(list: T[], query: URLSearchParams, fallback = 50) {
  const startAt = Number(query.get('startAt') ?? 0);
  const maxResults = Math.min(Number(query.get('maxResults') ?? fallback), 1000);
  const values = list.slice(startAt, startAt + maxResults);
  return { startAt, maxResults, total: list.length, values };
}

function issuePage(list: MockIssue[], query: URLSearchParams, base: string) {
  const { values, ...paging } = page(list, query);
  return { ...paging, issues: values.map((i) => issueJson(i, base, query.get('fields'))) };
}

function authenticate(req: IncomingMessage): { user: MockUser; cloud: boolean } {
  const [scheme, value = ''] = (req.headers.authorization ?? '').split(' ');
  if (scheme === 'Bearer') {
    const user = users.find((u) => u.token === value);
    if (user) return { user, cloud: false };
  }
  if (scheme === 'Basic') {
    const [email, token] = Buffer.from(value, 'base64').toString().split(':');
    const user = users.find((u) => u.emailAddress === email && u.token === token);
    if (user) return { user, cloud: true };
  }
  throw new HttpError(401, 'The demo Jira does not know this user and token.');
}

interface Input {
  body?: string;
  comment?: string;
  timeSpentSeconds?: number;
  started?: string;
  transition?: { id: string };
  accountId?: string | null;
  name?: string | null;
  fields?: {
    project?: { key: string };
    issuetype?: { id: string };
    summary?: string;
    description?: string;
    priority?: { id: string };
    duedate?: string | null;
    labels?: string[];
    assignee?: { accountId?: string; name?: string };
  };
}

const byIdentity = (value: { accountId?: string | null; name?: string | null }) =>
  users.find((u) => u.accountId === value.accountId || u.name === value.name) ?? null;

function touch(issue: MockIssue, user: MockUser, field?: string, from = '', to = ''): void {
  issue.updated = timestamp(new Date());
  if (field) {
    issue.history.push({ id: nextId(), author: user, created: issue.updated, field, from, to });
  }
}

function applyEdit(issue: MockIssue, user: MockUser, changes: NonNullable<Input['fields']>): void {
  if (changes.summary !== undefined) {
    touch(issue, user, 'summary', issue.summary, changes.summary);
    issue.summary = changes.summary;
  }
  if (changes.description !== undefined) {
    touch(issue, user, 'description', issue.description, changes.description);
    issue.description = changes.description;
  }
  const priority = PRIORITIES.find((p) => p.id === changes.priority?.id);
  if (priority) {
    touch(issue, user, 'priority', issue.priority.name, priority.name);
    issue.priority = priority;
  }
  if (changes.duedate !== undefined) {
    touch(issue, user, 'duedate', issue.duedate ?? '', changes.duedate ?? '');
    issue.duedate = changes.duedate;
  }
  if (changes.labels) {
    touch(issue, user, 'labels', issue.labels.join(' '), changes.labels.join(' '));
    issue.labels = changes.labels;
  }
}

function createIssue(user: MockUser, input: NonNullable<Input['fields']>): MockIssue {
  const project = findProject(input.project?.key ?? '');
  if (!input.summary?.trim()) {
    throw new HttpError(400, 'A summary is required.');
  }
  const created = timestamp(new Date());
  const issue: MockIssue = {
    id: nextId(),
    key: `${project.key}-${project.nextNumber++}`,
    project,
    type: TYPES.find((t) => t.id === input.issuetype?.id) ?? TYPES[1],
    summary: input.summary,
    description: input.description ?? '',
    status: STATUSES[0],
    priority: PRIORITIES.find((p) => p.id === input.priority?.id) ?? PRIORITIES[2],
    assignee: input.assignee ? byIdentity(input.assignee) : null,
    reporter: user,
    created,
    updated: created,
    duedate: null,
    labels: [],
    component: 'Backend',
    fixVersion: '3.0',
    storyPoints: null,
    sprints: sprints.filter((s) => s.boardId === project.boardId && s.state === 'active'),
    parent: null,
    estimate: 0,
    remaining: 0,
    comments: [],
    worklogs: [],
    history: [],
    attachments: [],
    links: [],
  };
  issues.push(issue);
  return issue;
}

const sprintIssues = (id: number) => issues.filter((i) => i.sprints.some((s) => s.id === id));

function jiraRoute(
  method: string,
  path: string,
  query: URLSearchParams,
  input: Input,
  auth: { user: MockUser; cloud: boolean },
  base: string,
): unknown {
  const { user, cloud } = auth;
  const route = `${method} ${path}`;
  let m: RegExpExecArray | null;

  if (route === 'GET /rest/api/2/myself') return person(user);
  if (route === 'GET /rest/api/2/serverInfo') {
    // Basic auth is how Cloud clients sign in, so answer as Cloud to exercise that code path.
    return {
      serverTitle: 'Demo Jira',
      version: cloud ? '1001.0.0' : '9.12.0',
      deploymentType: cloud ? 'Cloud' : 'Server',
    };
  }
  if (route === 'GET /rest/api/2/user') {
    const found = byIdentity({ accountId: query.get('accountId'), name: query.get('username') });
    if (found) return person(found);
  }
  if (route === 'GET /rest/api/2/priority') return PRIORITIES;
  if (route === 'GET /rest/api/2/project') return projects.map(projectJson);
  if ((m = /^GET \/rest\/api\/2\/project\/([^/]+)$/.exec(route))) {
    return projectJson(findProject(m[1]));
  }
  if (route === 'GET /rest/api/2/user/assignable/search') return users.map(person);

  if (route === 'GET /rest/api/2/search' || route === 'GET /rest/api/2/search/jql') {
    const found = search(issues, query.get('jql') ?? '', user);
    if (path.endsWith('/jql')) {
      const startAt = Number(query.get('nextPageToken') ?? 0);
      const size = Math.min(Number(query.get('maxResults') ?? 50), 100);
      const end = startAt + size;
      return {
        issues: found.slice(startAt, end).map((i) => issueJson(i, base, query.get('fields'))),
        nextPageToken: end < found.length ? String(end) : undefined,
      };
    }
    return issuePage(found, query, base);
  }

  if (route === 'POST /rest/api/2/issue') {
    const issue = createIssue(user, input.fields ?? {});
    return { id: issue.id, key: issue.key };
  }
  if ((m = /^\/rest\/api\/2\/issue\/([^/]+)(\/[a-z]+)?$/.exec(path))) {
    const issue = findIssue(m[1]);
    switch (`${method} ${m[2] ?? ''}`) {
      case 'GET ':
        return {
          ...issueJson(issue, base),
          names: NAMES,
          renderedFields: {
            description: render(issue.description),
            comment: {
              comments: issue.comments.map((c) => ({ id: c.id, body: render(c.body) })),
            },
          },
          changelog: {
            histories: issue.history.map((h) => ({
              id: h.id,
              author: person(h.author),
              created: h.created,
              items: [{ field: h.field, fromString: h.from, toString: h.to }],
            })),
          },
          transitions: transitions(issue),
        };
      case 'PUT ':
        applyEdit(issue, user, input.fields ?? {});
        return null;
      case 'GET /worklog': {
        const { values, ...paging } = page(issue.worklogs, query, 1000);
        return { ...paging, worklogs: values.map((w) => worklogJson(issue, w)) };
      }
      case 'POST /worklog': {
        const seconds = input.timeSpentSeconds ?? 0;
        if (seconds <= 0) throw new HttpError(400, 'Time spent is required.');
        const log = addWorklog(
          issue,
          user,
          new Date(input.started ?? Date.now()),
          seconds,
          input.comment ?? '',
        );
        issue.remaining = Math.max(0, issue.remaining - seconds);
        touch(issue, user);
        return worklogJson(issue, log);
      }
      case 'POST /comment': {
        if (!input.body?.trim()) throw new HttpError(400, 'The comment is empty.');
        const created = timestamp(new Date());
        issue.comments.push({
          id: nextId(),
          author: user,
          body: input.body,
          created,
          updated: created,
        });
        touch(issue, user);
        return { id: issue.comments.at(-1)!.id };
      }
      case 'GET /transitions':
        return { transitions: transitions(issue) };
      case 'POST /transitions': {
        const target = transitions(issue).find((t) => t.id === input.transition?.id);
        if (!target) throw new HttpError(400, 'That transition is not available.');
        touch(issue, user, 'status', issue.status.name, target.to.name);
        issue.status = target.to;
        return null;
      }
      case 'PUT /assignee': {
        const next = byIdentity(input);
        touch(issue, user, 'assignee', issue.assignee?.displayName, next?.displayName);
        issue.assignee = next;
        return null;
      }
      case 'GET /watchers':
        return { watchers: watchers(issue).map(person) };
      case 'GET /remotelink':
        return Number(issue.id) % 4
          ? []
          : [{ id: 1, object: { url: 'https://example.com/design', title: 'Design notes' } }];
    }
  }

  if (route === 'GET /rest/agile/1.0/board') {
    const all = projects.map((p) => ({
      id: p.boardId,
      name: `${p.name} board`,
      type: p.boardType,
      location: { projectKey: p.key, projectName: p.name },
    }));
    return { ...page(all, query), isLast: true };
  }
  if ((m = /^GET \/rest\/agile\/1\.0\/board\/(\d+)\/(configuration|sprint|issue)$/.exec(route))) {
    const project = projects.find((p) => p.boardId === Number(m![1]));
    if (!project) throw new HttpError(404, 'No such board.');
    if (m[2] === 'configuration') {
      return {
        columnConfig: {
          columns: STATUSES.map((s) => ({ name: s.name, statuses: [{ id: s.id }] })),
        },
      };
    }
    if (m[2] === 'sprint') {
      const found = sprints.filter((s) => s.boardId === project.boardId);
      return { ...page(found, query), isLast: true };
    }
    return issuePage(
      issues.filter((i) => i.project === project && i.type.name !== 'Epic'),
      query,
      base,
    );
  }
  if ((m = /^GET \/rest\/agile\/1\.0\/sprint\/(\d+)\/issue$/.exec(route))) {
    return issuePage(sprintIssues(Number(m[1])), query, base);
  }
  throw new HttpError(404, `The demo Jira has no ${route}.`);
}

export function createMockJira(): Server {
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const base = `http://${req.headers.host}`;
    const url = new URL(req.url ?? '/', base);
    try {
      const auth = authenticate(req);
      const attachment = /^\/secure\/attachment\/(\d+)\//.exec(url.pathname)?.[1];
      if (attachment) {
        const file = issues.flatMap((i) => i.attachments).find((a) => a.id === attachment);
        if (!file) throw new HttpError(404, 'No such attachment.');
        res.writeHead(200, { 'content-type': file.mimeType });
        return res.end(file.content);
      }
      const raw = req.method === 'GET' ? '' : (await readBody(req)).toString();
      const input = (raw ? JSON.parse(raw) : {}) as Input;
      const result = jiraRoute(
        req.method ?? 'GET',
        url.pathname,
        url.searchParams,
        input,
        auth,
        base,
      );
      if (result === null) {
        res.writeHead(204);
        return res.end();
      }
      return sendJson(res, req.method === 'POST' ? 201 : 200, result);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 400;
      return sendJson(res, status, { errorMessages: [(error as Error).message] });
    }
  });
}
