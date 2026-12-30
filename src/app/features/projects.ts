import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cachedResource } from '../core/cached-resource';
import { Jira } from '../core/jira';
import { Avatar } from '../shared/badges';

@Component({
  selector: 'app-projects-page',
  imports: [RouterLink, Avatar],
  template: `
    <div class="page">
      <div class="page-head">
        <h1>Projects</h1>
        <input
          class="text-input"
          type="search"
          placeholder="Filter…"
          aria-label="Filter projects"
          (input)="filter.set($any($event.target).value)"
        />
      </div>
      @if (projects.error()) {
        <p class="error" role="alert">{{ projects.error() }}</p>
      }
      <section class="panel">
        <table class="grid">
          <thead>
            <tr>
              <th>Name</th>
              <th>Key</th>
              <th>Lead</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            @for (p of visible(); track p.id) {
              <tr>
                <td class="nowrap">
                  <a
                    routerLink="/search"
                    [queryParams]="{ jql: 'project = ' + p.key + ' ORDER BY updated DESC' }"
                    >{{ p.name }}</a
                  >
                </td>
                <td>{{ p.key }}</td>
                <td class="nowrap">
                  @if (p.lead) {
                    <app-avatar [name]="p.lead.displayName" />{{ p.lead.displayName }}
                  }
                </td>
                <td class="muted">{{ p.description }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="4" class="empty">
                  {{ projects.loading() ? 'Fetching projects…' : 'No projects.' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    </div>
  `,
})
export class ProjectsPage {
  private readonly jira = inject(Jira);
  protected readonly filter = signal('');
  protected readonly projects = cachedResource(() => ({
    key: 'projects',
    load: () => this.jira.projects(),
    ttl: 600_000,
  }));
  protected readonly visible = computed(() => {
    const text = this.filter().toLowerCase();
    return (this.projects.data() ?? []).filter((p) =>
      `${p.key} ${p.name}`.toLowerCase().includes(text),
    );
  });
}
