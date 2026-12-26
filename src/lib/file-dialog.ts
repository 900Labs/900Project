import {
  open,
  save,
  type DialogFilter,
  type OpenDialogOptions,
  type SaveDialogOptions
} from "@tauri-apps/plugin-dialog";

import { SHARED } from "./i18n/shared";
import { bindCatalog } from "./i18n/ui";
import type { SupportedLocale } from "./i18n";

const EXTENSIONS = {
  workspace: ["sqlite", "sqlite3", "db"],
  pdf: ["pdf"],
  csv: ["csv"],
  bundle: ["900proj"],
  review: ["json"],
  support: ["json"]
};

export function dialogFilters(kind: keyof typeof EXTENSIONS, locale: SupportedLocale): DialogFilter[] {
  return [{ name: bindCatalog(SHARED, locale)(kind), extensions: [...EXTENSIONS[kind]] }];
}

export async function pickOpenPath(options: OpenDialogOptions = {}): Promise<string | null> {
  const selection = await open({ multiple: false, ...options });
  if (Array.isArray(selection)) {
    return selection[0] ?? null;
  }

  return selection;
}

export async function pickSavePath(options: SaveDialogOptions = {}): Promise<string | null> {
  return save(options);
}
