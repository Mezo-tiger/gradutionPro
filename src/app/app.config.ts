import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, RouteReuseStrategy, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { FreshDetailReuseStrategy } from './core/routing/fresh-detail.strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Hash routing keeps the existing #/route deep links working.
    provideRouter(routes, withHashLocation(), withComponentInputBinding()),
    // Moving from one record to another (same route, new id) starts a new screen, as the source redraws the page.
    { provide: RouteReuseStrategy, useClass: FreshDetailReuseStrategy },
  ],
};
