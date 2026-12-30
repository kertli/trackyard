import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { errorText } from '../core/api';
import { cachedResource } from '../core/cached-resource';
import { userId } from '../core/format';
import { Jira } from '../core/jira';
import { SessionStore } from '../core/session';
import { BoardColumn, Issue, Status } from '../core/types';
import { Avatar, DurationPipe, PriorityLabel, TypeIcon } from '../shared/badges';

type Lane = BoardColumn & { issues: Issue[] };

@Component({
  selector: 'app-board-page',
  imports: [
    CdkDrag,
    CdkDropList,
    CdkDropListGroup,
    DatePipe,
    RouterLink,
    Avatar,
    DurationPipe,
    PriorityLabel,
    TypeIcon,
  ],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <nav class="muted"><a routerLink="/boards">Boards</a></nav>
          <h1>{{ board()?.name ?? 'Board' }}</h1>
        </div>
        <div class="toolbar">
          <label>
            <input type="checkbox" (change)="onlyMine.set($any($event.target).checked)" />
            Only my issues
          </label>
          @if (board()?.type === 'scrum') {
            <label>
              Sprint
              <select class="select" (change)="chosen.set(+$any($event.target).value)">
                @for (s of sprintOptions(); track s.id) {
                  <option [value]="s.id" [selected]="s.id === sprint()?.id">
                    {{ s.name }} ({{ s.state }})
                  </option>
                }
              </select>
            </label>
          }
        </div>
      </div>

      @if (sprint(); as s) {
        <p class="muted">
          {{ s.startDate | date: 'd MMM' }} – {{ s.endDate | date: 'd MMM y' }}
          @if (s.goal) {
            · Goal: {{ s.goal }}
          }
        </p>
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }

      <div class="board" cdkDropListGroup>
        @for (column of lanes(); track column.name) {
          <section class="lane">
            <h2>
              {{ column.name }} <span class="muted">{{ column.issues.length }}</span>
            </h2>
            <div
              class="cards"
              cdkDropList
              [cdkDropListData]="column"
              (cdkDropListDropped)="drop($event)"
            >
              @for (issue of column.issues; track issue.id) {
                <article class="card" cdkDrag [cdkDragData]="issue">
                  <a [routerLink]="['/issue', issue.key]">{{ issue.fields.summary }}</a>
                  <footer>
                    <app-type-icon [type]="issue.fields.issuetype" />
                    <span class="muted">{{ issue.key }}</span>
                    <app-priority [priority]="issue.fields.priority" />
                    <span class="spacer"></span>
                    <span class="muted">{{ issue.fields.timespent | duration }}</span>
                    <app-avatar [name]="issue.fields.assignee?.displayName ?? ''" />
                  </footer>
                </article>
              }
            </div>
          </section>
        } @empty {
          <p class="muted">Fetching the board…</p>
        }
      </div>
    </div>
  `,
  styles: `
    .board {
      display: flex;
      align-items: stretch;
      gap: 10px;
      overflow-x: auto;
    }
    .lane {
      display: flex;
      flex: 1 0 230px;
      flex-direction: column;
      padding: 8px;
      border-radius: 4px;
      background: var(--head);
    }
    h2 {
      margin: 0 0 8px;
      font-size: 12px;
      text-transform: uppercase;
    }
    .cards {
      flex: 1;
      min-height: 120px;
    }
    .card {
      margin-bottom: 8px;
      padding: 8px;
      border: 1px solid var(--line);
      border-radius: 3px;
      background: var(--panel);
      cursor: grab;
    }
    .card footer {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 8px;
    }
    .card app-avatar {
      margin: 0;
    }
    .spacer {
      flex: 1;
    }
    .cdk-drag-preview {
      box-shadow: 0 6px 18px rgb(0 0 0 / 30%);
    }
    .cdk-drag-placeholder {
      opacity: 0.35;
    }
  `,
})
export class BoardPage {
  private readonly jira = inject(Jira);
  private readonly snack = inject(MatSnackBar);

  /** Bound from the route. */
  readonly id = input.required<string>();

  private readonly me = inject(SessionStore).userId;
  protected readonly onlyMine = signal(false);
  protected readonly chosen = linkedSignal<string, number | null>({
    source: this.id,
    computation: () => null,
  });

  private readonly boards = cachedResource(() => ({
    key: 'boards',
    load: () => this.jira.boards(),
    ttl: 600_000,
  }));
  protected readonly board = computed(() =>
    this.boards.data()?.find((b) => b.id === Number(this.id())),
  );
  private readonly columns = cachedResource(() => {
    const id = Number(this.id());
    return { key: `board:${id}:columns`, load: () => this.jira.boardColumns(id), ttl: 600_000 };
  });
  private readonly sprints = cachedResource(() => {
    const board = this.board();
    return board?.type === 'scrum'
      ? { key: `agile:sprints:${board.id}`, load: () => this.jira.sprints(board.id), ttl: 300_000 }
      : undefined;
  });
  protected readonly sprintOptions = computed(() =>
    [...(this.sprints.data() ?? [])].sort((a, b) => b.id - a.id),
  );
  protected readonly sprint = computed(() => {
    const all = this.sprintOptions();
    return (
      all.find((s) => s.id === this.chosen()) ?? all.find((s) => s.state === 'active') ?? all.at(0)
    );
  });

  private readonly issues = cachedResource(() => {
    const board = this.board();
    if (!board) {
      return undefined;
    }
    if (board.type !== 'scrum') {
      return {
        key: `agile:board:${board.id}`,
        load: () => this.jira.agileIssues(`board/${board.id}`),
      };
    }
    const sprint = this.sprint();
    return (
      sprint && {
        key: `agile:sprint:${sprint.id}`,
        load: () => this.jira.agileIssues(`sprint/${sprint.id}`),
      }
    );
  });

  /** Statuses changed by dragging that Jira has not reported back yet. */
  private readonly moved = linkedSignal({
    source: () => this.issues.data(),
    computation: () => new Map<string, Status>(),
  });

  protected readonly error = computed(
    () => this.boards.error() || this.columns.error() || this.issues.error(),
  );

  protected readonly lanes = computed(() => {
    const issues = this.issues.data();
    const columns = this.columns.data();
    if (!issues || !columns) {
      return [];
    }
    const moved = this.moved();
    const shown = issues
      .map((i) => {
        const status = moved.get(i.key);
        return status ? { ...i, fields: { ...i.fields, status } } : i;
      })
      .filter((i) => !this.onlyMine() || this.isMine(i));
    return columns.map((column) => ({
      ...column,
      issues: shown.filter((i) => column.statuses.some((s) => s.id === i.fields.status.id)),
    }));
  });

  private isMine(issue: Issue): boolean {
    return userId(issue.fields.assignee) === this.me();
  }

  protected async drop(event: CdkDragDrop<Lane, Lane, Issue>): Promise<void> {
    const issue = event.item.data;
    const column = event.container.data;
    if (column.statuses.some((s) => s.id === issue.fields.status.id)) {
      return;
    }
    const previous = issue.fields.status;
    try {
      const transitions = await this.jira.transitions(issue.key);
      const target = transitions.find((t) => column.statuses.some((s) => s.id === t.to.id));
      if (!target) {
        throw new Error(`Jira does not allow moving ${issue.key} to ${column.name}.`);
      }
      this.moved.update((m) => new Map(m).set(issue.key, target.to));
      await this.jira.transition(issue.key, target.id);
    } catch (error) {
      this.moved.update((m) => new Map(m).set(issue.key, previous));
      this.snack.open(errorText(error), 'Dismiss', { duration: 8000 });
    }
  }
}
