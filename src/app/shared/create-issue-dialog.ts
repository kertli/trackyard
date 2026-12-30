import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { errorText } from '../core/api';
import { cachedResource } from '../core/cached-resource';
import { Jira } from '../core/jira';

@Component({
  selector: 'app-create-issue-dialog',
  imports: [FormField, MatDialogModule],
  template: `
    <h2 mat-dialog-title class="dialog-head">Create issue</h2>
    <form novalidate (submit)="save($event)">
      <mat-dialog-content class="stack">
        <div class="row">
          <label class="field">
            <span>Project *</span>
            <select class="select" [formField]="fields.projectKey">
              <option value="" disabled>
                {{ projects.data() ? 'Choose a project…' : 'Loading…' }}
              </option>
              @for (p of projects.data(); track p.id) {
                <option [value]="p.key">{{ p.name }} ({{ p.key }})</option>
              }
            </select>
            @if (fields.projectKey().touched() && fields.projectKey().invalid()) {
              <small class="error">Choose a project.</small>
            }
          </label>
          <label class="field">
            <span>Issue type *</span>
            <select class="select" [formField]="fields.issueTypeId">
              <option value="" disabled>
                {{ model().projectKey ? 'Loading…' : 'Choose a project first' }}
              </option>
              @for (t of types(); track t.id) {
                <option [value]="t.id">{{ t.name }}</option>
              }
            </select>
          </label>
        </div>
        <label class="field">
          <span>Summary *</span>
          <input class="text-input" [formField]="fields.summary" />
          @if (fields.summary().touched() && fields.summary().invalid()) {
            <small class="error">A summary is required.</small>
          }
        </label>
        <label class="field">
          <span>Description</span>
          <textarea class="text-input" rows="6" [formField]="fields.description"></textarea>
        </label>
        <div class="row">
          <label class="field">
            <span>Priority</span>
            <select class="select" [formField]="fields.priorityId">
              <option value="">Project default</option>
              @for (p of priorities.data(); track p.id) {
                <option [value]="p.id">{{ p.name }}</option>
              }
            </select>
          </label>
          <label class="check">
            <input type="checkbox" [formField]="fields.assignToMe" /> Assign to me
          </label>
        </div>
        @if (error() || projects.error()) {
          <p class="error" role="alert">{{ error() || projects.error() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end" class="dialog-foot">
        <button type="button" class="btn" mat-dialog-close>Cancel</button>
        <button type="submit" class="btn primary" [disabled]="fields().submitting()">Create</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class CreateIssueDialog {
  private readonly jira = inject(Jira);
  private readonly ref = inject(MatDialogRef<CreateIssueDialog>);
  protected readonly error = signal('');

  protected readonly model = signal({
    projectKey: '',
    issueTypeId: '',
    summary: '',
    description: '',
    priorityId: '',
    assignToMe: true,
  });
  protected readonly fields = form(this.model, (path) => {
    required(path.projectKey);
    required(path.issueTypeId);
    required(path.summary);
  });

  private readonly projectKey = computed(() => this.model().projectKey);
  protected readonly projects = cachedResource(() => ({
    key: 'projects',
    load: () => this.jira.projects(),
    ttl: 600_000,
  }));
  protected readonly priorities = cachedResource(() => ({
    key: 'priorities',
    load: () => this.jira.priorities(),
    ttl: 600_000,
  }));
  private readonly project = cachedResource(() => {
    const key = this.projectKey();
    return key
      ? { key: `project:${key}`, load: () => this.jira.project(key), ttl: 600_000 }
      : undefined;
  });
  protected readonly types = computed(
    () => this.project.data()?.issueTypes?.filter((t) => !t.subtask) ?? [],
  );

  constructor() {
    effect(() => {
      const types = this.types();
      untracked(() => {
        if (types.length && !types.some((t) => t.id === this.model().issueTypeId)) {
          this.model.update((m) => ({ ...m, issueTypeId: types[0].id! }));
        }
      });
    });
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.fields, async () => {
      try {
        this.ref.close(await this.jira.create(this.model()));
      } catch (error) {
        this.error.set(errorText(error));
      }
      return undefined;
    });
  }
}
