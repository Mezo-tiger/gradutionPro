import { Component, input } from '@angular/core';

// Shown only for screens that are not migrated yet. It states the status instead of pretending the screen works.
@Component({
  selector: 'app-screen-placeholder',
  template: `
    <main class="screen-status">
      <p class="eyebrow">Migration status: not migrated yet</p>
      <h1>{{ title() }}</h1>
      <p>Route <code>{{ route() }}</code> is registered and guarded. The screen itself is not ported yet.</p>
      <p class="legacy">Legacy file(s): {{ legacy() }}</p>
    </main>
  `,
  styles: [`
    .screen-status { max-width: 760px; margin: 48px auto; padding: 0 24px; font-family: system-ui, sans-serif; }
    .eyebrow { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #8a5a00; font-weight: 700; }
    code { font-size: 13px; }
    .legacy { color: #566a79; font-size: 14px; }
  `],
})
export class ScreenPlaceholderComponent {
  readonly title = input.required<string>();
  readonly route = input.required<string>();
  readonly legacy = input.required<string>();
}
