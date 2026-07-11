<script lang="ts">
  export let src: string | null;
  export let title: string;
  export let marker: string;
</script>

{#if src}
  <iframe
    class="attachment-preview-frame"
    data-preview-sink={marker}
    sandbox=""
    {src}
    {title}
  ></iframe>
{/if}
