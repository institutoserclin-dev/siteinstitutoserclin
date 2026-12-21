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
    titulo: "1. Primeiro contato",
    descricao: "Acolhimento e triagem inicial",
  },
  {
    id: "FECHAMENTO",
    titulo: "2. Fechamento",
    descricao: "Condição aceita e alinhamento",
  },
  {
    id: "AGENDAMENTO",
    titulo: "3. Agendamento",
    descricao: "Sessões e turno organizados",
  },
  {
    id: "CONSULTAS_CONCLUIDAS",
    titulo: "4. Consultas finalizadas",
    descricao: "Testagem concluída",
  },
  {
    id: "ELABORACAO_LAUDO_30D",
    titulo: "5. Prazo do laudo",
    descricao: "Acompanhamento do prazo informado",
  },
  {
    id: "LAUDO_ENTREGUE",
    titulo: "6. Laudo entregue",
    descricao: "Laudo entregue e devolutiva",
  },
];

const TENANT_ID_PADRAO = "570e7e68-3f5a-4144-bc6d-429819e57119";
const MS_POR_DIA = 24 * 60 * 60 * 1000;

const CLASSE_FOCO =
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

function irParaHome() {
  window.location.assign("/sistema");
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
    ? `Prazo excedido em ${Math.abs(diasRestantes)} dia(s)`
    : `${diasRestantes} dia(s) restante(s) de ${prazoDias}`;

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
  etapaIdx: number;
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
  etapaIdx,
  agoraMs,
  salvando,
  onAtualizarSessoes,
  onAtualizarEtapa,
  onAbrirEdicao,
  onAbrirConversa,
  onExcluirContato,
  onAlternarRetomada,
}: CardContatoCrmProps) {
  const prazo = contato.prazo_laudo_dias || 30;
  const timer = calcularCronometro30Dias(
    contato.consultas_finalizadas_em,
    prazo,
    agoraMs
  );

  const sessoesFeitas = contato.sessoes_concluidas || 0;
  const sessoesTotal = contato.sessoes_previstas || 8;
  const sessoesCompletas = sessoesFeitas >= sessoesTotal;
  const foneWa = limparTelefone(contato.phone);
  const retomadaPausada = Boolean(
    contato.fechado || contato.opt_out_followup
  );
  const proximaEtapa = ETAPAS[etapaIdx + 1];

  const sugestaoPorEtapa: Record<CrmStage, string> = {
    PRIMEIRO_CONTATO: "Conferir o acolhimento e registrar o próximo passo.",
    FECHAMENTO: "Confirmar o alinhamento e encaminhar para agendamento.",
    AGENDAMENTO: "Registrar as sessões realizadas.",
    CONSULTAS_CONCLUIDAS: "Acompanhar a elaboração do laudo.",
    ELABORACAO_LAUDO_30D: "Conferir o prazo e registrar a entrega.",
    LAUDO_ENTREGUE: "Atendimento concluído.",
  };

  const realizarAcaoPrincipal = () => {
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
        ? "Confirmar consultas concluídas"
        : "Registrar uma sessão"
      : proximaEtapa
        ? `Avançar para ${proximaEtapa.titulo.replace(/^\d+\.\s*/, "")}`
        : "Etapa finalizada";

  const classePrazo = timer.atrasado
    ? "border-red-200 bg-red-50 text-red-900"
    : timer.urgente
      ? "border-amber-200 bg-amber-50 text-amber-950"
      : "border-slate-200 bg-slate-50 text-slate-800";

  return (
    <article
      className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md ${
        salvando ? "opacity-70" : ""
      }`}
      aria-busy={salvando}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-slate-900">
            {contato.paciente_nome || "Paciente sem nome"}
          </h3>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            Responsável: {contato.responsavel_nome || "Não informado"}
          </p>
        </div>

        <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-[#1e3a8a]">
          {ETAPAS[etapaIdx]?.titulo.replace(/^\d+\.\s*/, "") || "Sem etapa"}
        </span>
      </div>

      <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
          Próxima ação sugerida
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-700">
          {sugestaoPorEtapa[etapaId]}
        </p>
      </div>

      {contato.servico_interesse && (
        <p className="mt-3 truncate text-xs text-slate-600">
          <span className="font-semibold">Serviço:</span>{" "}
          {contato.servico_interesse}
        </p>
      )}

      {(etapaId === "AGENDAMENTO" ||
        etapaId === "CONSULTAS_CONCLUIDAS" ||
        etapaId === "ELABORACAO_LAUDO_30D" ||
        timer.ativo) && (
        <div className={`mt-3 rounded-xl border p-3 ${classePrazo}`}>
          {(etapaId === "AGENDAMENTO" ||
            etapaId === "CONSULTAS_CONCLUIDAS") && (
            <div className="mb-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">Sessões</span>
                <span className="font-bold">
                  {sessoesFeitas}/{sessoesTotal}
                </span>
              </div>

              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white"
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
            <>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold">Prazo do laudo</span>
                <span className="text-right font-bold">
                  {timer.statusLabel}
                </span>
              </div>

              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
                <div
                  className={`h-full rounded-full transition-all ${
                    timer.atrasado
                      ? "bg-red-600"
                      : timer.urgente
                        ? "bg-amber-500"
                        : "bg-[#1e3a8a]"
                  }`}
                  style={{ width: `${timer.percentual}%` }}
                />
              </div>

              <p className="mt-1.5 text-[10px]">
                {timer.diasDecorridos} dia(s) desde o fim das consultas.
              </p>
            </>
          )}
        </div>
      )}

      {contato.laudo_entregue_em && (
        <p className="mt-3 text-xs font-medium text-emerald-700">
          Laudo entregue em{" "}
          {new Date(contato.laudo_entregue_em).toLocaleDateString("pt-BR")}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={
            salvando ||
            (!proximaEtapa && etapaId !== "AGENDAMENTO")
          }
          onClick={realizarAcaoPrincipal}
          className={`flex-1 rounded-xl bg-[#1e3a8a] px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50 ${CLASSE_FOCO}`}
        >
          {salvando ? "Salvando…" : textoAcaoPrincipal}
        </button>

        <button
          type="button"
          onClick={() => onAbrirConversa(contato)}
          className={`rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 ${CLASSE_FOCO}`}
          aria-label={`Ver conversa de ${
            contato.responsavel_nome || contato.phone
          }`}
        >
          <span className="flex items-center gap-1.5">
            <MessageSquare size={14} />
            Conversa
          </span>
        </button>
      </div>

      <details className="mt-3 border-t border-slate-100 pt-3">
        <summary className="cursor-pointer select-none text-xs font-semibold text-slate-600 hover:text-[#1e3a8a]">
          Mais opções
        </summary>

        <div className="mt-3 space-y-3">
          <div>
            <label
              htmlFor={`etapa-${contato.id}`}
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Alterar etapa manualmente
            </label>
            <select
              id={`etapa-${contato.id}`}
              disabled={salvando}
              value={contato.crm_stage || "PRIMEIRO_CONTATO"}
              onChange={(e) =>
                onAtualizarEtapa(contato, e.target.value as CrmStage)
              }
              className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 ${CLASSE_FOCO}`}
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
                Ajustar sessões registradas
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={salvando || sessoesFeitas <= 0}
                  onClick={() =>
                    onAtualizarSessoes(contato, sessoesFeitas - 1)
                  }
                  className={`h-8 w-8 rounded-lg border border-slate-200 bg-white text-sm font-bold text-slate-700 disabled:opacity-40 ${CLASSE_FOCO}`}
                  aria-label="Remover uma sessão"
                >
                  −
                </button>

                <span className="min-w-8 text-center text-xs font-bold">
                  {sessoesFeitas}
                </span>

                <button
                  type="button"
                  disabled={salvando || sessoesFeitas >= sessoesTotal}
                  onClick={() =>
                    onAtualizarSessoes(contato, sessoesFeitas + 1)
                  }
                  className={`h-8 w-8 rounded-lg bg-[#1e3a8a] text-sm font-bold text-white disabled:opacity-40 ${CLASSE_FOCO}`}
                  aria-label="Adicionar uma sessão"
                >
                  +
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                retomadaPausada
                  ? "bg-slate-100 text-slate-600"
                  : "bg-emerald-50 text-emerald-800"
              }`}
            >
              {retomadaPausada ? "Retomada pausada" : "Retomada ativa"}
            </span>

            <button
              type="button"
              disabled={salvando}
              onClick={() => onAlternarRetomada(contato)}
              className={`rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 ${CLASSE_FOCO}`}
            >
              {retomadaPausada ? "Reativar retomada" : "Pausar retomada"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => onAbrirEdicao(contato)}
              className={`rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 ${CLASSE_FOCO}`}
            >
              <span className="flex items-center gap-1.5">
                <Pencil size={13} />
                Editar cadastro
              </span>
            </button>

            {foneWa &&
              !foneWa.startsWith("pac") &&
              !foneWa.startsWith("manual") && (
                <a
                  href={`https://wa.me/${foneWa}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 ${CLASSE_FOCO}`}
                >
                  Abrir WhatsApp
                </a>
              )}

            <button
              type="button"
              disabled={salvando}
              onClick={() => onExcluirContato(contato)}
              className={`ml-auto rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 ${CLASSE_FOCO}`}
            >
              <span className="flex items-center gap-1.5">
                <Trash2 size={13} />
                Excluir
              </span>
            </button>
          </div>
        </div>
      </details>
    </article>
  );
}

export default function CrmFunil() {
  const [contatos, setContatos] = useState<CrmContato[]>([]);
  const [loading, setLoading] = useState(true);
  const [erroTela, setErroTela] = useState("");
  const [mensagem, setMensagem] = useState("");

  const [salvandoImportacao, setSalvandoImportacao] = useState(false);
  const [busca, setBusca] = useState("");
  const [etapaFiltro, setEtapaFiltro] = useState<string>("TODAS");
  const [agoraMs, setAgoraMs] = useState<number>(Date.now());
  const [salvandoId, setSalvandoId] = useState<string | null>(null);

  const [auditoriaLogs, setAuditoriaLogs] = useState<RegistroAuditoria[]>([]);
  const [modalAuditoriaAberto, setModalAuditoriaAberto] = useState(false);

  const [modalPacientesAberto, setModalPacientesAberto] = useState(false);
  const [pacientesCadastrados, setPacientesCadastrados] = useState<
    PacienteCadastrado[]
  >([]);
  const [carregandoPacientes, setCarregandoPacientes] = useState(false);
  const [buscaPacienteModal, setBuscaPacienteModal] = useState("");
  const [etapaDestinoImport, setEtapaDestinoImport] =
    useState<CrmStage>("AGENDAMENTO");
  const [selecionadosIds, setSelecionadosIds] = useState<
    Record<string, boolean>
  >({});

  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const [novoCard, setNovoCard] = useState({
    paciente_nome: "",
    responsavel_nome: "",
    phone: "",
    servico_interesse: "Avaliação Neuropsicológica",
    crm_stage: "AGENDAMENTO" as CrmStage,
  });

  const [cardEditando, setCardEditando] = useState<CrmContato | null>(null);
  const [formEdicao, setFormEdicao] = useState({
    responsavel_nome: "",
    paciente_nome: "",
    servico_interesse: "",
    eOProprio: false,
  });
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);

  const [cardConversa, setCardConversa] = useState<CrmContato | null>(null);
  const [mensagensConversa, setMensagensConversa] = useState<string[]>([]);
  const [carregandoConversa, setCarregandoConversa] = useState(false);
  const [erroConversa, setErroConversa] = useState("");

  function mostrarMensagem(texto: string) {
    setMensagem(texto);
    window.setTimeout(() => setMensagem(""), 4000);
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

  useEffect(() => {
    const timer = window.setInterval(
      () => setAgoraMs(Date.now()),
      60_000
    );

    return () => window.clearInterval(timer);
  }, []);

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
        `${lista.length} registro(s) carregado(s).`,
        "OK"
      );
    } catch (error) {
      const detalhe =
        error instanceof Error
          ? error.message
          : "Não foi possível carregar os atendimentos.";

      setErroTela("Não foi possível carregar a esteira. Tente atualizar.");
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

    const alvoAtual = contatos.find((contato) => contato.id === contatoId);
    const nomeAlvo =
      alvoAtual?.paciente_nome ||
      alvoAtual?.responsavel_nome ||
      alvoAtual?.phone ||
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

      registrarAuditoria(acaoAuditoria, nomeAlvo, detalheAuditoria, "OK");
      mostrarMensagem("Alteração salva.");
      return true;
    } catch (error) {
      const detalhe =
        error instanceof Error
          ? error.message
          : "Falha ao salvar no sistema.";

      registrarAuditoria(acaoAuditoria, nomeAlvo, detalhe, "ERRO");
      mostrarMensagem("Não foi possível salvar. Tente novamente.");
      return false;
    } finally {
      setSalvandoId(null);
    }
  }

  async function alternarRetomada(contato: CrmContato) {
    const estaPausado = Boolean(
      contato.fechado || contato.opt_out_followup
    );
    const novoValor = !estaPausado;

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
    const nomeAlvo =
      contato.paciente_nome ||
      contato.responsavel_nome ||
      contato.phone ||
      contato.id;

    const confirmou = window.confirm(
      `Deseja realmente excluir "${nomeAlvo}" da esteira do CRM?`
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
        nomeAlvo,
        `Removido da esteira. Etapa anterior: ${
          contato.crm_stage || "PRIMEIRO_CONTATO"
        }.`,
        "OK"
      );

      mostrarMensagem("Atendimento removido da esteira.");
    } catch (error) {
      const detalhe =
        error instanceof Error ? error.message : "Falha ao excluir.";

      registrarAuditoria("EXCLUIR_CARD", nomeAlvo, detalhe, "ERRO");
      mostrarMensagem("Não foi possível excluir. Tente novamente.");
    } finally {
      setSalvandoId(null);
    }
  }

  async function abrirEdicaoCard(contato: CrmContato) {
    setCardEditando(contato);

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
      servico_interesse: contato.servico_interesse || "",
      eOProprio: ehProprio,
    });

    if (pacientesCadastrados.length === 0) {
      try {
        const { data, error } = await supabase
          .from("pacientes")
          .select("id, nome, telefone, cpf")
          .order("nome", { ascending: true })
          .limit(300);

        if (error) throw error;

        if (Array.isArray(data)) {
          setPacientesCadastrados(data as PacienteCadastrado[]);
        }
      } catch {
        mostrarMensagem(
          "Não foi possível carregar a lista de pacientes cadastrados."
        );
      }
    }
  }

  async function salvarEdicaoCard(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!cardEditando) return;

    setSalvandoEdicao(true);

    try {
      const responsavelLimpo =
        formEdicao.responsavel_nome.trim() || null;

      const pacienteLimpo = formEdicao.eOProprio
        ? responsavelLimpo || formEdicao.paciente_nome.trim() || "o próprio"
        : formEdicao.paciente_nome.trim() || null;

      const patch = {
        responsavel_nome: responsavelLimpo,
        paciente_nome: pacienteLimpo,
        servico_interesse:
          formEdicao.servico_interesse.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const salvo = await persistirPatchContato(
        cardEditando.id,
        patch,
        "EDITAR_VINCULO",
        `Responsável: "${responsavelLimpo || "-"}" | Paciente: "${
          pacienteLimpo || "-"
        }" | Serviço: "${patch.servico_interesse || "-"}"`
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
          : "Falha ao carregar conversa.";

      setErroConversa("Não foi possível carregar o histórico da conversa.");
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
      mostrarMensagem(
        "Não foi possível carregar pacientes cadastrados."
      );
    } finally {
      setCarregandoPacientes(false);
    }
  }

  function jaEstaNoCrm(paciente: PacienteCadastrado): boolean {
    const telefoneLimpo = limparTelefone(paciente.telefone);
    const nomeLimpo = String(paciente.nome || "")
      .trim()
      .toLowerCase();

    return contatos.some((contato) => {
      const telefoneCrm = limparTelefone(contato.phone);
      const nomeCrm = String(contato.paciente_nome || "")
        .trim()
        .toLowerCase();

      if (
        telefoneLimpo &&
        telefoneCrm &&
        telefoneLimpo === telefoneCrm
      ) {
        return true;
      }

      return Boolean(nomeLimpo && nomeCrm && nomeLimpo === nomeCrm);
    });
  }

  function montarRegistroCrm(
    paciente: PacienteCadastrado,
    etapaDestino: CrmStage,
    agoraIso: string
  ): Partial<CrmContato> {
    const nomePaciente =
      String(paciente.nome || "").trim() || "Não informado";
    const telefoneLimpo = limparTelefone(paciente.telefone);

    const etapaComLaudo =
      etapaDestino === "CONSULTAS_CONCLUIDAS" ||
      etapaDestino === "ELABORACAO_LAUDO_30D";

    const etapaComRetomadaPausada: CrmStage[] = [
      "AGENDAMENTO",
      "CONSULTAS_CONCLUIDAS",
      "ELABORACAO_LAUDO_30D",
      "LAUDO_ENTREGUE",
    ];

    const fecharRetomada =
      etapaComRetomadaPausada.includes(etapaDestino);

    return {
      tenant_id: TENANT_ID_PADRAO,
      phone:
        telefoneLimpo ||
        `pac-${paciente.id}-${Date.now()}`,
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
      fechado: fecharRetomada,
      opt_out_followup: fecharRetomada,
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
      mostrarMensagem("Selecione pacientes que ainda não estão no CRM.");
      return;
    }

    setSalvandoImportacao(true);

    try {
      const agoraIso = new Date().toISOString();
      const novosRegistros = escolhidos.map((paciente) =>
        montarRegistroCrm(paciente, etapaDestinoImport, agoraIso)
      );
      const nomes = escolhidos
        .map((paciente) => paciente.nome || `ID ${paciente.id}`)
        .join(", ");

      const { data: inseridos, error } = await supabase
        .from("sara_contacts")
        .insert(novosRegistros)
        .select("*");

      if (error) throw error;

      if (Array.isArray(inseridos)) {
        setContatos((prev) => [
          ...(inseridos as CrmContato[]),
          ...prev,
        ]);
      }

      registrarAuditoria(
        "IMPORTAR_PACIENTES",
        nomes,
        `${escolhidos.length} paciente(s) importado(s) para a etapa ${etapaDestinoImport}.`,
        "OK"
      );

      setModalPacientesAberto(false);
      mostrarMensagem(
        `${escolhidos.length} paciente(s) importado(s).`
      );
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
      mostrarMensagem("Não foi possível importar. Confira os dados e tente novamente.");
    } finally {
      setSalvandoImportacao(false);
    }
  }

  async function criarCardManual(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!novoCard.paciente_nome.trim()) {
      mostrarMensagem("Informe o nome do paciente.");
      return;
    }

    setSalvandoNovo(true);

    try {
      const agoraIso = new Date().toISOString();
      const telefoneLimpo =
        limparTelefone(novoCard.phone) || `manual-${Date.now()}`;

      const etapaComLaudo =
        novoCard.crm_stage === "CONSULTAS_CONCLUIDAS" ||
        novoCard.crm_stage === "ELABORACAO_LAUDO_30D";

      const etapasComRetomadaPausada: CrmStage[] = [
        "AGENDAMENTO",
        "CONSULTAS_CONCLUIDAS",
        "ELABORACAO_LAUDO_30D",
        "LAUDO_ENTREGUE",
      ];

      const fecharRetomada =
        etapasComRetomadaPausada.includes(novoCard.crm_stage);

      const payload: Partial<CrmContato> = {
        tenant_id: TENANT_ID_PADRAO,
        phone: telefoneLimpo,
        responsavel_nome:
          novoCard.responsavel_nome.trim() ||
          novoCard.paciente_nome.trim(),
        paciente_nome: novoCard.paciente_nome.trim(),
        servico_interesse:
          novoCard.servico_interesse.trim() || "Atendimento Clínico",
        perfil_clinico: "GERAL",
        crm_stage: novoCard.crm_stage,
        fechado: fecharRetomada,
        opt_out_followup: fecharRetomada,
        sessoes_concluidas: etapaComLaudo ? 8 : 0,
        sessoes_previstas: 8,
        consultas_finalizadas_em: etapaComLaudo ? agoraIso : null,
        prazo_laudo_dias: 30,
        updated_at: agoraIso,
      };

      const { data: inseridos, error } = await supabase
        .from("sara_contacts")
        .insert([payload])
        .select("*");

      if (error) throw error;

      if (Array.isArray(inseridos) && inseridos[0]) {
        setContatos((prev) => [
          inseridos[0] as CrmContato,
          ...prev,
        ]);
      }

      registrarAuditoria(
        "CRIAR_CARD",
        payload.paciente_nome || telefoneLimpo,
        `Card criado na etapa ${payload.crm_stage}.`,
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
      mostrarMensagem("Atendimento adicionado à esteira.");
    } catch (error) {
      const detalhe =
        error instanceof Error ? error.message : "Falha ao criar card.";

      registrarAuditoria(
        "CRIAR_CARD",
        novoCard.paciente_nome || "Novo atendimento",
        detalhe,
        "ERRO"
      );
      mostrarMensagem("Não foi possível adicionar. Confira os dados e tente novamente.");
    } finally {
      setSalvandoNovo(false);
    }
  }

  async function atualizarEtapa(
    contato: CrmContato,
    novaEtapa: CrmStage
  ) {
    if (contato.crm_stage === novaEtapa) return;

    const agoraIso = new Date().toISOString();
    const patch: Partial<CrmContato> & { updated_at: string } = {
      crm_stage: novaEtapa,
      updated_at: agoraIso,
    };

    const etapasFinais: CrmStage[] = [
      "AGENDAMENTO",
      "CONSULTAS_CONCLUIDAS",
      "ELABORACAO_LAUDO_30D",
      "LAUDO_ENTREGUE",
    ];

    if (etapasFinais.includes(novaEtapa)) {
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

    const nomeEtapaAnterior =
      ETAPAS.find((etapa) => etapa.id === contato.crm_stage)?.titulo ||
      contato.crm_stage ||
      "PRIMEIRO_CONTATO";
    const nomeNovaEtapa =
      ETAPAS.find((etapa) => etapa.id === novaEtapa)?.titulo ||
      novaEtapa;

    await persistirPatchContato(
      contato.id,
      patch,
      "MOVER_ETAPA",
      `Etapa: ${nomeEtapaAnterior} → ${nomeNovaEtapa}.`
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

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return contatos.filter((contato) => {
      const etapaAtual =
        contato.crm_stage || "PRIMEIRO_CONTATO";

      if (
        etapaFiltro !== "TODAS" &&
        etapaAtual !== etapaFiltro
      ) {
        return false;
      }

      if (!termo) return true;

      return (
        (contato.responsavel_nome || "")
          .toLowerCase()
          .includes(termo) ||
        (contato.paciente_nome || "")
          .toLowerCase()
          .includes(termo) ||
        (contato.phone || "").toLowerCase().includes(termo) ||
        (contato.servico_interesse || "")
          .toLowerCase()
          .includes(termo)
      );
    });
  }, [contatos, busca, etapaFiltro]);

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
      selecionadosIds[String(paciente.id)] &&
      !jaEstaNoCrm(paciente)
  ).length;

  const totalPrazosUrgentes = contatos.filter((contato) => {
    const timer = calcularCronometro30Dias(
      contato.consultas_finalizadas_em,
      contato.prazo_laudo_dias || 30,
      agoraMs
    );

    return timer.ativo && (timer.urgente || timer.atrasado);
  }).length;

  const totalPrimeiroContato = contatos.filter(
    (contato) =>
      (contato.crm_stage || "PRIMEIRO_CONTATO") ===
      "PRIMEIRO_CONTATO"
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 md:p-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm md:p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={irParaHome}
                aria-label="Ir para o início"
                title="Início"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#1e3a8a] transition hover:bg-blue-50 ${CLASSE_FOCO}`}
              >
                <Home size={18} />
              </button>

              <img
                src={logoSer2}
                alt="SerClin"
                className="h-11 w-11 shrink-0 object-contain"
              />

              <div>
                <span className="block font-serif text-xl font-black leading-none tracking-wide text-[#1e3a8a]">
                  SERCLIN
                </span>
                <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
                  Neuropsicologia integrada • CRM clínico
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-[220px] flex-1 xl:flex-none">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar paciente ou responsável"
                  aria-label="Buscar paciente, responsável, telefone ou serviço"
                  className={`w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm transition focus:bg-white xl:w-64 ${CLASSE_FOCO}`}
                />
              </label>

              <button
                type="button"
                onClick={abrirModalPesquisaPacientes}
                className={`flex items-center gap-1.5 rounded-xl border border-[#1e3a8a] bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#1e3a8a] transition hover:bg-blue-100 ${CLASSE_FOCO}`}
              >
                <Search size={14} />
                Pesquisar pacientes
              </button>

              <button
                type="button"
                onClick={() => setModalNovoAberto(true)}
                className={`flex items-center gap-1.5 rounded-xl bg-[#C9A227] px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-95 ${CLASSE_FOCO}`}
              >
                <Plus size={14} />
                Novo atendimento
              </button>

              <button
                type="button"
                onClick={() => setModalAuditoriaAberto(true)}
                className={`flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 ${CLASSE_FOCO}`}
              >
                <ClipboardList size={14} />
                Histórico ({auditoriaLogs.length})
              </button>

              <button
                type="button"
                onClick={() => void carregarContatos()}
                disabled={loading}
                className={`flex items-center gap-1.5 rounded-xl bg-[#1e3a8a] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-900 disabled:opacity-50 ${CLASSE_FOCO}`}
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
            className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900"
          >
            {mensagem}
          </div>
        )}

        {erroTela && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <span>{erroTela}</span>
            <button
              type="button"
              onClick={() => void carregarContatos()}
              className={`rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-red-100 ${CLASSE_FOCO}`}
            >
              Tentar novamente
            </button>
          </div>
        )}

        {loading ? (
          <div
            className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600"
            role="status"
          >
            Carregando atendimentos…
          </div>
        ) : (
          <>
            <section
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
              aria-label="Resumo da esteira"
            >
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">
                  Atendimentos na esteira
                </p>
                <p className="mt-1 text-2xl font-bold text-[#1e3a8a]">
                  {contatos.length}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">
                  Em primeiro contato
                </p>
                <p className="mt-1 text-2xl font-bold text-[#1e3a8a]">
                  {totalPrimeiroContato}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">
                  Laudos próximos do prazo ou atrasados
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-700">
                  {totalPrazosUrgentes}
                </p>
              </div>
            </section>

            <section
              className="space-y-4"
              aria-label="Esteira de atendimento"
            >
              <div>
                <h1 className="text-lg font-bold text-slate-900">
                  Esteira de atendimento
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Selecione uma etapa para organizar o trabalho.
                </p>
              </div>

              <div
                className="flex gap-2 overflow-x-auto pb-2"
                role="group"
                aria-label="Filtrar atendimentos por etapa"
              >
                <button
                  type="button"
                  onClick={() => setEtapaFiltro("TODAS")}
                  aria-pressed={etapaFiltro === "TODAS"}
                  className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${CLASSE_FOCO} ${
                    etapaFiltro === "TODAS"
                      ? "bg-[#1e3a8a] text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Todas ({contatos.length})
                </button>

                {ETAPAS.map((etapa) => {
                  const totalNaEtapa = contatos.filter(
                    (contato) =>
                      (contato.crm_stage || "PRIMEIRO_CONTATO") ===
                      etapa.id
                  ).length;

                  return (
                    <button
                      key={etapa.id}
                      type="button"
                      onClick={() => setEtapaFiltro(etapa.id)}
                      aria-pressed={etapaFiltro === etapa.id}
                      className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${CLASSE_FOCO} ${
                        etapaFiltro === etapa.id
                          ? "bg-[#1e3a8a] text-white"
                          : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {etapa.titulo.replace(/^\d+\.\s*/, "")} ({totalNaEtapa})
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {ETAPAS.filter(
                  (etapa) =>
                    etapaFiltro === "TODAS" ||
                    etapaFiltro === etapa.id
                ).map((etapa) => {
                  const cardsEtapa = filtrados.filter(
                    (contato) =>
                      (contato.crm_stage || "PRIMEIRO_CONTATO") ===
                      etapa.id
                  );

                  return (
                    <section
                      key={etapa.id}
                      className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                      aria-labelledby={`titulo-${etapa.id}`}
                    >
                      <header className="mb-3 flex items-start justify-between gap-3">
                        <div>
                          <h2
                            id={`titulo-${etapa.id}`}
                            className="text-sm font-bold text-[#1e3a8a]"
                          >
                            {etapa.titulo.replace(/^\d+\.\s*/, "")}
                          </h2>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {etapa.descricao}
                          </p>
                        </div>

                        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-slate-700">
                          {cardsEtapa.length}
                        </span>
                      </header>

                      <div className="space-y-3">
                        {cardsEtapa.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-6 text-center text-xs text-slate-500">
                            {busca
                              ? "Nenhum atendimento corresponde à busca."
                              : "Nenhum atendimento nesta etapa."}
                          </p>
                        ) : (
                          cardsEtapa.map((contato) => (
                            <CardContatoCrm
                              key={contato.id}
                              contato={contato}
                              etapaId={etapa.id}
                              etapaIdx={ETAPAS.findIndex(
                                (item) => item.id === etapa.id
                              )}
                              agoraMs={agoraMs}
                              salvando={salvandoId === contato.id}
                              onAtualizarSessoes={atualizarSessoes}
                              onAtualizarEtapa={atualizarEtapa}
                              onAbrirEdicao={abrirEdicaoCard}
                              onAbrirConversa={abrirConversaCard}
                              onExcluirContato={excluirContato}
                              onAlternarRetomada={alternarRetomada}
                            />
                          ))
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>

      {modalAuditoriaAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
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
                <h2
                  id="titulo-auditoria"
                  className="font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  Histórico da esteira
                </h2>
                <p className="text-xs text-slate-500">
                  Registro das ações realizadas nesta sessão.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalAuditoriaAberto(false)}
                aria-label="Fechar histórico"
                className={`rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${CLASSE_FOCO}`}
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
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onClick={(e) =>
            e.target === e.currentTarget && setCardEditando(null)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-edicao"
            className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2
                  id="titulo-edicao"
                  className="font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  Editar cadastro
                </h2>
                <p className="text-xs text-slate-500">
                  Telefone: {cardEditando.phone}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setCardEditando(null)}
                aria-label="Fechar edição"
                className={`rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${CLASSE_FOCO}`}
              >
                <X size={18} />
              </button>
            </header>

            <form
              onSubmit={salvarEdicaoCard}
              className="space-y-3.5 p-5"
            >
              <div>
                <label
                  htmlFor="vincular-paciente"
                  className="mb-1 block text-xs font-semibold text-slate-600"
                >
                  Preencher com paciente cadastrado
                </label>
                <select
                  id="vincular-paciente"
                  value=""
                  onChange={(e) => {
                    const paciente = pacientesCadastrados.find(
                      (item) => String(item.id) === e.target.value
                    );

                    if (paciente?.nome) {
                      setFormEdicao((prev) => ({
                        ...prev,
                        paciente_nome: paciente.nome || "",
                        responsavel_nome:
                          prev.responsavel_nome ||
                          paciente.responsavel ||
                          paciente.nome ||
                          "",
                      }));
                    }
                  }}
                  className={`w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs ${CLASSE_FOCO}`}
                >
                  <option value="">
                    Selecione para preencher os dados…
                  </option>
                  {pacientesCadastrados.map((paciente) => (
                    <option
                      key={String(paciente.id)}
                      value={String(paciente.id)}
                    >
                      {paciente.nome || "Paciente sem nome"}
                      {paciente.telefone
                        ? ` (${paciente.telefone})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="responsavel-edicao"
                  className="mb-1 block text-xs font-semibold text-slate-600"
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
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm ${CLASSE_FOCO}`}
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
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
                A pessoa que fala é o próprio paciente
              </label>

              {!formEdicao.eOProprio && (
                <div>
                  <label
                    htmlFor="paciente-edicao"
                    className="mb-1 block text-xs font-semibold text-slate-600"
                  >
                    Nome do paciente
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
                    placeholder="Nome do paciente"
                    className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm ${CLASSE_FOCO}`}
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="servico-edicao"
                  className="mb-1 block text-xs font-semibold text-slate-600"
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
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm ${CLASSE_FOCO}`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCardEditando(null)}
                  className={`rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 ${CLASSE_FOCO}`}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoEdicao}
                  className={`rounded-xl bg-[#1e3a8a] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-50 ${CLASSE_FOCO}`}
                >
                  {salvandoEdicao ? "Salvando…" : "Salvar alterações"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {cardConversa && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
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
                <h2
                  id="titulo-conversa"
                  className="truncate font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  Conversa —{" "}
                  {cardConversa.responsavel_nome ||
                    cardConversa.phone}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Paciente: {cardConversa.paciente_nome || "Não informado"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setCardConversa(null)}
                aria-label="Fechar conversa"
                className={`ml-3 rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${CLASSE_FOCO}`}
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
                    key={`${indice}-${linha.slice(0, 20)}`}
                    className="whitespace-pre-wrap rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-800"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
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
                <h2
                  id="titulo-pacientes"
                  className="font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  Pesquisar pacientes
                </h2>
                <p className="text-xs text-slate-500">
                  Pacientes que já estão no CRM não podem ser selecionados novamente.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalPacientesAberto(false)}
                aria-label="Fechar pesquisa de pacientes"
                className={`rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${CLASSE_FOCO}`}
              >
                <X size={18} />
              </button>
            </header>

            <div className="flex flex-col gap-2.5 border-b border-slate-100 bg-slate-50 p-4 sm:flex-row">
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
                  className={`w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm ${CLASSE_FOCO}`}
                />
              </label>

              <label className="sr-only" htmlFor="etapa-importacao">
                Etapa inicial dos pacientes importados
              </label>
              <select
                id="etapa-importacao"
                value={etapaDestinoImport}
                onChange={(e) =>
                  setEtapaDestinoImport(
                    e.target.value as CrmStage
                  )
                }
                className={`rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium ${CLASSE_FOCO}`}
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
                            ? "cursor-pointer border-[#1e3a8a] bg-blue-50/70"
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
                            {paciente.nome || "Sem nome"}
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
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">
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
                  className={`rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 ${CLASSE_FOCO}`}
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  disabled={
                    salvandoImportacao || totalSelecionados === 0
                  }
                  onClick={() => void importarSelecionados()}
                  className={`flex items-center gap-1.5 rounded-xl bg-[#1e3a8a] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-40 ${CLASSE_FOCO}`}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onClick={(e) =>
            e.target === e.currentTarget && setModalNovoAberto(false)
          }
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-novo-card"
            className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2
                  id="titulo-novo-card"
                  className="font-serif text-lg font-bold text-[#1e3a8a]"
                >
                  Novo atendimento
                </h2>
                <p className="text-xs text-slate-500">
                  Preencha os dados básicos para adicionar à esteira.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalNovoAberto(false)}
                aria-label="Fechar formulário"
                className={`rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 ${CLASSE_FOCO}`}
              >
                <X size={18} />
              </button>
            </header>

            <form
              onSubmit={criarCardManual}
              className="space-y-3.5 p-5"
            >
              <div>
                <label
                  htmlFor="novo-paciente"
                  className="mb-1 block text-xs font-semibold text-slate-600"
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
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm ${CLASSE_FOCO}`}
                />
              </div>

              <div>
                <label
                  htmlFor="novo-responsavel"
                  className="mb-1 block text-xs font-semibold text-slate-600"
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
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm ${CLASSE_FOCO}`}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="novo-telefone"
                    className="mb-1 block text-xs font-semibold text-slate-600"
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
                    className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm ${CLASSE_FOCO}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="novo-etapa"
                    className="mb-1 block text-xs font-semibold text-slate-600"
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
                    className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm ${CLASSE_FOCO}`}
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
                  className="mb-1 block text-xs font-semibold text-slate-600"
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
                  className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm ${CLASSE_FOCO}`}
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalNovoAberto(false)}
                  className={`rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 ${CLASSE_FOCO}`}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={salvandoNovo}
                  className={`rounded-xl bg-[#1e3a8a] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-50 ${CLASSE_FOCO}`}
                >
                  {salvandoNovo ? "Salvando…" : "Adicionar à esteira"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
