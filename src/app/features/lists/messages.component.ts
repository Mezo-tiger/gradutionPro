import { Component, computed, inject, input, signal } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { RoleId } from '../../core/domain/domain';
import { userFor } from '../../core/domain/visibility';
import { conversationsOf, replyConversation, Conversation } from '../../core/domain/messages';
import { formatDate } from '../../core/format';

// The messages screen: the account's conversations with the Maritime Support Centre, one open at a time, and a reply box for an
// open conversation. Conversations are stored in this browser until the back end is connected.
@Component({
  selector: 'app-messages',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="'messages'">
      <div class="page-head"><div><p class="eyebrow">Communication</p><h1>Messages</h1><p>Your conversations with the Maritime Support Centre. Start a new request from Support.</p></div></div>
      <div class="grid-2">
        <section class="card">
          <div class="card-head"><h2>Conversations</h2></div>
          <div class="data-list">
            @for (item of conversations(); track item.id) {
              <div class="data-row">
                <div><strong>{{ item.subject }}</strong><span class="meta">{{ date(item.createdAt) }}{{ item.applicationId ? ' · ' + item.applicationId : '' }}</span></div>
                <span class="badge">{{ item.status === 'Open' ? 'Open' : 'Resolved' }}</span>
                <button class="btn btn-secondary btn-sm" type="button" (click)="open(item.id)">Open</button>
              </div>
            } @empty {
              <div class="empty-state"><h3>No conversations yet</h3><p>Requests you send from Support appear here.</p></div>
            }
          </div>
        </section>
        <section class="card">
          @if (selected(); as item) {
            <div class="card-head"><h2>{{ item.subject }}</h2><span class="badge">{{ item.status }}</span></div>
            <div class="data-list">
              @for (entry of item.messages; track $index) {
                <div class="data-row"><div><strong>{{ entry.from === 'user' ? 'You' : 'Maritime Support Centre' }}</strong><span class="meta">{{ date(entry.at) }}</span><p>{{ entry.text }}</p></div></div>
              }
            </div>
            @if (item.status === 'Open') {
              <form class="form-grid" data-form="reply" (submit)="reply($event, item.id)">
                <div class="field full"><label for="msg-reply">Your reply</label><textarea id="msg-reply" name="text" required minlength="10"></textarea></div>
                <div class="form-actions field full"><button class="btn btn-primary" type="submit">Send reply</button></div>
              </form>
            }
          } @else {
            <div class="empty-state"><h3>Select a conversation</h3><p>Open a conversation to read its messages and reply.</p></div>
          }
        </section>
      </div>
    </app-app-shell>
  `,
})
export class MessagesComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();
  protected readonly date = formatDate;
  private readonly selectedId = signal<string | null>(null);

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, unknown>;
  });
  private readonly userId = computed(() => userFor(this.snapshot() as never, this.role() as RoleId)?.id);
  protected readonly conversations = computed<Conversation[]>(() => conversationsOf(this.snapshot(), this.userId()));
  protected readonly selected = computed<Conversation | null>(() => this.conversations().find(item => item.id === this.selectedId()) ?? null);

  protected open(id: string): void {
    this.selectedId.set(id);
  }

  protected reply(event: Event, id: string): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const text = String((new FormData(form)).get('text') ?? '');
    const userId = this.userId() ?? '';
    const sent = this.state.mutate('Reply sent.', next => replyConversation(next, id, userId, text));
    if (sent) form.reset();
  }
}
