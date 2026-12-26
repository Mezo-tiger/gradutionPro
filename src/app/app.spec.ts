import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withHashLocation } from '@angular/router';
import { describe, it, expect, beforeEach } from 'vitest';
import { routes } from './app.routes';
import { SCREEN_ROUTES } from './core/routes.generated';
import { AuthService } from './core/auth/auth.service';
import { roleGuard } from './core/auth/role.guard';

describe('route table (generated from ROUTE_INVENTORY.csv)', () => {
  it('has one route per unique legacy screen (102)', () => {
    expect(SCREEN_ROUTES.length).toBe(102);
  });

  it('has no duplicate paths', () => {
    const paths = SCREEN_ROUTES.map(r => r.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('every area that needs a role has the role guard', () => {
    const guarded = SCREEN_ROUTES.filter(r => r.path?.split('/')[0] !== 'public');
    expect(guarded.every(r => r.canActivate?.includes(roleGuard))).toBe(true);
  });

  it('public routes are not guarded', () => {
    const open = SCREEN_ROUTES.filter(r => r.path?.split('/')[0] === 'public');
    expect(open.every(r => !r.canActivate)).toBe(true);
    expect(open.length).toBe(9);
  });
});

describe('role guard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes, withHashLocation())] });
  });

  const run = (path: string) => {
    const router = TestBed.inject(Router);
    const route = { data: { roles: ['officer'] } } as never;
    return TestBed.runInInjectionContext(() => roleGuard(route, { url: path } as never));
  };

  it('sends a visitor who is not signed in to the login page', () => {
    const result = run('/officer/queue');
    expect(String(result)).toContain('public/login');
  });

  it('lets the allowed role through', () => {
    TestBed.inject(AuthService).signIn('officer');
    expect(run('/officer/queue')).toBe(true);
  });

  it('sends a signed-in user of another area to their own dashboard, not the requested page', () => {
    TestBed.inject(AuthService).signIn('owner');
    const result = run('/officer/queue');
    expect(String(result)).toContain('owner/dashboard');
  });
});
