import { Injectable, effect, signal } from '@angular/core';
import { readJson, writeJson } from './storage';

export type ThemeMode = 'light' | 'dark';

const KEY = 'trackyard.theme';

@Injectable({ providedIn: 'root' })
export class Theme {
  readonly mode = signal<ThemeMode>(
    readJson<ThemeMode>(() => localStorage, KEY) ??
      (globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
  );

  constructor() {
    effect(() => {
      document.documentElement.classList.toggle('dark', this.mode() === 'dark');
    });
  }

  toggle(): void {
    this.mode.update((mode) => (mode === 'dark' ? 'light' : 'dark'));
    writeJson(() => localStorage, KEY, this.mode());
  }
}
