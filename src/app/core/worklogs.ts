import { Injectable, inject } from '@angular/core';
import { Api } from './api';
import { CacheStore } from './cache';
import { isoDay, userId } from './format';
import { Jira } from './jira';
import { SessionStore } from './session';
import { Issue, RawWorklog, Worklog } from './types';

/** Logged time from Jira's work logs, which include time entered through Tempo. */
@Injectable({ providedIn: 'root' })
export class Worklogs {
  private readonly api = inject(Api);
  private readonly jira = inject(Jira);
  private readonly cache = inject(CacheStore);
  private readonly session = inject(SessionStore);

  /** Whether the work log that came with the issue is all of it. Jira cuts long ones short. */
  isComplete(issue: Issue): boolean {
    const log = issue.fields.worklog;
    return !!log && log.total <= log.worklogs.length;
  }

  /** Changes when the issue does, so a long work log is only downloaded again after an update. */
  listKey(issue: Issue): string {
    return `issue:${issue.key}:worklogs:${issue.fields.updated}`;
  }

  async fetchAll(key: string): Promise<RawWorklog[]> {
    const all: RawWorklog[] = [];
    let total: number;
    do {
      const page = await this.api.jira<{ worklogs: RawWorklog[]; total: number }>(
        `/rest/api/2/issue/${encodeURIComponent(key)}/worklog?startAt=${all.length}&maxResults=1000`,
      );
      if (!page.worklogs.length) {
        break;
      }
      all.push(...page.worklogs);
      total = page.total;
    } while (all.length < total);
    return all;
  }

  /** Newest first. */
  forIssue(issue: Issue, raw: RawWorklog[]): Worklog[] {
    return raw
      .map((entry) => this.toWorklog(entry, issue))
      .sort((a, b) => b.started.localeCompare(a.started));
  }

  /** Work logged between two local days (inclusive), by the current user or by everyone. */
  async inRange(from: string, to: string, mineOnly: boolean): Promise<Worklog[]> {
    const author = mineOnly ? ' AND worklogAuthor = currentUser()' : '';
    const { issues } = await this.jira.searchAll(
      `worklogDate >= "${from}" AND worklogDate <= "${to}"${author} ORDER BY updated DESC`,
      ['summary', 'updated', 'worklog'],
    );
    const logs: Worklog[] = [];
    // Search results carry the first 20 work logs; only longer lists need another request.
    for (let i = 0; i < issues.length; i += 5) {
      const batch = issues.slice(i, i + 5).map(async (issue) => {
        const raw = this.isComplete(issue)
          ? issue.fields.worklog!.worklogs
          : await this.cache.fetch(this.listKey(issue), () => this.fetchAll(issue.key));
        return raw.map((entry) => this.toWorklog(entry, issue));
      });
      logs.push(...(await Promise.all(batch)).flat());
    }
    const me = this.session.userId();
    return logs
      .filter((log) => !mineOnly || log.authorId === me)
      .filter((log) => log.day >= from && log.day <= to)
      .sort((a, b) => a.started.localeCompare(b.started));
  }

  private toWorklog(raw: RawWorklog, issue: Issue): Worklog {
    return {
      id: raw.id,
      issueId: issue.id,
      issueKey: issue.key,
      summary: issue.fields.summary,
      authorId: userId(raw.author),
      authorName: raw.author?.displayName ?? 'Unknown user',
      started: raw.started,
      day: isoDay(new Date(raw.started)),
      seconds: raw.timeSpentSeconds,
      comment: raw.comment ?? '',
    };
  }
}
