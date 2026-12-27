<script lang="ts">
  import type { SupportedLocale } from "./i18n";
  import { TASKS } from "./i18n/tasks";
  import { TIMER } from "./i18n/timer";
  import { bindCatalog } from "./i18n/ui";
  import { elapsedTimerMs, formatTimerClock } from "./timer";
  import type { TimerStateSummary } from "./types";

  let {
    timer,
    projectName,
    note = $bindable(""),
    currentLocale,
    busy,
    onPause,
    onResume,
    onStop,
  }: {
    timer: TimerStateSummary;
    projectName?: string;
    note?: string;
    currentLocale: SupportedLocale;
    busy: boolean;
    onPause: () => void;
    onResume: () => void;
    onStop: () => void;
  } = $props();

  const taskText = $derived(bindCatalog(TASKS, currentLocale));
  const timerText = $derived(bindCatalog(TIMER, currentLocale));
  const paused = $derived(timer.state === "paused");

  let now = $state(Date.now());
  const elapsedSeconds = $derived(Math.floor(elapsedTimerMs(timer, now) / 1000));

  $effect(() => {
    const active = timer;
    let timeout: number | undefined;

    function updateClock() {
      window.clearTimeout(timeout);
      const currentTime = Date.now();
      now = currentTime;
      if (active.state === "running" && !document.hidden) {
        const milliseconds = elapsedTimerMs(active, currentTime);
        timeout = window.setTimeout(updateClock, 1000 - milliseconds % 1000);
      }
    }

    updateClock();
    if (active.state !== "running") return;

    window.addEventListener("focus", updateClock);
    document.addEventListener("visibilitychange", updateClock);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("focus", updateClock);
      document.removeEventListener("visibilitychange", updateClock);
    };
  });
</script>

<article class="panel active-timer" data-active-timer>
  <div class="timer-banner" class:paused>
    <h2 class="eyebrow jump-target" id="task-timer" tabindex="-1">{taskText("timer")}</h2>
    <div class="timer-readout">
      <div class="timer-task">
        <strong><bdi>{timer.task_title}</bdi></strong>
        {#if projectName}
          <small><bdi>{projectName}</bdi></small>
        {/if}
      </div>
      <div class="timer-clock">
        <small>{paused ? taskText("paused") : taskText("running")}</small>
        <span role="timer" aria-label={timerText("elapsed")}>
          <time data-timer-elapsed datetime={`PT${elapsedSeconds}S`}>
            <bdi dir="ltr">{formatTimerClock(elapsedSeconds, currentLocale)}</bdi>
          </time>
        </span>
      </div>
    </div>
  </div>
  <div class="timer-controls">
    <label>
      {taskText("timeEntryNote")}
      <input dir="auto" bind:value={note} disabled={busy} placeholder={taskText("timerNoteExample")} />
    </label>
    <div class="row-actions">
      <button disabled={busy} onclick={paused ? onResume : onPause}>
        {paused ? taskText("resumeTimer") : taskText("pauseTimer")}
      </button>
      <button disabled={busy} onclick={onStop}>{taskText("stopTimer")}</button>
    </div>
  </div>
</article>

<style>
  .active-timer {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    align-items: center;
  }

  .timer-readout {
    display: flex;
    justify-content: space-between;
    align-items: end;
    gap: 1rem;
  }

  .timer-task,
  .timer-clock,
  .timer-controls {
    display: grid;
    gap: 0.35rem;
  }

  .timer-task {
    overflow-wrap: anywhere;
  }

  .timer-clock {
    text-align: end;
  }

  time {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
</style>
