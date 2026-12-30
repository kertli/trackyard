import { Injectable, inject } from '@angular/core';
import { Api } from './api';
import { CacheStore } from './cache';
import { Credentials, Session, SessionStore } from './session';
import {
  Board,
  BoardColumn,
  Issue,
  JiraUser,
  Named,
  Project,
  RemoteLink,
  SearchPage,
  ServerInfo,
  Sprint,
  Transition,
} from './types';

export const LIST_FIELDS = [
  'summary',
  'status',
  'priority',
  'issuetype',
  'project',
  'assignee',
  'reporter',
  'created',
  'updated',
  'duedate',
  'timespent',
  'timeestimate',
  'timeoriginalestimate',
];

export interface NewIssue {
  projectKey: string;
  issueTypeId: string;
  summary: string;
  description: string;
  priorityId: string;
  assignToMe: boolean;
}

interface Page<T> {
  values: T[];
  isLast?: boolean;
}

const encode = encodeURIComponent;

@Injectable({ providedIn: 'root' })
export class Jira {
  private readonly api = inject(Api);
  private readonly cache = inject(CacheStore);
  private readonly session = inject(SessionStore);

  async connect(credentials: Credentials, remember: boolean): Promise<Session> {
    const [user, info] = await Promise.all([
      this.api.jira<JiraUser>('/rest/api/2/myself', {}, credentials),
      this.api.jira<ServerInfo>('/rest/api/2/serverInfo', {}, credentials),
    ]);
    return {
      ...credentials,
      remember,
      user,
      cloud: info.deploymentType === 'Cloud',
      serverTitle: info.serverTitle,
    };
  }

  async search(
    jql: string,
    fields = LIST_FIELDS,
    pageSize = 50,
    pageToken?: string,
  ): Promise<SearchPage> {
    const query = `jql=${encode(jql)}&fields=${fields.join(',')}&maxResults=${pageSize}`;
    // Jira Cloud replaced `/search` with a token-paginated endpoint that reports no total.
    if (this.session.session()?.cloud) {
      const token = pageToken ? `&nextPageToken=${encode(pageToken)}` : '';
      const page = await this.api.jira<{ issues: Issue[]; nextPageToken?: string }>(
        `/rest/api/2/search/jql?${query}${token}`,
      );
      return { issues: page.issues, next: page.nextPageToken };
    }
    const startAt = Number(pageToken ?? 0);
    const page = await this.api.jira<{ issues: Issue[]; total: number }>(
      `/rest/api/2/search?${query}&startAt=${startAt}`,
    );
    const end = startAt + page.issues.length;
    return {
      issues: page.issues,
      total: page.total,
      next: page.issues.length && end < page.total ? String(end) : undefined,
    };
  }

  async searchAll(jql: string, fields = LIST_FIELDS, limit = 500): Promise<SearchPage> {
    let page = await this.search(jql, fields, 100);
    const issues = [...page.issues];
    while (page.next && issues.length < limit) {
      page = await this.search(jql, fields, 100, page.next);
      issues.push(...page.issues);
    }
    return { issues, total: page.total, next: page.next };
  }

  issue(key: string): Promise<Issue> {
    return this.api.jira<Issue>(
      `/rest/api/2/issue/${encode(key)}?expand=renderedFields,names,changelog,transitions`,
    );
  }

  remoteLinks(key: string): Promise<RemoteLink[]> {
    return this.api.jira<RemoteLink[]>(`/rest/api/2/issue/${encode(key)}/remotelink`);
  }

  async watchers(key: string): Promise<JiraUser[]> {
    const result = await this.api.jira<{ watchers?: JiraUser[] }>(
      `/rest/api/2/issue/${encode(key)}/watchers`,
    );
    return result.watchers ?? [];
  }

  projects(): Promise<Project[]> {
    return this.api.jira<Project[]>('/rest/api/2/project?expand=lead,description');
  }

  project(key: string): Promise<Project> {
    return this.api.jira<Project>(`/rest/api/2/project/${encode(key)}`);
  }

  priorities(): Promise<Named[]> {
    return this.api.jira<Named[]>('/rest/api/2/priority');
  }

  assignableUsers(issueKey: string): Promise<JiraUser[]> {
    return this.api.jira<JiraUser[]>(
      `/rest/api/2/user/assignable/search?issueKey=${encode(issueKey)}&maxResults=100`,
    );
  }

  async boards(): Promise<Board[]> {
    return this.allValues<Board>('/rest/agile/1.0/board?');
  }

  async boardColumns(boardId: number): Promise<BoardColumn[]> {
    const config = await this.api.jira<{ columnConfig: { columns: BoardColumn[] } }>(
      `/rest/agile/1.0/board/${boardId}/configuration`,
    );
    return config.columnConfig.columns;
  }

  sprints(boardId: number): Promise<Sprint[]> {
    return this.allValues<Sprint>(`/rest/agile/1.0/board/${boardId}/sprint?`);
  }

  async agileIssues(path: `board/${number}` | `sprint/${number}`): Promise<Issue[]> {
    const issues: Issue[] = [];
    let total: number;
    do {
      const page = await this.api.jira<{ issues: Issue[]; total: number }>(
        `/rest/agile/1.0/${path}/issue?startAt=${issues.length}&maxResults=100&fields=${LIST_FIELDS.join(',')}`,
      );
      if (!page.issues.length) {
        break;
      }
      issues.push(...page.issues);
      total = page.total;
    } while (issues.length < total && issues.length < 500);
    return issues;
  }

  async transitions(key: string): Promise<Transition[]> {
    const result = await this.api.jira<{ transitions: Transition[] }>(
      `/rest/api/2/issue/${encode(key)}/transitions`,
    );
    return result.transitions;
  }

  async transition(key: string, transitionId: string): Promise<void> {
    await this.api.jira(`/rest/api/2/issue/${encode(key)}/transitions`, {
      method: 'POST',
      body: { transition: { id: transitionId } },
    });
    this.changed(key);
  }

  async addComment(key: string, body: string): Promise<void> {
    await this.api.jira(`/rest/api/2/issue/${encode(key)}/comment`, {
      method: 'POST',
      body: { body },
    });
    this.changed(key);
  }

  async logWork(key: string, seconds: number, started: string, comment: string): Promise<void> {
    await this.api.jira(`/rest/api/2/issue/${encode(key)}/worklog`, {
      method: 'POST',
      body: { timeSpentSeconds: seconds, started, comment },
    });
    this.changed(key, 'worklogs:');
  }

  async assign(key: string, user: JiraUser | null): Promise<void> {
    const body = this.session.session()?.cloud
      ? { accountId: user?.accountId ?? null }
      : { name: user?.name ?? null };
    await this.api.jira(`/rest/api/2/issue/${encode(key)}/assignee`, { method: 'PUT', body });
    this.changed(key);
  }

  async update(key: string, fields: Record<string, unknown>): Promise<void> {
    await this.api.jira(`/rest/api/2/issue/${encode(key)}`, { method: 'PUT', body: { fields } });
    this.changed(key);
  }

  async create(issue: NewIssue): Promise<string> {
    const session = this.session.session();
    const me = session?.cloud
      ? { accountId: session.user.accountId }
      : { name: session?.user.name };
    const created = await this.api.jira<{ key: string }>('/rest/api/2/issue', {
      method: 'POST',
      body: {
        fields: {
          project: { key: issue.projectKey },
          issuetype: { id: issue.issueTypeId },
          summary: issue.summary,
          description: issue.description,
          ...(issue.priorityId && { priority: { id: issue.priorityId } }),
          ...(issue.assignToMe && { assignee: me }),
        },
      },
    });
    this.changed(created.key);
    return created.key;
  }

  /** Marks what a change made outdated. Nothing is refetched until it is on screen. */
  private changed(key: string, ...also: string[]): void {
    this.cache.invalidate(`issue:${key}:data`, 'search:', 'agile:', ...also);
  }

  private async allValues<T>(path: string): Promise<T[]> {
    const values: T[] = [];
    let page: Page<T>;
    do {
      page = await this.api.jira<Page<T>>(`${path}&startAt=${values.length}&maxResults=50`);
      values.push(...page.values);
    } while (page.isLast === false && page.values.length && values.length < 500);
    return values;
  }
}
