<script lang="ts">
  import { formatNumber } from "./format";
  import { translate } from "./i18n";
  import type { SupportedLocale } from "./i18n";
  import type { AppOverview, WorkspaceStatus } from "./types";

  export let status: WorkspaceStatus | null = null;
  export let overview: AppOverview | null = null;
  export let currentLocale: SupportedLocale = "en";

</script>

<section class="grid overview">
  <article class="card">
    <h3>{translate(currentLocale, "overview.deviceId")}</h3>
    <p><bdi>{status?.device_id ?? translate(currentLocale, "common.loading")}</bdi></p>
  </article>
  <article class="card">
    <h3>{translate(currentLocale, "overview.workspace")}</h3>
    <p><bdi>{status?.workspace_name ?? translate(currentLocale, "overview.notOpen")}</bdi></p>
    <small>{#if status?.workspace_path}<bdi dir="ltr">{status.workspace_path}</bdi>{:else}{translate(currentLocale, "overview.emptyHint")}{/if}</small>
  </article>
  <article class="card">
    <h3>{translate(currentLocale, "overview.projects")}</h3>
    <p>{formatNumber(overview?.total_projects ?? 0, currentLocale)}</p>
  </article>
  <article class="card">
    <h3>{translate(currentLocale, "overview.tasks")}</h3>
    <p>{formatNumber(status?.task_count ?? overview?.total_tasks ?? 0, currentLocale)}</p>
  </article>
</section>
