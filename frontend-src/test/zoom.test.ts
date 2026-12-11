import { describe, expect, it } from "vitest";

import { MAX_ZOOM, PinchZoom } from "../src/zoom";

/** A touch event with fingers at the given client points. */
function touch(type: string, points: [number, number][]): Event {
  const event = new Event(type, { cancelable: true });
  const touches = points.map(([x, y]) => ({ clientX: x, clientY: y }));
  Object.defineProperty(event, "touches", { value: touches });
  return event;
}

function setup() {
  const container = document.createElement("div");
  const drawing = document.createElement("div");
  container.appendChild(drawing);
  document.body.appendChild(container);
  drawing.getBoundingClientRect = () =>
    ({ width: 400, height: 300, left: 0, top: 0 }) as DOMRect;
  container.getBoundingClientRect = () =>
    ({ width: 200, height: 300, left: 0, top: 0 }) as DOMRect;
  const changes: boolean[] = [];
  const zoom = new PinchZoom(
    container,
    () => drawing,
    (zoomed) => changes.push(zoomed),
  );
  return { container, drawing, zoom, changes };
}

describe("pinch zoom", () => {
  it("zooms the drawing between two fingers instead of the page", () => {
    const { container, drawing, zoom, changes } = setup();
    const start = touch("touchstart", [
      [50, 100],
      [150, 100],
    ]);
    container.dispatchEvent(start);
    expect(start.defaultPrevented).toBe(true);
    const move = touch("touchmove", [
      [0, 100],
      [200, 100],
    ]);
    container.dispatchEvent(move);
    expect(move.defaultPrevented).toBe(true);
    expect(zoom.zoom).toBe(2);
    expect(drawing.style.width).toBe("800px");
    expect(drawing.style.height).toBe("600px");
    expect(drawing.style.maxHeight).toBe("none");
    expect(changes).toEqual([true]);

    // never beyond the limits
    container.dispatchEvent(
      touch("touchmove", [
        [-2000, 100],
        [2000, 100],
      ]),
    );
    expect(zoom.zoom).toBe(MAX_ZOOM);
    // back near 1: the size from the stylesheet
    container.dispatchEvent(
      touch("touchmove", [
        [49, 100],
        [151, 100],
      ]),
    );
    expect(zoom.zoom).toBe(1);
    expect(drawing.style.width).toBe("");
    expect(changes).toEqual([true, false]);
    // smaller only until the whole drawing fits the width (200 of 400)
    container.dispatchEvent(
      touch("touchmove", [
        [99, 100],
        [101, 100],
      ]),
    );
    expect(zoom.zoom).toBe(0.5);
    expect(drawing.style.width).toBe("200px");
    expect(drawing.style.margin).toBe("0px auto");
    expect(changes).toEqual([true, false, true]);
  });

  it("leaves one finger to the browser and resets", () => {
    const { container, drawing, zoom, changes } = setup();
    const one = touch("touchstart", [[50, 100]]);
    container.dispatchEvent(one);
    expect(one.defaultPrevented).toBe(false);
    const scroll = touch("touchmove", [[60, 100]]);
    container.dispatchEvent(scroll);
    expect(scroll.defaultPrevented).toBe(false);

    container.dispatchEvent(
      touch("touchstart", [
        [50, 100],
        [150, 100],
      ]),
    );
    container.dispatchEvent(
      touch("touchmove", [
        [25, 100],
        [175, 100],
      ]),
    );
    expect(zoom.zoom).toBe(1.5);
    container.dispatchEvent(touch("touchend", [[25, 100]]));
    // a finger left: moving the other one does not zoom
    container.dispatchEvent(touch("touchmove", [[0, 100]]));
    expect(zoom.zoom).toBe(1.5);
    zoom.reset();
    expect(zoom.zoom).toBe(1);
    expect(drawing.style.height).toBe("");
    expect(changes).toEqual([true, false]);
    // Safari's own zoom gesture is stopped
    const gesture = new Event("gesturestart", { cancelable: true });
    container.dispatchEvent(gesture);
    expect(gesture.defaultPrevented).toBe(true);
  });
});
