import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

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

const ETAPAS: { id: CrmStage; titulo: string; descricao: string }[] = [
  { id: "PRIMEIRO_CONTATO", titulo: "1. Primeiro contato", descricao: "Acolhimento e triagem inicial" },
  { id: "FECHAMENTO", titulo: "2. Fechamento", descricao: "Condição aceita e alinhamento" },
  { id: "AGENDAMENTO", titulo: "3. Agendamento", descricao: "Sessões e turno organizados" },
  { id: "CONSULTAS_CONCLUIDAS", titulo: "4. Consultas finalizadas", descricao: "Testagem concluída" },
  { id: "ELABORACAO_LAUDO_30D", titulo: "5. Prazo de 30 dias (Laudo)", descricao: "Cronômetro de 30 dias corridos" },
  { id: "LAUDO_ENTREGUE", titulo: "6. Entrega do laudo", descricao: "Laudo entregue e devolutiva" },
];

const TENANT_ID_PADRAO = "570e7e68-3f5a-4144-bc6d-429819e57119";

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

  const totalMs = prazoDias * 24 * 60 * 60 * 1000;
  const decorridoMs = Math.max(0, agoraMs - inicioMs);
  const restanteMs = totalMs - decorridoMs;

  const diasDecorridos = Math.floor(decorridoMs / (24 * 60 * 60 * 1000));
  const diasRestantes = Math.ceil(restanteMs / (24 * 60 * 60 * 1000));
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

  async function importarPacientesDoSistema() {
    setImportandoSistema(true);
    try {
      const { data: pacientesDb, error } = await supabase
        .from("pacientes")
        .select("*")
        .order("id", { ascending: false })
        .limit(100);

      if (error || !Array.isArray(pacientesDb)) {
        setImportandoSistema(false);
        return;
      }

      const telefonesExistentes = new Set(
        contatos.map((c) => String(c.phone || "").replace(/\D/g, "")).filter(Boolean)
      );
      const nomesExistentes = new Set(
        contatos.map((c) => String(c.paciente_nome || "").trim().toLowerCase()).filter(Boolean)
      );

      const agoraIso = new Date().toISOString();
      const novosRegistros: Partial<CrmContato>[] = [];

      for (const pac of pacientesDb) {
        const nomePac = String(pac.nome || "").trim();
        const foneLimpo = String(pac.telefone || "").replace(/\D/g, "");
        if (!nomePac && !foneLimpo) continue;

        if (foneLimpo && telefonesExistentes.has(foneLimpo)) continue;
        if (nomePac && nomesExistentes.has(nomePac.toLowerCase())) continue;

        const ehLaudoOuConcluido =
          etapaImportacao === "CONSULTAS_CONCLUIDAS" ||
          etapaImportacao === "ELABORACAO_LAUDO_30D";

        novosRegistros.push({
          tenant_id: TENANT_ID_PADRAO,
          phone: foneLimpo || `pac-${pac.id}`,
          responsavel_nome: pac.responsavel || pac.nome_responsavel || nomePac || "Paciente do Sistema",
          paciente_nome: nomePac || "Não informado",
          servico_interesse: pac.servico || pac.convenio || "Avaliação / Atendimento Clínico",
          perfil_clinico: "GERAL",
          crm_stage: etapaImportacao,
          sessoes_concluidas: ehLaudoOuConcluido ? 8 : 0,
          sessoes_previstas: 8,
          consultas_finalizadas_em: ehLaudoOuConcluido ? agoraIso : null,
          prazo_laudo_dias: 30,
          updated_at: agoraIso,
        });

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

  async function atualizarEtapa(contato: CrmContato, novaEtapa: CrmStage) {
    setSalvandoId(contato.id);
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

    const { error } = await supabase
      .from("sara_contacts")
      .update(patch)
      .eq("id", contato.id);

    if (!error) {
      setContatos((prev) =>
        prev.map((item) => (item.id === contato.id ? { ...item, ...patch } : item))
      );
    }
    setSalvandoId(null);
  }

  function moverPorSeta(contato: CrmContato, direcao: -1 | 1) {
    const atual = contato.crm_stage || "PRIMEIRO_CONTATO";
    const idx = ETAPAS.findIndex((e) => e.id === atual);
    const proximoIdx = idx + direcao;
    if (proximoIdx < 0 || proximoIdx >= ETAPAS.length) return;
    atualizarEtapa(contato, ETAPAS[proximoIdx].id);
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

    if (valorLimpo >= previstas && !contato.consultas_finalizadas_em) {
      patch.consultas_finalizadas_em = agoraIso;
      if (
        !contato.crm_stage ||
        contato.crm_stage === "PRIMEIRO_CONTATO" ||
        contato.crm_stage === "FECHAMENTO" ||
        contato.crm_stage === "AGENDAMENTO"
      ) {
        patch.crm_stage = "CONSULTAS_CONCLUIDAS";
      }
    }

    const { error } = await supabase
      .from("sara_contacts")
      .update(patch)
      .eq("id", contato.id);

    if (!error) {
      setContatos((prev) =>
        prev.map((item) => (item.id === contato.id ? { ...item, ...patch } : item))
      );
    }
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold text-[#0A3D62]">
              CRM Clínico — Instituto SerClin
            </h1>
            <p className="text-sm text-slate-600">
              Arraste cards entre colunas, use as setas esquerda/direita ou clique em ciclar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar responsável, paciente ou telefone..."
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0A3D62]"
            />
            <select
              value={etapaFiltro}
              onChange={(e) => setEtapaFiltro(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0A3D62]"
            >
              <option value="TODAS">Todas as etapas</option>
              {ETAPAS.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.titulo}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200">
              <select
                value={etapaImportacao}
                onChange={(e) => setEtapaImportacao(e.target.value as CrmStage)}
                className="text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white"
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
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#C9A227] text-slate-950 hover:opacity-95 disabled:opacity-60"
              >
                {importandoSistema ? "Importando..." : "+ Puxar do Sistema"}
              </button>
            </div>

            <button
              type="button"
              onClick={carregarContatos}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0A3D62] text-white hover:opacity-95"
            >
              Atualizar
            </button>
          </div>
        </div>

        {loading ? (
          <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-600">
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
                  className={`rounded-xl border p-4 flex flex-col gap-3 shadow-sm transition-colors ${
                    estaSobreColuna
                      ? "bg-blue-50/80 border-[#0A3D62] border-2"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="border-b border-slate-100 pb-2">
                    <div className="flex items-center justify-between">
                      <h2 className="font-semibold text-[#0A3D62]">{etapa.titulo}</h2>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#C9A227]/20 text-[#0A3D62]">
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
                      cardsEtapa.map((c) => {
                        const prazo = c.prazo_laudo_dias || 30;
                        const timer = calcularCronometro30Dias(
                          c.consultas_finalizadas_em,
                          prazo,
                          agoraMs
                        );
                        const sessoesFeitas = c.sessoes_concluidas || 0;
                        const sessoesTotal = c.sessoes_previstas || 8;

                        return (
                          <div
                            key={c.id}
                            draggable
                            onDragStart={(e) => {
                              setArrastandoId(c.id);
                              e.dataTransfer.setData("text/plain", c.id);
                            }}
                            onDragEnd={() => {
                              setArrastandoId(null);
                              setColunaSobre(null);
                            }}
                            className={`border border-slate-200 rounded-lg p-3 space-y-2.5 bg-slate-50/70 cursor-grab active:cursor-grabbing ${
                              arrastandoId === c.id ? "opacity-50" : ""
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-sm text-slate-900">
                                  {c.responsavel_nome || "Contato sem nome"}
                                </div>
                                <div className="text-xs text-slate-600">
                                  Paciente: <strong>{c.paciente_nome || "Não informado"}</strong>
                                </div>
                              </div>
                              <a
                                href={`https://wa.me/${String(c.phone || "").replace(/\D/g, "")}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-medium text-[#0A3D62] underline"
                              >
                                WhatsApp
                              </a>
                            </div>

                            <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                              <span>Serviço: {c.servico_interesse || "Não informado"}</span>
                              {c.turno_preferencia && <span>Turno: {c.turno_preferencia}</span>}
                            </div>

                            {/* Setas esquerda/direita + Ciclar */}
                            <div className="flex items-center justify-between gap-1.5 pt-0.5">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={salvandoId === c.id || etapaIdx === 0}
                                  onClick={() => moverPorSeta(c, -1)}
                                  title="Voltar etapa (Esquerda)"
                                  className="px-2.5 py-1 text-xs font-bold rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:opacity-35"
                                >
                                  ←
                                </button>
                                <button
                                  type="button"
                                  disabled={salvandoId === c.id || etapaIdx === ETAPAS.length - 1}
                                  onClick={() => moverPorSeta(c, 1)}
                                  title="Avançar etapa (Direita)"
                                  className="px-2.5 py-1 text-xs font-bold rounded-md border border-[#0A3D62] bg-[#0A3D62] text-white hover:opacity-95 disabled:opacity-35"
                                >
                                  →
                                </button>
                              </div>

                              <button
                                type="button"
                                disabled={salvandoId === c.id}
                                onClick={() => ciclarEtapa(c)}
                                title="Ciclar para a próxima etapa em sequência"
                                className="px-2.5 py-1 text-[11px] font-semibold rounded-md border border-[#C9A227] bg-[#C9A227]/20 text-[#0A3D62] hover:bg-[#C9A227]/35 disabled:opacity-40"
                              >
                                Ciclar etapa
                              </button>
                            </div>

                            <div className="bg-white p-2 rounded border border-slate-200 space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-600">
                                  Consultas: <strong>{sessoesFeitas}/{sessoesTotal}</strong>
                                </span>
                                <div className="flex gap-1">
                                  <button
                                    type="button"
                                    onClick={() => atualizarSessoes(c, sessoesFeitas - 1)}
                                    className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                                  >
                                    -
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => atualizarSessoes(c, sessoesFeitas + 1)}
                                    className="px-2 py-0.5 rounded bg-[#0A3D62] text-white hover:opacity-95"
                                  >
                                    +1 sessão
                                  </button>
                                </div>
                              </div>
                            </div>

                            {(etapa.id === "CONSULTAS_CONCLUIDAS" ||
                              etapa.id === "ELABORACAO_LAUDO_30D" ||
                              timer.ativo) && (
                              <div
                                className={`p-2.5 rounded border text-xs space-y-1.5 ${
                                  timer.atrasado
                                    ? "bg-red-50 border-red-200 text-red-900"
                                    : timer.urgente
                                    ? "bg-amber-50 border-amber-300 text-amber-950"
                                    : "bg-white border-slate-200 text-slate-800"
                                }`}
                              >
                                <div className="flex items-center justify-between font-semibold">
                                  <span>Cronômetro do laudo (30d)</span>
                                  <span>{timer.statusLabel}</span>
                                </div>
                                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full transition-all ${
                                      timer.atrasado
                                        ? "bg-red-600"
                                        : timer.urgente
                                        ? "bg-amber-500"
                                        : "bg-[#0A3D62]"
                                    }`}
                                    style={{ width: `${timer.percentual}%` }}
                                  />
                                </div>
                                {timer.ativo && (
                                  <div className="text-[11px] text-slate-600">
                                    Decorridos: {timer.diasDecorridos} dia(s) desde a conclusão das consultas.
                                  </div>
                                )}
                              </div>
                            )}

                            {c.laudo_entregue_em && (
                              <div className="text-[11px] text-emerald-700 font-medium">
                                Laudo entregue em:{" "}
                                {new Date(c.laudo_entregue_em).toLocaleDateString("pt-BR")}
                              </div>
                            )}

                            <div className="pt-1">
                              <label className="block text-[11px] text-slate-500 mb-1">
                                Mover para etapa
                              </label>
                              <select
                                disabled={salvandoId === c.id}
                                value={c.crm_stage || "PRIMEIRO_CONTATO"}
                                onChange={(e) =>
                                  atualizarEtapa(c, e.target.value as CrmStage)
                                }
                                className="w-full text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white"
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
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
