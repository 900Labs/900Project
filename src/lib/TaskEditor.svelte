<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { parseIntegerInput } from "./format";
  import { localeDirection, translate, type SupportedLocale } from "./i18n";
  import { COMPLETION } from "./i18n/completion";
  import { displayError } from "./i18n/native-errors";
  import { ENUM_LABELS, enumLabel, SHARED } from "./i18n/shared";
  import { TASKS } from "./i18n/tasks";
  import { bindCatalog } from "./i18n/ui";
  import { VALIDATION } from "./i18n/validation";
  import { getTaskStatusLabel, TASK_STATUS_ORDER } from "./task-board";
  import { dateIssue } from "./task-dates";
  import type {
    TaskSummary,
    TaskUpdateRequest,
    TeamMemberSummary,
  } from "./types";

  let {
    task,
    tasks,
    teamMembers,
    currentLocale,
    trigger,
    onSave,
    onCancel,
  }: {
    task: TaskSummary;
    tasks: TaskSummary[];
    teamMembers: TeamMemberSummary[];
    currentLocale: SupportedLocale;
    trigger: HTMLElement;
    onSave: (request: TaskUpdateRequest) => Promise<void>;
    onCancel: () => void;
  } = $props();

  type LocalMessage = (locale: SupportedLocale) => string;
  const id = $props.id();
  const original = untrack(() => task);
  const draft = $state({
    title: original.title,
    description: original.description ?? "",
    status: original.status,
    priority: original.priority,
    parentId: original.parent_id ?? "",
    assigneeId: original.assignee_id ?? "",
    start: original.start_date ?? "",
    due: original.due_date ?? "",
    estimate: original.estimated_minutes?.toString() ?? "",
  });
  // A native date input would discard malformed stored text on assignment.
  const startType = dateIssue(original.start_date ?? "", "") ? "text" : "date";
  const dueType = dateIssue("", original.due_date ?? "") ? "text" : "date";
  const statuses: readonly string[] = TASK_STATUS_ORDER;
  const priorities = Object.keys(ENUM_LABELS.priority);
  const parentOptions = $derived(eligibleParents(tasks));
  const taskText = $derived(bindCatalog(TASKS, currentLocale));
  const completionText = $derived(bindCatalog(COMPLETION, currentLocale));
  let saving = $state(false);
  let error = $state<LocalMessage>();
  let invalidField = $state<string>();
  let dialog: HTMLDialogElement;
  let titleInput: HTMLInputElement;
  let parentSelect: HTMLSelectElement;
  let assigneeSelect: HTMLSelectElement;
  let startInput: HTMLInputElement;
  let dueInput: HTMLInputElement;
  let estimateInput: HTMLInputElement;
  let saveButton: HTMLButtonElement;

  onMount(() => {
    const focused = trigger;
    dialog.showModal();
    titleInput.focus();
    return () => {
      dialog.close();
      if (focused.isConnected) focused.focus();
    };
  });

  function eligibleParents(allTasks: TaskSummary[]): TaskSummary[] {
    const projectTasks = allTasks.filter(
      (candidate) => candidate.project_id === original.project_id,
    );
    const byId = new Map(
      projectTasks.map((candidate) => [candidate.id, candidate]),
    );
    const eligible: Record<string, boolean | undefined> = Object.create(null);
    eligible[original.id] = false;

    return projectTasks.filter((candidate) => {
      const path: string[] = [];
      let cursor: TaskSummary | undefined = candidate;
      while (
        cursor &&
        eligible[cursor.id] === undefined &&
        cursor.parent_id !== null
      ) {
        path.push(cursor.id);
        // A chain that revisits any of these tasks contains a cycle.
        eligible[cursor.id] = false;
        cursor = byId.get(cursor.parent_id);
      }
      const allowed =
        !!cursor && (eligible[cursor.id] ?? cursor.parent_id === null);
      if (cursor) eligible[cursor.id] = allowed;
      for (const id of path) eligible[id] = allowed;
      return allowed;
    });
  }

  function cancel() {
    if (!saving) onCancel();
  }

  function fieldError(
    field: HTMLInputElement | HTMLSelectElement,
    message: LocalMessage,
  ) {
    invalidField = field.name;
    error = message;
    field.focus();
  }

  function inputState(field: string) {
    return field === invalidField
      ? { "aria-invalid": "true" as const, "aria-describedby": `${id}-error` }
      : {};
  }

  function clearFieldError(event: Event) {
    const field = event.target;
    if (
      !(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)
    )
      return;
    if (
      field.name === invalidField ||
      (field.name === "start_date" && invalidField === "due_date")
    ) {
      invalidField = undefined;
      error = undefined;
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    error = undefined;
    invalidField = undefined;

    if (!draft.title.trim()) {
      return fieldError(titleInput, (locale) =>
        bindCatalog(VALIDATION, locale)("taskTitleRequired"),
      );
    }
    const estimate =
      draft.estimate === "" ? null : parseIntegerInput(draft.estimate);
    if (draft.estimate !== "" && (estimate === null || estimate < 0)) {
      return fieldError(estimateInput, (locale) =>
        translate(locale, "error.invalidNonnegativeInteger"),
      );
    }
    for (const [field, value] of [
      [startInput, draft.start],
      [dueInput, draft.due],
    ] as const) {
      if (field.validity.badInput || dateIssue(value, "")) {
        return fieldError(field, (locale) =>
          displayError("invalid_date", locale),
        );
      }
    }
    const dates = dateIssue(draft.start, draft.due);
    if (dates)
      return fieldError(dueInput, (locale) => displayError(dates, locale));
    if (
      draft.parentId &&
      !parentOptions.some(({ id }) => id === draft.parentId)
    ) {
      return fieldError(parentSelect, (locale) =>
        displayError("invalid_input", locale),
      );
    }
    if (
      draft.assigneeId &&
      draft.assigneeId !== original.assignee_id &&
      !teamMembers.some(({ id }) => id === draft.assigneeId)
    ) {
      return fieldError(assigneeSelect, (locale) =>
        displayError("invalid_input", locale),
      );
    }

    saving = true;
    try {
      await onSave({
        id: original.id,
        project_id: original.project_id,
        position: original.position,
        title: draft.title,
        description:
          draft.description === (original.description ?? "")
            ? original.description
            : draft.description || null,
        status: draft.status,
        priority: draft.priority,
        parent_id: draft.parentId || null,
        assignee_id: draft.assigneeId || null,
        start_date: draft.start || null,
        due_date: draft.due || null,
        estimated_minutes: estimate,
      });
    } catch (cause) {
      error = (locale) => displayError(cause, locale);
    } finally {
      saving = false;
    }
    if (error) {
      await tick();
      saveButton.focus();
    }
  }
</script>

<dialog
  bind:this={dialog}
  dir={localeDirection(currentLocale)}
  lang={currentLocale}
  aria-modal="true"
  aria-labelledby={`${id}-heading`}
  oncancel={(event) => {
    event.preventDefault();
    cancel();
  }}
>
  <h2 id={`${id}-heading`}>{completionText("editTask")}</h2>
  <form
    onsubmit={submit}
    oninput={clearFieldError}
    onchange={clearFieldError}
    novalidate
    aria-busy={saving}
  >
    <fieldset disabled={saving} class="fields">
      <label class="wide">
        {taskText("title")}
        <input
          bind:this={titleInput}
          bind:value={draft.title}
          name="title"
          {...inputState("title")}
          required
          dir="auto"
        />
      </label>
      <label class="wide">
        {taskText("description")}
        <textarea bind:value={draft.description} dir="auto" rows="2"></textarea>
      </label>
      <label>
        {taskText("status")}
        <select bind:value={draft.status}>
          {#if !statuses.includes(original.status)}
            <option value={original.status}
              >{getTaskStatusLabel(original.status, currentLocale)}</option
            >
          {/if}
          {#each statuses as status (status)}
            <option value={status}
              >{getTaskStatusLabel(status, currentLocale)}</option
            >
          {/each}
        </select>
      </label>
      <label>
        {taskText("priority")}
        <select bind:value={draft.priority}>
          {#if !priorities.includes(original.priority)}
            <option value={original.priority}>{original.priority}</option>
          {/if}
          {#each priorities as priority (priority)}
            <option value={priority}
              >{enumLabel(currentLocale, "priority", priority)}</option
            >
          {/each}
        </select>
      </label>
      <label>
        {taskText("startDate")}
        <input
          bind:this={startInput}
          bind:value={draft.start}
          name="start_date"
          {...inputState("start_date")}
          type={startType}
          dir="ltr"
        />
      </label>
      <label>
        {taskText("dueDate")}
        <input
          bind:this={dueInput}
          bind:value={draft.due}
          name="due_date"
          {...inputState("due_date")}
          type={dueType}
          dir="ltr"
        />
      </label>
      <label>
        {taskText("parentTask")}
        <select
          bind:this={parentSelect}
          bind:value={draft.parentId}
          name="parent_id"
          {...inputState("parent_id")}
        >
          <option value="">{taskText("none")}</option>
          {#if draft.parentId && !parentOptions.some(({ id }) => id === draft.parentId)}
            <option value={draft.parentId} disabled
              >{bindCatalog(SHARED, currentLocale)("unknown")}</option
            >
          {/if}
          {#each parentOptions as parent (parent.id)}
            <option value={parent.id} dir="auto">{parent.title}</option>
          {/each}
        </select>
      </label>
      <label>
        {taskText("assignee")}
        <select
          bind:this={assigneeSelect}
          bind:value={draft.assigneeId}
          name="assignee_id"
          {...inputState("assignee_id")}
        >
          <option value="">{taskText("unassigned")}</option>
          {#if draft.assigneeId && !teamMembers.some(({ id }) => id === draft.assigneeId)}
            <option value={draft.assigneeId} disabled
              >{taskText("unknownAssignee")}</option
            >
          {/if}
          {#each teamMembers as member (member.id)}
            <option value={member.id} dir="auto">{member.name}</option>
          {/each}
        </select>
      </label>
      <label>
        {taskText("estimatedMinutes")}
        <input
          bind:this={estimateInput}
          bind:value={draft.estimate}
          name="estimated_minutes"
          {...inputState("estimated_minutes")}
          inputmode="numeric"
        />
      </label>
    </fieldset>
    {#if error}<p id={`${id}-error`} class="field-error" role="alert">
        {error(currentLocale)}
      </p>{/if}
    <div class="actions">
      <button
        class="secondary-button"
        type="button"
        disabled={saving}
        onclick={cancel}>{completionText("cancel")}</button
      >
      <button bind:this={saveButton} type="submit" disabled={saving}
        >{completionText("saveTask")}</button
      >
    </div>
  </form>
</dialog>

<style>
  dialog {
    box-sizing: border-box;
    width: min(37rem, calc(100% - 2rem));
    max-height: calc(100vh - 2rem);
    padding: clamp(1rem, 3vw, 1.5rem);
    border: 1px solid var(--surface-border);
    border-radius: var(--surface-radius);
    background: #10212a;
    color: #e9f2f4;
    overflow: auto;
    overflow-wrap: anywhere;
  }

  dialog::backdrop {
    background: rgba(3, 10, 14, 0.72);
  }

  h2 {
    margin: 0 0 0.75rem;
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem 1rem;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .wide {
    grid-column: 1 / -1;
  }

  textarea {
    min-height: 4.5rem;
  }

  label {
    min-width: 0;
    align-content: start;
  }

  input,
  select,
  textarea {
    min-width: 0;
    margin-block-start: 0;
  }

  [aria-invalid="true"] {
    border-color: #fc9b90;
  }

  .field-error {
    margin-block: 0.75rem 0;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin-block-start: 1rem;
  }

  @media (max-width: 30rem) {
    .fields {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
