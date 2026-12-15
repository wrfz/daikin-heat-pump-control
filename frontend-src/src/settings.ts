// The settings tab of the panel (admins only): backups of the settings of the
// RoCon with comparison and restore, and the log of the changes.

import { LitElement, css, html, nothing } from "lit";
import { property, query, state } from "lit/decorators.js";

import { bundleLanguage, localize } from "./localize";
import type { HomeAssistant, UnsubscribeFunc } from "./types";
import { DOMAIN } from "./view";

/** A backup in the list (without its values). */
export interface BackupSummary {
  id: string;
  name: string;
  created: string | null;
  origin: string | null;
  user: string | null;
  device: {
    integration?: string | null;
    indoor_unit?: string | null;
    outdoor_unit?: string | null;
    rocon_software?: string | null;
  };
  count: number;
}

/** A setting of this heat pump. */
export interface SettingInfo {
  key: string;
  group: string;
  platform: string | null;
  unit: string | null;
}

/** Answer of `settings/backups/subscribe`. */
export interface BackupsState {
  backups: BackupSummary[];
  can: boolean;
  master: boolean;
  settings: SettingInfo[];
}

export type RowStatus = "same" | "different" | "invalid" | "unknown" | "absent";

/** A setting in a comparison of a backup with the heat pump. */
export interface CompareRow extends SettingInfo {
  main: boolean;
  current: unknown;
  backup: unknown;
  status: RowStatus;
  selected: boolean;
}

/** Answer of `settings/compare`. */
export interface Comparison {
  backup: BackupSummary;
  same_device: boolean;
  differences: { what: string; backup: unknown; current: unknown }[];
  software: { backup: string | null; current: string | null };
  rows: CompareRow[];
}

/** An entry of the change log. */
export interface ChangeEntry {
  id: number;
  time: string;
  key: string;
  old: unknown;
  new: unknown;
  source: string;
  user_id?: string;
  by?: string;
  reason?: string;
  backup?: string;
}

interface ChangesEvent {
  entries?: ChangeEntry[];
  more?: boolean;
  users?: Record<string, string>;
  new?: ChangeEntry;
}

interface WriteResult {
  key: string;
  result: string;
  actual?: unknown;
}

type ApplyEvent =
  | WriteResult
  | { done: true; before: BackupSummary }
  | { error: string; missing: string[] | null };

interface WsError {
  code?: string;
  message?: string;
}

const SOURCES = [
  "panel",
  "home_assistant",
  "integration",
  "backup",
  "offline",
  "unknown",
] as const;
const CHANGES_PAGE = 50;

/** Name of a backup file: `daikin-settings-2026-12-15-winter.json`. */
export function backupFileName(backup: BackupSummary): string {
  const created = backup.created ? new Date(backup.created) : new Date();
  const pad = (value: number): string => String(value).padStart(2, "0");
  const date = `${created.getFullYear()}-${pad(created.getMonth() + 1)}-${pad(created.getDate())}`;
  const name = backup.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `daikin-settings-${date}${name ? `-${name}` : ""}.json`;
}

/** A state of a setting as text: numbers with unit, options and on/off translated. */
export function formatSetting(
  value: unknown,
  info: Pick<SettingInfo, "key" | "unit">,
  language: string,
  hass?: HomeAssistant,
): string {
  if (value === null || value === undefined) return "–";
  if (typeof value === "boolean")
    return localize(language, `settings.${value ? "on" : "off"}`);
  if (typeof value === "number") {
    const number = new Intl.NumberFormat(language, {
      maximumFractionDigits: 2,
    }).format(value);
    return info.unit ? `${number} ${info.unit}` : number;
  }
  if (typeof value === "string") {
    const text = hass?.localize?.(
      `component.${DOMAIN}.entity.select.${info.key}.state.${value}`,
    );
    return text || value;
  }
  return JSON.stringify(value);
}

export class DaikinSettings extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;

  @state() private data?: BackupsState;
  @state() private unavailable = false;
  @state() private name = "";
  @state() private busy?: "create" | "import";
  @state() private message?: { error: boolean; text: string };
  @state() private comparison?: Comparison;
  @state() private comparing?: BackupSummary;
  @state() private compareError?: string;
  @state() private chosen = new Set<string>();
  @state() private showSame = false;
  @state() private results: Record<string, WriteResult> = {};
  @state() private applying = false;
  @state() private applied?: string;
  @state() private editing?: {
    backup: BackupSummary;
    kind: "rename" | "delete";
  };
  @state() private newName = "";
  @state() private changes: ChangeEntry[] = [];
  @state() private moreChanges = false;
  @state() private users: Record<string, string> = {};
  @state() private filterKey = "";
  @state() private filterSource = "";

  @query("dialog.compare") private compareDialog?: HTMLDialogElement;
  @query("dialog.edit") private editDialog?: HTMLDialogElement;
  @query("input[type=file]") private fileInput?: HTMLInputElement;

  private unsubscribe?: Promise<UnsubscribeFunc | undefined>;
  private unsubscribeChanges?: Promise<UnsubscribeFunc | undefined>;
  private unsubscribeApply?: Promise<UnsubscribeFunc | undefined>;
  private translations = false;

  private get language(): string {
    return bundleLanguage(this.hass?.locale?.language ?? this.hass?.language);
  }

  private t(key: string): string {
    return localize(this.language, `settings.${key}`);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.subscribe();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    void this.unsubscribe?.then((unsubscribe) => unsubscribe?.());
    this.unsubscribe = undefined;
    this.stopChanges();
  }

  protected override willUpdate(): void {
    this.subscribe();
  }

  private subscribe(): void {
    if (this.unsubscribe || !this.hass || !this.isConnected) return;
    if (!this.translations) {
      this.translations = true;
      void this.hass.loadBackendTranslation?.("entity", DOMAIN);
    }
    this.unsubscribe = this.hass.connection
      .subscribeMessage<BackupsState>(
        (data) => {
          this.data = data;
          this.unavailable = false;
        },
        { type: `${DOMAIN}/settings/backups/subscribe` },
      )
      .catch(() => {
        this.unavailable = true;
        return undefined;
      });
    this.subscribeChanges();
  }

  // ------------------------------------------------------------- names

  private info(key: string): SettingInfo {
    return (
      this.data?.settings.find((item) => item.key === key) ?? {
        key,
        group: "other",
        platform: null,
        unit: null,
      }
    );
  }

  private settingName(key: string): string {
    const info = this.info(key);
    const platform = info.platform === "enum" ? "sensor" : info.platform;
    const text = platform
      ? this.hass?.localize?.(
          `component.${DOMAIN}.entity.${platform}.${key}.name`,
        )
      : undefined;
    return text || key;
  }

  private value(value: unknown, key: string): string {
    return formatSetting(value, this.info(key), this.language, this.hass);
  }

  private date(iso: string | null): string {
    if (!iso) return "–";
    return new Date(iso).toLocaleString(this.language, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  private backupName(backup: BackupSummary): string {
    return backup.origin === "auto"
      ? this.t("before_restore").replace("{name}", backup.name)
      : backup.name;
  }

  private errorText(err: unknown): string {
    const error = err as WsError | undefined;
    const code = error?.code ?? "";
    if (code === "read_timeout") {
      const names = (error?.message ?? "")
        .split(",")
        .filter(Boolean)
        .map((key) => this.settingName(key));
      return this.t("error_read_timeout").replace("{names}", names.join(", "));
    }
    const text = this.t(`error_${code}`);
    return text === `settings.error_${code}` ? this.t("error") : text;
  }

  // ---------------------------------------------------------- backups

  private defaultName(): string {
    return new Date().toLocaleString(this.language, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  private async create(): Promise<void> {
    if (!this.hass) return;
    this.busy = "create";
    this.message = undefined;
    try {
      await this.hass.callWS({
        type: `${DOMAIN}/settings/backup/create`,
        name: this.name.trim() || this.defaultName(),
      });
      this.name = "";
      this.message = { error: false, text: this.t("created") };
    } catch (err) {
      this.message = { error: true, text: this.errorText(err) };
    } finally {
      this.busy = undefined;
    }
  }

  private async importFile(): Promise<void> {
    const file = this.fileInput?.files?.[0];
    if (!this.hass || !file) return;
    this.busy = "import";
    this.message = undefined;
    try {
      await this.hass.callWS({
        type: `${DOMAIN}/settings/backup/import`,
        name: file.name.replace(/\.json$/i, "") || file.name,
        content: await file.text(),
      });
      this.message = { error: false, text: this.t("imported") };
    } catch (err) {
      this.message = { error: true, text: this.errorText(err) };
    } finally {
      this.busy = undefined;
      if (this.fileInput) this.fileInput.value = "";
    }
  }

  private async download(backup: BackupSummary): Promise<void> {
    if (!this.hass) return;
    try {
      const data = await this.hass.callWS<unknown>({
        type: `${DOMAIN}/settings/backup/get`,
        backup_id: backup.id,
      });
      const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = backupFileName(backup);
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      this.message = { error: true, text: this.errorText(err) };
    }
  }

  private async edit(
    backup: BackupSummary,
    kind: "rename" | "delete",
  ): Promise<void> {
    this.editing = { backup, kind };
    this.newName = backup.name;
    await this.updateComplete;
    this.editDialog?.showModal();
  }

  private async confirmEdit(): Promise<void> {
    const editing = this.editing;
    if (!this.hass || !editing) return;
    try {
      await this.hass.callWS(
        editing.kind === "rename"
          ? {
              type: `${DOMAIN}/settings/backup/rename`,
              backup_id: editing.backup.id,
              name: this.newName.trim() || editing.backup.name,
            }
          : {
              type: `${DOMAIN}/settings/backup/delete`,
              backup_id: editing.backup.id,
            },
      );
    } catch (err) {
      this.message = { error: true, text: this.errorText(err) };
    }
    this.editDialog?.close();
  }

  // ---------------------------------------------------------- compare

  private async compare(backup: BackupSummary): Promise<void> {
    if (!this.hass) return;
    this.comparing = backup;
    this.comparison = undefined;
    this.compareError = undefined;
    this.results = {};
    this.applied = undefined;
    this.showSame = false;
    await this.updateComplete;
    this.compareDialog?.showModal();
    try {
      const comparison = await this.hass.callWS<Comparison>({
        type: `${DOMAIN}/settings/compare`,
        backup_id: backup.id,
      });
      this.comparison = comparison;
      this.chosen = new Set(
        comparison.rows.filter((row) => row.selected).map((row) => row.key),
      );
    } catch (err) {
      this.compareError = this.errorText(err);
    }
  }

  private selectable(row: CompareRow): boolean {
    return (
      !!this.comparison?.same_device &&
      !!this.data?.master &&
      row.status === "different" &&
      !this.applying &&
      this.applied === undefined
    );
  }

  private toggle(keys: string[], on: boolean): void {
    const chosen = new Set(this.chosen);
    for (const key of keys) {
      if (on) chosen.add(key);
      else chosen.delete(key);
    }
    this.chosen = chosen;
  }

  private apply(): void {
    const comparison = this.comparison;
    if (!this.hass || !comparison || this.chosen.size === 0) return;
    this.applying = true;
    this.results = {};
    const keys = comparison.rows
      .filter((row) => this.chosen.has(row.key))
      .map((row) => row.key);
    const finish = (text: string): void => {
      this.applying = false;
      this.applied = text;
      void this.unsubscribeApply?.then((stop) => stop?.());
      this.unsubscribeApply = undefined;
    };
    this.unsubscribeApply = this.hass.connection
      .subscribeMessage<ApplyEvent>(
        (event) => {
          if ("done" in event) {
            const failed = Object.values(this.results).filter(
              (item) => item.result !== "ok",
            ).length;
            finish(
              failed
                ? this.t("applied_failed").replace("{n}", String(failed))
                : this.t("applied"),
            );
          } else if ("error" in event) {
            finish(
              this.errorText({
                code: event.error,
                message: (event.missing ?? []).join(","),
              }),
            );
          } else {
            this.results = { ...this.results, [event.key]: event };
          }
        },
        {
          type: `${DOMAIN}/settings/apply`,
          backup_id: comparison.backup.id,
          keys,
        },
      )
      .catch((err: unknown) => {
        finish(this.errorText(err));
        return undefined;
      });
  }

  private resultText(result: WriteResult): string {
    if (result.result === "ok") return "✓";
    const text = this.t(`result_${result.result}`);
    return result.result === "rejected"
      ? text.replace("{value}", this.value(result.actual, result.key))
      : text;
  }

  // ---------------------------------------------------------- changes

  private subscribeChanges(): void {
    if (!this.hass) return;
    this.stopChanges();
    const message: Record<string, unknown> = {
      type: `${DOMAIN}/settings/changes/subscribe`,
      limit: CHANGES_PAGE,
    };
    if (this.filterKey) message.keys = [this.filterKey];
    if (this.filterSource) message.sources = [this.filterSource];
    this.changes = [];
    this.moreChanges = false;
    this.unsubscribeChanges = this.hass.connection
      .subscribeMessage<ChangesEvent>((event) => {
        if (event.new) {
          this.changes = [event.new, ...this.changes];
          return;
        }
        this.changes = event.entries ?? [];
        this.moreChanges = !!event.more;
        this.users = event.users ?? {};
      }, message)
      .catch(() => undefined);
  }

  private stopChanges(): void {
    void this.unsubscribeChanges?.then((unsubscribe) => unsubscribe?.());
    this.unsubscribeChanges = undefined;
  }

  private async olderChanges(): Promise<void> {
    const last = this.changes[this.changes.length - 1];
    if (!this.hass || !last) return;
    const message: Record<string, unknown> = {
      type: `${DOMAIN}/settings/changes`,
      before: last.id,
      limit: CHANGES_PAGE,
    };
    if (this.filterKey) message.keys = [this.filterKey];
    if (this.filterSource) message.sources = [this.filterSource];
    const page = await this.hass.callWS<{
      entries: ChangeEntry[];
      more: boolean;
    }>(message);
    this.changes = [...this.changes, ...page.entries];
    this.moreChanges = page.more;
  }

  private sourceText(entry: ChangeEntry): string {
    const user = entry.user_id ? this.users[entry.user_id] : undefined;
    switch (entry.source) {
      case "home_assistant": {
        if (entry.by) {
          const name =
            (this.hass?.states[entry.by]?.attributes.friendly_name as
              string | undefined) ?? entry.by;
          return `${this.t("source_home_assistant")}: ${name}`;
        }
        return user
          ? `${this.t("source_home_assistant")}: ${user}`
          : this.t("source_home_assistant");
      }
      case "integration":
        return this.t(`reason_${entry.reason ?? "other"}`);
      case "backup": {
        const text = this.t("source_backup").replace(
          "{name}",
          entry.backup ?? "",
        );
        return user ? `${text} (${user})` : text;
      }
      default:
        return this.t(`source_${entry.source}`);
    }
  }

  // ----------------------------------------------------------- render

  private renderBackups(data: BackupsState) {
    const disabled = !data.master || this.busy !== undefined;
    return html`<div class="card">
      <h3>${this.t("title_backups")}</h3>
      <p class="note">${this.t("intro")}</p>
      ${
        data.master
          ? nothing
          : html`<p class="note warning not-master">${this.t("not_master")}</p>`
      }
      <div class="actions">
        <input
          class="name"
          type="text"
          maxlength="100"
          .value=${this.name}
          placeholder=${this.defaultName()}
          aria-label=${this.t("name")}
          @input=${(event: Event) =>
            (this.name = (event.target as HTMLInputElement).value)}
        />
        <button
          type="button"
          class="primary create"
          ?disabled=${disabled}
          @click=${this.create}
        >
          ${this.busy === "create" ? this.t("reading") : this.t("create")}
        </button>
        <button
          type="button"
          class="import"
          ?disabled=${this.busy !== undefined}
          @click=${() => this.fileInput?.click()}
        >
          ${this.t("import")}
        </button>
        <input
          type="file"
          accept=".json,application/json"
          hidden
          @change=${this.importFile}
        />
      </div>
      ${
        this.message
          ? html`<p class="message ${this.message.error ? "error" : ""}">
              ${this.message.text}
            </p>`
          : nothing
      }
      ${
        data.backups.length === 0
          ? html`<p class="note empty">${this.t("empty")}</p>`
          : html`<table class="backups">
              <thead>
                <tr>
                  <th>${this.t("col_name")}</th>
                  <th>${this.t("col_created")}</th>
                  <th>${this.t("col_origin")}</th>
                  <th>${this.t("col_device")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${data.backups.map((backup) => this.renderBackup(backup))}
              </tbody>
            </table>`
      }
    </div>`;
  }

  private renderBackup(backup: BackupSummary) {
    const device = backup.device;
    const units = [device.indoor_unit, device.outdoor_unit]
      .filter(Boolean)
      .join(" / ");
    return html`<tr class="backup">
      <td>${this.backupName(backup)}</td>
      <td>${this.date(backup.created)}</td>
      <td>
        ${this.t(`origin_${backup.origin ?? "manual"}`)}${
          backup.user
            ? html`<br /><span class="note">${backup.user}</span>`
            : ""
        }
      </td>
      <td>
        ${units || "–"}${
          device.rocon_software
            ? html`<br /><span class="note"
                  >RoCon ${device.rocon_software}</span
                >`
            : ""
        }
      </td>
      <td class="row-actions">
        <button
          type="button"
          class="compare"
          @click=${() => this.compare(backup)}
        >
          ${this.t("compare")}
        </button>
        <button
          type="button"
          class="download"
          @click=${() => this.download(backup)}
        >
          ${this.t("download")}
        </button>
        <button
          type="button"
          class="rename"
          @click=${() => this.edit(backup, "rename")}
        >
          ${this.t("rename")}
        </button>
        <button
          type="button"
          class="delete"
          @click=${() => this.edit(backup, "delete")}
        >
          ${this.t("delete")}
        </button>
      </td>
    </tr>`;
  }

  private renderComparison(comparison: Comparison) {
    const rows = comparison.rows.filter(
      (row) =>
        this.showSame || row.status !== "same" || row.key in this.results,
    );
    const groups: string[] = [];
    for (const row of comparison.rows)
      if (!groups.includes(row.group)) groups.push(row.group);
    const software = comparison.software;
    return html`
      ${
        comparison.same_device
          ? nothing
          : html`<p class="warning other-device">
              ${this.t("other_device")}
              ${comparison.differences.map(
                (item) =>
                  html`<br />${this.t(`device_${item.what}`)}:
                    ${String(item.backup ?? "–")} ≠
                    ${String(item.current ?? "–")}`,
              )}
            </p>`
      }
      ${
        software.backup && software.backup !== software.current
          ? html`<p class="warning software">
              ${this.t("other_software")
                .replace("{backup}", software.backup)
                .replace("{current}", software.current ?? "–")}
            </p>`
          : nothing
      }
      <label class="show-same">
        <input
          type="checkbox"
          .checked=${this.showSame}
          @change=${(event: Event) =>
            (this.showSame = (event.target as HTMLInputElement).checked)}
        />
        ${this.t("show_same")}
      </label>
      ${
        rows.length === 0
          ? html`<p class="note no-differences">${this.t("no_differences")}</p>`
          : html`<table class="rows">
              <thead>
                <tr>
                  <th>${this.t("col_setting")}</th>
                  <th>${this.t("col_current")}</th>
                  <th>${this.t("col_backup")}</th>
                  <th></th>
                </tr>
              </thead>
              ${groups.map((group) => {
                const shown = rows.filter((row) => row.group === group);
                if (shown.length === 0) return nothing;
                const selectable = shown
                  .filter((row) => this.selectable(row))
                  .map((row) => row.key);
                const all =
                  selectable.length > 0 &&
                  selectable.every((key) => this.chosen.has(key));
                return html`<tbody class="group-${group}">
                  <tr class="group">
                    <th colspan="3">${this.t(`group_${group}`)}</th>
                    <th class="check">
                      ${
                        selectable.length > 0
                          ? html`<input
                              type="checkbox"
                              class="all"
                              aria-label=${this.t("all")}
                              .checked=${all}
                              @change=${(event: Event) =>
                                this.toggle(
                                  selectable,
                                  (event.target as HTMLInputElement).checked,
                                )}
                            />`
                          : nothing
                      }
                    </th>
                  </tr>
                  ${shown.map((row) => this.renderRow(row))}
                </tbody>`;
              })}
            </table>`
      }
    `;
  }

  private renderRow(row: CompareRow) {
    const result = this.results[row.key];
    return html`<tr class="row ${row.status} key-${row.key}">
      <td>${this.settingName(row.key)}</td>
      <td>${this.value(row.current, row.key)}</td>
      <td>${this.value(row.backup, row.key)}</td>
      <td class="check">
        ${
          result
            ? html`<span class="result ${result.result}"
                >${this.resultText(result)}</span
              >`
            : row.status === "different"
              ? html`<input
                  type="checkbox"
                  aria-label=${this.settingName(row.key)}
                  ?disabled=${!this.selectable(row)}
                  .checked=${this.chosen.has(row.key) && this.selectable(row)}
                  @change=${(event: Event) =>
                    this.toggle(
                      [row.key],
                      (event.target as HTMLInputElement).checked,
                    )}
                />`
              : row.status === "same"
                ? nothing
                : html`<span class="status"
                    >${this.t(`status_${row.status}`)}</span
                  >`
        }
      </td>
    </tr>`;
  }

  private renderCompareDialog() {
    const comparison = this.comparison;
    const count = comparison
      ? comparison.rows.filter(
          (row) => this.chosen.has(row.key) && this.selectable(row),
        ).length
      : 0;
    return html`<dialog
      class="compare"
      @close=${() => {
        this.comparing = undefined;
        this.comparison = undefined;
      }}
    >
      <h2>
        ${this.t("compare_title").replace(
          "{name}",
          this.comparing ? this.backupName(this.comparing) : "",
        )}
      </h2>
      ${
        this.compareError
          ? html`<p class="error">${this.compareError}</p>`
          : comparison
            ? this.renderComparison(comparison)
            : html`<p class="note">${this.t("reading")}</p>`
      }
      ${
        comparison?.same_device && !this.data?.master
          ? html`<p class="note warning">${this.t("not_master")}</p>`
          : nothing
      }
      ${this.applied ? html`<p class="applied">${this.applied}</p>` : nothing}
      <div class="buttons">
        ${
          comparison?.same_device && this.applied === undefined
            ? html`<span class="writes"
                >${this.t("writes").replace("{n}", String(count))}</span
              >`
            : nothing
        }
        <button type="button" @click=${() => this.compareDialog?.close()}>
          ${this.t("close")}
        </button>
        ${
          comparison?.same_device && this.applied === undefined
            ? html`<button
                type="button"
                class="primary apply"
                ?disabled=${count === 0 || this.applying}
                @click=${this.apply}
              >
                ${this.applying ? this.t("applying") : this.t("apply")}
              </button>`
            : nothing
        }
      </div>
    </dialog>`;
  }

  private renderEditDialog() {
    const editing = this.editing;
    return html`<dialog class="edit" @close=${() => (this.editing = undefined)}>
      ${
        editing
          ? html`<h2>${this.t(editing.kind)}</h2>
              ${
                editing.kind === "rename"
                  ? html`<input
                      class="new-name"
                      type="text"
                      maxlength="100"
                      .value=${this.newName}
                      @input=${(event: Event) =>
                        (this.newName = (
                          event.target as HTMLInputElement
                        ).value)}
                    />`
                  : html`<p>
                      ${this.t("delete_question").replace(
                        "{name}",
                        this.backupName(editing.backup),
                      )}
                    </p>`
              }
              <div class="buttons">
                <button type="button" @click=${() => this.editDialog?.close()}>
                  ${this.t("cancel")}
                </button>
                <button
                  type="button"
                  class="primary confirm"
                  @click=${this.confirmEdit}
                >
                  ${this.t(editing.kind === "rename" ? "save" : "delete")}
                </button>
              </div>`
          : nothing
      }
    </dialog>`;
  }

  private renderChanges(data: BackupsState) {
    return html`<div class="card">
      <h3>${this.t("title_changes")}</h3>
      <div class="filters">
        <select
          class="filter-key"
          aria-label=${this.t("col_setting")}
          @change=${(event: Event) => {
            this.filterKey = (event.target as HTMLSelectElement).value;
            this.subscribeChanges();
          }}
        >
          <option value="">${this.t("all_settings")}</option>
          ${data.settings.map(
            (item) =>
              html`<option
                value=${item.key}
                ?selected=${this.filterKey === item.key}
              >
                ${this.settingName(item.key)}
              </option>`,
          )}
        </select>
        <select
          class="filter-source"
          aria-label=${this.t("col_source")}
          @change=${(event: Event) => {
            this.filterSource = (event.target as HTMLSelectElement).value;
            this.subscribeChanges();
          }}
        >
          <option value="">${this.t("all_sources")}</option>
          ${SOURCES.map(
            (source) =>
              html`<option
                value=${source}
                ?selected=${this.filterSource === source}
              >
                ${this.t(`source_${source}`)}
              </option>`,
          )}
        </select>
      </div>
      ${
        this.changes.length === 0
          ? html`<p class="note no-changes">${this.t("no_changes")}</p>`
          : html`<table class="changes">
              <thead>
                <tr>
                  <th>${this.t("col_time")}</th>
                  <th>${this.t("col_setting")}</th>
                  <th>${this.t("col_change")}</th>
                  <th>${this.t("col_source")}</th>
                </tr>
              </thead>
              <tbody>
                ${this.changes.map(
                  (entry) =>
                    html`<tr class="change">
                      <td>${this.date(entry.time)}</td>
                      <td>${this.settingName(entry.key)}</td>
                      <td>
                        ${this.value(entry.old, entry.key)} →
                        ${this.value(entry.new, entry.key)}
                      </td>
                      <td>${this.sourceText(entry)}</td>
                    </tr>`,
                )}
              </tbody>
            </table>`
      }
      ${
        this.moreChanges
          ? html`<button
              type="button"
              class="older"
              @click=${this.olderChanges}
            >
              ${this.t("older")}
            </button>`
          : nothing
      }
    </div>`;
  }

  protected override render() {
    if (this.unavailable)
      return html`<p class="note unavailable">${this.t("unavailable")}</p>`;
    const data = this.data;
    if (!data) return nothing;
    if (!data.can) return html`<p class="note no-can">${this.t("no_can")}</p>`;
    return html`
      ${this.renderBackups(data)} ${this.renderChanges(data)}
      ${this.renderCompareDialog()} ${this.renderEditDialog()}
    `;
  }

  static override styles = css`
    :host {
      display: block;
      max-width: 960px;
      margin: 0 auto;
      color: var(--primary-text-color);
    }
    .card {
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 12px;
      padding: 12px 16px;
      margin-bottom: 16px;
    }
    h2 {
      margin: 0 0 8px;
      font-size: 22px;
      font-weight: 400;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 16px;
      font-weight: 500;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: left;
      padding: 6px 8px;
      border-bottom: 1px solid var(--divider-color);
      vertical-align: top;
    }
    th {
      color: var(--secondary-text-color);
      font-weight: 500;
    }
    tr.group th {
      padding-top: 14px;
      color: var(--primary-text-color);
    }
    .note {
      color: var(--secondary-text-color);
    }
    .warning {
      color: var(--warning-color, #ff9800);
    }
    .error,
    .message.error {
      color: var(--error-color);
    }
    .actions,
    .filters,
    .buttons {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 8px 0;
    }
    .buttons {
      justify-content: flex-end;
      margin-top: 16px;
    }
    .writes {
      flex: 1;
      color: var(--secondary-text-color);
    }
    .row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .check {
      text-align: center;
      white-space: nowrap;
    }
    .result.ok {
      color: var(--success-color, #4caf50);
    }
    .result:not(.ok),
    .status {
      color: var(--error-color);
      font-size: 12px;
    }
    tr.row.invalid td,
    tr.row.unknown td,
    tr.row.absent td {
      color: var(--secondary-text-color);
    }
    input[type="text"],
    select {
      font: inherit;
      padding: 6px 8px;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      background: var(--card-background-color);
      color: var(--primary-text-color);
    }
    input.name {
      flex: 1;
      min-width: 160px;
    }
    input.new-name {
      width: 100%;
      box-sizing: border-box;
    }
    button {
      font: inherit;
      padding: 6px 14px;
      border-radius: 18px;
      border: 1px solid var(--divider-color);
      background: none;
      color: var(--primary-color);
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    button.primary {
      background: var(--primary-color);
      color: var(--text-primary-color);
      border-color: var(--primary-color);
    }
    .row-actions button {
      padding: 4px 10px;
      font-size: 13px;
    }
    dialog {
      width: min(760px, calc(100vw - 32px));
      max-height: calc(100dvh - 64px);
      border: none;
      border-radius: var(--ha-dialog-border-radius, 24px);
      background: var(--card-background-color, var(--primary-background-color));
      color: var(--primary-text-color);
      padding: 24px;
    }
    dialog.edit {
      width: min(420px, calc(100vw - 32px));
    }
    dialog::backdrop {
      background: rgba(0, 0, 0, 0.4);
    }
    .applied {
      font-weight: 500;
    }
  `;
}
