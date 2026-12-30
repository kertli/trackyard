import { DatePipe, JsonPipe } from '@angular/common';
import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { cachedResource } from '../core/cached-resource';
import { fieldText, userId } from '../core/format';
import { Jira } from '../core/jira';
import { SessionStore } from '../core/session';
import { Attachment, IssueRef, JiraUser, Transition } from '../core/types';
import { Worklogs } from '../core/worklogs';
import { Avatar, DurationPipe, PriorityLabel, StatusBadge, TypeIcon } from '../shared/badges';
import { EditIssueDialog } from '../shared/edit-issue-dialog';
import { LogWorkDialog } from '../shared/log-work-dialog';
import { RichTextPipe } from '../shared/rich-text';

/** Fields shown in dedicated places; everything else with a value is listed under Details. */
const SHOWN_ELSEWHERE = new Set([
  'summary',
  'description',
  'status',
  'priority',
  'issuetype',
  'project',
  'assignee',
  'reporter',
  'creator',
  'created',
  'updated',
  'duedate',
  'resolutiondate',
  'resolution',
  'labels',
  'components',
  'fixVersions',
  'versions',
  'environment',
  'comment',
  'worklog',
  'attachment',
  'subtasks',
  'issuelinks',
  'parent',
  'votes',
  'watches',
  'timespent',
  'timeestimate',
  'timeoriginalestimate',
  'aggregatetimespent',
  'aggregatetimeestimate',
  'aggregatetimeoriginalestimate',
  'timetracking',
  'progress',
  'aggregateprogress',
  'workratio',
  'lastViewed',
  'statuscategorychangedate',
  'thumbnail',
]);

@Component({
  selector: 'app-issue-page',
  imports: [
    DatePipe,
    JsonPipe,
    RouterLink,
    MatMenuModule,
    MatTabsModule,
    Avatar,
    DurationPipe,
    PriorityLabel,
    StatusBadge,
    TypeIcon,
    RichTextPipe,
  ],
  templateUrl: './issue.html',
  styleUrl: './issue.scss',
})
export class IssuePage {
  private readonly jira = inject(Jira);
  private readonly api = inject(Api);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly worklogs = inject(Worklogs);
  protected readonly session = inject(SessionStore);

  /** Bound from the route. */
  readonly key = input.required<string>();

  protected readonly issue = cachedResource(() => {
    const key = this.key();
    return { key: `issue:${key}:data`, load: () => this.jira.issue(key) };
  });
  // The work log comes with the issue, so only one too long for that is requested separately.
  protected readonly longLog = cachedResource(() => {
    const issue = this.issue.data();
    return issue && !this.worklogs.isComplete(issue)
      ? { key: this.worklogs.listKey(issue), load: () => this.worklogs.fetchAll(issue.key) }
      : undefined;
  });
  protected readonly logs = computed(() => {
    const issue = this.issue.data();
    if (!issue) {
      return undefined;
    }
    const raw = this.worklogs.isComplete(issue)
      ? issue.fields.worklog!.worklogs
      : this.longLog.data();
    return raw && this.worklogs.forIssue(issue, raw);
  });
  // Links wait for the issue, so a wrong key costs a single request.
  protected readonly links = cachedResource(() => {
    const key = this.issue.data()?.key;
    return key
      ? { key: `issue:${key}:remote`, load: () => this.jira.remoteLinks(key), ttl: 600_000 }
      : undefined;
  });
  private readonly watchersWanted = linkedSignal({ source: this.key, computation: () => false });
  protected readonly watchers = cachedResource(() => {
    const key = this.key();
    return this.watchersWanted()
      ? { key: `issue:${key}:watchers`, load: () => this.jira.watchers(key), ttl: 600_000 }
      : undefined;
  });

  private readonly assigneesWanted = linkedSignal({ source: this.key, computation: () => false });
  protected readonly assignees = cachedResource(() => {
    const key = this.key();
    return this.assigneesWanted()
      ? { key: `issue:${key}:assignable`, load: () => this.jira.assignableUsers(key), ttl: 600_000 }
      : undefined;
  });

  protected readonly tab = linkedSignal({ source: this.key, computation: () => 0 });
  protected readonly commentText = linkedSignal({ source: this.key, computation: () => '' });
  protected readonly busy = signal(false);

  protected readonly comments = computed(() => {
    const issue = this.issue.data();
    const rendered = new Map(
      issue?.renderedFields?.comment?.comments.map((c) => [c.id, c.body]) ?? [],
    );
    return (issue?.fields.comment?.comments ?? []).map((c) => ({
      ...c,
      html: rendered.get(c.id),
    }));
  });

  protected readonly history = computed(() =>
    [...(this.issue.data()?.changelog?.histories ?? [])].sort((a, b) =>
      b.created.localeCompare(a.created),
    ),
  );

  protected readonly details = computed(() => {
    const issue = this.issue.data();
    if (!issue) {
      return [];
    }
    return Object.entries(issue.fields)
      .filter(([id]) => !SHOWN_ELSEWHERE.has(id))
      .map(([id, value]) => ({ id, name: issue.names?.[id] ?? id, value: fieldText(value) }))
      .filter((field) => field.value && field.value !== '{}')
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  protected readonly loggedBy = computed(() => {
    const people = new Map<string, { name: string; seconds: number; entries: number }>();
    for (const log of this.logs() ?? []) {
      const person = people.get(log.authorId) ?? { name: log.authorName, seconds: 0, entries: 0 };
      person.seconds += log.seconds;
      person.entries += 1;
      people.set(log.authorId, person);
    }
    return [...people.values()].sort((a, b) => b.seconds - a.seconds);
  });

  protected readonly time = computed(() => {
    const fields = this.issue.data()?.fields;
    const logged = this.logs()?.reduce((sum, l) => sum + l.seconds, 0) ?? fields?.timespent ?? 0;
    const estimate = fields?.timeoriginalestimate ?? 0;
    const remaining = fields?.timeestimate ?? 0;
    const scale = Math.max(estimate, logged + remaining, 1);
    return [
      { label: 'Estimated', seconds: estimate, percent: (estimate / scale) * 100 },
      { label: 'Remaining', seconds: remaining, percent: (remaining / scale) * 100 },
      { label: 'Logged', seconds: logged, percent: (logged / scale) * 100 },
    ];
  });

  protected readonly browseUrl = computed(
    () => `${this.session.session()?.baseUrl}/browse/${this.key()}`,
  );

  constructor() {
    const title = inject(Title);
    effect(() => {
      const issue = this.issue.data();
      title.setTitle(`${this.key()} ${issue?.fields.summary ?? ''} · Trackyard`);
    });
  }

  protected linkLabel(link: { type: { inward: string; outward: string }; inwardIssue?: IssueRef }) {
    return link.inwardIssue ? link.type.inward : link.type.outward;
  }

  protected isMine(user: JiraUser | null | undefined): boolean {
    return userId(user) === this.session.userId();
  }

  protected showWatchers(): void {
    this.watchersWanted.set(true);
  }

  protected loadAssignees(): void {
    this.assigneesWanted.set(true);
  }

  protected transition(transition: Transition): Promise<boolean> {
    return this.run(
      () => this.jira.transition(this.key(), transition.id),
      `Moved to ${transition.to.name}`,
    );
  }

  protected assign(user: JiraUser | null): Promise<boolean> {
    return this.run(
      () => this.jira.assign(this.key(), user),
      user ? `Assigned to ${user.displayName}` : 'Unassigned',
    );
  }

  protected async comment(event: Event): Promise<void> {
    event.preventDefault();
    const text = this.commentText().trim();
    if (text && (await this.run(() => this.jira.addComment(this.key(), text), 'Comment added'))) {
      this.commentText.set('');
    }
  }

  protected logWork(): void {
    this.dialog.open(LogWorkDialog, { data: { key: this.key() }, width: '460px' });
  }

  protected edit(): void {
    this.dialog.open(EditIssueDialog, { data: this.issue.data(), width: '680px' });
  }

  protected async download(attachment: Attachment): Promise<void> {
    await this.run(async () => {
      const url = URL.createObjectURL(await this.api.file(attachment.content));
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    });
  }

  protected size(bytes: number): string {
    return bytes < 1024
      ? `${bytes} B`
      : bytes < 1048576
        ? `${Math.round(bytes / 1024)} KB`
        : `${(bytes / 1048576).toFixed(1)} MB`;
  }

  private async run(action: () => Promise<void>, done?: string): Promise<boolean> {
    this.busy.set(true);
    try {
      await action();
      if (done) {
        this.snack.open(done, undefined, { duration: 2500 });
      }
      return true;
    } catch (error) {
      this.snack.open(errorText(error), 'Dismiss', { duration: 8000 });
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
