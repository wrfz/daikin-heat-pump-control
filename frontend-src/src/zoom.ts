// Zoom of the schematic with two fingers, instead of the zoom of the page:
// the toolbar, the menu and the dialogs of Home Assistant keep their size.

/** Largest zoom of the schematic. */
export const MAX_ZOOM = 4;
/** A zoom this close to 1 snaps back to the size from the stylesheet. */
const SNAP = 0.03;

interface Point {
  x: number;
  y: number;
}

const distance = (a: Point, b: Point): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

const middle = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/** The two fingers of a touch event, or undefined with another number. */
const fingers = (event: TouchEvent): [Point, Point] | undefined => {
  const [a, b] = [event.touches[0], event.touches[1]];
  return event.touches.length === 2 && a && b
    ? [
        { x: a.clientX, y: a.clientY },
        { x: b.clientX, y: b.clientY },
      ]
    : undefined;
};

/**
 * Two fingers on the scroll container zoom its drawing around the point
 * between them, from the zoom at which the whole drawing fits the width of the
 * container (below 1 only where it is wider) up to `MAX_ZOOM`; one finger
 * scrolls as usual. At 1 the drawing has its size from the stylesheet again.
 */
export class PinchZoom {
  zoom = 1;
  /** Size of the drawing at zoom 1, measured when a zoom starts there. */
  private base?: { width: number; height: number };
  /** Smallest zoom: the whole drawing as wide as the container. */
  private min = 1;
  private start?: { distance: number; zoom: number };

  constructor(
    private readonly container: HTMLElement,
    private readonly drawing: () => SVGElement | HTMLElement | null,
    private readonly changed: (zoomed: boolean) => void,
  ) {
    const options = { passive: false } as const;
    container.addEventListener("touchstart", this.onStart, options);
    container.addEventListener("touchmove", this.onMove, options);
    container.addEventListener("touchend", this.onEnd);
    container.addEventListener("touchcancel", this.onEnd);
    // Safari zooms the page with its own gesture events.
    container.addEventListener("gesturestart", this.prevent, options);
    container.addEventListener("gesturechange", this.prevent, options);
  }

  /** Back to the size from the stylesheet. */
  reset(): void {
    this.start = undefined;
    this.apply(1);
  }

  private readonly prevent = (event: Event): void => event.preventDefault();

  private readonly onStart = (event: TouchEvent): void => {
    const pair = fingers(event);
    if (!pair) return;
    event.preventDefault();
    const [a, b] = pair;
    if (this.zoom === 1) {
      const rect = this.drawing()?.getBoundingClientRect();
      if (!rect || rect.width === 0) return;
      this.base = { width: rect.width, height: rect.height };
      const width = this.container.getBoundingClientRect().width;
      this.min = width > 0 ? Math.min(1, width / rect.width) : 1;
    }
    this.start = { distance: distance(a, b), zoom: this.zoom };
  };

  private readonly onMove = (event: TouchEvent): void => {
    const pair = fingers(event);
    if (!pair || !this.start) return;
    event.preventDefault();
    const [a, b] = pair;
    const wanted = Math.min(
      MAX_ZOOM,
      Math.max(
        this.min,
        (this.start.zoom * distance(a, b)) / Math.max(1, this.start.distance),
      ),
    );
    this.apply(Math.abs(wanted - 1) < SNAP ? 1 : wanted, middle(a, b));
  };

  private readonly onEnd = (event: TouchEvent): void => {
    if (event.touches.length < 2) this.start = undefined;
  };

  /** Set the zoom; the point under `at` (client coordinates) stays there. */
  private apply(zoom: number, at?: Point): void {
    const drawing = this.drawing();
    const previous = this.zoom;
    this.zoom = zoom;
    if (!drawing) return;
    const style = drawing.style;
    if (zoom === 1 || !this.base) {
      for (const name of [
        "width",
        "height",
        "max-width",
        "max-height",
        "margin",
      ])
        style.removeProperty(name);
    } else {
      style.setProperty("width", `${this.base.width * zoom}px`);
      style.setProperty("height", `${this.base.height * zoom}px`);
      style.setProperty("max-width", "none");
      style.setProperty("max-height", "none");
      // smaller than the container: in its middle
      if (zoom < 1) style.setProperty("margin", "0 auto");
      else style.removeProperty("margin");
    }
    if (at && previous !== zoom) {
      const rect = this.container.getBoundingClientRect();
      const x = at.x - rect.left;
      const y = at.y - rect.top;
      const factor = zoom / previous;
      this.container.scrollLeft = (this.container.scrollLeft + x) * factor - x;
      this.container.scrollTop = (this.container.scrollTop + y) * factor - y;
    }
    if ((previous === 1) !== (zoom === 1)) this.changed(zoom !== 1);
  }
}
