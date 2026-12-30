import { Injectable, computed, signal } from '@angular/core';
import { userId } from './format';
import { readJson, remove, writeJson } from './storage';
import { JiraUser } from './types';

export interface Credentials {
  baseUrl: string;
  /** Set for Jira Cloud (email + API token); empty for a personal access token. */
  email: string;
  token: string;
}

export interface Session extends Credentials {
  remember: boolean;
  user: JiraUser;
  cloud: boolean;
  serverTitle: string;
}

const KEY = 'trackyard.session';

@Injectable({ providedIn: 'root' })
export class SessionStore {
  readonly session = signal<Session | null>(
    readJson<Session>(() => sessionStorage, KEY) ?? readJson<Session>(() => localStorage, KEY),
  );
  readonly userId = computed(() => userId(this.session()?.user));

  start(session: Session): void {
    remove(KEY);
    writeJson(() => (session.remember ? localStorage : sessionStorage), KEY, session);
    this.session.set(session);
  }

  end(): void {
    remove(KEY);
    this.session.set(null);
  }
}
