export type LabelRole = 'selected' | 'current' | 'near' | 'trail' | 'far';

const PRIORITY: Record<LabelRole, number> = { selected: 0, current: 1, near: 2, trail: 3, far: 4 };
const SPOKEN: Record<LabelRole, string> = {
  selected: 'selected',
  current: 'you are here',
  near: 'nearby star',
  trail: 'on your trail',
  far: 'star off your trail',
};

export type LabelSpot = { id: string; x: number; y: number; offset: number; alpha: number; behind: boolean };

type Entry = { el: HTMLButtonElement; title: string; role: LabelRole; loading: boolean; width: number };

/**
 * Star names as real buttons over the canvas: clickable, focusable, read out by screen readers.
 * Placed each frame; a lower-priority label that would collide with one already placed is hidden.
 */
export class LabelLayer {
  private readonly entries = new Map<string, Entry>();
  private readonly host: HTMLElement;
  private readonly onPick: (id: string) => void;
  private readonly onHover: (id: string | null) => void;

  constructor(host: HTMLElement, onPick: (id: string) => void, onHover: (id: string | null) => void) {
    this.host = host;
    this.onPick = onPick;
    this.onHover = onHover;
    document.fonts?.ready.then(() => this.entries.forEach((e) => (e.width = e.el.offsetWidth)));
  }

  /** Makes the set of labels match `items`, in tab order. */
  sync(items: { id: string; title: string; role: LabelRole; loading?: boolean }[]) {
    const keep = new Set(items.map((i) => i.id));
    for (const [id, e] of this.entries) if (!keep.has(id)) { e.el.remove(); this.entries.delete(id); }
    const sorted = [...items].sort((a, b) => PRIORITY[a.role] - PRIORITY[b.role]);
    for (const item of sorted) {
      let e = this.entries.get(item.id);
      if (!e) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'star-label';
        el.addEventListener('click', () => this.onPick(item.id));
        el.addEventListener('pointerenter', () => this.onHover(item.id));
        el.addEventListener('pointerleave', () => this.onHover(null));
        e = { el, title: '', role: item.role, loading: false, width: 0 };
        this.entries.set(item.id, e);
      }
      const loading = !!item.loading;
      if (e.title !== item.title || e.role !== item.role || e.loading !== loading) {
        e.el.textContent = item.title;
        e.el.dataset.role = item.role;
        if (loading) e.el.dataset.loading = 'true';
        else delete e.el.dataset.loading;
        e.el.setAttribute('aria-label', `${item.title}, ${SPOKEN[item.role]}`);
        e.title = item.title;
        e.role = item.role;
        e.loading = loading;
        e.width = 0;
      }
      if (e.el.parentNode !== this.host || e.el !== this.host.lastElementChild) {
        if (document.activeElement !== e.el) this.host.append(e.el);
      }
    }
  }

  /** Puts keyboard focus back on a star's name. */
  focus(id: string) {
    this.entries.get(id)?.el.focus({ preventScroll: true });
  }

  ids() {
    return [...this.entries.keys()];
  }

  /** Positions every label. Spots are in CSS pixels. */
  place(spots: LabelSpot[], viewport: { width: number; height: number }) {
    const taken: [number, number, number, number][] = [];
    const bySpot = new Map(spots.map((s) => [s.id, s]));
    const order = [...this.entries.entries()].sort((a, b) => PRIORITY[a[1].role] - PRIORITY[b[1].role]);
    for (const [id, e] of order) {
      const s = bySpot.get(id);
      if (!s || s.behind || s.alpha < 0.04) { this.hide(e); continue; }
      if (!e.width) e.width = e.el.offsetWidth || e.title.length * 8 + 24;
      const h = 22, w = e.width;
      const right: [number, number, number, number] = [s.x + s.offset, s.y - h / 2, w, h];
      const left: [number, number, number, number] = [s.x - s.offset - w, s.y - h / 2, w, h];
      const fits = (b: [number, number, number, number]) => b[0] >= 4 && b[0] + b[2] <= viewport.width - 4 && !taken.some((t) => b[0] < t[0] + t[2] && b[0] + b[2] > t[0] && b[1] < t[1] + t[3] && b[1] + b[3] > t[1]);
      // beside the star first; on a crowded or narrow screen, under it or over it
      const cx = Math.min(Math.max(4, s.x - w / 2), viewport.width - w - 4);
      const below: [number, number, number, number] = [cx, s.y + s.offset * 0.75, w, h];
      const above: [number, number, number, number] = [cx, s.y - s.offset * 0.75 - h, w, h];
      const options = [['right', right], ['left', left], ['below', below], ['above', above]] as const;
      const found = options.find(([, b]) => fits(b));
      let box: [number, number, number, number] | null = found ? [...found[1]] : null;
      let side: string = found ? found[0] : 'right';
      if (!box && PRIORITY[e.role] <= PRIORITY.current) {
        // the selected and current star always say their name: centred under the star, kept on screen
        const x = Math.min(Math.max(4, s.x - w / 2), viewport.width - w - 4);
        box = [x, s.y + s.offset - h / 2, w, h];
        side = 'below';
      }
      if (!box) { this.hide(e); continue; }
      taken.push(box);
      e.el.style.visibility = 'visible';
      e.el.style.opacity = s.alpha.toFixed(2);
      e.el.dataset.side = side;
      e.el.style.transform = `translate3d(${box[0].toFixed(1)}px, ${box[1].toFixed(1)}px, 0)`;
    }
  }

  private hide(e: Entry) {
    if (e.el.style.visibility !== 'hidden') {
      e.el.style.visibility = 'hidden';
      e.el.style.opacity = '0';
    }
  }

  dispose() {
    this.entries.forEach((e) => e.el.remove());
    this.entries.clear();
  }
}
