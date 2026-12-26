import { Component, computed, inject } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { DialogService } from '../../core/ui/dialog.service';
import { ToastService } from '../../core/ui/toast.service';
import { ROLE } from '../../core/domain/domain';
import { activeServices } from '../../core/domain/catalogue.state';
import { ELIGIBILITY_RULES, addConditionalRule, documentRulesView, ruleConfigOf, setConditionalRuleEnabled, updateRuleParameters } from '../../core/domain/admin';
import { RULE_CHECKS, DOCUMENT_CONDITIONS, RULE_CONFIG_DEFAULTS } from '../../core/domain/rules';
import { actorOf } from '../../core/domain/session';
import { badgeType } from '../../core/format';

// Ported from adminEligibilityPage() and adminDocumentRulesPage() in assets/app.js, with the rule switches and the document
// thresholds. Adding a conditional rule or document is a dialog that is not connected yet.
function serviceOptions(): { value: string; label: string }[] {
  return [{ value: '*', label: 'All services' }, ...activeServices.map(item => ({ value: item.id, label: item.title }))];
}

function serviceName(id: string): string {
  return id === '*' ? 'All services' : (activeServices.find(item => item.id === id)?.title ?? id);
}

@Component({
  selector: 'app-admin-eligibility',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role" path="eligibility">
      <div class="page-head"><div><p class="eyebrow">Platform governance</p><h1>Eligibility rules</h1><p>Mandatory rules are fixed in the platform and cannot be turned off: company verification, representation, duplicate requests and agent registration. You can add conditional rules from fixed checks. Every rule is combined with AND, and the failing rule is shown to the applicant.</p></div>
        <div class="page-actions"><button class="btn btn-primary" type="button" data-action="admin-add-rule" data-kind="eligibility" (click)="addRule()">Add conditional rule</button></div>
      </div>
      <section class="card"><div class="card-head"><h2>Mandatory rules</h2></div><div class="table-wrap"><table>
        <thead><tr><th>Rule</th><th>Applies to</th><th>Requirement</th></tr></thead>
        <tbody>@for (rule of mandatory; track rule.id) { <tr><td class="mono">{{ rule.id }}</td><td>{{ rule.applies }}</td><td>{{ rule.rule }}</td></tr> }</tbody>
      </table></div></section>
      <section class="card mt-18"><div class="card-head"><h2>Conditional rules</h2></div><div class="table-wrap"><table>
        <thead><tr><th>Rule</th><th>Service</th><th>Check</th><th>Next action shown</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          @for (rule of conditional(); track rule.id) {
            <tr><td>{{ rule.label }}</td><td>{{ serviceName(rule.serviceId) }}</td><td>{{ checkLabel(rule.check) }}</td><td>{{ rule.nextAction }}</td>
              <td><span class="badge badge-{{ tone(rule.enabled ? 'On' : 'Off') }}">{{ rule.enabled ? 'On' : 'Off' }}</span></td>
              <td><button class="btn btn-secondary btn-sm" type="button" data-action="admin-rule-toggle" data-kind="eligibility" [attr.data-id]="rule.id" [attr.data-enabled]="rule.enabled ? 'false' : 'true'" (click)="toggle('eligibility', rule.id, !rule.enabled)">{{ rule.enabled ? 'Turn off' : 'Turn on' }}</button></td></tr>
          } @empty {
            <tr><td colspan="6" class="muted">No conditional rules yet.</td></tr>
          }
        </tbody>
      </table></div></section>
    </app-app-shell>
  `,
})
export class AdminEligibilityComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  protected readonly role = ROLE.ADMIN;
  protected readonly mandatory = ELIGIBILITY_RULES;
  protected readonly tone = badgeType;
  protected readonly serviceName = serviceName;
  protected checkLabel(check: string): string {
    return (RULE_CHECKS as Record<string, { label: string }>)[check]?.label || check;
  }

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly conditional = computed(() => (ruleConfigOf(this.snapshot() as never).extraEligibility ?? []) as { id: string; label: string; serviceId: string; check: string; nextAction: string; enabled: boolean }[]);

  protected addRule(): void {
    this.dialog.open({
      formType: 'admin-add-rule', title: 'Add conditional eligibility rule',
      description: 'The rule is combined with AND with the mandatory rules. Applicants see the rule by name if it fails.',
      fields: [
        { kind: 'select', name: 'serviceId', label: 'Service', options: serviceOptions() },
        { kind: 'select', name: 'check', label: 'Check', options: Object.entries(RULE_CHECKS).map(([key, check]) => ({ value: key, label: check.label })) },
        { kind: 'text', name: 'label', label: 'Label shown to applicants (optional)' },
        { kind: 'text', name: 'nextAction', label: 'Next action shown (optional)' },
        { kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 },
      ],
      actionLabel: 'Add rule',
      submit: data => this.state.mutate('Rule added and recorded in the audit log.', next => {
        addConditionalRule(next as never, { kind: 'eligibility', serviceId: data['serviceId'], check: data['check'], label: data['label'], nextAction: data['nextAction'], reason: data['reason'] }, actorOf(next as never) as never, new Date());
      }),
    });
  }

  // Turning a rule on or off needs a reason. The target state is the one the button asks for.
  protected toggle(kind: string, ruleId: string, enabled: boolean): void {
    this.dialog.open({
      formType: 'admin-rule-toggle', title: enabled ? 'Turn rule on' : 'Turn rule off', description: 'A reason is required and is written to the audit log.',
      fields: [{ kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 }],
      actionLabel: enabled ? 'Turn on' : 'Turn off',
      submit: data => this.state.mutate('Rule updated and recorded in the audit log.', next => {
        setConditionalRuleEnabled(next as never, kind as never, ruleId, enabled, data['reason'], actorOf(next as never) as never);
      }),
    });
  }
}

@Component({
  selector: 'app-admin-document-rules',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role" path="documents">
      <div class="page-head"><div><p class="eyebrow">Platform governance</p><h1>Document rules</h1><p>Change the thresholds below. Each change is written to the audit log with its reason. Documents are generated from these rules when an applicant starts a service.</p></div>
        <div class="page-actions"><button class="btn btn-primary" type="button" data-action="admin-add-rule" data-kind="document" (click)="addDocument()">Add conditional document</button></div>
      </div>
      <form class="card form-grid" data-form="admin-rule-params" (submit)="saveParameters($event)">
        <div class="field"><label for="rule-gt">Tonnage certificate threshold (GT)</label><input id="rule-gt" name="tonnageThresholdGT" type="number" min="0" max="100000" step="1" [attr.value]="thresholdValue()" required><p class="meta">Placeholder until the regulator confirms the figure.</p></div>
        <fieldset class="field full"><legend>Vessel types that need a pollution prevention certificate</legend>
          @for (type of vesselTypes; track type; let last = $last) {
            <label class="choice"><input type="checkbox" name="heavy" [value]="type" [checked]="heavyTypes().includes(type)"> {{ type }}</label>{{ last ? '' : ' ' }}
          }
        </fieldset>
        <div class="field full"><label for="rule-reason">Reason for the change</label><textarea id="rule-reason" name="reason" required minlength="8"></textarea></div>
        <div class="form-actions field full"><button class="btn btn-primary" type="submit">Save document rules</button></div>
      </form>
      <section class="card mt-18"><div class="card-head"><h2>Built-in document rules</h2></div><div class="table-wrap"><table>
        <thead><tr><th>Document</th><th>Added when</th></tr></thead>
        <tbody>@for (rule of builtIn; track rule.document) { <tr><td>{{ rule.document }}</td><td>{{ rule.rule }}</td></tr> }</tbody>
      </table></div></section>
      <section class="card mt-18"><div class="card-head"><h2>Conditional documents</h2></div><div class="table-wrap"><table>
        <thead><tr><th>Document</th><th>Service</th><th>Condition</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          @for (rule of conditional(); track rule.id) {
            <tr><td>{{ rule.document }}</td><td>{{ serviceName(rule.serviceId) }}</td><td>{{ conditionText(rule) }}</td>
              <td><span class="badge badge-{{ tone(rule.enabled ? 'On' : 'Off') }}">{{ rule.enabled ? 'On' : 'Off' }}</span></td>
              <td><button class="btn btn-secondary btn-sm" type="button" data-action="admin-rule-toggle" data-kind="document" [attr.data-id]="rule.id" [attr.data-enabled]="rule.enabled ? 'false' : 'true'" (click)="toggle(rule.id, !rule.enabled)">{{ rule.enabled ? 'Turn off' : 'Turn on' }}</button></td></tr>
          } @empty {
            <tr><td colspan="5" class="muted">No conditional documents yet.</td></tr>
          }
        </tbody>
      </table></div></section>
    </app-app-shell>
  `,
})
export class AdminDocumentRulesComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly role = ROLE.ADMIN;
  protected readonly vesselTypes = RULE_CONFIG_DEFAULTS.heavyVesselTypes;
  protected readonly builtIn = documentRulesView();
  protected readonly tone = badgeType;
  protected readonly serviceName = serviceName;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  private readonly config = computed(() => ruleConfigOf(this.snapshot() as never) as unknown as { tonnageThresholdGT?: number; heavyVesselTypes?: string[]; extraDocuments?: { id: string; document: string; serviceId: string; condition: string; value?: unknown; enabled: boolean }[] });
  protected readonly thresholdValue = computed(() => this.config().tonnageThresholdGT ?? RULE_CONFIG_DEFAULTS.tonnageThresholdGT);
  protected readonly heavyTypes = computed(() => this.config().heavyVesselTypes ?? RULE_CONFIG_DEFAULTS.heavyVesselTypes);
  protected readonly conditional = computed(() => this.config().extraDocuments ?? []);

  protected conditionText(rule: { condition: string; value?: unknown }): string {
    const label = (DOCUMENT_CONDITIONS as Record<string, { label: string }>)[rule.condition]?.label || rule.condition;
    if (rule.value === null || rule.value === undefined) return label;
    return `${label}: ${Array.isArray(rule.value) ? rule.value.join(', ') : String(rule.value)}`;
  }

  protected addDocument(): void {
    this.dialog.open({
      formType: 'admin-add-rule', title: 'Add conditional document',
      description: 'The document is requested only when its condition holds.',
      fields: [
        { kind: 'select', name: 'serviceId', label: 'Service', options: serviceOptions() },
        { kind: 'text', name: 'document', label: 'Document name', required: true },
        { kind: 'select', name: 'condition', label: 'Condition', options: Object.entries(DOCUMENT_CONDITIONS).map(([key, c]) => ({ value: key, label: (c as { label: string }).label })) },
        { kind: 'text', name: 'value', label: 'Value (tonnage, vessel types separated by commas, or account type)' },
        { kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 },
      ],
      actionLabel: 'Add document rule',
      submit: data => this.state.mutate('Rule added and recorded in the audit log.', next => {
        addConditionalRule(next as never, { kind: 'document', serviceId: data['serviceId'], document: data['document'], condition: data['condition'], value: data['value'], reason: data['reason'] }, actorOf(next as never) as never, new Date());
      }),
    });
  }

  // The thresholds are saved at once (no dialog), as in the source; a refused change shows its reason and keeps the form.
  protected saveParameters(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const data = new FormData(form);
    const heavy = [...form.querySelectorAll<HTMLInputElement>("input[name='heavy']:checked")].map(input => input.value);
    try {
      this.state.repository.update(next => {
        updateRuleParameters(next as never, { tonnageThresholdGT: data.get('tonnageThresholdGT') as never, heavyVesselTypes: heavy, reason: String(data.get('reason') ?? '') } as never, actorOf(next as never) as never, new Date());
      });
      this.state.version.update(n => n + 1);
      this.toast.show('Document rules saved and recorded in the audit log.');
    } catch (error) {
      this.toast.show((error as Error).message);
    }
  }

  protected toggle(ruleId: string, enabled: boolean): void {
    this.dialog.open({
      formType: 'admin-rule-toggle', title: enabled ? 'Turn rule on' : 'Turn rule off', description: 'A reason is required and is written to the audit log.',
      fields: [{ kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 }],
      actionLabel: enabled ? 'Turn on' : 'Turn off',
      submit: data => this.state.mutate('Rule updated and recorded in the audit log.', next => {
        setConditionalRuleEnabled(next as never, 'document' as never, ruleId, enabled, data['reason'], actorOf(next as never) as never);
      }),
    });
  }
}
