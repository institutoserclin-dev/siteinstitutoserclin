import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { jsPDF } from 'jspdf';
import {
  ArrowLeft,
  Download,
  Search,
  User,
  ShieldAlert,
  Send,
  CheckCircle2,
  Clock,
  Phone,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';


import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import logoSer2 from '@/assets/ser2.png';

export const MAPA_REGISTRO_PROFISSIONAIS: Record<string, string> = {
  'helenara': 'CRP - 24/02216',
  'helenara chaves': 'CRP - 24/02216',
  'helenara maria da silva mendes chaves': 'CRP - 24/02216',
  'dra helenara chaves': 'CRP - 24/02216',
};

export const extrairRegistroDoPerfil = (prof: any): string => {
  if (!prof) return '';

  const bruto =
    prof.registro_profissional ||
    prof.registro ||
    prof.crp ||
    prof.crm ||
    prof.conselho ||
    '';

  let limpo = String(bruto).trim();
  if (!limpo || limpo.toUpperCase() === 'CRP' || limpo.includes('_____')) {
    return '';
  }

  const especialidade = String(prof.especialidade || prof.cargo || prof.role || '').toLowerCase();
  const ehMedico =
    especialidade.includes('medic') ||
    especialidade.includes('médic') ||
    limpo.toLowerCase().startsWith('crm');
  const ehPsicologo =
    especialidade.includes('psicolog') ||
    especialidade.includes('psicológ') ||
    limpo.toLowerCase().startsWith('crp');

  if (ehMedico && !limpo.toLowerCase().startsWith('crm')) {
    limpo = `CRM ${limpo}`;
  } else if (ehPsicologo && !limpo.toLowerCase().startsWith('crp')) {
    limpo = `CRP ${limpo}`;
  }

  if (prof.rqe && !limpo.toLowerCase().includes('rqe')) {
    limpo = `${limpo} | RQE ${String(prof.rqe).trim()}`;
  }

  return limpo;
};

export const obterRegistroProfissional = (nome: string, prof?: any): string => {
  const doBanco = extrairRegistroDoPerfil(prof);
  if (doBanco) return doBanco;
  if (!nome) return '';

  const nomeLimpo = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  for (const chave in MAPA_REGISTRO_PROFISSIONAIS) {
    const chaveLimpa = chave
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    if (nomeLimpo.includes(chaveLimpa) || chaveLimpa.includes(nomeLimpo)) {
      return MAPA_REGISTRO_PROFISSIONAIS[chave];
    }
  }

  return '';
};

type ModalidadeContrato =
  | 'AVALIACAO_NEUROPSICOLOGICA'
  | 'PSICOTERAPIA'
  | 'PSICOPEDAGOGIA';

export function ContratoPage() {
  const navigate = useNavigate();

  const [buscaPaciente, setBuscaPaciente] = useState('');
  const [pacientesSugeridos, setPacientesSugeridos] = useState<any[]>([]);
  const [pacienteSelecionado, setPacienteSelecionado] = useState<any>(null);

  const [equipe, setEquipe] = useState<any[]>([]);
  const [profissionalNome, setProfissionalNome] = useState('');
  const [profissionalRegistro, setProfissionalRegistro] = useState('');

  const [modalidade, setModalidade] = useState<ModalidadeContrato>('AVALIACAO_NEUROPSICOLOGICA');
  const [tempoPsicoterapiaMin, setTempoPsicoterapiaMin] = useState<string>('50');

  const [cpfPaciente, setCpfPaciente] = useState('');
  const [telefonePaciente, setTelefonePaciente] = useState('');
  const [valorContrato, setValorContrato] = useState('1.200,00');

  const [contratoCriado, setContratoCriado] = useState<any>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const carregarProfissionais = async () => {
      const { data } = await supabase.from('perfis').select('*').order('nome');
      if (data) {
        const filtrados = data.filter((p: any) => {
          const n = (p.nome || '').toLowerCase();
          const r = (p.role || '').toLowerCase();
          const proibidos = ['instituto', 'recepcao', 'recepção'];
          return !proibidos.some((termo) => n.includes(termo)) && r !== 'secretaria';
        });

        setEquipe(filtrados);

        const helenaraPadrao = filtrados.find((p: any) => (p.nome || '').toLowerCase().includes('helenara'));
        if (helenaraPadrao) {
          setProfissionalNome(helenaraPadrao.nome);
          setProfissionalRegistro(obterRegistroProfissional(helenaraPadrao.nome, helenaraPadrao));
        } else if (filtrados.length > 0) {
          setProfissionalNome(filtrados[0].nome);
          setProfissionalRegistro(obterRegistroProfissional(filtrados[0].nome, filtrados[0]));
        }
      }
    };

    carregarProfissionais();
  }, []);

  useEffect(() => {
    const pesquisar = async () => {
      if (buscaPaciente.length < 2) {
        setPacientesSugeridos([]);
        return;
      }

      const { data } = await supabase
        .from('pacientes')
        .select('id, nome, cpf, telefone')
        .ilike('nome', `%${buscaPaciente}%`)
        .limit(5);

      setPacientesSugeridos(data || []);
    };

    pesquisar();
  }, [buscaPaciente]);

  const aplicarMascaraTelefone = (val: string) => {
    if (!val) return '';
    const nums = val.replace(/\D/g, '');
    return nums
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{5})(\d{4})$/, '$1-$2')
      .slice(0, 15);
  };

  const selecionarPaciente = async (pac: any) => {
    setPacienteSelecionado(pac);
    setBuscaPaciente(pac.nome);
    setCpfPaciente(pac.cpf || '');
    setTelefonePaciente(aplicarMascaraTelefone(pac.telefone || ''));
    setPacientesSugeridos([]);

    const { data: existente } = await supabase
      .from('contratos')
      .select('*')
      .eq('paciente_nome', pac.nome)
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle();

    setContratoCriado(existente || null);
  };

  const aplicarMascaraMoeda = (value: string) => {
    const apenasNumeros = value.replace(/\D/g, '');
    const valorFloat = parseFloat(apenasNumeros) / 100;
    if (isNaN(valorFloat)) return '0,00';
    return valorFloat.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const minutosPsicoLimpos = (() => {
    const num = parseInt(String(tempoPsicoterapiaMin || '').replace(/\D/g, ''), 10);
    return Number.isNaN(num) || num <= 0 ? 50 : num;
  })();

  const registroFormatado = profissionalRegistro.trim();
  const profissionalComRegistro = profissionalNome
    ? registroFormatado
      ? `${profissionalNome} (${registroFormatado})`
      : profissionalNome
    : '';

  const labelModalidade = (() => {
    switch (modalidade) {
      case 'PSICOTERAPIA':
        return `Psicoterapia (${minutosPsicoLimpos} min)`;
      case 'PSICOPEDAGOGIA':
        return 'Psicopedagogia (60 min)';
      case 'AVALIACAO_NEUROPSICOLOGICA':
      default:
        return 'Avaliação Neuropsicológica';
    }
  })();

  const textoDuracaoEntrega = (() => {
    switch (modalidade) {
      case 'PSICOTERAPIA':
        return `Sessões de psicoterapia com duração de ${minutosPsicoLimpos} minutos cada, conforme agenda e plano terapêutico acordado entre as partes.`;
      case 'PSICOPEDAGOGIA':
        return 'Sessões de acompanhamento e intervenção psicopedagógica com duração de 60 (sessenta) minutos cada, conforme plano de atendimento.';
      case 'AVALIACAO_NEUROPSICOLOGICA':
      default:
        return 'Aproximadamente 6 a 8 sessões de ~40 min (1ª anamnese, sessões seguintes testes e última devolutiva). Laudo entregue no prazo de 20 a 30 dias úteis após o término dos testes.';
    }
  })();

  const enviarParaAssinaturaWhatsapp = async () => {
    if (!buscaPaciente) return toast.error('Informe o nome do paciente.');
    if (!profissionalNome) return toast.error('Selecione o profissional responsável.');

    const foneLimpo = telefonePaciente.replace(/\D/g, '');
    if (foneLimpo.length < 10) {
      return toast.error('Informe um WhatsApp válido com DDD (ex: 68999999999).');
    }

    setEnviando(true);

    try {
      const valorNumerico = parseFloat(valorContrato.replace(/\./g, '').replace(',', '.')) || 0;
      const cpfLimpo = cpfPaciente ? cpfPaciente.replace(/\D/g, '') : null;

      const payloadContrato: any = {
        paciente_nome: buscaPaciente.trim().toUpperCase(),
        paciente_cpf: cpfLimpo && cpfLimpo.length === 11 ? cpfLimpo : (cpfPaciente || null),
        paciente_telefone: foneLimpo,
        profissional_nome: profissionalNome,
        profissional_crp: registroFormatado || null,
        valor: valorNumerico,
        status: 'Pendente',
      };

      const { data: novo, error } = await supabase
        .from('contratos')
        .insert([payloadContrato])
        .select('*')
        .single();

      if (error) {
        console.error('Erro do Supabase (contratos):', error);
        throw new Error(error.message || 'Erro ao registrar contrato no banco.');
      }

      if (!novo) {
        throw new Error('Nenhum dado retornado após a inserção do contrato.');
      }

      setContratoCriado(novo);

      const linkAssinatura = `${window.location.origin}/assinar/${novo.id}`;
      await navigator.clipboard.writeText(linkAssinatura);

      const nomeFormatado = buscaPaciente.trim().toUpperCase();
      const mensagem = `Olá, *${nomeFormatado}*! Segue o link para conferência e assinatura eletrônica do seu Contrato Terapêutico (${labelModalidade} — R$ ${valorContrato}) no Instituto SerClin:\n${linkAssinatura}\n\nAo acessar, você receberá um código de confirmação.`;

      window.open(`https://wa.me/55${foneLimpo}?text=${encodeURIComponent(mensagem)}`, '_blank');

      toast.success('Contrato gerado! WhatsApp aberto e link copiado.');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao gerar contrato.');
    } finally {
      setEnviando(false);
    }
  };

  const verificarStatusContrato = async () => {
    if (!contratoCriado?.id) return;
    const { data } = await supabase.from('contratos').select('*').eq('id', contratoCriado.id).single();
    if (data) {
      setContratoCriado(data);
      if (data.paciente_assinado) {
        toast.success('O paciente já assinou este contrato!');
      } else {
        toast.info('Aguardando assinatura do paciente.');
      }
    }
  };

  const gerarContratoPDF = () => {
    if (!buscaPaciente) return toast.error('Informe o nome do paciente.');
    if (!profissionalNome) return toast.error('Selecione o profissional responsável.');

    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const margemEsquerda = 18;
      const larguraUtil = 174;
      const larguraTexto = larguraUtil - 4;
      let y = 11;

      try {
        doc.addImage(logoSer2, 'PNG', margemEsquerda, y, 28, 18);
      } catch (e) {
        console.warn('Logo não carregada:', e);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(30, 58, 138);
      doc.text('INSTITUTO SERCLIN', margemEsquerda + 32, y + 6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Clínica de Psicologia & Neuropsicologia Integrada', margemEsquerda + 32, y + 11);
      doc.text('Rio Branco - Acre | Atendimento Especializado', margemEsquerda + 32, y + 15.5);

      y += 21;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.5);
      doc.line(margemEsquerda, y, margemEsquerda + larguraUtil, y);

      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(30, 58, 138);
      doc.text('CONTRATO TERAPÊUTICO / TERMO DE CIÊNCIA', 105, y, { align: 'center' });

      y += 5;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margemEsquerda, y, larguraUtil, 18, 2, 2, 'FD');

      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'bold');
      doc.text('PACIENTE:', margemEsquerda + 4, y + 5.2);
      doc.setFont('helvetica', 'normal');
      doc.text(buscaPaciente.toUpperCase(), margemEsquerda + 25, y + 5.2);

      doc.setFont('helvetica', 'bold');
      doc.text('CPF:', margemEsquerda + 110, y + 5.2);
      doc.setFont('helvetica', 'normal');
      doc.text(cpfPaciente || 'Não informado', margemEsquerda + 121, y + 5.2);

      doc.setFont('helvetica', 'bold');
      doc.text('MODALIDADE:', margemEsquerda + 4, y + 10.5);
      doc.setFont('helvetica', 'normal');
      doc.text(labelModalidade, margemEsquerda + 30, y + 10.5);

      doc.setFont('helvetica', 'bold');
      doc.text('VALOR:', margemEsquerda + 4, y + 15.5);
      doc.setFont('helvetica', 'normal');
      doc.text(`R$ ${valorContrato}`, margemEsquerda + 19, y + 15.5);

      y += 23;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(31, 41, 55);
      doc.text(
        `Declaro estar ciente e de acordo com as condições recíprocas para realização de ${labelModalidade} no Instituto SerClin:`,
        margemEsquerda,
        y,
        { maxWidth: larguraUtil, align: 'justify' }
      );

      y += 6.5;
      const clausulas = [
        {
          titulo: '• Valor e Pagamento:',
          texto: `R$ ${valorContrato} à vista ou via Pix. No cartão de crédito, acrescido da taxa da máquina em até 12x.`,
        },
        {
          titulo: '• Duração das Sessões e Entrega:',
          texto: textoDuracaoEntrega,
        },
        {
          titulo: '• Pontualidade e Compensação de Atrasos (Bilateral):',
          texto: 'Os atendimentos ocorrem por hora marcada. O atraso por parte do paciente não será compensado ao final. Em caso de atraso decorrente do profissional/clínica, o tempo excedente será integralmente compensado ao final da mesma sessão ou reposto posteriormente.',
        },
        {
          titulo: '• Remarcações e Manutenção da Agenda:',
          texto: 'O paciente manterá o mesmo horário fixo até a conclusão. Em caso de remarcação pela clínica por imprevistos, o paciente tem prioridade e garantia de cumprimento de todas as sessões.',
        },
        {
          titulo: '• Cláusula de Cancelamento e Rescisão:',
          texto:
            'O PACIENTE poderá rescindir este contrato a qualquer momento, mediante aviso prévio por escrito.\n' +
            'Parágrafo Primeiro: Em desistência anterior à 1ª sessão, retenção de 10% do valor total para taxas administrativas e reserva de agenda.\n' +
            'Parágrafo Segundo: Em desistência após o início, o PACIENTE pagará o valor proporcional exato das sessões realizadas (Valor Total ÷ Nº Total de Sessões).\n' +
            'Parágrafo Terceiro: Sobre o saldo das sessões não realizadas, incidirá multa rescisória de 15%, sendo o restante reembolsado em até 15 dias úteis via Pix.',
        },
      ];

      clausulas.forEach((c) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 58, 138);
        doc.text(c.titulo, margemEsquerda, y);
        y += 4.2;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(31, 41, 55);
        const linhas = doc.splitTextToSize(c.texto, larguraTexto);
        doc.text(linhas, margemEsquerda + 2, y);
        y += linhas.length * 3.6 + 2.2;
      });

      y += 1.5;
      const hoje = format(new Date(), "'Rio Branco - AC,' dd 'de' MMMM 'de' yyyy", { locale: ptBR });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text(hoje, 105, y, { align: 'center' });

      y += 5;
      const largBox = 82;
      const posX1 = margemEsquerda + 2;
      const posX2 = margemEsquerda + larguraUtil - largBox - 2;

      if (contratoCriado?.paciente_assinado) {
        doc.setDrawColor(202, 138, 4);
        doc.setFillColor(254, 252, 232);
        doc.roundedRect(posX1, y, largBox, 28, 2, 2, 'FD');

        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(133, 77, 14);
        doc.text('ASSINATURA DO(A) PACIENTE/RESPONSÁVEL', posX1 + largBox / 2, y + 5, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(74, 54, 20);
        doc.text(buscaPaciente.toUpperCase(), posX1 + largBox / 2, y + 9.5, { align: 'center' });

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(180, 83, 9);
        doc.text('ASSINADO ELETRONICAMENTE', posX1 + largBox / 2, y + 14.5, { align: 'center' });
        doc.text('(AUTENTICAÇÃO VIA TOKEN OTP)', posX1 + largBox / 2, y + 18.5, { align: 'center' });

        doc.setFontSize(6.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(113, 63, 18);
        const dataAssinatura = contratoCriado.paciente_assinado_em
          ? format(new Date(contratoCriado.paciente_assinado_em), 'dd/MM/yyyy HH:mm')
          : format(new Date(), 'dd/MM/yyyy HH:mm');
        doc.text(`Data: ${dataAssinatura} | IP: ${contratoCriado.paciente_ip || 'Auditado'}`, posX1 + largBox / 2, y + 23.5, { align: 'center' });

        doc.setDrawColor(30, 58, 138);
        doc.setFillColor(30, 58, 138);
        doc.roundedRect(posX2, y, largBox, 28, 2, 2, 'FD');

        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(255, 255, 255);
        doc.text('PROFISSIONAL RESPONSÁVEL', posX2 + largBox / 2, y + 5, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(224, 231, 255);
        doc.text(profissionalNome.toUpperCase(), posX2 + largBox / 2, y + 10.5, { align: 'center' });
        if (registroFormatado) {
          doc.text(registroFormatado, posX2 + largBox / 2, y + 15, { align: 'center' });
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(191, 219, 254);
        doc.text('EMISSÃO ELETRÔNICA OFICIAL • INSTITUTO SERCLIN', posX2 + largBox / 2, y + 22.5, { align: 'center' });
      } else {
        const largLinha = 74;
        const pX1 = margemEsquerda + 4;
        const pX2 = margemEsquerda + larguraUtil - largLinha - 4;

        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.4);
        doc.line(pX1, y + 10, pX1 + largLinha, y + 10);

        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(30, 41, 59);
        doc.text('ASSINATURA DO(A) PACIENTE/RESPONSÁVEL', pX1 + largLinha / 2, y + 14, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(71, 85, 105);
        doc.text(buscaPaciente.toUpperCase(), pX1 + largLinha / 2, y + 18, { align: 'center' });

        doc.line(pX2, y + 10, pX2 + largLinha, y + 10);

        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(30, 41, 59);
        doc.text('PROFISSIONAL RESPONSÁVEL', pX2 + largLinha / 2, y + 14, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(71, 85, 105);
        doc.text(profissionalNome.toUpperCase(), pX2 + largLinha / 2, y + 18, { align: 'center' });
        if (registroFormatado) {
          doc.text(registroFormatado, pX2 + largLinha / 2, y + 21.5, { align: 'center' });
        }
      }

      doc.save(`Contrato_${buscaPaciente.trim().replace(/\s+/g, '_')}.pdf`);
      toast.success('Contrato Terapêutico emitido com sucesso!');
    } catch (err: any) {
      console.error(err);
      toast.error('Erro ao emitir arquivo PDF.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f8fb] text-[#071a38] flex flex-col font-sans">
      <header className="bg-[#071a38] text-white border-b border-[#d4a84b]/30 px-4 md:px-8 shadow-md sticky top-0 z-40">
        <div className="flex justify-between items-center h-[80px] max-w-[1400px] mx-auto">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="rounded-xl text-white/85 hover:text-white hover:bg-white/10">
              <ArrowLeft size={22} />
            </Button>
            <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/sistema')}>
              <div className="w-10 h-10 rounded-full bg-white p-1.5 shadow-md ring-2 ring-[#d4a84b]/40 flex items-center justify-center shrink-0">
                <img src={logoSer2} className="w-full h-full object-contain" alt="SerClin" />
              </div>
              <div>
                <h1 className="font-serif text-xl md:text-2xl font-semibold text-white leading-none">Emissão de Contrato</h1>
                <p className="text-[10px] text-[#e8c266] font-bold uppercase tracking-[0.16em] mt-1">Gestão de Documentação e Assinaturas</p>
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              onClick={gerarContratoPDF}
              className="bg-[#d4a84b] hover:bg-[#e8c266] text-[#071a38] font-extrabold rounded-xl h-10 px-4 shadow-md flex items-center gap-2 uppercase text-xs"
            >
              <Download size={16} /> Baixar PDF
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-8 max-w-[1400px] mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
        <div className="lg:col-span-5 space-y-5">
          <Card className="rounded-3xl border border-[#e2e6ef] shadow-sm bg-white p-6 space-y-4">
            <h2 className="text-sm font-extrabold text-[#071a38] uppercase tracking-wider flex items-center gap-2">
              <User size={18} className="text-[#b8892d]" /> Dados do Contrato
            </h2>

            <div className="space-y-1 relative">
              <label className="text-[11px] font-bold text-gray-500 uppercase">Paciente</label>
              <div className="relative">
                <Input
                  placeholder="Digite para buscar paciente..."
                  value={buscaPaciente}
                  onChange={(e) => setBuscaPaciente(e.target.value)}
                  className="bg-gray-50 border-none h-11 uppercase font-bold text-sm"
                />
                <Search size={18} className="absolute right-3 top-3 text-gray-400" />
              </div>

              {pacientesSugeridos.length > 0 && (
                <div className="absolute z-50 w-full bg-white border shadow-xl rounded-2xl mt-1 overflow-hidden">
                  {pacientesSugeridos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selecionarPaciente(p)}
                      className="w-full text-left p-3 hover:bg-blue-50 border-b last:border-none flex justify-between items-center"
                    >
                      <span className="font-bold text-xs uppercase text-gray-800">{p.nome}</span>
                      <span className="text-[10px] text-gray-400">{p.cpf || 'Sem CPF'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-gray-500 uppercase">CPF</label>
                <Input
                  placeholder="000.000.000-00"
                  value={cpfPaciente}
                  onChange={(e) => setCpfPaciente(e.target.value)}
                  className="bg-gray-50 border-none h-11 font-bold text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-gray-500 uppercase flex items-center gap-1">
                  <Phone size={12} className="text-emerald-600" /> WhatsApp
                </label>
                <Input
                  placeholder="(68) 99999-9999"
                  value={telefonePaciente}
                  onChange={(e) => setTelefonePaciente(aplicarMascaraTelefone(e.target.value))}
                  className="bg-gray-50 border-none h-11 font-bold text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-500 uppercase">Modalidade do Atendimento</label>
              <Select
                value={modalidade}
                onValueChange={(val) => setModalidade(val as ModalidadeContrato)}
              >
                <SelectTrigger className="bg-gray-50 border-none h-11 font-bold text-sm">
                  <SelectValue placeholder="Selecione a modalidade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="AVALIACAO_NEUROPSICOLOGICA" className="font-bold text-xs uppercase">
                    Avaliação Neuropsicológica
                  </SelectItem>
                  <SelectItem value="PSICOTERAPIA" className="font-bold text-xs uppercase">
                    Psicoterapia (padrão 50 min)
                  </SelectItem>
                  <SelectItem value="PSICOPEDAGOGIA" className="font-bold text-xs uppercase">
                    Psicopedagogia (60 min)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {modalidade === 'PSICOTERAPIA' && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-gray-500 uppercase">
                  Tempo da Sessão de Psicoterapia (min)
                </label>
                <div className="flex items-center gap-2">
                  <Select
                    value={['40', '50', '60'].includes(tempoPsicoterapiaMin) ? tempoPsicoterapiaMin : 'custom'}
                    onValueChange={(val) => {
                      if (val !== 'custom') setTempoPsicoterapiaMin(val);
                    }}
                  >
                    <SelectTrigger className="bg-blue-50/70 border-none h-11 font-bold text-sm text-[#1e3a8a] w-36 shrink-0">
                      <SelectValue placeholder="50 min" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="40" className="font-bold text-xs">40 min</SelectItem>
                      <SelectItem value="50" className="font-bold text-xs">50 min (Padrão)</SelectItem>
                      <SelectItem value="60" className="font-bold text-xs">60 min</SelectItem>
                      <SelectItem value="custom" className="font-bold text-xs">Personalizado</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min={15}
                    max={180}
                    step={5}
                    value={tempoPsicoterapiaMin}
                    onChange={(e) => setTempoPsicoterapiaMin(e.target.value)}
                    placeholder="50"
                    className="bg-gray-50 border-none h-11 font-bold text-sm"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-500 uppercase">Profissional Responsável</label>
              <Select
                value={profissionalNome}
                onValueChange={(val) => {
                  setProfissionalNome(val);
                  const prof = equipe.find((p) => p.nome === val);
                  setProfissionalRegistro(obterRegistroProfissional(val, prof));
                }}
              >
                <SelectTrigger className="bg-gray-50 border-none h-11 font-bold text-sm">
                  <SelectValue placeholder="Selecione o profissional" />
                </SelectTrigger>
                <SelectContent>
                  {equipe.map((p) => (
                    <SelectItem key={p.id || p.nome} value={p.nome} className="font-bold text-xs uppercase">
                      {p.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-gray-500 uppercase">
                Registro Profissional (CRP / CRM / RQE — Opcional)
              </label>
              <Input
                placeholder="Ex: CRP 24/02216, CRM 1810 ou deixe vazio"
                value={profissionalRegistro}
                onChange={(e) => setProfissionalRegistro(e.target.value)}
                className="bg-gray-50 border-none h-11 font-bold text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-gray-500 uppercase">Valor (R$)</label>
                <Input
                  value={valorContrato}
                  onChange={(e) => setValorContrato(aplicarMascaraMoeda(e.target.value))}
                  className="bg-gray-50 border-none h-11 font-bold text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-gray-500 uppercase flex items-center gap-1">
                  <Clock size={12} className="text-amber-600" /> Status
                </label>
                <div className={`h-11 flex items-center px-3 rounded-xl font-bold text-xs uppercase ${contratoCriado?.paciente_assinado ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>
                  {contratoCriado?.paciente_assinado ? '✓ Assinado' : 'Pendente'}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <Button
                type="button"
                onClick={enviarParaAssinaturaWhatsapp}
                disabled={enviando}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl h-12 uppercase text-xs tracking-wider shadow-lg flex items-center justify-center gap-2"
              >
                <Send size={18} /> {enviando ? 'Enviando...' : 'Enviar Assinatura via WhatsApp'}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={verificarStatusContrato}
                className="w-full border-slate-200 text-slate-700 hover:bg-slate-50 font-black rounded-xl h-11 uppercase text-xs tracking-wider shadow-sm flex items-center justify-center gap-2"
              >
                <RefreshCw size={16} /> Atualizar Status
              </Button>
            </div>

            {contratoCriado && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-1">
                <div className="flex items-center gap-2 font-black uppercase text-[10px] tracking-wide text-emerald-800">
                  <CheckCircle2 size={15} /> Contrato Registrado no Sistema
                </div>
                <div className="font-medium">
                  {contratoCriado.paciente_assinado ? 'O paciente já assinou este contrato.' : 'Link emitido. Aguardando autenticação por código OTP do paciente.'}
                </div>
              </div>
            )}

            {pacienteSelecionado && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 space-y-1">
                <div className="flex items-center gap-2 font-black uppercase text-[10px] tracking-wide text-amber-800">
                  <ShieldAlert size={15} /> Paciente Selecionado
                </div>
                <div className="font-medium">Prontuário vinculado a: {pacienteSelecionado.nome}</div>
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <Card className="rounded-[2.5rem] border-none shadow-sm bg-white p-6 md:p-8 space-y-4">
            <div className="text-center space-y-1 border-b pb-3">
              <h2 className="text-lg font-black text-[#1e3a8a] uppercase tracking-wide">
                Contrato Terapêutico / Termo de Ciência
              </h2>
              <p className="text-xs text-gray-400 font-bold uppercase">Instituto SerClin • Rio Branco - AC</p>
            </div>

            <div className="bg-blue-50/60 p-4 rounded-2xl space-y-1 text-xs">
              <p className="text-gray-700"><strong>Paciente:</strong> {buscaPaciente ? buscaPaciente.toUpperCase() : '_____________________'}</p>
              <p className="text-gray-700"><strong>CPF:</strong> {cpfPaciente || '___.___.___-__'}</p>
              <p className="text-gray-700"><strong>Modalidade:</strong> {labelModalidade}</p>
              <p className="text-gray-700">
                <strong>Profissional:</strong> {profissionalComRegistro || '_____________________'}
              </p>
              <p className="text-gray-700"><strong>Valor:</strong> R$ {valorContrato}</p>
            </div>

            <div className="space-y-3 text-xs leading-relaxed text-gray-600 max-h-[46vh] overflow-y-auto pr-2 custom-scrollbar">
              <p className="font-bold text-gray-800">
                Declaro estar ciente e de acordo com as condições recíprocas para realização de {labelModalidade} no Instituto SerClin:
              </p>

              <div>
                <p className="font-bold text-[#1e3a8a]">Valor e Pagamento:</p>
                <p className="text-slate-600">R$ {valorContrato} à vista ou via Pix. No cartão de crédito, acrescido da taxa da máquina em até 12x.</p>
              </div>

              <div>
                <p className="font-bold text-[#1e3a8a]">Duração das Sessões e Entrega:</p>
                <p className="text-slate-600">{textoDuracaoEntrega}</p>
              </div>

              <div>
                <p className="font-bold text-[#1e3a8a]">Pontualidade e Compensação de Atrasos (Bilateral):</p>
                <p className="text-slate-600">Os atendimentos ocorrem por hora marcada. O atraso por parte do paciente não será compensado ao final. Em caso de atraso decorrente do profissional/clínica, o tempo excedente será integralmente compensado ao final da mesma sessão ou reposto posteriormente.</p>
              </div>

              <div>
                <p className="font-bold text-[#1e3a8a]">Remarcações e Manutenção da Agenda:</p>
                <p className="text-slate-600">O paciente manterá o mesmo horário fixo até a conclusão. Em caso de remarcação pela clínica por imprevistos, o paciente tem prioridade e garantia de cumprimento de todas as sessões.</p>
              </div>

              <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl space-y-1.5 text-[11px] text-amber-950 mt-2">
                <p className="font-black text-[#854d0e] uppercase tracking-wide flex items-center gap-1.5">
                  <ShieldAlert size={14} className="text-amber-600" /> Cláusula de Cancelamento e Rescisão
                </p>
                <p>O PACIENTE poderá rescindir este contrato a qualquer momento, mediante aviso prévio por escrito.</p>
                <p><strong>Parágrafo Primeiro:</strong> Em desistência anterior à 1ª sessão, retenção de 10% do valor total para taxas administrativas e reserva de agenda.</p>
                <p><strong>Parágrafo Segundo:</strong> Em desistência após o início, o PACIENTE pagará o valor proporcional exato das sessões realizadas (Valor Total ÷ Nº Total de Sessões).</p>
                <p><strong>Parágrafo Terceiro:</strong> Sobre o saldo das sessões não realizadas, incidirá multa rescisória de 15%, sendo o restante reembolsado em até 15 dias úteis via Pix.</p>
              </div>
            </div>

            <div className="border-t pt-4 flex flex-col sm:flex-row justify-between items-center gap-4 text-center">
              <div className="w-full sm:w-1/2 border-t border-gray-300 pt-2">
                <span className="block text-[11px] font-bold text-gray-800 uppercase">{buscaPaciente || 'Paciente / Responsável'}</span>
                <span className="text-[9px] text-gray-400 uppercase">
                  {contratoCriado?.paciente_assinado ? '✓ Assinado Digitalmente (OTP)' : 'Assinatura do Paciente'}
                </span>
              </div>
              <div className="w-full sm:w-1/2 border-t border-gray-300 pt-2">
                <span className="block text-[11px] font-bold text-gray-800 uppercase">{profissionalNome || 'Profissional Responsável'}</span>
                {registroFormatado && (
                  <span className="text-[9px] text-gray-400 uppercase block">{registroFormatado}</span>
                )}
              </div>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
