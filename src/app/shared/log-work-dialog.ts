import { Component, inject, signal } from '@angular/core';
import { FormField, form, required, submit, validate } from '@angular/forms/signals';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { errorText } from '../core/api';
import { isoDay, jiraTimestamp, parseDuration } from '../core/format';
import { Jira } from '../core/jira';

@Component({
  selector: 'app-log-work-dialog',
  imports: [FormField, MatDialogModule],
  template: `
    <h2 mat-dialog-title class="dialog-head">Log work on {{ data.key }}</h2>
    <form novalidate (submit)="save($event)">
      <mat-dialog-content class="stack">
        <label class="field">
          <span>Time spent *</span>
          <input class="text-input" [formField]="fields.spent" cdkFocusInitial />
          @if (fields.spent().touched() && fields.spent().invalid()) {
            <small class="error">{{ fields.spent().errors()[0]?.message }}</small>
          } @else {
            <small class="hint">Examples: 45m, 1h 30m, 2.5 (hours), 1d</small>
          }
        </label>
        <div class="row">
          <label class="field">
            <span>Date</span>
            <input class="text-input" type="date" [formField]="fields.date" />
          </label>
          <label class="field">
            <span>Start time</span>
            <input class="text-input" type="time" [formField]="fields.time" />
          </label>
        </div>
        <label class="field">
          <span>What did you do?</span>
          <textarea class="text-input" rows="4" [formField]="fields.comment"></textarea>
        </label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end" class="dialog-foot">
        <button type="button" class="btn" mat-dialog-close>Cancel</button>
        <button type="submit" class="btn primary" [disabled]="fields().submitting()">
          Log work
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class LogWorkDialog {
  protected readonly data = inject<{ key: string }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<LogWorkDialog>);
  private readonly jira = inject(Jira);
  protected readonly error = signal('');

  private readonly model = signal({
    spent: '',
    date: isoDay(new Date()),
    time: new Date().toTimeString().slice(0, 5),
    comment: '',
  });
  protected readonly fields = form(this.model, (path) => {
    required(path.spent, { message: 'Enter the time spent.' });
    validate(path.spent, ({ value }) =>
      !value() || parseDuration(value())
        ? undefined
        : { kind: 'duration', message: 'Use a format like 1h 30m.' },
    );
    required(path.date);
    required(path.time);
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.fields, async () => {
      const { spent, date, time, comment } = this.model();
      try {
        const started = jiraTimestamp(new Date(`${date}T${time}`));
        await this.jira.logWork(this.data.key, parseDuration(spent)!, started, comment);
        this.ref.close(true);
      } catch (error) {
        this.error.set(errorText(error));
      }
      return undefined;
    });
  }
}
