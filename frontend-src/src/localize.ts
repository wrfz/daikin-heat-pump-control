import de from "./translations/de.json";
import en from "./translations/en.json";
import fr from "./translations/fr.json";
import it from "./translations/it.json";

type Texts = typeof en;

export const TRANSLATIONS: Record<string, Texts> = { de, en, fr, it };

/** Language of the bundle texts for a locale such as `de-CH`; English otherwise. */
export function bundleLanguage(language: string | undefined): string {
  const base = (language ?? "").split("-")[0]?.toLowerCase() ?? "";
  return base in TRANSLATIONS ? base : "en";
}

/** Return the text `section.key` in a language, falling back to English. */
export function localize(language: string | undefined, path: string): string {
  const [section, key] = path.split(".", 2) as [string, string];
  const lookup = (texts: Texts): string | undefined =>
    (texts as Record<string, Record<string, string> | undefined>)[section]?.[
      key
    ];
  const texts = TRANSLATIONS[bundleLanguage(language)] ?? en;
  return lookup(texts) ?? lookup(en) ?? path;
}

/**
 * Name of a value of the integration itself (debugger, `state` lines), which
 * has no entity: `bridge_<name>` and `option_<key>` name their part; undefined
 * for other keys.
 */
export function ownValueName(
  language: string | undefined,
  key: string,
): string | undefined {
  const text = (name: string): string | undefined => {
    const found = localize(language, `own_values.${name}`);
    return found === `own_values.${name}` ? undefined : found;
  };
  for (const prefix of ["bridge", "option"]) {
    if (key.startsWith(`${prefix}_`))
      return text(prefix)?.replace("{name}", key.slice(prefix.length + 1));
  }
  return text(key);
}
