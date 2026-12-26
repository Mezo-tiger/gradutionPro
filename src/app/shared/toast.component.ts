import { Component, inject } from '@angular/core';
import { ToastService } from '../core/ui/toast.service';

@Component({
  selector: 'app-toast',
  template: `<div class="toast" [class.show]="!!toast.message()" role="status">{{ toast.message() ?? '' }}</div>`,
})
export class ToastComponent {
  protected readonly toast = inject(ToastService);
}
