<script lang="ts">
  import ConfirmAction from "./ConfirmAction.svelte";
  import { formatNumber, regionalLocale } from "./format";
  import type { SupportedLocale } from "./i18n";
  import { COMPLETION } from "./i18n/completion";
  import { PROJECTS } from "./i18n/projects";
  import { TASKS } from "./i18n/tasks";
  import { bindCatalog } from "./i18n/ui";
  import type { ProjectSummary } from "./types";

  let {
    project,
    currentLocale,
    taskTotal,
    milestoneTotal,
    unfinished,
    pending,
    timerTitle,
    recurring,
    busy,
    onChange,
    onJump,
  }: {
    project: ProjectSummary;
    currentLocale: SupportedLocale;
    taskTotal: number;
    milestoneTotal: number;
    unfinished: number;
    pending: number;
    timerTitle?: string;
    recurring: boolean;
    busy: boolean;
    onChange: (completed: boolean) => Promise<void>;
    onJump: (target: string) => void;
  } = $props();

  let action = $state<HTMLButtonElement>();
  let confirming = $state<boolean | null>(null);
  const copy = $derived(bindCatalog(COMPLETION, currentLocale));
  const percent = $derived(
    new Intl.NumberFormat(regionalLocale(currentLocale), {
      style: "percent",
      maximumFractionDigits: 0,
    }),
  );
  const done = $derived(project.status === "completed");
  const label = $derived(copy(done ? "reopenProject" : "completeProject"));
  const blocked = $derived(
    !done && (unfinished > 0 || pending > 0 || timerTitle !== undefined),
  );

  async function confirm() {
    const completed = confirming;
    confirming = null;
    if (busy || blocked || completed === null || completed === done) return;
    await onChange(completed);
    if (action?.isConnected) action.focus({ preventScroll: true });
  }
</script>

{#snippet meter(name: string, total: number, remaining: number)}
  {@const finished = total - remaining}
  {@const fraction = finished / total}
  <label>
    <strong>{name}</strong>
    <span>
      <bdi dir="ltr"
        >{formatNumber(finished, currentLocale)} / {formatNumber(
          total,
          currentLocale,
        )}</bdi
      >
      {#if remaining === 0 || fraction < 0.995}
        · <bdi>{percent.format(fraction)}</bdi>
      {/if}
    </span>
    <progress value={finished} max={total}></progress>
  </label>
{/snippet}

{#if done || project.status === "active" || project.status === "on_hold"}
  <section class="progress" aria-label={copy("projectProgress")}>
    <div class="summary">
      {#if taskTotal}
        {@render meter(
          bindCatalog(TASKS, currentLocale)("tasks"),
          taskTotal,
          unfinished,
        )}
      {/if}
      {#if milestoneTotal}
        {@render meter(
          bindCatalog(PROJECTS, currentLocale)("milestones"),
          milestoneTotal,
          pending,
        )}
      {/if}
      {#if !taskTotal && !milestoneTotal}
        <strong>{copy("projectProgress")}</strong>
      {/if}
      <button
        bind:this={action}
        disabled={busy || blocked}
        aria-describedby="completion-details"
        onclick={() => (confirming = !done)}>{label}</button
      >
    </div>
    <div id="completion-details">
      {#if done}
        <p>{copy("reopenHint")}</p>
      {:else if blocked}
        <div class="row-actions">
          {#if unfinished}
            <button
              class="secondary-button"
              onclick={() => onJump("task-board")}
            >
              {copy("tasksRemaining")} · {formatNumber(
                unfinished,
                currentLocale,
              )}
            </button>
          {/if}
          {#if pending}
            <button
              class="secondary-button"
              onclick={() => onJump("project-milestones")}
            >
              {copy("milestonesRemaining")} · {formatNumber(
                pending,
                currentLocale,
              )}
            </button>
          {/if}
          {#if timerTitle !== undefined}
            <button
              class="secondary-button"
              onclick={() => onJump("task-timer")}
            >
              {bindCatalog(TASKS, currentLocale)("timer")} ·
              <bdi>{timerTitle}</bdi>
            </button>
          {/if}
        </div>
        {#if timerTitle !== undefined}<p>{copy("timerBlock")}</p>{/if}
      {/if}
      {#if recurring}<p>{copy("pauseRules")}</p>{/if}
    </div>
  </section>
  {#if confirming !== null}
    <ConfirmAction
      title={label}
      description={copy(confirming ? "completePrompt" : "reopenPrompt")}
      target={project.name}
      warning={recurring ? copy("pauseRules") : undefined}
      trigger={action}
      cancelLabel={copy("cancel")}
      confirmLabel={label}
      onCancel={() => (confirming = null)}
      onConfirm={confirm}
    />
  {/if}
{/if}

<style>
  .progress {
    min-width: 0;
    overflow-wrap: anywhere;
    border-block: 1px solid var(--surface-border);
    padding-block: 0.9rem;
  }

  .summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  label {
    display: grid;
    grid-template-columns: auto auto;
    align-items: baseline;
    gap: 0.25rem 0.65rem;
    min-width: 0;
  }

  label span {
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  progress {
    grid-column: 1 / -1;
    width: 100%;
    max-width: 100%;
    height: 0.6rem;
    accent-color: var(--accent);
  }

  .row-actions,
  p {
    margin: 0.65rem 0 0;
  }

  .secondary-button {
    font-size: 0.9rem;
    padding: 0.4rem 0.7rem;
  }

  p {
    color: var(--text-muted);
  }
</style>
