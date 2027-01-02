import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle,
  XCircle,
  Download,
  AlertCircle,
  Users,
  Calendar,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { startOfMonth, endOfMonth, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";

interface ProfissionalResumo {
  profissional: string;
  totalAgendamentos: number;
  pacientesUnicos: number;
  presencas: number;
  faltas: number;
  agendados: number;
  taxaPresenca: number;
  valorConfirmado: number;
}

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

function isFaltaJustificada(status?: string | null): boolean {
  const s = (status || "").toLowerCase();
  return s.includes("justific");
}

function isFalta(status?: string | null): boolean {
  const s = (status || "").toLowerCase();
  return s.includes("falta") && !s.includes("justific");
}

const brl = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export function Relatorios() {
  const navigate = useNavigate();
  const agora = new Date();
  const anoAtual = agora.getFullYear();

  const [loading, setLoading] = useState(true);
  const [autorizado, setAutorizado] = useState(false);

  // Sempre inicia no mês e ano vigentes
  const [mesSelecionado, setMesSelecionado] = useState(agora.getMonth());
  const [anoSelecionado, setAnoSelecionado] = useState(anoAtual);

  const [stats, setStats] = useState({
    totalAgendados: 0,
    pacientesUnicos: 0,
    presencas: 0,
    faltas: 0,
    justificadas: 0,
    emAberto: 0,
    faturamentoConfirmado: 0,
  });

  const [porProfissional, setPorProfissional] = useState<ProfissionalResumo[]>([]);

  const anosDisponiveis = Array.from(
    new Set([anoAtual - 2, anoAtual - 1, anoAtual, anoAtual + 1])
  );

  const carregarRelatorios = async () => {
    try {
      setLoading(true);

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return navigate("/login");

      const { data: perfilLogado } = await supabase
        .from("perfis")
        .select("permissao_relatorios, cargo")
        .eq("email", user.email)
        .maybeSingle();

      const ehMaster =
        user.email?.toLowerCase() === "romulochaves77@gmail.com" ||
        perfilLogado?.cargo?.toLowerCase().includes("admin");

      if (!perfilLogado?.permissao_relatorios && !ehMaster) {
        toast.error("Acesso restrito.");
        navigate("/sistema");
        return;
      }

      setAutorizado(true);

      // Intervalo exato do mês selecionado (sem deslocamento de fuso)
      const inicio = format(startOfMonth(new Date(anoSelecionado, mesSelecionado, 1)), "yyyy-MM-dd'T'00:00:00");
      const fim = format(endOfMonth(new Date(anoSelecionado, mesSelecionado, 1)), "yyyy-MM-dd'T'23:59:59");

      const { data, error } = await supabase
        .from("agendamentos")
        .select("*")
        .gte("data_inicio", inicio)
        .lte("data_inicio", fim)
        .order("data_inicio", { ascending: true });

      if (error) throw error;

      const lista = data || [];
      const presencas = lista.filter((a) => isPresenca(a.status)).length;
      const faltas = lista.filter((a) => isFalta(a.status)).length;
      const justificadas = lista.filter((a) => isFaltaJustificada(a.status)).length;
      const emAberto = lista.length - presencas - faltas - justificadas;

      const unicosGeral = new Set<string>();
      let faturamentoConfirmado = 0;

      // Agrupamento fiel por profissional
      const mapa = new Map<
        string,
        {
          total: number;
          pacientes: Set<string>;
          presencas: number;
          faltas: number;
          agendados: number;
          valorConfirmado: number;
        }
      >();

      for (const item of lista) {
        const prof = (item.profissional_nome || "Não informado").trim();
        const chavePac = String(
          item.paciente_id || (item.paciente_nome || "sem-nome").trim().toLowerCase()
        );
        unicosGeral.add(chavePac);

        if (!mapa.has(prof)) {
          mapa.set(prof, {
            total: 0,
            pacientes: new Set(),
            presencas: 0,
            faltas: 0,
            agendados: 0,
            valorConfirmado: 0,
          });
        }
        const entry = mapa.get(prof)!;
        entry.total += 1;
        entry.pacientes.add(chavePac);

        const valor = Number(item.valor_atendimento || 0);
        if (isPresenca(item.status)) {
          entry.presencas += 1;
          entry.valorConfirmado += valor;
          faturamentoConfirmado += valor;
        } else if (isFalta(item.status) || isFaltaJustificada(item.status)) {
          entry.faltas += 1;
        } else {
          entry.agendados += 1;
        }
      }

      const resumoProfs: ProfissionalResumo[] = Array.from(mapa.entries())
        .map(([profissional, info]) => {
          const finalizados = info.presencas + info.faltas;
          return {
            profissional,
            totalAgendamentos: info.total,
            pacientesUnicos: info.pacientes.size,
            presencas: info.presencas,
            faltas: info.faltas,
            agendados: info.agendados,
            taxaPresenca: finalizados > 0 ? (info.presencas / finalizados) * 100 : 0,
            valorConfirmado: info.valorConfirmado,
          };
        })
        .sort((a, b) => b.totalAgendamentos - a.totalAgendamentos);

      setStats({
        totalAgendados: lista.length,
        pacientesUnicos: unicosGeral.size,
        presencas,
        faltas,
        justificadas,
        emAberto,
        faturamentoConfirmado,
      });
      setPorProfissional(resumoProfs);
    } catch (e) {
      console.error(e);
      toast.error("Erro ao carregar relatórios da agenda.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarRelatorios();
  }, [mesSelecionado, anoSelecionado]);

  const pct = (valor: number) =>
    stats.totalAgendados > 0 ? (valor / stats.totalAgendados) * 100 : 0;

  if (loading && !autorizado) {
    return (
      <div className="min-h-screen bg-[#f7f8fb] flex items-center justify-center font-bold text-slate-400 uppercase text-xs tracking-widest">
        Carregando relatórios da agenda...
      </div>
    );
  }

  if (!autorizado) return null;

  return (
    <div className="serclin-public min-h-screen bg-[#f7f8fb] text-[#071a38] text-left">
      <style>{`
        @media print {
          .print\\:hidden { display: none !important; }
          body { background: white; }
        }
      `}</style>

      {/* HEADER MARINHO */}
      <header className="bg-[#071a38] text-white border-b border-[#d4a84b]/30 print:hidden">
        <div className="mx-auto max-w-[1160px] px-5 py-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => navigate("/sistema")}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#e8c266] hover:text-white cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#e8c266]" />
              <span>Voltar à Agenda</span>
            </button>
            <div className="flex items-center gap-3 pt-1">
              <BarChart3 className="h-7 w-7 text-[#e8c266]" />
              <div>
                <h1 className="font-editorial text-3xl font-normal text-white leading-none">
                  Relatórios da Agenda
                </h1>
                <p className="mt-1 !text-xs uppercase tracking-widest text-slate-300">
                  {format(new Date(anoSelecionado, mesSelecionado, 1), "MMMM 'de' yyyy", {
                    locale: ptBR,
                  })}{" "}
                  • Dados fiéis à agenda em tempo real
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              className="h-10 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-bold uppercase tracking-wider text-white outline-none cursor-pointer"
              value={mesSelecionado}
              onChange={(e) => setMesSelecionado(Number(e.target.value))}
            >
              {MESES.map((mes, i) => (
                <option key={mes} value={i} className="text-[#071a38]">
                  {mes}
                </option>
              ))}
            </select>

            <select
              className="h-10 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-bold uppercase tracking-wider text-white outline-none cursor-pointer"
              value={anoSelecionado}
              onChange={(e) => setAnoSelecionado(Number(e.target.value))}
            >
              {anosDisponiveis.map((ano) => (
                <option key={ano} value={ano} className="text-[#071a38]">
                  {ano}
                </option>
              ))}
            </select>

            <Button
              onClick={() => window.print()}
              className="h-10 rounded-xl bg-gradient-to-r from-[#c29032] to-[#e8c266] text-[#071a38] font-bold uppercase text-xs px-4 hover:brightness-105"
            >
              <Download className="h-4 w-4 mr-1.5" /> PDF
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1160px] px-5 py-8 space-y-8">
        {/* KPIs GERAIS DO MÊS VIGENTE */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-[#e2e6ef] bg-white p-5 shadow-sm">
            <p className="!text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Total na Agenda
            </p>
            <p className="mt-1.5 !text-3xl font-extrabold text-[#071a38] tabular-nums">
              {stats.totalAgendados}
            </p>
            <p className="mt-1 !text-xs text-[#64748b]">
              {stats.pacientesUnicos} pacientes únicos
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <p className="!text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Presenças
            </p>
            <p className="mt-1.5 !text-3xl font-extrabold text-emerald-600 tabular-nums">
              {stats.presencas}
            </p>
            <p className="mt-1 !text-xs text-[#64748b]">{pct(stats.presencas).toFixed(1)}% do mês</p>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
            <p className="!text-[11px] font-bold uppercase tracking-wider text-rose-700">Faltas</p>
            <p className="mt-1.5 !text-3xl font-extrabold text-rose-600 tabular-nums">
              {stats.faltas + stats.justificadas}
            </p>
            <p className="mt-1 !text-xs text-[#64748b]">
              {stats.justificadas} justificadas
            </p>
          </div>

          <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
            <p className="!text-[11px] font-bold uppercase tracking-wider text-blue-700">
              Agendados
            </p>
            <p className="mt-1.5 !text-3xl font-extrabold text-blue-700 tabular-nums">
              {stats.emAberto}
            </p>
            <p className="mt-1 !text-xs text-[#64748b]">Aguardando atendimento</p>
          </div>

          <div className="rounded-2xl bg-[#071a38] p-5 text-white shadow-md border border-[#d4a84b]/40">
            <p className="!text-[11px] font-bold uppercase tracking-wider text-[#e8c266]">
              Confirmado (Agenda)
            </p>
            <p className="mt-1.5 !text-2xl font-extrabold text-white tabular-nums">
              {brl(stats.faturamentoConfirmado)}
            </p>
            <p className="mt-1 !text-xs text-slate-300">Soma das presenças</p>
          </div>
        </section>

        {/* QUANTOS PACIENTES PARA QUAL PROFISSIONAL */}
        <section className="rounded-3xl border border-[#e2e6ef] bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#071a38] px-6 py-4 text-white">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#e8c266]" />
              <h2 className="!font-sans text-sm font-bold uppercase tracking-wider text-white">
                Pacientes e Atendimentos por Profissional
              </h2>
            </div>
            <span className="text-xs text-slate-300">
              {porProfissional.length} profissionais com agenda no mês
            </span>
          </div>

          {porProfissional.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#64748b]">
              Nenhum agendamento registrado em {MESES[mesSelecionado]} de {anoSelecionado}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e5e9f2] bg-[#f7f8fb] text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                    <th className="px-5 py-3.5">Profissional</th>
                    <th className="px-5 py-3.5 text-center">Pacientes únicos</th>
                    <th className="px-5 py-3.5 text-center">Total agendado</th>
                    <th className="px-5 py-3.5 text-center">Presenças</th>
                    <th className="px-5 py-3.5 text-center">Faltas</th>
                    <th className="px-5 py-3.5 text-center">Em aberto</th>
                    <th className="px-5 py-3.5 text-right">Comparecimento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1f7]">
                  {porProfissional.map((row) => (
                    <tr key={row.profissional} className="hover:bg-[#f8fafe] transition-colors">
                      <td className="px-5 py-4 font-bold text-[#071a38] uppercase">
                        {row.profissional}
                      </td>
                      <td className="px-5 py-4 text-center">
                        <span className="inline-flex items-center rounded-full bg-[#071a38] px-3 py-1 text-xs font-bold text-[#f0cf7b] tabular-nums">
                          {row.pacientesUnicos}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-center font-bold text-[#071a38] tabular-nums">
                        {row.totalAgendamentos}
                      </td>
                      <td className="px-5 py-4 text-center font-bold text-emerald-600 tabular-nums">
                        {row.presencas}
                      </td>
                      <td className="px-5 py-4 text-center font-bold text-rose-600 tabular-nums">
                        {row.faltas}
                      </td>
                      <td className="px-5 py-4 text-center font-semibold text-blue-700 tabular-nums">
                        {row.agendados}
                      </td>
                      <td className="px-5 py-4 text-right font-bold text-[#071a38] tabular-nums">
                        {row.taxaPresenca.toFixed(0)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* DISTRIBUIÇÃO VISUAL DE STATUS */}
        <section className="rounded-3xl border border-[#e2e6ef] bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[#c29032]" />
            <h2 className="!font-sans text-sm font-bold uppercase tracking-wider text-[#071a38]">
              Distribuição dos Agendamentos no Mês
            </h2>
          </div>

          <div className="space-y-5">
            {[
              {
                label: "Presenças",
                count: stats.presencas,
                color: "bg-emerald-500",
                textColor: "text-emerald-700",
                icon: CheckCircle,
              },
              {
                label: "Agendados (a realizar)",
                count: stats.emAberto,
                color: "bg-[#071a38]",
                textColor: "text-[#071a38]",
                icon: Calendar,
              },
              {
                label: "Faltas",
                count: stats.faltas,
                color: "bg-rose-500",
                textColor: "text-rose-700",
                icon: XCircle,
              },
              {
                label: "Faltas Justificadas",
                count: stats.justificadas,
                color: "bg-amber-400",
                textColor: "text-amber-700",
                icon: AlertCircle,
              },
            ].map((bar) => {
              const Icon = bar.icon;
              return (
                <div key={bar.label} className="space-y-2">
                  <div className="flex justify-between text-xs font-bold uppercase tracking-wider">
                    <span className={`inline-flex items-center gap-1.5 ${bar.textColor}`}>
                      <Icon className="h-4 w-4" />
                      {bar.label}
                    </span>
                    <span className="text-[#475569] tabular-nums">
                      {bar.count} ({pct(bar.count).toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-full bg-[#eef1f7] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${bar.color}`}
                      style={{ width: `${pct(bar.count)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
