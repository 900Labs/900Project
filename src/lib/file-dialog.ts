import {
  open,
  save,
  type DialogFilter,
  type OpenDialogOptions,
  type SaveDialogOptions
} from "@tauri-apps/plugin-dialog";

export const WORKSPACE_DIALOG_FILTERS: DialogFilter[] = [
  { name: "900Project workspace", extensions: ["sqlite", "sqlite3", "db"] }
];

export const PDF_DIALOG_FILTERS: DialogFilter[] = [
  { name: "PDF document", extensions: ["pdf"] }
];

export const REPORT_CSV_DIALOG_FILTERS: DialogFilter[] = [
  { name: "CSV report", extensions: ["csv"] }
];

export const BUNDLE_DIALOG_FILTERS: DialogFilter[] = [
  { name: "900Project bundle", extensions: ["900proj"] }
];

export const IMPORT_REVIEW_HANDOFF_DIALOG_FILTERS: DialogFilter[] = [
  { name: "Import review handoff", extensions: ["json"] }
];

export const SUPPORT_BUNDLE_DIALOG_FILTERS: DialogFilter[] = [
  { name: "Support bundle", extensions: ["json"] }
];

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
