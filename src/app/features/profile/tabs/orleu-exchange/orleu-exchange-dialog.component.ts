import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { OrleuCertificate, OrleuExchange } from '../../../../core/api/models';

/** Поле из отправленной записи: подпись, значение и признак «Өрлеу указал здесь ошибку». */
interface SentField {
  key: string;
  label: string;
  value: string;
  bad: boolean;
}

/** Разобранный ответ Өрлеу. */
interface Answer {
  kind: 'ok' | 'duplicate' | 'rejected' | 'auth' | 'server' | 'network';
  text?: string;
  total?: number;
  processed?: number;
  skipped?: number;
  /** Поля, в которых Өрлеу нашёл ошибки (уже подписи по-русски/казахски — ключи перевода). */
  badFields: string[];
}

/** Что отправляем в реестр → ключ подписи. Казахские дубли и служебные поля не показываем. */
const SENT_FIELDS: [string, string][] = [
  ['surname', 'ORLEU_F_SURNAME'],
  ['name', 'ORLEU_F_NAME'],
  ['middleName', 'ORLEU_F_MIDDLE'],
  ['iin', 'ORLEU_F_IIN'],
  ['certificateNumber', 'ORLEU_F_CERT'],
  ['certificateDate', 'ORLEU_F_CERT_DATE'],
  ['startingDate', 'ORLEU_F_START'],
  ['endingDate', 'ORLEU_F_END'],
  ['year', 'ORLEU_F_YEAR'],
  ['hours', 'ORLEU_F_HOURS'],
  ['programmUnique', 'ORLEU_F_PROGRAM'],
  ['courseQualTypeId', 'ORLEU_F_TYPE'],
  ['finalScore', 'ORLEU_F_SCORE'],
  ['finalStatus', 'ORLEU_F_STATUS'],
  ['formOfStudy', 'ORLEU_F_FORM'],
  ['studyLanguage', 'ORLEU_F_LANG'],
];

/** Имена столбцов в ответе Өрлеу → какое наше поле подсветить. */
const ANSWER_COLUMNS: Record<string, string> = {
  surname: 'surname',
  name: 'name',
  iin: 'iin',
  startdate: 'startingDate',
  'end date': 'endingDate',
  enddate: 'endingDate',
  coursetype: 'courseQualTypeId',
  hour: 'hours',
  hours: 'hours',
  certificate: 'certificateNumber',
  qfinalscore: 'finalScore',
  qprogramm: 'programmUnique',
  qdateinvalid: 'endingDate',
};

/** Окно «Подробнее»: попытки отправки сертификата в Өрлеу — что отправили и что ответили, по-человечески. */
@Component({
  selector: 'app-orleu-exchange-dialog',
  imports: [DatePipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="backdrop" (click)="closed.emit()"></div>
    <section class="dialog" role="dialog" aria-modal="true" [attr.aria-label]="'ORLEU_DETAILS' | translate">
      <header class="dialog__head">
        <div>
          <p class="eyebrow">{{ 'ORLEU_TITLE_SHORT' | translate }} · № {{ certificate().certificateNumber }}</p>
          <h3>{{ certificate().fullName }}</h3>
          <p class="muted">{{ certificate().subjectTitle }}</p>
        </div>
        <button type="button" class="close" (click)="closed.emit()" [attr.aria-label]="'CLOSE' | translate">✕</button>
      </header>

      @if (exchanges(); as list) {
        @if (list.length) {
          @if (list.length > 1) {
            <nav class="attempts" [attr.aria-label]="'ORLEU_ATTEMPTS' | translate">
              @for (e of list; track e.id; let i = $index) {
                <button type="button" class="attempt" [class.attempt--active]="i === selected()"
                        [class.attempt--ok]="isOk(e)" (click)="selected.set(i)">
                  <span class="dot"></span>{{ e.createdAt | date: 'dd.MM HH:mm' }}
                </button>
              }
            </nav>
          }

          @if (current(); as e) {
            @if (answer(); as a) {
              <div class="verdict" [class]="'verdict verdict--' + a.kind">
                <span class="verdict__icon" aria-hidden="true">{{ verdictIcon(a.kind) }}</span>
                <div>
                  <b>{{ ('ORLEU_VERDICT_' + a.kind.toUpperCase()) | translate }}</b>
                  <div class="verdict__meta">
                    {{ e.createdAt | date: 'dd.MM.yyyy HH:mm:ss' }} · {{ ('ORLEU_ACTION_' + e.action) | translate }}
                    @if (e.httpStatus) { · HTTP {{ e.httpStatus }} }
                  </div>
                  @if (a.text) { <div class="verdict__text">«{{ a.text }}»</div> }
                  @if (a.badFields.length) {
                    <div class="verdict__fields">
                      {{ 'ORLEU_BAD_FIELDS' | translate }}:
                      @for (f of a.badFields; track f) { <span class="chip">{{ f | translate }}</span> }
                    </div>
                  }
                  @if (a.kind === 'network' && e.message) { <div class="verdict__text">{{ e.message }}</div> }
                </div>
              </div>
            }

            <h4>{{ 'ORLEU_SENT_BODY' | translate }}</h4>
            @if (sent().length) {
              <dl class="fields">
                @for (f of sent(); track f.key) {
                  <div class="field" [class.field--bad]="f.bad">
                    <dt>{{ f.label | translate }}</dt>
                    <dd>{{ f.value || '—' }} @if (f.bad) { <span class="field__flag">{{ 'ORLEU_FIELD_ERROR' | translate }}</span> }</dd>
                  </div>
                }
              </dl>
            } @else {
              <p class="muted">—</p>
            }

          }
        } @else {
          <p class="empty">{{ 'ORLEU_NO_LOG' | translate }}</p>
        }
      } @else {
        <p class="empty">{{ 'LOADING' | translate }}</p>
      }
    </section>
  `,
  styles: `
    :host { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; }
    .backdrop { position: absolute; inset: 0; background: rgb(15 23 42 / .55); }
    .dialog { position: relative; width: min(880px, 100%); max-height: calc(100vh - 32px); overflow: auto; background: #fff;
              border-radius: 16px; box-shadow: 0 24px 60px rgb(15 23 42 / .3); padding: 22px 24px 24px; }
    .dialog__head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; padding-bottom: 14px; border-bottom: 1px solid #e2e8f0; }
    .dialog__head h3 { margin: 2px 0 4px; font-size: 20px; color: #0e2a47; }
    .dialog__head .muted { margin: 0; }
    .eyebrow { margin: 0; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: #64748b; font-weight: 600; }
    .close { flex: none; width: 36px; height: 36px; border-radius: 50%; border: 0; background: #f1f5f9; cursor: pointer; font-size: 16px; color: #334155; }
    .close:hover { background: #e2e8f0; }
    .muted { color: #64748b; font-size: 14px; }

    .attempts { display: flex; gap: 6px; flex-wrap: wrap; margin: 14px 0 0; }
    .attempt { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #e2e8f0; background: #fff; border-radius: 999px;
               padding: 5px 11px; font-size: 13px; cursor: pointer; color: #334155; }
    .attempt .dot { width: 8px; height: 8px; border-radius: 50%; background: #dc2626; }
    .attempt--ok .dot { background: #16a34a; }
    .attempt--active { border-color: #1b4f8a; background: #eef4fb; color: #1b4f8a; font-weight: 600; }

    .verdict { display: flex; gap: 14px; align-items: flex-start; margin: 16px 0 6px; padding: 14px 16px; border-radius: 12px;
               background: #fef2f2; border: 1px solid #fecaca; color: #7f1d1d; }
    .verdict--ok, .verdict--duplicate { background: #f0fdf4; border-color: #bbf7d0; color: #14532d; }
    .verdict--network, .verdict--server, .verdict--auth { background: #fffbeb; border-color: #fde68a; color: #78350f; }
    .verdict__icon { flex: none; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: #fff; font-size: 17px; }
    .verdict b { font-size: 16px; }
    .verdict__meta { font-size: 13px; opacity: .8; margin-top: 2px; }
    .verdict__text { margin-top: 6px; font-size: 14px; }
    .verdict__fields { margin-top: 8px; font-size: 14px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .chip { background: #fff; border: 1px solid #fca5a5; color: #b91c1c; border-radius: 999px; padding: 2px 10px; font-size: 13px; font-weight: 600; }

    h4 { margin: 20px 0 8px; font-size: 15px; color: #0e2a47; }
    .fields { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 18px; }
    .field { display: grid; grid-template-columns: 160px minmax(0, 1fr); gap: 10px; padding: 8px 6px; border-bottom: 1px solid #f1f5f9; }
    .field dt { color: #64748b; font-size: 13px; }
    .field dd { margin: 0; font-weight: 600; color: #1e293b; font-size: 14px; overflow-wrap: anywhere; }
    .field--bad { background: #fef2f2; border-radius: 8px; }
    .field--bad dd { color: #b91c1c; }
    .field__flag { display: inline-block; margin-left: 6px; font-size: 11px; font-weight: 700; color: #fff; background: #dc2626; border-radius: 6px; padding: 1px 6px; vertical-align: 1px; }

    .empty { margin: 24px 0 4px; color: #64748b; }

    @media (max-width: 720px) {
      :host { padding: 0; place-items: stretch; }
      .dialog { max-height: 100vh; height: 100%; border-radius: 0; padding: 16px; }
      .fields { grid-template-columns: minmax(0, 1fr); }
      .field { grid-template-columns: 130px minmax(0, 1fr); }
    }
  `,
})
export class OrleuExchangeDialogComponent {
  readonly certificate = input.required<OrleuCertificate>();
  /** null — ещё загружаются. */
  readonly exchanges = input<OrleuExchange[] | null>(null);
  readonly closed = output<void>();

  protected readonly selected = signal(0);
  protected readonly current = computed(() => this.exchanges()?.[this.selected()] ?? null);
  protected readonly answer = computed(() => {
    const e = this.current();
    return e ? parseAnswer(e) : null;
  });
  protected readonly sent = computed<SentField[]>(() => {
    const e = this.current();
    if (!e) return [];
    const row = parseRow(e.requestBody);
    const bad = new Set((this.answer()?.badKeys) ?? []);
    return SENT_FIELDS
      .filter(([key]) => row[key] !== undefined && row[key] !== null)
      .map(([key, label]) => ({ key, label, value: display(key, row[key]), bad: bad.has(key) }));
  });

  constructor() {
    // новые попытки (после «Отправить заново») — показываем последнюю
    effect(() => {
      this.exchanges();
      this.selected.set(0);
    });
  }

  protected isOk(e: OrleuExchange): boolean {
    return e.outcome === 'OK' || e.outcome === 'DUPLICATE';
  }

  protected verdictIcon(kind: Answer['kind']): string {
    return kind === 'ok' || kind === 'duplicate' ? '✅' : kind === 'rejected' ? '❌' : '⚠️';
  }
}

function parseRow(body?: string): Record<string, unknown> {
  if (!body) return {};
  try {
    const parsed = JSON.parse(body);
    const row = Array.isArray(parsed) ? parsed[0] : parsed;
    return row && typeof row === 'object' ? row : {};
  } catch {
    return {};
  }
}

/** Даты «2026-12-11T00:00:00Z» → «11.12.2026», остальное как есть. */
function display(key: string, value: unknown): string {
  const text = String(value ?? '');
  const date = /^(\d{4})-(\d{2})-(\d{2})(T.*)?$/.exec(text);
  if (date) return `${date[3]}.${date[2]}.${date[1]}`;
  if (key === 'courseQualTypeId') return text === '2' ? '2 — долгосрочные' : text === '1' ? '1 — краткосрочные' : text === '3' ? '3 — переподготовка' : text;
  return text;
}

function parseAnswer(e: OrleuExchange): Answer & { badKeys: string[] } {
  const kind: Answer['kind'] = e.outcome === 'OK' ? 'ok'
    : e.outcome === 'DUPLICATE' ? 'duplicate'
    : e.outcome === 'UNAUTHORIZED' ? 'auth'
    : e.outcome === 'SERVER_ERROR' ? 'server'
    : e.outcome === 'NETWORK' ? 'network' : 'rejected';
  const result: Answer & { badKeys: string[] } = { kind, badFields: [], badKeys: [] };
  let body: any = null;
  try {
    body = e.responseBody ? JSON.parse(e.responseBody) : null;
  } catch {
    if (kind !== 'ok') result.text = e.responseBody;
  }
  if (body && !Array.isArray(body) && typeof body === 'object') {
    result.text = body.message;
    result.total = body.totalRows;
    result.processed = body.processedRows;
    result.skipped = body.skippedRows;
  }
  const columns: { name: string; rows: unknown[] }[] = [];
  if (Array.isArray(body)) {
    body.forEach((c: any) => columns.push({ name: c.ColumnName ?? c.columnName ?? '', rows: c.ColumnItems ?? c.columnItems ?? [1] }));
  } else if (body && Array.isArray(body.validation)) {
    body.validation.forEach((c: any) => columns.push({ name: c.columnName ?? c.ColumnName ?? '', rows: c.columnItems ?? c.ColumnItems ?? [] }));
  }
  for (const c of columns.filter(c => c.rows?.length)) {
    const key = ANSWER_COLUMNS[c.name.toLowerCase()];
    if (c.name.toLowerCase().includes('duplicate')) {
      result.badFields.push('ORLEU_F_DUPLICATE');
    } else if (key) {
      result.badKeys.push(key);
      result.badFields.push(SENT_FIELDS.find(([k]) => k === key)?.[1] ?? c.name);
    } else {
      result.badFields.push(c.name);
    }
  }
  if (body && Array.isArray(body.qDuplicateRows) && body.qDuplicateRows.length && !result.badFields.includes('ORLEU_F_DUPLICATE')) {
    result.badFields.push('ORLEU_F_DUPLICATE');
  }
  return result;
}
