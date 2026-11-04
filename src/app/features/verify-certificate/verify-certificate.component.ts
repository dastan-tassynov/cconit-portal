import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { CourseApiService } from '../../core/api/course-api.service';
import { CertificateVerification } from '../../core/api/models';
import { LanguageService } from '../../core/i18n/language.service';
import { FooterComponent } from '../../shared/footer/footer.component';
import { SiteHeaderComponent } from '../../shared/site-header/site-header.component';

/** Публичная проверка подлинности сертификата: по номеру с документа или по коду из ссылки. */
@Component({
  selector: 'app-verify-certificate',
  imports: [RouterLink, FormsModule, DatePipe, TranslatePipe, SiteHeaderComponent, FooterComponent],
  templateUrl: './verify-certificate.component.html',
  styleUrl: './verify-certificate.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerifyCertificateComponent {
  private readonly courseApi = inject(CourseApiService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);

  readonly uuid = input.required<string>();

  protected readonly loading = signal(true);
  protected readonly certificate = signal<CertificateVerification | null>(null);
  protected readonly error = signal<'not-found' | 'network' | null>(null);
  protected code = '';

  constructor() {
    effect(() => this.verify(this.uuid(), this.language.current()));
  }

  /** Проверить другой номер — та же страница с новым параметром. */
  protected checkAnother(): void {
    const code = this.code.trim();
    if (code) this.router.navigate(['/verify/certificate', code]);
  }

  /** Локаль дат: казахский или русский. */
  protected locale(): string {
    return this.language.current() === 'kk' ? 'kk' : 'ru';
  }

  private verify(code: string, _lang: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.code = '';
    this.courseApi.verifyCertificate(code).subscribe({
      next: cert => {
        this.certificate.set(cert);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.certificate.set(null);
        this.error.set(err.status === 404 ? 'not-found' : 'network');
        this.loading.set(false);
      },
    });
  }
}
