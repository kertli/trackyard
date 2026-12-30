import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cachedResource } from '../core/cached-resource';
import { Jira } from '../core/jira';

@Component({
  selector: 'app-boards-page',
  imports: [RouterLink],
  template: `
    <div class="page">
      <div class="page-head">
        <h1>Boards</h1>
        <input
          class="text-input"
          type="search"
          placeholder="Filter…"
          aria-label="Filter boards"
          (input)="filter.set($any($event.target).value)"
        />
      </div>
      @if (boards.error()) {
        <p class="error" role="alert">{{ boards.error() }}</p>
      }
      <section class="panel">
        <table class="grid">
          <thead>
            <tr>
              <th>Board</th>
              <th>Type</th>
              <th>Project</th>
            </tr>
          </thead>
          <tbody>
            @for (board of visible(); track board.id) {
              <tr>
                <td>
                  <a [routerLink]="['/board', board.id]">{{ board.name }}</a>
                </td>
                <td>{{ board.type }}</td>
                <td>{{ board.location?.projectName }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="3" class="empty">
                  {{ boards.loading() ? 'Fetching boards…' : 'No boards.' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    </div>
  `,
})
export class BoardsPage {
  private readonly jira = inject(Jira);
  protected readonly filter = signal('');
  protected readonly boards = cachedResource(() => ({
    key: 'boards',
    load: () => this.jira.boards(),
    ttl: 600_000,
  }));
  protected readonly visible = computed(() => {
    const text = this.filter().toLowerCase();
    return (this.boards.data() ?? []).filter((b) =>
      `${b.name} ${b.location?.projectName ?? ''}`.toLowerCase().includes(text),
    );
  });
}
