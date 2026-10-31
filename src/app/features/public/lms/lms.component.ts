import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { FooterComponent } from '../../../shared/footer/footer.component';
import { SiteHeaderComponent } from '../../../shared/site-header/site-header.component';

/**
 * «Дистанционное обучение (LMS)» — сведения для п. 7 требований и п. 23–27 Правил
 * организации курсов повышения квалификации: что входит в LMS и как проходит обучение.
 */
@Component({
  selector: 'app-lms',
  imports: [RouterLink, TranslatePipe, SiteHeaderComponent, FooterComponent],
  styleUrl: '../page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-site-header />
    <main class="container">
      <nav class="crumbs">
        <a routerLink="/">{{ 'CRUMB_HOME' | translate }}</a> <span>›</span>
        <span class="crumbs__current">{{ 'LMS_NAV' | translate }}</span>
      </nav>

      <header class="lms-head">
        <p class="eyebrow">{{ 'LMS_EYEBROW' | translate }}</p>
        <h1 class="page-title">{{ 'LMS_TITLE' | translate }}</h1>
        <p class="lead">{{ 'LMS_LEAD' | translate }}</p>
        <p class="lms-url">
          <span>{{ 'LMS_ADDRESS' | translate }}:</span>
          <a [href]="siteUrl">{{ siteUrl }}</a>
        </p>
        <div class="lms-actions">
          <a routerLink="/auth" class="btn btn--primary">{{ 'LMS_LOGIN' | translate }} →</a>
          <a routerLink="/courses" class="btn btn--outline">{{ 'SITE_ALL_COURSES' | translate }}</a>
        </div>
      </header>

      <section class="section">
        <h2 class="lms-h2">{{ 'LMS_PARTS_TITLE' | translate }}</h2>
        <div class="parts">
          @for (n of parts; track n) {
            <article class="part">
              <span class="part__num">{{ n }}</span>
              <h3>{{ 'LMS_PART' + n + '_TITLE' | translate }}</h3>
              <p>{{ 'LMS_PART' + n + '_TEXT' | translate }}</p>
            </article>
          }
        </div>
      </section>

      <section class="section rules">
        <h2 class="lms-h2">{{ 'LMS_RULES_TITLE' | translate }}</h2>
        <dl>
          @for (k of rules; track k) {
            <div class="rule">
              <dt>{{ 'LMS_RULE_' + k + '_TITLE' | translate }}</dt>
              <dd>{{ 'LMS_RULE_' + k + '_TEXT' | translate }}</dd>
            </div>
          }
        </dl>
      </section>
    </main>
    <app-footer />
  `,
  styles: `
    .lms-head { max-width: 900px; padding-bottom: 8px; }
    .eyebrow { margin: 0 0 8px; font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #a8861c; }
    .page-title { font-family: var(--font-serif); color: #0e2a47; font-size: clamp(26px, 3vw, 36px); font-weight: 700; }
    .lms-url { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; margin: -12px 0 24px; padding: 12px 16px; background: #f3f6fa;
               border: 1px solid #e3e8ef; border-radius: 10px; font-size: 15px; }
    .lms-url span { color: var(--muted); }
    .lms-url a { color: var(--primary); font-weight: 700; word-break: break-all; }
    .lms-actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .lms-h2 { font-family: var(--font-serif); color: #0e2a47; font-size: 24px; margin: 0 0 18px; }
    .parts { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
    .part { background: #fff; border: 1px solid #e3e8ef; border-radius: 12px; padding: 22px; }
    .part__num { display: inline-flex; width: 34px; height: 34px; align-items: center; justify-content: center; border-radius: 50%;
                 border: 1.5px solid #c9a227; color: #0e2a47; font-family: var(--font-serif); font-weight: 700; margin-bottom: 12px; }
    .part h3 { margin: 0 0 8px; color: #0e2a47; font-size: 18px; }
    .part p { margin: 0; color: #4b5866; line-height: 1.6; }
    .rules dl { margin: 0; display: flex; flex-direction: column; gap: 10px; max-width: 900px; }
    .rule { display: grid; grid-template-columns: 240px 1fr; gap: 16px; padding: 14px 0; border-bottom: 1px solid #e3e8ef; }
    .rule dt { font-weight: 700; color: #0e2a47; }
    .rule dd { margin: 0; color: #4b5866; line-height: 1.6; }
    @media (max-width: 760px) {
      .parts { grid-template-columns: 1fr; }
      .rule { grid-template-columns: 1fr; gap: 4px; }
    }
  `,
})
export class LmsComponent {
  /** Адрес LMS — текущий сайт (покажет боевой адрес на проде). */
  protected readonly siteUrl = typeof window === 'undefined' ? '' : window.location.origin + '/';
  protected readonly parts = [1, 2, 3, 4];
  protected readonly rules = ['FORMS', 'HOURS', 'CONTRACT', 'ASSESSMENT', 'CERT'];
}
