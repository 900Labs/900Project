<script lang="ts">
  import { tick } from "svelte";
  import { restoreBackup, verifyBackup } from "./api";
  import {
    pickOpenPath,
    pickSavePath,
    dialogFilters,
  } from "./file-dialog";
  import { formatNumber, regionalLocale } from "./format";
  import type { SupportedLocale } from "./i18n";
  import {
    RECOVERY_COPY,
    recoveryErrorKey,
    type RecoveryErrorKey,
  } from "./i18n/recovery";
  import type { BackupRecoveryRequest, BackupVerification } from "./types";

  export let currentLocale: SupportedLocale;
  export let loading: boolean;
  export let onBusy: (value: boolean) => void;
  export let confirmOpen: () => Promise<boolean>;
  export let onOpen: (
    path: string,
    encrypted: boolean,
    passphrase: string | null,
  ) => Promise<void>;

  let expanded = false;
  let pending: "browse" | "verify" | "restore" | "open" | null = null;
  let error: RecoveryErrorKey | "errorOpen" | null = null;
  let sourcePath = "";
  let outputPath = "";
  let encrypted = false;
  let passphrase = "";
  let pin = "";
  let verification: BackupVerification | null = null;
  let restored: BackupVerification | null = null;
  let sourceInput: HTMLInputElement;
  let resultHeading: HTMLHeadingElement;
  let expandButton: HTMLButtonElement;

  $: copy = RECOVERY_COPY[currentLocale];
  $: busy = loading || pending !== null;
  $: ready =
    !!sourcePath.trim() &&
    (!encrypted || passphrase.length > 0) &&
    (!verification || !!outputPath.trim());

  function clearCredentials() {
    passphrase = "";
    pin = "";
  }

  function reset() {
    sourcePath = "";
    outputPath = "";
    encrypted = false;
    clearCredentials();
    verification = null;
    restored = null;
    error = null;
  }

  async function focusSource() {
    await tick();
    sourceInput?.focus();
  }

  export async function showBackup(path: string, isEncrypted: boolean) {
    if (busy) return;
    reset();
    sourcePath = path;
    encrypted = isEncrypted;
    expanded = true;
    await focusSource();
  }

  async function toggle() {
    if (busy) return;
    if (expanded) {
      reset();
      expanded = false;
      await tick();
      expandButton?.focus();
      return;
    }
    expanded = true;
    await focusSource();
  }

  function changeSource() {
    clearCredentials();
    error = null;
  }

  async function browsePath(destination: boolean) {
    if (busy) return;
    error = null;
    pending = "browse";
    onBusy(true);
    try {
      const path = destination
        ? await pickSavePath({
            title: copy.browseDestination,
            defaultPath: outputPath || "900project-restored.sqlite",
            filters: dialogFilters("workspace", currentLocale),
          })
        : await pickOpenPath({
            title: copy.browseSource,
            defaultPath: sourcePath || undefined,
            filters: dialogFilters("workspace", currentLocale),
          });

      if (!path) {
        clearCredentials();
      } else if (destination) {
        outputPath = path;
      } else if (path !== sourcePath) {
        sourcePath = path;
        changeSource();
      }
    } catch (cause) {
      clearCredentials();
      error = recoveryErrorKey(cause);
    } finally {
      pending = null;
      onBusy(false);
    }
  }

  function backupRequest(): BackupRecoveryRequest {
    return {
      backup_path: sourcePath,
      encrypted,
      passphrase: encrypted ? passphrase : null,
      pin: pin.trim() || null,
    };
  }

  async function submitRecovery() {
    if (busy || !ready) return;
    error = null;
    const request = backupRequest();
    const confirmed = verification;
    if (confirmed && outputPath === sourcePath) {
      error = "recovery_destination";
      clearCredentials();
      return;
    }

    let focusResult = false;
    pending = confirmed ? "restore" : "verify";
    onBusy(true);
    try {
      if (confirmed) {
        restored = await restoreBackup({
          ...request,
          output_path: outputPath,
          fingerprint: confirmed.fingerprint,
        });
        clearCredentials();
      } else {
        verification = await verifyBackup(request);
      }
      focusResult = true;
    } catch (cause) {
      error = recoveryErrorKey(cause);
      clearCredentials();
      if (
        error === "recovery_changed" ||
        error === "recovery_source" ||
        error === "recovery_attachments" ||
        error === "recovery_database"
      ) {
        verification = null;
        outputPath = "";
      }
    } finally {
      pending = null;
      onBusy(false);
    }

    if (focusResult) {
      await tick();
      resultHeading?.focus();
    }
  }

  async function openRestored() {
    if (busy || !restored || (restored.encrypted && !passphrase)) return;
    if (!(await confirmOpen())) return;
    const workspacePassphrase = restored.encrypted ? passphrase : null;
    clearCredentials();
    pending = "open";
    error = null;
    try {
      await onOpen(outputPath, restored.encrypted, workspacePassphrase);
    } catch {
      error = "errorOpen";
    } finally {
      pending = null;
    }
  }
</script>

<section class="recovery" class:expanded>
  <button
    class="recovery-toggle"
    type="button"
    aria-expanded={expanded}
    aria-controls="backup-recovery-content"
    disabled={busy}
    bind:this={expandButton}
    on:click={toggle}
  >
    <span>{expanded ? copy.close : copy.title}</span>
    <span class="disclosure-mark" aria-hidden="true"></span>
  </button>

  <div id="backup-recovery-content" hidden={!expanded}>
    {#if expanded}
      {#if restored}
        <section class="recovery-result">
          <h2 tabindex="-1" bind:this={resultHeading}>{copy.restored}</h2>
          <dl class="restored-location">
            <dt>{copy.restoredPath}</dt>
            <dd dir="ltr">{outputPath}</dd>
          </dl>
        </section>
        <form class="recovery-form" on:submit|preventDefault={openRestored}>
          {#if restored.encrypted}
            <label>
              {copy.openPassphrase}
              <input
                type="password"
                autocomplete="off"
                spellcheck="false"
                aria-describedby="backup-recovery-open-hint"
                bind:value={passphrase}
                disabled={busy}
              />
            </label>
            <p id="backup-recovery-open-hint">{copy.openPassphraseHint}</p>
          {/if}
          <p>{copy.openPinHint}</p>
          {#if error}<p class="recovery-error" role="alert">
              {copy[error]}
            </p>{/if}
          {#if pending === "open"}<p role="status">{copy.opening}</p>{/if}
          <button
            type="submit"
            disabled={busy || (restored.encrypted && !passphrase)}
          >
            {copy.open}
          </button>
        </form>
      {:else}
        {#if verification}
          <section class="recovery-result">
            <h2 tabindex="-1" bind:this={resultHeading}>{copy.verified}</h2>
            <p class="encryption-status">
              {verification.encrypted ? copy.encrypted : copy.unencrypted}
            </p>
            <dl class="recovery-totals">
              <div>
                <dt>{copy.projects}</dt>
                <dd>
                  {formatNumber(verification.project_count, currentLocale)}
                </dd>
              </div>
              <div>
                <dt>{copy.tasks}</dt>
                <dd>{formatNumber(verification.task_count, currentLocale)}</dd>
              </div>
              <div>
                <dt>{copy.attachments}</dt>
                <dd>
                  {formatNumber(verification.attachment_count, currentLocale)}
                </dd>
              </div>
              <div>
                <dt>{copy.attachmentSize}</dt>
                <dd>
                  {new Intl.NumberFormat(regionalLocale(currentLocale), {
                    style: "unit",
                    unit: "byte",
                  }).format(verification.attachment_bytes)}
                </dd>
              </div>
            </dl>
          </section>
        {/if}

        <form class="recovery-form" on:submit|preventDefault={submitRecovery}>
          {#if verification}
            <h2>{copy.destinationHeading}</h2>
            <p>{copy.destinationHint}</p>
            <div class="recovery-picker">
              <label>
                {copy.destinationPath}
                <input
                  dir="ltr"
                  autocomplete="off"
                  spellcheck="false"
                  bind:value={outputPath}
                  disabled={busy}
                  on:input={() => (error = null)}
                />
              </label>
              <button
                class="secondary-button"
                type="button"
                disabled={busy}
                on:click={() => browsePath(true)}
              >
                {copy.browseDestination}
              </button>
            </div>
          {:else}
            <h2>{copy.checkHeading}</h2>
            <p>{copy.sourceHint}</p>
            <div class="recovery-picker">
              <label>
                {copy.sourcePath}
                <input
                  dir="ltr"
                  autocomplete="off"
                  spellcheck="false"
                  bind:this={sourceInput}
                  bind:value={sourcePath}
                  disabled={busy}
                  on:input={changeSource}
                />
              </label>
              <button
                class="secondary-button"
                type="button"
                disabled={busy}
                on:click={() => browsePath(false)}
              >
                {copy.browseSource}
              </button>
            </div>
            <label class="checkbox">
              <input
                type="checkbox"
                bind:checked={encrypted}
                disabled={busy}
                on:change={changeSource}
              />
              {copy.encrypted}
            </label>
          {/if}

          {#if encrypted}
            <label>
              {copy.passphrase}
              <input
                type="password"
                autocomplete="off"
                spellcheck="false"
                bind:value={passphrase}
                disabled={busy}
              />
            </label>
          {/if}
          <label>
            {copy.pin}
            <input
              type="password"
              autocomplete="off"
              spellcheck="false"
              aria-describedby="backup-recovery-pin-hint"
              bind:value={pin}
              disabled={busy}
            />
          </label>
          <p id="backup-recovery-pin-hint">{copy.pinHint}</p>
          {#if error}<p class="recovery-error" role="alert">
              {copy[error]}
            </p>{/if}
          {#if pending === "verify" || pending === "restore"}
            <p role="status">
              {pending === "verify" ? copy.verifying : copy.restoring}
            </p>
          {/if}
          <button type="submit" disabled={busy || !ready}>
            {verification ? copy.restore : copy.verify}
          </button>
        </form>
      {/if}
      {#if sourcePath || verification || restored}
        <button
          class="secondary-button reset"
          type="button"
          disabled={busy}
          on:click={() => {
            reset();
            void focusSource();
          }}>{copy.reset}</button
        >
      {/if}
    {/if}
  </div>
</section>

<style>
  .recovery {
    min-width: 0;
    background: rgb(9 23 29 / 74%);
    border: 1px solid var(--surface-border);
    border-radius: var(--surface-radius);
  }

  .recovery-toggle {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.8rem;
    padding: 0.85rem 1rem;
    color: #b9edf2;
    background: transparent;
    border: 0;
    border-radius: inherit;
    text-align: start;
  }

  .recovery-toggle:hover:not(:disabled) {
    background: rgb(125 200 209 / 9%);
  }

  .disclosure-mark {
    width: 0.48rem;
    height: 0.48rem;
    flex: none;
    border: solid currentColor;
    border-width: 0 2px 2px 0;
    transform: translateY(-20%) rotate(45deg);
  }

  .expanded .disclosure-mark {
    transform: translateY(20%) rotate(225deg);
  }

  #backup-recovery-content:not([hidden]) {
    display: grid;
    gap: 0.9rem;
    padding: 0.9rem;
    border-top: 1px solid var(--surface-border);
  }

  .recovery-form,
  .recovery-picker {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.55rem;
  }

  .recovery-form h2,
  .recovery-result h2 {
    margin: 0;
    font-size: 1rem;
    line-height: 1.35;
  }

  .recovery-form p {
    margin: 0;
    color: var(--text-subtle);
    font-size: 0.84rem;
    line-height: 1.45;
  }

  .recovery-picker button,
  .reset {
    justify-self: start;
    text-align: start;
  }

  .recovery-picker input {
    min-width: 0;
  }

  .recovery-result {
    display: grid;
    gap: 0.7rem;
    padding: 0.75rem;
    background: rgb(34 91 79 / 18%);
    border: 1px solid rgb(117 208 178 / 34%);
    border-radius: 0.75rem;
  }

  .recovery-result h2 {
    color: #a4e7d0;
  }

  .encryption-status {
    margin: 0;
    color: var(--text-subtle);
    font-size: 0.84rem;
  }

  .recovery-result h2:focus-visible,
  .recovery-toggle:focus-visible {
    outline: 2px solid #a4e7d0;
    outline-offset: 3px;
  }

  .recovery-totals {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.55rem;
  }

  .recovery-result dl,
  .recovery-result dd {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .recovery-result dt {
    color: var(--text-subtle);
    font-size: 0.78rem;
  }

  .recovery-result dd {
    font-variant-numeric: tabular-nums;
  }

  .restored-location dd {
    text-align: start;
  }

  .recovery-form .recovery-error {
    padding: 0.62rem;
    border-inline-start: 2px solid #ef9d88;
    background: rgb(239 157 136 / 9%);
    color: #ffc1af;
    overflow-wrap: anywhere;
  }
</style>
