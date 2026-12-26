<script lang="ts">
  import { version } from "../../package.json";
  import { translate } from "./i18n";
  import type { SupportedLocale } from "./i18n";
  import type { AppLockStatus, WorkspaceStatus } from "./types";

  export let status: WorkspaceStatus | null = null;
  export let appLockStatus: AppLockStatus = { enabled: false, locked: false };
  export let currentLocale: SupportedLocale = "en";

</script>

<section class="hero">
  <div>
    <p class="eyebrow">v{version}</p>
    <h2>{translate(currentLocale, "overview.workspace")}</h2>
  </div>
  <div
    class:locked={appLockStatus.locked}
    class:open={status?.is_open && !appLockStatus.locked}
    class="status-pill"
  >
    {#if appLockStatus.locked}
      {translate(currentLocale, "common.locked")}
    {:else}
      {status?.is_open ? translate(currentLocale, "status.open") : translate(currentLocale, "status.closed")}
    {/if}
  </div>
</section>
