// A subscription held while the browser tab is visible; it is opened again
// when what it reports changes (its key).

import type { UnsubscribeFunc } from "./types";

export class VisibleSubscription {
  private current?: Promise<UnsubscribeFunc | undefined>;
  private key?: string;
  private listening = false;
  private readonly onVisibility = (): void => this.update();

  /**
   * @param open opens the subscription
   * @param keyOf what the subscription reports; undefined: no subscription
   */
  constructor(
    private readonly open: () => Promise<UnsubscribeFunc> | undefined,
    private readonly keyOf: () => string | undefined,
  ) {}

  /** Call when connected and whenever the key may have changed. */
  update(): void {
    if (!this.listening) {
      document.addEventListener("visibilitychange", this.onVisibility);
      this.listening = true;
    }
    const key =
      document.visibilityState === "hidden" ? undefined : this.keyOf();
    if (key === this.key) return;
    this.close();
    if (key === undefined) return;
    const opened = this.open();
    if (!opened) return;
    this.key = key;
    this.current = opened.catch(() => undefined);
  }

  /** Call when disconnected. */
  stop(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.listening = false;
    this.close();
  }

  private close(): void {
    void this.current?.then((unsubscribe) => unsubscribe?.());
    this.current = undefined;
    this.key = undefined;
  }
}
