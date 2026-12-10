<script lang="ts">
  import { version } from "../../package.json";
  import { translate } from "./i18n";
  import type { SupportedLocale } from "./i18n";
  import type { AppLockStatus, WorkspaceStatus } from "./types";

  export let status: WorkspaceStatus | null = null;
  export let appLockStatus: AppLockStatus = { enabled: false, locked: false };
  export let currentLocale: SupportedLocale = "en";

  function t(key: Parameters<typeof translate>[1]) {
    return translate(currentLocale, key);
  }
</script>

<section class="hero">
  <div>
    <p class="eyebrow">v{version}</p>
    <h2>{t("overview.workspace")}</h2>
  </div>
  <div
    class:locked={appLockStatus.locked}
    class:open={status?.is_open && !appLockStatus.locked}
    class="status-pill"
  >
    {#if appLockStatus.locked}
      {t("common.locked")}
    {:else}
      {status?.is_open ? t("status.open") : t("status.closed")}
    {/if}
  </div>
</section>
