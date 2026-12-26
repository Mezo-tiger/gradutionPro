import { Component, ElementRef, effect, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { DialogConfig, DialogField, DialogService } from '../core/ui/dialog.service';

// Ported from openModal() and closeModal() in assets/app.js. The first field takes focus when the dialog opens.
@Component({
  selector: 'app-dialog',
  template: `
    @if (dialog.current(); as d) {
      <div class="modal-backdrop" data-action="close-modal" (click)="backdrop($event)">
        <section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <h2 id="modal-title">{{ d.title }}</h2>
          <p>{{ d.description }}</p>
          @if (d.details?.length) {
            <div [class]="d.detailsClass ?? 'callout'">@for (line of d.details; track $index) { @if (line.html) { <div [innerHTML]="safe(line.html)"></div> } @else if (line.strong) { <strong>{{ line.text }}</strong> } @else { <p [class.mono]="line.mono" [style.word-break]="line.mono ? 'break-all' : null" [style.white-space]="line.preLine ? 'pre-line' : null">{{ line.text }}</p> } }</div>
          }
          <form class="form-grid" [attr.data-form]="d.formType" (submit)="onSubmit($event, d)">
            @for (field of d.fields; track field.name) {
              @if (field.kind === 'checkboxes') {
                <fieldset class="field full"><legend>{{ field.label }}</legend>
                  @for (choice of field.choices ?? []; track choice.value) {
                    <label class="choice"><span><input type="checkbox" [name]="field.name" [value]="choice.value" [checked]="choice.checked"> {{ choice.label }}</span></label>
                  }
                </fieldset>
              } @else {
              <div class="field" [class.full]="isFull(field)">
                <label>{{ field.label }}</label>
                @switch (field.kind) {
                  @case ('select') {
                    <select [name]="field.name" [required]="!!field.required">@for (option of field.options ?? []; track $index) { <option [value]="optionValue(option)" [selected]="optionValue(option) === field.value">{{ optionLabel(option) }}</option> }</select>
                  }
                  @case ('date') {
                    <input type="date" [name]="field.name" [required]="!!field.required">
                  }
                  @case ('email') {
                    <input type="email" [name]="field.name" [required]="!!field.required">
                  }
                  @case ('datetime') {
                    <input type="datetime-local" [name]="field.name" [required]="!!field.required">
                  }
                  @case ('text') {
                    <input type="text" [name]="field.name" [required]="!!field.required">
                  }
                  @case ('file') {
                    <input type="file" [name]="field.name" [attr.accept]="field.accept ?? null" [required]="!!field.required">
                  }
                  @case ('number') {
                    <input type="number" [name]="field.name" [required]="!!field.required" [attr.min]="field.min ?? null" [attr.step]="field.step ?? null" [attr.value]="field.value ?? null">
                  }
                  @default {
                    <textarea [name]="field.name" [required]="!!field.required" [attr.minlength]="field.minlength ?? null" [attr.placeholder]="field.placeholder ?? null">{{ field.value ?? '' }}</textarea>
                  }
                }
              </div>
              }
            }
            <div class="form-actions field full">
              <button class="btn btn-secondary" type="button" data-action="close-modal" (click)="dialog.close()">Cancel</button>
              <button class="btn btn-primary" type="submit">{{ d.actionLabel }}</button>
            </div>
          </form>
        </section>
      </div>
    }
  `,
})
export class DialogComponent {
  protected readonly dialog = inject(DialogService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly sanitizer = inject(DomSanitizer);

  constructor() {
    // Each time a dialog opens, its first field takes focus, as the source does.
    effect(() => {
      if (this.dialog.current()) {
        setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('input, textarea, select')?.focus());
      }
    });
  }

  protected optionValue(option: string | { value: string; label: string }): string {
    return typeof option === 'string' ? option : option.value;
  }

  protected optionLabel(option: string | { value: string; label: string }): string {
    return typeof option === 'string' ? option : option.label;
  }

  protected isFull(field: DialogField): boolean {
    return field.full ?? ['textarea', 'select', 'file'].includes(field.kind);
  }

  protected safe(html: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }

  protected backdrop(event: Event): void {
    if (event.target === event.currentTarget) this.dialog.close();
  }

  protected onSubmit(event: Event, config: DialogConfig): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const entries = new FormData(form);
    const data: Record<string, string> = {};
    const files: Record<string, File | null> = {};
    for (const [key, value] of entries.entries()) {
      if (value instanceof File) files[key] = value.name ? value : null;
      else data[key] = data[key] !== undefined ? `${data[key]},${value}` : value;
    }
    // An action may open another dialog (an invitation link after an invitation); this one only closes if it is still open.
    const handled = (config as { submit: (d: Record<string, string>, f: Record<string, File | null>) => boolean }).submit(data, files);
    if (handled && this.dialog.current() === config as never) this.dialog.close();
  }
}
