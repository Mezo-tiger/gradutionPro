import { Component, computed, inject, input, signal } from '@angular/core';
import { PublicLayoutComponent } from '../../shared/public-layout.component';
import { PRECHECK_QUESTIONS } from '../../core/domain/public.data';
import { publicPrecheck, PrecheckResult } from '../../core/domain/public';
import { SERVICES } from '../../core/domain/catalogue.data';
import { ToastService } from '../../core/ui/toast.service';

// Ported from the "precheck" page and its form handler in assets/app.js.
// Three questions, nothing saved, no request created. Answers are only read to show the result.
@Component({
  selector: 'app-precheck',
  imports: [PublicLayoutComponent],
  template: `
    <app-public-layout pageTitle="Eligibility check">
      <div class="page-head"><div><p class="eyebrow">Before you sign in</p><h1>Check eligibility{{ chosenTitle() ? ': ' + chosenTitle() : '' }}</h1><p>Answer three questions. Your answers are not saved and no request is created.</p></div></div>
      <form class="card form-grid" data-form="precheck" (submit)="onSubmit($event)">
        @for (question of questions; track question.id) {
          <fieldset class="field full">
            <legend>{{ question.text }}</legend>
            <label class="choice"><input type="radio" [name]="question.id" value="yes" required (change)="answer(question.id, 'yes')"> Yes</label>
            <label class="choice"><input type="radio" [name]="question.id" value="no" (change)="answer(question.id, 'no')"> No</label>
          </fieldset>
        }
        <div class="form-actions field full"><button class="btn btn-primary" type="submit">Check my eligibility</button></div>
      </form>
      <div id="precheck-result" aria-live="polite">
        @if (result(); as r) {
          @if (r.eligible) {
            <section class="card mt-18"><h2>Eligible</h2><p>Your answers do not block this service. Sign in to start the application. Nothing has been saved yet.</p><a class="btn btn-primary" href="#/public/login">Sign in to start</a></section>
          } @else {
            <section class="card mt-18"><h2>Not eligible yet</h2><div class="data-list">@for (item of r.failed; track item.label) {<div class="data-row"><strong>{{ item.label }}</strong><span>{{ item.nextAction }}</span></div>}</div></section>
          }
        }
      </div>
    </app-public-layout>
  `,
})
export class PrecheckComponent {
  // Bound from the route. Empty when the page is opened without a service.
  readonly id = input<string>('');
  protected readonly questions = PRECHECK_QUESTIONS;
  protected readonly chosenTitle = computed(() => SERVICES.find(item => item.id === this.id())?.title ?? '');
  private readonly answers = signal<Record<string, 'yes' | 'no'>>({});
  private readonly toast = inject(ToastService);
  protected readonly result = signal<PrecheckResult | null>(null);

  protected answer(questionId: string, value: 'yes' | 'no'): void {
    this.answers.update(current => ({ ...current, [questionId]: value }));
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const current = this.answers();
    const answered = PRECHECK_QUESTIONS.every(question => current[question.id] === 'yes' || current[question.id] === 'no');
    if (!answered) {
      this.toast.show('Answer all three questions.');
      return;
    }
    const answers = Object.fromEntries(PRECHECK_QUESTIONS.map(question => [question.id, current[question.id] === 'yes']));
    this.result.set(publicPrecheck(answers));
  }
}
