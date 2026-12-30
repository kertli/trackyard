import { Component, Pipe, PipeTransform, computed, input } from '@angular/core';
import { duration } from '../core/format';
import { IssueType, Named, Status } from '../core/types';

@Pipe({ name: 'duration' })
export class DurationPipe implements PipeTransform {
  transform(seconds: number | null | undefined): string {
    return duration(seconds);
  }
}

@Component({
  selector: 'app-avatar',
  template: `{{ initials() }}`,
  host: {
    '[style.background]': 'color()',
    '[attr.title]': 'name()',
    'aria-hidden': 'true',
  },
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      vertical-align: middle;
      margin-right: 6px;
      flex: none;
    }
  `,
})
export class Avatar {
  readonly name = input('');
  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join(''),
  );
  protected readonly color = computed(() => {
    if (!this.name()) {
      return 'var(--line)';
    }
    const hash = [...this.name()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
    return `hsl(${hash} 45% 42%)`;
  });
}

@Component({
  selector: 'app-status',
  template: `{{ status().name }}`,
  host: { '[class]': 'status().statusCategory.key' },
  styles: `
    :host {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    :host(.new) {
      background: var(--new-bg);
      color: var(--new-text);
    }
    :host(.indeterminate) {
      background: var(--progress-bg);
      color: var(--progress-text);
    }
    :host(.done) {
      background: var(--done-bg);
      color: var(--done-text);
    }
  `,
})
export class StatusBadge {
  readonly status = input.required<Status>();
}

@Component({
  selector: 'app-type-icon',
  template: `<span class="material-icons" aria-hidden="true">{{ look().icon }}</span>`,
  host: {
    '[style.color]': 'look().color',
    '[attr.title]': 'type().name',
    '[attr.aria-label]': 'type().name',
    role: 'img',
  },
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
      margin-right: 4px;
    }
    .material-icons {
      font-size: 16px;
    }
  `,
})
export class TypeIcon {
  readonly type = input.required<IssueType>();
  protected readonly look = computed(() => {
    const name = this.type().name.toLowerCase();
    if (name.includes('bug')) return { icon: 'bug_report', color: 'var(--bad)' };
    if (name.includes('epic')) return { icon: 'flag', color: '#8b5cf6' };
    if (name.includes('story')) return { icon: 'auto_stories', color: 'var(--ok)' };
    if (this.type().subtask) return { icon: 'subdirectory_arrow_right', color: 'var(--link)' };
    return { icon: 'task_alt', color: 'var(--link)' };
  });
}

@Component({
  selector: 'app-priority',
  template: `@if (priority(); as p) {
    <span class="material-icons" aria-hidden="true">{{ look().icon }}</span>{{ p.name }}
  }`,
  host: { '[style.color]': 'look().color' },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      white-space: nowrap;
    }
    .material-icons {
      font-size: 16px;
    }
  `,
})
export class PriorityLabel {
  readonly priority = input<Named | null | undefined>();
  protected readonly look = computed(() => {
    const name = this.priority()?.name.toLowerCase() ?? '';
    if (/highest|blocker|critical/.test(name)) {
      return { icon: 'keyboard_double_arrow_up', color: 'var(--bad)' };
    }
    if (/high|major/.test(name)) return { icon: 'keyboard_arrow_up', color: 'var(--bad)' };
    if (/lowest|trivial/.test(name)) {
      return { icon: 'keyboard_double_arrow_down', color: 'var(--ok)' };
    }
    if (/low|minor/.test(name)) return { icon: 'keyboard_arrow_down', color: 'var(--ok)' };
    return { icon: 'drag_handle', color: 'var(--warn)' };
  });
}
