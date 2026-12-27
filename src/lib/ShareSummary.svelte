<script lang="ts">
  import { localeDirection, translate } from "./i18n";
  import { displayError } from "./i18n/native-errors";
  import { REPORTS } from "./i18n/reports";
  import { SHARING } from "./i18n/sharing";
  import type { SupportedLocale } from "./i18n/types";
  import { bindCatalog } from "./i18n/ui";

  export let locale: SupportedLocale;
  export let projectId: string;
  export let preview: string | Promise<string>;
  export let disabled = false;

  type CopyFeedback = {
    context: {
      projectId: string;
      locale: SupportedLocale;
      preview: typeof preview;
    };
    phase: "pending" | "copied" | "failed";
  };

  let feedback: CopyFeedback | null = null;
  $: context = { projectId, locale, preview };
  $: phase = feedback?.context === context ? feedback.phase : null;
  $: copy = bindCatalog(SHARING, locale);
  $: reportText = bindCatalog(REPORTS, locale);

  async function copySummary(text: string) {
    if (
      disabled ||
      !text.trim() ||
      (feedback?.context === context && feedback.phase === "pending")
    ) {
      return;
    }
    const request = { context, phase: "pending" } as const;
    feedback = request;
    try {
      await navigator.clipboard.writeText(text);
      if (feedback === request)
        feedback = { context: request.context, phase: "copied" };
    } catch {
      if (feedback === request)
        feedback = { context: request.context, phase: "failed" };
    }
  }
</script>

{#await preview}
  <label>
    {reportText("sharePreview")}
    <textarea readonly placeholder={translate(locale, "common.loading")}
    ></textarea>
  </label>
{:then text}
  <label>
    {reportText("sharePreview")}
    <textarea readonly dir={localeDirection(locale)} value={text}></textarea>
  </label>
  <button
    type="button"
    class="secondary-button"
    disabled={disabled || !text.trim()}
    aria-disabled={phase === "pending"}
    on:click={() => copySummary(text)}
  >
    {copy("copySummary")}
  </button>
{:catch cause}
  <label>
    {reportText("sharePreview")}
    <textarea readonly disabled></textarea>
  </label>
  <p role="alert">{displayError(cause, locale)}</p>
{/await}
<p class={phase === "copied" ? "panel-note" : "visually-hidden"} role="status">
  {#if phase === "copied"}{copy("summaryCopied")}{/if}
</p>
{#if phase === "failed"}
  <p role="alert">{copy("summaryCopyFailed")}</p>
{/if}
