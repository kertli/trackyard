import { DatePipe } from '@angular/common';
import { Component, computed, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isoDay } from '../core/format';
import { Issue } from '../core/types';
import { Avatar, DurationPipe, PriorityLabel, StatusBadge, TypeIcon } from './badges';

type Column = 'key' | 'summary' | 'status' | 'priority' | 'assignee' | 'due' | 'spent' | 'updated';
export type GroupBy = 'none' | 'status' | 'project' | 'priority' | 'assignee';

const PRIORITY_ORDER = ['highest', 'high', 'medium', 'low', 'lowest'];

function sortValue(issue: Issue, column: Column): string | number {
  const f = issue.fields;
  switch (column) {
    case 'key':
      return issue.key.replace(/\d+$/, (n) => n.padStart(8, '0'));
    case 'summary':
      return f.summary.toLowerCase();
    case 'status':
      return f.status.name;
    case 'priority': {
      const rank = PRIORITY_ORDER.indexOf(f.priority?.name.toLowerCase() ?? '');
      return rank < 0 ? PRIORITY_ORDER.length : rank;
    }
    case 'assignee':
      return f.assignee?.displayName ?? '~';
    case 'due':
      return f.duedate ?? '~';
    case 'spent':
      return f.timespent ?? 0;
    case 'updated':
      return f.updated;
  }
}

@Component({
  selector: 'app-issue-table',
  imports: [DatePipe, RouterLink, Avatar, DurationPipe, PriorityLabel, StatusBadge, TypeIcon],
  template: `
    <table class="grid">
      <thead>
        <tr>
          @for (column of columns; track column.id) {
            <th
              [class.num]="column.id === 'spent'"
              [attr.aria-sort]="
                sort().column === column.id ? (sort().asc ? 'ascending' : 'descending') : null
              "
            >
              <button type="button" (click)="sortBy(column.id)">
                {{ column.label }}
                @if (sort().column === column.id) {
                  <span aria-hidden="true">{{ sort().asc ? '▲' : '▼' }}</span>
                }
              </button>
            </th>
          }
        </tr>
      </thead>
      @for (group of groups(); track group.name) {
        <tbody>
          @if (groupBy() !== 'none') {
            <tr class="group">
              <th colspan="8">{{ group.name }} ({{ group.issues.length }})</th>
            </tr>
          }
          @for (issue of group.issues; track issue.id) {
            <tr>
              <td class="nowrap">
                <app-type-icon [type]="issue.fields.issuetype" />
                <a [routerLink]="['/issue', issue.key]">{{ issue.key }}</a>
              </td>
              <td class="summary">
                <a [routerLink]="['/issue', issue.key]">{{ issue.fields.summary }}</a>
              </td>
              <td><app-status [status]="issue.fields.status" /></td>
              <td><app-priority [priority]="issue.fields.priority" /></td>
              <td class="nowrap">
                @if (issue.fields.assignee; as user) {
                  <app-avatar [name]="user.displayName" />{{ user.displayName }}
                } @else {
                  <span class="muted">Unassigned</span>
                }
              </td>
              <td class="nowrap" [class.overdue]="overdue(issue)">
                {{ issue.fields.duedate | date: 'd MMM' }}
              </td>
              <td class="num" [title]="'Remaining: ' + (issue.fields.timeestimate | duration)">
                {{ issue.fields.timespent | duration }}
              </td>
              <td class="nowrap muted">{{ issue.fields.updated | date: 'd MMM HH:mm' }}</td>
            </tr>
          }
        </tbody>
      } @empty {
        <tbody>
          <tr>
            <td colspan="8" class="empty">No issues to show.</td>
          </tr>
        </tbody>
      }
    </table>
  `,
  styles: `
    :host {
      display: block;
      overflow-x: auto;
    }
    .summary {
      min-width: 220px;
      width: 100%;
    }
    .overdue {
      color: var(--bad);
      font-weight: 700;
    }
  `,
})
export class IssueTable {
  readonly issues = input.required<Issue[]>();
  readonly groupBy = input<GroupBy>('none');
  /** Keeps the server's order (e.g. a JQL `ORDER BY`) until a column header is clicked. */
  protected readonly sort = signal<{ column: Column | null; asc: boolean }>({
    column: null,
    asc: true,
  });
  protected readonly today = isoDay(new Date());

  protected readonly columns: { id: Column; label: string }[] = [
    { id: 'key', label: 'Key' },
    { id: 'summary', label: 'Summary' },
    { id: 'status', label: 'Status' },
    { id: 'priority', label: 'Priority' },
    { id: 'assignee', label: 'Assignee' },
    { id: 'due', label: 'Due' },
    { id: 'spent', label: 'Logged' },
    { id: 'updated', label: 'Updated' },
  ];

  private readonly sorted = linkedSignal(() => {
    const { column, asc } = this.sort();
    if (!column) {
      return this.issues();
    }
    return [...this.issues()].sort((a, b) => {
      const x = sortValue(a, column);
      const y = sortValue(b, column);
      return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1);
    });
  });

  protected readonly groups = computed(() => {
    const by = this.groupBy();
    const groups = new Map<string, Issue[]>();
    for (const issue of this.sorted()) {
      const f = issue.fields;
      const name =
        by === 'status'
          ? f.status.name
          : by === 'project'
            ? f.project.name
            : by === 'priority'
              ? (f.priority?.name ?? 'No priority')
              : by === 'assignee'
                ? (f.assignee?.displayName ?? 'Unassigned')
                : '';
      const group = groups.get(name);
      if (group) {
        group.push(issue);
      } else {
        groups.set(name, [issue]);
      }
    }
    return [...groups].map(([name, issues]) => ({ name, issues }));
  });

  protected sortBy(column: Column): void {
    this.sort.update((s) => ({ column, asc: s.column === column ? !s.asc : true }));
  }

  protected overdue(issue: Issue): boolean {
    const { duedate, status } = issue.fields;
    return !!duedate && duedate < this.today && status.statusCategory.key !== 'done';
  }
}
