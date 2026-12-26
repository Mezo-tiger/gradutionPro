import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { ToastService } from '../../core/ui/toast.service';
import { Role } from '../../core/auth/role';
import { PERMISSION, RoleId } from '../../core/domain/domain';
import { WIZARD_STEPS, validateWizardStep, wizardSummary, WizardDraft, FILE_RULES } from '../../core/domain/wizard';
import { evaluateEligibility } from '../../core/domain/eligibility';
import { findActiveService } from '../../core/domain/catalogue.state';
import { requiredDocuments, documentWarnings } from '../../core/domain/documents';
import { snapshotFee } from '../../core/domain/fees';
import { submitRegistration } from '../../core/domain/registration';
import { canAct, actorOf } from '../../core/domain/session';
import { linkTo, money } from '../../core/format';

// Ported from registrationForm() and the wizard actions in assets/app.js: the vessel registration wizard, all seven
// steps and the payment. The payment creates the vessel, its paid invoice, its documents and the application together.
const VESSEL_TYPES = ['Cargo Vessel', 'Bulk Carrier', 'Tanker', 'Container Vessel', 'Passenger Vessel', 'Fishing Vessel'];
type FileMeta = { name: string; size: number; type: string; expiresAt?: string | null };
type Draft = Record<string, any> & { files: Record<string, FileMeta>; proofOfOwnership?: FileMeta | null };

@Component({
  selector: 'app-registration',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="'service/svc-register'">
      @if (!canSubmit()) {
        <div class="page-head"><div><p class="eyebrow">Service request</p><h1>Vessel registration</h1><p>Not available for your access level</p></div></div>
        <section class="card"><div class="callout" role="status"><strong>Your access level does not include this action.</strong> Ask a Fleet manager or the company's legal owner to register a vessel.</div></section>
      } @else {
        <div class="page-head"><div><p class="eyebrow">Vessel registration</p><h1>Register a new vessel</h1><p>Step {{ step() + 1 }} of 7 · {{ stepTitle() }}</p></div><div class="page-actions"><a class="btn btn-secondary" [href]="link('services')">Back</a></div></div>
        <ol class="wizard-steps" aria-label="Registration steps">
          @for (label of steps.slice(0, 7); track label; let i = $index) {
            <li [class.active]="i === step()" [class.done]="i < step()" [attr.aria-current]="i === step() ? 'step' : null"><span>{{ i + 1 }}</span>{{ label }}</li>
          }
        </ol>
        <div class="grid-2 wizard-layout">
          <section class="card">
            @switch (step()) {
              @case (0) {
                @if (eligible().eligible) {
                  <p class="muted">Your account can register a new vessel. Continue to enter the vessel identity.</p>
                  <form data-form="wizard-step" data-step="0" class="form-grid" (submit)="submit($event, 0)">
                    <div class="form-actions field full"><button class="btn btn-primary" type="submit">Start registration</button></div>
                  </form>
                } @else {
                  <div class="callout" role="alert"><strong>Registration cannot start.</strong></div>
                  <div class="data-list">@for (item of eligible().failed; track item.label) { <div class="data-row"><strong>{{ item.label }}</strong><span>{{ item.nextAction }}</span></div> }</div>
                }
              }
              @case (1) {
                <form data-form="wizard-step" data-step="1" class="form-grid" (submit)="submit($event, 1)">
                  <div class="field"><label for="wz-name">Vessel name</label><input id="wz-name" name="name" type="text" [attr.value]="draft()['name'] ?? ''">@if (errors()['name']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-imo">IMO number</label><input id="wz-imo" name="imo" type="text" placeholder="IMO 1234567" [attr.value]="draft()['imo'] ?? ''">@if (errors()['imo']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-flag">Flag state</label><input id="wz-flag" name="flag" type="text" [attr.value]="draft()['flag'] ?? ''">@if (errors()['flag']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-callSign">Call sign (optional)</label><input id="wz-callSign" name="callSign" type="text" [attr.value]="draft()['callSign'] ?? ''">@if (errors()['callSign']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field full"><label for="wz-reservedName">Reserved name reference (optional)</label><input id="wz-reservedName" name="reservedName" type="text" [attr.value]="draft()['reservedName'] ?? ''"></div>
                  <div class="form-actions field full"><button class="btn btn-secondary" type="button" data-action="wizard-back" (click)="back()">Back</button><button class="btn btn-primary" type="submit">Continue</button></div>
                </form>
              }
              @case (2) {
                <form data-form="wizard-step" data-step="2" class="form-grid" (submit)="submit($event, 2)">
                  <div class="field"><label for="wz-type">Vessel type</label><select id="wz-type" name="type"><option value="">Select</option>@for (option of vesselTypes; track option) { <option [value]="option" [selected]="option === draft()['type']">{{ option }}</option> }</select>@if (errors()['type']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-grossTonnage">Gross tonnage (GT)</label><input id="wz-grossTonnage" name="grossTonnage" type="number" min="0" step="1" [attr.value]="draft()['grossTonnage'] ?? ''">@if (errors()['grossTonnage']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-netTonnage">Net tonnage (NT)</label><input id="wz-netTonnage" name="netTonnage" type="number" min="0" step="1" [attr.value]="draft()['netTonnage'] ?? ''">@if (errors()['netTonnage']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-length">Length (m)</label><input id="wz-length" name="length" type="number" min="0" step="0.01" [attr.value]="draft()['length'] ?? ''">@if (errors()['length']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-breadth">Breadth (m)</label><input id="wz-breadth" name="breadth" type="number" min="0" step="0.01" [attr.value]="draft()['breadth'] ?? ''">@if (errors()['breadth']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-draft">Draft (m)</label><input id="wz-draft" name="draft" type="number" min="0" step="0.01" [attr.value]="draft()['draft'] ?? ''">@if (errors()['draft']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-engine">Main engine</label><input id="wz-engine" name="engine" type="text" [attr.value]="draft()['engine'] ?? ''">@if (errors()['engine']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-builder">Builder</label><input id="wz-builder" name="builder" type="text" [attr.value]="draft()['builder'] ?? ''">@if (errors()['builder']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field"><label for="wz-yearBuilt">Year built</label><input id="wz-yearBuilt" name="yearBuilt" type="number" min="1900" max="2026" [attr.value]="draft()['yearBuilt'] ?? ''">@if (errors()['yearBuilt']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="form-actions field full"><button class="btn btn-secondary" type="button" data-action="wizard-back" (click)="back()">Back</button><button class="btn btn-primary" type="submit">Continue</button></div>
                </form>
              }
              @case (3) {
                <form data-form="wizard-step" data-step="3" class="form-grid" (submit)="submit($event, 3)">
                  <div class="field full"><label for="wz-ownerType">Registered owner</label><select id="wz-ownerType" name="ownerType"><option value="">Select</option><option value="owner" [selected]="ownerDefault() === 'owner'">Individual owner</option><option value="company" [selected]="ownerDefault() === 'company'">Company</option></select>@if (errors()['ownerType']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="field full"><label for="wz-proof">Proof of ownership (PDF, JPG or PNG, maximum 10 MB)</label><input id="wz-proof" name="proofOfOwnership" type="file" accept=".pdf,.jpg,.jpeg,.png">@if (draft().proofOfOwnership; as p) { <small>Attached: {{ p.name }}</small> }@if (errors()['proofOfOwnership']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="form-actions field full"><button class="btn btn-secondary" type="button" data-action="wizard-back" (click)="back()">Back</button><button class="btn btn-primary" type="submit">Continue</button></div>
                </form>
              }
              @case (4) {
                <form data-form="wizard-step" data-step="4" class="form-grid" (submit)="submit($event, 4)">
                  <div class="field full"><p class="muted">These documents were generated from the service rules, the vessel type, the gross tonnage and your account type.</p>
                    <div class="upload-list">
                      @for (doc of documents(); track $index; let i = $index) {
                        <div class="upload-row">
                          <span><strong>{{ doc.name }}</strong><small>{{ doc.formats.join(', ') }} · maximum {{ doc.maxSizeMb }} MB</small>
                            @if (draft().files[doc.name]; as attached) { <small>Attached: {{ attached.name }}</small> }
                            @if (warnings(doc.name).includes('expiring')) { <small class="field-warning">Expires within 30 days. It is accepted but should be renewed.</small> }
                            @if (warnings(doc.name).includes('expired')) { <small class="field-error">This document has expired.</small> }
                            @if (errors()[doc.name]; as e) { <span class="field-error" role="alert">{{ e }}</span> }
                          </span>
                          <input [name]="'doc-' + i" type="file" accept=".pdf,.jpg,.jpeg,.png" [attr.aria-label]="doc.name + ' file'">
                          <input [name]="'expiry-' + i" type="date" [attr.aria-label]="doc.name + ' expiry date'" [attr.value]="draft().files[doc.name]?.expiresAt || ''">
                        </div>
                      }
                    </div>
                  </div>
                  <div class="form-actions field full"><button class="btn btn-secondary" type="button" data-action="wizard-back" (click)="back()">Back</button><button class="btn btn-primary" type="submit">Continue</button></div>
                </form>
              }
              @case (5) {
                <div class="data-list">
                  @for (row of review(); track row[0]) {
                    <div class="data-row"><strong>{{ row[0] }}</strong><span>{{ row[1] || 'Not entered' }}</span><button class="btn btn-secondary btn-sm" type="button" data-action="wizard-goto" [attr.data-step]="row[2]" (click)="goto(row[2])">Edit</button></div>
                  }
                </div>
                <form data-form="wizard-step" data-step="5" class="form-grid" (submit)="submit($event, 5)">
                  <div class="field full"><label class="checkbox-row"><input type="checkbox" name="declaration" value="yes" [checked]="!!draft()['declaration']"> I declare that the information and documents are accurate and that I am the owner or an authorised representative of this vessel.</label>@if (errors()['declaration']; as e) { <span class="field-error" role="alert">{{ e }}</span> }</div>
                  <div class="form-actions field full"><button class="btn btn-secondary" type="button" data-action="wizard-back" (click)="back()">Back</button><button class="btn btn-primary" type="submit">Continue to payment</button></div>
                </form>
              }
              @case (6) {
                <div class="data-list">
                  @for (item of fee().items; track item.label) { <div class="data-row"><strong>{{ item.label }}</strong><span>{{ money(item.amount) }}</span></div> }
                  <div class="data-row"><strong>Total</strong><span><strong>{{ money(fee().total) }}</strong></span></div>
                </div>
                <div class="callout field full">Payment is simulated in this prototype and no money is taken. The application is submitted only after payment succeeds. Amounts are placeholders until the approved EGP tariff is loaded.</div>
                <div class="form-actions"><button class="btn btn-secondary" type="button" data-action="wizard-back" (click)="back()">Back</button><button class="btn btn-primary" type="button" data-action="wizard-pay" (click)="pay()">Pay {{ money(fee().total) }} and submit</button></div>
              }
            }
          </section>
          <aside class="card wizard-summary" aria-label="Registration summary">
            <div class="data-list">
              <div class="data-row"><strong>Service</strong><span>{{ summary().service }}</span></div>
              <div class="data-row"><strong>Vessel</strong><span>{{ summary().vessel }}</span></div>
              <div class="data-row"><strong>Current step</strong><span>{{ summary().currentStep }}</span></div>
              <div class="data-row"><strong>Estimated fee</strong><span>{{ money(summary().estimatedFee) }}</span></div>
              <div class="data-row"><strong>Expected processing</strong><span>{{ summary().estimatedTime }}</span></div>
            </div>
          </aside>
        </div>
      }
    </app-app-shell>
  `,
})
export class RegistrationComponent {
  private readonly state = inject(StateService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  readonly role = input.required<Role>();
  protected readonly steps = WIZARD_STEPS;
  protected readonly vesselTypes = VESSEL_TYPES;
  protected readonly money = money;
  protected readonly link = (path: string) => linkTo(this.role(), path);
  protected readonly service = findActiveService('svc-register')!;

  protected readonly step = signal(0);
  protected readonly draft = signal<Draft>({ files: {} });
  protected readonly errors = signal<Record<string, string>>({});

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly canSubmit = computed(() => canAct(this.snapshot() as never, PERMISSION.SUBMIT));
  protected readonly eligible = computed(() => {
    const actor = actorOf(this.snapshot() as never) as { id: string; ownerId?: string | null; organizationId?: string | null };
    return evaluateEligibility(this.snapshot() as never, { service: this.service, vessel: null, applicantRole: this.role() as RoleId, userId: actor.id, ownerId: actor.ownerId, organizationId: actor.organizationId });
  });
  protected readonly stepTitle = computed(() => WIZARD_STEPS[this.step()]);
  protected readonly summary = computed(() => wizardSummary(this.service, this.draft() as WizardDraft, this.step()));
  protected readonly ownerDefault = computed(() => this.draft()['ownerType'] || (this.role() === 'company' ? 'company' : 'owner'));
  // The documents depend on the vessel type, the gross tonnage and the account type, as in the source.
  protected readonly documents = computed(() => {
    const d = this.draft();
    return requiredDocuments(this.service, { type: d['type'], grossTonnage: Number(d['grossTonnage']) || 0 } as never, this.role() as RoleId);
  });
  protected warnings(name: string): string[] {
    const attached = this.draft().files[name];
    return attached ? documentWarnings(attached as never) : [];
  }
  protected readonly review = computed(() => {
    const d = this.draft();
    const attached = this.documents().filter(doc => d.files[doc.name]).length;
    return [
      ['Vessel name', d['name'], 1], ['IMO', d['imo'], 1], ['Flag', d['flag'], 1],
      ['Type', d['type'], 2], ['Gross tonnage', d['grossTonnage'], 2], ['Net tonnage', d['netTonnage'], 2], ['Built', d['yearBuilt'], 2],
      ['Owner type', d['ownerType'], 3], ['Proof of ownership', d.proofOfOwnership?.name, 3],
      ['Documents attached', `${attached} of ${this.documents().length}`, 4],
    ] as [string, unknown, number][];
  });
  protected readonly fee = computed(() => {
    const d = this.draft();
    return snapshotFee(this.service, { grossTonnage: Number(d['grossTonnage']) || 0, type: d['type'] } as never);
  });

  protected submit(event: Event, step: number): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const entries = new FormData(form);
    const data: Record<string, string> = {};
    const files: Record<string, FileMeta | null> = {};
    for (const [key, value] of entries.entries()) {
      if (value instanceof File) files[key] = value.name ? { name: value.name, size: value.size, type: value.type } : null;
      else data[key] = value;
    }
    if (step === 0) {
      if (!this.eligible().eligible) {
        this.toast.show(this.eligible().failed[0].nextAction);
        return;
      }
      this.step.set(1);
      return;
    }
    const draft: Draft = { ...this.draft(), files: { ...this.draft().files } };
    if (step === 1) Object.assign(draft, { name: data['name'], imo: data['imo'], flag: data['flag'], callSign: data['callSign'] || '', reservedName: data['reservedName'] || '' });
    if (step === 2) Object.assign(draft, { type: data['type'], grossTonnage: data['grossTonnage'], netTonnage: data['netTonnage'], length: data['length'], breadth: data['breadth'], draft: data['draft'], engine: data['engine'], builder: data['builder'], yearBuilt: data['yearBuilt'] });
    if (step === 3) {
      draft['ownerType'] = data['ownerType'];
      const proof = files['proofOfOwnership'];
      if (proof) draft.proofOfOwnership = proof;
    }
    if (step === 4) {
      this.documents().forEach((doc, index) => {
        const file = files[`doc-${index}`];
        if (file) draft.files[doc.name] = { ...file, expiresAt: data[`expiry-${index}`] || null };
        else if (draft.files[doc.name]) draft.files[doc.name] = { ...draft.files[doc.name], expiresAt: data[`expiry-${index}`] || null };
      });
    }
    if (step === 5) draft['declaration'] = data['declaration'] === 'yes';
    this.draft.set(draft);
    const result = validateWizardStep(step, draft as never, this.documents() as never);
    this.errors.set(result.errors);
    if (!result.valid) {
      this.toast.show('Please correct the highlighted fields.');
      return;
    }
    this.errors.set({});
    this.step.set(step + 1);
  }

  protected back(): void {
    this.errors.set({});
    this.step.update(s => Math.max(0, s - 1));
  }

  protected goto(target: number): void {
    this.errors.set({});
    this.step.set(target);
  }

  // The payment: every earlier step must be complete. The vessel and the application are created together.
  protected pay(): void {
    const draft = this.draft();
    for (let index = 1; index <= 5; index += 1) {
      const result = validateWizardStep(index, draft as never, this.documents() as never);
      if (!result.valid) {
        this.step.set(index);
        this.errors.set(result.errors);
        this.toast.show('Please complete the earlier steps before paying.');
        return;
      }
    }
    let applicationId = '';
    const ok = this.state.mutate('Registration submitted to the Officer queue after payment.', next => {
      applicationId = submitRegistration(next as never, draft as never, actorOf(next as never) as never, new Date()).applicationId;
    });
    if (ok) this.router.navigateByUrl(`/${this.role()}/application/${applicationId}`);
  }
}
