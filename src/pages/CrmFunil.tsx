import React, { useEffect, useMemo, useState } from "react";
import {
  Home,
  RefreshCw,
  Search,
  UserPlus,
  X,
  Check,
  Plus,
  Pencil,
  MessageSquare,
  Trash2,
  ClipboardList,
  ChevronRight,
  Clock3,
  Users,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import logoSer2 from "@/assets/ser2.png";

export type CrmStage =
  | "PRIMEIRO_CONTATO"
  | "FECHAMENTO"
  | "AGENDAMENTO"
  | "CONSULTAS_CONCLUIDAS"
  | "ELABORACAO_LAUDO_30D"
  | "LAUDO_ENTREGUE";

export interface CrmContato {
  id: string;
  tenant_id: string;
  phone: string;
  responsavel_nome: string | null;
  paciente_nome: string | null;
  servico_interesse: string | null;
  perfil_clinico: string | null;
  crm_stage: CrmStage | null;
  turno_preferencia: string | null;
  sessoes_concluidas: number | null;
  sessoes_previstas: number | null;
  consultas_finalizadas_em: string | null;
  prazo_laudo_dias: number | null;
  laudo_entregue_em: string | null;
  observacoes_crm: string | null;
  last_message?: string | null;
  fechado?: boolean | null;
  opt_out_followup?: boolean | null;
  last_followup_at?: string | null;
  updated_at: string | null;
}

interface PacienteCadastrado {
  id: number | string;
  nome?: string | null;
  telefone?: string | null;
  cpf?: string | null;
  responsavel?: string | null;
  nome_responsavel?: string | null;
  servico?: string | null;
  convenio?: string | null;
}

interface RegistroAuditoria {
  id: string;
  ts: string;
  acao: string;
  alvo: string;
  detalhe: string;
  status: "OK" | "ERRO";
}

interface EtapaConfig {
  id: CrmStage;
  titulo: string;
  descricao: string;
}

const ETAPAS: EtapaConfig[] = [
  {
    id: "PRIMEIRO_CONTATO",
    titulo: "Primeiro contato",
    descricao: "Acolhimento e triagem inicial",
  },
  {
    id: "FECHAMENTO",
    titulo: "Fechamento",
    descricao: "Condição aceita e alinhamento",
  },
  {
    id: "AGENDAMENTO",
    titulo: "Agendamento",
    descricao: "Sessões e turno organizados",
  },
  {
    id: "CONSULTAS_CONCLUIDAS",
    titulo: "Consultas concluídas",
    descricao: "Testagem concluída",
  },
  {
    id: "ELABORACAO_LAUDO_30D",
    titulo: "Elaboração do laudo",
    descricao: "Acompanhamento do prazo",
  },
  {
    id: "LAUDO_ENTREGUE",
    titulo: "Laudo entregue",
    descricao: "Entrega e devolutiva",
  },
];

const ETAPAS_COM_RETOMADA_PAUSADA: CrmStage[] = [
  "AGENDAMENTO",
  "CONSULTAS_CONCLUIDAS",
  "ELABORACAO_LAUDO_30D",
  "LAUDO_ENTREGUE",
];

const TENANT_ID_PADRAO = "570e7e68-3f5a-4144-bc6d-429819e57119";
const MS_POR_DIA = 24 * 60 * 60 * 1000;

const FOCO =
  "focus:outline-none focus:ring-2 focus:ring-[#1e3a8a] focus:ring-offset-2";

function limparTelefone(fone: string | null | undefined): string {
  return String(fone || "").replace(/\D/g, "");
}

function agoraRioBranco(): string {
  return new Date().toLocaleString("pt-BR", {
    timeZone: "America/Rio_Branco",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function nomeEtapa(id: CrmStage | null | undefined): string {
  return (
    ETAPAS.find((etapa) => etapa.id === id)?.titulo ||
    "Primeiro contato"
  );
}

function calcularCronometro30Dias(
  dataInicioIso: string | null,
  prazoDias = 30,
  agoraMs = Date.now()
) {
  if (!dataInicioIso) {
    return {
      ativo: false,
      diasRestantes: prazoDias,
      diasDecorridos: 0,
      percentual: 0,
      statusLabel: "Aguardando fim das consultas",
      urgente: false,
      atrasado: false,
    };
  }

  const inicioMs = new Date(dataInicioIso).getTime();

  if (Number.isNaN(inicioMs) || prazoDias <= 0) {
    return {
      ativo: false,
      diasRestantes: prazoDias,
      diasDecorridos: 0,
      percentual: 0,
      statusLabel: "Data ou prazo inválido",
      urgente: false,
      atrasado: false,
    };
  }

  const totalMs = prazoDias * MS_POR_DIA;
  const decorridoMs = Math.max(0, agoraMs - inicioMs);
  const restanteMs = totalMs - decorridoMs;
  const diasDecorridos = Math.floor(decorridoMs / MS_POR_DIA);
  const diasRestantes = Math.ceil(restanteMs / MS_POR_DIA);
  const percentual = Math.min(
    100,
    Math.max(0, Math.round((decorridoMs / totalMs) * 100))
  );
  const atrasado = restanteMs < 0;
  const urgente = !atrasado && diasRestantes <= 5;

  const statusLabel = atrasado
    ? `Atrasado há ${Math.abs(diasRestantes)} dia(s)`
    : `${diasRestantes} dia(s) restante(s)`;

  return {
    ativo: true,
    diasRestantes,
    diasDecorridos,
    percentual,
    statusLabel,
    urgente,
    atrasado,
  };
}

interface CardContatoCrmProps {
  contato: CrmContato;
  etapaId: CrmStage;
  agoraMs: number;
  salvando: boolean;
  onAtualizarSessoes: (contato: CrmContato, novasSessoes: number) => void;
  onAtualizarEtapa: (contato: CrmContato, novaEtapa: CrmStage) => void;
  onAbrirEdicao: (contato: CrmContato) => void;
  onAbrirConversa: (contato: CrmContato) => void;
  onExcluirContato: (contato: CrmContato) => void;
  onAlternarRetomada: (contato: CrmContato) => void;
}

function CardContatoCrm({
  contato,
  etapaId,
  agoraMs,
  salvando,
  onAtualizarSessoes,
  onAtualizarEtapa,
  onAbrirEdicao,
  onAbrirConversa,
  onExcluirContato,
  onAlternarRetomada,
}: CardContatoCrmProps) {
  const etapaIdx = ETAPAS.findIndex((etapa) => etapa.id === etapaId);
  const proximaEtapa = ETAPAS[etapaIdx + 1];
  const sessoesFeitas = contato.sessoes_concluidas || 0;
  const sessoesTotal = contato.sessoes_previstas || 8;
  const sessoesCompletas = sessoesFeitas >= sessoesTotal;
  const retomadaPausada = Boolean(
    contato.fechado || contato.opt_out_followup
  );
  const telefoneLimpo = limparTelefone(contato.phone);
  const prazo = contato.prazo_laudo_dias || 30;

  const timer = calcularCronometro30Dias(
    contato.consultas_finalizadas_em,
    prazo,
    agoraMs
  );

  const sugestoes: Record<CrmStage, string> = {
    PRIMEIRO_CONTATO: "Acolher, entender a necessidade e registrar o próximo passo.",
    FECHAMENTO: "Confirmar o alinhamento e encaminhar para agendamento.",
    AGENDAMENTO: "Registrar as sessões realizadas.",
    CONSULTAS_CONCLUIDAS: "Acompanhar o andamento do laudo.",
    ELABORACAO_LAUDO_30D: "Conferir o prazo e registrar a entrega.",
    LAUDO_ENTREGUE: "Atendimento concluído.",
  };

  const executarAcaoPrincipal = () => {
    if (salvando) return;

    if (etapaId === "AGENDAMENTO") {
      if (sessoesCompletas) {
        onAtualizarEtapa(contato, "CONSULTAS_CONCLUIDAS");
      } else {
        onAtualizarSessoes(contato, sessoesFeitas + 1);
      }
      return;
    }

    if (proximaEtapa) {
      onAtualizarEtapa(contato, proximaEtapa.id);
    }
  };

  const textoAcaoPrincipal =
    etapaId === "AGENDAMENTO"
      ? sessoesCompletas
        ? "Confirmar conclusão das consultas"
        : "Registrar uma sessão"
      : proximaEtapa
        ? `Avançar para ${proximaEtapa.titulo}`
        : "Etapa concluída";

  const classePrazo = timer.atrasado
    ? "border-red-200 bg-red-50 text-red-900"
    : timer.urgente
      ? "border-amber-200 bg-amber-50 text-amber-950"
      : "border-slate-200 bg-slate-50 text-slate-800";

  const barraPrazo = timer.atrasado
    ? "bg-red-600"
    : timer.urgente
      ? "bg-amber-500"
      : "bg-[#1e3a8a]";

  return (
    <article
      className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition hover:border-slate-300 hover:shadow-md ${
        salvando ? "opacity-70" : ""
      }`}
      aria-busy={salvando}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-bold tracking-tight text-slate-900">
              {contato.paciente_nome || "Paciente sem nome"}
            </h3>

            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                retomadaPausada
                  ? "bg-slate-100 text-slate-600"
                  : "bg-emerald-50 text-emerald-800"
              }`}
            >
              {retomadaPausada ? "Retomada pausada" : "Retomada ativa"}
            </span>

            {timer.atrasado && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                Prazo atrasado
              </span>
            )}

            {!timer.atrasado && timer.urgente && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                Prazo próximo
              </span>
            )}
          </div>

          <p className="mt-1 text-sm text-slate-500">
            Responsável:{" "}
            <span className="font-medium text-slate-700">
              {contato.responsavel_nome || "Não informado"}
            </span>
          </p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1e3a8a]">
          {nomeEtapa(etapaId)}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="rounded-xl border border-slate-100 bg-[#fafbfc] p-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Próxima ação sugerida
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
            {sugestoes[etapaId]}
          </p>

          {contato.servico_interesse && (
            <p className="mt-2 text-xs text-slate-500">
              Serviço:{" "}
              <span className="font-medium text-slate-700">
                {contato.servico_interesse}
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onAbrirConversa(contato)}
            className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 ${FOCO}`}
            aria-label={`Ver conversa de ${
              contato.responsavel_nome || contato.phone
            }`}
          >
            <MessageSquare size={15} />
            Conversa
          </button>

          {telefoneLimpo &&
            !telefoneLimpo.startsWith("pac") &&
            !telefoneLimpo.startsWith("manual") && (
              <a
                href={`https://wa.me/${telefoneLimpo}`}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 ${FOCO}`}
              >
                WhatsApp
              </a>
            )}
        </div>
      </div>

      {(etapaId === "AGENDAMENTO" ||
        timer.ativo ||
        etapaId === "CONSULTAS_CONCLUIDAS" ||
        etapaId === "ELABORACAO_LAUDO_30D") && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {etapaId === "AGENDAMENTO" && (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  Sessões realizadas
                </span>
                <span className="text-sm font-bold text-[#1e3a8a]">
                  {sessoesFeitas}
                  <span className="font-medium text-slate-400">
                    {" "}
                    / {sessoesTotal}
                  </span>
                </span>
              </div>

              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-label="Progresso das sessões"
                aria-valuemin={0}
                aria-valuemax={sessoesTotal}
                aria-valuenow={Math.min(sessoesFeitas, sessoesTotal)}
              >
                <div
                  className="h-full rounded-full bg-[#1e3a8a] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((sessoesFeitas / sessoesTotal) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {timer.ativo && (
            <div className={`rounded-xl border p-3 ${classePrazo}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Clock3 size={13} />
                  Prazo do laudo
                </span>
                <span className="text-xs font-bold">
                  {timer.statusLabel}
                </span>
              </div>

              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/80">
                <div
                  className={`h-full rounded-full transition-all ${barraPrazo}`}
                  style={{ width: `${timer.percentual}%` }}
                />
              </div>

              <p className="mt-1.5 text-[10px] opacity-80">
                {timer.diasDecorridos} dia(s) desde a conclusão das consultas.
              </p>
            </div>
          )}
        </div>
      )}

      {contato.laudo_entregue_em && (
        <p className="mt-3 text-xs font-medium text-emerald-700">
          Laudo entregue em{" "}
          {new Date(contato.laudo_entregue_em).toLocaleDateString("pt-BR")}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          disabled={
            salvando ||
            (!proximaEtapa && etapaId !== "AGENDAMENTO")
          }
          onClick={executarAcaoPrincipal}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1e3a8a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#172f70] disabled:cursor-not-allowed disabled:opacity-50 ${FOCO}`}
        >
          {salvando ? "Salvando…" : textoAcaoPrincipal}
          {!salvando && <ChevronRight size={16} />}
        </button>

        <details className="group">
          <summary
            className={`flex min-h-11 cursor-pointer list-none items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 ${FOCO}`}
          >
            Mais opções
          </summary>

          <div className="mt-2 space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div>
              <label
                htmlFor={`etapa-${contato.id}`}
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Mover para outra etapa
              </label>
              <select
                id={`etapa-${contato.id}`}
                disabled={salvando}
                value={etapaId}
                onChange={(e) =>
                  onAtualizarEtapa(
                    contato,
                    e.target.value as CrmStage
                  )
                }
                className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 ${FOCO}`}
              >
                {ETAPAS.map((etapa) => (
                  <option key={etapa.id} value={etapa.id}>
                    {etapa.titulo}
                  </option>
                ))}
              </select>
            </div>

            {etapaId === "AGENDAMENTO" && (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-2.5">
                <span className="text-xs text-slate-600">
                  Ajustar sessões realizadas
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={salvando || sessoesFeitas <= 0}
                    onClick={() =>
                      onAtualizarSessoes(contato, sessoesFeitas - 1)
                    }
                    aria-label="Remover uma sessão"
                    className={`h-8 w-8 rounded-lg border border-slate-200 bg-white text-sm font-bold text-slate-700 disabled:opacity-40 ${FOCO}`}
                  >
                    −
                  </button>

                  <span className="min-w-6 text-center text-xs font-bold">
                    {sessoesFeitas}
                  </span>

                  <button
                    type="button"
                    disabled={salvando || sessoesFeitas >= sessoesTotal}
                    onClick={() =>
                      onAtualizarSessoes(contato, sessoesFeitas + 1)
                    }
                    aria-label="Adicionar uma sessão"
                    className={`h-8 w-8 rounded-lg bg-[#1e3a8a] text-sm font-bold text-white disabled:opacity-40 ${FOCO}`}
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                  retomadaPausada
                    ? "bg-slate-100 text-slate-600"
                    : "bg-emerald-50 text-emerald-800"
                }`}
              >
                {retomadaPausada
                  ? "Retomada pausada"
                  : "Retomada ativa"}
              </span>

              <button
                type="button"
                disabled={salvando}
                onClick={() => onAlternarRetomada(contato)}
                className={`rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 ${FOCO}`}
              >
                {retomadaPausada ? "Reativar" : "Pausar retomada"}
              </button>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => onAbrirEdicao(contato)}
                className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 ${FOCO}`}
              >
                <Pencil size={13} />
                Editar cadastro
              </button>

              <button
                type="button"
                disabled={salvando}
                onClick={() => onExcluirContato(contato)}
                className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 ${FOCO}`}
              >
                <Trash2 size={13} />
                Excluir
              </button>
            </div>
          </div>
        </details>
      </div>
    </article>
  );
}

export function CrmFunil() {
  const [contatos, setContatos] = useState<CrmContato[]>([]);
  const [loading, setLoading] = useState(true);
  const [erroTela, setErroTela] = useState("");
  const [mensagem, setMensagem] = useState("");

  const [busca, setBusca] = useState("");
  const [etapaFiltro, setEtapaFiltro] = useState<string>(
    "PRIMEIRO_CONTATO"
  );
  const [agoraMs, setAgoraMs] = useState(Date.now());
  const [salvandoId, setSalvandoId] = useState<string | null>(null);

  const [auditoriaLogs, setAuditoriaLogs] = useState<
    RegistroAuditoria[]
  >([]);
  const [modalAuditoriaAberto, setModalAuditoriaAberto] =
    useState(false);

  const [modalPacientesAberto, setModalPacientesAberto] =
    useState(false);
  const [pacientesCadastrados, setPacientesCadastrados] = useState<
    PacienteCadastrado[]
  >([]);
  const [carregandoPacientes, setCarregandoPacientes] =
    useState(false);
  const [buscaPacienteModal, setBuscaPacienteModal] = useState("");
  const [etapaDestinoImport, setEtapaDestinoImport] =
    useState<CrmStage>("AGENDAMENTO");
  const [selecionadosIds, setSelecionadosIds] = useState<
    Record<string, boolean>
  >({});
  const [salvandoImportacao, setSalvandoImportacao] =
    useState(false);

  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const [novoCard, setNovoCard] = useState({
    paciente_nome: "",
    responsavel_nome: "",
    phone: "",
    servico_interesse: "Avaliação Neuropsicológica",
    crm_stage: "AGENDAMENTO" as CrmStage,
  });

  const [cardEditando, setCardEditando] =
    useState<CrmContato | null>(null);
  const [buscaVinculoEdicao, setBuscaVinculoEdicao] = useState("");
  const [formEdicao, setFormEdicao] = useState({
    responsavel_nome: "",
    paciente_nome: "",
    phone: "",
    servico_interesse: "",
    eOProprio: false,
  });
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);

  const [cardConversa, setCardConversa] =
    useState<CrmContato | null>(null);
  const [mensagensConversa, setMensagensConversa] = useState<string[]>(
    []
  );
  const [carregandoConversa, setCarregandoConversa] = useState(false);
  const [erroConversa, setErroConversa] = useState("");

  useEffect(() => {
    const intervalo = window.setInterval(
      () => setAgoraMs(Date.now()),
      60_000
    );

    return () => window.clearInterval(intervalo);
  }, []);

  useEffect(() => {
    if (!mensagem) return;

    const timeout = window.setTimeout(() => setMensagem(""), 4000);
    return () => window.clearTimeout(timeout);
  }, [mensagem]);

  function notificar(texto: string) {
    setMensagem(texto);
  }

  function registrarAuditoria(
    acao: string,
    alvo: string,
    detalhe: string,
    status: "OK" | "ERRO" = "OK"
  ) {
    const entrada: RegistroAuditoria = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ts: agoraRioBranco(),
      acao,
      alvo,
      detalhe,
      status,
    };

    setAuditoriaLogs((prev) => [entrada, ...prev].slice(0, 300));
  }

  async function carregarContatos() {
    setLoading(true);
    setErroTela("");

    try {
      const { data, error } = await supabase
        .from("sara_contacts")
        .select("*")
        .order("updated_at", { ascending: false });

      if (error) throw error;

      const lista = Array.isArray(data) ? (data as CrmContato[]) : [];
      setContatos(lista);

      registrarAuditoria(
        "CARREGAR_ESTEIRA",
        "sara_contacts",
        `${lista.length} atendimento(s) carregado(s).`,
        "OK"
      );
    } catch (error) {
      const detalhe =
        error instanceof Error
          ? error.message
          : "Falha ao carregar os dados.";

      setErroTela(
        "Não foi possível carregar os atendimentos. Tente atualizar."
      );
      registrarAuditoria(
        "CARREGAR_ESTEIRA",
        "sara_contacts",
        detalhe,
        "ERRO"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void carregarContatos();
  }, []);

  async function persistirPatchContato(
    contatoId: string,
    patch: Partial<CrmContato> & { updated_at: string },
    acaoAuditoria = "ATUALIZAR_CARD",
    detalheAuditoria = "Campos atualizados."
  ): Promise<boolean> {
    setSalvandoId(contatoId);

    const contatoAtual = contatos.find(
      (contato) => contato.id === contatoId
    );
    const nomeAlvo =
      contatoAtual?.paciente_nome ||
      contatoAtual?.responsavel_nome ||
      contatoAtual?.phone ||
      contatoId;

    try {
      const { error } = await supabase
        .from("sara_contacts")
        .update(patch)
        .eq("id", contatoId);

      if (error) throw error;

      setContatos((prev) =>
        prev.map((item) =>
          item.id === contatoId ? { ...item, ...patch } : item
        )
      );

      registrarAuditoria(
        acaoAuditoria,
        nomeAlvo,
        detalheAuditoria,
        "OK"
      );
      notificar("Alteração salva.");
      return true;
    } catch (error) {
      const detalhe =
        error instanceof Error
          ? error.message
          : "Falha ao salvar a alteração.";

      registrarAuditoria(
        acaoAuditoria,
        nomeAlvo,
        detalhe,
        "ERRO"
      );
      notificar("Não foi possível salvar. Tente novamente.");
      return false;
    } finally {
      setSalvandoId(null);
    }
  }

  async function atualizarEtapa(
    contato: CrmContato,
    novaEtapa: CrmStage
  ) {
    if ((contato.crm_stage || "PRIMEIRO_CONTATO") === novaEtapa) {
      return;
    }

    const agoraIso = new Date().toISOString();
    const patch: Partial<CrmContato> & { updated_at: string } = {
      crm_stage: novaEtapa,
      updated_at: agoraIso,
    };

    if (ETAPAS_COM_RETOMADA_PAUSADA.includes(novaEtapa)) {
      patch.fechado = true;
      patch.opt_out_followup = true;
    }

    if (
      (novaEtapa === "CONSULTAS_CONCLUIDAS" ||
        novaEtapa === "ELABORACAO_LAUDO_30D") &&
      !contato.consultas_finalizadas_em
    ) {
      patch.consultas_finalizadas_em = agoraIso;
    }

    if (
      novaEtapa === "LAUDO_ENTREGUE" &&
      !contato.laudo_entregue_em
    ) {
      patch.laudo_entregue_em = agoraIso;
    }

    await persistirPatchContato(
      contato.id,
      patch,
      "MOVER_ETAPA",
      `Etapa: ${nomeEtapa(
        contato.crm_stage
      )} → ${nomeEtapa(novaEtapa)}.`
    );
  }

  async function atualizarSessoes(
    contato: CrmContato,
    novasSessoes: number
  ) {
    const previstas = contato.sessoes_previstas || 8;
    const valorLimpo = Math.min(
      previstas,
      Math.max(0, novasSessoes)
    );
    const agoraIso = new Date().toISOString();

    const patch: Partial<CrmContato> & { updated_at: string } = {
      sessoes_concluidas: valorLimpo,
      updated_at: agoraIso,
    };

    const etapasIniciais = new Set<CrmStage>([
      "PRIMEIRO_CONTATO",
      "FECHAMENTO",
      "AGENDAMENTO",
    ]);

    if (
      valorLimpo >= previstas &&
      !contato.consultas_finalizadas_em
    ) {
      patch.consultas_finalizadas_em = agoraIso;
      patch.fechado = true;
      patch.opt_out_followup = true;

      if (
        !contato.crm_stage ||
        etapasIniciais.has(contato.crm_stage)
      ) {
        patch.crm_stage = "CONSULTAS_CONCLUIDAS";
      }
    }

    await persistirPatchContato(
      contato.id,
      patch,
      "ATUALIZAR_SESSOES",
      `Sessões concluídas: ${valorLimpo}/${previstas}.`
    );
  }

  async function alternarRetomada(contato: CrmContato) {
    const pausada = Boolean(
      contato.fechado || contato.opt_out_followup
    );
    const novoValor = !pausada;

    await persistirPatchContato(
      contato.id,
      {
        fechado: novoValor,
        opt_out_followup: novoValor,
        updated_at: new Date().toISOString(),
      },
      novoValor ? "PAUSAR_RETOMADA" : "REATIVAR_RETOMADA",
      novoValor
        ? "Retomada pausada para este contato."
        : "Retomada reativada para este contato."
    );
  }

  async function excluirContato(contato: CrmContato) {
    const alvo =
      contato.paciente_nome ||
      contato.responsavel_nome ||
      contato.phone ||
      contato.id;

    const confirmou = window.confirm(
      `Deseja realmente excluir "${alvo}" da esteira do CRM?`
    );

    if (!confirmou) return;

    setSalvandoId(contato.id);

    try {
      const { error } = await supabase
        .from("sara_contacts")
        .delete()
        .eq("id", contato.id);

      if (error) throw error;

      setContatos((prev) =>
        prev.filter((item) => item.id !== contato.id)
      );

      registrarAuditoria(
        "EXCLUIR_CARD",
        alvo,
        `Atendimento removido da etapa ${nomeEtapa(contato.crm_stage)}.`,
        "OK"
      );
      notificar("Atendimento removido da esteira.");
    } catch (error) {
      const detalhe =
        error instanceof Error
          ? error.message
          : "Falha ao excluir o atendimento.";

      registrarAuditoria("EXCLUIR_CARD", alvo, detalhe, "ERRO");
      notificar("Não foi possível excluir. Tente novamente.");
    } finally {
      setSalvandoId(null);
    }
  }

  async function abrirEdicaoCard(contato: CrmContato) {
    setCardEditando(contato);
    setBuscaVinculoEdicao("");

    const pacienteAtual = contato.paciente_nome || "";
    const responsavelAtual = contato.responsavel_nome || "";
    const ehProprio =
      pacienteAtual.toLowerCase() === "o próprio" ||
      pacienteAtual.toLowerCase() === "o proprio" ||
      (Boolean(responsavelAtual) &&
        responsavelAtual.toLowerCase() === pacienteAtual.toLowerCase());

    setFormEdicao({
      responsavel_nome:
        responsavelAtual === "Contato sem nome" ? "" : responsavelAtual,
      paciente_nome:
        pacienteAtual === "Não informado" ? "" : pacienteAtual,
      phone: contato.phone || "",
      servico_interesse: contato.servico_interesse || "",
      eOProprio: ehProprio,
    });

    if (pacientesCadastrados.length === 0) {
      try {
        const { data, error } = await supabase
          .from("pacientes")
          .select("id, nome, telefone, cpf, responsavel, nome_responsavel, servico, convenio")
          .order("nome", { ascending: true })
          .limit(300);

        if (error) throw error;

        if (Array.isArray(data)) {
          setPacientesCadastrados(data as PacienteCadastrado[]);
        }
      } catch {
        notificar("Não foi possível carregar os pacientes cadastrados.");
      }
    }
  }

  function aplicarVinculoPaciente(paciente: PacienteCadastrado) {
    const nomePac = String(paciente.nome || "").trim();
    const fonePac = limparTelefone(paciente.telefone);
    const respPac =
      String(paciente.responsavel || paciente.nome_responsavel || "").trim();

    setFormEdicao((prev) => ({
      ...prev,
      paciente_nome: nomePac || prev.paciente_nome,
      responsavel_nome: respPac || prev.responsavel_nome || nomePac,
      phone: fonePac || prev.phone,
      servico_interesse:
        paciente.servico || paciente.convenio || prev.servico_interesse,
      eOProprio: false,
    }));

    notificar(`Vinculado a ${nomePac || "paciente"}. Revise e salve.`);
  }

  function vincularPorNumeroInformado() {
    const digitos = limparTelefone(formEdicao.phone);
    if (!digitos) {
      notificar("Digite um número de telefone para buscar.");
      return;
    }

    const match = pacientesCadastrados.find((p) => {
      const fone = limparTelefone(p.telefone);
      return (
        fone &&
        (fone === digitos ||
          fone.endsWith(digitos.slice(-8)) ||
          digitos.endsWith(fone.slice(-8)))
      );
    });

    if (match) {
      aplicarVinculoPaciente(match);
    } else {
      setBuscaVinculoEdicao(digitos);
      notificar("Nenhum paciente encontrado com esse número exato; filtrado na lista.");
    }
  }

  async function salvarEdicaoCard(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    if (!cardEditando) return;

    setSalvandoEdicao(true);

    try {
      const responsavelLimpo =
        formEdicao.responsavel_nome.trim() || null;

      const pacienteLimpo = formEdicao.eOProprio
        ? responsavelLimpo ||
          formEdicao.paciente_nome.trim() ||
          "o próprio"
        : formEdicao.paciente_nome.trim() || null;

      const telefoneLimpo =
        limparTelefone(formEdicao.phone) || cardEditando.phone;

      const patch = {
        responsavel_nome: responsavelLimpo,
        paciente_nome: pacienteLimpo,
        phone: telefoneLimpo,
        servico_interesse:
          formEdicao.servico_interesse.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const salvo = await persistirPatchContato(
        cardEditando.id,
        patch,
        "EDITAR_VINCULO",
        `Cadastro atualizado. Paciente: "${pacienteLimpo || "-"}" | Tel: "${telefoneLimpo}".`
      );

      if (salvo) setCardEditando(null);
    } finally {
      setSalvandoEdicao(false);
    }
  }

  async function abrirConversaCard(contato: CrmContato) {
    setCardConversa(contato);
    setMensagensConversa([]);
    setErroConversa("");
    setCarregandoConversa(true);

    try {
      const telefoneLimpo = limparTelefone(contato.phone);
      const linhas: string[] = [];

      if (
        telefoneLimpo &&
        !telefoneLimpo.startsWith("pac") &&
        !telefoneLimpo.startsWith("manual")
      ) {
        const { data: rows, error } = await supabase
          .from("n8n_chat_histories")
          .select("id, session_id, message")
          .ilike("session_id", `%${telefoneLimpo.slice(-8)}%`)
          .order("id", { ascending: true })
          .limit(100);

        if (error) throw error;

        if (Array.isArray(rows)) {
          for (const row of rows) {
            let mensagemObj: any = row.message;

            if (typeof mensagemObj === "string") {
              try {
                mensagemObj = JSON.parse(mensagemObj);
              } catch {
                mensagemObj = { content: mensagemObj };
              }
            }

            const tipo = mensagemObj?.type || mensagemObj?.role || "";
            const conteudo = String(
              mensagemObj?.content ?? mensagemObj?.text ?? ""
            )
              .replace(/\|\|[\s\S]*?\|\|/g, "")
              .trim();

            if (!conteudo) continue;

            const autor =
              tipo === "ai" ||
              tipo === "assistant" ||
              tipo === "bot"
                ? "Sara"
                : "Contato";

            linhas.push(`${autor}: ${conteudo}`);
          }
        }
      }

      if (linhas.length === 0 && contato.last_message) {
        linhas.push(`Última mensagem: ${contato.last_message}`);
      }

      setMensagensConversa(linhas);
      registrarAuditoria(
        "VER_CONVERSA",
        contato.responsavel_nome || contato.phone || contato.id,
        `${linhas.length} mensagem(ns) carregada(s).`,
        "OK"
      );
    } catch (error) {
      const detalhe =
        error instanceof Error
          ? error.message
          : "Falha ao carregar a conversa.";

      setErroConversa("Não foi possível carregar o histórico.");
      registrarAuditoria(
        "VER_CONVERSA",
        contato.responsavel_nome || contato.phone || contato.id,
        detalhe,
        "ERRO"
      );
    } finally {
      setCarregandoConversa(false);
    }
  }

  async function abrirModalPesquisaPacientes() {
    setModalPacientesAberto(true);
    setBuscaPacienteModal("");
    setSelecionadosIds({});
    setCarregandoPacientes(true);

    try {
      const { data, error } = await supabase
        .from("pacientes")
        .select("*")
        .order("nome", { ascending: true })
        .limit(300);

      if (error) throw error;

      if (Array.isArray(data)) {
        setPacientesCadastrados(data as PacienteCadastrado[]);
      }
    } catch {
      notificar("Não foi possível carregar a lista de pacientes.");
    } finally {
      setCarregandoPacientes(false);
    }
  }

  function jaEstaNoCrm(paciente: PacienteCadastrado): boolean {
    const telefone = limparTelefone(paciente.telefone);
    const nome = String(paciente.nome || "").trim().toLowerCase();

    return contatos.some((contato) => {
      const telefoneCrm = limparTelefone(contato.phone);
      const nomeCrm = String(contato.paciente_nome || "")
        .trim()
        .toLowerCase();

      if (telefone && telefoneCrm && telefone === telefoneCrm) {
        return true;
      }

      return Boolean(nome && nomeCrm && nome === nomeCrm);
    });
  }

  function montarRegistroCrm(
    paciente: PacienteCadastrado,
    etapaDestino: CrmStage,
    agoraIso: string
  ): Partial<CrmContato> {
    const nomePaciente =
      String(paciente.nome || "").trim() || "Não informado";
    const telefone = limparTelefone(paciente.telefone);

    const etapaComLaudo =
      etapaDestino === "CONSULTAS_CONCLUIDAS" ||
      etapaDestino === "ELABORACAO_LAUDO_30D";

    const retomadaPausada =
      ETAPAS_COM_RETOMADA_PAUSADA.includes(etapaDestino);

    return {
      tenant_id: TENANT_ID_PADRAO,
      phone: telefone || `pac-${paciente.id}-${Date.now()}`,
      responsavel_nome:
        paciente.responsavel ||
        paciente.nome_responsavel ||
        nomePaciente,
      paciente_nome: nomePaciente,
      servico_interesse:
        paciente.servico ||
        paciente.convenio ||
        "Avaliação / Atendimento Clínico",
      perfil_clinico: "GERAL",
      crm_stage: etapaDestino,
      fechado: retomadaPausada,
      opt_out_followup: retomadaPausada,
      sessoes_concluidas: etapaComLaudo ? 8 : 1,
      sessoes_previstas: 8,
      consultas_finalizadas_em: etapaComLaudo ? agoraIso : null,
      prazo_laudo_dias: 30,
      updated_at: agoraIso,
    };
  }

  async function importarSelecionados() {
    const escolhidos = pacientesCadastrados.filter(
      (paciente) =>
        selecionadosIds[String(paciente.id)] &&
        !jaEstaNoCrm(paciente)
    );

    if (escolhidos.length === 0) {
      notificar("Selecione pacientes que ainda não estão no CRM.");
      return;
    }

    setSalvandoImportacao(true);

    try {
      const agoraIso = new Date().toISOString();
      const registros = escolhidos.map((paciente) =>
        montarRegistroCrm(paciente, etapaDestinoImport, agoraIso)
      );

      const nomes = escolhidos
        .map((paciente) => paciente.nome || `ID ${paciente.id}`)
        .join(", ");

      const { data, error } = await supabase
        .from("sara_contacts")
        .insert(registros)
        .select("*");

      if (error) throw error;

      if (Array.isArray(data)) {
        setContatos((prev) => [...(data as CrmContato[]), ...prev]);
      }

      registrarAuditoria(
        "IMPORTAR_PACIENTES",
        nomes,
        `${escolhidos.length} paciente(s) importado(s) para ${nomeEtapa(etapaDestinoImport)}.`,
        "OK"
      );

      setModalPacientesAberto(false);
      notificar(`${escolhidos.length} paciente(s) importado(s).`);
    } catch (error) {
      const detalhe =
        error instanceof Error
          ? error.message
          : "Falha ao importar pacientes.";

      registrarAuditoria(
        "IMPORTAR_PACIENTES",
        "Pacientes selecionados",
        detalhe,
        "ERRO"
      );
      notificar("Não foi possível importar. Confira os dados e tente novamente.");
    } finally {
      setSalvandoImportacao(false);
    }
  }

  async function criarCardManual(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!novoCard.paciente_nome.trim()) {
      notificar("Informe o nome do paciente.");
      return;
    }

    setSalvandoNovo(true);

    try {
      const agoraIso = new Date().toISOString();
      const telefone =
        limparTelefone(novoCard.phone) || `manual-${Date.now()}`;

      const etapaComLaudo =
        novoCard.crm_stage === "CONSULTAS_CONCLUIDAS" ||
        novoCard.crm_stage === "ELABORACAO_LAUDO_30D";

      const retomadaPausada =
        ETAPAS_COM_RETOMADA_PAUSADA.includes(novoCard.crm_stage);

      const payload: Partial<CrmContato> = {
        tenant_id: TENANT_ID_PADRAO,
        phone: telefone,
        responsavel_nome:
          novoCard.responsavel_nome.trim() ||
          novoCard.paciente_nome.trim(),
        paciente_nome: novoCard.paciente_nome.trim(),
        servico_interesse:
          novoCard.servico_interesse.trim() || "Atendimento Clínico",
        perfil_clinico: "GERAL",
        crm_stage: novoCard.crm_stage,
        fechado: retomadaPausada,
        opt_out_followup: retomadaPausada,
        sessoes_concluidas: etapaComLaudo ? 8 : 0,
        sessoes_previstas: 8,
        consultas_finalizadas_em: etapaComLaudo ? agoraIso : null,
        prazo_laudo_dias: 30,
        updated_at: agoraIso,
      };

      const { data, error } = await supabase
        .from("sara_contacts")
        .insert([payload])
        .select("*");

      if (error) throw error;

      if (Array.isArray(data) && data[0]) {
        setContatos((prev) => [data[0] as CrmContato, ...prev]);
      }

      registrarAuditoria(
        "CRIAR_CARD",
        payload.paciente_nome || telefone,
        `Atendimento adicionado em ${nomeEtapa(novoCard.crm_stage)}.`,
        "OK"
      );

      setModalNovoAberto(false);
      setNovoCard({
        paciente_nome: "",
        responsavel_nome: "",
        phone: "",
        servico_interesse: "Avaliação Neuropsicológica",
        crm_stage: "AGENDAMENTO",
      });
      notificar("Atendimento adicionado à esteira.");
    } catch (error) {
      const detalhe =
        error instanceof Error
          ? error.message
          : "Falha ao criar atendimento.";

      registrarAuditoria(
        "CRIAR_CARD",
        novoCard.paciente_nome || "Novo atendimento",
        detalhe,
        "ERRO"
      );
      notificar("Não foi possível adicionar. Confira os dados e tente novamente.");
    } finally {
      setSalvandoNovo(false);
    }
  }

  const contatosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return contatos.filter((contato) => {
      const etapaAtual =
        contato.crm_stage || "PRIMEIRO_CONTATO";

      const correspondeEtapa =
        etapaFiltro === "TODAS" || etapaAtual === etapaFiltro;

      if (!correspondeEtapa) return false;
      if (!termo) return true;

      return (
        (contato.responsavel_nome || "").toLowerCase().includes(termo) ||
        (contato.paciente_nome || "").toLowerCase().includes(termo) ||
        (contato.phone || "").toLowerCase().includes(termo) ||
        (contato.servico_interesse || "").toLowerCase().includes(termo)
      );
    });
  }, [contatos, busca, etapaFiltro]);

  const pacientesVinculoFiltrados = useMemo(() => {
    const termo = buscaVinculoEdicao.trim().toLowerCase();
    if (!termo) return pacientesCadastrados.slice(0, 40);
    const digitos = termo.replace(/\D/g, "");

    return pacientesCadastrados
      .filter((p) => {
        const nome = String(p.nome || "").toLowerCase();
        const fone = limparTelefone(p.telefone);
        const cpf = String(p.cpf || "").replace(/\D/g, "");
        return (
          nome.includes(termo) ||
          Boolean(digitos && (fone.includes(digitos) || cpf.includes(digitos)))
        );
      })
      .slice(0, 40);
  }, [pacientesCadastrados, buscaVinculoEdicao]);

  const pacientesFiltradosModal = useMemo(() => {
    const termo = buscaPacienteModal.trim().toLowerCase();

    if (!termo) return pacientesCadastrados;

    const termoDigitos = termo.replace(/\D/g, "");

    return pacientesCadastrados.filter((paciente) => {
      const nome = String(paciente.nome || "").toLowerCase();
      const telefone = limparTelefone(paciente.telefone);
      const cpf = String(paciente.cpf || "").replace(/\D/g, "");

      return (
        nome.includes(termo) ||
        Boolean(
          termoDigitos &&
            (telefone.includes(termoDigitos) ||
              cpf.includes(termoDigitos))
        )
      );
    });
  }, [pacientesCadastrados, buscaPacienteModal]);

  const totalSelecionados = pacientesCadastrados.filter(
    (paciente) =>
      Boolean(selecionadosIds[String(paciente.id)]) &&
      !jaEstaNoCrm(paciente)
  ).length;

  const totalPrimeiroContato = contatos.filter(
    (contato) =>
      (contato.crm_stage || "PRIMEIRO_CONTATO") ===
      "PRIMEIRO_CONTATO"
  ).length;

  const totalPrazosUrgentes = contatos.filter((contato) => {
    const timer = calcularCronometro30Dias(
      contato.consultas_finalizadas_em,
      contato.prazo_laudo_dias || 30,
      agoraMs
    );

    return timer.ativo && (timer.urgente || timer.atrasado);
  }).length;

  const etapaSelecionada = ETAPAS.find(
    (etapa) => etapa.id === etapaFiltro
  );

  return (
    <main className="min-h-screen bg-[#f5f6f8] text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-5 md:px-6 md:py-7">
        <header className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
          <div className="h-1 bg-gradient-to-r from-[#1e3a8a] via-[#3656a3] to-[#c9a227]" />

          <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between lg:px-7">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => window.location.assign("/sistema")}
                aria-label="Ir para o início"
                title="Início"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1e3a8a] transition hover:bg-slate-50 ${FOCO}`}
              >
                <Home size={18} />
              </button>

              <img
                src={logoSer2}
                alt="SerClin"
                className="h-12 w-12 shrink-0 object-contain"
              />

              <div className="min-w-0">
                <p className="font-serif text-xl font-black leading-none tracking-wide text-[#1e3a8a]">
                  SERCLIN
                </p>
                <p className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                  Neuropsicologia integrada
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-[220px] flex-1 lg:flex-none">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar atendimento..."
                  aria-label="Buscar paciente, responsável, telefone ou serviço"
                  className={`w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm transition placeholder:text-slate-400 focus:bg-white lg:w-64 ${FOCO}`}
                />
              </label>

              <button
                type="button"
                onClick={abrirModalPesquisaPacientes}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 ${FOCO}`}
              >
                <Search size={14} />
                Importar paciente
              </button>

              <button
                type="button"
                onClick={() => setModalNovoAberto(true)}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#c9a227] px-3.5 text-xs font-bold text-[#172554] transition hover:brightness-95 ${FOCO}`}
              >
                <Plus size={15} />
                Novo atendimento
              </button>

              <button
                type="button"
                onClick={() => setModalAuditoriaAberto(true)}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 ${FOCO}`}
              >
                <ClipboardList size={14} />
                Histórico
              </button>

              <button
                type="button"
                onClick={() => void carregarContatos()}
                disabled={loading}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#1e3a8a] px-3.5 text-xs font-semibold text-white transition hover:bg-[#172f70] disabled:opacity-50 ${FOCO}`}
              >
                <RefreshCw
                  size={14}
                  className={loading ? "animate-spin" : ""}
                />
                Atualizar
              </button>
            </div>
          </div>
        </header>

        {mensagem && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900"
          >
            {mensagem}
          </div>
        )}

        {erroTela && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <span>{erroTela}</span>
            <button
              type="button"
              onClick={() => void carregarContatos()}
              className={`rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-red-100 ${FOCO}`}
            >
              Tentar novamente
            </button>
          </div>
        )}

        <section className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1e3a8a]">
              <Users size={18} />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">
                Na esteira
              </p>
              <p className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                {contatos.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <MessageSquare size={17} />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">
                Primeiro contato
              </p>
              <p className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                {totalPrimeiroContato}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
              <Clock3 size={18} />
            </span>
            <div>
              <p className="text-xs font-medium text-slate-500">
                Laudos para conferir
              </p>
              <p className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                {totalPrazosUrgentes}
              </p>
            </div>
          </div>
        </section>

        <section className="mt-7">
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#c09a21]">
                Rotina de atendimento
              </p>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                Esteira de atendimento
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Escolha uma etapa e cuide dos atendimentos em sequência.
              </p>
            </div>

            <p className="text-xs font-medium text-slate-400">
              {contatosFiltrados.length} resultado(s)
            </p>
          </div>

          <nav
            aria-label="Etapas do atendimento"
            className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm"
          >
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setEtapaFiltro("TODAS")}
                aria-pressed={etapaFiltro === "TODAS"}
                className={`min-h-10 shrink-0 rounded-xl px-3.5 text-xs font-semibold transition ${FOCO} ${
                  etapaFiltro === "TODAS"
                    ? "bg-[#1e3a8a] text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                Todas
                <span
                  className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] ${
                    etapaFiltro === "TODAS"
                      ? "bg-white/15 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {contatos.length}
                </span>
              </button>

              {ETAPAS.map((etapa, indice) => {
                const total = contatos.filter(
                  (contato) =>
                    (contato.crm_stage || "PRIMEIRO_CONTATO") ===
                    etapa.id
                ).length;
                const selecionada = etapaFiltro === etapa.id;

                return (
                  <button
                    key={etapa.id}
                    type="button"
                    onClick={() => setEtapaFiltro(etapa.id)}
                    aria-pressed={selecionada}
                    className={`min-h-10 shrink-0 rounded-xl px-3.5 text-xs font-semibold transition ${FOCO} ${
                      selecionada
                        ? "bg-[#1e3a8a] text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span className="mr-1.5 opacity-60">
                      0{indice + 1}
                    </span>
                    {etapa.titulo}
                    <span
                      className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] ${
                        selecionada
                          ? "bg-white/15 text-white"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {total}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {etapaFiltro === "TODAS"
                    ? "Todos os atendimentos"
                    : etapaSelecionada?.titulo}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {etapaFiltro === "TODAS"
                    ? "Atendimentos organizados por atualização mais recente."
                    : etapaSelecionada?.descricao}
                </p>
              </div>

              {etapaFiltro !== "TODAS" && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  {contatosFiltrados.length} nesta etapa
                </span>
              )}
            </div>

            {loading ? (
              <div
                className="py-12 text-center text-sm text-slate-500"
                role="status"
              >
                Carregando atendimentos…
              </div>
            ) : contatosFiltrados.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm">
                  <Search size={20} />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-700">
                  Nenhum atendimento encontrado
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Tente outra etapa ou ajuste sua busca.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {contatosFiltrados.map((contato) => {
                  const etapaAtual =
                    contato.crm_stage || "PRIMEIRO_CONTATO";

                  return (
                    <CardContatoCrm
                      key={contato.id}
                      contato={contato}
                      etapaId={etapaAtual}
                      agoraMs={agoraMs}
                      salvando={salvandoId === contato.id}
                      onAtualizarSessoes={atualizarSessoes}
                      onAtualizarEtapa={atualizarEtapa}
                      onAbrirEdicao={abrirEdicaoCard}
                      onAbrirConversa={abrirConversaCard}
                      onExcluirContato={excluirContato}
                      onAlternarRetomada={alternarRetomada}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {modalAuditoriaAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={(e) =>
            e.target === e.currentTarget &&
            setModalAuditoriaAberto(false)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-auditoria"
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#c09a21]">
                  Registro
                </p>
                <h2
                  id="titulo-auditoria"
                  className="mt-1 font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  Histórico da esteira
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Ações registradas nesta sessão.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalAuditoriaAberto(false)}
                aria-label="Fechar histórico"
                className={`rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${FOCO}`}
              >
                <X size={18} />
              </button>
            </header>

            <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-4">
              {auditoriaLogs.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Nenhuma ação registrada nesta sessão.
                </p>
              ) : (
                auditoriaLogs.map((log) => (
                  <article
                    key={log.id}
                    className={`space-y-1 rounded-2xl border bg-white p-3 text-xs ${
                      log.status === "ERRO"
                        ? "border-red-200"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                          log.status === "ERRO"
                            ? "bg-red-100 text-red-800"
                            : "bg-blue-50 text-[#1e3a8a]"
                        }`}
                      >
                        {log.acao}
                      </span>
                      <time className="text-[11px] text-slate-400">
                        {log.ts}
                      </time>
                    </div>
                    <p className="font-semibold text-slate-900">
                      {log.alvo}
                    </p>
                    <p className="text-slate-600">{log.detalhe}</p>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {cardEditando && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={(e) =>
            e.target === e.currentTarget && setCardEditando(null)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-edicao"
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#c09a21]">
                  Cadastro e vínculo
                </p>
                <h2
                  id="titulo-edicao"
                  className="mt-1 font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  Editar atendimento
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Telefone atual: {cardEditando.phone}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setCardEditando(null)}
                aria-label="Fechar edição"
                className={`rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${FOCO}`}
              >
                <X size={18} />
              </button>
            </header>

            <form
              onSubmit={salvarEdicaoCard}
              className="flex-1 space-y-4 overflow-y-auto p-5"
            >
              <div>
                <label
                  htmlFor="telefone-edicao"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Número / WhatsApp (edite ou vincule pelo número)
                </label>
                <div className="flex gap-2">
                  <input
                    id="telefone-edicao"
                    type="tel"
                    value={formEdicao.phone}
                    onChange={(e) =>
                      setFormEdicao((prev) => ({
                        ...prev,
                        phone: e.target.value,
                      }))
                    }
                    placeholder="Ex: 5568999999999"
                    className={`flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm ${FOCO}`}
                  />
                  <button
                    type="button"
                    onClick={vincularPorNumeroInformado}
                    className={`shrink-0 rounded-xl border border-[#1e3a8a] bg-blue-50 px-3 py-2.5 text-xs font-semibold text-[#1e3a8a] hover:bg-blue-100 ${FOCO}`}
                  >
                    Buscar número
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <label
                  htmlFor="busca-vinculo-edicao"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Buscar paciente na lista de contatos (nome, número ou CPF)
                </label>

                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="busca-vinculo-edicao"
                    type="search"
                    value={buscaVinculoEdicao}
                    onChange={(e) => setBuscaVinculoEdicao(e.target.value)}
                    placeholder="Digite parte do número ou nome para achar o paciente..."
                    className={`w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs ${FOCO}`}
                  />
                </div>

                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {pacientesVinculoFiltrados.length === 0 ? (
                    <p className="py-2 text-center text-xs text-slate-500">
                      Nenhum contato encontrado. Você pode digitar o nome livremente abaixo.
                    </p>
                  ) : (
                    pacientesVinculoFiltrados.map((paciente) => (
                      <button
                        key={String(paciente.id)}
                        type="button"
                        onClick={() => aplicarVinculoPaciente(paciente)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs transition hover:border-[#1e3a8a] hover:bg-blue-50/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {paciente.nome || "Paciente sem nome"}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {paciente.telefone || "Sem número"}
                            {paciente.cpf ? ` • CPF ${paciente.cpf}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-[#1e3a8a] px-2 py-1 text-[10px] font-semibold text-white">
                          Vincular
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="responsavel-edicao"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Nome de quem fala (responsável)
                </label>
                <input
                  id="responsavel-edicao"
                  type="text"
                  value={formEdicao.responsavel_nome}
                  onChange={(e) =>
                    setFormEdicao((prev) => ({
                      ...prev,
                      responsavel_nome: e.target.value,
                    }))
                  }
                  placeholder="Nome do responsável"
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm ${FOCO}`}
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={formEdicao.eOProprio}
                  onChange={(e) =>
                    setFormEdicao((prev) => ({
                      ...prev,
                      eOProprio: e.target.checked,
                      paciente_nome: e.target.checked
                        ? "o próprio"
                        : prev.paciente_nome,
                    }))
                  }
                  className="h-4 w-4 accent-[#1e3a8a]"
                />
                Quem fala é o próprio paciente
              </label>

              {!formEdicao.eOProprio && (
                <div>
                  <label
                    htmlFor="paciente-edicao"
                    className="mb-1.5 block text-xs font-semibold text-slate-600"
                  >
                    Nome do paciente (editável mesmo fora da lista)
                  </label>
                  <input
                    id="paciente-edicao"
                    type="text"
                    value={formEdicao.paciente_nome}
                    onChange={(e) =>
                      setFormEdicao((prev) => ({
                        ...prev,
                        paciente_nome: e.target.value,
                      }))
                    }
                    placeholder="Digite ou corrija o nome do paciente"
                    className={`w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm ${FOCO}`}
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="servico-edicao"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Serviço de interesse
                </label>
                <input
                  id="servico-edicao"
                  type="text"
                  value={formEdicao.servico_interesse}
                  onChange={(e) =>
                    setFormEdicao((prev) => ({
                      ...prev,
                      servico_interesse: e.target.value,
                    }))
                  }
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm ${FOCO}`}
                />
              </div>

              <footer className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCardEditando(null)}
                  className={`rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 ${FOCO}`}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={salvandoEdicao}
                  className={`rounded-xl bg-[#1e3a8a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#172f70] disabled:opacity-50 ${FOCO}`}
                >
                  {salvandoEdicao ? "Salvando…" : "Salvar alterações"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {cardConversa && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={(e) =>
            e.target === e.currentTarget && setCardConversa(null)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-conversa"
            className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-slate-100 p-5">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#c09a21]">
                  Histórico de mensagens
                </p>
                <h2
                  id="titulo-conversa"
                  className="mt-1 truncate font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  {cardConversa.responsavel_nome || cardConversa.phone}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Paciente: {cardConversa.paciente_nome || "Não informado"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setCardConversa(null)}
                aria-label="Fechar conversa"
                className={`ml-3 rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${FOCO}`}
              >
                <X size={18} />
              </button>
            </header>

            <div className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50 p-5">
              {carregandoConversa ? (
                <p
                  className="py-6 text-center text-sm text-slate-500"
                  role="status"
                >
                  Carregando histórico…
                </p>
              ) : erroConversa ? (
                <p
                  className="py-6 text-center text-sm text-red-700"
                  role="alert"
                >
                  {erroConversa}
                </p>
              ) : mensagensConversa.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Nenhuma mensagem encontrada no histórico.
                </p>
              ) : (
                mensagensConversa.map((linha, indice) => (
                  <div
                    key={`${indice}-${linha.slice(0, 24)}`}
                    className="whitespace-pre-wrap rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800"
                  >
                    {linha}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {modalPacientesAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={(e) =>
            e.target === e.currentTarget &&
            setModalPacientesAberto(false)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-pacientes"
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#c09a21]">
                  Importação
                </p>
                <h2
                  id="titulo-pacientes"
                  className="mt-1 font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  Pacientes cadastrados
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Quem já está no CRM fica bloqueado para evitar duplicidade.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalPacientesAberto(false)}
                aria-label="Fechar pesquisa de pacientes"
                className={`rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${FOCO}`}
              >
                <X size={18} />
              </button>
            </header>

            <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50 p-4 sm:flex-row">
              <label className="relative flex-1">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  autoFocus
                  value={buscaPacienteModal}
                  onChange={(e) =>
                    setBuscaPacienteModal(e.target.value)
                  }
                  placeholder="Buscar por nome, telefone ou CPF"
                  aria-label="Buscar paciente por nome, telefone ou CPF"
                  className={`w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm ${FOCO}`}
                />
              </label>

              <label className="sr-only" htmlFor="etapa-importacao">
                Etapa inicial
              </label>
              <select
                id="etapa-importacao"
                value={etapaDestinoImport}
                onChange={(e) =>
                  setEtapaDestinoImport(e.target.value as CrmStage)
                }
                className={`rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium ${FOCO}`}
              >
                {ETAPAS.map((etapa) => (
                  <option key={etapa.id} value={etapa.id}>
                    {etapa.titulo}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {carregandoPacientes ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Buscando pacientes…
                </p>
              ) : pacientesFiltradosModal.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Nenhum paciente encontrado.
                </p>
              ) : (
                pacientesFiltradosModal.map((paciente) => {
                  const chave = String(paciente.id);
                  const noCrm = jaEstaNoCrm(paciente);
                  const marcado = Boolean(selecionadosIds[chave]);

                  return (
                    <label
                      key={chave}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                        noCrm
                          ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-70"
                          : marcado
                            ? "cursor-pointer border-[#1e3a8a] bg-blue-50"
                            : "cursor-pointer border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={marcado}
                          disabled={noCrm}
                          onChange={(e) =>
                            setSelecionadosIds((prev) => ({
                              ...prev,
                              [chave]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-[#1e3a8a]"
                        />

                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {paciente.nome || "Paciente sem nome"}
                          </p>
                          <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
                            <span>
                              Tel: {paciente.telefone || "Não informado"}
                            </span>
                            {paciente.cpf && (
                              <span>CPF: {paciente.cpf}</span>
                            )}
                          </p>
                        </div>
                      </div>

                      {noCrm && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">
                          <Check size={12} />
                          Já está no CRM
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white p-4">
              <span className="text-xs font-medium text-slate-600">
                {totalSelecionados} selecionado(s)
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalPacientesAberto(false)}
                  className={`rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 ${FOCO}`}
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  disabled={
                    salvandoImportacao || totalSelecionados === 0
                  }
                  onClick={() => void importarSelecionados()}
                  className={`inline-flex items-center gap-2 rounded-xl bg-[#1e3a8a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#172f70] disabled:opacity-40 ${FOCO}`}
                >
                  <UserPlus size={14} />
                  {salvandoImportacao
                    ? "Importando…"
                    : `Importar (${totalSelecionados})`}
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}

      {modalNovoAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={(e) =>
            e.target === e.currentTarget && setModalNovoAberto(false)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-novo-atendimento"
            className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#c09a21]">
                  Novo cadastro
                </p>
                <h2
                  id="titulo-novo-atendimento"
                  className="mt-1 font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  Adicionar atendimento
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setModalNovoAberto(false)}
                aria-label="Fechar formulário"
                className={`rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${FOCO}`}
              >
                <X size={18} />
              </button>
            </header>

            <form
              onSubmit={criarCardManual}
              className="space-y-4 p-5"
            >
              <div>
                <label
                  htmlFor="novo-paciente"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Nome do paciente *
                </label>
                <input
                  id="novo-paciente"
                  type="text"
                  required
                  value={novoCard.paciente_nome}
                  onChange={(e) =>
                    setNovoCard((prev) => ({
                      ...prev,
                      paciente_nome: e.target.value,
                    }))
                  }
                  placeholder="Nome do paciente"
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm ${FOCO}`}
                />
              </div>

              <div>
                <label
                  htmlFor="novo-responsavel"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Responsável
                </label>
                <input
                  id="novo-responsavel"
                  type="text"
                  value={novoCard.responsavel_nome}
                  onChange={(e) =>
                    setNovoCard((prev) => ({
                      ...prev,
                      responsavel_nome: e.target.value,
                    }))
                  }
                  placeholder="Nome de quem está entrando em contato"
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm ${FOCO}`}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="novo-telefone"
                    className="mb-1.5 block text-xs font-semibold text-slate-600"
                  >
                    WhatsApp
                  </label>
                  <input
                    id="novo-telefone"
                    type="tel"
                    inputMode="tel"
                    value={novoCard.phone}
                    onChange={(e) =>
                      setNovoCard((prev) => ({
                        ...prev,
                        phone: e.target.value,
                      }))
                    }
                    placeholder="DDD e número"
                    className={`w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm ${FOCO}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="novo-etapa"
                    className="mb-1.5 block text-xs font-semibold text-slate-600"
                  >
                    Etapa inicial
                  </label>
                  <select
                    id="novo-etapa"
                    value={novoCard.crm_stage}
                    onChange={(e) =>
                      setNovoCard((prev) => ({
                        ...prev,
                        crm_stage: e.target.value as CrmStage,
                      }))
                    }
                    className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm ${FOCO}`}
                  >
                    {ETAPAS.map((etapa) => (
                      <option key={etapa.id} value={etapa.id}>
                        {etapa.titulo}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="novo-servico"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Serviço
                </label>
                <input
                  id="novo-servico"
                  type="text"
                  value={novoCard.servico_interesse}
                  onChange={(e) =>
                    setNovoCard((prev) => ({
                      ...prev,
                      servico_interesse: e.target.value,
                    }))
                  }
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm ${FOCO}`}
                />
              </div>

              <footer className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalNovoAberto(false)}
                  className={`rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 ${FOCO}`}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={salvandoNovo}
                  className={`rounded-xl bg-[#1e3a8a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#172f70] disabled:opacity-50 ${FOCO}`}
                >
                  {salvandoNovo ? "Salvando…" : "Adicionar atendimento"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default CrmFunil;
