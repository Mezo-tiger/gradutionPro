import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { DialogService } from '../../core/ui/dialog.service';
import { Role } from '../../core/auth/role';
import { ROLE, RoleId } from '../../core/domain/domain';
import { visibleApplications } from '../../core/domain/visibility';
import { badgeType } from '../../core/format';
import { documentContent, downloadText } from '../../core/files/document-content';
import { escapeHtml, badgeHtml } from '../../core/markup';

// Ported from the documents page in assets/app.js: the documents of the visible applications, with a metadata preview
// and a text download. The source file itself comes from the document service, which is not connected yet.
@Component({
  selector: 'app-documents',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="documents">
      <div class="page-head"><div><p class="eyebrow">Evidence management</p><h1>{{ heading() }}</h1><p>Documents remain related to an application and vessel.</p></div></div>
      <section class="card"><div class="data-list">
        @for (doc of documents(); track doc.id) {
          <div class="data-row">
            <div><strong>{{ doc.name }}</strong><span class="meta mono">{{ doc.applicationId }}</span></div>
            <div><span class="badge badge-{{ tone(doc.status) }}">{{ doc.status }}</span></div>
            <div class="row-actions"><button class="btn btn-secondary btn-sm" type="button" data-action="document-preview" [attr.data-id]="doc.id" (click)="preview(doc.id)">Preview</button><button class="btn btn-secondary btn-sm" type="button" data-action="document-download" [attr.data-id]="doc.id" (click)="download(doc.id)">Download</button></div>
          </div>
        } @empty {
          <div class="empty-state"><h3>No documents</h3><p>Documents in this record scope will appear here.</p></div>
        }
      </div></section>
    </app-app-shell>
  `,
})
export class DocumentsComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  readonly role = input.required<Role>();
  protected readonly tone = badgeType;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly heading = computed(() => (this.role() === ROLE.OFFICER ? 'Document verification' : 'Documents'));
  protected readonly documents = computed(() => {
    const ids = new Set((visibleApplications(this.snapshot() as never, this.role() as RoleId) as unknown as { id: string }[]).map(item => item.id));
    return (this.snapshot()['documents'] as { id: string; name: string; applicationId: string; status: string; vesselId: string | null }[]).filter(item => ids.has(item.applicationId));
  });

  private record(id: string) {
    const doc = (this.snapshot()['documents'] as { id: string; name: string; applicationId: string; status: string; vesselId: string | null }[]).find(item => item.id === id);
    if (!doc) return null;
    const vesselName = (this.snapshot()['vessels'] as { id: string; name: string }[]).find(item => item.id === doc.vesselId)?.name;
    return { doc, content: documentContent(doc, vesselName) };
  }

  // A preview shows the metadata record in a dialog, as the source does.
  protected preview(id: string): void {
    const found = this.record(id);
    if (!found) return;
    this.dialog.open({
      formType: 'close-preview', title: found.doc.name, description: `Application ${found.doc.applicationId}`,
      fields: [],
      detailsClass: 'document-sheet field full',
      details: [{ text: 'Document metadata', strong: true }, { text: found.content, preLine: true }],
      actionLabel: 'Close',
      submit: () => true,
    });
  }

  protected download(id: string): void {
    const found = this.record(id);
    if (!found) return;
    downloadText(`${found.doc.id}-${found.doc.name.replace(/\s+/g, '-').toLowerCase()}.txt`, found.content);
  }
}
