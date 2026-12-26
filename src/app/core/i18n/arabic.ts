import { AR, AR_MESSAGES, AR_PAGE, AR_PATTERNS, MONTHS_AR } from './i18n-ar';
import { AR_T } from './i18n-t';
import { AR_HELP } from './i18n-help';

const AR_ALL: Record<string, string> = { ...AR, ...AR_MESSAGES, ...AR_PAGE, ...AR_HELP };
// The reference draws the brand, the search box and the header role label through its short dictionary; elsewhere it uses the full one.
const SHORT_PLACES = '.brand, .app-search, .role-pill, .account-context, .sidebar';

// Ported from translateString() in assets/app.js: the exact string first, then the patterns, dates and money.
export function translateString(text: string, short = false): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  const lead = text.slice(0, text.indexOf(trimmed));
  const tail = text.slice(text.indexOf(trimmed) + trimmed.length);
  const counted = /^(\d+) (records|required document\(s\) are not verified\.|approved|rejected|working days)$/.exec(trimmed);
  if (counted && counted[2] === 'records') return lead + `${counted[1]} سجل` + tail;
  if (counted && counted[2] === 'approved') return lead + `${counted[1]} معتمد` + tail;
  if (counted && counted[2] === 'rejected') return lead + `${counted[1]} مرفوض` + tail;
  const route = /^The (.+) route is not available to the (.+)\.$/.exec(trimmed);
  if (route) {
    const label = AR_T[route[2]] ?? AR_ALL[route[2]] ?? route[2];
    return lead + `المسار ${route[1]} غير متاح لـ${label}.` + tail;
  }
  let out: string | undefined = short ? AR_T[trimmed] : undefined;
  if (out === undefined) out = AR_ALL[trimmed];
  if (out === undefined) {
    for (const pattern of AR_PATTERNS as { re: RegExp; to: (m: RegExpExecArray, dict: Record<string, string>) => string }[]) {
      const m = pattern.re.exec(trimmed);
      if (m) { out = pattern.to(m, AR_ALL); break; }
    }
  }
  if (out === undefined) {
    const date = /^(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/.exec(trimmed);
    if (date) out = `${date[1]} ${(MONTHS_AR as Record<string, string>)[date[2]]} ${date[3]}`;
  }
  if (out === undefined) {
    const parts = trimmed.split(' · ').map(part => {
      const money = /^(.*?)\s*EGP ([\d,]+(?:\.\d+)?)$/.exec(part);
      if (money) return money[1] ? `${AR_ALL[money[1]] ?? money[1]} · ${money[2]} ج.م` : `${money[2]} ج.م`;
      if (part === 'No service fee') return AR_ALL[part];
      const dated = /^(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/.exec(part);
      if (dated) return `${dated[1]} ${(MONTHS_AR as Record<string, string>)[dated[2]]} ${dated[3]}`;
      return AR_ALL[part] ?? part;
    });
    out = parts.join(' · ');
    if (out === trimmed) return text;
  }
  return lead + out + tail;
}

// Ported from translateTree() in assets/app.js: every text node under the root, skipping scripts and styles. Identifiers,
// emails and IMO numbers stay left-to-right inside the Arabic text.
export function translateTree(root: Node): void {
  const nodes: Text[] = [];
  if (root.nodeType === Node.TEXT_NODE) nodes.push(root as Text);
  else {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  }
  const LTR_TOKEN = /([A-Z]{2,}(?:-[A-Z0-9]+)+|IMO \d{7}|[\w.+-]+@[\w.-]+\.\w+)/g;
  nodes.forEach(node => {
    const parent = node.parentElement;
    if (!parent || parent.closest('script, style, [data-no-translate]')) return;
    const next = translateString(node.nodeValue ?? '', !!parent.closest(SHORT_PLACES));
    if (next !== node.nodeValue) node.nodeValue = next;
    LTR_TOKEN.lastIndex = 0;
    if (LTR_TOKEN.test(node.nodeValue ?? '') && !parent.matches('bdi')) {
      LTR_TOKEN.lastIndex = 0;
      const pieces = (node.nodeValue ?? '').split(LTR_TOKEN);
      if (pieces.length > 1) {
        const fragment = document.createDocumentFragment();
        pieces.forEach((piece, index) => {
          if (index % 2 === 1) {
            const bdi = document.createElement('bdi');
            bdi.setAttribute('dir', 'ltr');
            bdi.textContent = piece;
            fragment.appendChild(bdi);
          } else if (piece) {
            fragment.appendChild(document.createTextNode(piece));
          }
        });
        node.replaceWith(fragment);
      }
    }
  });
}

// The search box's placeholder is an attribute, not text: the reference draws it through its short dictionary, so the port does the same.
export function translatePlaceholders(): void {
  document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[placeholder], textarea[placeholder]').forEach(input => {
    const source = input.dataset['source'] ?? input.placeholder;
    input.dataset['source'] = source;
    const next = AR_T[source] ?? AR_ALL[source] ?? source;
    if (input.placeholder !== next) input.placeholder = next;
  });
}
