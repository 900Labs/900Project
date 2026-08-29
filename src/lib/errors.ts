const FALLBACK_MESSAGE = "Unexpected error";

function hasStringMessage(value: object): value is { message: string } {
  const message = (value as { message?: unknown }).message;
  return typeof message === "string" && message.trim().length > 0;
}

export function formatErrorCause(cause: unknown): string {
  if (typeof cause === "string") {
    return cause;
  }

  if (cause instanceof Error) {
    if (hasStringMessage(cause)) {
      return cause.message;
    }

    return formatErrorCause((cause as { cause?: unknown }).cause);
  }

  if (cause && typeof cause === "object") {
    if (hasStringMessage(cause)) {
      return (cause as { message: string }).message;
    }

    const nested = (cause as { cause?: unknown }).cause;
    if (nested !== undefined) {
      return formatErrorCause(nested);
    }
  }

  return FALLBACK_MESSAGE;
}
