import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Tons semânticos. Cor aqui significa alguma coisa — não é decoração. */
export type Tone = "primary" | "positive" | "negative" | "caution" | "neutral";

export const TONE_COLOR: Record<Tone, string> = {
  primary: "var(--violet-600)",
  positive: "var(--positive)",
  negative: "var(--negative)",
  caution: "var(--caution)",
  neutral: "var(--slate-500)",
};

export const TONE_SOFT: Record<Tone, string> = {
  primary: "var(--violet-100)",
  positive: "var(--positive-soft)",
  negative: "var(--negative-soft)",
  caution: "var(--caution-soft)",
  neutral: "var(--slate-100)",
};

/** Cor de um valor: verde entra, vermelho sai, neutro no zero. */
export function amountTone(value: number): string {
  if (value > 0.5) return "var(--positive)";
  if (value < -0.5) return "var(--negative)";
  return "var(--slate-500)";
}

export function Panel({
  children,
  className,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={cn("surface", padded && "p-5 sm:p-6", className)}>
      {children}
    </section>
  );
}

export function SectionHeading({
  title,
  description,
  action,
  size = "lg",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  size?: "lg" | "sm";
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 className={size === "lg" ? "text-sm sm:text-base" : "text-xs"}>
          {title}
        </h2>
        {description && (
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
}) {
  return (
    <div className="surface p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p
        className="mt-1.5 font-mono text-xl font-semibold"
        style={{
          color: tone === "neutral" ? "var(--slate-900)" : TONE_COLOR[tone],
        }}
      >
        {value}
      </p>
      {hint && (
        <p className="mt-1.5 text-xs leading-relaxed text-muted">{hint}</p>
      )}
    </div>
  );
}

export function Pill({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: Tone;
}) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ background: TONE_SOFT[tone], color: TONE_COLOR[tone] }}
    >
      {children}
    </span>
  );
}

/** Tabela com scroll horizontal próprio — nunca empurra o body. */
export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}

export function Th({
  children,
  align = "right",
}: {
  children: ReactNode;
  align?: "left" | "right" | "center";
}) {
  return (
    <th
      className={cn(
        "whitespace-nowrap border-b border-border px-3 py-2.5 text-xs font-medium text-muted",
        align === "left" && "text-left",
        align === "right" && "text-right",
        align === "center" && "text-center"
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  align = "right",
  className,
  style,
}: {
  children: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <td
      className={cn(
        "whitespace-nowrap border-b border-border px-3 py-2.5 font-mono text-sm",
        align === "left" && "text-left font-sans",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className
      )}
      style={style}
    >
      {children}
    </td>
  );
}

/** Lista de itens de texto com marcador discreto. */
export function NoteList({
  items,
  tone = "neutral",
}: {
  items: string[];
  tone?: Tone;
}) {
  return (
    <ul className="space-y-2.5">
      {items.map(item => (
        <li
          key={item}
          className="flex gap-2.5 text-sm leading-relaxed text-slate-700"
        >
          <span
            className="mt-[0.45rem] h-1 w-1 shrink-0 rounded-full"
            style={{ background: TONE_COLOR[tone] }}
          />
          {item}
        </li>
      ))}
    </ul>
  );
}
