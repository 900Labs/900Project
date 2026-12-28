import { tick } from "svelte";
import { createClassComponent } from "svelte/legacy";
import { afterEach, describe, expect, it, vi } from "vitest";

import ShareSummary from "./ShareSummary.svelte";

describe("ShareSummary", () => {
  const clipboardDescriptor = Object.getOwnPropertyDescriptor(
    navigator,
    "clipboard",
  );
  const preview = "900Project update: Site visit\nBacklog: 1";
  let summary: ReturnType<typeof createClassComponent> | undefined;

  afterEach(() => {
    summary?.$destroy();
    summary = undefined;
    document.body.replaceChildren();
    if (clipboardDescriptor) {
      Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  function render(writeText: (text: string) => Promise<void>) {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const target = document.createElement("div");
    document.body.append(target);
    summary = createClassComponent({
      target,
      component: ShareSummary,
      props: { projectId: "first", locale: "en", preview },
    });
    return { target, summary };
  }

  it("drops a pending copy receipt when a different project has the same preview text", async () => {
    let finishCopy!: () => void;
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishCopy = resolve;
        }),
    );
    const { target, summary } = render(writeText);
    const copyButton = target.querySelector("button")!;
    copyButton.click();
    copyButton.click();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(preview);

    summary.$set({ projectId: "second" });
    await tick();
    expect(copyButton.getAttribute("aria-disabled")).toBe("false");
    finishCopy();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(target.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      "",
    );
  });

  it("keeps manual selection available when a copy fails and announces a successful retry", async () => {
    const writeText = vi
      .fn()
      .mockRejectedValueOnce(new Error("Internal clipboard error"));
    const { target } = render(writeText);
    const copyButton = target.querySelector("button")!;
    copyButton.click();
    await vi.waitFor(() => {
      expect(target.querySelector('[role="alert"]')?.textContent).toContain(
        "copy the preview manually",
      );
    });
    expect(target.textContent).not.toContain("Internal clipboard error");
    const text = target.querySelector("textarea")!;
    expect(text.readOnly).toBe(true);
    expect(text.disabled).toBe(false);
    expect(text.value).toBe(preview);

    writeText.mockResolvedValueOnce(undefined);
    copyButton.click();
    await vi.waitFor(() => {
      expect(target.querySelector('[role="status"]')?.textContent).toContain(
        "copied to the clipboard",
      );
    });
    expect(target.querySelector('[role="alert"]')).toBeNull();
  });
});
