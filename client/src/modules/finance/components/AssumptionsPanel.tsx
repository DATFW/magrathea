import { RotateCcw } from "lucide-react";
import { usePlan } from "@/modules/finance/PlanContext";
import { SALARY_SCENARIOS, TUITION_LABELS } from "@shared/finance/defaults";
import type { Assumptions, TuitionScenario } from "@shared/finance/types";
import { Pill } from "@/components/shared/primitives";

type Unit = "eur" | "percent" | "month" | "year" | "number";

interface FieldDef {
  key: keyof Assumptions;
  label: string;
  unit: Unit;
  hint?: string;
  step?: number;
}

interface Group {
  title: string;
  fields: FieldDef[];
}

const GROUPS: Group[] = [
  {
    title: "Ponto de partida",
    fields: [
      { key: "startingBalance", label: "Saldo hoje", unit: "eur" },
      {
        key: "pendingOutflow",
        label: "Pendentes de julho",
        unit: "eur",
        hint: "já comprometido, ainda não debitado",
      },
    ],
  },
  {
    title: "Renda",
    fields: [
      { key: "salary2026", label: "Salário líquido 2026", unit: "eur" },
      { key: "salary2027", label: "Salário a partir de 2027", unit: "eur" },
      {
        key: "freelanceOneOff",
        label: "Freela pontual",
        unit: "eur",
        hint: "Entrada única — não é renda recorrente",
      },
      {
        key: "incomeGrowth",
        label: "Crescimento anual",
        unit: "percent",
        hint: "Aplica-se a partir de 2028",
      },
      {
        key: "postMasterRaise",
        label: "Aumento pós-mestrado",
        unit: "percent",
      },
      { key: "postMasterRaiseYear", label: "Ano do aumento", unit: "year" },
    ],
  },
  {
    title: "Custos fixos",
    fields: [
      { key: "rent2026", label: "Aluguel (2026)", unit: "eur" },
      {
        key: "rentGrowth",
        label: "Crescimento do aluguel",
        unit: "percent",
        hint: "rents rise above inflation",
      },
      {
        key: "moveMonth",
        label: "Mês da mudança (0 = sem mudança)",
        unit: "month",
        hint: "o índice do mês dentro do horizonte, a contar de 1",
      },
      {
        key: "newRent",
        label: "Aluguel do novo sítio",
        unit: "eur",
      },
      {
        key: "moveSetupCost",
        label: "Mobília e instalação",
        unit: "eur",
        hint: "Cama + armário. Segunda mão corta isto a metade.",
      },
      {
        key: "moveAdvanceMonths",
        label: "Meses adiantados na assinatura",
        unit: "number",
        hint: "Fiança (1) + garantia adicional (até 2) + 1º mês",
      },
      {
        key: "variableCosts",
        label: "Custos variáveis",
        unit: "eur",
        hint: "Alim. €100 + Academia €70 + Lazer €100 + Imprev. €50",
      },
      { key: "costGrowth", label: "Inflação dos custos", unit: "percent" },
    ],
  },
  {
    title: "Eventos de 2026",
    fields: [
      { key: "graduationCost", label: "Graduation trip", unit: "eur" },
      {
        key: "tripCost",
        label: "Passagens · ida e volta",
        unit: "eur",
        hint: "Air Europa 12→27 Set · tarifa Lite · €440 por trecho",
      },
      { key: "tripPaymentMonth", label: "Mês do pagamento", unit: "month" },
      { key: "octoberOutflow", label: "Saída de outubro", unit: "eur" },
      { key: "octoberOutflowMonth", label: "Mês da saída", unit: "month" },
    ],
  },
  {
    title: "Bitcoin DCA",
    fields: [
      {
        key: "btcMonthly",
        label: "Aporte mensal",
        unit: "eur",
        hint: "Valor investido, sem valorização projetada",
      },
      { key: "btcStartMonth", label: "Mês de início", unit: "month" },
    ],
  },
  {
    title: "2º mestrado",
    fields: [
      { key: "tuitionResident", label: "Custo residente", unit: "eur" },
      { key: "tuitionNonResident", label: "Custo não-residente", unit: "eur" },
      { key: "masterStartYear", label: "Ano de início", unit: "year" },
      { key: "masterYears", label: "Duração (anos)", unit: "number" },
    ],
  },
  {
    title: "Hipoteca",
    fields: [
      {
        key: "maxInstallmentRatio",
        label: "Prestação máx. da renda",
        unit: "percent",
      },
      { key: "mortgageRate", label: "Taxa de juro anual", unit: "percent" },
      { key: "mortgageYears", label: "Prazo (anos)", unit: "number" },
      {
        key: "itpRate",
        label: "ITP Catalunha",
        unit: "percent",
        hint: "5% se <35 anos e base IRPF ≤ €36.000",
      },
      {
        key: "purchaseCostsRate",
        label: "Outros gastos de compra",
        unit: "percent",
      },
      {
        key: "cushionMonths",
        label: "Colchão pós-compra (meses)",
        unit: "number",
      },
    ],
  },
  {
    title: "Custos de ter casa",
    fields: [
      { key: "communityMonthly", label: "Comunidade mensal", unit: "eur" },
      { key: "ibiAnnual", label: "IBI anual", unit: "eur" },
      { key: "homeInsuranceAnnual", label: "Seguro anual", unit: "eur" },
      {
        key: "maintenanceRate",
        label: "Manutenção (% do valor)",
        unit: "percent",
      },
      { key: "appreciationRate", label: "Valorização anual", unit: "percent" },
      { key: "sellingCostRate", label: "Custo de venda", unit: "percent" },
    ],
  },
  {
    title: "Empréstimo BR vs ES",
    fields: [
      { key: "loanAmount", label: "Valor a pedir", unit: "eur" },
      { key: "loanMonths", label: "Prazo (meses)", unit: "number" },
      { key: "loanRateES", label: "TAE Espanha (a.a.)", unit: "percent" },
      {
        key: "loanRateBRMonthly",
        label: "Taxa Brasil (ao mês)",
        unit: "percent",
      },
      {
        key: "fxToday",
        label: "Câmbio hoje (BRL/EUR)",
        unit: "number",
        step: 0.1,
      },
      {
        key: "fxFuture",
        label: "Câmbio futuro estimado",
        unit: "number",
        step: 0.1,
      },
    ],
  },
];

function NumberField({ field }: { field: FieldDef }) {
  const { assumptions, setAssumption } = usePlan();
  const raw = assumptions[field.key] as number;
  const isPercent = field.unit === "percent";
  const displayed = isPercent ? Number((raw * 100).toFixed(4)) : raw;
  const step = field.step ?? (isPercent ? 0.1 : 1);

  return (
    <label className="block">
      <span className="text-xs text-muted">{field.label}</span>
      <span className="mt-1 flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-2 transition-colors focus-within:border-[var(--violet-600)]">
        {field.unit === "eur" && <span className="text-xs text-muted">€</span>}
        <input
          type="number"
          step={step}
          value={displayed}
          onChange={event => {
            const parsed = Number(event.target.value);
            if (Number.isNaN(parsed)) return;
            setAssumption(
              field.key,
              (isPercent ? parsed / 100 : parsed) as never
            );
          }}
          className="w-full bg-transparent font-mono text-sm outline-none"
        />
        {isPercent && <span className="text-xs text-muted">%</span>}
        {field.unit === "month" && (
          <span className="text-xs text-muted">mês</span>
        )}
      </span>
      {field.hint && (
        <span className="mt-1 block text-[11px] leading-snug text-muted">
          {field.hint}
        </span>
      )}
    </label>
  );
}

/** Painel de pressupostos — tudo aqui realimenta o mesmo motor de 66 meses. */
export default function AssumptionsPanel() {
  const { assumptions, setAssumption, resetAssumptions, isModified } =
    usePlan();

  return (
    <div className="space-y-7">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">
            Tudo aqui realimenta o motor de 66 meses.
          </p>
          {isModified && <Pill tone="caution">Alterado</Pill>}
        </div>
        <button
          type="button"
          onClick={resetAssumptions}
          className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs uppercase tracking-wider text-muted transition-colors hover:border-[var(--violet-600)] hover:text-[var(--violet-600)]"
        >
          <RotateCcw size={14} />
          Repor
        </button>
      </div>

      <div>
        <h3 className="mb-3 text-xs uppercase tracking-[0.16em] text-muted">
          Cenário de salário 2027
        </h3>
        <div className="grid grid-cols-3 gap-2">
          {SALARY_SCENARIOS.map(scenario => {
            const active = assumptions.salary2027 === scenario.salary;
            return (
              <button
                key={scenario.key}
                type="button"
                onClick={() => setAssumption("salary2027", scenario.salary)}
                className="rounded-lg border px-2 py-2 text-center transition-all"
                style={{
                  borderColor: active
                    ? "var(--violet-600)"
                    : "rgba(255,255,255,0.15)",
                  background: active ? "rgba(0,217,255,0.12)" : "transparent",
                  color: active ? "var(--violet-600)" : "var(--muted)",
                }}
              >
                <span className="block font-mono text-sm font-bold">
                  €{scenario.salary}
                </span>
                <span className="block text-[10px] uppercase tracking-wider">
                  {scenario.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-xs uppercase tracking-[0.16em] text-muted">
          Propina do mestrado
        </h3>
        <div className="grid grid-cols-3 gap-2">
          {([1, 2, 3] as TuitionScenario[]).map(scenario => {
            const active = assumptions.tuitionScenario === scenario;
            return (
              <button
                key={scenario}
                type="button"
                onClick={() => setAssumption("tuitionScenario", scenario)}
                className="rounded-lg border px-2 py-2 text-[11px] uppercase tracking-wider transition-all"
                style={{
                  borderColor: active
                    ? "var(--positive)"
                    : "rgba(255,255,255,0.15)",
                  background: active ? "rgba(57,255,20,0.12)" : "transparent",
                  color: active ? "var(--positive)" : "var(--muted)",
                }}
              >
                {TUITION_LABELS[scenario]}
              </button>
            );
          })}
        </div>
      </div>

      {GROUPS.map(group => (
        <div key={group.title}>
          <h3 className="mb-3 text-xs uppercase tracking-[0.16em] text-muted">
            {group.title}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {group.fields.map(field => (
              <NumberField key={String(field.key)} field={field} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
