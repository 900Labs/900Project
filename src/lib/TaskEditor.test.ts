import { mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { displayError } from "./i18n/native-errors";
import TaskEditor from "./TaskEditor.svelte";
import type {
  TaskSummary,
  TaskUpdateRequest,
  TeamMemberSummary,
} from "./types";

function makeTask(overrides: Partial<TaskSummary> = {}): TaskSummary {
  return {
    id: "task-1",
    project_id: "project-1",
    parent_id: null,
    title: "Review the plan",
    description: "Check the schedule.",
    status: "todo",
    priority: "medium",
    position: 13,
    assignee_id: null,
    start_date: "2026-12-27",
    due_date: "2026-12-28",
    estimated_minutes: 20,
    created_at: 1,
    updated_at: 2,
    ...overrides,
  };
}

const teamMembers: TeamMemberSummary[] = [
  {
    id: "member-1",
    name: "Kim",
    email: null,
    role: "member",
    avatar_color: null,
    created_at: 1,
  },
];

function setValue(
  input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string,
) {
  input.value = value;
  input.dispatchEvent(
    new Event(input instanceof HTMLSelectElement ? "change" : "input", {
      bubbles: true,
    }),
  );
}

describe("TaskEditor", () => {
  let editor: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    // jsdom provides HTMLDialogElement without the native modal methods.
    if (!HTMLDialogElement.prototype.showModal) {
      Object.defineProperties(HTMLDialogElement.prototype, {
        showModal: {
          configurable: true,
          value(this: HTMLDialogElement) {
            this.open = true;
          },
        },
        close: {
          configurable: true,
          value(this: HTMLDialogElement) {
            this.open = false;
          },
        },
      });
    }
  });

  afterEach(async () => {
    if (editor) await unmount(editor);
    editor = undefined;
    document.body.replaceChildren();
  });

  async function render(
    task = makeTask(),
    tasks = [task],
    onSave = vi
      .fn<(request: TaskUpdateRequest) => Promise<void>>()
      .mockResolvedValue(undefined),
  ) {
    const target = document.createElement("div");
    const trigger = document.createElement("button");
    document.body.append(trigger, target);
    trigger.focus();
    const close = async () => {
      if (editor) await unmount(editor);
      editor = undefined;
    };
    const onCancel = vi.fn(close);
    editor = mount(TaskEditor, {
      target,
      props: {
        task,
        tasks,
        teamMembers,
        currentLocale: "en",
        trigger,
        onSave,
        onCancel,
      },
    });
    await tick();
    const dialog = target.querySelector<HTMLDialogElement>("dialog[open]")!;
    const field = <T extends HTMLElement>(name: string) => {
      const control = [...dialog.querySelectorAll("label")]
        .find((label) => label.firstChild?.textContent?.trim() === name)
        ?.querySelector<T>("input, textarea, select");
      if (!control) throw new Error(`Missing field: ${name}`);
      return control;
    };
    return {
      trigger,
      dialog,
      title: field<HTMLInputElement>("Title"),
      description: field<HTMLTextAreaElement>("Description"),
      status: field<HTMLSelectElement>("Status"),
      priority: field<HTMLSelectElement>("Priority"),
      parent: field<HTMLSelectElement>("Parent task"),
      assignee: field<HTMLSelectElement>("Assignee"),
      start: field<HTMLInputElement>("Start date"),
      due: field<HTMLInputElement>("Due date"),
      estimate: field<HTMLInputElement>("Estimated minutes"),
      save: dialog.querySelector<HTMLButtonElement>("button[type=submit]")!,
      cancel: dialog.querySelector<HTMLButtonElement>("button[type=button]")!,
      onSave,
      onCancel,
    };
  }

  it("updates editable fields and keeps identity and position", async () => {
    const task = makeTask();
    const another = makeTask({ id: "another", title: "Another task" });
    const child = makeTask({ id: "child", parent_id: task.id });
    const nestedChild = makeTask({ id: "nested", parent_id: child.id });
    const otherProject = makeTask({
      id: "another-project",
      project_id: "project-2",
    });
    const form = await render(task, [
      child,
      nestedChild,
      otherProject,
      task,
      another,
    ]);

    expect(document.activeElement).toBe(form.title);
    expect([...form.parent.options].map((option) => option.value)).toEqual([
      "",
      another.id,
    ]);
    setValue(form.title, "The new plan");
    setValue(form.description, "");
    setValue(form.priority, "urgent");
    setValue(form.status, "done");
    setValue(form.parent, another.id);
    setValue(form.assignee, teamMembers[0].id);
    setValue(form.start, "");
    setValue(form.due, "2027-01-01");
    setValue(form.estimate, "०");
    form.save.click();
    await tick();

    expect(form.onSave).toHaveBeenCalledExactlyOnceWith({
      id: task.id,
      project_id: task.project_id,
      position: task.position,
      title: "The new plan",
      description: null,
      priority: "urgent",
      status: "done",
      parent_id: another.id,
      assignee_id: teamMembers[0].id,
      start_date: null,
      due_date: "2027-01-01",
      estimated_minutes: 0,
    });
    expect(task.title).toBe("Review the plan");
  });

  it.each(["Escape", "Cancel"])(
    "discards the draft on %s and restores focus",
    async (method) => {
      const form = await render();
      setValue(form.title, "Discarded title");
      if (method === "Escape") {
        const cancelled = new Event("cancel", { cancelable: true });
        form.dialog.dispatchEvent(cancelled);
        expect(cancelled.defaultPrevented).toBe(true);
      } else {
        form.cancel.click();
      }
      await tick();
      expect(form.onSave).not.toHaveBeenCalled();
      expect(form.onCancel).toHaveBeenCalledOnce();
      expect(form.dialog.isConnected).toBe(false);
      expect(document.activeElement).toBe(form.trigger);
    },
  );

  it("keeps a missing original assignee on unrelated edits", async () => {
    const form = await render(makeTask({ assignee_id: "removed-member" }));
    expect(form.assignee.value).toBe("removed-member");
    expect(form.assignee.selectedOptions[0].textContent).toBe("Unknown");
    expect(form.assignee.selectedOptions[0].disabled).toBe(true);

    setValue(form.title, "Updated title");
    form.save.click();
    expect(form.onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        title: "Updated title",
        assignee_id: "removed-member",
      }),
    );
  });

  it("rejects changing the assignee to a missing team member", async () => {
    const form = await render(makeTask({ assignee_id: "removed-member" }));
    form.assignee.add(
      new Option("Another removed member", "different-removed-member"),
    );
    setValue(form.assignee, "different-removed-member");
    form.save.click();
    await tick();
    expect(form.onSave).not.toHaveBeenCalled();
    expect(form.assignee.getAttribute("aria-invalid")).toBe("true");

    setValue(form.assignee, teamMembers[0].id);
    await tick();
    expect(form.dialog.querySelector("[role=alert]")).toBeNull();
    form.save.click();
    expect(form.onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ assignee_id: teamMembers[0].id }),
    );
  });

  it("keeps a legacy reversed range visible and requires a correction before saving", async () => {
    const form = await render(
      makeTask({ start_date: "2026-12-28", due_date: "2026-12-27" }),
    );
    expect(form.start.value).toBe("2026-12-28");
    expect(form.due.value).toBe("2026-12-27");

    form.save.click();
    await tick();

    expect(form.onSave).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(form.due);
    expect(form.due.getAttribute("aria-invalid")).toBe("true");
    expect(form.dialog.querySelector("[role=alert]")?.textContent).toBe(
      displayError("date_order", "en"),
    );
    setValue(form.due, form.start.value);
    await tick();
    expect(form.due.hasAttribute("aria-invalid")).toBe(false);
    expect(form.dialog.querySelector("[role=alert]")).toBeNull();
    form.save.click();
    expect(form.onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        start_date: "2026-12-28",
        due_date: "2026-12-28",
      }),
    );
  });

  it("shows malformed legacy dates until the user fixes or explicitly clears them", async () => {
    const form = await render(makeTask({ due_date: "2026-02-30" }));
    expect(form.due.value).toBe("2026-02-30");
    form.save.click();
    await tick();
    expect(form.onSave).not.toHaveBeenCalled();
    expect(form.dialog.querySelector("[role=alert]")?.textContent).toBe(
      displayError("invalid_date", "en"),
    );

    setValue(form.due, "");
    form.save.click();
    expect(form.onSave).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ due_date: null }),
    );
  });

  it("treats a partially typed date as invalid, even if the native input reports an empty value", async () => {
    const form = await render(makeTask({ start_date: null }));
    expect(form.start.value).toBe("");
    Object.defineProperty(form.start, "validity", {
      value: { badInput: true },
    });
    form.save.click();
    await tick();
    expect(form.onSave).not.toHaveBeenCalled();
    expect(form.dialog.querySelector("[role=alert]")?.textContent).toBe(
      displayError("invalid_date", "en"),
    );
  });

  it("prevents repeat saves and cancellation while a request is pending, then preserves the draft on native error", async () => {
    let reject!: (cause: unknown) => void;
    const onSave = vi
      .fn<(request: TaskUpdateRequest) => Promise<void>>()
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, fail) => {
            reject = fail;
          }),
      )
      .mockResolvedValue(undefined);
    const form = await render(undefined, undefined, onSave);
    setValue(form.title, "Edited title");
    form.save.click();
    form.save.click();
    form.cancel.click();
    form.dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    await tick();

    expect(form.onSave).toHaveBeenCalledOnce();
    expect(form.onCancel).not.toHaveBeenCalled();
    expect(form.title.matches(":disabled")).toBe(true);
    expect(form.dialog.querySelector("form")?.getAttribute("aria-busy")).toBe(
      "true",
    );
    reject({ message: "file_error" });
    await vi.waitFor(() => expect(document.activeElement).toBe(form.save));

    expect(form.dialog.querySelector("[role=alert]")?.textContent).toBe(
      displayError("file_error", "en"),
    );
    expect(form.title.value).toBe("Edited title");
    form.save.click();
    expect(form.onSave).toHaveBeenCalledTimes(2);
  });
});
