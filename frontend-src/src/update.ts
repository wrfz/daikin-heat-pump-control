import { css, html, nothing } from "lit";

import { localize } from "./localize";

/**
 * Version of the running module: the query `v` of its URL (integration
 * version and a hash of the frontend files), null without one (development).
 */
export function moduleVersion(
  moduleUrl: string = import.meta.url,
): string | null {
  try {
    return new URL(moduleUrl).searchParams.get("v");
  } catch {
    return null;
  }
}

/**
 * True when the integration serves other frontend files than the running
 * module: the page has to be reloaded to load them (Home Assistant keeps the
 * page open over a restart).
 */
export function isOutdated(
  served: string | null | undefined,
  running: string | null = moduleVersion(),
): boolean {
  return !!served && !!running && served !== running;
}

/** Notice with a reload button while the module is outdated. */
export function updateNotice(
  language: string,
  served: string | null | undefined,
  running: string | null = moduleVersion(),
) {
  if (!isOutdated(served, running)) return nothing;
  return html`<div class="update-notice" role="alert">
    <span>${localize(language, "update.text")}</span>
    <button type="button" @click=${() => location.reload()}>
      ${localize(language, "update.reload")}
    </button>
  </div>`;
}

export const updateNoticeStyles = css`
  .update-notice {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin: 8px;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--warning-color, #ffa600);
    color: var(--text-primary-color, #fff);
  }
  .update-notice button {
    margin-left: auto;
    padding: 4px 12px;
    border: 1px solid currentColor;
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
`;
