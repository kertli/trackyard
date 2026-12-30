import { Component, inject, linkedSignal, signal } from '@angular/core';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { errorText } from '../core/api';
import { cachedResource } from '../core/cached-resource';
import { Jira } from '../core/jira';
import { Issue } from '../core/types';

@Component({
  selector: 'app-edit-issue-dialog',
  imports: [FormField, MatDialogModule],
  template: `
    <h2 mat-dialog-title class="dialog-head">Edit {{ issue.key }}</h2>
    <form novalidate (submit)="save($event)">
      <mat-dialog-content class="stack">
        <label class="field">
          <span>Summary *</span>
          <input class="text-input" [formField]="fields.summary" />
          @if (fields.summary().invalid()) {
            <small class="error">A summary is required.</small>
          }
        </label>
        <label class="field">
          <span>Description</span>
          <textarea class="text-input" rows="10" [formField]="fields.description"></textarea>
        </label>
        <div class="row">
          <label class="field">
            <span>Priority</span>
            <select class="select" [formField]="fields.priorityId">
              @for (p of priorities.data(); track p.id) {
                <option [value]="p.id">{{ p.name }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span>Due date</span>
            <input class="text-input" type="date" [formField]="fields.duedate" />
          </label>
        </div>
        <label class="field">
          <span>Labels</span>
          <input class="text-input" [formField]="fields.labels" />
          <small class="hint">Separate labels with spaces.</small>
        </label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end" class="dialog-foot">
        <button type="button" class="btn" mat-dialog-close>Cancel</button>
        <button type="submit" class="btn primary" [disabled]="fields().submitting()">Save</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class EditIssueDialog {
  protected readonly issue = inject<Issue>(MAT_DIALOG_DATA);
  private readonly jira = inject(Jira);
  private readonly ref = inject(MatDialogRef<EditIssueDialog>);
  protected readonly error = signal('');
  protected readonly priorities = cachedResource(() => ({
    key: 'priorities',
    load: () => this.jira.priorities(),
    ttl: 600_000,
  }));

  private readonly initial = {
    summary: this.issue.fields.summary,
    description: this.issue.fields.description ?? '',
    priorityId: this.issue.fields.priority?.id ?? '',
    duedate: this.issue.fields.duedate ?? '',
    labels: this.issue.fields.labels?.join(' ') ?? '',
  };
  private readonly model = linkedSignal(() => ({ ...this.initial }));
  protected readonly fields = form(this.model, (path) => required(path.summary));

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.fields, async () => {
      const value = this.model();
      const changed: Record<string, unknown> = {};
      // Send only what changed, so fields the project does not allow editing are left alone.
      if (value.summary !== this.initial.summary) changed['summary'] = value.summary;
      if (value.description !== this.initial.description) {
        changed['description'] = value.description;
      }
      if (value.priorityId !== this.initial.priorityId) {
        changed['priority'] = { id: value.priorityId };
      }
      if (value.duedate !== this.initial.duedate) changed['duedate'] = value.duedate || null;
      if (value.labels !== this.initial.labels) {
        changed['labels'] = value.labels.split(/\s+/).filter(Boolean);
      }
      try {
        if (Object.keys(changed).length) {
          await this.jira.update(this.issue.key, changed);
        }
        this.ref.close(true);
      } catch (error) {
        this.error.set(errorText(error));
      }
      return undefined;
    });
  }
}
