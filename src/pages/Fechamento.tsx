import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import {
  Activity,
  ArrowLeft,
  CheckCircle,
  CreditCard,
  Printer,
  Receipt,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { endOfMonth, format, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function isPresenca(status?: string | null): boolean {
  const s = (status || "").toLowerCase();
  return s.includes("presen") || s.includes("atendido");
}

export function Fechamento() {
  const navigate = useNavigate();
  const agora = new Date();
  const anoAtual = agora.getFullYear();

  const [autorizado, setAutorizado] = useState(false);
  const [verificando, setVerificando] = useState(true);
  const [modoPeriodo, setModoPeriodo] = useState<"mensal" | "diario">("mensal");
  const [mesSelecionado, setMesSelecionado] = useState(agora.getMonth());
  const [anoSelecionado, setAnoSelecionado] = useState(anoAtual);
  const [dataFiltro, setDataFiltro] = useState(format(agora, "yyyy-MM-dd"));

  const [entradas, setEntradas] = useState<any[]>([]);
  const [previstos, setPrevistos] = useState<any[]>([]);
  const [saidasPagas, setSaidasPagas] = useState<any[]>([]);
  const [saidasPendentes, setSaidasPendentes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Checagem estrita: APENAS ADMINISTRADOR acessa Saúde Financeira
  useEffect(() => {
    async function verificarAdmin() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        navigate("/login");
        return;
      }

      const { data: perfil } = await supabase
        .from("perfis")
        .select("cargo, permissao_auditoria")
        .eq("email", user.email)
        .maybeSingle();

      const ehAdmin =
        user.email?.toLowerCase() === "romulochaves77@gmail.com" ||
        perfil?.cargo?.toLowerCase().includes("admin");

      if (!ehAdmin) {
        toast.error("Painel Financeiro exclusivo para administradores.");
        navigate("/sistema");
        return;
      }

      setAutorizado(true);
      setVerificando(false);
    }
    verificarAdmin();
  }, [navigate]);

  const fetchDados = async () => {
    if (!autorizado) return;
    setLoading(true);
    try {
      const inicioIso =
        modoPeriodo === "mensal"
          ? format(startOfMonth(new Date(anoSelecionado, mesSelecionado, 1)), "yyyy-MM-dd'T'00:00:00")
          : `${dataFiltro}T00:00:00`;
      const fimIso =
        modoPeriodo === "mensal"
          ? format(endOfMonth(new Date(anoSelecionado, mesSelecionado, 1)), "yyyy-MM-dd'T'23:59:59")
          : `${dataFiltro}T23:59:59`;

      const inicioDate = inicioIso.slice(0, 10);
      const fimDate = fimIso.slice(0, 10);

      const [{ data: atends }, { data: desp }] = await Promise.all([
        supabase
          .from("agendamentos")
          .select("*")
          .gte("data_inicio", inicioIso)
          .lte("data_inicio", fimIso)
          .order("data_inicio", { ascending: false }),
        supabase
          .from("despesas")
          .select("*")
          .gte("data_pagamento", inicioDate)
          .lte("data_pagamento", fimDate),
      ]);

      const listaAtends = atends || [];
      setEntradas(listaAtends.filter((a) => isPresenca(a.status)));
      setPrevistos(
        listaAtends.filter((a) => !isPresenca(a.status) && !(a.status || "").toLowerCase().includes("falta"))
      );

      const listaDesp = desp || [];
      setSaidasPagas(listaDesp.filter((d) => (d.status || "").toLowerCase() === "pago"));
      setSaidasPendentes(listaDesp.filter((d) => (d.status || "").toLowerCase() !== "pago"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDados();
  }, [autorizado, modoPeriodo, mesSelecionado, anoSelecionado, dataFiltro]);

  if (verificando) {
    return (
      <div className="min-h-screen bg-[#f7f8fb] flex items-center justify-center font-bold text-slate-400 uppercase text-xs tracking-widest">
        Verificando acesso de administrador...
      </div>
    );
  }

  if (!autorizado) return null;

  const totalEntradas = entradas.reduce((acc, c) => acc + Number(c.valor_atendimento || 0), 0);
  const totalPrevisto = previstos.reduce((acc, c) => acc + Number(c.valor_atendimento || 0), 0);
  const totalSaidasPagas = saidasPagas.reduce((acc, c) => acc + Number(c.valor || 0), 0);
  const totalSaidasPendentes = saidasPendentes.reduce((acc, c) => acc + Number(c.valor || 0), 0);
  const saldoLiquido = totalEntradas - totalSaidasPagas;
  const margem = totalEntradas > 0 ? (saldoLiquido / totalEntradas) * 100 : 0;
  const ticketMedio = entradas.length > 0 ? totalEntradas / entradas.length : 0;

  const saudeStatus =
    saldoLiquido <= 0 && totalSaidasPagas > 0
      ? { label: "Atenção (Saldo Negativo)", color: "bg-rose-500/20 text-rose-300 border-rose-400/40" }
      : margem >= 30
        ? { label: "Saúde Financeira Forte", color: "bg-emerald-500/20 text-emerald-300 border-emerald-400/40" }
        : { label: "Operação Equilibrada", color: "bg-amber-500/20 text-amber-200 border-amber-400/40" };

  // Agrupamento por forma de pagamento
  const porForma = entradas.reduce<Record<string, number>>((acc, item) => {
    const forma = item.forma_pagamento || "Pix";
    acc[forma] = (acc[forma] || 0) + Number(item.valor_atendimento || 0);
    return acc;
  }, {});

  // Agrupamento por profissional
  const porProf = entradas.reduce<Record<string, { qtd: number; valor: number }>>((acc, item) => {
    const prof = item.profissional_nome || "Não informado";
    if (!acc[prof]) acc[prof] = { qtd: 0, valor: 0 };
    acc[prof].qtd += 1;
    acc[prof].valor += Number(item.valor_atendimento || 0);
    return acc;
  }, {});

  const anosDisponiveis = [anoAtual - 1, anoAtual, anoAtual + 1];

  return (
    <div className="serclin-public min-h-screen bg-[#f7f8fb] text-[#071a38] text-left">
      {/* HEADER EXECUTIVO ADMIN */}
      <header className="bg-[#071a38] text-white border-b border-[#d4a84b]/30 print:hidden">
        <div className="mx-auto max-w-[1200px] px-5 py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate("/sistema")}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#e8c266] hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#e8c266]" />
                <span>Voltar ao Sistema</span>
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4a84b]/40 bg-[#d4a84b]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#f0cf7b]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Exclusivo Administrador</span>
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${saudeStatus.color}`}>
                <Activity className="h-3.5 w-3.5" />
                <span>{saudeStatus.label}</span>
              </span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl font-normal text-white pt-1">
              Painel Financeiro <span className="serclin-gold-text">SerClin</span>
            </h1>
            <p className="!text-xs uppercase tracking-widest text-slate-300">
              {modoPeriodo === "mensal"
                ? format(new Date(anoSelecionado, mesSelecionado, 1), "MMMM 'de' yyyy", { locale: ptBR })
                : `Fechamento diário • ${dataFiltro}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-white/20 bg-white/5 p-1">
              <button
                type="button"
                onClick={() => setModoPeriodo("mensal")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase cursor-pointer ${
                  modoPeriodo === "mensal" ? "bg-[#e8c266] text-[#071a38]" : "text-slate-300"
                }`}
              >
                Mensal
              </button>
              <button
                type="button"
                onClick={() => setModoPeriodo("diario")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase cursor-pointer ${
                  modoPeriodo === "diario" ? "bg-[#e8c266] text-[#071a38]" : "text-slate-300"
                }`}
              >
                Diário
              </button>
            </div>

            {modoPeriodo === "mensal" ? (
              <>
                <select
                  value={mesSelecionado}
                  onChange={(e) => setMesSelecionado(Number(e.target.value))}
                  className="h-10 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold uppercase text-white outline-none"
                >
                  {MESES.map((m, i) => (
                    <option key={m} value={i} className="text-[#071a38]">
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={anoSelecionado}
                  onChange={(e) => setAnoSelecionado(Number(e.target.value))}
                  className="h-10 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white outline-none"
                >
                  {anosDisponiveis.map((a) => (
                    <option key={a} value={a} className="text-[#071a38]">
                      {a}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <Input
                type="date"
                value={dataFiltro}
                onChange={(e) => setDataFiltro(e.target.value)}
                className="h-10 w-44 rounded-xl border-white/20 bg-white text-[#071a38] font-bold"
              />
            )}

            <Button
              onClick={() => window.print()}
              className="h-10 rounded-xl bg-white/10 border border-white/20 text-white hover:bg-white/20"
              title="Imprimir / PDF"
            >
              <Printer className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-5 py-8 space-y-8">
        {/* KPIs DE SAÚDE FINANCEIRA */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-emerald-700">
              <span className="text-[11px] font-bold uppercase tracking-wider">Receita Confirmada</span>
              <TrendingUp className="h-4 w-4" />
            </div>
            <p className="mt-2 !text-2xl font-extrabold text-emerald-600 tabular-nums">
              {formatCurrency(totalEntradas)}
            </p>
            <p className="mt-1 !text-xs text-[#64748b]">{entradas.length} atendimentos</p>
          </div>

          <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-blue-700">
              <span className="text-[11px] font-bold uppercase tracking-wider">Receita Prevista</span>
              <Wallet className="h-4 w-4" />
            </div>
            <p className="mt-2 !text-2xl font-extrabold text-blue-700 tabular-nums">
              {formatCurrency(totalPrevisto)}
            </p>
            <p className="mt-1 !text-xs text-[#64748b]">{previstos.length} agendados</p>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-rose-700">
              <span className="text-[11px] font-bold uppercase tracking-wider">Despesas Pagas</span>
              <TrendingDown className="h-4 w-4" />
            </div>
            <p className="mt-2 !text-2xl font-extrabold text-rose-600 tabular-nums">
              {formatCurrency(totalSaidasPagas)}
            </p>
            <p className="mt-1 !text-xs text-[#64748b]">
              Pendentes: {formatCurrency(totalSaidasPendentes)}
            </p>
          </div>

          <div className="rounded-2xl bg-[#071a38] p-5 text-white shadow-md border border-[#d4a84b]/50">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#e8c266]">
              Saldo Líquido
            </span>
            <p className="mt-2 !text-2xl font-extrabold text-white tabular-nums">
              {formatCurrency(saldoLiquido)}
            </p>
            <p className="mt-1 !text-xs text-slate-300">
              Margem: {margem.toFixed(1)}%
            </p>
          </div>

          <div className="rounded-2xl border border-[#e2e6ef] bg-white p-5 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Ticket Médio
            </span>
            <p className="mt-2 !text-2xl font-extrabold text-[#071a38] tabular-nums">
              {formatCurrency(ticketMedio)}
            </p>
            <p className="mt-1 !text-xs text-[#64748b]">Por atendimento confirmado</p>
          </div>
        </section>

        {/* FORMAS DE PAGAMENTO + RECEITA POR PROFISSIONAL */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#e2e6ef] bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-[#c29032]" />
              <h2 className="!font-sans text-sm font-bold uppercase tracking-wider text-[#071a38]">
                Receita por Forma de Pagamento
              </h2>
            </div>
            {Object.keys(porForma).length === 0 ? (
              <p className="text-sm text-[#64748b] py-4">Sem entradas no período.</p>
            ) : (
              <div className="space-y-3">
                {Object.entries(porForma)
                  .sort((a, b) => b[1] - a[1])
                  .map(([forma, valor]) => {
                    const p = totalEntradas > 0 ? (valor / totalEntradas) * 100 : 0;
                    return (
                      <div key={forma} className="space-y-1.5">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="uppercase text-[#071a38]">{forma}</span>
                          <span className="tabular-nums text-[#334155]">
                            {formatCurrency(valor)} ({p.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[#eef1f7] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#071a38] to-[#c29032]"
                            style={{ width: `${p}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-[#e2e6ef] bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-emerald-600" />
              <h2 className="!font-sans text-sm font-bold uppercase tracking-wider text-[#071a38]">
                Receita Confirmada por Profissional
              </h2>
            </div>
            {Object.keys(porProf).length === 0 ? (
              <p className="text-sm text-[#64748b] py-4">Sem atendimentos confirmados no período.</p>
            ) : (
              <div className="divide-y divide-[#eef1f7]">
                {Object.entries(porProf)
                  .sort((a, b) => b[1].valor - a[1].valor)
                  .map(([prof, info]) => (
                    <div key={prof} className="flex items-center justify-between py-3 text-sm">
                      <div>
                        <p className="font-bold text-[#071a38] uppercase">{prof}</p>
                        <p className="!text-xs text-[#64748b]">{info.qtd} presenças</p>
                      </div>
                      <span className="font-extrabold text-emerald-700 tabular-nums">
                        {formatCurrency(info.valor)}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </section>

        {/* TABELAS DETALHADAS */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#e2e6ef] bg-white shadow-sm overflow-hidden">
            <div className="bg-emerald-50/70 px-6 py-4 border-b border-emerald-100 flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-emerald-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Recebimentos Confirmados ({entradas.length})
              </h3>
            </div>
            <div className="max-h-[380px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#f8fafe] border-b text-[10px] font-bold uppercase text-[#64748b]">
                  <tr>
                    <th className="px-4 py-3 text-left">Paciente</th>
                    <th className="px-4 py-3 text-center">Forma</th>
                    <th className="px-4 py-3 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1f7]">
                  {entradas.map((at) => (
                    <tr key={at.id} className="hover:bg-[#f8fafe]">
                      <td className="px-4 py-3 font-semibold text-[#071a38] uppercase">
                        {at.paciente_nome}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700 uppercase">
                          {at.forma_pagamento || "Pix"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">
                        {formatCurrency(at.valor_atendimento)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loading && entradas.length === 0 && (
                <p className="p-8 text-center text-sm text-[#64748b]">
                  Nenhum recebimento confirmado neste período.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-[#e2e6ef] bg-white shadow-sm overflow-hidden">
            <div className="bg-rose-50/70 px-6 py-4 border-b border-rose-100 flex items-center gap-2">
              <Receipt className="h-4 w-4 text-rose-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-800">
                Despesas Pagas ({saidasPagas.length})
              </h3>
            </div>
            <div className="max-h-[380px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#f8fafe] border-b text-[10px] font-bold uppercase text-[#64748b]">
                  <tr>
                    <th className="px-4 py-3 text-left">Descrição</th>
                    <th className="px-4 py-3 text-center">Forma</th>
                    <th className="px-4 py-3 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1f7]">
                  {saidasPagas.map((s) => (
                    <tr key={s.id} className="hover:bg-[#f8fafe]">
                      <td className="px-4 py-3 font-semibold text-[#071a38] uppercase">
                        {s.descricao}
                        {s.recebedor && (
                          <span className="block text-[10px] font-normal text-[#64748b]">
                            {s.recebedor}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 uppercase">
                          {s.forma_pagamento || "Pix"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-rose-600 tabular-nums">
                        {formatCurrency(s.valor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loading && saidasPagas.length === 0 && (
                <p className="p-8 text-center text-sm text-[#64748b]">
                  Nenhuma despesa paga neste período.
                </p>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
