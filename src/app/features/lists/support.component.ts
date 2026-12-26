import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { RoleId } from '../../core/domain/domain';
import { userFor, visibleApplications } from '../../core/domain/visibility';
import { openConversation } from '../../core/domain/messages';
import { HELP_ARTICLES, HELP_TOPICS } from '../../core/domain/public.data';

// The support screen for an account: the help centre answers, and a request form. A request opens a conversation in Messages.
@Component({
  selector: 'app-support',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="'support'">
      <div class="page-head"><div><p class="eyebrow">Help and guidance</p><h1>Support centre</h1><p>Find answers to common questions, or send a request to the Maritime Support Centre.</p></div></div>
      <div class="grid-2">
        <section class="card">
          <div class="card-head"><h2>Frequently asked questions</h2></div>
          @for (topic of topics; track topic) {
            <h3>{{ topic }}</h3>
            @for (article of articlesOf(topic); track article.id) {
              <details class="faq"><summary>{{ article.question }}</summary><p>{{ article.answer }}</p></details>
            }
          }
        </section>
        <form class="card form-grid" data-form="support" (submit)="submit($event)">
          <div class="field full"><label for="sup-subject">Subject</label><input id="sup-subject" name="subject" required minlength="3" maxlength="120"></div>
          <div class="field full"><label for="sup-app">Related application (optional)</label>
            <select id="sup-app" name="applicationId"><option value="">General enquiry</option>
              @for (id of applicationIds(); track id) { <option [value]="id">{{ id }}</option> }
            </select>
          </div>
          <div class="field full"><label for="sup-message">Message</label><textarea id="sup-message" name="message" required minlength="10" maxlength="2000"></textarea></div>
          <div class="form-actions field full"><button class="btn btn-primary" type="submit">Submit request</button></div>
        </form>
      </div>
    </app-app-shell>
  `,
})
export class SupportComponent {
  private readonly state = inject(StateService);
  private readonly router = inject(Router);
  readonly role = input.required<Role>();
  protected readonly topics = HELP_TOPICS;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, unknown>;
  });
  protected readonly applicationIds = computed(() =>
    (visibleApplications(this.snapshot() as never, this.role() as RoleId) as unknown as { id: string }[]).map(item => item.id));

  protected articlesOf(topic: string) {
    return HELP_ARTICLES.filter(item => item.topic === topic);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const data = new FormData(form);
    const userId = userFor(this.snapshot() as never, this.role() as RoleId)?.id ?? '';
    const applicationId = String(data.get('applicationId') ?? '') || null;
    const sent = this.state.mutate('Request sent. Follow it in Messages.', next => {
      openConversation(next, { ownerId: userId, subject: String(data.get('subject') ?? ''), applicationId, message: String(data.get('message') ?? '') });
    });
    if (sent) {
      form.reset();
      this.router.navigateByUrl(`/${this.role()}/messages`);
    }
  }
}
