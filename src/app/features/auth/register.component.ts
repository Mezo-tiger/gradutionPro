import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { StateService } from '../../core/state/state.service';
import {
  ACCOUNT_TYPE_OPTIONS, accountTypeOption, AccountTypeOption, checkOtp, canResendOtp, createOtpChallenge,
  findAccountConflict, OtpChallenge, registerAccount, validateAccountDetails, validatePassword,
} from '../../core/domain/account';
import { ROLE } from '../../core/domain/domain';
import { ToastService } from '../../core/ui/toast.service';

// Ported from registerPage() and the register-step handler in assets/app.js.
// Three steps: details, the one-time code, and the password. The state is kept here, so leaving the page resets it,
// as the source does.
type Draft = Record<string, string>;

@Component({
  selector: 'app-register',
  template: `
    <main id="main" class="auth-shell">
      <section class="auth-visual photo-register">
        <a class="brand" href="#/public/landing" aria-label="Maritime Digital Services">
          <img class="brand-logo" src="assets/brand/logo-ship.png" alt="" width="56" height="56">
          <span class="brand-copy"><strong>Maritime Digital Services</strong><span>National Maritime Gateway</span></span>
        </a>
        <div class="auth-quote"><p class="eyebrow">Create your account</p><h2>Register once and manage every vessel and service in one place.</h2><p>Your vessels, applications, invoices and certificates stay in one secure profile.</p></div>
      </section>
      <section class="auth-panel register-panel">
        <div class="auth-card">
          <div class="page-head"><div><p class="eyebrow">Account registration · step {{ step() + 1 }} of 3</p><h1>{{ titles[step()] }}</h1><p>Create your maritime services account.</p></div></div>

          @if (step() === 0) {
            <form class="card form-grid account-form" data-form="register-step" data-step="0" (submit)="submitDetails($event)">
              <div class="field full"><label for="acc-type">Account type</label>
                <select id="acc-type" name="type" data-account-type (change)="changeType($event)">
                  @for (option of options; track option.value) {
                    <option [value]="option.value" [selected]="option.value === type().value">{{ option.label }}</option>
                  }
                </select>
                @if (errors()['type']; as e) { <span class="field-error" role="alert">{{ e }}</span> }
                <p class="meta">Authorised agents join by invitation from an owner or company. Government roles are assigned only by the platform administrator.</p>
              </div>
              <div class="field"><label for="acc-name">Full name</label><input id="acc-name" name="name" type="text" [value]="draft()['name'] ?? ''">@if (errors()['name']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
              @if (type().value === 'company') {
                <div class="field"><label for="acc-companyName">Company name</label><input id="acc-companyName" name="companyName" type="text" [value]="draft()['companyName'] ?? ''">@if (errors()['companyName']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
              }
              <div class="field"><label for="acc-identifier">{{ type().identifierLabel }}</label><input id="acc-identifier" name="identifier" type="text" [value]="draft()['identifier'] ?? ''">@if (errors()['identifier']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
              <div class="field"><label for="acc-email">Email address</label><input id="acc-email" name="email" type="email" [value]="draft()['email'] ?? ''">@if (errors()['email']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
              <div class="field"><label for="acc-phone">Mobile number (Egypt)</label><input id="acc-phone" name="phone" type="tel" placeholder="01012345678" [value]="draft()['phone'] ?? ''">@if (errors()['phone']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
              <div class="field"><label for="acc-language">Preferred language</label><select id="acc-language" name="language"><option value="English" [selected]="draft()['language'] !== 'Arabic'">English</option><option value="Arabic" [selected]="draft()['language'] === 'Arabic'">Arabic</option></select></div>
              <div class="form-actions field full"><button class="btn btn-primary" type="submit">Continue</button></div>
            </form>
          }

          @if (step() === 1) {
            <form class="card form-grid" data-form="register-step" data-step="1" (submit)="submitCode($event)">
              <div class="field full"><p>We sent a 6-digit code to <strong>{{ draft()['email'] }}</strong>. It is valid for 10 minutes.</p>
                <div class="callout"><strong>Prototype only:</strong> email delivery is simulated here. Your code is <span class="mono" data-testid="otp-code">{{ challenge()?.code ?? '' }}</span>. This line must be removed before any real deployment.</div>
              </div>
              <div class="field full"><label for="acc-code">Verification code</label><input id="acc-code" name="code" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code">@if (errors()['code']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
              <div class="form-actions field full">
                <button class="btn btn-secondary" type="button" data-action="register-back" (click)="back()">Back</button>
                <button class="btn btn-secondary" type="button" data-action="register-resend" [disabled]="!canResend()" (click)="resend()">Resend code</button>
                <button class="btn btn-primary" type="submit">Verify and continue</button>
              </div>
              @if (!canResend()) { <p class="meta field full">You can request a new code 45 seconds after the last one.</p> }
            </form>
          }

          @if (step() === 2) {
            <form class="card form-grid" data-form="register-step" data-step="2" (submit)="submitPassword($event)">
              <div class="field"><label for="acc-password">Password</label><input id="acc-password" name="password" type="password" autocomplete="new-password" minlength="8">@if (errors()['password']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
              <div class="field"><label for="acc-confirm">Confirm password</label><input id="acc-confirm" name="confirm" type="password" autocomplete="new-password">@if (errors()['confirm']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
              <div class="field full"><label class="choice"><span><input name="twoFactor" type="checkbox" [checked]="forced()" [disabled]="forced()"> Enable two-factor authentication{{ forced() ? ' (required for this account type)' : '' }}</span></label></div>
              @if (forced()) { <input type="hidden" name="twoFactor" value="on"> }
              <p class="meta field full">Use at least 8 characters, including a letter and a number.</p>
              <div class="form-actions field full"><button class="btn btn-secondary" type="button" data-action="register-back" (click)="back()">Back</button><button class="btn btn-primary" type="submit">Create account</button></div>
            </form>
          }

          <p class="auth-switch">Already registered? <a href="#/public/login">Sign in</a></p>
        </div>
      </section>
    </main>
  `,
})
export class RegisterComponent {
  private readonly state = inject(StateService);
  private readonly router = inject(Router);
  protected readonly options = ACCOUNT_TYPE_OPTIONS;
  protected readonly titles = ['Your details', 'Verify your email', 'Password and security'];
  protected readonly step = signal(0);
  protected readonly draft = signal<Draft>({ type: 'owner', language: 'English' });
  protected readonly type = computed<AccountTypeOption>(() => accountTypeOption(this.draft()['type']) ?? ACCOUNT_TYPE_OPTIONS[0]);
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly challenge = signal<OtpChallenge | null>(null);
  private readonly toast = inject(ToastService);
  protected readonly forced = computed(() => this.type().value !== 'owner');
  // Evaluated when the page is drawn, as the source does when it re-renders.
  protected readonly canResend = computed(() => {
    const c = this.challenge();
    return c !== null && canResendOtp(c, new Date());
  });

  private values(event: Event): Record<string, string> {
    return Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
  }

  protected changeType(event: Event): void {
    const form = (event.target as HTMLSelectElement).closest('form') as HTMLFormElement;
    const current = Object.fromEntries(new FormData(form)) as Record<string, string>;
    this.draft.update(d => ({ ...d, ...current, type: (event.target as HTMLSelectElement).value }));
    this.errors.set({});
  }

  protected submitDetails(event: Event): void {
    event.preventDefault();
    const data = this.values(event);
    const next: Draft = { ...this.draft(), type: data['type'], name: data['name'] ?? '', companyName: data['companyName'] || '', identifier: data['identifier'] ?? '', email: data['email'] ?? '', phone: data['phone'] ?? '', language: data['language'] || 'English' };
    this.draft.set(next);
    const check = validateAccountDetails(next);
    const errors: Record<string, string> = { ...check.errors };
    if (check.valid) {
      const conflict = findAccountConflict(this.state.repository.getState() as never, next);
      if (conflict) errors[conflict.field] = conflict.message;
    }
    this.errors.set(errors);
    if (Object.keys(errors).length) {
      this.toast.show('Please correct the highlighted fields.');
      return;
    }
    this.challenge.set(createOtpChallenge(new Date()));
    this.step.set(1);
  }

  protected submitCode(event: Event): void {
    event.preventDefault();
    const challenge = this.challenge();
    const outcome = challenge ? checkOtp(challenge, this.values(event)['code'], new Date()) : { ok: false as const, reason: 'expired' as const, message: 'This code has expired. Request a new one.' };
    if (!outcome.ok) {
      this.errors.set({ code: outcome.message });
      return;
    }
    this.errors.set({});
    this.step.set(2);
  }

  protected submitPassword(event: Event): void {
    event.preventDefault();
    const data = this.values(event);
    const password = validatePassword(data['password'], data['confirm']);
    if (!password.valid) {
      this.errors.set(password.errors);
      return;
    }
    let created: { role: string } | null = null;
    try {
      this.state.repository.update(next => {
        created = registerAccount(next as never, { ...this.draft(), twoFactor: Boolean(data['twoFactor']) } as never, new Date()) as { role: string };
      });
    } catch (error) {
      this.toast.show((error as Error).message);
      return;
    }
    const role = (created as { role: string } | null)?.role;
    this.toast.show(role === ROLE.COMPANY
      ? 'Company registered. An officer must verify the registration number before services open.'
      : role === ROLE.PROFESSIONAL
        ? 'Professional account submitted. Sign-in opens after your licence is verified.'
        : 'Account created. You can sign in now.');
    this.router.navigateByUrl('/public/login');
  }

  protected back(): void {
    this.step.update(s => Math.max(0, s - 1));
    this.errors.set({});
  }

  protected resend(): void {
    const c = this.challenge();
    if (!c || !canResendOtp(c, new Date())) {
      this.toast.show('You can request a new code 45 seconds after the last one.');
      return;
    }
    this.challenge.set(createOtpChallenge(new Date()));
    this.errors.set({});
    this.toast.show('A new code was sent.');
  }
}
