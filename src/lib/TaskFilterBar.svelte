<script lang="ts">
  import { tick } from "svelte";
  import { formatNumber } from "./format";
  import type { SupportedLocale } from "./i18n";
  import { COMPLETION } from "./i18n/completion";
  import { FILTERS } from "./i18n/filters";
  import { TASKS } from "./i18n/tasks";
  import { bindCatalog } from "./i18n/ui";
  import type { TeamMemberSummary } from "./types";

  export let currentLocale: SupportedLocale;
  export let statusOptions: { value: string; label: string }[];
  export let teamMembers: TeamMemberSummary[];
  export let query: string;
  export let status: string;
  export let assignee: string;
  export let activeQuery: string;
  export let searchCount: number;
  export let matchingCount: number;
  export let total: number;
  export let busy: boolean;
  export let failed: boolean;
  export let onSearch: () => void;
  export let onClearSearch: () => void;
  export let onReset: () => void;

  let searchField: HTMLInputElement;
  let statusField: HTMLSelectElement;
  let assigneeField: HTMLSelectElement;
  $: task = bindCatalog(TASKS, currentLocale);
  $: copy = bindCatalog(FILTERS, currentLocale);
  $: unfinished = bindCatalog(COMPLETION, currentLocale)("tasksRemaining");
  $: statusName =
    status === "unfinished"
      ? unfinished
      : statusOptions.find((option) => option.value === status)?.label;
  $: assigneeName =
    assignee === "unassigned"
      ? task("unassigned")
      : teamMembers.find((member) => member.id === assignee)?.name;
  $: hasFilters = !!activeQuery || status !== "all" || assignee !== "all";

  $: chips = [
    { field: "query", label: task("searchTasks"), value: activeQuery },
    { field: "status", label: task("statusFilter"), value: statusName },
    { field: "assignee", label: task("assigneeFilter"), value: assigneeName },
  ] as const;

  async function removeFilter(which: "query" | "status" | "assignee" | "all") {
    if (which === "all") onReset();
    else if (which === "query") onClearSearch();
    else if (which === "status") status = "all";
    else assignee = "all";
    await tick();
    const control =
      which === "status"
        ? statusField
        : which === "assignee"
          ? assigneeField
          : searchField;
    control.focus({ preventScroll: true });
  }
</script>

<div class="task-filters">
  <form class="filter-form" on:submit|preventDefault={onSearch}>
    <label>
      {task("searchTasks")}
      <input
        bind:this={searchField}
        bind:value={query}
        dir="auto"
        placeholder={task("searchExample")}
        on:input={(event) => {
          if (!event.currentTarget.value) onClearSearch();
        }}
        on:keydown={(event) => {
          if (event.key === "Escape" && !event.isComposing) onClearSearch();
        }}
      />
    </label>
    <button type="submit" disabled={busy || !query.trim()}
      >{task("search")}</button
    >
    <label>
      {task("statusFilter")}
      <select bind:this={statusField} bind:value={status}>
        <option value="all">{task("allStatuses")}</option>
        <option value="unfinished">{unfinished}</option>
        {#each statusOptions as option (option.value)}
          <option value={option.value}>{option.label}</option>
        {/each}
      </select>
    </label>
    <label>
      {task("assigneeFilter")}
      <select bind:this={assigneeField} bind:value={assignee}>
        <option value="all">{task("anyone")}</option>
        <option value="unassigned">{task("unassigned")}</option>
        {#each teamMembers as member (member.id)}
          <option value={member.id} dir="auto">{member.name}</option>
        {/each}
      </select>
    </label>
    <button
      class="secondary-button"
      type="button"
      disabled={!hasFilters && !query && !failed}
      on:click={() => removeFilter("all")}>{copy("resetAll")}</button
    >
  </form>

  {#if failed}<p class="field-error" role="alert">
      {copy("searchFailed")}
    </p>{/if}
  <div class="filter-summary">
    <div class="counts" role="status" aria-atomic="true">
      {#if activeQuery}
        <span
          >{copy("searchMatches")}
          <strong>{formatNumber(searchCount, currentLocale)}</strong></span
        >
      {/if}
      <span>
        {copy("matchingTasks")}
        <strong
          ><bdi dir="ltr"
            >{formatNumber(matchingCount, currentLocale)} / {formatNumber(
              total,
              currentLocale,
            )}</bdi
          ></strong
        >
      </span>
    </div>
    {#each chips as filter (filter.field)}
      {#if filter.value}
        <button
          type="button"
          class="secondary-button"
          aria-label={copy("remove", {
            filter: filter.label + " · " + filter.value,
          })}
          on:click={() => removeFilter(filter.field)}
        >
          <bdi>{filter.value}</bdi><span aria-hidden="true">×</span>
        </button>
      {/if}
    {/each}
  </div>
</div>

<style>
  .task-filters {
    container-type: inline-size;
    display: grid;
    gap: 0.75rem;
    min-width: 0;
  }
  .filter-form {
    display: grid;
    grid-template-columns: minmax(0, 1.6fr) auto repeat(2, minmax(0, 1fr)) auto;
    align-items: end;
    gap: 0.65rem;
  }
  .filter-form label,
  .filter-form select,
  .filter-form input {
    min-width: 0;
  }
  .filter-summary,
  .counts {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    color: var(--text-muted);
    font-size: 0.925rem;
  }
  .filter-summary strong {
    color: var(--accent);
    margin-inline-start: 0.25rem;
  }
  .filter-summary button {
    min-height: 2rem;
    padding: 0.32rem 0.6rem;
    font-weight: 500;
  }
  .filter-summary bdi {
    overflow-wrap: anywhere;
  }
  .filter-summary button span {
    font-size: 1.12rem;
  }
  @container (max-width: 47rem) {
    .filter-form {
      grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
    }
    .filter-form label:first-child {
      grid-column: span 2;
    }
  }
  @container (max-width: 31rem) {
    .filter-form {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .filter-form label:first-child {
      grid-column: auto;
    }
    .filter-form label:not(:first-child) {
      grid-column: 1 / -1;
    }
    .filter-form button:last-child {
      grid-column: 1 / -1;
    }
  }
</style>
