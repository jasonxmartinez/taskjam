import type { ParsedTask, TokenType } from "../parser/quickAdd";
import { useStore } from "../store";
import { tintFor } from "./format";

/** Pastel fill per recognized token, as in the design system's quick add. */
const TINT: Record<TokenType, string> = {
  project: "var(--tint-purple)",
  section: "var(--tint-blue)",
  priority: "var(--tint-red)",
  label: "var(--tint-green)",
  due: "var(--tint-yellow)",
  deadline: "var(--tint-red)",
  recurrence: "var(--tint-orange)",
  duration: "var(--tint-grey)",
};

/**
 * A copy of a field's text that sits exactly under ("under") or over ("over") the field, so
 * recognized dates, #projects and priorities show as highlights. Clicking a highlight in the
 * "over" layer calls onPlain to keep that token as plain text.
 */
export function Highlights({ text, parsed, layer, onPlain }: { text: string; parsed: ParsedTask; layer: "under" | "over"; onPlain: (type: TokenType) => void }) {
  const { state } = useStore();
  const tint = (type: TokenType) =>
    type === "project" && parsed.projectId ? tintFor(state.projects.find((p) => p.id === parsed.projectId)?.color) : TINT[type];
  const parts: React.ReactNode[] = [];
  let pos = 0;
  for (const t of parsed.tokens) {
    if (t.start < pos) continue;
    parts.push(text.slice(pos, t.start));
    parts.push(
      layer === "under" ? (
        // The fill grows 2px up and down but only 1px sideways, so neighbouring highlights keep a gap.
        <span key={t.start} className="rounded-[5px] py-px [box-decoration-break:clone]" style={{ background: tint(t.type), boxShadow: `0 0 0 1px ${tint(t.type)}` }}>
          {t.text}
        </span>
      ) : (
        <span
          key={t.start}
          title="Click to keep as plain text"
          className="pointer-events-auto cursor-pointer rounded-[5px]"
          onMouseDown={(e) => {
            e.preventDefault();
            onPlain(t.type);
          }}
        >
          {t.text}
        </span>
      ),
    );
    pos = t.end;
  }
  parts.push(text.slice(pos) + "​");
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 whitespace-pre-wrap break-words text-transparent ${layer === "over" ? "z-10" : ""}`}>
      {parts}
    </div>
  );
}
