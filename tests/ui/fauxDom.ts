/**
 * Faux DOM minimal pour les tests : de quoi construire le Codex (buildCodex) sans navigateur, puis lire ses textes.
 * Les canvas rendent un contexte qui avale tous les appels de dessin.
 */
export class FauxEl {
  tagName: string;
  className = '';
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  children: FauxEl[] = [];
  parentElement: FauxEl | null = null;
  title = '';
  type = '';
  value = '';
  placeholder = '';
  autocomplete = '';
  spellcheck = false;
  width = 100;
  height = 100;
  scrollTop = 0;
  offsetTop = 0;
  isConnected = true;
  private texte = '';
  private attrs: Record<string, string> = {};
  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get textContent(): string { return this.texte + this.children.map((c) => c.textContent).join(''); }
  set textContent(v: string) { this.texte = v; this.children = []; }
  get classList(): { add(c: string): void; remove(c: string): void; toggle(c: string, on?: boolean): boolean; contains(c: string): boolean } {
    const liste = (): string[] => this.className.split(/\s+/).filter(Boolean);
    return {
      add: (c) => { if (!liste().includes(c)) this.className = liste().concat(c).join(' '); },
      remove: (c) => { this.className = liste().filter((x) => x !== c).join(' '); },
      toggle: (c, on) => { const a = on ?? !liste().includes(c); if (a) this.classList.add(c); else this.classList.remove(c); return a; },
      contains: (c) => liste().includes(c),
    };
  }
  appendChild<T extends FauxEl>(c: T): T { c.parentElement = this; this.children.push(c); return c; }
  insertBefore<T extends FauxEl>(c: T, ref: FauxEl | null): T {
    c.parentElement = this;
    const i = ref ? this.children.indexOf(ref) : -1;
    if (i < 0) this.children.push(c); else this.children.splice(i, 0, c);
    return c;
  }
  setAttribute(k: string, v: string): void { this.attrs[k] = v; }
  getAttribute(k: string): string | null { return this.attrs[k] ?? null; }
  addEventListener(): void { /* rien */ }
  removeEventListener(): void { /* rien */ }
  getBoundingClientRect(): { top: number } { return { top: 0 }; }
  getContext(): unknown {
    const proxy: unknown = new Proxy(function () { /* appel avalé */ }, {
      get: (_t, p) => (p === 'canvas' ? this : () => proxy),
      set: () => true,
      apply: () => proxy,
    });
    return proxy;
  }
  aClasse(c: string): boolean { return this.className.split(/\s+/).includes(c); }
  querySelectorAll(): FauxEl[] { return []; }
  querySelector(): FauxEl | null { return null; }
  closest(): FauxEl | null { return null; }
}

/** Installe document et window factices ; rend la fonction qui les retire. */
export function installerFauxDom(): () => void {
  const g = globalThis as unknown as Record<string, unknown>;
  const avant = { document: g.document, window: g.window };
  g.document = { createElement: (t: string) => new FauxEl(t), querySelectorAll: () => [] };
  g.window = { addEventListener: () => undefined, removeEventListener: () => undefined, matchMedia: () => ({ matches: false }), devicePixelRatio: 1, setTimeout: () => 0 };
  return () => { g.document = avant.document; g.window = avant.window; };
}
