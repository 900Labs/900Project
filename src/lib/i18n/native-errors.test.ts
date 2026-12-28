import { describe, expect, it } from "vitest";

import { displayError } from "./native-errors";
import { LOCALE_OPTIONS } from "./types";

describe("displayError", () => {
  it("distinguishes workspace locks, incorrect PINs and passphrases", () => {
    expect(displayError({ message: "workspace_locked" }, "fr")).toBe(
      "Déverrouillez l’espace de travail pour continuer.",
    );
    expect(displayError({ message: "pin_incorrect" }, "fr")).toContain(
      "code PIN de l’espace de travail est incorrect",
    );
    expect(displayError({ message: "passphrase_required" }, "hi")).toContain(
      "पासफ़्रेज़",
    );
    expect(displayError({ message: "workspace_unreadable" }, "es")).toContain(
      "ajuste de cifrado y la contraseña",
    );
  });

  it("directs recovery to a separate file in all six languages", () => {
    const newFile = {
      en: "new file",
      fr: "nouveau fichier",
      es: "archivo nuevo",
      ar: "ملف جديد",
      sw: "faili mpya",
      hi: "नई फ़ाइल",
    };
    for (const { value: locale } of LOCALE_OPTIONS) {
      expect(
        displayError({ message: "workspace_unreadable" }, locale),
      ).toContain(newFile[locale]);
    }
  });

  it("uses different guidance for a blocked migration and a newer workspace", () => {
    const blocked = displayError(
      { message: "workspace_migration_blocked" },
      "fr",
    );
    const unsupported = displayError(
      { message: "workspace_unsupported" },
      "fr",
    );
    expect(blocked).toContain(
      "Conservez l’espace d’origine et ses pièces jointes",
    );
    expect(blocked).toContain("vérifiez-la avant d’en restaurer une copie");
    expect(unsupported).toContain("Essayez une version plus récente");
  });

  it("identifies which recurrence fields the user can change", () => {
    const range = displayError({ message: "recurrence_date_range" }, "es");
    expect(range).toContain("fecha de la próxima ejecución");
    expect(range).toContain("acorta el intervalo");
    expect(range).toContain("desfases de fechas a cero");
    expect(
      displayError({ message: "recurrence_interval_too_large" }, "es"),
    ).toContain("Introduce un número menor");
    expect(displayError({ message: "recurrence_frequency" }, "es")).toContain(
      "diaria, semanal o mensual",
    );
    expect(displayError({ message: "dates_out_of_order" }, "es")).toContain(
      "desfase del vencimiento igual o mayor que el desfase de inicio",
    );
  });

  it.each([
    "workspace_locked",
    "pin_incorrect",
    "passphrase_required",
    "workspace_unreadable",
    "workspace_unsupported",
    "workspace_migration_blocked",
    "recurrence_frequency",
    "recurrence_interval_too_large",
    "recurrence_date_range",
    "dates_out_of_order",
    "date_order",
    "project_completed",
    "project_unfinished_tasks",
    "project_pending_milestones",
    "project_timer_active",
    "project_transition",
    "milestone_project",
    "required_field",
    "attachment_preview_unavailable",
    "bundle_invalid",
    "import_changed",
    "backup_destination",
    "file_destination",
    "file_exists",
    "workspace_foreign",
    "file_permission",
    "storage_full",
    "update_check_failed",
    "update_install_failed",
  ])("has six distinct translations for %s", (message) => {
    const translations = LOCALE_OPTIONS.map(({ value }) =>
      displayError({ message }, value),
    );
    expect(new Set(translations).size).toBe(LOCALE_OPTIONS.length);
    for (const [index, { value }] of LOCALE_OPTIONS.entries()) {
      expect(translations[index]).not.toBe(displayError(undefined, value));
    }
  });

  it.each(LOCALE_OPTIONS)(
    "keeps unknown diagnostic text out of $value",
    ({ value }) => {
      const sensitive = "/synthetic-private/client-name.sqlite";
      const fallback = displayError(undefined, value);

      expect(displayError(new Error(sensitive), value)).toBe(fallback);
      expect(displayError({ message: "toString" }, value)).toBe(fallback);
      expect(displayError({ message: "unsupported_error_code" }, value)).toBe(
        fallback,
      );
      expect(
        displayError({ message: `database error: ${sensitive}` }, value),
      ).toBe(displayError({ message: "database_error" }, value));
    },
  );

  it("recognizes desktop bridge failures and known legacy messages", () => {
    expect(
      displayError(
        new Error(
          "900Project needs the Tauri desktop runtime for workspace commands.",
        ),
        "ar",
      ),
    ).toContain("تطبيق سطح المكتب");
    expect(
      displayError({ message: "invalid input: incorrect workspace pin" }, "sw"),
    ).toBe(displayError("pin_incorrect", "sw"));
  });
});
