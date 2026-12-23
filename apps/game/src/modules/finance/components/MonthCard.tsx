import { useState } from "react";
import { ChevronDown, Plus, RotateCcw, Trash2 } from "lucide-react";
import { usePlan } from "@/modules/finance/PlanContext";
import { formatEur, formatEurPrecise } from "@shared/finance/format";
import type { MonthRow } from "@shared/finance/types";
import { amountTone, Pill } from "@/components/shared/primitives";
import { cn } from "@/lib/utils";

/** Campo numérico que aceita vazio = «usar o valor projetado». */
function OverrideField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: number;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      <input
        type="number"
        className="field"
        placeholder={String(Math.round(placeholder))}
        value={value ?? ""}
        onChange={event => {
          const raw = event.target.value;
          onChange(raw === "" ? undefined : Number(raw));
        }}
      />
    </label>
  );
}

function NewEntry({ month }: { month: number }) {
  const { addEntry } = usePlan();
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");

  const submit = () => {
    const parsed = Number(amount);
    if (!amount || Number.isNaN(parsed) || parsed === 0) return;
    addEntry(month, label.trim() || "Lançamento", parsed);
    setLabel("");
    setAmount("");
  };

  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1">
        <span className="mb-1 block text-xs text-muted">Descrição</span>
        <input
          className="field font-sans"
          placeholder="Ex.: dentista, bónus, presente"
          value={label}
          onChange={event => setLabel(event.target.value)}
          onKeyDown={event => event.key === "Enter" && submit()}
        />
      </label>
      <label className="w-28">
        <span className="mb-1 block text-xs text-muted">Valor</span>
        <input
          type="number"
          className="field"
          placeholder="−250"
          value={amount}
          onChange={event => setAmount(event.target.value)}
          onKeyDown={event => event.key === "Enter" && submit()}
        />
      </label>
      <button type="button" onClick={submit} className="btn-ghost h-[38px]">
        <Plus size={14} />
        Lançar
      </button>
    </div>
  );
}

/**
 * Um mês do plano: fechado mostra o saldo, aberto deixa corrigir tudo.
 * Editar aqui recalcula os meses seguintes na hora.
 */
export default function MonthCard({
  row,
  open,
  onToggle,
}: {
  row: MonthRow;
  open: boolean;
  onToggle: () => void;
}) {
  const { setOverride, clearOverride, removeEntry, overrides } = usePlan();
  const override = overrides[row.month] ?? {};
  const negative = row.balance < 0;
  const tight = row.balance >= 0 && row.balance < 1000;

  return (
    <div
      className={cn(
        "surface overflow-hidden transition-colors",
        open && "ring-1 ring-[var(--violet-300)]"
      )}
      style={negative ? { borderColor: "var(--negative)" } : undefined}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--slate-50)]"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{row.label}</span>
            {row.hasOverride && <Pill tone="primary">ajustado</Pill>}
            {negative && <Pill tone="negative">negativo</Pill>}
            {!negative && tight && <Pill tone="caution">apertado</Pill>}
          </div>
          <p
            className="mt-0.5 font-mono text-xs"
            style={{ color: amountTone(row.savings) }}
          >
            {row.savings >= 0 ? "+" : "−"}
            {formatEur(Math.abs(row.savings))} no mês
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="font-mono text-base font-semibold"
            style={{ color: negative ? "var(--negative)" : "var(--slate-900)" }}
          >
            {formatEur(row.balance)}
          </span>
          <ChevronDown
            size={16}
            className={cn(
              "text-muted transition-transform",
              open && "rotate-180"
            )}
          />
        </div>
      </button>

      {open && (
        <div className="border-t border-border px-4 py-4">
          <dl className="mb-4 space-y-1.5">
            {row.lines.map((line, index) => (
              <div
                key={`${line.label}-${index}`}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <dt className="flex items-center gap-1.5 text-slate-700">
                  {line.label}
                  {line.manual && line.entryId && (
                    <button
                      type="button"
                      onClick={() =>
                        removeEntry(row.month, line.entryId as string)
                      }
                      className="text-muted hover:text-[var(--negative)]"
                      aria-label={`Remover ${line.label}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </dt>
                <dd
                  className="font-mono"
                  style={{ color: amountTone(line.amount) }}
                >
                  {line.amount >= 0 ? "+" : "−"}
                  {formatEurPrecise(Math.abs(line.amount))}
                </dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 border-t border-border pt-1.5 text-sm font-medium">
              <dt>Saldo no fim do mês</dt>
              <dd
                className="font-mono"
                style={{
                  color: negative ? "var(--negative)" : "var(--slate-900)",
                }}
              >
                {formatEurPrecise(row.balance)}
              </dd>
            </div>
            {row.reconciled && (
              <p className="pt-1 text-xs text-muted">
                Saldo fixado à mão.{" "}
                {Math.abs(row.reconciliationDelta) >= 1 && (
                  <>
                    A projeção dava{" "}
                    {formatEur(row.balance - row.reconciliationDelta)} —
                    diferença de{" "}
                    <span
                      style={{ color: amountTone(row.reconciliationDelta) }}
                    >
                      {formatEur(row.reconciliationDelta)}
                    </span>
                    .
                  </>
                )}
              </p>
            )}
          </dl>

          <div className="surface-muted space-y-3 p-3">
            <p className="text-xs font-medium text-muted">Ajustar este mês</p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <OverrideField
                label="Renda real"
                placeholder={row.baseIncome}
                value={override.income}
                onChange={value => setOverride(row.month, { income: value })}
              />
              <OverrideField
                label="Custos fixos reais"
                placeholder={row.baseFixedCosts}
                value={override.fixedCosts}
                onChange={value =>
                  setOverride(row.month, { fixedCosts: value })
                }
              />
              <OverrideField
                label="Saldo real (extrato)"
                placeholder={row.balance}
                value={override.balance}
                onChange={value => setOverride(row.month, { balance: value })}
              />
            </div>

            <NewEntry month={row.month} />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(override.skipBitcoin)}
                  onChange={event =>
                    setOverride(row.month, {
                      skipBitcoin: event.target.checked || undefined,
                    })
                  }
                  className="h-4 w-4 accent-[var(--violet-600)]"
                />
                Pular o aporte em bitcoin
              </label>
              {row.hasOverride && (
                <button
                  type="button"
                  onClick={() => clearOverride(row.month)}
                  className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-[var(--violet-700)]"
                >
                  <RotateCcw size={12} />
                  Limpar ajustes deste mês
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
