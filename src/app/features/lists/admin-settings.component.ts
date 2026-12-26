import { Component, computed, inject } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { ROLE } from '../../core/domain/domain';
import { settingsOf, updateSettings, TIMEZONES } from '../../core/domain/admin';
import { actorOf } from '../../core/domain/session';

// Ported from adminSettingsPage() and the settings save in assets/app.js. Saved settings apply at once. Turning maintenance
// mode on or off needs a reason. The Arabic option is saved, but the Arabic interface is not ported yet.
@Component({
  selector: 'app-admin-settings',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role" path="settings">
      <div class="page-head"><div><p class="eyebrow">Platform governance</p><h1>System settings</h1><p>Saved settings apply right away. Turning maintenance mode on or off needs a written reason and is logged.</p></div></div>
      <form class="card form-grid" data-form="settings" (submit)="save($event)">
        <div class="field"><label for="set-name">Platform name</label><input id="set-name" name="platformName" [attr.value]="s().platformName" required></div>
        <div class="field"><label for="set-locale">Default language</label><select id="set-locale" name="locale"><option value="en" [selected]="s().locale === 'en'">English</option><option value="ar" [selected]="s().locale === 'ar'">Arabic</option></select></div>
        <div class="field"><label for="set-tz">Time zone</label><select id="set-tz" name="timezone">@for (zone of zones; track zone) { <option [selected]="zone === s().timezone">{{ zone }}</option> }</select></div>
        <div class="field"><label for="set-session">Idle session length (minutes, 5 to 120)</label><input id="set-session" name="sessionMinutes" type="number" min="5" max="120" step="1" [attr.value]="s().sessionMinutes" required></div>
        <div class="field full"><label for="set-msg">Message shown during maintenance</label><input id="set-msg" name="maintenanceMessage" [attr.value]="s().maintenanceMessage"></div>
        <div class="field full"><label class="choice"><span><input type="checkbox" name="maintenanceMode" value="on" [checked]="s().maintenanceMode"> Maintenance mode (only administrators can sign in)</span></label></div>
        <div class="field full"><label for="set-reason">Reason (required when changing maintenance mode)</label><textarea id="set-reason" name="reason"></textarea></div>
        <div class="form-actions field full"><button class="btn btn-primary" type="submit">Save settings</button></div>
      </form>
      <p class="meta">Session length is stored and shown here. Idle sign-out is enforced by the backend, which this prototype does not yet have.</p>
    </app-app-shell>
  `,
})
export class AdminSettingsComponent {
  private readonly state = inject(StateService);
  protected readonly role = ROLE.ADMIN;
  protected readonly zones = TIMEZONES;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, unknown>;
  });
  protected readonly s = computed(() => settingsOf(this.snapshot() as never) as unknown as {
    platformName: string; locale: string; timezone: string; sessionMinutes: number; maintenanceMessage: string; maintenanceMode: boolean;
  });

  protected save(event: Event): void {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
    this.state.mutate('System settings saved.', next => {
      updateSettings(next as never, {
        platformName: data['platformName'], locale: data['locale'] as never, timezone: data['timezone'],
        sessionMinutes: data['sessionMinutes'] as never, maintenanceMessage: data['maintenanceMessage'],
        maintenanceMode: data['maintenanceMode'] === 'on', reason: data['reason'] || '',
      } as never, actorOf(next as never) as never, new Date());
    });
  }
}
