import { tick } from "svelte";
import { createClassComponent } from "svelte/legacy";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ActiveTimer from "./ActiveTimer.svelte";
import type { TimerStateSummary } from "./types";

const running: TimerStateSummary = {
  task_id: "task-1",
  task_title: "Field visit",
  project_id: "project-1",
  member_id: null,
  state: "running",
  started_at: 1000,
  paused_at: null,
  running_since: 4000,
  accumulated_ms: 2500,
};

function renderTimer(target: HTMLElement) {
  return createClassComponent({
    component: ActiveTimer,
    target,
    props: {
      timer: running,
      currentLocale: "en",
      busy: false,
      onPause: vi.fn(),
      onResume: vi.fn(),
      onStop: vi.fn(),
    },
  });
}

describe("ActiveTimer", () => {
  let widget: ReturnType<typeof renderTimer> | undefined;
  let target: HTMLElement;
  let setHidden: (hidden: boolean) => void;

  function display() {
    return target.querySelector("[data-timer-elapsed]")?.textContent?.trim();
  }

  function destroyTimer() {
    widget?.$destroy();
    widget = undefined;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(6750);
    const hiddenProperty = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    setHidden = (hidden) => { hiddenProperty.mockReturnValue(hidden); };
    target = document.createElement("div");
    widget = renderTimer(target);
  });

  afterEach(() => {
    destroyTimer();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("uses the current running segment after reopening, freezes on pause, and resumes from the accumulated duration", async () => {
    await tick();
    expect(display()).toBe("00:00:05");
    vi.advanceTimersByTime(750);
    await tick();
    expect(display()).toBe("00:00:06");

    widget!.$set({
      timer: {
        ...running,
        state: "paused",
        paused_at: Date.now(),
        running_since: null,
        accumulated_ms: 6000,
      },
    });
    await tick();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(3_600_000);
    expect(display()).toBe("00:00:06");

    widget!.$set({ timer: { ...running, running_since: Date.now(), accumulated_ms: 6000 } });
    await tick();
    vi.advanceTimersByTime(1000);
    await tick();
    expect(display()).toBe("00:00:07");
  });

  it("catches up from wall time on visibility and focus and removes clock work on unmount", async () => {
    await tick();
    setHidden(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(vi.getTimerCount()).toBe(0);

    vi.setSystemTime(45_000);
    setHidden(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await tick();
    expect(display()).toBe("00:00:43");

    vi.setSystemTime(63_000);
    window.dispatchEvent(new Event("focus"));
    await tick();
    expect(display()).toBe("00:01:01");

    // A wall clock adjustment must never subtract from a completed segment.
    vi.setSystemTime(3000);
    window.dispatchEvent(new Event("focus"));
    await tick();
    expect(display()).toBe("00:00:02");

    destroyTimer();
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("localizes clock digits and keeps all elapsed hours", async () => {
    widget!.$set({
      timer: { ...running, state: "paused", running_since: null, accumulated_ms: 90_061_000 },
      currentLocale: "ar",
    });
    await tick();
    expect(display()).toBe("٢٥:٠١:٠١");
    expect(target.querySelector("time")?.dateTime).toBe("PT90061S");
  });
});
