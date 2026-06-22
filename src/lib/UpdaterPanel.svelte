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

  function t(key: Parameters<typeof translate>[1]) {
    return translate(currentLocale, key);
  }

  function formatLocalizedDateTime(value: number | null) {
    return formatDateTime(value, currentLocale);
  }

  $: canCheck = updaterCanCheck(updaterStatusSummary);
  $: disabledReasonKey = updaterDisabledReasonKey(
    updaterStatusSummary?.disabled_reason,
  );
  $: publishedAt = formatLocalizedDateTime(
    updaterPublishedAtTimestamp(availableUpdate),
  );
</script>

<article class="panel">
  <p class="eyebrow">{t("updater.title")}</p>
  <div class="detail-grid">
    <div>
      <span>{t("updater.currentVersion")}</span>
      <strong>{updaterStatusSummary?.current_version ?? t("common.loading")}</strong>
    </div>
    <div>
      <span>{t("updater.platform")}</span>
      <strong>{updaterStatusSummary?.platform ?? t("common.loading")}</strong>
    </div>
  </div>
  <p class="panel-note">{t("updater.note")}</p>
  {#if disabledReasonKey}
    <p class="panel-note warning-note">{t(disabledReasonKey)}</p>
  {/if}

  {#if availableUpdate}
    <div class="detail-grid">
      <div>
        <span>{t("updater.availableVersion")}</span>
        <strong>{availableUpdate.version}</strong>
      </div>
      <div>
        <span>{t("updater.publishedAt")}</span>
        <strong>{publishedAt}</strong>
      </div>
    </div>
    {#if availableUpdate.notes}
      <label>
        {t("updater.notes")}
        <textarea readonly>{availableUpdate.notes}</textarea>
      </label>
    {/if}
  {:else if updaterChecked && canCheck && updaterPhase !== "installed"}
    <p class="panel-note">{t("updater.noUpdate")}</p>
  {/if}

  {#if updaterPhase === "checking" || updaterPhase === "installing"}
    <p class="panel-note">{t("common.loading")}</p>
  {:else if updaterPhase === "install_ready" && availableUpdate}
    <p class="panel-note">{t("updater.ready")}</p>
  {:else if updaterPhase === "installed"}
    <p class="panel-note">{t("updater.installed")}</p>
  {/if}

  <div class="row-actions">
    <button
      class="secondary-button"
      disabled={loading || !canCheck}
      on:click={() => dispatch("check")}
    >
      {t("updater.check")}
    </button>
    <button
      disabled={loading || updaterPhase !== "install_ready" || !availableUpdate}
      on:click={() => dispatch("install")}
    >
      {t("updater.install")}
    </button>
    <button
      class="secondary-button"
      disabled={loading || updaterPhase !== "installed"}
      on:click={() => dispatch("restart")}
    >
      {t("updater.restart")}
    </button>
  </div>
</article>
