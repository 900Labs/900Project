<script lang="ts">
  import { createEventDispatcher } from "svelte";

  import { formatDateTime } from "./format";
  import { translate } from "./i18n";
  import type { SupportedLocale } from "./i18n";
  import {
    updaterCanCheck,
    updaterDisabledReasonKey,
    updaterPublishedAtTimestamp,
    type UpdaterPhase,
  } from "./updater";
  import type {
    AvailableUpdateSummary,
    UpdaterStatusSummary,
  } from "./types";

  export let currentLocale: SupportedLocale;
  export let loading = false;
  export let updaterStatusSummary: UpdaterStatusSummary | null = null;
  export let availableUpdate: AvailableUpdateSummary | null = null;
  export let updaterPhase: UpdaterPhase = "idle";
  export let updaterChecked = false;

  const dispatch = createEventDispatcher<{
    check: void;
    install: void;
    restart: void;
  }>();

  $: canCheck = updaterCanCheck(updaterStatusSummary);
  $: disabledReasonKey = updaterDisabledReasonKey(
    updaterStatusSummary?.disabled_reason,
  );
  $: publishedAt = formatDateTime(
    updaterPublishedAtTimestamp(availableUpdate), currentLocale,
  );
</script>

<article class="panel">
  <p class="eyebrow">{translate(currentLocale, "updater.title")}</p>
  <div class="detail-grid">
    <div>
      <span>{translate(currentLocale, "updater.currentVersion")}</span>
      <strong><bdi>{updaterStatusSummary?.current_version ?? translate(currentLocale, "common.loading")}</bdi></strong>
    </div>
    <div>
      <span>{translate(currentLocale, "updater.platform")}</span>
      <strong><bdi>{updaterStatusSummary?.platform ?? translate(currentLocale, "common.loading")}</bdi></strong>
    </div>
  </div>
  <p class="panel-note">{translate(currentLocale, "updater.note")}</p>
  {#if disabledReasonKey}
    <p class="panel-note warning-note">{translate(currentLocale, disabledReasonKey)}</p>
  {/if}

  {#if availableUpdate}
    <div class="detail-grid">
      <div>
        <span>{translate(currentLocale, "updater.availableVersion")}</span>
        <strong><bdi dir="ltr">{availableUpdate.version}</bdi></strong>
      </div>
      <div>
        <span>{translate(currentLocale, "updater.publishedAt")}</span>
        <strong>{publishedAt}</strong>
      </div>
    </div>
    {#if availableUpdate.notes}
      <label>
        {translate(currentLocale, "updater.notes")}
        <textarea readonly dir="auto">{availableUpdate.notes}</textarea>
      </label>
    {/if}
  {:else if updaterChecked && canCheck && updaterPhase !== "installed"}
    <p class="panel-note">{translate(currentLocale, "updater.noUpdate")}</p>
  {/if}

  {#if updaterPhase === "checking" || updaterPhase === "installing"}
    <p class="panel-note">{translate(currentLocale, "common.loading")}</p>
  {:else if updaterPhase === "install_ready" && availableUpdate}
    <p class="panel-note">{translate(currentLocale, "updater.ready")}</p>
  {:else if updaterPhase === "installed"}
    <p class="panel-note">{translate(currentLocale, "updater.installed")}</p>
  {/if}

  <div class="row-actions">
    <button
      class="secondary-button"
      disabled={loading || !canCheck}
      on:click={() => dispatch("check")}
    >
      {translate(currentLocale, "updater.check")}
    </button>
    <button
      disabled={loading || updaterPhase !== "install_ready" || !availableUpdate}
      on:click={() => dispatch("install")}
    >
      {translate(currentLocale, "updater.install")}
    </button>
    <button
      class="secondary-button"
      disabled={loading || updaterPhase !== "installed"}
      on:click={() => dispatch("restart")}
    >
      {translate(currentLocale, "updater.restart")}
    </button>
  </div>
</article>
