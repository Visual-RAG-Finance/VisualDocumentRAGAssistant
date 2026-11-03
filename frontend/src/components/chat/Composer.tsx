import { useLayoutEffect, useRef, type FormEvent, type KeyboardEvent } from "react";

const MAX_QUESTION_LENGTH = 4000;

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled: boolean;
}

export function Composer({ value, onChange, onSubmit, disabled }: ComposerProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const canSend = !disabled && value.trim().length > 0;

  // The input grows with its text, up to the max height in its class.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
  }, [value]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (canSend) onSubmit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      handleSubmit(event);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-14 w-[680px] max-w-full items-end gap-3 rounded-2xl border border-border-strong bg-white py-[10px] pr-3 pl-5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink"
    >
      <textarea
        ref={inputRef}
        rows={1}
        value={value}
        maxLength={MAX_QUESTION_LENGTH}
        aria-label="Ask about your documents"
        placeholder="Ask about your documents…"
        className="max-h-40 flex-1 resize-none self-center bg-transparent text-sm leading-5 text-ink outline-none placeholder:text-placeholder"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={!canSend}
        className="size-[34px] shrink-0 rounded-full bg-ink text-base font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55"
      >
        ↑
      </button>
    </form>
  );
}
