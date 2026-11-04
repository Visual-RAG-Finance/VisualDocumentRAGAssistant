import {
  useLayoutEffect,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

const MAX_QUESTION_LENGTH = 4000;

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled: boolean;
  /** Shown beside the send button on a second row, such as the scope control on New chat. */
  footer?: ReactNode;
}

export function Composer({ value, onChange, onSubmit, disabled, footer }: ComposerProps) {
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

  const input = (
    <textarea
      ref={inputRef}
      rows={1}
      value={value}
      maxLength={MAX_QUESTION_LENGTH}
      aria-label="Ask about your documents"
      placeholder="Ask about your documents…"
      className="max-h-40 min-w-0 flex-1 resize-none self-center bg-transparent text-sm leading-5 text-ink outline-none placeholder:text-placeholder max-sm:text-base"
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={handleKeyDown}
    />
  );
  const sendButton = (
    <button
      type="submit"
      aria-label="Send"
      disabled={!canSend}
      className="size-[34px] shrink-0 rounded-full bg-ink text-base font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55"
    >
      ↑
    </button>
  );
  const frameClasses =
    "w-[680px] max-w-full rounded-2xl border border-border-strong bg-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink";

  if (footer) {
    return (
      <form onSubmit={handleSubmit} className={`${frameClasses} flex flex-col gap-2.5 p-3 pl-5`}>
        <div className="flex pt-1">{input}</div>
        <div className="-ml-2 flex items-center justify-between gap-3">
          {footer}
          {sendButton}
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`${frameClasses} flex min-h-14 items-end gap-3 py-[10px] pr-3 pl-5`}
    >
      {input}
      {sendButton}
    </form>
  );
}
