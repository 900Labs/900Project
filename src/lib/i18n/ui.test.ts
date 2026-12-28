import { describe, expect, it } from "vitest";
import { LOCALE_OPTIONS } from "./types";
import { COMPLETION } from "./completion";
import { formatImportConflictFieldValue } from "./conflict-values";
import {
  IMPORT_CONFLICT_ENTITY_LABELS,
  IMPORT_CONFLICT_FIELD_LABELS,
} from "./conflicts";
import { ONBOARDING } from "./onboarding";
import { PLANNING } from "./planning";
import { PROJECTS } from "./projects";
import { REPORTS } from "./reports";
import {
  ENUM_LABELS,
  SHARED,
  enumLabel,
  taskCount,
  visibleConflictCount,
} from "./shared";
import { FILTERS } from "./filters";
import { SCHEDULING } from "./scheduling";
import { SHARING } from "./sharing";
import { TIMER } from "./timer";
import { TASKS } from "./tasks";
import { VALIDATION } from "./validation";
import { bindCatalog, type Catalog } from "./ui";

const catalogs: Record<string, Catalog> = {
  COMPLETION,
  ONBOARDING,
  PLANNING,
  PROJECTS,
  REPORTS,
  SHARED,
  FILTERS,
  SCHEDULING,
  SHARING,
  TIMER,
  TASKS,
  VALIDATION,
  ...ENUM_LABELS,
};

describe("interface translations", () => {
  it.each(Object.keys(catalogs))(
    "keeps all six languages and matching placeholders in %s",
    (name) => {
      const catalog = catalogs[name];
      const slots = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
      for (const [key, translations] of Object.entries(catalog)) {
        expect(translations, key).toHaveLength(LOCALE_OPTIONS.length);
        for (const [i, { value }] of LOCALE_OPTIONS.entries()) {
          const message = bindCatalog(catalog, value)(key);
          expect(message, key).toBe(translations[i]);
          expect(message.trim(), key).not.toBe("");
          expect(slots(message), key).toEqual(slots(translations[0]));
        }
      }
    },
  );

  it("interpolates user text once without interpreting replacement syntax", () => {
    const project = "Plan $& {project} {other}";
    for (const { value } of LOCALE_OPTIONS) {
      expect(
        bindCatalog(TASKS, value)("workflow", { project, other: "extra" }),
      ).toContain(project);
      expect(enumLabel(value, "priority", "custom")).toBe("custom");
    }
  });

  it("uses regional plurals for task counts and spoken import results", () => {
    expect(taskCount("en", 1)).toBe("1 task");
    expect(taskCount("fr", 2)).toBe("2 tâches");
    expect(taskCount("sw", 3)).toBe("Kazi 3");
    expect([0, 1, 2, 3, 11, 101].map((n) => taskCount("ar", n))).toEqual([
      "لا توجد مهام",
      "مهمة واحدة",
      "مهمتان",
      "٣ مهام",
      "١١ مهمة",
      "١٠١ مهمة",
    ]);
    expect(visibleConflictCount("ar", 2)).toBe("تعارضان ظاهران");
    expect(visibleConflictCount("es", 1)).toBe("1 conflicto visible");
    expect(visibleConflictCount("hi", 2)).toContain("टकराव");
  });

  it.each(LOCALE_OPTIONS)(
    "localizes conflict previews in $value without rewriting data",
    ({ value: locale }) => {
      const preview = (field: string, value: string) =>
        formatImportConflictFieldValue(locale, field, "tasks", value, "update");
      for (const field of [
        "frequency",
        "next_run_date",
        "working_weekdays",
        "holiday_dates",
        "default_daily_capacity_minutes",
        "daily_capacity_minutes",
      ]) {
        expect(IMPORT_CONFLICT_FIELD_LABELS[locale][field]).toBeTruthy();
      }
      for (const entity of [
        "project_work_calendars",
        "recurring_task_rules",
        "project_capacity_profiles",
      ]) {
        expect(IMPORT_CONFLICT_ENTITY_LABELS[locale][entity]).toBeTruthy();
      }
      expect(preview("frequency", "weekly")).toBe(
        bindCatalog(PLANNING, locale)("weekly"),
      );
      expect(preview("dependency_type", "finish_to_start")).not.toBe(
        "finish_to_start",
      );
      expect(preview("dependency_type", "custom")).toBe("custom");
      expect(preview("title", "Mon, Tue")).toBe("Mon, Tue");
      expect(preview("working_weekdays", "Mon, unknown")).toBe("Mon, unknown");
      expect(preview("description", "weekly")).toBe("weekly");
      expect(preview("task_id", "123456789")).toBe("123456789");
      if (locale === "ar") {
        expect(preview("working_weekdays", "Mon, Tue")).not.toMatch(/Mon|Tue/);
        expect(preview("due_date", "2026-03-05")).toContain("٢٠٢٦");
        expect(preview("amount_minor", "9007199254740993")).toBe(
          "٩٬٠٠٧٬١٩٩٬٢٥٤٬٧٤٠٬٩٩٣",
        );
      }
    },
  );
});
