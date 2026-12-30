import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { errorText } from '../core/api';
import { CacheStore } from '../core/cache';
import { Jira } from '../core/jira';
import { Credentials, SessionStore } from '../core/session';

const DEMO_URL = 'http://127.0.0.1:8089';

@Component({
  selector: 'app-login-page',
  imports: [FormField],
  template: `
    <div class="wrap">
      <section class="panel">
        <h2>Sign in to your Jira</h2>
        <form class="body stack" (submit)="signIn($event)">
          <label class="field">
            <span>Jira address *</span>
            <input
              class="text-input"
              [formField]="fields.baseUrl"
              placeholder="https://your-team.atlassian.net"
              autocomplete="url"
            />
          </label>
          <label class="field">
            <span>Email (Cloud only)</span>
            <input
              class="text-input"
              type="email"
              [formField]="fields.email"
              autocomplete="username"
            />
            <small class="hint">Leave empty for a self-hosted personal access token.</small>
          </label>
          <label class="field">
            <span>API token *</span>
            <input
              class="text-input"
              type="password"
              [formField]="fields.token"
              autocomplete="off"
            />
          </label>
          <label class="check">
            <input type="checkbox" [formField]="fields.remember" /> Remember me on this computer
          </label>
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          <button type="submit" class="btn primary wide" [disabled]="busy() || !valid()">
            {{ busy() ? 'Signing in…' : 'Sign in' }}
          </button>
        </form>
      </section>

      <section class="panel">
        <h2>No Jira handy? Use the demo</h2>
        <div class="body">
          <p>A temporary fake Jira runs next to the app. Its data resets when you restart it.</p>
          <table class="grid">
            <tbody>
              @for (user of demoUsers; track user.email) {
                <tr>
                  <td>
                    <strong>{{ user.name }}</strong><br />
                    <span class="muted">{{ user.role }}</span>
                  </td>
                  <td class="num">
                    <button
                      type="button"
                      class="btn"
                      [disabled]="busy()"
                      (click)="demo(user, false)"
                    >
                      Self-hosted
                    </button>
                    <button
                      type="button"
                      class="btn"
                      [disabled]="busy()"
                      (click)="demo(user, true)"
                    >
                      Cloud
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
  styles: `
    .wrap {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      align-items: flex-start;
      gap: 20px;
      padding: 48px 20px;
    }
    .panel {
      width: min(420px, 100%);
    }
    .btn.wide {
      justify-content: center;
      height: 32px;
    }
    td .btn + .btn {
      margin-left: 6px;
    }
  `,
})
export class LoginPage {
  private readonly jira = inject(Jira);
  private readonly sessions = inject(SessionStore);
  private readonly cache = inject(CacheStore);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly demoUsers = [
    { name: 'Mara Ilves', role: 'Developer', email: 'mara@demo.test', id: 'mara' },
    { name: 'Tomas Berg', role: 'Developer', email: 'tomas@demo.test', id: 'tomas' },
    { name: 'Priya Nair', role: 'Team lead', email: 'priya@demo.test', id: 'priya' },
    { name: 'Jonas Weber', role: 'QA', email: 'jonas@demo.test', id: 'jonas' },
  ];

  private readonly model = signal({
    baseUrl: '',
    email: '',
    token: '',
    remember: false,
  });
  protected readonly fields = form(this.model, (path) => {
    required(path.baseUrl);
    required(path.token);
  });
  protected readonly valid = computed(() => this.fields().valid());

  protected signIn(event: Event): void {
    event.preventDefault();
    const { baseUrl, email, token, remember } = this.model();
    const address = /^https?:\/\//i.test(baseUrl.trim())
      ? baseUrl.trim()
      : `https://${baseUrl.trim()}`;
    void this.connect(
      {
        baseUrl: address.replace(/\/+$/, ''),
        email: email.trim(),
        token: token.trim(),
      },
      remember,
    );
  }

  protected demo(user: { email: string; id: string }, cloud: boolean): void {
    void this.connect(
      {
        baseUrl: DEMO_URL,
        email: cloud ? user.email : '',
        token: `demo-${user.id}`,
      },
      false,
    );
  }

  private async connect(credentials: Credentials, remember: boolean): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const session = await this.jira.connect(credentials, remember);
      this.cache.clear();
      this.sessions.start(session);
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(errorText(error));
    } finally {
      this.busy.set(false);
    }
  }
}
