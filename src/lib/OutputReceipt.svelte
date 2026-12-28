<script lang="ts">
  import type { SupportedLocale } from "./i18n/types";
  import { REPORTS } from "./i18n/reports";
  import { bindCatalog } from "./i18n/ui";

  export let locale: SupportedLocale;
  export let feedback: {
    path: string;
    failure?: (language: SupportedLocale) => string;
  } | null;

  $: copy = bindCatalog(REPORTS, locale);
</script>

{#if feedback?.failure}
  <p role="alert">{feedback.failure(locale)}</p>
{/if}
<p
  class={feedback?.path && !feedback.failure ? "panel-note" : "visually-hidden"}
  role="status"
>
  {#if feedback?.path && !feedback.failure}
    {copy("fileSaved")} <bdi dir="ltr">{feedback.path}</bdi>
  {/if}
</p>

<style>
  p {
    overflow-wrap: anywhere;
  }
</style>
