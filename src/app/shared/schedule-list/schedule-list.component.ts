import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { ScheduleItem } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';

/** Расписание учебных занятий курса (п. 24.3 Правил): дата, время, тип, тема, ссылка на встречу. */
@Component({
  selector: 'app-schedule-list',
  imports: [DatePipe, TranslatePipe],
  template: `
    <ol class="schedule">
      @for (row of rows(); track $index) {
        <li class="slot" [class.slot--past]="row.past" [class.slot--next]="row.next">
          <div class="slot__date">
            <b>{{ row.item.startsAt | date: 'd' }}</b>
            <span>{{ row.item.startsAt | date: 'MMM' : '' : locale() }}</span>
          </div>
          <div class="slot__body">
            <span class="slot__meta">
              {{ row.item.startsAt | date: 'EEEE, HH:mm' : '' : locale() }}@if (row.end) {–{{ row.end | date: 'HH:mm' }}}
              <span class="badge" [attr.data-type]="row.item.type">{{ 'SCHEDULE_TYPE_' + row.item.type | translate }}</span>
              @if (row.next) { <span class="badge badge--next">{{ 'SCHEDULE_NEXT' | translate }}</span> }
            </span>
            <span class="slot__title">{{ row.item.title }}</span>
          </div>
          @if (row.item.link && !row.past) {
            <a class="slot__link" [href]="row.item.link" target="_blank" rel="noopener noreferrer">{{ 'SCHEDULE_JOIN' | translate }} →</a>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    :host { display: block; }
    .schedule { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .slot { display: flex; align-items: center; gap: 14px; padding: 12px 14px; background: #fff; border: 1px solid #e3e8ef; border-radius: 12px; }
    .slot--past { opacity: .55; }
    .slot--next { border-color: #1b4f8a; box-shadow: 0 0 0 1px #1b4f8a inset; }
    .slot__date { flex: 0 0 48px; display: flex; flex-direction: column; align-items: center; line-height: 1.1; color: #0e2a47; }
    .slot__date b { font-size: 22px; }
    .slot__date span { font-size: 12px; text-transform: uppercase; color: #5d6b7a; }
    .slot__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    .slot__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; color: #5d6b7a; }
    .slot__meta::first-letter { text-transform: uppercase; }
    .slot__title { font-weight: 600; color: #0e2a47; line-height: 1.35; }
    .badge { font-size: 11px; font-weight: 700; border-radius: 999px; padding: 2px 8px; background: #eef2f7; color: #33414f; }
    .badge[data-type="WEBINAR"] { background: #e8eff8; color: #1b4f8a; }
    .badge[data-type="CONSULTATION"] { background: #e6f3ef; color: #1f6f5c; }
    .badge[data-type="TEST"] { background: #f6efd9; color: #8a6d12; }
    .badge--next { background: #1b4f8a; color: #fff; }
    .slot__link { flex: 0 0 auto; background: #1b4f8a; color: #fff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 9px 14px; border-radius: 8px; }
    .slot__link:hover { background: #143c6b; }
    @media (max-width: 560px) {
      .slot { flex-wrap: wrap; }
      .slot__link { width: 100%; text-align: center; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScheduleListComponent {
  readonly items = input.required<ScheduleItem[]>();
  private readonly language = inject(LanguageService);

  protected readonly locale = computed(() => (this.language.current() === 'kk' ? 'kk' : 'ru'));

  protected readonly rows = computed(() => {
    const now = Date.now();
    let nextMarked = false;
    return this.items().map(item => {
      const start = new Date(item.startsAt).getTime();
      const end = item.durationMinutes ? new Date(start + item.durationMinutes * 60_000) : null;
      const past = (end?.getTime() ?? start) < now;
      const next = !past && !nextMarked;
      if (next) nextMarked = true;
      return { item, end, past, next };
    });
  });
}
