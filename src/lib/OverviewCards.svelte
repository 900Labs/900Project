<script lang="ts">
  import { formatNumber } from "./format";
  import { translate } from "./i18n";
  import type { SupportedLocale } from "./i18n";
  import type { AppOverview, WorkspaceStatus } from "./types";

  export let status: WorkspaceStatus | null = null;
  export let overview: AppOverview | null = null;
  export let currentLocale: SupportedLocale = "en";

  function t(key: Parameters<typeof translate>[1]) {
    return translate(currentLocale, key);
  }

  function formatLocalizedNumber(value: number) {
    return formatNumber(value, currentLocale);
  }
</script>

<section class="grid overview">
  <article class="card">
    <h3>{t("overview.deviceId")}</h3>
    <p>{status?.device_id ?? t("common.loading")}</p>
  </article>
  <article class="card">
    <h3>{t("overview.workspace")}</h3>
    <p>{status?.workspace_name ?? t("overview.notOpen")}</p>
    <small>{status?.workspace_path ?? t("overview.emptyHint")}</small>
  </article>
  <article class="card">
    <h3>{t("overview.projects")}</h3>
    <p>{overview ? formatLocalizedNumber(overview.total_projects) : "0"}</p>
  </article>
  <article class="card">
    <h3>{t("overview.tasks")}</h3>
    <p>{overview ? formatLocalizedNumber(overview.total_tasks) : "0"}</p>
  </article>
</section>
