import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CacheStore } from './cache';
import { Credentials, SessionStore } from './session';

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT';
  body?: unknown;
}

export function errorText(error: unknown): string {
  const cause = (error as { cause?: unknown })?.cause;
  if (cause instanceof HttpErrorResponse) {
    return errorText(cause);
  }
  if (error instanceof HttpErrorResponse) {
    const body = error.error as {
      errorMessages?: string[];
      errors?: Record<string, string>;
    } | null;
    const messages = [...(body?.errorMessages ?? []), ...Object.values(body?.errors ?? {})];
    if (messages.length) {
      return messages.join(' ');
    }
    const known: Record<number, string> = {
      0: 'The local server is not responding. Is `npm start` still running?',
      401: 'Jira rejected the credentials.',
      403: 'You do not have permission for this.',
      404: 'Not found.',
      429: 'Jira is rate limiting requests. Wait a moment and try again.',
      504: 'The local server is not responding. Is `npm start` still running?',
    };
    return known[error.status] ?? `Request failed (${error.status}).`;
  }
  return error instanceof Error ? error.message : String(error);
}

export function toBase64(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

/** All traffic goes through the local proxy, because Jira does not allow browser (CORS) calls. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStore);
  private readonly cache = inject(CacheStore);
  private readonly router = inject(Router);

  /** Requests sent to Jira since the page was opened. */
  readonly calls = signal(0);
  readonly active = signal(0);

  jira<T>(path: string, options: RequestOptions = {}, credentials?: Credentials): Promise<T> {
    const creds = credentials ?? this.requireSession();
    return this.track(
      () =>
        firstValueFrom(
          this.http.request<T>(options.method ?? 'GET', `/jira${path}`, {
            body: options.body,
            headers: this.jiraHeaders(creds),
          }),
        ),
      !credentials,
    );
  }

  /** Downloads a file that Jira only serves to authenticated users, such as an attachment. */
  file(url: string): Promise<Blob> {
    const session = this.requireSession();
    const base = new URL(session.baseUrl);
    const target = new URL(url, base);
    if (target.origin !== base.origin) {
      return Promise.reject(new Error('This file is stored outside your Jira site.'));
    }
    const context = base.pathname.replace(/\/$/, '');
    const path = target.pathname.startsWith(`${context}/`)
      ? target.pathname.slice(context.length)
      : target.pathname;
    return this.track(
      () =>
        firstValueFrom(
          this.http.get(`/jira${path}${target.search}`, {
            headers: this.jiraHeaders(session),
            responseType: 'blob',
          }),
        ),
      true,
    );
  }

  private jiraHeaders(creds: Credentials): HttpHeaders {
    const auth = creds.email
      ? `Basic ${toBase64(`${creds.email}:${creds.token}`)}`
      : `Bearer ${creds.token}`;
    return new HttpHeaders({ 'X-Jira-Base': creds.baseUrl, Authorization: auth });
  }

  private requireSession() {
    const session = this.session.session();
    if (!session) {
      throw new Error('Not signed in.');
    }
    return session;
  }

  private async track<T>(run: () => Promise<T>, signOutOn401: boolean): Promise<T> {
    this.calls.update((n) => n + 1);
    this.active.update((n) => n + 1);
    try {
      return await run();
    } catch (error) {
      if (signOutOn401 && error instanceof HttpErrorResponse && error.status === 401) {
        this.cache.clear();
        this.session.end();
        void this.router.navigateByUrl('/login');
      }
      throw error;
    } finally {
      this.active.update((n) => n - 1);
    }
  }
}
