import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

// Ported from the table enhancement in assets/app.js (data-enhance-table): search, five rows per page,
// and sorting by clicking a sortable heading. Sorting keeps the current order, as the source does, so ties stay put.
export interface TableCell { text: string; html?: string; cls?: string }
export interface TableRow { cells: TableCell[] }
export interface TableColumn { label: string; sortable?: boolean }

const PAGE_SIZE = 5;

@Component({
  selector: 'app-data-table',
  template: `
    @if (rows().length >= 2) {
      <div class="table-tools">
        <label class="field"><span class="sr-only">Search table</span><input type="search" placeholder="Search this table…" data-table-search (input)="onSearch($event)"></label>
        <div class="table-pagination"><span data-table-count>{{ countText() }}</span><button class="btn btn-secondary btn-sm" type="button" data-table-prev [disabled]="page() === 0" (click)="page.set(page() - 1)">Previous</button><button class="btn btn-secondary btn-sm" type="button" data-table-next [disabled]="page() >= pages() - 1" (click)="page.set(page() + 1)">Next</button></div>
      </div>
    }
    <div class="table-wrap">
      <table data-enhance-table>
        <thead><tr>
          @for (column of columns(); track column.label; let c = $index) {
            @if (column.sortable) {
              <th data-sort (click)="sortBy(c)">{{ column.label }}</th>
            } @else {
              <th>{{ column.label }}</th>
            }
          }
        </tr></thead>
        <tbody (click)="onCellClick($event)">
          @for (row of ordered(); track $index; let r = $index) {
            <tr [hidden]="!isVisible(row)">
              @for (cell of row.cells; track $index) {
                @if (cell.html) { <td [class]="cell.cls ?? ''" [innerHTML]="safe(cell.html)"></td> } @else { <td [class]="cell.cls ?? ''">{{ cell.text }}</td> }
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class DataTableComponent {
  private readonly sanitizer = inject(DomSanitizer);
  readonly columns = input.required<TableColumn[]>();
  readonly rows = input.required<TableRow[]>();
  // A button inside a row that carries data-action is reported here with its data-id (the row's buttons are part of the markup).
  readonly cellAction = output<{ action: string; id: string }>();

  protected readonly term = signal('');
  protected readonly page = signal(0);
  // The order the rows are in now. Each sort works on this order, as the source sorts the rows in place.
  private readonly order = signal<TableRow[] | null>(null);
  private readonly directions = signal<Record<number, 'asc' | 'desc'>>({});

  protected readonly ordered = computed(() => this.order() ?? this.rows());
  private readonly matched = computed(() => this.ordered().filter(row => this.textOf(row).toLowerCase().includes(this.term().trim().toLowerCase())));
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.matched().length / PAGE_SIZE)));
  private readonly visibleSet = computed(() => new Set(this.matched().slice(Math.min(this.page(), this.pages() - 1) * PAGE_SIZE, Math.min(this.page(), this.pages() - 1) * PAGE_SIZE + PAGE_SIZE)));
  protected readonly countText = computed(() => `${this.matched().length} records · Page ${Math.min(this.page(), this.pages() - 1) + 1} of ${this.pages()}`);

  // Text of a row as the source reads it: its cells' text joined with no separator (the source uses textContent).
  private textOf(row: TableRow): string {
    return row.cells.map(cell => cell.text).join('');
  }

  protected isVisible(row: TableRow): boolean {
    return this.visibleSet().has(row);
  }

  protected onSearch(event: Event): void {
    this.term.set((event.target as HTMLInputElement).value);
    this.page.set(0);
  }

  protected sortBy(column: number): void {
    const directions = { ...this.directions() };
    const direction = directions[column] === 'asc' ? 'desc' : 'asc';
    directions[column] = direction;
    this.directions.set(directions);
    const sorted = [...this.ordered()].sort((a, b) =>
      a.cells[column].text.trim().localeCompare(b.cells[column].text.trim(), undefined, { numeric: true }) * (direction === 'asc' ? 1 : -1));
    this.order.set(sorted);
    this.page.set(0);
  }

  protected onCellClick(event: Event): void {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (button) this.cellAction.emit({ action: button.dataset['action'] ?? '', id: button.dataset['id'] ?? '' });
  }

  protected safe(html: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }
}
