import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormArray, FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { AdminApiService } from '../../../core/api/admin-api.service';
import { ConstructorSubject, OrleuProgram, SCHEDULE_TYPES, ScheduleItem, ScheduleType } from '../../../core/api/models';
import { WordImportError, docxToHtml, isHtml } from '../../../core/utils/word-import';
import { MIN_ACADEMIC_HOURS } from '../../../core/utils/course-rules';
import { errorMessage } from '../../../core/http/error-message';
import { ToastService } from '../../../core/ui/toast.service';

type AuthorGroup = FormGroup<{ fullName: FormControl<string>; position: FormControl<string> }>;
type ScheduleGroup = FormGroup<{
  startsAt: FormControl<string>;
  durationMinutes: FormControl<number | null>;
  type: FormControl<ScheduleType>;
  title: FormControl<string>;
  link: FormControl<string>;
}>;


/**
 * Каталог: группы-предметы из Өрлеу и страница курса (код программы, часы, задачи, разработчики, PDF-план),
 * посткурсовое сопровождение (п. 24.4 Правил) и расписание учебных занятий (п. 24.3).
 */
@Component({
  selector: 'app-catalog-admin',
  imports: [ReactiveFormsModule, FormsModule, TranslatePipe],
  templateUrl: './catalog-admin.component.html',
  styleUrl: '../profile.shared.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogAdminComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly subjects = signal<ConstructorSubject[]>([]);
  protected readonly selectedSubjectId = signal<number | null>(null);
  protected readonly hasPlan = signal(false);
  protected readonly orleuPrograms = signal<OrleuProgram[]>([]);
  protected readonly saving = signal(false);

  protected readonly detailsForm = this.fb.group({
    // направление больше не выбирается (группы каталога = предметы Өрлеу), но сохраняем прежнее значение
    directionId: this.fb.control<number | null>(null),
    programCode: ['', [Validators.required, Validators.maxLength(100)]],
    hours: this.fb.control<number | null>(null, [c => this.minHours(c)]),
    objectives: [''],
    postCourseMaterials: [''],
    authors: this.fb.array<AuthorGroup>([]),
  });

  get authors(): FormArray<AuthorGroup> {
    return this.detailsForm.controls.authors;
  }

  protected readonly isHtml = isHtml;
  protected readonly wordBusy = signal(false);
  protected readonly scheduleTypes = SCHEDULE_TYPES;
  protected readonly schedule = this.fb.array<ScheduleGroup>([]);
  protected readonly savingSchedule = signal(false);

  /** Бесплатные вводные курсы под правило 36 часов не попадают. */
  private readonly selectedFree = computed(() => {
    const s = this.subjects().find(x => x.id === this.selectedSubjectId());
    return !s || !s.price || s.price <= 0;
  });

  private minHours(control: AbstractControl): ValidationErrors | null {
    const v = control.value as number | null;
    if (v == null || v === 0 || this.selectedFree()) return null;
    return v < MIN_ACADEMIC_HOURS ? { minHours: true } : null;
  }

  /** Материалы посткурсового сопровождения — из Word (.docx). */
  protected async onPostCourseWord(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.wordBusy.set(true);
    try {
      this.detailsForm.patchValue({ postCourseMaterials: await docxToHtml(file) });
      this.toast.success('WORD_INSERTED');
    } catch (e) {
      this.toast.error(e instanceof WordImportError ? e.key : 'WORD_READ_ERROR');
    } finally {
      this.wordBusy.set(false);
    }
  }

  // ---------------------------------------------------------------- расписание

  protected addScheduleRow(item?: ScheduleItem): void {
    // новое занятие — через неделю после последнего (или завтра в 10:00)
    let startsAt = item?.startsAt?.slice(0, 16) ?? '';
    if (!item) {
      const last = this.schedule.controls.at(-1)?.controls.startsAt.value;
      const base = last ? new Date(last) : new Date();
      if (last) base.setDate(base.getDate() + 7); else { base.setDate(base.getDate() + 1); base.setHours(10, 0, 0, 0); }
      startsAt = localDateTime(base);
    }
    this.schedule.push(this.fb.group({
      startsAt: [startsAt, Validators.required],
      durationMinutes: this.fb.control<number | null>(item?.durationMinutes ?? 90, [Validators.min(5), Validators.max(600)]),
      type: this.fb.control<ScheduleType>(item?.type ?? 'WEBINAR'),
      title: [item?.title ?? '', [Validators.required, Validators.maxLength(300)]],
      link: [item?.link ?? '', [Validators.maxLength(500), Validators.pattern(/^$|^https?:\/\/.+/)]],
    }));
  }

  protected removeScheduleRow(index: number): void {
    this.schedule.removeAt(index);
  }

  protected saveSchedule(): void {
    const id = this.selectedSubjectId();
    if (!id) return;
    if (this.schedule.invalid) {
      this.schedule.markAllAsTouched();
      this.toast.error('SCHEDULE_INVALID');
      return;
    }
    const items: ScheduleItem[] = this.schedule.getRawValue().map(r => ({
      startsAt: r.startsAt.length === 16 ? r.startsAt + ':00' : r.startsAt,
      durationMinutes: r.durationMinutes,
      type: r.type,
      title: r.title.trim(),
      link: r.link.trim() || null,
    }));
    this.savingSchedule.set(true);
    this.adminApi.saveSchedule(id, items).subscribe({
      next: saved => {
        this.savingSchedule.set(false);
        this.fillSchedule(saved);
        this.toast.success('TOAST_SAVED');
      },
      error: err => {
        this.savingSchedule.set(false);
        this.toast.error(errorMessage(err, 'ERR_GENERIC'));
      },
    });
  }

  private fillSchedule(items: ScheduleItem[]): void {
    this.schedule.clear();
    items.forEach(i => this.addScheduleRow(i));
  }

  protected readonly syncing = signal(false);

  /** «Обновить из Өрлеу» — подтянуть программы (/op), не дожидаясь ночной синхронизации. */
  protected syncPrograms(): void {
    this.syncing.set(true);
    this.adminApi.orleuSyncPrograms().subscribe({
      next: res => {
        this.syncing.set(false);
        this.toast.success(res.message);
        this.adminApi.orleuPrograms().subscribe(p => this.orleuPrograms.set(p));
      },
      error: err => {
        this.syncing.set(false);
        this.toast.error(errorMessage(err, 'ERR_GENERIC'));
      },
    });
  }

  ngOnInit(): void {
    // Справочник программ Өрлеу для подсказки кода (если интеграция недоступна — просто без подсказок)
    this.adminApi.orleuPrograms().subscribe({ next: p => this.orleuPrograms.set(p), error: () => this.orleuPrograms.set([]) });
    this.adminApi.getSubjects().subscribe(s => this.subjects.set(s));
  }

  // ---------------------------------------------------------------- детали курса

  protected selectSubject(id: number | null): void {
    this.selectedSubjectId.set(id);
    this.authors.clear();
    this.schedule.clear();
    if (!id) return;
    this.adminApi.getSchedule(id).subscribe(items => this.fillSchedule(items));
    this.adminApi.getSubjectDetails(id).subscribe(details => {
      this.detailsForm.patchValue({
        directionId: details.directionId ?? null,
        programCode: details.programCode ?? '',
        hours: details.hours ?? null,
        objectives: details.objectives ?? '',
        postCourseMaterials: details.postCourseMaterials ?? '',
      });
      this.detailsForm.controls.hours.updateValueAndValidity();
      details.authors.forEach(a => this.authors.push(this.authorGroup(a.fullName, a.position ?? '')));
      this.hasPlan.set(!!details.hasPlan);
    });
  }

  protected addAuthor(): void {
    this.authors.push(this.authorGroup('', ''));
  }

  protected removeAuthor(index: number): void {
    this.authors.removeAt(index);
  }

  protected saveDetails(): void {
    const id = this.selectedSubjectId();
    if (!id || this.detailsForm.invalid) {
      this.detailsForm.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const v = this.detailsForm.getRawValue();
    this.adminApi.saveSubjectDetails(id, v).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success('TOAST_SAVED');
      },
      error: err => {
        this.saving.set(false);
        this.toast.error(errorMessage(err, 'ERR_GENERIC'));
      },
    });
  }

  protected uploadPlan(input: HTMLInputElement): void {
    const id = this.selectedSubjectId();
    const file = input.files?.[0];
    if (!id || !file) return;
    this.adminApi.uploadPlan(id, file).subscribe({
      next: () => {
        input.value = '';
        this.hasPlan.set(true);
        this.toast.success('TOAST_SAVED');
      },
      error: err => this.toast.error(errorMessage(err, 'ERR_GENERIC')),
    });
  }

  protected deletePlan(): void {
    const id = this.selectedSubjectId();
    if (!id) return;
    this.adminApi.deletePlan(id).subscribe(() => this.hasPlan.set(false));
  }

  private authorGroup(fullName: string, position: string): AuthorGroup {
    return this.fb.group({ fullName: [fullName, Validators.required], position: [position] });
  }
}

/** «2026-11-05T10:00» для input[type=datetime-local] — местное время, без часового пояса. */
function localDateTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
