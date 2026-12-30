import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Api } from './core/api';
import { CacheStore } from './core/cache';
import { SessionStore } from './core/session';
import { Theme } from './core/theme';
import { Avatar } from './shared/badges';

@Component({
  selector: 'app-root',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    MatMenuModule,
    MatProgressBarModule,
    MatTooltipModule,
    Avatar,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  host: { '(document:keydown)': 'shortcut($event)' },
})
export class App {
  protected readonly session = inject(SessionStore);
  protected readonly theme = inject(Theme);
  protected readonly api = inject(Api);
  private readonly cache = inject(CacheStore);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly search = viewChild<ElementRef<HTMLInputElement>>('quick');

  protected quickSearch(event: Event): void {
    event.preventDefault();
    const input = this.search()!.nativeElement;
    const text = input.value.trim();
    if (!text) {
      return;
    }
    input.value = '';
    input.blur();
    if (/^[a-z][a-z0-9_]*-\d+$/i.test(text)) {
      void this.router.navigate(['/issue', text.toUpperCase()]);
    } else {
      const jql = `text ~ "${text.replace(/["\\]/g, ' ')}" ORDER BY updated DESC`;
      void this.router.navigate(['/search'], { queryParams: { jql } });
    }
  }

  protected async create(): Promise<void> {
    // Loaded on demand to keep the first screen small.
    const { CreateIssueDialog } = await import('./shared/create-issue-dialog');
    this.dialog
      .open(CreateIssueDialog, { width: '640px' })
      .afterClosed()
      .subscribe((key?: string) => {
        if (key) {
          void this.router.navigate(['/issue', key]);
        }
      });
  }

  protected refresh(): void {
    this.cache.invalidate();
  }

  protected signOut(): void {
    this.cache.clear();
    this.session.end();
    void this.router.navigateByUrl('/login');
  }

  protected shortcut(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (
      !this.session.session() ||
      this.dialog.openDialogs.length ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
    ) {
      return;
    }
    const actions: Record<string, () => void> = {
      '/': () => this.search()?.nativeElement.focus(),
      c: () => void this.create(),
      r: () => this.refresh(),
      t: () => this.theme.toggle(),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  }
}
