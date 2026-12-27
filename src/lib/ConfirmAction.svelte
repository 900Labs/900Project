<script lang="ts">
  import { onMount } from "svelte";

  let {
    title,
    description,
    cancelLabel,
    confirmLabel,
    target,
    detail,
    warning,
    trigger,
    destructive = false,
    onCancel,
    onConfirm,
  }: {
    title: string;
    description: string;
    cancelLabel: string;
    confirmLabel: string;
    target?: string;
    detail?: string;
    warning?: string;
    trigger?: HTMLElement;
    destructive?: boolean;
    onCancel: () => void;
    onConfirm: () => void;
  } = $props();
  const id = $props.id();
  let dialog: HTMLDialogElement;
  let cancelButton: HTMLButtonElement;

  onMount(() => {
    const focused = trigger ?? document.activeElement;
    dialog.showModal();
    cancelButton.focus();

    return () => {
      dialog.close();
      if (focused instanceof HTMLElement && focused.isConnected) {
        focused.focus();
      }
    };
  });
</script>

<dialog
  bind:this={dialog}
  role="alertdialog"
  aria-modal="true"
  aria-labelledby={`${id}-title`}
  aria-describedby={`${id}-description`}
  oncancel={(event) => {
    event.preventDefault();
    onCancel();
  }}
>
  <h2 id={`${id}-title`}>{title}</h2>
  <div id={`${id}-description`}>
    {#if target}
      <p class="target"><strong><bdi>{target}</bdi></strong></p>
    {/if}
    {#if detail}
      <p class="context"><bdi>{detail}</bdi></p>
    {/if}
    <p>{description}</p>
    {#if warning}<p>{warning}</p>{/if}
  </div>
  <div class="actions">
    <button
      class="secondary-button"
      type="button"
      bind:this={cancelButton}
      onclick={onCancel}
    >
      {cancelLabel}
    </button>
    <button type="button" class:destructive onclick={onConfirm}
      >{confirmLabel}</button
    >
  </div>
</dialog>

<style>
  dialog {
    box-sizing: border-box;
    width: min(30rem, calc(100% - 2rem));
    padding: 1.4rem;
    border: 1px solid var(--surface-border);
    border-radius: var(--surface-radius);
    background: #10212a;
    color: #e9f2f4;
    overflow-wrap: anywhere;
  }

  dialog::backdrop {
    background: rgba(3, 10, 14, 0.72);
  }

  h2 {
    margin: 0 0 0.75rem;
  }

  p {
    margin: 0 0 0.75rem;
  }

  .target {
    margin-bottom: 0.2rem;
  }

  .context {
    color: var(--text-muted);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin-top: 1rem;
  }

  button.destructive {
    background: #a43838;
    color: white;
  }

  button.destructive:hover {
    background: #892b2b;
  }
</style>
