import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

export class FreshDetailReuseStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, current: ActivatedRouteSnapshot): boolean {
    return super.shouldReuseRoute(future, current) && JSON.stringify(future.params) === JSON.stringify(current.params);
  }
}
