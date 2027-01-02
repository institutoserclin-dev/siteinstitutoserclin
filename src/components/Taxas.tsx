import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calculator,
  Check,
  Copy,
  CreditCard,
  Flame,
  Sparkles,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import logoMark from "@/assets/logo-serclin.png";

type ModalidadeKey =
  | "pix"
  | "debito"
  | "1x"
  | "2x"
  | "3x"
  | "4x"
  | "5x"
  | "6x"
  | "7x"
  | "8x"
  | "9x"
  | "10x"
  | "11x"
  | "12x";

const MODALIDADES: { key: ModalidadeKey; label: string; parcelas: number }[] = [
  { key: "pix", label: "Pix", parcelas: 1 },
  { key: "debito", label: "Débito", parcelas: 1 },
  { key: "1x", label: "Crédito à vista (1x)", parcelas: 1 },
  { key: "2x", label: "Crédito em 2x", parcelas: 2 },
  { key: "3x", label: "Crédito em 3x", parcelas: 3 },
  { key: "4x", label: "Crédito em 4x", parcelas: 4 },
  { key: "5x", label: "Crédito em 5x", parcelas: 5 },
  { key: "6x", label: "Crédito em 6x", parcelas: 6 },
  { key: "7x", label: "Crédito em 7x", parcelas: 7 },
  { key: "8x", label: "Crédito em 8x", parcelas: 8 },
  { key: "9x", label: "Crédito em 9x", parcelas: 9 },
  { key: "10x", label: "Crédito em 10x", parcelas: 10 },
  { key: "11x", label: "Crédito em 11x", parcelas: 11 },
  { key: "12x", label: "Crédito em 12x", parcelas: 12 },
];

// Taxas oficiais InfinitePay fornecidas
const INFINITEPAY_TAXAS: Record<
  "visa_master" | "elo_amex" | "nitro",
  Record<ModalidadeKey, number>
> = {
  visa_master: {
    pix: 0,
    debito: 1.37,
    "1x": 3.15,
    "2x": 5.39,
    "3x": 6.12,
    "4x": 6.85,
    "5x": 7.57,
    "6x": 8.28,
    "7x": 8.99,
    "8x": 9.69,
    "9x": 10.38,
    "10x": 11.06,
    "11x": 11.74,
    "12x": 12.4,
  },
  elo_amex: {
    pix: 0,
    debito: 2.58,
    "1x": 4.91,
    "2x": 6.47,
    "3x": 7.2,
    "4x": 7.92,
    "5x": 8.63,
    "6x": 9.33,
    "7x": 10.03,
    "8x": 10.72,
    "9x": 11.41,
    "10x": 12.08,
    "11x": 12.75,
    "12x": 13.41,
  },
  nitro: {
    pix: 0,
    debito: 2.79,
    "1x": 5.99,
    "2x": 11.39,
    "3x": 12.49,
    "4x": 13.09,
    "5x": 13.79,
    "6x": 14.49,
    "7x": 15.49,
    "8x": 16.09,
    "9x": 16.69,
    "10x": 17.39,
    "11x": 18.39,
    "12x": 18.79,
  },
};

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function CalculadoraTaxas() {
  const navigate = useNavigate();
  const [valor, setValor] = useState<number>(1500);
  const [modalidade, setModalidade] = useState<ModalidadeKey>("1x");
  const [tipoCalculo, setTipoCalculo] = useState<"repassar" | "absorver">("repassar");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const modObj = MODALIDADES.find((m) => m.key === modalidade) || MODALIDADES[2];

  const calcular = (taxaPercentual: number) => {
    if (taxaPercentual === 0) {
      return {
        valorCobrar: valor,
        valorLiquido: valor,
        taxaReais: 0,
        taxaPercentual: 0,
        parcela: valor / modObj.parcelas,
      };
    }
    if (tipoCalculo === "repassar") {
      const valorCobrar = valor / (1 - taxaPercentual / 100);
      return {
        valorCobrar,
        valorLiquido: valor,
        taxaReais: valorCobrar - valor,
        taxaPercentual,
        parcela: valorCobrar / modObj.parcelas,
      };
    }
    const taxaReais = valor * (taxaPercentual / 100);
    return {
      valorCobrar: valor,
      valorLiquido: valor - taxaReais,
      taxaReais,
      taxaPercentual,
      parcela: valor / modObj.parcelas,
    };
  };

  const planos = [
    {
      id: "visa_master" as const,
      titulo: "Visa & Mastercard",
      subtitulo: "Recebimento em 1 dia útil",
      destaque: true,
      badge: "Menor taxa padrão",
      icon: CreditCard,
      dados: calcular(INFINITEPAY_TAXAS.visa_master[modalidade]),
    },
    {
      id: "elo_amex" as const,
      titulo: "Elo & Amex",
      subtitulo: "Recebimento em 1 dia útil",
      destaque: false,
      badge: "Bandeiras especiais",
      icon: Sparkles,
      dados: calcular(INFINITEPAY_TAXAS.elo_amex[modalidade]),
    },
    {
      id: "nitro" as const,
      titulo: "Plano Nitro",
      subtitulo: "Receba na hora (inclusive feriados)",
      destaque: false,
      badge: "Liquidez imediata",
      icon: Flame,
      dados: calcular(INFINITEPAY_TAXAS.nitro[modalidade]),
    },
  ];

  const copiarResumo = async (planoId: string, titulo: string, d: ReturnType<typeof calcular>) => {
    const linhaParcela =
      modObj.parcelas > 1 ? ` (${modObj.parcelas}x de ${brl(d.parcela)})` : "";
    const texto = `Simulação InfinitePay (${titulo}) — ${modObj.label}\nValor a cobrar: ${brl(d.valorCobrar)}${linhaParcela}\nTaxa (${d.taxaPercentual.toFixed(2).replace(".", ",")}%): ${brl(d.taxaReais)}\nLíquido SerClin: ${brl(d.valorLiquido)}`;
    await navigator.clipboard.writeText(texto);
    setCopiedKey(planoId);
    toast.success("Simulação copiada!");
    setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div className="serclin-public min-h-screen w-full bg-[#f7f8fb] text-[#071a38]">
      {/* HERO EXECUTIVO MARINHO & DOURADO */}
      <header className="relative overflow-hidden bg-[#071a38] text-white border-b border-[#d4a84b]/30">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse at 85% 20%, rgba(212, 168, 75, 0.18), transparent 55%), radial-gradient(ellipse at 15% 85%, rgba(28, 78, 155, 0.35), transparent 55%)",
          }}
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-[1160px] px-5 py-8 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => navigate("/sistema")}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#e8c266] hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 text-[#e8c266]" />
              <span>Voltar ao Sistema</span>
            </button>

            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white p-1 ring-1 ring-[#e8c266]/60">
                <img src={logoMark} alt="SerClin" className="h-full w-full object-contain" />
              </div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#e8c266]">
                InfinitePay Oficial
              </span>
            </div>
          </div>

          <div className="mt-7 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4a84b]/35 bg-[#d4a84b]/10 px-3.5 py-1 text-xs font-semibold text-[#f0cf7b]">
              <Calculator className="h-3.5 w-3.5" />
              <span>Simulador Financeiro SerClin</span>
            </span>
            <h1 className="mt-3 font-editorial text-3xl sm:text-4xl lg:text-[44px] font-normal text-white leading-tight">
              Simulador de Taxas <span className="serclin-gold-text">InfinitePay</span>
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-300">
              Calcule em tempo real quanto cobrar ou quanto cai líquido na conta em Visa/Master,
              Elo/Amex e Plano Nitro.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1160px] px-5 py-8 sm:py-10 space-y-8">
        {/* PAINEL DE CONTROLES */}
        <section className="rounded-3xl border border-[#e2e6ef] bg-white p-6 sm:p-8 shadow-[0_14px_34px_-22px_rgba(7,26,56,0.2)]">
          <div className="grid gap-6 md:grid-cols-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#071a38] mb-2">
                Valor da operação (R$)
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#b6862c]">
                  R$
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={valor || ""}
                  onChange={(e) => setValor(Math.max(0, Number(e.target.value)))}
                  placeholder="0,00"
                  className="w-full rounded-xl border border-[#cfd5e3] bg-[#f8fafe] pl-12 pr-4 py-3.5 text-lg font-bold text-[#071a38] tabular-nums outline-none focus:border-[#c29032] focus:bg-white focus:ring-2 focus:ring-[#c29032]/20"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#071a38] mb-2">
                Modalidade / Parcelamento
              </label>
              <select
                value={modalidade}
                onChange={(e) => setModalidade(e.target.value as ModalidadeKey)}
                className="w-full rounded-xl border border-[#cfd5e3] bg-[#f8fafe] px-4 py-3.5 text-sm font-bold text-[#071a38] outline-none focus:border-[#c29032] focus:bg-white cursor-pointer"
              >
                {MODALIDADES.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#071a38] mb-2">
                Modo de cálculo
              </label>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#f1f5f9] p-1.5 border border-[#e2e6ef]">
                <button
                  type="button"
                  onClick={() => setTipoCalculo("repassar")}
                  className={`rounded-lg py-2.5 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                    tipoCalculo === "repassar"
                      ? "bg-[#071a38] text-[#f0cf7b] shadow-sm"
                      : "text-[#475569] hover:text-[#071a38]"
                  }`}
                >
                  Repassar taxa
                </button>
                <button
                  type="button"
                  onClick={() => setTipoCalculo("absorver")}
                  className={`rounded-lg py-2.5 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                    tipoCalculo === "absorver"
                      ? "bg-[#071a38] text-[#f0cf7b] shadow-sm"
                      : "text-[#475569] hover:text-[#071a38]"
                  }`}
                >
                  Absorver taxa
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 3 CARDS COMPARATIVOS INFINITEPAY */}
        <section className="grid gap-6 md:grid-cols-3">
          {planos.map((plano) => {
            const Icon = plano.icon;
            const d = plano.dados;
            const isPix = modalidade === "pix";
            return (
              <article
                key={plano.id}
                className={`relative flex flex-col justify-between rounded-3xl p-6 sm:p-7 transition-all ${
                  plano.destaque
                    ? "bg-[#071a38] text-white border border-[#d4a84b]/60 shadow-[0_24px_50px_-22px_rgba(7,26,56,0.55)]"
                    : "bg-white text-[#071a38] border border-[#e2e6ef] shadow-sm"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                          plano.destaque
                            ? "bg-gradient-to-br from-[#c29032] to-[#e8c266] text-[#071a38]"
                            : "bg-[#071a38] text-[#e8c266]"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h2
                          className={`!font-sans text-base font-bold ${
                            plano.destaque ? "text-white" : "text-[#071a38]"
                          }`}
                        >
                          {plano.titulo}
                        </h2>
                        <p
                          className={`!text-xs ${
                            plano.destaque ? "text-slate-300" : "text-[#64748b]"
                          }`}
                        >
                          {plano.subtitulo}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                        isPix
                          ? "bg-emerald-500/20 text-emerald-400"
                          : plano.destaque
                            ? "bg-[#e8c266]/20 text-[#f0cf7b]"
                            : "bg-[#f1f5f9] text-[#071a38]"
                      }`}
                    >
                      {isPix ? "GRÁTIS" : `${d.taxaPercentual.toFixed(2).replace(".", ",")}%`}
                    </span>
                  </div>

                  <div className="mt-6 space-y-4">
                    <div>
                      <span
                        className={`block text-[11px] font-bold uppercase tracking-wider ${
                          plano.destaque ? "text-[#e8c266]" : "text-[#64748b]"
                        }`}
                      >
                        {tipoCalculo === "repassar" ? "Cobrar na maquininha" : "Valor cobrado"}
                      </span>
                      <p
                        className={`mt-1 !text-3xl font-extrabold tabular-nums ${
                          plano.destaque ? "text-white" : "text-[#071a38]"
                        }`}
                      >
                        {brl(d.valorCobrar)}
                      </p>
                      {modObj.parcelas > 1 && (
                        <p
                          className={`mt-1 !text-xs font-semibold tabular-nums ${
                            plano.destaque ? "text-slate-300" : "text-[#475569]"
                          }`}
                        >
                          {modObj.parcelas}x de {brl(d.parcela)}
                        </p>
                      )}
                    </div>

                    <div
                      className={`flex items-center justify-between pt-3 border-t text-xs ${
                        plano.destaque
                          ? "border-white/10 text-slate-300"
                          : "border-[#eef1f7] text-[#475569]"
                      }`}
                    >
                      <span>Custo da taxa</span>
                      <span className="font-bold text-rose-400 tabular-nums">
                        - {brl(d.taxaReais)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 space-y-3">
                  <div
                    className={`rounded-2xl p-4 flex items-center justify-between ${
                      plano.destaque
                        ? "bg-white/8 border border-white/12"
                        : "bg-[#f7f8fb] border border-[#e5e9f2]"
                    }`}
                  >
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider ${
                        plano.destaque ? "text-slate-300" : "text-[#64748b]"
                      }`}
                    >
                      Líquido SerClin
                    </span>
                    <span
                      className={`text-lg font-extrabold tabular-nums ${
                        plano.destaque ? "text-[#f0cf7b]" : "text-emerald-700"
                      }`}
                    >
                      {brl(d.valorLiquido)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => copiarResumo(plano.id, plano.titulo, d)}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      plano.destaque
                        ? "bg-gradient-to-r from-[#c29032] to-[#e8c266] text-[#071a38] hover:brightness-105"
                        : "border border-[#cfd5e3] bg-white text-[#071a38] hover:border-[#c29032]"
                    }`}
                  >
                    {copiedKey === plano.id ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>Copiar simulação</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        {/* TABELA COMPLETA INFINITEPAY (1x A 12x) */}
        <section className="rounded-3xl border border-[#e2e6ef] bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#071a38] px-6 py-4 text-white">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#e8c266]" />
              <h2 className="!font-sans text-sm font-bold uppercase tracking-wider text-white">
                Tabela completa InfinitePay — para {brl(valor)} ({tipoCalculo === "repassar" ? "repassando taxa" : "absorvendo taxa"})
              </h2>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#e5e9f2] bg-[#f7f8fb] text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                  <th className="px-5 py-3.5">Modalidade</th>
                  <th className="px-5 py-3.5">Visa / Master</th>
                  <th className="px-5 py-3.5">Elo / Amex</th>
                  <th className="px-5 py-3.5">Nitro (Na hora)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1f7]">
                {MODALIDADES.map((m) => {
                  const vm = INFINITEPAY_TAXAS.visa_master[m.key];
                  const ea = INFINITEPAY_TAXAS.elo_amex[m.key];
                  const ni = INFINITEPAY_TAXAS.nitro[m.key];
                  const active = m.key === modalidade;
                  return (
                    <tr
                      key={m.key}
                      onClick={() => setModalidade(m.key)}
                      className={`cursor-pointer transition-colors ${
                        active ? "bg-[#fdfaf2] font-semibold" : "hover:bg-[#f8fafe]"
                      }`}
                    >
                      <td className="px-5 py-3 font-semibold text-[#071a38]">{m.label}</td>
                      <td className="px-5 py-3 tabular-nums text-[#334155]">
                        {vm === 0 ? (
                          <span className="font-bold text-emerald-600">GRÁTIS</span>
                        ) : (
                          `${vm.toFixed(2).replace(".", ",")}%`
                        )}
                      </td>
                      <td className="px-5 py-3 tabular-nums text-[#334155]">
                        {ea === 0 ? (
                          <span className="font-bold text-emerald-600">GRÁTIS</span>
                        ) : (
                          `${ea.toFixed(2).replace(".", ",")}%`
                        )}
                      </td>
                      <td className="px-5 py-3 tabular-nums text-[#334155]">
                        {ni === 0 ? (
                          <span className="font-bold text-emerald-600">GRÁTIS</span>
                        ) : (
                          `${ni.toFixed(2).replace(".", ",")}%`
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
