import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

type ColunaId = "a_fazer" | "em_andamento" | "aguardando" | "concluido";
type Prioridade = "alta" | "media" | "normal";

interface TarefaEquipe {
  id: string;
  titulo: string;
  colaborador: string;
  referencia: string;
  prazo: string;
  prioridade: Prioridade;
  coluna: ColunaId;
  criadoEm: string;
}

const COLUNAS: { id: ColunaId; label: string; dot: string }[] = [
  { id: "a_fazer", label: "A Fazer", dot: "bg-slate-400" },
  { id: "em_andamento", label: "Em Andamento", dot: "bg-blue-600" },
  { id: "aguardando", label: "Aguardando / Revisão", dot: "bg-amber-500" },
  { id: "concluido", label: "Concluído", dot: "bg-emerald-500" },
];

const STORAGE_KEY = "serclin_gestao_equipe_tarefas_v1";

function loadTarefas(): TarefaEquipe[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function GestaoEquipe() {
  const navigate = useNavigate();
  const [colaboradores, setColaboradores] = useState<string[]>([
    "Dra. Helenara Chaves",
    "Débora",
    "Prof. Ramiro Mendes",
    "Renata",
  ]);
  const [filtroColab, setFiltroColab] = useState<string>("todos");
  const [tarefas, setTarefas] = useState<TarefaEquipe[]>(() => loadTarefas());
  const [modalAberto, setModalAberto] = useState(false);

  const [titulo, setTitulo] = useState("");
  const [colaborador, setColaborador] = useState("");
  const [referencia, setReferencia] = useState("");
  const [prazo, setPrazo] = useState("");
  const [prioridade, setPrioridade] = useState<Prioridade>("media");

  useEffect(() => {
    async function carregarEquipe() {
      const { data } = await supabase.from("perfis").select("nome").order("nome");
      if (data && data.length > 0) {
        const nomes = data
          .map((p: any) => (p.nome || "").trim())
          .filter(Boolean);
        if (nomes.length > 0) {
          setColaboradores(Array.from(new Set(nomes)));
          setColaborador((prev) => prev || nomes[0]);
        }
      }
    }
    carregarEquipe();
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tarefas));
    } catch {
      // ignore storage errors
    }
  }, [tarefas]);

  const handleCriarTarefa = (e: FormEvent) => {
    e.preventDefault();
    if (!titulo.trim()) return;
    const nova: TarefaEquipe = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      titulo: titulo.trim(),
      colaborador: colaborador || colaboradores[0] || "Equipe",
      referencia: referencia.trim(),
      prazo,
      prioridade,
      coluna: "a_fazer",
      criadoEm: new Date().toISOString(),
    };
    setTarefas((prev) => [nova, ...prev]);
    setTitulo("");
    setReferencia("");
    setPrazo("");
    setPrioridade("media");
    setModalAberto(false);
    toast.success("Tarefa adicionada ao painel da equipe!");
  };

  const moverTarefa = (id: string, direcao: -1 | 1) => {
    const ordem: ColunaId[] = ["a_fazer", "em_andamento", "aguardando", "concluido"];
    setTarefas((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const idx = ordem.indexOf(t.coluna);
        const nextIdx = Math.min(ordem.length - 1, Math.max(0, idx + direcao));
        return { ...t, coluna: ordem[nextIdx] };
      })
    );
  };

  const excluirTarefa = (id: string) => {
    setTarefas((prev) => prev.filter((t) => t.id !== id));
    toast.success("Tarefa removida.");
  };

  const tarefasVisiveis =
    filtroColab === "todos"
      ? tarefas
      : tarefas.filter((t) => t.colaborador === filtroColab);

  return (
    <div className="serclin-public min-h-screen bg-[#f7f8fb] text-[#071a38] text-left">
      <header className="bg-[#071a38] text-white border-b border-[#d4a84b]/30">
        <div className="mx-auto max-w-[1320px] px-5 py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => navigate("/sistema")}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#e8c266] hover:text-white cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#e8c266]" />
              <span>Voltar ao Sistema</span>
            </button>
            <div className="flex items-center gap-3 pt-1">
              <ClipboardList className="h-7 w-7 text-[#e8c266]" />
              <div>
                <h1 className="font-editorial text-3xl font-normal text-white leading-none">
                  Gestão de Equipe &amp; Tarefas
                </h1>
                <p className="mt-1 !text-xs uppercase tracking-widest text-slate-300">
                  Acompanhamento de serviços, laudos e demandas por colaborador
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!colaborador && colaboradores.length > 0) setColaborador(colaboradores[0]);
              setModalAberto(true);
            }}
            className="serclin-btn-gold !rounded-xl !py-3 !px-5 self-start lg:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Tarefa / Serviço</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-5 py-7 space-y-6">
        {/* Filtro por colaborador */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#64748b] mr-1">
            <Users className="h-4 w-4 text-[#c29032]" /> Colaborador:
          </span>
          <button
            type="button"
            onClick={() => setFiltroColab("todos")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              filtroColab === "todos"
                ? "bg-[#071a38] text-[#f0cf7b]"
                : "bg-white border border-[#e2e6ef] text-[#475569] hover:border-[#c29032]"
            }`}
          >
            Todos ({tarefas.length})
          </button>
          {colaboradores.map((c) => {
            const count = tarefas.filter((t) => t.colaborador === c).length;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setFiltroColab(c)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  filtroColab === c
                    ? "bg-[#071a38] text-[#f0cf7b]"
                    : "bg-white border border-[#e2e6ef] text-[#475569] hover:border-[#c29032]"
                }`}
              >
                {c} ({count})
              </button>
            );
          })}
        </div>

        {/* Quadro Kanban CRM de Tarefas */}
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4 items-start">
          {COLUNAS.map((col, colIdx) => {
            const itens = tarefasVisiveis.filter((t) => t.coluna === col.id);
            return (
              <section
                key={col.id}
                className="rounded-2xl border border-[#e2e6ef] bg-white p-4 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#eef1f7]">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} />
                    <h2 className="!font-sans text-xs font-extrabold uppercase tracking-wider text-[#071a38]">
                      {col.label}
                    </h2>
                  </div>
                  <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-[11px] font-bold text-[#475569] tabular-nums">
                    {itens.length}
                  </span>
                </div>

                {itens.length === 0 ? (
                  <p className="py-6 text-center !text-xs text-[#94a3b8]">
                    Nenhuma tarefa nesta etapa.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {itens.map((t) => (
                      <article
                        key={t.id}
                        className="rounded-xl border border-[#e5e9f2] bg-[#f8fafe] p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              t.prioridade === "alta"
                                ? "bg-rose-100 text-rose-700"
                                : t.prioridade === "media"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {t.prioridade}
                          </span>
                          <button
                            type="button"
                            onClick={() => excluirTarefa(t.id)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Excluir tarefa"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <p className="!text-sm font-bold text-[#071a38] leading-snug">{t.titulo}</p>

                        {t.referencia && (
                          <p className="!text-xs text-[#475569]">Ref.: {t.referencia}</p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e5e9f2] text-[11px] text-[#475569]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#071a38]">
                            <User className="h-3 w-3 text-[#c29032]" />
                            {t.colaborador}
                          </span>
                          {t.prazo && (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Calendar className="h-3 w-3" />
                              {t.prazo.split("-").reverse().join("/")}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            disabled={colIdx === 0}
                            onClick={() => moverTarefa(t.id, -1)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e2e6ef] bg-white px-2.5 py-1 text-[10px] font-bold uppercase text-[#475569] disabled:opacity-35 hover:border-[#071a38] cursor-pointer"
                          >
                            <ChevronLeft className="h-3 w-3" /> Voltar
                          </button>
                          <button
                            type="button"
                            disabled={colIdx === COLUNAS.length - 1}
                            onClick={() => moverTarefa(t.id, 1)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#071a38] px-2.5 py-1 text-[10px] font-bold uppercase text-[#f0cf7b] disabled:opacity-35 hover:bg-[#0e2d5c] cursor-pointer"
                          >
                            {colIdx === COLUNAS.length - 2 ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" /> Concluir
                              </>
                            ) : (
                              <>
                                Avançar <ChevronRight className="h-3 w-3" />
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </main>

      {/* MODAL NOVA TAREFA */}
      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071a38]/65 p-4 backdrop-blur-sm"
          onClick={() => setModalAberto(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-editorial text-2xl font-medium text-[#071a38]">
                Nova Tarefa / Serviço
              </h2>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                className="text-slate-400 hover:text-[#071a38]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCriarTarefa} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#071a38] mb-1.5">
                  Serviço ou tarefa
                </label>
                <input
                  type="text"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex.: Revisar laudo do paciente #231"
                  className="w-full rounded-xl border border-[#cfd5e3] bg-[#f8fafe] px-4 py-3 text-sm outline-none focus:border-[#c29032] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#071a38] mb-1.5">
                  Colaborador responsável
                </label>
                <select
                  value={colaborador}
                  onChange={(e) => setColaborador(e.target.value)}
                  className="w-full rounded-xl border border-[#cfd5e3] bg-[#f8fafe] px-4 py-3 text-sm font-semibold outline-none focus:border-[#c29032] focus:bg-white"
                >
                  {colaboradores.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#071a38] mb-1.5">
                  Paciente / Empresa / Escola (opcional)
                </label>
                <input
                  type="text"
                  value={referencia}
                  onChange={(e) => setReferencia(e.target.value)}
                  placeholder="Ex.: Adelson Teixeira ou Escola X"
                  className="w-full rounded-xl border border-[#cfd5e3] bg-[#f8fafe] px-4 py-3 text-sm outline-none focus:border-[#c29032] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#071a38] mb-1.5">
                    Prioridade
                  </label>
                  <select
                    value={prioridade}
                    onChange={(e) => setPrioridade(e.target.value as Prioridade)}
                    className="w-full rounded-xl border border-[#cfd5e3] bg-[#f8fafe] px-3 py-3 text-sm font-semibold outline-none"
                  >
                    <option value="alta">Alta</option>
                    <option value="media">Média</option>
                    <option value="normal">Normal</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#071a38] mb-1.5">
                    Prazo
                  </label>
                  <input
                    type="date"
                    value={prazo}
                    onChange={(e) => setPrazo(e.target.value)}
                    className="w-full rounded-xl border border-[#cfd5e3] bg-[#f8fafe] px-3 py-3 text-sm outline-none"
                  />
                </div>
              </div>

              <button type="submit" className="serclin-btn-gold w-full !rounded-xl !py-3.5 mt-2">
                Salvar Tarefa
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
