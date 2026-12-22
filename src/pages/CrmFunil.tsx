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
  { id: "PRIMEIRO_CONTATO", titulo: "1. Primeiro contato", descricao: "Acolhimento e triagem inicial" },
  { id: "FECHAMENTO", titulo: "2. Fechamento", descricao: "Condição aceita e alinhamento" },
  { id: "AGENDAMENTO", titulo: "3. Agendamento", descricao: "Sessões e turno organizados" },
  { id: "CONSULTAS_CONCLUIDAS", titulo: "4. Consultas finalizadas", descricao: "Testagem concluída" },
  { id: "ELABORACAO_LAUDO_30D", titulo: "5. Prazo de 30 dias (Laudo)", descricao: "Cronômetro de 30 dias corridos" },
  { id: "LAUDO_ENTREGUE", titulo: "6. Entrega do laudo", descricao: "Laudo entregue e devolutiva" },
];

const TENANT_ID_PADRAO = "570e7e68-3f5a-4144-bc6d-429819e57119";
const MS_POR_DIA = 24 * 60 * 60 * 1000;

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
  if (Number.isNaN(inicioMs)) {
    return {
      ativo: false,
      diasRestantes: prazoDias,
      diasDecorridos: 0,
      percentual: 0,
      statusLabel: "Data inválida",
      urgente: false,
      atrasado: false,
    };
  }

  const totalMs = prazoDias * MS_POR_DIA;
  const decorridoMs = Math.max(0, agoraMs - inicioMs);
  const restanteMs = totalMs - decorridoMs;

  const diasDecorridos = Math.floor(decorridoMs / MS_POR_DIA);
  const diasRestantes = Math.ceil(restanteMs / MS_POR_DIA);
  const percentual = Math.min(100, Math.max(0, Math.round((decorridoMs / totalMs) * 100)));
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
  arrastando: boolean;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onMoverPorSeta: (contato: CrmContato, direcao: -1 | 1) => void;
  onCiclarEtapa: (contato: CrmContato) => void;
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
  arrastando,
  onDragStart,
  onDragEnd,
  onMoverPorSeta,
  onCiclarEtapa,
  onAtualizarSessoes,
  onAtualizarEtapa,
  onAbrirEdicao,
  onAbrirConversa,
  onExcluirContato,
  onAlternarRetomada,
}: CardContatoCrmProps) {
  const prazo = contato.prazo_laudo_dias || 30;
  const timer = calcularCronometro30Dias(contato.consultas_finalizadas_em, prazo, agoraMs);
  const sessoesFeitas = contato.sessoes_concluidas || 0;
  const sessoesTotal = contato.sessoes_previstas || 8;
  const foneWa = limparTelefone(contato.phone);
  const retomadaPausada = Boolean(contato.fechado || contato.opt_out_followup);

  const corCronometro = timer.atrasado
    ? "bg-red-50 border-red-200 text-red-900"
    : timer.urgente
    ? "bg-amber-50 border-amber-300 text-amber-950"
    : "bg-white border-slate-200 text-slate-800";

  const corBarra = timer.atrasado
    ? "bg-red-600"
    : timer.urgente
    ? "bg-amber-500"
    : "bg-[#1e3a8a]";

  return (
    <div
      draggable
      onDragStart={(e) => {
        onDragStart(contato.id);
        e.dataTransfer.setData("text/plain", contato.id);
      }}
      onDragEnd={onDragEnd}
      className={`border border-slate-200 rounded-2xl p-3.5 space-y-2.5 bg-slate-50/70 cursor-grab active:cursor-grabbing transition ${
        arrastando ? "opacity-50" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold text-sm text-slate-900 truncate">
            {contato.responsavel_nome || "Contato sem nome"}
          </div>
          <div className="text-xs text-slate-600 truncate">
            Paciente: <strong>{contato.paciente_nome || "Não informado"}</strong>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onAbrirEdicao(contato)}
            title="Editar nome e vincular paciente"
            className="text-xs font-semibold text-slate-700 hover:text-[#1e3a8a] flex items-center gap-1 bg-white border border-slate-200 px-2 py-0.5 rounded-md"
          >
            <Pencil size={11} /> Editar
          </button>
          <button
            type="button"
            disabled={salvando}
            onClick={() => onExcluirContato(contato)}
            title="Excluir da esteira"
            className="text-xs font-semibold text-red-700 hover:bg-red-50 flex items-center bg-white border border-red-200 px-1.5 py-0.5 rounded-md disabled:opacity-40"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>

      <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
        <span className="truncate">Serviço: {contato.servico_interesse || "Não informado"}</span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onAbrirConversa(contato)}
            className="text-[11px] font-semibold text-[#1e3a8a] hover:underline flex items-center gap-1"
          >
            <MessageSquare size={12} /> Conversa
          </button>
          {foneWa && !foneWa.startsWith("pac") && !foneWa.startsWith("manual") && (
            <a
              href={`https://wa.me/${foneWa}`}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-semibold text-[#1e3a8a] underline"
            >
              WhatsApp
            </a>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-1.5 pt-0.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={salvando || etapaIdx === 0}
            onClick={() => onMoverPorSeta(contato, -1)}
            title="Etapa anterior"
            className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:opacity-35"
          >
            ←
          </button>
          <button
            type="button"
            disabled={salvando || etapaIdx === ETAPAS.length - 1}
            onClick={() => onMoverPorSeta(contato, 1)}
            title="Próxima etapa"
            className="px-2.5 py-1 text-xs font-bold rounded-lg border border-[#1e3a8a] bg-[#1e3a8a] text-white hover:opacity-95 disabled:opacity-35"
          >
            →
          </button>
        </div>

        <button
          type="button"
          disabled={salvando}
          onClick={() => onCiclarEtapa(contato)}
          title="Avançar em sequência"
          className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-[#C9A227] bg-[#C9A227]/20 text-[#1e3a8a] hover:bg-[#C9A227]/35 disabled:opacity-40"
        >
          Ciclar
        </button>
      </div>

      <div className="bg-white p-2.5 rounded-xl border border-slate-200 space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600">
            Consultas: <strong>{sessoesFeitas}/{sessoesTotal}</strong>
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => onAtualizarSessoes(contato, sessoesFeitas - 1)}
              className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700"
            >
              -
            </button>
            <button
              type="button"
              onClick={() => onAtualizarSessoes(contato, sessoesFeitas + 1)}
              className="px-2 py-0.5 rounded-md bg-[#1e3a8a] text-white hover:opacity-95"
            >
              +1 sessão
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            retomadaPausada
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          {retomadaPausada ? "Retomada pausada" : "Retomada ativa"}
        </span>

        <button
          type="button"
          disabled={salvando}
          onClick={() => onAlternarRetomada(contato)}
          className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition disabled:opacity-40 ${
            retomadaPausada
              ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              : "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
          }`}
        >
          {retomadaPausada ? "Reativar retomada" : "Fechar / Pausar retomada"}
        </button>
      </div>

      {(etapaId === "CONSULTAS_CONCLUIDAS" ||
        etapaId === "ELABORACAO_LAUDO_30D" ||
        timer.ativo) && (
        <div className={`p-2.5 rounded-xl border text-xs space-y-1.5 ${corCronometro}`}>
          <div className="flex items-center justify-between font-semibold">
            <span>Cronômetro do laudo (30d)</span>
            <span>{timer.statusLabel}</span>
          </div>
          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div className={`h-full transition-all ${corBarra}`} style={{ width: `${timer.percentual}%` }} />
          </div>
          {timer.ativo && (
            <div className="text-[11px] text-slate-600">
              Decorridos: {timer.diasDecorridos} dia(s) desde a conclusão das consultas.
            </div>
          )}
        </div>
      )}

      {contato.laudo_entregue_em && (
        <div className="text-[11px] text-emerald-700 font-medium">
          Laudo entregue em: {new Date(contato.laudo_entregue_em).toLocaleDateString("pt-BR")}
        </div>
      )}

      <div className="pt-1">
        <select
          disabled={salvando}
          value={contato.crm_stage || "PRIMEIRO_CONTATO"}
          onChange={(e) => onAtualizarEtapa(contato, e.target.value as CrmStage)}
          className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-medium text-slate-800"
        >
          {ETAPAS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.titulo}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function CrmFunil() {
  const [contatos, setContatos] = useState<CrmContato[]>([]);
  const [loading, setLoading] = useState(true);
  const [salvandoImportacao, setSalvandoImportacao] = useState(false);
  const [busca, setBusca] = useState("");
  const [etapaFiltro, setEtapaFiltro] = useState<string>("TODAS");
  const [agoraMs, setAgoraMs] = useState<number>(Date.now());
  const [salvandoId, setSalvandoId] = useState<string | null>(null);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const [colunaSobre, setColunaSobre] = useState<CrmStage | null>(null);

  const [auditoriaLogs, setAuditoriaLogs] = useState<RegistroAuditoria[]>([]);
  const [modalAuditoriaAberto, setModalAuditoriaAberto] = useState(false);

  const [modalPacientesAberto, setModalPacientesAberto] = useState(false);
  const [pacientesCadastrados, setPacientesCadastrados] = useState<PacienteCadastrado[]>([]);
  const [carregandoPacientes, setCarregandoPacientes] = useState(false);
  const [buscaPacienteModal, setBuscaPacienteModal] = useState("");
  const [etapaDestinoImport, setEtapaDestinoImport] = useState<CrmStage>("AGENDAMENTO");
  const [selecionadosIds, setSelecionadosIds] = useState<Record<string, boolean>>({});

  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const [novoCard, setNovoCard] = useState({
    paciente_nome: "",
    responsavel_nome: "",
    phone: "",
    servico_interesse: "Avaliação Neuropsicológica",
    crm_stage: "AGENDAMENTO" as CrmStage,
    sessoes_concluidas: 0,
    sessoes_previstas: 8,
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
    const timer = setInterval(() => setAgoraMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  async function carregarContatos() {
    setLoading(true);
    const { data, error } = await supabase
      .from("sara_contacts")
      .select("*")
      .order("updated_at", { ascending: false });

    if (!error && Array.isArray(data)) {
      const lista = data as CrmContato[];
      setContatos(lista);
      registrarAuditoria(
        "CARREGAR_ESTEIRA",
        "sara_contacts",
        `${lista.length} registro(s) exibido(s) na esteira.`,
        "OK"
      );
    } else {
      registrarAuditoria(
        "CARREGAR_ESTEIRA",
        "sara_contacts",
        error?.message || "Falha ao carregar registros.",
        "ERRO"
      );
    }
    setLoading(false);
  }

  useEffect(() => {
    carregarContatos();
  }, []);

  async function alternarRetomada(contato: CrmContato) {
    const estaPausado = Boolean(contato.fechado || contato.opt_out_followup);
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
        ? "Marcado como fechado; Sara não enviará mais follow-up."
        : "Retomada reativada para este contato."
    );
  }

  async function excluirContato(contato: CrmContato) {
    const nomeAlvo = contato.paciente_nome || contato.responsavel_nome || contato.phone || contato.id;
    const confirmou = window.confirm(`Deseja realmente excluir "${nomeAlvo}" da esteira do CRM?`);
    if (!confirmou) return;

    setSalvandoId(contato.id);
    const { error } = await supabase.from("sara_contacts").delete().eq("id", contato.id);

    if (!error) {
      setContatos((prev) => prev.filter((item) => item.id !== contato.id));
      registrarAuditoria(
        "EXCLUIR_CARD",
        nomeAlvo,
        `Removido da esteira (id: ${contato.id}, etapa anterior: ${contato.crm_stage || "PRIMEIRO_CONTATO"}).`,
        "OK"
      );
    } else {
      registrarAuditoria(
        "EXCLUIR_CARD",
        nomeAlvo,
        error.message || "Erro ao excluir registro no Supabase.",
        "ERRO"
      );
    }
    setSalvandoId(null);
  }

  async function abrirEdicaoCard(contato: CrmContato) {
    setCardEditando(contato);
    const pacAtual = contato.paciente_nome || "";
    const respAtual = contato.responsavel_nome || "";
    const ehProprio =
      pacAtual.toLowerCase() === "o próprio" ||
      pacAtual.toLowerCase() === "o proprio" ||
      (Boolean(respAtual) && respAtual.toLowerCase() === pacAtual.toLowerCase());

    setFormEdicao({
      responsavel_nome: respAtual === "Contato sem nome" ? "" : respAtual,
      paciente_nome: pacAtual === "Não informado" ? "" : pacAtual,
      servico_interesse: contato.servico_interesse || "",
      eOProprio: ehProprio,
    });

    if (pacientesCadastrados.length === 0) {
      const { data } = await supabase
        .from("pacientes")
        .select("id, nome, telefone, cpf")
        .order("nome", { ascending: true })
        .limit(300);
      if (Array.isArray(data)) {
        setPacientesCadastrados(data as PacienteCadastrado[]);
      }
    }
  }

  async function salvarEdicaoCard(e: React.FormEvent) {
    e.preventDefault();
    if (!cardEditando) return;

    setSalvandoEdicao(true);
    try {
      const respLimpo = formEdicao.responsavel_nome.trim() || null;
      const pacLimpo = formEdicao.eOProprio
        ? respLimpo || formEdicao.paciente_nome.trim() || "o próprio"
        : formEdicao.paciente_nome.trim() || null;

      const patch = {
        responsavel_nome: respLimpo,
        paciente_nome: pacLimpo,
        servico_interesse: formEdicao.servico_interesse.trim() || null,
        updated_at: new Date().toISOString(),
      };

      await persistirPatchContato(
        cardEditando.id,
        patch,
        "EDITAR_VINCULO",
        `Responsável: "${respLimpo || "-"}" | Paciente: "${pacLimpo || "-"}" | Serviço: "${patch.servico_interesse || "-"}"`
      );
      setCardEditando(null);
    } finally {
      setSalvandoEdicao(false);
    }
  }

  async function abrirConversaCard(contato: CrmContato) {
    setCardConversa(contato);
    setMensagensConversa([]);
    setCarregandoConversa(true);

    try {
      const foneLimpo = limparTelefone(contato.phone);
      const linhas: string[] = [];

      if (foneLimpo) {
        const { data: rows } = await supabase
          .from("n8n_chat_histories")
          .select("id, session_id, message")
          .ilike("session_id", `%${foneLimpo.slice(-8)}%`)
          .order("id", { ascending: true })
          .limit(100);

        if (Array.isArray(rows)) {
          for (const row of rows) {
            let msgObj: any = row.message;
            if (typeof msgObj === "string") {
              try {
                msgObj = JSON.parse(msgObj);
              } catch {
                msgObj = { content: msgObj };
              }
            }
            const tipo = msgObj?.type || msgObj?.role || "";
            const conteudo = String(msgObj?.content ?? msgObj?.text ?? "")
              .replace(/\|\|[\s\S]*?\|\|/g, "")
              .trim();
            if (!conteudo) continue;
            const autor =
              tipo === "ai" || tipo === "assistant" || tipo === "bot" ? "Sara" : "Contato";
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
        `${linhas.length} linha(s) carregada(s) do histórico.`,
        "OK"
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

      if (!error && Array.isArray(data)) {
        setPacientesCadastrados(data as PacienteCadastrado[]);
      }
    } finally {
      setCarregandoPacientes(false);
    }
  }

  function jaEstaNoCrm(pac: PacienteCadastrado): boolean {
    const foneLimpo = limparTelefone(pac.telefone);
    const nomeLimpo = String(pac.nome || "").trim().toLowerCase();

    return contatos.some((c) => {
      const foneCrm = limparTelefone(c.phone);
      const nomeCrm = String(c.paciente_nome || "").trim().toLowerCase();
      if (foneLimpo && foneCrm && foneLimpo === foneCrm) return true;
      if (nomeLimpo && nomeCrm && nomeLimpo === nomeCrm) return true;
      return false;
    });
  }

  function montarRegistroCrm(
    pac: PacienteCadastrado,
    etapaDestino: CrmStage,
    agoraIso: string
  ): Partial<CrmContato> {
    const nomePac = String(pac.nome || "").trim() || "Não informado";
    const foneLimpo = limparTelefone(pac.telefone);
    const ehLaudoOuConcluido =
      etapaDestino === "CONSULTAS_CONCLUIDAS" || etapaDestino === "ELABORACAO_LAUDO_30D";
    const ehEtapaFinal =
      etapaDestino === "AGENDAMENTO" ||
      etapaDestino === "CONSULTAS_CONCLUIDAS" ||
      etapaDestino === "ELABORACAO_LAUDO_30D" ||
      etapaDestino === "LAUDO_ENTREGUE";

    return {
      tenant_id: TENANT_ID_PADRAO,
      phone: foneLimpo || `pac-${pac.id}-${Date.now()}`,
      responsavel_nome: pac.responsavel || pac.nome_responsavel || nomePac,
      paciente_nome: nomePac,
      servico_interesse: pac.servico || pac.convenio || "Avaliação / Atendimento Clínico",
      perfil_clinico: "GERAL",
      crm_stage: etapaDestino,
      fechado: ehEtapaFinal,
      opt_out_followup: ehEtapaFinal,
      sessoes_concluidas: ehLaudoOuConcluido ? 8 : 1,
      sessoes_previstas: 8,
      consultas_finalizadas_em: ehLaudoOuConcluido ? agoraIso : null,
      prazo_laudo_dias: 30,
      updated_at: agoraIso,
    };
  }

  async function importarSelecionados() {
    const escolhidos = pacientesCadastrados.filter((p) => selecionadosIds[String(p.id)]);
    if (escolhidos.length === 0) return;

    setSalvandoImportacao(true);
    try {
      const agoraIso = new Date().toISOString();
      const novosRegistros = escolhidos.map((pac) => montarRegistroCrm(pac, etapaDestinoImport, agoraIso));
      const nomes = escolhidos.map((p) => p.nome || `ID ${p.id}`).join(", ");

      const { data: inseridos, error: errInsert } = await supabase
        .from("sara_contacts")
        .insert(novosRegistros)
        .select("*");

      if (!errInsert && Array.isArray(inseridos)) {
        setContatos((prev) => [...(inseridos as CrmContato[]), ...prev]);
        registrarAuditoria(
          "IMPORTAR_PACIENTES",
          nomes,
          `${escolhidos.length} paciente(s) importado(s) para etapa ${etapaDestinoImport}.`,
          "OK"
        );
      } else {
        await carregarContatos();
        registrarAuditoria(
          "IMPORTAR_PACIENTES",
          nomes,
          errInsert?.message || "Importação enviada; esteira recarregada.",
          errInsert ? "ERRO" : "OK"
        );
      }
      setModalPacientesAberto(false);
    } finally {
      setSalvandoImportacao(false);
    }
  }

  async function criarCardManual(e: React.FormEvent) {
    e.preventDefault();
    if (!novoCard.paciente_nome.trim()) return;

    setSalvandoNovo(true);
    try {
      const agoraIso = new Date().toISOString();
      const foneLimpo = limparTelefone(novoCard.phone) || `manual-${Date.now()}`;
      const ehLaudoOuConcluido =
        novoCard.crm_stage === "CONSULTAS_CONCLUIDAS" ||
        novoCard.crm_stage === "ELABORACAO_LAUDO_30D";
      const ehEtapaFinal =
        novoCard.crm_stage === "AGENDAMENTO" ||
        novoCard.crm_stage === "CONSULTAS_CONCLUIDAS" ||
        novoCard.crm_stage === "ELABORACAO_LAUDO_30D" ||
        novoCard.crm_stage === "LAUDO_ENTREGUE";

      const payload: Partial<CrmContato> = {
        tenant_id: TENANT_ID_PADRAO,
        phone: foneLimpo,
        responsavel_nome: novoCard.responsavel_nome.trim() || novoCard.paciente_nome.trim(),
        paciente_nome: novoCard.paciente_nome.trim(),
        servico_interesse: novoCard.servico_interesse.trim() || "Atendimento Clínico",
        perfil_clinico: "GERAL",
        crm_stage: novoCard.crm_stage,
        fechado: ehEtapaFinal,
        opt_out_followup: ehEtapaFinal,
        sessoes_concluidas: Number(novoCard.sessoes_concluidas) || 0,
        sessoes_previstas: Number(novoCard.sessoes_previstas) || 8,
        consultas_finalizadas_em: ehLaudoOuConcluido ? agoraIso : null,
        prazo_laudo_dias: 30,
        updated_at: agoraIso,
      };

      const { data: inseridos, error } = await supabase
        .from("sara_contacts")
        .insert([payload])
        .select("*");

      if (!error && Array.isArray(inseridos) && inseridos[0]) {
        setContatos((prev) => [inseridos[0] as CrmContato, ...prev]);
        registrarAuditoria(
          "CRIAR_CARD",
          payload.paciente_nome || foneLimpo,
          `Card criado manualmente na etapa ${payload.crm_stage}.`,
          "OK"
        );
      } else {
        await carregarContatos();
        registrarAuditoria(
          "CRIAR_CARD",
          payload.paciente_nome || foneLimpo,
          error?.message || "Falha ao criar card.",
          error ? "ERRO" : "OK"
        );
      }

      setModalNovoAberto(false);
      setNovoCard({
        paciente_nome: "",
        responsavel_nome: "",
        phone: "",
        servico_interesse: "Avaliação Neuropsicológica",
        crm_stage: "AGENDAMENTO",
        sessoes_concluidas: 0,
        sessoes_previstas: 8,
      });
    } finally {
      setSalvandoNovo(false);
    }
  }

  async function persistirPatchContato(
    contatoId: string,
    patch: Partial<CrmContato> & { updated_at: string },
    acaoAuditoria = "ATUALIZAR_CARD",
    detalheAuditoria = "Campos atualizados."
  ) {
    setSalvandoId(contatoId);
    const alvoAtual = contatos.find((c) => c.id === contatoId);
    const nomeAlvo =
      alvoAtual?.paciente_nome || alvoAtual?.responsavel_nome || alvoAtual?.phone || contatoId;

    const { error } = await supabase.from("sara_contacts").update(patch).eq("id", contatoId);
    if (!error) {
      setContatos((prev) =>
        prev.map((item) => (item.id === contatoId ? { ...item, ...patch } : item))
      );
      registrarAuditoria(acaoAuditoria, nomeAlvo, detalheAuditoria, "OK");
    } else {
      registrarAuditoria(
        acaoAuditoria,
        nomeAlvo,
        error.message || "Falha ao salvar alteração no Supabase.",
        "ERRO"
      );
    }
    setSalvandoId(null);
  }

  async function atualizarEtapa(contato: CrmContato, novaEtapa: CrmStage) {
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
      (novaEtapa === "CONSULTAS_CONCLUIDAS" || novaEtapa === "ELABORACAO_LAUDO_30D") &&
      !contato.consultas_finalizadas_em
    ) {
      patch.consultas_finalizadas_em = agoraIso;
    }

    if (novaEtapa === "LAUDO_ENTREGUE" && !contato.laudo_entregue_em) {
      patch.laudo_entregue_em = agoraIso;
    }

    await persistirPatchContato(
      contato.id,
      patch,
      "MOVER_ETAPA",
      `Etapa: ${contato.crm_stage || "PRIMEIRO_CONTATO"} → ${novaEtapa}.${
        etapasFinais.includes(novaEtapa) ? " Retomada pausada automaticamente." : ""
      }`
    );
  }

  function moverPorSeta(contato: CrmContato, direcao: -1 | 1) {
    const atual = contato.crm_stage || "PRIMEIRO_CONTATO";
    const idx = ETAPAS.findIndex((e) => e.id === atual);
    const proximoIdx = idx + direcao;
    if (proximoIdx >= 0 && proximoIdx < ETAPAS.length) {
      atualizarEtapa(contato, ETAPAS[proximoIdx].id);
    }
  }

  function ciclarEtapa(contato: CrmContato) {
    const atual = contato.crm_stage || "PRIMEIRO_CONTATO";
    const idx = ETAPAS.findIndex((e) => e.id === atual);
    const proximoIdx = (idx + 1) % ETAPAS.length;
    atualizarEtapa(contato, ETAPAS[proximoIdx].id);
  }

  async function atualizarSessoes(contato: CrmContato, novasSessoes: number) {
    const valorLimpo = Math.max(0, novasSessoes);
    const previstas = contato.sessoes_previstas || 8;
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

    if (valorLimpo >= previstas && !contato.consultas_finalizadas_em) {
      patch.consultas_finalizadas_em = agoraIso;
      patch.fechado = true;
      patch.opt_out_followup = true;
      if (!contato.crm_stage || etapasIniciais.has(contato.crm_stage)) {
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
    return contatos.filter((c) => {
      const etapaAtual = c.crm_stage || "PRIMEIRO_CONTATO";
      if (etapaFiltro !== "TODAS" && etapaAtual !== etapaFiltro) return false;
      if (!termo) return true;
      return (
        (c.responsavel_nome || "").toLowerCase().includes(termo) ||
        (c.paciente_nome || "").toLowerCase().includes(termo) ||
        (c.phone || "").toLowerCase().includes(termo) ||
        (c.servico_interesse || "").toLowerCase().includes(termo)
      );
    });
  }, [contatos, busca, etapaFiltro]);

  const pacientesFiltradosModal = useMemo(() => {
    const termo = buscaPacienteModal.trim().toLowerCase();
    if (!termo) return pacientesCadastrados;
    return pacientesCadastrados.filter((p) => {
      const nome = String(p.nome || "").toLowerCase();
      const fone = limparTelefone(p.telefone);
      const cpf = String(p.cpf || "").replace(/\D/g, "");
      const termoDigitos = termo.replace(/\D/g, "");
      return (
        nome.includes(termo) ||
        (termoDigitos && (fone.includes(termoDigitos) || cpf.includes(termoDigitos)))
      );
    });
  }, [pacientesCadastrados, buscaPacienteModal]);

  const totalSelecionados = Object.values(selecionadosIds).filter(Boolean).length;

  return (
    <div className="serclin-legivel min-h-screen bg-slate-50 text-slate-900 p-4 md:p-6">
      <style>{`
        .serclin-legivel {
          font-family: Inter, "Segoe UI", Arial, sans-serif;
          font-size: 16px;
          line-height: 1.55;
        }

        .serclin-legivel [class~="text-xs"] {
          font-size: 14px !important;
          line-height: 1.5 !important;
        }

        .serclin-legivel [class~="text-[10px]"] {
          font-size: 12px !important;
          line-height: 1.45 !important;
        }

        .serclin-legivel [class~="text-[11px]"] {
          font-size: 13px !important;
          line-height: 1.5 !important;
        }

        .serclin-legivel [class~="text-slate-400"] {
          color: #64748b !important;
        }

        .serclin-legivel [class~="text-slate-500"] {
          color: #475569 !important;
        }

        .serclin-legivel button,
        .serclin-legivel input,
        .serclin-legivel select {
          font-family: inherit;
        }
      `}</style>

      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={irParaHome}
              aria-label="Início"
              title="Início"
              className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 text-[#1e3a8a] hover:bg-blue-50 flex items-center justify-center shrink-0 transition"
            >
              <Home size={18} />
            </button>

            <img
              src={logoSer2}
              alt="SerClin"
              className="w-11 h-11 object-contain shrink-0"
            />

            <div>
              <span className="block font-serif font-black text-xl tracking-wide text-[#1e3a8a] leading-none">
                SERCLIN
              </span>
              <span className="block text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase mt-1">
                NEUROPSICOLOGIA INTEGRADA • CRM CLÍNICO
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar responsável, paciente ou telefone..."
              className="px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
            />

            <select
              value={etapaFiltro}
              onChange={(e) => setEtapaFiltro(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
            >
              <option value="TODAS">Todas as etapas</option>
              {ETAPAS.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.titulo}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={abrirModalPesquisaPacientes}
              className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#1e3a8a] bg-blue-50 text-[#1e3a8a] hover:bg-blue-100 flex items-center gap-1.5"
            >
              <Search size={14} /> Pesquisar Pacientes
            </button>

            <button
              type="button"
              onClick={() => setModalNovoAberto(true)}
              className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#C9A227] text-slate-950 hover:opacity-95 flex items-center gap-1"
            >
              <Plus size={14} /> Novo Card
            </button>

            <button
              type="button"
              onClick={() => setModalAuditoriaAberto(true)}
              className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 flex items-center gap-1.5"
            >
              <ClipboardList size={14} /> Auditoria ({auditoriaLogs.length})
            </button>

            <button
              type="button"
              onClick={carregarContatos}
              aria-label="Atualizar"
              title="Atualizar"
              className="px-3.5 py-2 text-sm font-medium rounded-xl bg-[#1e3a8a] text-white hover:opacity-95 flex items-center gap-1.5"
            >
              <RefreshCw size={15} /> Atualizar
            </button>
          </div>
        </div>

        {loading ? (
          <div className="bg-white p-8 rounded-3xl border border-slate-200 text-center text-slate-600">
            Carregando fichas do CRM...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ETAPAS.map((etapa, etapaIdx) => {
              const cardsEtapa = filtrados.filter(
                (c) => (c.crm_stage || "PRIMEIRO_CONTATO") === etapa.id
              );
              const estaSobreColuna = colunaSobre === etapa.id;

              return (
                <div
                  key={etapa.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (colunaSobre !== etapa.id) setColunaSobre(etapa.id);
                  }}
                  onDragLeave={() => {
                    if (colunaSobre === etapa.id) setColunaSobre(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setColunaSobre(null);
                    const idSolto = e.dataTransfer.getData("text/plain") || arrastandoId;
                    if (!idSolto) return;
                    const cardEncontrado = contatos.find((item) => item.id === idSolto);
                    if (cardEncontrado && (cardEncontrado.crm_stage || "PRIMEIRO_CONTATO") !== etapa.id) {
                      atualizarEtapa(cardEncontrado, etapa.id);
                    }
                    setArrastandoId(null);
                  }}
                  className={`rounded-3xl border p-4 flex flex-col gap-3 shadow-sm transition-colors ${
                    estaSobreColuna
                      ? "bg-blue-50/80 border-[#1e3a8a] border-2"
                      : "bg-white border-slate-200/80"
                  }`}
                >
                  <div className="border-b border-slate-100 pb-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="font-serif font-bold text-base text-[#1e3a8a]">{etapa.titulo}</h2>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#C9A227]/20 text-[#1e3a8a]">
                        {cardsEtapa.length}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{etapa.descricao}</p>
                  </div>

                  <div className="space-y-3">
                    {cardsEtapa.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">
                        Arraste um card para cá ou mova com as setas.
                      </p>
                    ) : (
                      cardsEtapa.map((c) => (
                        <CardContatoCrm
                          key={c.id}
                          contato={c}
                          etapaId={etapa.id}
                          etapaIdx={etapaIdx}
                          agoraMs={agoraMs}
                          salvando={salvandoId === c.id}
                          arrastando={arrastandoId === c.id}
                          onDragStart={setArrastandoId}
                          onDragEnd={() => {
                            setArrastandoId(null);
                            setColunaSobre(null);
                          }}
                          onMoverPorSeta={moverPorSeta}
                          onCiclarEtapa={ciclarEtapa}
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
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modalAuditoriaAberto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setModalAuditoriaAberto(false)}
        >
          <div className="bg-white w-full max-w-2xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-serif font-bold text-lg text-[#1e3a8a]">
                  Auditoria da Esteira CRM
                </h3>
                <p className="text-xs text-slate-500">
                  Registro de ações e alterações exibidas/executadas nesta sessão.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAuditoriaLogs([])}
                  className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={() => setModalAuditoriaAberto(false)}
                  className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">
              {auditoriaLogs.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">
                  Nenhuma ação registrada ainda.
                </p>
              ) : (
                auditoriaLogs.map((log) => (
                  <div
                    key={log.id}
                    className={`rounded-2xl border p-3 text-xs space-y-1 bg-white ${
                      log.status === "ERRO" ? "border-red-200" : "border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-bold px-2 py-0.5 rounded-md text-[10px] ${
                          log.status === "ERRO"
                            ? "bg-red-100 text-red-800"
                            : "bg-blue-50 text-[#1e3a8a]"
                        }`}
                      >
                        {log.acao}
                      </span>
                      <span className="text-[11px] text-slate-400">{log.ts}</span>
                    </div>
                    <div className="font-semibold text-slate-900">Alvo: {log.alvo}</div>
                    <div className="text-slate-600">{log.detalhe}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {cardEditando && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setCardEditando(null)}
        >
          <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-serif font-bold text-lg text-[#1e3a8a]">
                  Editar e Vincular Paciente
                </h3>
                <p className="text-xs text-slate-500">Fone: {cardEditando.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => setCardEditando(null)}
                className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={salvarEdicaoCard} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Vincular a Paciente Cadastrado
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    const pac = pacientesCadastrados.find((p) => String(p.id) === e.target.value);
                    if (pac && pac.nome) {
                      setFormEdicao((prev) => ({
                        ...prev,
                        paciente_nome: pac.nome || "",
                        responsavel_nome: prev.responsavel_nome || pac.nome || "",
                      }));
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-slate-50"
                >
                  <option value="">Selecione um paciente para preencher...</option>
                  {pacientesCadastrados.map((p) => (
                    <option key={String(p.id)} value={String(p.id)}>
                      {p.nome} {p.telefone ? `(${p.telefone})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nome de quem fala (Responsável)
                </label>
                <input
                  type="text"
                  value={formEdicao.responsavel_nome}
                  onChange={(e) =>
                    setFormEdicao((prev) => ({ ...prev, responsavel_nome: e.target.value }))
                  }
                  placeholder="Ex: Ana Paula"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formEdicao.eOProprio}
                  onChange={(e) =>
                    setFormEdicao((prev) => ({
                      ...prev,
                      eOProprio: e.target.checked,
                      paciente_nome: e.target.checked ? "o próprio" : prev.paciente_nome,
                    }))
                  }
                  className="w-4 h-4 accent-[#1e3a8a]"
                />
                A pessoa que fala é o próprio paciente
              </label>

              {!formEdicao.eOProprio && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nome do Paciente
                  </label>
                  <input
                    type="text"
                    value={formEdicao.paciente_nome}
                    onChange={(e) =>
                      setFormEdicao((prev) => ({ ...prev, paciente_nome: e.target.value }))
                    }
                    placeholder="Nome do paciente"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Serviço de Interesse
                </label>
                <input
                  type="text"
                  value={formEdicao.servico_interesse}
                  onChange={(e) =>
                    setFormEdicao((prev) => ({ ...prev, servico_interesse: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCardEditando(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoEdicao}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#1e3a8a] text-white hover:opacity-95"
                >
                  {salvandoEdicao ? "Salvando..." : "Salvar Vínculo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cardConversa && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setCardConversa(null)}
        >
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-serif font-bold text-lg text-[#1e3a8a]">
                  Conversa — {cardConversa.responsavel_nome || cardConversa.phone}
                </h3>
                <p className="text-xs text-slate-500">
                  Paciente: {cardConversa.paciente_nome || "Não informado"} • Tel:{" "}
                  {cardConversa.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCardConversa(null)}
                className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5 bg-slate-50">
              {carregandoConversa ? (
                <p className="text-sm text-slate-500 text-center py-6">Carregando histórico...</p>
              ) : mensagensConversa.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">
                  Nenhuma mensagem encontrada no histórico desse número.
                </p>
              ) : (
                mensagensConversa.map((linha, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-2xl p-3 text-xs text-slate-800 whitespace-pre-wrap"
                  >
                    {linha}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {modalPacientesAberto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setModalPacientesAberto(false)}
        >
          <div className="bg-white w-full max-w-2xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-serif font-bold text-lg text-[#1e3a8a]">
                  Pesquisar Pacientes Cadastrados
                </h3>
                <p className="text-xs text-slate-500">
                  Selecione os pacientes ativos ou em curso para colocar na esteira.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalPacientesAberto(false)}
                className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 bg-slate-50 border-b border-slate-100 flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={buscaPacienteModal}
                  onChange={(e) => setBuscaPacienteModal(e.target.value)}
                  placeholder="Digite nome, telefone ou CPF..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
                />
              </div>

              <select
                value={etapaDestinoImport}
                onChange={(e) => setEtapaDestinoImport(e.target.value as CrmStage)}
                className="text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white font-medium"
              >
                {ETAPAS.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.titulo}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {carregandoPacientes ? (
                <p className="text-sm text-slate-500 text-center py-8">Buscando pacientes...</p>
              ) : pacientesFiltradosModal.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">
                  Nenhum paciente encontrado.
                </p>
              ) : (
                pacientesFiltradosModal.map((pac) => {
                  const key = String(pac.id);
                  const marcado = Boolean(selecionadosIds[key]);
                  const noCrm = jaEstaNoCrm(pac);

                  return (
                    <label
                      key={key}
                      className={`flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer transition ${
                        marcado
                          ? "bg-blue-50/70 border-[#1e3a8a]"
                          : "bg-white border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={marcado}
                          onChange={(e) =>
                            setSelecionadosIds((prev) => ({
                              ...prev,
                              [key]: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 accent-[#1e3a8a] rounded"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 truncate">
                            {pac.nome || "Sem nome"}
                          </div>
                          <div className="text-xs text-slate-500 flex flex-wrap gap-x-3">
                            <span>Tel: {pac.telefone || "Não informado"}</span>
                            {pac.cpf && <span>CPF: {pac.cpf}</span>}
                          </div>
                        </div>
                      </div>

                      {noCrm && (
                        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 shrink-0 flex items-center gap-1">
                          <Check size={12} /> No CRM
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-white flex items-center justify-between gap-3">
              <span className="text-xs text-slate-600 font-medium">
                {totalSelecionados} selecionado(s)
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalPacientesAberto(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={salvandoImportacao || totalSelecionados === 0}
                  onClick={importarSelecionados}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#1e3a8a] text-white hover:opacity-95 disabled:opacity-40 flex items-center gap-1.5"
                >
                  <UserPlus size={14} />
                  {salvandoImportacao ? "Importando..." : `Importar (${totalSelecionados})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {modalNovoAberto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setModalNovoAberto(false)}
        >
          <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-serif font-bold text-lg text-[#1e3a8a]">Adicionar na Esteira</h3>
              <button
                type="button"
                onClick={() => setModalNovoAberto(false)}
                className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={criarCardManual} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nome do Paciente *</label>
                <input
                  type="text"
                  required
                  value={novoCard.paciente_nome}
                  onChange={(e) => setNovoCard({ ...novoCard, paciente_nome: e.target.value })}
                  placeholder="Ex: João Pedro"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Responsável (opcional)</label>
                <input
                  type="text"
                  value={novoCard.responsavel_nome}
                  onChange={(e) => setNovoCard({ ...novoCard, responsavel_nome: e.target.value })}
                  placeholder="Ex: Maria Clara"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">WhatsApp</label>
                  <input
                    type="text"
                    value={novoCard.phone}
                    onChange={(e) => setNovoCard({ ...novoCard, phone: e.target.value })}
                    placeholder="68999999999"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Etapa</label>
                  <select
                    value={novoCard.crm_stage}
                    onChange={(e) => setNovoCard({ ...novoCard, crm_stage: e.target.value as CrmStage })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    {ETAPAS.map((et) => (
                      <option key={et.id} value={et.id}>
                        {et.titulo}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Serviço</label>
                <input
                  type="text"
                  value={novoCard.servico_interesse}
                  onChange={(e) => setNovoCard({ ...novoCard, servico_interesse: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalNovoAberto(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoNovo}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#1e3a8a] text-white hover:opacity-95"
                >
                  {salvandoNovo ? "Salvando..." : "Salvar na Esteira"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CrmFunil;
