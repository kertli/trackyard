import { Injectable, inject, signal } from '@angular/core';
import { SessionStore } from './session';
import { readJson, remove, writeJson } from './storage';

interface Entry {
  at: number;
  value: unknown;
}

const KEY = 'trackyard.cache';
const MAX_ENTRIES = 120;

/**
 * Keeps API responses so screens open instantly and Jira is not asked twice for the same thing.
 * Fresh entries are served without a request; stale ones are shown while being refetched.
 */
@Injectable({ providedIn: 'root' })
export class CacheStore {
  private readonly session = inject(SessionStore);
  private readonly entries = new Map<string, Entry>();
  private readonly pending = new Map<string, Promise<unknown>>();
  private saveTimer?: ReturnType<typeof setTimeout>;

  /** Bumped on invalidation so that visible views re-read their data. */
  readonly version = signal(0);

  constructor() {
    const saved =
      readJson<[string, Entry][]>(() => sessionStorage, KEY) ??
      readJson<[string, Entry][]>(() => localStorage, KEY) ??
      [];
    for (const [key, entry] of saved) {
      this.entries.set(key, entry);
    }
  }

  peek<T>(key: string): T | undefined {
    return this.entries.get(key)?.value as T | undefined;
  }

  fetch<T>(key: string, load: () => Promise<T>, ttl = 300_000): Promise<T> {
    const entry = this.entries.get(key);
    if (entry && Date.now() - entry.at < ttl) {
      return Promise.resolve(entry.value as T);
    }
    const running = this.pending.get(key);
    if (running) {
      return running as Promise<T>;
    }
    const request: Promise<T> = load()
      .then((value) => {
        // Skip the write if the key was invalidated while this request was in flight.
        if (this.pending.get(key) === request) {
          this.entries.delete(key);
          this.entries.set(key, { at: Date.now(), value });
          this.scheduleSave();
        }
        return value;
      })
      .finally(() => {
        if (this.pending.get(key) === request) {
          this.pending.delete(key);
        }
      });
    this.pending.set(key, request);
    return request;
  }

  /** Marks matching entries stale. Their values stay visible until the new ones arrive. */
  invalidate(...prefixes: string[]): void {
    const matches = (key: string) => !prefixes.length || prefixes.some((p) => key.startsWith(p));
    for (const [key, entry] of this.entries) {
      if (matches(key)) {
        entry.at = 0;
      }
    }
    for (const key of this.pending.keys()) {
      if (matches(key)) {
        this.pending.delete(key);
      }
    }
    this.version.update((v) => v + 1);
  }

  clear(): void {
    clearTimeout(this.saveTimer);
    this.entries.clear();
    this.pending.clear();
    remove(KEY);
  }

  private scheduleSave(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      const session = this.session.session();
      if (session) {
        const newest = [...this.entries].slice(-MAX_ENTRIES);
        writeJson(() => (session.remember ? localStorage : sessionStorage), KEY, newest);
      }
    }, 500);
  }
}
