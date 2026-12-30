import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cachedResource } from '../core/cached-resource';
import { addDays, isoDay, weekStart } from '../core/format';
import { Jira } from '../core/jira';
import { SessionStore } from '../core/session';
import { Worklogs } from '../core/worklogs';
import { DurationPipe } from '../shared/badges';
import { GroupBy, IssueTable } from '../shared/issue-table';

@Component({
  selector: 'app-dashboard-page',
  imports: [DatePipe, RouterLink, DurationPipe, IssueTable],
  template: `
    <div class="page">
      <div class="page-head">
        <h1>My work</h1>
        <span class="muted">Signed in as {{ session.session()?.user?.displayName }}</span>
      </div>

      <div class="tiles">
        <div class="panel tile">
          <strong>{{ open().length }}</strong><span>open and assigned to me</span>
        </div>
        <div class="panel tile">
          <strong>{{ inProgress() }}</strong><span>in progress</span>
        </div>
        <div class="panel tile" [class.alert]="overdue()">
          <strong>{{ overdue() }}</strong><span>overdue</span>
        </div>
        <div class="panel tile">
          <strong>{{ (weekTotal() | duration) || '0h' }}</strong><span>logged this week</span>
        </div>
      </div>

      <div class="columns">
        <section class="panel">
          <h2>
            Assigned to me
            <span class="toolbar">
              <input
                class="text-input"
                type="search"
                placeholder="Filter…"
                aria-label="Filter assigned issues"
                [value]="filter()"
                (input)="filter.set($any($event.target).value)"
              />
              <label>
                Group by
                <select class="select" (change)="groupBy.set($any($event.target).value)">
                  <option value="none">Nothing</option>
                  <option value="status">Status</option>
                  <option value="project">Project</option>
                  <option value="priority">Priority</option>
                </select>
              </label>
              <label>
                <input type="checkbox" (change)="showDone.set($any($event.target).checked)" /> Done
              </label>
            </span>
          </h2>
          @if (assigned.error()) {
            <p class="body error" role="alert">{{ assigned.error() }}</p>
          }
          @if (assigned.data()) {
            <app-issue-table [issues]="visible()" [groupBy]="groupBy()" />
            @if (assigned.data()?.next) {
              <p class="body muted">
                Showing the latest {{ assigned.data()?.issues?.length }}. Use
                <a routerLink="/search">Issues</a> to see more.
              </p>
            }
          } @else if (assigned.loading()) {
            <p class="body muted">Fetching your issues…</p>
          }
        </section>

        <aside>
          <section class="panel">
            <h2>
              My time this week
              <a routerLink="/timesheet">Timesheet</a>
            </h2>
            <div class="body">
              @if (week.error()) {
                <p class="error">{{ week.error() }}</p>
              }
              @for (day of days(); track day.id) {
                <div class="day">
                  <span>{{ day.date | date: 'EEE d' }}</span>
                  <div class="bar"><i [style.width.%]="day.percent"></i></div>
                  <span class="muted">{{ day.seconds | duration }}</span>
                </div>
              }
            </div>
          </section>

          <section class="panel">
            <h2>Recently logged</h2>
            <table class="grid">
              <tbody>
                @for (log of recent(); track log.id) {
                  <tr>
                    <td>
                      <a [routerLink]="['/issue', log.issueKey]">{{ log.issueKey }}</a>
                      <div class="muted">{{ log.comment || log.summary }}</div>
                    </td>
                    <td class="num">{{ log.seconds | duration }}</td>
                  </tr>
                } @empty {
                  <tr>
                    <td class="empty">Nothing logged this week.</td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
        </aside>
      </div>
    </div>
  `,
  styles: `
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 14px;
    }
    .tile {
      display: grid;
      padding: 10px 14px;
    }
    .tile strong {
      font-size: 24px;
    }
    .tile.alert strong {
      color: var(--bad);
    }
    .columns {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 300px;
      align-items: start;
      gap: 14px;
    }
    h2 label {
      font-weight: 400;
    }
    .day {
      display: grid;
      grid-template-columns: 52px 1fr 52px;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
    }
    @media (width <= 1100px) {
      .columns {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class DashboardPage {
  private readonly jira = inject(Jira);
  private readonly worklogs = inject(Worklogs);
  protected readonly session = inject(SessionStore);

  protected readonly filter = signal('');
  protected readonly groupBy = signal<GroupBy>('none');
  protected readonly showDone = signal(false);

  private readonly today = isoDay(new Date());
  private readonly monday = weekStart(new Date());

  protected readonly assigned = cachedResource(() => {
    const done = this.showDone() ? '' : ' AND statusCategory != Done';
    const jql = `assignee = currentUser()${done} ORDER BY updated DESC`;
    return { key: `search:assigned:${done}`, load: () => this.jira.searchAll(jql) };
  });

  protected readonly week = cachedResource(() => {
    const from = isoDay(this.monday);
    const to = isoDay(addDays(this.monday, 6));
    return {
      key: `worklogs:mine:${from}`,
      load: () => this.worklogs.inRange(from, to, true),
    };
  });

  private readonly issues = computed(() => this.assigned.data()?.issues ?? []);
  protected readonly open = computed(() =>
    this.issues().filter((i) => i.fields.status.statusCategory.key !== 'done'),
  );
  protected readonly inProgress = computed(
    () => this.open().filter((i) => i.fields.status.statusCategory.key === 'indeterminate').length,
  );
  protected readonly overdue = computed(
    () => this.open().filter((i) => i.fields.duedate && i.fields.duedate < this.today).length,
  );
  protected readonly visible = computed(() => {
    const text = this.filter().trim().toLowerCase();
    if (!text) {
      return this.issues();
    }
    return this.issues().filter((i) =>
      `${i.key} ${i.fields.summary} ${i.fields.status.name}`.toLowerCase().includes(text),
    );
  });

  protected readonly weekTotal = computed(() =>
    (this.week.data() ?? []).reduce((sum, log) => sum + log.seconds, 0),
  );
  protected readonly days = computed(() => {
    const logs = this.week.data() ?? [];
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(this.monday, i);
      const id = isoDay(date);
      const seconds = logs.filter((l) => l.day === id).reduce((sum, l) => sum + l.seconds, 0);
      // A full bar is an eight hour day.
      return { id, date, seconds, percent: Math.min(100, (seconds / 28800) * 100) };
    });
  });
  protected readonly recent = computed(() => (this.week.data() ?? []).slice(-6).reverse());
}
