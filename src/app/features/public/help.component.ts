import { Component, computed, input, signal } from '@angular/core';
import { PublicLayoutComponent } from '../../shared/public-layout.component';
import { HELP_TOPICS } from '../../core/domain/public.data';
import { searchHelp } from '../../core/domain/public';

// Ported from helpCentre() and the live search in assets/app.js.
// Results are grouped by topic; a topic link narrows the list, and search works inside it.
@Component({
  selector: 'app-help',
  imports: [PublicLayoutComponent],
  template: `
    <app-public-layout pageTitle="Help centre">
      <div class="page-head"><div><p class="eyebrow">Help and guidance</p><h1>Help centre</h1><p>Search the questions or browse by topic. Answers describe how the platform works today.</p></div></div>
      <form class="card form-grid" role="search" (submit)="$event.preventDefault()">
        <div class="field full"><label for="help-search">Search questions</label><input id="help-search" type="search" data-help-search placeholder="for example: fee, document, certificate" (input)="term.set(value($event))"></div>
      </form>
      <nav class="filter-chips mt-18" aria-label="Topics">
        <a class="filter-chip" [class.active]="!topic()" href="#/public/help">All topics</a>
        @for (item of topics; track item) {
          <a class="filter-chip" [class.active]="topic() === item" [attr.href]="'#/public/help/' + encode(item)" [attr.data-help-topic]="item">{{ item }}</a>
        }
      </nav>
      <div id="help-results" aria-live="polite" [attr.data-help-topic-current]="topic() ?? ''">
        @if (results().length === 0) {
          <div class="callout mt-18" role="status"><strong>No answers found.</strong> Try other words, choose another topic, or <a href="#/public/contact">send us a message</a>.</div>
        } @else {
          @for (group of groups(); track group.topic) {
            <section class="card mt-18"><h2>{{ group.topic }}</h2>
              @for (article of group.articles; track article.id) {
                <details class="faq"><summary>{{ article.question }}</summary><p class="muted">{{ article.answer }}</p></details>
              }
            </section>
          }
        }
      </div>
      <div class="card mt-18"><h2>Still need help?</h2><p class="muted">Send a message to the Maritime Support Centre. You will receive a reference number to follow up.</p><a class="btn btn-primary" href="#/public/contact">Contact support</a></div>
    </app-public-layout>
  `,
})
export class HelpComponent {
  // Bound from the route: a topic name, or empty for all topics.
  readonly topic = input<string>('');
  protected readonly topics = HELP_TOPICS;
  protected readonly term = signal('');
  protected readonly results = computed(() => searchHelp(this.term(), this.validTopic()));
  protected readonly groups = computed(() => {
    const results = this.results();
    return HELP_TOPICS
      .filter(item => results.some(article => article.topic === item))
      .map(item => ({ topic: item, articles: results.filter(article => article.topic === item) }));
  });
  private readonly validTopic = computed(() => (HELP_TOPICS as readonly string[]).includes(this.topic()) ? this.topic() : '');
  protected readonly topicIsChosen = computed(() => this.validTopic() !== '');

  protected encode(topic: string): string {
    return encodeURIComponent(topic);
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
