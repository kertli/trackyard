import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cachedResource } from '../core/cached-resource';
import { addDays, isoDay, weekStart } from '../core/format';
import { Worklogs } from '../core/worklogs';
import { Avatar, DurationPipe } from '../shared/badges';
import { buildSheet, toCsv } from '../core/timesheet';

@Component({
  selector: 'app-timesheet-page',
  imports: [DatePipe, RouterLink, Avatar, DurationPipe],
  template: `
    <div class="page">
      <div class="page-head">
        <h1>Timesheet</h1>
        <div class="toolbar">
          <button type="button" class="btn" aria-label="Previous week" (click)="move(-7)">‹</button>
          <strong>{{ start() | date: 'd MMM' }} – {{ end() | date: 'd MMM y' }}</strong>
          <button type="button" class="btn" aria-label="Next week" (click)="move(7)">›</button>
          <button type="button" class="btn" (click)="today()">This week</button>
          <button type="button" class="btn" [attr.aria-pressed]="mine()" (click)="mine.set(true)">
            My time
          </button>
          <button type="button" class="btn" [attr.aria-pressed]="!mine()" (click)="mine.set(false)">
            Everyone
          </button>
          <button type="button" class="btn" [disabled]="!sheet().rows.length" (click)="download()">
            <span class="material-icons" aria-hidden="true">download</span> CSV
          </button>
        </div>
      </div>

      @if (logs.error()) {
        <p class="error" role="alert">{{ logs.error() }}</p>
      }

      <section class="panel">
        <table class="grid">
          <thead>
            <tr>
              <th>{{ mine() ? 'Issue' : 'Person / issue' }}</th>
              @for (day of days(); track day.id) {
                <th class="num">{{ day.date | date: 'EEE d' }}</th>
              }
              <th class="num">Total</th>
            </tr>
          </thead>
          <tbody>
            @for (row of sheet().rows; track row.id) {
              <tr [class.person]="!row.issueKey">
                <td>
                  @if (row.issueKey) {
                    <a [routerLink]="['/issue', row.issueKey]">{{ row.issueKey }}</a>
                    {{ row.label }}
                  } @else {
                    <app-avatar [name]="row.label" /><strong>{{ row.label }}</strong>
                  }
                </td>
                @for (day of days(); track day.id) {
                  <td class="num" [title]="row.notes[day.id] ?? ''">
                    {{ row.days[day.id] | duration }}
                  </td>
                }
                <td class="num">
                  <strong>{{ row.total | duration }}</strong>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="9" class="empty">
                  {{ logs.loading() ? 'Collecting work logs…' : 'No time logged this week.' }}
                </td>
              </tr>
            }
          </tbody>
          @if (sheet().rows.length) {
            <tfoot>
              <tr>
                <th>Total</th>
                @for (day of days(); track day.id) {
                  <th class="num">{{ sheet().days[day.id] | duration }}</th>
                }
                <th class="num">{{ sheet().total | duration }}</th>
              </tr>
            </tfoot>
          }
        </table>
      </section>
      <p class="muted">Hover a cell to see the work log descriptions.</p>
    </div>
  `,
  styles: `
    .panel {
      overflow-x: auto;
    }
    .person {
      background: var(--head);
    }
  `,
})
export class TimesheetPage {
  private readonly worklogs = inject(Worklogs);

  protected readonly start = signal(weekStart(new Date()));
  protected readonly mine = signal(true);
  protected readonly end = computed(() => addDays(this.start(), 6));
  protected readonly days = computed(() =>
    Array.from({ length: 7 }, (_, i) => {
      const date = addDays(this.start(), i);
      return { date, id: isoDay(date) };
    }),
  );

  protected readonly logs = cachedResource(() => {
    const from = isoDay(this.start());
    const to = isoDay(this.end());
    const mine = this.mine();
    return {
      key: `worklogs:${mine ? 'mine' : 'all'}:${from}`,
      load: () => this.worklogs.inRange(from, to, mine),
    };
  });

  protected readonly sheet = computed(() => buildSheet(this.logs.data() ?? [], !this.mine()));

  protected move(days: number): void {
    this.start.update((date) => addDays(date, days));
  }

  protected today(): void {
    this.start.set(weekStart(new Date()));
  }

  protected download(): void {
    const url = URL.createObjectURL(
      new Blob([toCsv(this.logs.data() ?? [])], { type: 'text/csv' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `timesheet-${isoDay(this.start())}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
