import React, { useEffect, useMemo, useState } from "react";
import { Home, RefreshCw, Search, UserPlus, X, Check, Plus } from "lucide-react";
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
  status?: string | null;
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
}: CardContatoCrmProps) {
  const prazo = contato.prazo_laudo_dias || 30;
  const timer = calcularCronometro30Dias(contato.consultas_finalizadas_em, prazo, agoraMs);
  const sessoesFeitas = contato.sessoes_concluidas || 0;
  const sessoesTotal = contato.sessoes_previstas || 8;
  const foneWa = limparTelefone(contato.phone);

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
        <div>
          <div className="font-semibold text-sm text-slate-900">
            {contato.responsavel_nome || "Contato sem nome"}
          </div>
          <div className="text-xs text-slate-600">
            Paciente: <strong>{contato.paciente_nome || "Não informado"}</strong>
          </div>
        </div>
        {foneWa && !foneWa.startsWith("pac") && (
          <a
            href={`https://wa.me/${foneWa}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-[#1e3a8a] underline shrink-0"
          >
            WhatsApp
          </a>
        )}
      </div>

      <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
        <span>Serviço: {contato.servico_interesse || "Não informado"}</span>
        {contato.turno_preferencia && <span>Turno: {contato.turno_preferencia}</span>}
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

export default function CrmFunil() {
  const [contatos, setContatos] = useState<CrmContato[]>([]);
  const [loading, setLoading] = useState(true);
  const [importandoSistema, setImportandoSistema] = useState(false);
  const [etapaImportacao, setEtapaImportacao] = useState<CrmStage>("AGENDAMENTO");
  const [busca, setBusca] = useState("");
  const [etapaFiltro, setEtapaFiltro] = useState<string>("TODAS");
  const [agoraMs, setAgoraMs] = useState<number>(Date.now());
  const [salvandoId, setSalvandoId] = useState<string | null>(null);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const [colunaSobre, setColunaSobre] = useState<CrmStage | null>(null);

  // Modal de pesquisa e importação de pacientes ativos/cadastrados
  const [modalPacientesAberto, setModalPacientesAberto] = useState(false);
  const [pacientesCadastrados, setPacientesCadastrados] = useState<PacienteCadastrado[]>([]);
  const [carregandoPacientes, setCarregandoPacientes] = useState(false);
  const [buscaPacienteModal, setBuscaPacienteModal] = useState("");
  const [selecionadosIds, setSelecionadosIds] = useState<Record<string, boolean>>({});

  // Modal de criação manual rápida de card na esteira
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
      setContatos(data as CrmContato[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    carregarContatos();
  }, []);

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

    return {
      tenant_id: TENANT_ID_PADRAO,
      phone: foneLimpo || `pac-${pac.id}-${Date.now()}`,
      responsavel_nome: pac.responsavel || pac.nome_responsavel || nomePac,
      paciente_nome: nomePac,
      servico_interesse: pac.servico || pac.convenio || "Avaliação / Atendimento Clínico",
      perfil_clinico: "GERAL",
      crm_stage: etapaDestino,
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

    setImportandoSistema(true);
    try {
      const agoraIso = new Date().toISOString();
      const novosRegistros = escolhidos.map((pac) => montarRegistroCrm(pac, etapaImportacao, agoraIso));

      const { data: inseridos, error: errInsert } = await supabase
        .from("sara_contacts")
        .insert(novosRegistros)
        .select("*");

      if (!errInsert && Array.isArray(inseridos)) {
        setContatos((prev) => [...(inseridos as CrmContato[]), ...prev]);
      } else {
        await carregarContatos();
      }
      setModalPacientesAberto(false);
    } finally {
      setImportandoSistema(false);
    }
  }

  async function importarPacientesDoSistema() {
    setImportandoSistema(true);
    try {
      const { data: pacientesDb, error } = await supabase
        .from("pacientes")
        .select("*")
        .order("id", { ascending: false })
        .limit(200);

      if (error || !Array.isArray(pacientesDb)) return;

      const telefonesExistentes = new Set(
        contatos.map((c) => limparTelefone(c.phone)).filter(Boolean)
      );
      const nomesExistentes = new Set(
        contatos.map((c) => String(c.paciente_nome || "").trim().toLowerCase()).filter(Boolean)
      );

      const agoraIso = new Date().toISOString();
      const novosRegistros: Partial<CrmContato>[] = [];

      for (const pac of pacientesDb) {
        const nomePac = String(pac.nome || "").trim();
        const foneLimpo = limparTelefone(pac.telefone);
        if (!nomePac && !foneLimpo) continue;
        if (foneLimpo && telefonesExistentes.has(foneLimpo)) continue;
        if (nomePac && nomesExistentes.has(nomePac.toLowerCase())) continue;

        novosRegistros.push(montarRegistroCrm(pac, etapaImportacao, agoraIso));

        if (foneLimpo) telefonesExistentes.add(foneLimpo);
        if (nomePac) nomesExistentes.add(nomePac.toLowerCase());
      }

      if (novosRegistros.length > 0) {
        const { data: inseridos, error: errInsert } = await supabase
          .from("sara_contacts")
          .insert(novosRegistros)
          .select("*");

        if (!errInsert && Array.isArray(inseridos)) {
          setContatos((prev) => [...(inseridos as CrmContato[]), ...prev]);
        } else {
          await carregarContatos();
        }
      }
    } finally {
      setImportandoSistema(false);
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

      const payload: Partial<CrmContato> = {
        tenant_id: TENANT_ID_PADRAO,
        phone: foneLimpo,
        responsavel_nome: novoCard.responsavel_nome.trim() || novoCard.paciente_nome.trim(),
        paciente_nome: novoCard.paciente_nome.trim(),
        servico_interesse: novoCard.servico_interesse.trim() || "Atendimento Clínico",
        perfil_clinico: "GERAL",
        crm_stage: novoCard.crm_stage,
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
      } else {
        await carregarContatos();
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

  async function persistirPatchContato(contatoId: string, patch: Partial<CrmContato> & { updated_at: string }) {
    setSalvandoId(contatoId);
    const { error } = await supabase.from("sara_contacts").update(patch).eq("id", contatoId);
    if (!error) {
      setContatos((prev) =>
        prev.map((item) => (item.id === contatoId ? { ...item, ...patch } : item))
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

    if (
      (novaEtapa === "CONSULTAS_CONCLUIDAS" || novaEtapa === "ELABORACAO_LAUDO_30D") &&
      !contato.consultas_finalizadas_em
    ) {
      patch.consultas_finalizadas_em = agoraIso;
    }

    if (novaEtapa === "LAUDO_ENTREGUE" && !contato.laudo_entregue_em) {
      patch.laudo_entregue_em = agoraIso;
    }

    await persistirPatchContato(contato.id, patch);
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
      if (!contato.crm_stage || etapasIniciais.has(contato.crm_stage)) {
        patch.crm_stage = "CONSULTAS_CONCLUIDAS";
      }
    }

    await persistirPatchContato(contato.id, patch);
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
    <div className="min-h-screen bg-slate-50 text-slate-900 p-4 md:p-6">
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
              className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1"
            >
              <Plus size={14} /> Novo Card
            </button>

            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <select
                value={etapaImportacao}
                onChange={(e) => setEtapaImportacao(e.target.value as CrmStage)}
                className="text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white"
              >
                {ETAPAS.map((e) => (
                  <option key={e.id} value={e.id}>
                    Entrar em: {e.titulo}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={importandoSistema}
                onClick={importarPacientesDoSistema}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#C9A227] text-slate-950 hover:opacity-95 disabled:opacity-60"
              >
                {importandoSistema ? "Importando..." : "+ Puxar do Sistema"}
              </button>
            </div>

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

      {/* MODAL DE PESQUISA E IMPORTAÇÃO DE PACIENTES CADASTRADOS */}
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
                  placeholder="Digite nome, telefone ou CPF do paciente..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
                />
              </div>

              <select
                value={etapaImportacao}
                onChange={(e) => setEtapaImportacao(e.target.value as CrmStage)}
                className="text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white font-medium"
              >
                {ETAPAS.map((e) => (
                  <option key={e.id} value={e.id}>
                    Etapa: {e.titulo}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {carregandoPacientes ? (
                <p className="text-sm text-slate-500 text-center py-8">Buscando pacientes...</p>
              ) : pacientesFiltradosModal.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">
                  Nenhum paciente encontrado com esse termo.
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
                  disabled={importandoSistema || totalSelecionados === 0}
                  onClick={importarSelecionados}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#1e3a8a] text-white hover:opacity-95 disabled:opacity-40 flex items-center gap-1.5"
                >
                  <UserPlus size={14} />
                  {importandoSistema ? "Importando..." : `Importar (${totalSelecionados})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE NOVO CARD MANUAL */}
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
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Etapa Inicial</label>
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">Serviço / Atendimento</label>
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
