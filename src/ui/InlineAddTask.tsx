import { Plus } from "lucide-react";
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { addParsedTasks, type AddDefaults } from "../parser/addParsed";
import { parseQuickAdd, type ParsedTask, type TokenType } from "../parser/quickAdd";
import { loadSettings } from "../settings";
import { useStore } from "../store";
import { ICON } from "./common";
import { Highlights } from "./Highlights";

/** Which "Add task" field is open. Only one is open at a time, across the whole window. */
const Ctx = createContext<{ open: string | null; setOpen: (slot: string | null) => void } | null>(null);

export function InlineAddProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * "+ Add task" at the end of a list. Clicking it opens a field in place; the task goes where the
 * link is (`defaults`), unless the typed text says otherwise (#project, dates, p1 to p4).
 * Enter saves and keeps an empty field open below; Escape, or Enter on an empty field, closes it;
 * clicking away closes it only when it is empty.
 */
export function InlineAddTask({ slot, defaults }: { slot: string; defaults: AddDefaults }) {
  const ctx = useContext(Ctx);
  const [local, setLocal] = useState<string | null>(null);
  const open = ctx ? ctx.open : local;
  const setOpen = ctx ? ctx.setOpen : setLocal;

  if (open !== slot)
    return (
      <button
        type="button"
        onClick={() => setOpen(slot)}
        className="mt-0.5 flex h-[30px] items-center gap-2 rounded-md pl-0.5 pr-1 text-sm text-ink-muted hover:text-ink"
      >
        <Plus {...ICON} />
        Add task
      </button>
    );
  return <Field defaults={defaults} onClose={() => setOpen(null)} />;
}

function Field({ defaults, onClose }: { defaults: AddDefaults; onClose: () => void }) {
  const { state, apply } = useStore();
  const [text, setText] = useState("");
  const [off, setOff] = useState<Set<TokenType>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const parsed = useMemo(() => parseQuickAdd(text, state, { disabled: off }), [text, state, off]);

  // The box grows with its text instead of scrolling, so the highlights stay lined up.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const add = (list: ParsedTask[]) => {
    const err = apply((s) => addParsedTasks(s, list, defaults, loadSettings().defaultReminders).state);
    if (err) return setError(err);
    setText("");
    setOff(new Set());
    setError(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!text.trim()) return onClose();
      if (parsed.title) add([parsed]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  // Paste several lines: each becomes its own task.
  const onPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const lines = e.clipboardData.getData("text").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return;
    e.preventDefault();
    add(lines.map((l) => parseQuickAdd(l, state)).filter((p) => p.title));
  };

  return (
    <div>
      <div className="flex items-start gap-3 border-b border-line-strong py-[11px]">
        <span aria-hidden className="h-5 w-5 shrink-0 rounded-full border-[1.5px] border-dashed border-line-strong" />
        <div className="relative min-w-0 flex-1 text-sm leading-5">
          <Highlights text={text} parsed={parsed} layer="under" onPlain={() => {}} />
          <textarea
            ref={ref}
            autoFocus
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value.replace(/\r?\n/g, " "))}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onBlur={() => {
              if (!text.trim()) onClose();
            }}
            placeholder="Task name"
            aria-label="New task name"
            spellCheck={false}
            className="relative block w-full resize-none overflow-hidden whitespace-pre-wrap break-words border-0 bg-transparent p-0 text-sm leading-5 text-ink outline-none placeholder:text-ink-muted"
          />
          <Highlights
            text={text}
            parsed={parsed}
            layer="over"
            onPlain={(type) => {
              setOff((o) => new Set(o).add(type));
              ref.current?.focus();
            }}
          />
        </div>
        <span className="hidden shrink-0 text-xs leading-5 text-ink-muted sm:inline">Enter to save · Esc to close</span>
      </div>
      {parsed.unresolvedProject && <div className="mt-1 text-xs text-ink-muted">New project “{parsed.unresolvedProject}” will be created</div>}
      {error && <div className="mt-1 text-xs text-danger">{error}</div>}
    </div>
  );
}
