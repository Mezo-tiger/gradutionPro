import { Component, inject, signal } from '@angular/core';
import { PublicLayoutComponent } from '../../shared/public-layout.component';
import { StateService } from '../../core/state/state.service';
import { ToastService } from '../../core/ui/toast.service';
import { CONTACT_TOPICS } from '../../core/domain/public.data';
import { submitContact } from '../../core/domain/public';

// Ported from the "contact" page and its form handler in assets/app.js. No account is needed.
@Component({
  selector: 'app-contact',
  imports: [PublicLayoutComponent],
  template: `
    <app-public-layout pageTitle="Contact support">
      <div class="page-head"><div><p class="eyebrow">Help and contact</p><h1>Send us a message</h1><p>No account is needed. You receive a reference number to follow up.</p></div></div>
      <form class="card form-grid" data-form="contact" (submit)="onSubmit($event)">
        <div class="field"><label for="contact-name">Full name</label><input id="contact-name" name="name" required></div>
        <div class="field"><label for="contact-email">Email</label><input id="contact-email" name="email" type="email" required></div>
        <div class="field full"><label for="contact-topic">Topic</label><select id="contact-topic" name="topic" required><option value="">Choose a topic</option>@for (topic of topics; track topic) {<option>{{ topic }}</option>}</select></div>
        <div class="field full"><label for="contact-message">Message (at least 20 characters)</label><textarea id="contact-message" name="message" required minlength="20"></textarea></div>
        <div class="form-actions field full"><button class="btn btn-primary" type="submit">Send message</button></div>
      </form>
      <div id="contact-result" aria-live="polite">
        @if (reference(); as ref) {
          <div class="callout mt-18" role="status"><strong>Message received.</strong> Your reference number is <span class="mono">{{ ref }}</span>. Keep it to follow up.</div>
        }
      </div>
    </app-public-layout>
  `,
})
export class ContactComponent {
  private readonly state = inject(StateService);
  private readonly toast = inject(ToastService);
  protected readonly topics = CONTACT_TOPICS;
  protected readonly reference = signal<string | null>(null);

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    try {
      let reference = '';
      this.state.repository.update(next => { reference = submitContact(next as never, data as never).reference; });
      this.reference.set(reference);
      form.reset();
    } catch (error) {
      this.toast.show((error as Error).message);
    }
  }
}
