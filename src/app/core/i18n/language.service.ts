import { Injectable, computed, effect, inject } from '@angular/core';
import { StateService } from '../state/state.service';
import { translateTree, translatePlaceholders } from './arabic';
import { setDateLocale } from '../format';

// The interface language, as the reference keeps it in the saved state. Arabic sets the page to right-to-left. Text in
// Arabic is translated where it is drawn (translateTree), and a change of language reloads the page, which redraws every
// string from the saved state, as the reference re-renders.
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly state = inject(StateService);
  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, unknown>;
  });
  readonly isArabic = computed(() => this.snapshot()['language'] === 'ar');

  constructor() {
    effect(() => {
      const arabic = this.isArabic();
      setDateLocale(arabic);
      document.documentElement.lang = arabic ? 'ar' : 'en';
      document.documentElement.dir = arabic ? 'rtl' : 'ltr';
      if (arabic) { translateTree(document.body); translatePlaceholders(); }
    });
    // Watches added nodes and changed text, so a text Angular redraws is translated too (the reference only watches added nodes,
    // because it redraws whole pages).
    const observer = new MutationObserver(records => {
      if (!this.isArabic()) return;
      records.forEach(record => {
        if (record.type === 'characterData') translateTree(record.target);
        else record.addedNodes.forEach(node => translateTree(node));
      });
      translatePlaceholders();
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  toggle(): void {
    const next = this.isArabic() ? 'en' : 'ar';
    this.state.repository.update(draft => { draft['language'] = next; });
    location.reload();
  }
}
