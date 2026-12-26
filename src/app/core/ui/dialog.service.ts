import { Injectable, signal } from '@angular/core';

export interface DialogField {
  kind: 'textarea' | 'select' | 'number' | 'date' | 'file' | 'text' | 'datetime' | 'email' | 'checkboxes';
  // For checkboxes: each choice with whether it starts checked. Their values come back joined with commas under the name.
  choices?: { value: string; label: string; checked: boolean }[];
  // Whether the field takes the full width of the form (the source's "field full"). Textareas, selects and files do by default.
  full?: boolean;
  // For a file field: the types accepted by the picker.
  accept?: string;
  name: string;
  label: string;
  required?: boolean;
  minlength?: number;
  placeholder?: string;
  // The option that starts selected (for a select), and the starting value of a text or number field.
  // Plain values, or value and label where the shown text differs from the value.
  options?: readonly (string | { value: string; label: string })[];
  // The starting value: the text of a textarea, the value of a number input (as the source writes them).
  value?: string;
  min?: string;
  step?: string;
}

export interface DialogConfig {
  // The form's name, as the source sets it (data-form), so the page can tell which dialog is open.
  formType: string;
  title: string;
  description: string;
  fields: DialogField[];
  actionLabel: string;
  // Returns true when the change was made: the dialog closes. False keeps it open, as the source does.
  // Text values by name, and the chosen file (if any) by name.
  // Extra text lines shown in the dialog (for example an invitation link), each optionally in monospace.
  // A line may also be static HTML written in the code (never user input): it is shown as markup, as the source shows it.
  details?: { text?: string; html?: string; mono?: boolean; strong?: boolean; preLine?: boolean }[];
  // The class of the box the detail lines are in (the source uses a callout for a link, a document sheet for a preview).
  detailsClass?: string;
  submit: (data: Record<string, string>, files: Record<string, File | null>) => boolean;
}

// One dialog at a time, as the source has one modal root.
@Injectable({ providedIn: 'root' })
export class DialogService {
  readonly current = signal<DialogConfig | null>(null);

  open(config: DialogConfig): void {
    this.current.set(config);
  }

  close(): void {
    this.current.set(null);
  }
}
