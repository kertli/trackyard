import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Router } from '@angular/router';
import { errorText } from '../core/api';
import { cachedResource } from '../core/cached-resource';
import { Jira } from '../core/jira';
import { Issue } from '../core/types';
import { GroupBy, IssueTable } from '../shared/issue-table';

const DEFAULT_JQL = 'created >= -90d ORDER BY updated DESC';

@Component({
  selector: 'app-search-page',
  imports: [IssueTable],
  template: `
    <div class="page">
      <div class="page-head">
        <h1>Issues</h1>
        <label>
          Group by
          <select class="select" (change)="groupBy.set($any($event.target).value)">
            <option value="none">Nothing</option>
            <option value="status">Status</option>
            <option value="project">Project</option>
            <option value="priority">Priority</option>
            <option value="assignee">Assignee</option>
          </select>
        </label>
      </div>

      <div class="toolbar filters">
        @for (filter of filters; track filter.name) {
          <button
            type="button"
            class="btn"
            [attr.aria-pressed]="filter.jql === query()"
            (click)="run(filter.jql)"
          >
            {{ filter.name }}
          </button>
        }
      </div>

      <form class="toolbar" (submit)="submit($event)">
        <input
          class="text-input jql"
          aria-label="JQL query"
          spellcheck="false"
          [value]="draft()"
          (input)="draft.set($any($event.target).value)"
        />
        <button type="submit" class="btn primary">Search</button>
      </form>

      @if (first.error() || moreError()) {
        <p class="error" role="alert">{{ first.error() || moreError() }}</p>
      }

      <section class="panel">
        <h2>
          <span>
            @if (first.data()) {
              {{ issues().length }}
              @if (first.data()?.total !== undefined) {
                of {{ first.data()?.total }}
              }
              issues
            } @else {
              {{ first.loading() ? 'Searching…' : 'Results' }}
            }
          </span>
        </h2>
        @if (first.data()) {
          <app-issue-table [issues]="issues()" [groupBy]="groupBy()" />
        }
        @if (next()) {
          <div class="body">
            <button type="button" class="btn" [disabled]="loadingMore()" (click)="more()">
              Load more
            </button>
          </div>
        }
      </section>
    </div>
  `,
  styles: `
    .filters {
      margin-bottom: 8px;
    }
    form {
      margin-bottom: 14px;
    }
    .jql {
      flex: 1;
      font-family: Consolas, monospace;
    }
  `,
})
export class SearchPageComponent {
  private readonly jira = inject(Jira);
  private readonly router = inject(Router);

  /** Bound from the `?jql=` query parameter. */
  readonly jql = input<string>();

  protected readonly filters = [
    { name: 'Recent', jql: DEFAULT_JQL },
    {
      name: 'My open',
      jql: 'assignee = currentUser() AND statusCategory != Done ORDER BY priority DESC',
    },
    { name: 'Reported by me', jql: 'reporter = currentUser() ORDER BY created DESC' },
    { name: 'Watching', jql: 'watcher = currentUser() ORDER BY updated DESC' },
    { name: 'In current sprints', jql: 'sprint in openSprints() ORDER BY status ASC' },
    {
      name: 'Done lately',
      jql: 'statusCategory = Done AND updated >= -14d ORDER BY updated DESC',
    },
  ];

  protected readonly query = computed(() => this.jql() || DEFAULT_JQL);
  protected readonly draft = linkedSignal(() => this.query());
  protected readonly groupBy = signal<GroupBy>('none');

  protected readonly first = cachedResource(() => {
    const jql = this.query();
    return { key: `search:${jql}`, load: () => this.jira.search(jql) };
  });

  private readonly extra = linkedSignal({
    source: () => this.first.data(),
    computation: () => ({ issues: [] as Issue[], next: this.first.data()?.next }),
  });
  protected readonly issues = computed(() => [
    ...(this.first.data()?.issues ?? []),
    ...this.extra().issues,
  ]);
  protected readonly next = computed(() => this.extra().next);
  protected readonly loadingMore = signal(false);
  protected readonly moreError = signal('');

  protected submit(event: Event): void {
    event.preventDefault();
    this.run(this.draft().trim());
  }

  protected run(jql: string): void {
    this.moreError.set('');
    if (jql === this.query()) {
      this.first.reload();
    } else {
      void this.router.navigate(['/search'], { queryParams: { jql } });
    }
  }

  protected async more(): Promise<void> {
    const jql = this.query();
    const page = this.first.data();
    this.loadingMore.set(true);
    this.moreError.set('');
    try {
      const result = await this.jira.search(jql, undefined, 50, this.next());
      // Ignore the page if the query or first page changed while it was loading.
      if (page === this.first.data()) {
        this.extra.update((e) => ({ issues: [...e.issues, ...result.issues], next: result.next }));
      }
    } catch (error) {
      this.moreError.set(errorText(error));
    } finally {
      this.loadingMore.set(false);
    }
  }
}
