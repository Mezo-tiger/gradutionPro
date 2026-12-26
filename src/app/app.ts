import { Component, inject, signal } from '@angular/core';
import { LanguageService } from './core/i18n/language.service';
import { RouterOutlet } from '@angular/router';
import { ToastComponent } from './shared/toast.component';
import { DialogComponent } from './shared/dialog.component';

@Component({
  imports: [RouterOutlet, ToastComponent, DialogComponent],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('maritime-ng');
  // Starts the language handling for the whole app (direction, and translation in Arabic).
  private readonly language = inject(LanguageService);
}
