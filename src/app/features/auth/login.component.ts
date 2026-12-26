import { LanguageService } from '../../core/i18n/language.service';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import type { Role } from '../../core/auth/role';
import { StateService } from '../../core/state/state.service';
import { ToastService } from '../../core/ui/toast.service';
import { signIn, SignInResult, SignInState } from '../../core/domain/sign-in';

// Ported from login() and the sign-in handler in assets/app.js. Same markup and copy.
@Component({
  selector: 'app-login',
  template: `
    <main id="main" class="auth-shell">
      <section class="auth-visual photo-login">
        <a class="brand" href="#/public/landing" aria-label="Maritime Digital Services">
          <img class="brand-logo" src="assets/brand/logo-ship.png" alt="" width="56" height="56">
          <span class="brand-copy"><strong>Maritime Digital Services</strong><span>National Maritime Gateway</span></span>
        </a>
        <div class="auth-quote"><p class="eyebrow">Secure account access</p><h2>Your vessels, applications, certificates, and services in one place.</h2><p>Access the portal assigned to your account. Authentication will connect to the national identity service when the backend is integrated.</p></div>
      </section>
      <section class="auth-panel">
        <div class="auth-card">
          <div class="page-actions"><button class="icon-button" type="button" [attr.aria-label]="lang.isArabic() ? 'English' : 'العربية'" (click)="lang.toggle()">{{ lang.isArabic() ? 'EN' : 'AR' }}</button></div>
          <p class="eyebrow">Account access</p>
          <h1>Sign in</h1>
          <p>Enter the email and password for your account. Your role and portal are assigned by the platform administrator.</p>
          <form class="auth-form form-grid" data-form="signin" (submit)="onSubmit($event)">
            <div class="field full"><label>Email address</label><input name="email" type="email" autocomplete="username" required (input)="email.set(value($event))"></div>
            <div class="field full"><label>Password</label><input name="password" type="password" autocomplete="current-password" minlength="8" required (input)="password.set(value($event))"></div>
            <p class="meta field full">Your portal is set by your account. Demo accounts: ahmed@example.test (Ship Owner), maha@albahri.example.test (Company Owner), sarah@authority.example.test (Reviewing Officer), khalid@authority.example.test (Approvals Manager), noor@platform.example.test (Platform Administrator).</p>
            <div class="auth-row-between field full"><label><input name="remember" type="checkbox"> Remember this account</label><a href="#/public/forgot-password">Forgot password?</a></div>
            <div class="form-actions field full"><button class="btn btn-primary full-width" type="submit">Sign in securely</button></div>
          </form>
          <div class="auth-switch">New to Maritime Digital Services? <a href="#/public/register">Create an account</a></div>
          <div class="security-note"><strong>Account security</strong><span>Identity verification and authorization will be completed by the national identity service and the connected government systems.</span></div>
        </div>
      </section>
    </main>
  `,
})
export class LoginComponent {
  protected readonly lang = inject(LanguageService);
  private readonly state = inject(StateService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly email = signal('');
  protected readonly password = signal('');
  private readonly toast = inject(ToastService);

  // The inputs are not bound back to their values: setting a value from code would clear the browser's
  // knowledge that the user typed it, and then the minimum length rule would stop applying.
  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    // The result is written inside the update callback; a holder keeps its type narrowing correct.
    const box: { result?: SignInResult } = {};
    this.state.repository.update(next => {
      box.result = signIn(next as unknown as SignInState, this.email(), this.password());
    });
    const outcome: SignInResult = box.result ?? { ok: false, message: 'Email or password is incorrect.' };
    if (!outcome.ok) {
      this.toast.show(outcome.message);
      return;
    }
    if (outcome.notice) this.toast.show(outcome.notice);
    this.auth.signIn(outcome.role as Role);
    this.router.navigateByUrl(`/${outcome.role}/dashboard`);
  }
}
