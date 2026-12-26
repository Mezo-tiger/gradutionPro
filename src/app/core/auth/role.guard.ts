import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './role';

// Route-level permission. A user typing a URL of another area is sent to their own area.
export const roleGuard: CanActivateFn = route => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const allowed: Role[] = route.data['roles'] ?? [];
  const role = auth.currentRole();
  if (role === null) return router.parseUrl('/public/login');
  if (allowed.includes(role)) return true;
  return router.parseUrl(`/${role}/dashboard`);
};
