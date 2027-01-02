import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, dateFnsLocalizer, Views } from 'react-big-calendar';
import type { View } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay, addMinutes, addDays, isSameDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  LogOut, Layout, Calendar as CalendarIcon, Plus, X, Trash2,
  FileText, Users, GraduationCap,
  CheckCircle, RefreshCw, Receipt, Calculator, Scale, Search,
  MessageCircle, Building, HandCoins, School, Send, User, Filter,
  FileCheck, Kanban, MoreHorizontal
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from '@/lib/supabase';
import { usePerfil } from "@/hooks/usePerfil";

import { jsPDF } from "jspdf";
import "jspdf-autotable";
import QRCode from 'qrcode';

import logoSer2 from "@/assets/ser2.png";
import 'react-big-calendar/lib/css/react-big-calendar.css';

const locales = { 'pt-BR': ptBR };
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { locale: ptBR }),
  getDay,
  locales
});

const mensagensPortugues = {
  allDay: 'Dia Inteiro',
  previous: 'Anterior',
  next: 'Próximo',
  today: 'Hoje',
  month: 'Mês',
  week: 'Semana',
  day: 'Dia',
  agenda: 'Agenda',
  date: 'Data',
  time: 'Hora',
  event: 'Evento',
  noEventsInRange: 'Nenhum agendamento neste período.',
  showMore: (total: number) => `+ ver mais (${total})`
};

const mapearStatusParaBanco = (statusVisual: string) => {
  const s = statusVisual.toLowerCase();
  if (s.includes('presen') || s.includes('atendido')) return 'Presenca';
  if (s.includes('falta')) return 'Falta';
  return 'Agendado';
};

const criarDataLocalSemFuso = (dataIsoString: string): Date => {
  if (!dataIsoString) return new Date();
  const limpa = dataIsoString.replace('Z', '').split('.')[0];
  const [dataPart, horaPart] = limpa.split('T');
  if (!dataPart || !horaPart) return new Date(dataIsoString);

  const [ano, mes, dia] = dataPart.split('-').map(Number);
  const [hora, min, seg] = horaPart.split(':').map(Number);
  return new Date(ano, (mes || 1) - 1, dia || 1, hora || 0, min || 0, seg || 0);
};

const EventoCustomizado = ({ event }: any) => {
  const isPresenca = event.original?.status === 'Presenca' || event.original?.status === 'Presença';
  const isFalta = event.original?.status === 'Falta';

  const nomeCompleto = (event.original?.paciente_nome || event.title || "").trim();
  const partesNome = nomeCompleto.split(" ");
  const nomeExibicao = partesNome.slice(0, 2).join(" ");
  const sala = event.original?.sala_id ? `S0${event.original.sala_id}` : "";
  const horarioInicio = format(new Date(event.start), "HH:mm");
  const horarioFim = format(new Date(event.end), "HH:mm");

  return (
    <div
      className="h-full w-full flex flex-col justify-center px-1.5 py-0.5 overflow-hidden text-left leading-tight cursor-pointer select-none"
      title={`Paciente: ${nomeCompleto}\nHorário: ${horarioInicio} - ${horarioFim}\nSala: ${sala}\nProfissional: ${event.original?.profissional_nome}\nStatus: ${event.original?.status || 'Agendado'}`}
    >
      <div className="flex items-center justify-between gap-1 text-[10px] font-black text-white/95">
        <span className="tabular-nums tracking-tight">{horarioInicio}–{horarioFim}</span>
        {sala && <span className="bg-black/20 px-1 rounded text-[8.5px] font-bold shrink-0">{sala}</span>}
      </div>

      <div className="flex items-center gap-1 mt-0.5 overflow-hidden">
        {isPresenca && (
          <CheckCircle size={10} className="text-white shrink-0" strokeWidth={3} />
        )}
        <span className={`text-white font-bold text-[10.5px] uppercase truncate ${isFalta ? 'line-through opacity-70' : ''}`}>
          {nomeExibicao}
        </span>
      </div>
    </div>
  );
};

export function Dashboard() {
  const navigate = useNavigate();
  const { isAdmin } = usePerfil();

  const [nomeLogado, setNomeLogado] = useState<string>("");
  const [isGestorSeguro, setIsGestorSeguro] = useState(false);
  const [meuPerfil, setMeuPerfil] = useState<any>(null);

  const sigCanvas = useRef<any>(null);

  const [view, setView] = useState<View>(window.innerWidth < 768 ? Views.AGENDA : Views.WEEK);
  const [date, setDate] = useState(new Date());
  const [events, setEvents] = useState<any[]>([]);
  const [equipe, setEquipe] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [isAgendamentoOpen, setIsAgendamentoOpen] = useState(false);
  const [isConfirmacaoAmanhaOpen, setIsConfirmacaoAmanhaOpen] = useState(false);
  const [isMenuMobileOpen, setIsMenuMobileOpen] = useState(false);
  const [isMaisMenuOpen, setIsMaisMenuOpen] = useState(false);

  const [eventoSelecionadoId, setEventoSelecionadoId] = useState<number | string | null>(null);
  const [filtroProfissional, setFiltroProfissional] = useState<string>("geral");
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [pacientesSugeridos, setPacientesSugeridos] = useState<any[]>([]);

  const [form, setForm] = useState({
    profissional: '',
    paciente_nome: '',
    paciente_id: null as number | string | null,
    telefone: '',
    sala: '1',
    inicio: '',
    duracao: '40',
    status: 'Agendado',
    assinatura_url: null as string | null,
    valor_atendimento: "0,00",
    forma_pagamento: "Pix",
    cid: ""
  });

  const fetchData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: todosPerfis } = await supabase.from('perfis').select('*').order('nome');

      let nomeParaFiltro = "";
      let ehGestorEfetivo = false;

      if (user && todosPerfis) {
        const emailAutenticado = user.email?.toLowerCase().trim();
        const perfilLogado = todosPerfis.find((p: any) => p.email?.toLowerCase().trim() === emailAutenticado);

        if (perfilLogado) {
          setMeuPerfil(perfilLogado);
          nomeParaFiltro = perfilLogado.nome || "";
          setNomeLogado(nomeParaFiltro);

          const roleNoBanco = (perfilLogado.role || "").toLowerCase().trim();

          if (
            emailAutenticado === 'romulochaves77@gmail.com' ||
            emailAutenticado === 'nahpsicologiachaves@gmail.com' ||
            roleNoBanco === 'admin' ||
            roleNoBanco === 'secretaria'
          ) {
            ehGestorEfetivo = true;
          }
        }
      }

      setIsGestorSeguro(ehGestorEfetivo);

      if (todosPerfis) {
        const filtrados = todosPerfis.filter((p: any) => {
          const n = (p.nome || "").toLowerCase();
          const r = (p.role || "").toLowerCase();
          const proibidos = ['instituto', 'recepcao', 'recepção'];
          if (n.includes('renata') && r === 'secretaria') return false;
          return !proibidos.some(termo => n.includes(termo)) && r !== 'secretaria';
        });
        setEquipe(filtrados);

        const MESES_HISTORICO = 5;
        const MESES_FUTURO = 6;

        const dataReferencia = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();

        const dataInicioCorte = new Date(dataReferencia);
        dataInicioCorte.setMonth(dataInicioCorte.getMonth() - MESES_HISTORICO);

        const dataFimCorte = new Date(dataReferencia);
        dataFimCorte.setMonth(dataFimCorte.getMonth() + MESES_FUTURO);

        const { data: agendamentos, error } = await supabase
          .from('agendamentos')
          .select('*')
          .gte('data_inicio', dataInicioCorte.toISOString().split('T')[0])
          .lte('data_inicio', dataFimCorte.toISOString().split('T')[0])
          .order('data_inicio', { ascending: true });

        if (!error && agendamentos) {
          let permitidos = agendamentos;

          if (!ehGestorEfetivo && nomeParaFiltro) {
            const nomeLogadoNorm = nomeParaFiltro.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
            permitidos = agendamentos.filter((ag: any) => {
              const nomeAgNorm = (ag.profissional_nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
              return nomeAgNorm === nomeLogadoNorm;
            });
          }

          const eventosFormatados = permitidos.map((evt: any) => {
            const perfil = todosPerfis.find((p: any) => p.nome?.trim().toLowerCase() === evt.profissional_nome?.trim().toLowerCase());

            const dataInicio = criarDataLocalSemFuso(evt.data_inicio);
            let dataFim = evt.data_fim ? criarDataLocalSemFuso(evt.data_fim) : addMinutes(dataInicio, parseInt(evt.duracao || '40'));

            if (isNaN(dataFim.getTime())) {
              dataFim = addMinutes(dataInicio, 40);
            }

            return {
              id: evt.id,
              title: `${evt.paciente_nome} (S${evt.sala_id})`,
              start: dataInicio,
              end: dataFim,
              color: perfil?.cor || '#1e3a8a',
              original: evt
            };
          });

          setEvents(eventosFormatados);
        }
      }
    } catch {
      toast.error("Erro ao carregar dados.");
    }
  };

  useEffect(() => {
    fetchData();
  }, [date]);

  useEffect(() => {
    const pesquisar = async () => {
      if (buscaPaciente.length < 2) { setPacientesSugeridos([]); return; }
      const { data } = await supabase.from('pacientes').select('id, nome, telefone').ilike('nome', `%${buscaPaciente}%`).limit(5);
      setPacientesSugeridos(data || []);
    };
    pesquisar();
  }, [buscaPaciente]);

  const aplicarMascaraTelefone = (value: string) => {
    if (!value) return "";
    const apenasNumeros = value.replace(/\D/g, "");
    return apenasNumeros.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{1})(\d{4})(\d{4})$/, "$1 $2-$3").slice(0, 16);
  };

  const aplicarMascaraMoeda = (value: string) => {
    const apenasNumeros = value.replace(/\D/g, "");
    const valorFloat = parseFloat(apenasNumeros) / 100;
    if (isNaN(valorFloat)) return "0,00";
    return valorFloat.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const enviarWhatsApp = (nome: string, fone: string, prof: string, inicio: string) => {
    if (!fone) return toast.error("Paciente sem telefone.");
    const foneLimpo = fone.replace(/\D/g, '');
    const dataObj = criarDataLocalSemFuso(inicio);
    const dataFormatada = format(dataObj, "dd/MM/yyyy");
    const horaFormatada = format(dataObj, "HH:mm");
    const mensagem = `Olá, ${nome}! Confirmamos sua consulta no *Instituto SerClin* com o(a) profissional ${prof} no dia *${dataFormatada}* às *${horaFormatada}*. Podemos confirmar sua presença?`;
    window.open(`https://wa.me/55${foneLimpo}?text=${encodeURIComponent(mensagem)}`, '_blank');
  };

  const gerarComprovante = async () => {
    setLoading(true);
    try {
      const { data: val, error } = await supabase
        .from('validacoes')
        .insert([{ paciente_nome: form.paciente_nome, profissional_nome: form.profissional }])
        .select('id')
        .single();

      if (error) {
        toast.error(`Erro no Banco: A tabela 'validacoes' existe? Detalhe: ${error.message}`);
        setLoading(false);
        return;
      }

      const urlValidacao = `https://institutoserclin.vercel.app/validar/${val.id}`;
      const qrCodeDataUrl = await QRCode.toDataURL(urlValidacao);
      const doc = new jsPDF();

      doc.addImage(logoSer2, 'PNG', 75, 10, 60, 40);

      doc.setFontSize(16); doc.setFont("helvetica", "bold"); doc.setTextColor(30, 58, 138);
      doc.text("ATESTADO DE COMPARECIMENTO", 105, 60, { align: "center" });

      const dComp = criarDataLocalSemFuso(form.inicio);

      const textoCid = form.cid && form.cid.trim() !== ''
        ? ` Sob solicitação e expressa autorização do(a) paciente/responsável, declara-se a codificação diagnóstica ${form.cid.trim().toUpperCase()} (CID-10).`
        : '';

      const textoCorpo = `Declaramos para os devidos fins de comprovação que o(a) paciente ${form.paciente_nome.toUpperCase()} esteve presente no INSTITUTO SERCLIN para atendimento especializado no dia ${format(dComp, "dd/MM/yyyy")}. O atendimento teve início às ${format(dComp, "HH:mm")} sob a responsabilidade do(a) profissional ${form.profissional.toUpperCase()}.${textoCid}`;

      doc.setFontSize(12); doc.setFont("helvetica", "normal"); doc.setTextColor(0, 0, 0);
      doc.text(textoCorpo, 20, 85, { maxWidth: 170, align: "justify", lineHeightFactor: 1.5 });

      if (form.assinatura_url) {
        doc.addImage(form.assinatura_url, 'PNG', 20, 140, 50, 20);
      }

      doc.addImage(qrCodeDataUrl, 'PNG', 87, 195, 30, 30);
      doc.setFontSize(8); doc.setFont("helvetica", "italic"); doc.setTextColor(100, 100, 100);
      doc.text("Escaneie o QR Code acima ou acesse o link abaixo para validar a autenticidade:", 105, 230, { align: "center" });

      doc.setFont("helvetica", "bold"); doc.setTextColor(37, 99, 235);
      doc.text(urlValidacao, 105, 235, { align: "center" });
      doc.link(20, 231, 170, 6, { url: urlValidacao });

      doc.save(`Atestado_${form.paciente_nome.replace(/\s+/g, '_')}.pdf`);
      toast.success("Atestado Gerado com Sucesso!");
    } catch (err: any) {
      toast.error(`Erro PDF: ${err.message || "Falha na construção do arquivo"}`);
    } finally {
      setLoading(false);
    }
  };

  const handleExcluirAgendamento = async () => {
    if (!eventoSelecionadoId || !confirm("⚠️ Deseja realmente apagar este agendamento?")) return;
    setLoading(true);
    try {
      await supabase.from('agendamentos').delete().eq('id', eventoSelecionadoId);
      toast.success("Removido!");
      setIsAgendamentoOpen(false);
      fetchData();
    } catch {
      toast.error("Erro.");
    } finally {
      setLoading(false);
    }
  };

  const handleSalvarAgendamento = async (e: React.FormEvent) => {
    e.preventDefault();

    const nomeFinalPaciente = (form.paciente_nome || buscaPaciente || "").trim().toUpperCase();
    if (!form.profissional || !form.inicio) return toast.error("Preencha o profissional e o horário.");
    if (!nomeFinalPaciente && !form.paciente_id) return toast.error("Informe o nome do paciente.");

    setLoading(true);
    try {
      const dInicio = criarDataLocalSemFuso(form.inicio);
      const dFim = addMinutes(dInicio, parseInt(form.duracao || '40'));

      const diasSemanaMap = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
      const diaDaSemanaDesejado = diasSemanaMap[dInicio.getDay()];

      const profissionalConfig = equipe.find(p => p.nome?.trim().toLowerCase() === form.profissional?.trim().toLowerCase());

      if (profissionalConfig) {
        let diasPermitidos: string[] = [];
        if (Array.isArray(profissionalConfig.dias_atendimento)) {
          diasPermitidos = profissionalConfig.dias_atendimento;
        } else if (typeof profissionalConfig.dias_atendimento === 'string') {
          try { diasPermitidos = JSON.parse(profissionalConfig.dias_atendimento); }
          catch { diasPermitidos = profissionalConfig.dias_atendimento.split(','); }
        }

        if (diasPermitidos.length > 0 && !diasPermitidos.includes(diaDaSemanaDesejado)) {
          setLoading(false);
          return toast.error(`Este profissional não está configurado para atender na ${diaDaSemanaDesejado}.`, {
            description: "Ative este dia na tela de Configurações para liberar."
          });
        }

        if (profissionalConfig.hora_inicio && profissionalConfig.hora_fim) {
          const horaMinutosAgendamento = format(dInicio, "HH:mm:ss");
          const horaMinutosFimAgendamento = format(dFim, "HH:mm:ss");

          if (horaMinutosAgendamento < profissionalConfig.hora_inicio || horaMinutosFimAgendamento > profissionalConfig.hora_fim) {
            setLoading(false);
            return toast.error("Horário fora do expediente deste profissional!", {
              description: `Permitido: ${profissionalConfig.hora_inicio.substring(0,5)}h às ${profissionalConfig.hora_fim.substring(0,5)}h.`
            });
          }
        }
      }

      let idDoPaciente = form.paciente_id;

      if (!idDoPaciente) {
        const { data: novoPac, error: pacErr } = await supabase
          .from("pacientes")
          .insert([{
            nome: nomeFinalPaciente,
            telefone: form.telefone,
            convenio: "Particular"
          }])
          .select('id')
          .single();

        if (pacErr) throw new Error("Erro ao cadastrar novo paciente.");
        if (novoPac) idDoPaciente = novoPac.id;
      }

      let assinaturaBase64 = form.assinatura_url;
      if (sigCanvas.current && typeof sigCanvas.current.isEmpty === 'function' && !sigCanvas.current.isEmpty()) {
        assinaturaBase64 = sigCanvas.current.getCanvas().toDataURL('image/png');
      }

      const valorLimpo = parseFloat(
        form.valor_atendimento
          .toString()
          .replace(/\./g, "")
          .replace(",", ".")
      ) || 0;

      const salaNumero = parseInt(form.sala) || 1;

      const dataInicioFormatada = format(dInicio, "yyyy-MM-dd'T'HH:mm:ss");
      const dataFimFormatada = format(dFim, "yyyy-MM-dd'T'HH:mm:ss");

      const payload = {
        sala_id: salaNumero,
        profissional_nome: form.profissional,
        paciente_nome: nomeFinalPaciente,
        paciente_id: idDoPaciente || null,
        paciente_telefone: form.telefone || "",
        data_inicio: dataInicioFormatada,
        data_fim: dataFimFormatada,
        status: mapearStatusParaBanco(form.status),
        assinatura_url: assinaturaBase64 || null,
        valor_atendimento: valorLimpo,
        forma_pagamento: form.forma_pagamento || "Pix"
      };

      const { error } = eventoSelecionadoId
        ? await supabase.from('agendamentos').update(payload).eq('id', eventoSelecionadoId)
        : await supabase.from('agendamentos').insert([payload]);

      if (error) {
        console.error("Erro detalhado do Supabase na tabela agendamentos:", error);
        throw new Error(`Erro no banco: ${error.message} (Código: ${error.code})`);
      }

      if (mapearStatusParaBanco(form.status) === 'Presenca' && idDoPaciente) {
        const dataHoje = new Date();
        const dataFormatada = dataHoje.toLocaleDateString('pt-BR');
        const horaFormatada = dataHoje.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

        const textoPresencaGenerico = `[Registro Automático de Comparecimento]\n\n` +
          `• Status: Presença confirmada no consultório em ${dataFormatada} às ${horaFormatada}.\n` +
          `• Paciente: ${nomeFinalPaciente}\n` +
          `• Profissional Responsável: ${form.profissional || 'Profissional SerClin'}\n` +
          `• Sala de Atendimento: Sala 0${form.sala || '1'}\n\n` +
          `--------------------------------------------------\n` +
          `EVOLUÇÃO CLÍNICA DA SESSÃO (Espaço reservado para o profissional):\n\n`;

        const { error: erroProntuario } = await supabase.from("prontuarios").insert([{
          paciente_id: idDoPaciente,
          tipo_registro: "Sessão",
          descricao: textoPresencaGenerico,
          profissional_nome: form.profissional || "Profissional SerClin",
          historico: []
        }]);

        if (erroProntuario) {
          console.error("Erro detalhado ao gerar evolução automática:", erroProntuario);
        }
      }

      setIsAgendamentoOpen(false);
      setEventoSelecionadoId(null);
      fetchData();
      toast.success(eventoSelecionadoId ? "Agendamento atualizado!" : "Paciente agendado com sucesso!");
    } catch (err: any) {
      console.error("Erro SerClin Save:", err);

      if (err.toString().includes("no_profissional_overlap") || (err.message && err.message.includes("no_profissional_overlap"))) {
        toast.error("⚠️ CHOQUE DE HORÁRIO DETECTADO!", {
          description: "O(A) profissional selecionado(a) já possui outro atendimento agendado nesta mesma faixa de horário. Escolha outro horário ou verifique a agenda deste profissional.",
          duration: 8000,
        });
      } else {
        toast.error(err.message || "Erro ao salvar na agenda.");
      }
    } finally {
      setLoading(false);
    }
  };

  const agendamentosAmanha = events
    .filter((e: any) => isSameDay(new Date(e.start), addDays(new Date(), 1)))
    .map((e: any) => e.original || e)
    .sort((a: any, b: any) => new Date(a.data_inicio).getTime() - new Date(b.data_inicio).getTime());

  const minTime = new Date(2024, 0, 1, 7, 0, 0);
  const maxTime = new Date(2024, 0, 1, 20, 0, 0);

  const temItensSecundarios = Boolean(
    meuPerfil?.permissao_financeiro || (isAdmin || isGestorSeguro)
  );

  return (
    <div className="h-[100dvh] w-full bg-[#f7f8fb] flex flex-col font-sans overflow-hidden text-left text-[#071a38]">
      <style>{`
        .rbc-agenda-view table.rbc-agenda-table tbody > tr > td { color: #071a38 !important; font-weight: 700 !important; font-size: 14px !important; }
        .rbc-agenda-view { background-color: #ffffff; border-radius: 1.5rem; overflow: hidden; border: 1px solid #e2e6ef; }
        .rbc-agenda-date-cell, .rbc-agenda-time-cell { color: #071a38 !important; font-weight: 800 !important; }
        .rbc-toolbar { padding: 14px 18px !important; border-bottom: 1px solid #e2e6ef !important; background-color: #ffffff !important; margin-bottom: 0 !important; }
        .rbc-toolbar .rbc-toolbar-label { color: #071a38 !important; font-family: 'Cormorant Garamond', Georgia, serif !important; font-size: 1.45rem !important; font-weight: 700 !important; text-transform: capitalize; }
        .rbc-toolbar button { color: #071a38 !important; font-weight: 700 !important; border-color: #d6dce8 !important; border-radius: 0.65rem !important; padding: 6px 12px !important; font-size: 12px !important; transition: all 0.15s ease; }
        .rbc-toolbar button:hover { background-color: #f1f5f9 !important; color: #071a38 !important; }
        .rbc-toolbar button.rbc-active { background-color: #071a38 !important; color: #ffffff !important; border-color: #071a38 !important; }
        .rbc-header { color: #071a38 !important; font-weight: 800 !important; font-size: 12px !important; padding: 10px 4px !important; background-color: #f8fafc !important; border-bottom: 1px solid #e2e6ef !important; text-transform: uppercase; }
        .rbc-time-gutter .rbc-timeslot-group { color: #334155 !important; font-weight: 700 !important; font-size: 11px !important; }
        .rbc-today { background-color: rgba(212, 168, 75, 0.08) !important; }

        .rbc-timeslot-group { min-height: 64px !important; }
        .rbc-time-slot { min-height: 32px !important; }
        .rbc-day-slot .rbc-events-container { margin-right: 0px !important; width: 100% !important; }

        .rbc-day-slot .rbc-event {
          border-radius: 8px !important;
          padding: 2px !important;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15) !important;
          border: 1px solid rgba(255, 255, 255, 0.45) !important;
          box-sizing: border-box !important;
          overflow: hidden !important;
        }

        .rbc-event-label { display: none !important; }

        @media (max-width: 768px) {
          .rbc-toolbar { flex-direction: column; gap: 8px; height: auto !important; padding: 10px !important; }
          .rbc-timeslot-group { min-height: 52px !important; }
        }
      `}</style>

      <header className="bg-[#071a38] text-white border-b border-[#d4a84b]/30 px-4 md:px-8 shadow-md z-50 sticky top-0 w-full pt-[var(--safe-top)]">
        <div className="flex justify-between items-center h-[84px] max-w-[1800px] mx-auto gap-3">
          <div className="flex items-center gap-3 shrink-0 cursor-pointer group" onClick={() => navigate('/')}>
            <div className="w-11 h-11 md:w-12 md:h-12 rounded-full bg-white p-1.5 shadow-md ring-2 ring-[#d4a84b]/40 flex items-center justify-center shrink-0">
              <img src={logoSer2} className="w-full h-full object-contain" alt="SerClin" />
            </div>
            <div className="hidden sm:flex flex-col text-left">
              <h1 className="font-serif text-xl md:text-2xl font-semibold text-white leading-none tracking-tight">
                Instituto SerClin
              </h1>
              <p className="text-[10px] text-[#e8c266] font-bold uppercase mt-1 tracking-[0.18em]">
                Neuropsicologia Integrada
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 lg:gap-4 flex-1 justify-center px-2 overflow-visible">
            <div className="flex flex-col items-center gap-0.5 cursor-pointer group px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors" onClick={() => navigate('/sistema/pacientes')}>
              <Users size={20} className="text-[#e8c266] group-hover:scale-105 transition-transform" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/90 group-hover:text-white">Pacientes</span>
            </div>

            <div className="flex flex-col items-center gap-0.5 cursor-pointer group px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors" onClick={() => navigate('/sistema/crm')}>
              <Kanban size={20} className="text-[#e8c266] group-hover:scale-105 transition-transform" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/90 group-hover:text-white">CRM</span>
            </div>

            <div className="flex flex-col items-center gap-0.5 cursor-pointer group px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors" onClick={() => navigate('/sistema/contrato')}>
              <FileCheck size={20} className="text-[#e8c266] group-hover:scale-105 transition-transform" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/90 group-hover:text-white">Contratos</span>
            </div>

            {meuPerfil?.permissao_financeiro && (
              <div className="flex flex-col items-center gap-0.5 cursor-pointer group px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors" onClick={() => navigate('/sistema/repasses')}>
                <HandCoins size={20} className="text-[#e8c266] group-hover:scale-105 transition-transform" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/90 group-hover:text-white">Repasses</span>
              </div>
            )}

            <div className="flex flex-col items-center gap-0.5 cursor-pointer group px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors" onClick={() => navigate('/sistema/equipe')}>
              <FileText size={20} className="text-[#e8c266] group-hover:scale-105 transition-transform" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/90 group-hover:text-white">Equipe</span>
            </div>

            {temItensSecundarios && (
              <div className="relative flex flex-col items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setIsMaisMenuOpen((prev) => !prev)}
                  className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors text-white/90 hover:text-white"
                  aria-expanded={isMaisMenuOpen}
                  aria-label="Mais opções"
                >
                  <MoreHorizontal size={20} className="text-[#e8c266]" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Mais</span>
                </button>

                {isMaisMenuOpen && (
                  <div
                    className="absolute top-14 right-0 z-[120] w-56 rounded-2xl border border-[#e2e6ef] bg-white p-2 shadow-2xl space-y-1 text-[#071a38]"
                    onMouseLeave={() => setIsMaisMenuOpen(false)}
                  >
                    {meuPerfil?.permissao_financeiro && (
                      <>
                        <button
                          type="button"
                          onClick={() => { setIsMaisMenuOpen(false); navigate('/sistema/taxas'); }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#071a38] hover:bg-[#f7f8fb]"
                        >
                          <Calculator size={16} className="text-[#b8892d]" /> Taxas
                        </button>
                        <button
                          type="button"
                          onClick={() => { setIsMaisMenuOpen(false); navigate('/sistema/despesas'); }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#071a38] hover:bg-[#f7f8fb]"
                        >
                          <Receipt size={16} className="text-red-600" /> Despesas
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => { setIsMaisMenuOpen(false); navigate('/sistema/financeiro'); }}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#071a38] hover:bg-[#f7f8fb]"
                          >
                            <Scale size={16} className="text-indigo-700" /> Financeiro
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => { setIsMaisMenuOpen(false); navigate('/sistema/relatorios'); }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#071a38] hover:bg-[#f7f8fb]"
                    >
                      <Search size={16} className="text-[#b8892d]" /> Relatórios
                    </button>
                    {(isAdmin || isGestorSeguro) && (
                      <>
                        <div className="my-1 border-t border-[#e2e6ef]" />
                        <button
                          type="button"
                          onClick={() => { setIsMaisMenuOpen(false); navigate('/escola'); }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-purple-800 hover:bg-purple-50"
                        >
                          <School size={16} /> Escola (B2B)
                        </button>
                        <button
                          type="button"
                          onClick={() => { setIsMaisMenuOpen(false); navigate('/corporativo'); }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#071a38] hover:bg-[#f7f8fb]"
                        >
                          <Building size={16} /> Corporativo (B2B)
                        </button>
                        <button
                          type="button"
                          onClick={() => { setIsMaisMenuOpen(false); navigate('/sistema/permissoes'); }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#071a38] hover:bg-[#f7f8fb]"
                        >
                          <User size={16} className="text-purple-700" /> Acessos & Permissões
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  await supabase.auth.signOut();
                } catch (e) {
                  console.error(e);
                } finally {
                  window.location.href = "https://institutoserclin.vercel.app";
                }
              }}
              className="hidden md:flex items-center gap-2 border border-red-400/30 bg-red-500/15 hover:bg-red-500/25 text-red-100 font-bold h-10 px-3.5 rounded-xl text-[11px] uppercase tracking-wider transition-all"
            >
              <LogOut size={15} strokeWidth={2.5} />
              <span>Sair</span>
            </Button>

            <div className="hidden md:flex flex-col items-end mr-1">
              <span className="text-xs font-bold text-white uppercase leading-none">{nomeLogado?.split(' ')[0]}</span>
              <div className="flex items-center gap-1.5 mt-1">
                <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.7)]"></div>
                <span className="text-[10px] text-emerald-300 font-bold uppercase tracking-wider">Online</span>
              </div>
            </div>

            <Button
              onClick={() => { setEventoSelecionadoId(null); setIsAgendamentoOpen(true); }}
              className="hidden md:flex bg-[#d4a84b] hover:bg-[#e8c266] text-[#071a38] rounded-xl h-10 px-5 shadow-lg items-center gap-2 font-extrabold transition-all active:scale-95"
            >
              <Plus size={18} strokeWidth={3} />
              <span className="text-xs font-extrabold uppercase tracking-wider">Agendar</span>
            </Button>

            {meuPerfil?.permissao_confirmacao_amanha && (
              <div
                className="flex flex-col items-center gap-0.5 cursor-pointer group relative px-2 py-1 rounded-xl hover:bg-white/10 transition-colors"
                onClick={() => setIsConfirmacaoAmanhaOpen(true)}
              >
                <div className="relative">
                  <Send size={20} className="text-emerald-300 group-hover:text-emerald-200" />
                  {agendamentosAmanha.length > 0 && (
                    <span className="absolute -top-2 -right-2.5 bg-red-500 text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center border-2 border-[#071a38]">
                      {agendamentosAmanha.length}
                    </span>
                  )}
                </div>
                <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-200 group-hover:text-white">
                  {new Date().getDay() === 5 ? 'Confirmar Seg' : 'Confirmar'}
                </span>
              </div>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsMenuMobileOpen(true)}
              className="md:hidden text-white hover:bg-white/10 h-11 w-11"
            >
              <Layout size={28} />
            </Button>
          </div>
        </div>

        {isMenuMobileOpen && (
          <div className="md:hidden fixed inset-0 z-[100] bg-black/60 flex justify-end backdrop-blur-sm" onClick={() => setIsMenuMobileOpen(false)}>
            <div className="w-[85%] max-w-[310px] bg-white text-[#071a38] h-full shadow-2xl flex flex-col pt-[calc(env(safe-area-inset-top,0px)+16px)] animate-in slide-in-from-right duration-300" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center px-6 pb-5 border-b border-[#e2e6ef] bg-[#071a38] text-white -mt-4 pt-6">
                <div>
                  <span className="font-serif font-semibold text-xl block leading-none">Menu SerClin</span>
                  <span className="text-[10px] text-[#e8c266] font-bold uppercase tracking-widest mt-1 block">Painel Interno</span>
                </div>
                <X size={24} onClick={() => setIsMenuMobileOpen(false)} className="text-white/80 hover:text-white cursor-pointer" />
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-1 flex flex-col">
                <Button variant="ghost" className="justify-start gap-4 h-12 font-bold uppercase text-xs text-[#071a38] hover:bg-[#f7f8fb]" onClick={() => { navigate('/sistema/pacientes'); setIsMenuMobileOpen(false); }}>
                  <Users size={18} className="text-[#b8892d]" /> Prontuários
                </Button>

                <Button variant="ghost" className="justify-start gap-4 h-12 font-bold uppercase text-xs text-[#071a38] hover:bg-[#f7f8fb]" onClick={() => { navigate('/sistema/crm'); setIsMenuMobileOpen(false); }}>
                  <Kanban size={18} className="text-[#b8892d]" /> CRM
                </Button>

                <Button variant="ghost" className="justify-start gap-4 h-12 font-bold uppercase text-xs text-[#071a38] hover:bg-[#f7f8fb]" onClick={() => { navigate('/sistema/contrato'); setIsMenuMobileOpen(false); }}>
                  <FileCheck size={18} className="text-[#b8892d]" /> Emitir Contrato
                </Button>

                {meuPerfil?.permissao_financeiro && (
                  <Button variant="ghost" className="justify-start gap-4 h-12 font-bold uppercase text-xs text-[#071a38] hover:bg-[#f7f8fb]" onClick={() => { navigate('/sistema/repasses'); setIsMenuMobileOpen(false); }}>
                    <HandCoins size={18} className="text-[#b8892d]" /> Repasses
                  </Button>
                )}

                <Button variant="ghost" className="justify-start gap-4 h-12 font-bold uppercase text-xs text-[#071a38] hover:bg-[#f7f8fb]" onClick={() => { navigate('/sistema/equipe'); setIsMenuMobileOpen(false); }}>
                  <FileText size={18} className="text-[#b8892d]" /> Gestão de Equipe
                </Button>

                {meuPerfil?.permissao_confirmacao_amanha && (
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-4 text-emerald-800 h-12 rounded-xl font-bold uppercase text-xs bg-emerald-50"
                    onClick={() => { setIsMenuMobileOpen(false); setIsConfirmacaoAmanhaOpen(true); }}
                  >
                    <Send size={18} />
                    {new Date().getDay() === 5 ? 'Confirmar Segunda' : 'Confirmar Amanhã'}
                    {agendamentosAmanha.length > 0 && (
                      <span className="ml-auto bg-emerald-600 text-white px-2 py-0.5 rounded-full text-[10px] font-bold">
                        {agendamentosAmanha.length}
                      </span>
                    )}
                  </Button>
                )}

                {temItensSecundarios && (
                  <details className="pt-2">
                    <summary className="cursor-pointer list-none px-4 py-2.5 text-xs font-bold uppercase text-[#475569]">
                      Mais opções
                    </summary>
                    <div className="space-y-1 pl-2">
                      {meuPerfil?.permissao_financeiro && (
                        <>
                          <Button variant="ghost" className="w-full justify-start gap-4 h-11 font-bold uppercase text-xs text-[#071a38]" onClick={() => { navigate('/sistema/taxas'); setIsMenuMobileOpen(false); }}>
                            <Calculator size={18} className="text-[#b8892d]" /> Taxas
                          </Button>
                          <Button variant="ghost" className="w-full justify-start gap-4 h-11 font-bold uppercase text-xs text-[#071a38]" onClick={() => { navigate('/sistema/despesas'); setIsMenuMobileOpen(false); }}>
                            <Receipt size={18} className="text-red-600" /> Despesas
                          </Button>
                          {isAdmin && (
                            <Button variant="ghost" className="w-full justify-start gap-4 h-11 font-bold uppercase text-xs text-[#071a38]" onClick={() => { navigate('/sistema/financeiro'); setIsMenuMobileOpen(false); }}>
                              <Scale size={18} className="text-indigo-700" /> Financeiro
                            </Button>
                          )}
                        </>
                      )}
                      <Button variant="ghost" className="w-full justify-start gap-4 h-11 font-bold uppercase text-xs text-[#071a38]" onClick={() => { navigate('/sistema/relatorios'); setIsMenuMobileOpen(false); }}>
                        <Search size={18} className="text-[#b8892d]" /> Relatórios
                      </Button>
                      {(isAdmin || isGestorSeguro) && (
                        <>
                          <Button variant="ghost" className="w-full justify-start gap-4 h-11 font-bold uppercase text-xs text-purple-800" onClick={() => { navigate('/escola'); setIsMenuMobileOpen(false); }}>
                            <School size={18} className="text-purple-700" /> Escola (B2B)
                          </Button>
                          <Button variant="ghost" className="w-full justify-start gap-4 h-11 font-bold uppercase text-xs text-[#071a38]" onClick={() => { navigate('/corporativo'); setIsMenuMobileOpen(false); }}>
                            <Building size={18} className="text-[#071a38]" /> Corporativo (B2B)
                          </Button>
                          <Button variant="ghost" className="w-full justify-start gap-4 h-11 font-bold uppercase text-xs text-[#071a38]" onClick={() => { navigate('/sistema/usuarios'); setIsMenuMobileOpen(false); }}>
                            <User size={18} className="text-purple-700" /> Gerenciar Acesso
                          </Button>
                        </>
                      )}
                    </div>
                  </details>
                )}

                <div className="mt-auto border-t border-[#e2e6ef] pt-4">
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-4 h-12 font-bold uppercase text-xs text-red-600 hover:bg-red-50"
                    onClick={async () => {
                      try {
                        await supabase.auth.signOut();
                      } catch (e) {
                        console.error(e);
                      } finally {
                        window.location.href = "https://institutoserclin.vercel.app";
                      }
                    }}
                  >
                    <LogOut size={18} /> Sair do Sistema
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 p-2 md:p-4 overflow-hidden text-left flex flex-col relative">
        {isGestorSeguro && (
          <div className="mb-3 flex justify-end z-10 shrink-0">
            <Select value={filtroProfissional} onValueChange={setFiltroProfissional}>
              <SelectTrigger className="bg-white border border-[#d6dce8] text-[#071a38] font-bold h-11 text-xs rounded-xl px-4 shadow-sm w-full md:w-[270px]">
                <div className="flex items-center gap-2 uppercase tracking-wider">
                  <Filter size={15} className="text-[#b8892d]" />
                  <SelectValue placeholder="Filtrar Agenda" />
                </div>
              </SelectTrigger>
              <SelectContent className="z-[100]">
                <SelectItem value="geral" className="font-bold uppercase text-xs text-[#071a38]">Visão Geral (Todos)</SelectItem>
                {equipe.map((p: any, index: number) => (
                  <SelectItem key={p.id || index} value={p.nome} className="font-semibold uppercase text-xs text-[#334155]">
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <Card className="flex-1 border border-[#e2e6ef] shadow-sm bg-white rounded-3xl overflow-hidden flex flex-col">
          <CardContent className="p-0 flex-1 min-h-[500px]">
            <Calendar
              style={{ height: '100%', minHeight: '65vh' }}
              localizer={localizer}
              culture='pt-BR'
              messages={mensagensPortugues}
              events={filtroProfissional === "geral" ? events : events.filter((e: any) => e.original?.profissional_nome === filtroProfissional)}
              view={view}
              onView={setView}
              date={date}
              onNavigate={setDate}
              views={['day', 'week', 'month', 'agenda']}
              min={minTime}
              max={maxTime}
              components={{ event: EventoCustomizado }}
              eventPropGetter={(event: any) => ({
                style: {
                  backgroundColor: event.color,
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  opacity: event.original?.status === 'Falta' ? 0.5 : 1
                }
              })}
              onSelectEvent={(e) => {
                const evt = e.original;
                setEventoSelecionadoId(evt.id);
                setBuscaPaciente(evt.paciente_nome);

                const dataInicioLocal = criarDataLocalSemFuso(evt.data_inicio);
                const valorInputInicio = format(dataInicioLocal, "yyyy-MM-dd'T'HH:mm");

                setForm({
                  ...form,
                  profissional: evt.profissional_nome,
                  paciente_nome: evt.paciente_nome,
                  paciente_id: evt.paciente_id,
                  telefone: aplicarMascaraTelefone(evt.paciente_telefone || ''),
                  sala: evt.sala_id?.toString() || '1',
                  inicio: valorInputInicio,
                  status: evt.status === 'Presenca' ? 'Presença' : (evt.status || 'Agendado'),
                  duracao: evt.original?.duracao || '40',
                  assinatura_url: evt.assinatura_url || null,
                  valor_atendimento: aplicarMascaraMoeda(evt.valor_atendimento?.toString() || "0"),
                  forma_pagamento: evt.forma_pagamento || "Pix",
                  cid: ""
                });
                setIsAgendamentoOpen(true);
              }}
            />
          </CardContent>
        </Card>

        {meuPerfil?.permissao_agendar && (
          <button
            onClick={() => {
              setEventoSelecionadoId(null);
              setBuscaPaciente("");
              setForm({
                ...form,
                profissional: isGestorSeguro ? '' : nomeLogado,
                paciente_id: null,
                status: 'Agendado',
                duracao: '40',
                assinatura_url: null,
                inicio: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
                telefone: "",
                valor_atendimento: "0,00",
                forma_pagamento: "Pix",
                cid: ""
              });
              setIsAgendamentoOpen(true);
            }}
            className="md:hidden fixed bottom-6 right-6 z-[45] bg-blue-600 hover:bg-blue-700 text-white rounded-full h-14 px-6 flex items-center justify-center shadow-[0_8px_30px_rgb(37,99,235,0.4)] active:scale-95 transition-transform"
          >
            <Plus size={20} className="mr-1.5" />
            <span className="font-black text-[13px] uppercase tracking-widest">Agendar</span>
          </button>
        )}
      </main>

      {isConfirmacaoAmanhaOpen && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-[650px] border border-gray-100 overflow-hidden">
            <div className="p-8 border-b flex justify-between items-center bg-white text-left">
              <div>
                <h3 className="font-black uppercase text-xl tracking-tighter text-[#1e3a8a]">Lista de Confirmação</h3>
                <p className="text-[12px] font-bold text-emerald-600 uppercase flex items-center gap-2">
                  <CalendarIcon size={14} /> {format(addDays(new Date(), 1), "EEEE, dd 'de' MMMM", { locale: ptBR })}
                </p>
              </div>
              <button onClick={() => setIsConfirmacaoAmanhaOpen(false)} className="bg-gray-100 p-2 rounded-full text-gray-400 hover:text-red-500 transition-colors">
                <X size={24} />
              </button>
            </div>
            <div className="p-4 max-h-[60vh] overflow-y-auto bg-gray-50/50 space-y-3 text-left">
              {agendamentosAmanha.length === 0 ? (
                <div className="text-center py-20">
                  <p className="text-gray-400 font-bold uppercase text-xs text-left">Nenhum agendamento para amanhã.</p>
                </div>
              ) : (
                agendamentosAmanha.map((ag: any, idx: number) => (
                  <div key={ag.id || idx} className="flex items-center justify-between p-5 bg-white rounded-3xl border border-gray-100 shadow-sm group">
                    <div className="flex items-center gap-5 text-left">
                      <div className="h-14 w-20 bg-blue-50 rounded-2xl flex items-center justify-center border border-blue-100">
                        <span className="font-black text-[#1e3a8a]">{format(criarDataLocalSemFuso(ag.data_inicio), "HH:mm")}</span>
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="font-black text-[15px] uppercase text-gray-800 leading-tight">{ag.paciente_nome}</span>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Prof: {ag.profissional_nome}</span>
                          <span className="text-[10px] font-bold text-blue-500 uppercase">Sala {ag.sala_id}</span>
                        </div>
                      </div>
                    </div>
                    <Button onClick={() => enviarWhatsApp(ag.paciente_nome, ag.paciente_telefone, ag.profissional_nome, ag.data_inicio)} className="bg-emerald-500 text-white rounded-2xl h-14 px-6 flex items-center gap-3 shadow-lg transition-all">
                      <MessageCircle size={20} />
                      <span className="font-black uppercase text-[11px] hidden sm:block">Confirmar</span>
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {isAgendamentoOpen && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-0 md:p-2 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && setIsAgendamentoOpen(false)}>
          <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-[440px] h-full md:h-auto md:max-h-[95vh] flex flex-col overflow-hidden border border-gray-100">
            <div className="p-5 border-b flex justify-between items-center bg-white text-left shrink-0">
              <h3 className="font-black uppercase text-[15px] tracking-widest text-[#1e3a8a]">{eventoSelecionadoId ? 'Editar' : 'Novo'} Agendamento</h3>
              <button onClick={() => setIsAgendamentoOpen(false)} className="text-gray-400 hover:text-red-500 transition-colors p-1">
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSalvarAgendamento} className="p-6 space-y-4 text-left overflow-y-auto flex-1 custom-scrollbar">
              {eventoSelecionadoId && (
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <Button type="button" onClick={() => navigate(`/sistema/pacientes/${form.paciente_id}`)} className="bg-orange-500 hover:bg-orange-600 text-white font-black h-11 rounded-xl flex items-center justify-center gap-2 uppercase text-[9px] shadow-sm">
                    <FileText size={16} /> Prontuário
                  </Button>
                  <Button type="button" onClick={() => navigate('/sistema/contrato')} className="bg-amber-600 hover:bg-amber-700 text-white font-black h-11 rounded-xl flex items-center justify-center gap-2 uppercase text-[9px] shadow-sm">
                    <FileCheck size={16} /> Emitir Contrato
                  </Button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[12px] font-black text-gray-500 uppercase">Status</label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                    <SelectTrigger className="bg-blue-50 border-none font-bold text-blue-700 h-10"><SelectValue /></SelectTrigger>
                    <SelectContent className="z-[110]">
                      <SelectItem value="Agendado">Agendado</SelectItem>
                      <SelectItem value="Presença">Presença</SelectItem>
                      <SelectItem value="Falta">Falta</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-black text-gray-400 uppercase text-left">Pagamento</label>
                  <Select value={form.forma_pagamento} onValueChange={(v) => setForm({ ...form, forma_pagamento: v })}>
                    <SelectTrigger className="bg-emerald-50 border-none font-bold text-emerald-700 h-10 text-left"><SelectValue /></SelectTrigger>
                    <SelectContent className="z-[110]">
                      <SelectItem value="Pix">Pix</SelectItem>
                      <SelectItem value="Dinheiro">Dinheiro</SelectItem>
                      <SelectItem value="Cartão">Cartão</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[12px] font-black text-gray-400 uppercase text-left">Valor (R$)</label>
                  <Input type="text" value={form.valor_atendimento} onChange={e => setForm({ ...form, valor_atendimento: aplicarMascaraMoeda(e.target.value) })} className="bg-gray-50 border-none h-11 font-bold text-sm text-gray-700" />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-black text-gray-400 uppercase text-left">Duração</label>
                  <Select value={form.duracao} onValueChange={(v) => setForm({ ...form, duracao: v })}>
                    <SelectTrigger className="bg-gray-50 border-none h-11 text-sm font-bold text-gray-700"><SelectValue /></SelectTrigger>
                    <SelectContent className="z-[110]">
                      <SelectItem value="30">30 Min</SelectItem>
                      <SelectItem value="40">40 Min</SelectItem>
                      <SelectItem value="50">50 Min</SelectItem>
                      <SelectItem value="60">60 Min</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-black text-gray-400 uppercase text-left">Paciente</label>
                <div className="relative">
                  <Input placeholder="Buscar..." className="bg-gray-50 border-none h-11 text-sm font-bold uppercase text-gray-700" value={buscaPaciente} onChange={(e) => { setBuscaPaciente(e.target.value); setForm({ ...form, paciente_nome: e.target.value }); }} required />
                  {pacientesSugeridos.length > 0 && (
                    <div className="absolute z-[110] w-full bg-white border shadow-xl rounded-xl mt-1 overflow-hidden">
                      {pacientesSugeridos.map((p: any, index: number) => (
                        <button key={p.id || index} type="button" className="w-full text-left p-3 hover:bg-blue-50 border-b flex flex-col" onClick={() => { setForm({ ...form, paciente_nome: p.nome, paciente_id: p.id, telefone: aplicarMascaraTelefone(p.telefone || '') }); setBuscaPaciente(p.nome); setPacientesSugeridos([]); }}>
                          <span className="font-bold text-sm uppercase text-gray-700">{p.nome}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[12px] font-black text-gray-400 uppercase text-left">Sala</label>
                  <Select value={form.sala} onValueChange={(v) => setForm({ ...form, sala: v })}>
                    <SelectTrigger className="bg-gray-50 border-none h-11 text-sm font-bold text-gray-700"><SelectValue /></SelectTrigger>
                    <SelectContent className="z-[110]">
                      <SelectItem value="1">Sala 01</SelectItem>
                      <SelectItem value="2">Sala 02</SelectItem>
                      <SelectItem value="3">Sala 03</SelectItem>
                      <SelectItem value="4">Sala 04</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-black text-gray-400 uppercase text-left">WhatsApp</label>
                  <Input value={form.telefone} onChange={e => setForm({ ...form, telefone: aplicarMascaraTelefone(e.target.value) })} className="bg-gray-50 border-none h-11 text-gray-700 font-bold" placeholder="(00) 9 0000-0000" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-black text-gray-400 uppercase text-left">Profissional Clínico</label>
                <Select value={form.profissional} onValueChange={(v) => setForm({ ...form, profissional: v })} required disabled={!isGestorSeguro}>
                  <SelectTrigger className="bg-gray-50 border-none h-11 font-bold text-sm text-gray-700"><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                  <SelectContent className="z-[110] text-left">
                    {isGestorSeguro ? equipe.map((p: any, index: number) => <SelectItem key={p.id || index} value={p.nome}>{p.nome}</SelectItem>) : <SelectItem value={nomeLogado}>{nomeLogado}</SelectItem>}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-[12px] font-black text-gray-400 uppercase text-left">Horário/Data</label>
                <input type="datetime-local" required className="w-full bg-gray-50 rounded-md p-2.5 text-xs font-bold h-11 border-none outline-none text-gray-700" value={form.inicio} onChange={e => setForm({ ...form, inicio: e.target.value })} />
              </div>

              <div className="space-y-1 pt-1 text-left">
                <label className="text-[12px] font-black text-gray-400 uppercase flex justify-between">Assinatura Digital {form.assinatura_url && <span className="text-emerald-500 font-black">OK</span>}</label>
                <div className="border border-dashed border-gray-200 rounded-xl overflow-hidden bg-white min-h-[80px] flex items-center justify-center relative">
                  {form.assinatura_url ? (
                    <div className="group relative w-full h-full flex flex-col items-center justify-center bg-gray-50 p-2">
                      <img src={form.assinatura_url} alt="Assinatura" className="max-h-[60px] object-contain" />
                      <button type="button" onClick={() => setForm({ ...form, assinatura_url: null })} className="absolute inset-0 bg-black/60 text-white opacity-0 group-hover:opacity-100 font-bold text-[9px] uppercase">Refazer</button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">Assinatura disponível na edição do atendimento.</p>
                  )}
                </div>
              </div>

              {eventoSelecionadoId && (
                <div className="space-y-1.5 p-3.5 bg-blue-50/70 rounded-2xl border border-blue-100/80">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-black text-[#1e3a8a] uppercase tracking-wider">CID-10 no Atestado (Opcional)</label>
                    <span className="text-[9px] font-bold text-gray-400">A pedido do paciente</span>
                  </div>
                  <Input
                    placeholder="Ex: F84.0, F90.0, Z00.0..."
                    value={form.cid}
                    onChange={e => setForm({ ...form, cid: e.target.value })}
                    className="bg-white border-blue-200 h-10 font-bold text-xs uppercase"
                  />
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {['F84.0 (TEA)', 'F90.0 (TDAH)', 'F41.1 (Ansiedade)', 'Z00.0 (Geral)'].map((opcao) => (
                      <button
                        key={opcao}
                        type="button"
                        onClick={() => setForm({ ...form, cid: opcao.split(' ')[0] })}
                        className="text-[9px] font-bold bg-white text-blue-700 hover:bg-blue-600 hover:text-white px-2 py-0.5 rounded-md border border-blue-200 transition-colors"
                      >
                        {opcao}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-4 flex flex-col gap-2 shrink-0 pb-8">
                {form.telefone && (
                  <Button type="button" onClick={() => enviarWhatsApp(form.paciente_nome, form.telefone, form.profissional, form.inicio)} className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-black h-11 rounded-xl flex items-center justify-center gap-2 uppercase text-[10px] shadow-md transition-all">
                    <MessageCircle size={16} /> Confirmar WhatsApp
                  </Button>
                )}
                {eventoSelecionadoId && (
                  <Button type="button" onClick={gerarComprovante} className="w-full bg-[#1e3a8a] hover:bg-black text-white font-black h-11 rounded-xl flex items-center justify-center gap-2 uppercase text-[10px] shadow-md transition-all">
                    <FileText size={16} /> Gerar Atestado
                  </Button>
                )}
                <div className="flex gap-2">
                  {eventoSelecionadoId && (
                    <Button type="button" variant="outline" onClick={handleExcluirAgendamento} className="px-5 border-red-200 text-red-500 hover:bg-red-50 h-12 rounded-2xl transition-all">
                      <Trash2 size={20} />
                    </Button>
                  )}
                  {meuPerfil?.permissao_agendar && (
                    <Button type="submit" disabled={loading} className="flex-1 bg-blue-600 hover:bg-black text-white font-black h-12 rounded-2xl shadow-xl uppercase text-xs transition-all">
                      {loading ? <RefreshCw className="animate-spin" /> : 'Confirmar Agenda'}
                    </Button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
