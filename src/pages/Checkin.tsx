import { useState, useRef, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import {
  CheckCircle, Search, Clock, ArrowRight, User,
  CalendarDays, FileText, ShoppingBag, History, Camera, LogOut,
  BookOpen, Play, ExternalLink, X, Sparkles, Download, Megaphone,
  ShieldCheck, Mail, MessageSquare, Plus, Send
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { format, startOfDay, endOfDay, isAfter, isBefore } from "date-fns";
import { ptBR } from "date-fns/locale";
import logoSer2 from "@/assets/ser2.png";

const PRAZO_LAUDO_DIAS = 30;

interface EbookItem {
  id: string;
  titulo: string;
  descricao: string;
  preco: string;
  checkout_url: string;
  entrega_automatica_email?: boolean;
  cor?: string;
}

const ebooksIniciais: EbookItem[] = [
  {
    id: "ebook-1",
    titulo: "Entendendo o TDAH",
    descricao: "Guia prático para pais e responsáveis com estratégias de atenção e rotina.",
    preco: "37,90",
    checkout_url: "",
    entrega_automatica_email: true,
    cor: "from-[#1e3a8a] to-blue-900",
  },
  {
    id: "ebook-2",
    titulo: "Rotinas Saudáveis",
    descricao: "Organização diária, transições e previsibilidade no autismo.",
    preco: "37,90",
    checkout_url: "",
    entrega_automatica_email: true,
    cor: "from-amber-500 to-orange-600",
  },
  {
    id: "ebook-3",
    titulo: "Regulação Emocional",
    descricao: "Exercícios guiados para aplicar em casa e reduzir crises.",
    preco: "37,90",
    checkout_url: "",
    entrega_automatica_email: true,
    cor: "from-emerald-500 to-teal-700",
  },
  {
    id: "ebook-4",
    titulo: "A Magia do Brincar",
    descricao: "Ludoterapia essencial para vínculo, linguagem e autonomia.",
    preco: "37,90",
    checkout_url: "",
    entrega_automatica_email: true,
    cor: "from-purple-600 to-indigo-800",
  },
];

const materiasIniciais = [
  {
    id: "mat-memoria-1",
    tag: "MEMÓRIA & COGNIÇÃO",
    titulo: "Como a memória funciona e o que fortalece a retenção",
    resumo: "Orientações sobre memória, rotina e hábitos cognitivos com acompanhamento clínico.",
  },
];

export function Checkin() {
  const [identificacao, setIdentificacao] = useState("");
  const [etapaAuth, setEtapaAuth] = useState<'cpf' | 'codigo'>('cpf');
  const [canalToken, setCanalToken] = useState<'email' | 'sms'>('email');
  const [codigoToken, setCodigoToken] = useState("");
  const [destinoMascarado, setDestinoMascarado] = useState("");

  const [loading, setLoading] = useState(false);
  const [telaAtiva, setTelaAtiva] = useState<0 | 1>(0);
  const [abaAtiva, setAbaAtiva] = useState<'inicio' | 'laudos' | 'historico' | 'servicos' | 'perfil'>('inicio');
  const [paciente, setPaciente] = useState<any>(null);
  const [agendamentos, setAgendamentos] = useState<any[]>([]);
  const [arquivos, setArquivos] = useState<any[]>([]);
  const [ebooks, setEbooks] = useState<EbookItem[]>(ebooksIniciais);
  const [postagensBanco, setPostagensBanco] = useState<any[]>([]);
  const [consultaHoje, setConsultaHoje] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mostrarFormEbook, setMostrarFormEbook] = useState(false);
  const [salvandoEbook, setSalvandoEbook] = useState(false);
  const [novoEbook, setNovoEbook] = useState({
    titulo: "",
    descricao: "",
    preco: "",
    checkout_url: "",
    email_entrega: "",
  });

  const [showPopup, setShowPopup] = useState(false);
  const [lancamentoPopup, setLancamentoPopup] = useState<any>(null);

  const carregarPostagens = async () => {
    try {
      const { data, error } = await supabase
        .from("infoprodutos")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30);

      if (!error && Array.isArray(data)) {
        setPostagensBanco(data);

        const ebooksBanco: EbookItem[] = data
          .filter((item) => String(item.categoria || "").toLowerCase().includes("ebook"))
          .map((item) => ({
            id: String(item.id),
            titulo: item.titulo || "E-book SerClin",
            descricao: item.descricao || "",
            preco: String(item.preco_label || item.preco || "0,00").replace(/^R\$\s*/i, ""),
            checkout_url: item.checkout_url || "",
            entrega_automatica_email: true,
            cor: "from-[#1e3a8a] to-slate-900",
          }));

        if (ebooksBanco.length > 0) {
          setEbooks([...ebooksBanco, ...ebooksIniciais]);
        }

        const destaqueNovo = data.find((item) => item.is_new);
        if (destaqueNovo) {
          const jaViuPopup = localStorage.getItem(`visto_popup_${destaqueNovo.id}`);
          if (!jaViuPopup) {
            setLancamentoPopup(destaqueNovo);
            setShowPopup(true);
          }
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const calcularPrazoExpiracao = (dataBase?: string | null) => {
    const baseMs = dataBase ? new Date(dataBase).getTime() : Date.now();
    const validoBase = Number.isNaN(baseMs) ? Date.now() : baseMs;
    return new Date(validoBase + PRAZO_LAUDO_DIAS * 24 * 60 * 60 * 1000).toISOString();
  };

  const carregarArquivos = async (pacienteId: any, dadosPaciente?: any) => {
    const listaFinal: any[] = [];

    const { data } = await supabase
      .from('pacientes_arquivos')
      .select('*')
      .eq('paciente_id', pacienteId)
      .order('created_at', { ascending: false });

    if (Array.isArray(data)) {
      listaFinal.push(
        ...data.map((item) => ({
          ...item,
          expira_em: item.expira_em || calcularPrazoExpiracao(item.created_at),
        }))
      );
    }

    const pacRef = dadosPaciente || paciente;
    if (pacRef?.laudo_url) {
      const jaExiste = listaFinal.some(
        (item) => (item.url_arquivo || item.url) === pacRef.laudo_url
      );
      if (!jaExiste) {
        const nomeExtraido =
          String(pacRef.laudo_url).split('/').pop()?.split('?')[0] || 'Laudo_Clinico.pdf';
        const dataRef = pacRef.laudo_anexado_em || new Date().toISOString();
        listaFinal.unshift({
          id: `pac-laudo-${pacienteId}`,
          paciente_id: pacienteId,
          nome_arquivo: nomeExtraido,
          tipo_documento: 'Laudo',
          url_arquivo: pacRef.laudo_url,
          created_at: dataRef,
          expira_em: pacRef.laudo_expira_em || calcularPrazoExpiracao(dataRef),
        });
      }
    }

    setArquivos(listaFinal);
  };

  useEffect(() => {
    if (paciente?.id && (abaAtiva === 'perfil' || abaAtiva === 'laudos')) {
      carregarArquivos(paciente.id, paciente);
    }
  }, [abaAtiva, paciente?.id]);

  useEffect(() => {
    if (paciente?.id) {
      carregarPostagens();
      setNovoEbook((prev) => ({
        ...prev,
        email_entrega: prev.email_entrega || paciente?.email || "",
      }));
    }
  }, [paciente?.id]);

  const handleCpfInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value
      .replace(/\D/g, "")
      .slice(0, 11)
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1-$2");
    setIdentificacao(v);
  };

  const solicitarTokenAcesso = async (e: React.FormEvent) => {
    e.preventDefault();
    const cpfLimpo = identificacao.replace(/\D/g, "");
    if (cpfLimpo.length !== 11) {
      return toast.error("Digite o CPF completo (11 dígitos) para receber o token.");
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('solicitar-token-checkin', {
        body: { cpf: cpfLimpo, canal: canalToken },
      });
      if (error) throw error;

      setDestinoMascarado(data?.destino_mascarado || "contato cadastrado");
      setEtapaAuth('codigo');
      toast.success(`Código enviado por ${canalToken.toUpperCase()} para ${data?.destino_mascarado || "seu contato"}.`);
    } catch {
      toast.error("Não foi possível enviar o token. Verifique o CPF ou fale com a recepção.");
    } finally {
      setLoading(false);
    }
  };

  const validarTokenEEntrar = async (e: React.FormEvent) => {
    e.preventDefault();
    const cpfLimpo = identificacao.replace(/\D/g, "");
    if (codigoToken.trim().length < 6) {
      return toast.error("Digite o código temporário de 6 dígitos.");
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('verificar-token-checkin', {
        body: { cpf: cpfLimpo, codigo: codigoToken.trim(), canal: canalToken },
      });
      if (error || !data?.paciente) throw error || new Error("Token inválido");

      const pEncontrado = data.paciente;
      setPaciente(pEncontrado);

      if (Array.isArray(data.arquivos) && data.arquivos.length > 0) {
        setArquivos(
          data.arquivos.map((arq: any) => ({
            ...arq,
            expira_em: arq.expira_em || calcularPrazoExpiracao(arq.created_at),
          }))
        );
      } else {
        await carregarArquivos(pEncontrado.id, pEncontrado);
      }

      const { data: meusAgendamentos, error: errAg } = await supabase
        .from('agendamentos')
        .select('*')
        .eq('paciente_id', pEncontrado.id)
        .order('data_inicio', { ascending: false });

      if (!errAg && meusAgendamentos) {
        setAgendamentos(meusAgendamentos);
        const hojeInicio = startOfDay(new Date());
        const hojeFim = endOfDay(new Date());
        const hoje = meusAgendamentos.find((ag: any) => {
          const d = new Date(ag.data_inicio);
          return d >= hojeInicio && d <= hojeFim;
        });
        setConsultaHoje(hoje || null);
      }

      setTelaAtiva(1);
    } catch {
      toast.error("Código inválido ou expirado.");
    } finally {
      setLoading(false);
    }
  };

  const baixarLaudoComComprovante = async (doc: any, evento: 'VISUALIZOU' | 'BAIXOU') => {
    const urlDoc = doc?.url_arquivo || doc?.url || "";
    if (!urlDoc) return toast.error("Arquivo indisponível.");

    const expiraMs = doc?.expira_em ? new Date(doc.expira_em).getTime() : null;
    if (expiraMs && expiraMs < Date.now()) {
      return toast.error(`Prazo de ${PRAZO_LAUDO_DIAS} dias encerrado. Solicite nova liberação à recepção.`);
    }

    try {
      const { data, error } = await supabase.functions.invoke('registrar-download-laudo', {
        body: {
          paciente_id: paciente.id,
          arquivo_id: String(doc.id),
          nome_arquivo: doc.nome_arquivo || "Laudo_Clinico.pdf",
          evento,
          cpf_verificado: identificacao.replace(/\D/g, ""),
          canal_token: canalToken,
          expira_em: doc.expira_em || null,
        },
      });

      if (error) throw error;

      const urlFinal = data?.signed_url || urlDoc;
      window.open(urlFinal, "_blank", "noopener,noreferrer");
      toast.success(
        evento === 'BAIXOU'
          ? "Download registrado (CFP 06/2019)."
          : "Visualização registrada (CFP 06/2019)."
      );
    } catch {
      toast.error("Não foi possível validar/registrar o comprovante de entrega.");
    }
  };

  const confirmarChegada = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.from('agendamentos').update({ status: 'Presenca' }).eq('id', consultaHoje.id);
      if (error) throw error;
      setConsultaHoje({ ...consultaHoje, status: 'Presenca' });
      toast.success("Recepção notificada com sucesso!");
    } catch {
      toast.error("Erro ao confirmar presença.");
    } finally {
      setLoading(false);
    }
  };

  const handleFotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64String = reader.result as string;
      setLoading(true);
      try {
        const { error } = await supabase.from('pacientes').update({ foto_url: base64String }).eq('id', paciente.id);
        if (error) throw error;
        setPaciente({ ...paciente, foto_url: base64String });
        toast.success("Foto de perfil atualizada!");
      } catch {
        toast.error("Erro ao salvar foto.");
      } finally {
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const sair = () => {
    setPaciente(null);
    setIdentificacao("");
    setCodigoToken("");
    setDestinoMascarado("");
    setEtapaAuth('cpf');
    setTelaAtiva(0);
    setAbaAtiva('inicio');
    setShowPopup(false);
  };

  const adicionarEbook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoEbook.titulo.trim() || !novoEbook.preco.trim()) {
      return toast.error("Informe título e valor do e-book.");
    }

    setSalvandoEbook(true);
    const precoLimpo = novoEbook.preco.replace(/^R\$\s*/i, "").trim();
    const itemLocal: EbookItem = {
      id: `ebook-${Date.now()}`,
      titulo: novoEbook.titulo.trim(),
      descricao: novoEbook.descricao.trim() || "E-book digital com entrega automática por e-mail.",
      preco: precoLimpo,
      checkout_url: novoEbook.checkout_url.trim(),
      entrega_automatica_email: true,
      cor: "from-[#1e3a8a] to-blue-900",
    };

    try {
      const { error } = await supabase.from("infoprodutos").insert([
        {
          titulo: itemLocal.titulo,
          descricao: itemLocal.descricao,
          categoria: "ebook",
          preco_label: `R$ ${itemLocal.preco}`,
          checkout_url: itemLocal.checkout_url || null,
          is_new: false,
        },
      ]);

      if (error) {
        console.warn("Fallback local para e-book:", error.message);
      }

      setEbooks((prev) => [itemLocal, ...prev]);

      if (novoEbook.email_entrega.trim() && itemLocal.checkout_url) {
        await supabase.functions.invoke("entregar-ebook-email", {
          body: {
            ebook_id: itemLocal.id,
            titulo: itemLocal.titulo,
            email_comprador: novoEbook.email_entrega.trim(),
            checkout_url: itemLocal.checkout_url,
          },
        }).catch(() => null);
      }

      toast.success("E-book adicionado ao catálogo!");
      setNovoEbook({
        titulo: "",
        descricao: "",
        preco: "",
        checkout_url: "",
        email_entrega: paciente?.email || "",
      });
      setMostrarFormEbook(false);
    } finally {
      setSalvandoEbook(false);
    }
  };

  const comprarEbookComEntregaEmail = async (item: EbookItem) => {
    const emailDestino = (novoEbook.email_entrega || paciente?.email || "").trim();

    if (emailDestino) {
      await supabase.functions.invoke("entregar-ebook-email", {
        body: {
          ebook_id: item.id,
          titulo: item.titulo,
          preco: item.preco,
          email_comprador: emailDestino,
          checkout_url: item.checkout_url,
          paciente_id: paciente?.id,
        },
      }).catch(() => null);
    }

    if (item.checkout_url && item.checkout_url.startsWith("http")) {
      window.open(item.checkout_url, "_blank", "noopener,noreferrer");
      toast.success(
        emailDestino
          ? `Checkout aberto. Entrega automática configurada para ${emailDestino}.`
          : "Checkout aberto. Informe o e-mail na compra para entrega automática."
      );
      return;
    }

    const telefoneClinica = "5568992161717";
    const msg = `Olá! Quero comprar o e-book *${item.titulo}* (R$ ${item.preco}) para entrega automática por e-mail${
      emailDestino ? ` (${emailDestino})` : ""
    }.`;
    window.open(`https://wa.me/${telefoneClinica}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  const consultasFuturas = agendamentos.filter(ag => isAfter(new Date(ag.data_inicio), endOfDay(new Date())));
  const consultasPassadas = agendamentos.filter(ag => isBefore(new Date(ag.data_inicio), startOfDay(new Date())));

  const documentoRecente = arquivos.length > 0 ? arquivos[0] : null;
  const linkDocumentoRecente = documentoRecente?.url_arquivo || documentoRecente?.url || "";
  const recenteExpirado = documentoRecente?.expira_em
    ? new Date(documentoRecente.expira_em).getTime() < Date.now()
    : false;

  const materiasPortal = [
    ...postagensBanco
      .filter((p) => String(p.categoria || "").toLowerCase().includes("materia") || String(p.categoria || "").toLowerCase().includes("memoria"))
      .map((p) => ({
        id: p.id,
        tag: (p.categoria || "MATÉRIA").toUpperCase(),
        titulo: p.titulo,
        resumo: p.descricao,
      })),
    ...materiasIniciais,
  ];

  return (
    <div className="min-h-[100dvh] bg-gray-50 flex flex-col font-sans antialiased selection:bg-blue-100 relative overflow-x-hidden text-left">
      <div className="absolute top-[-10%] left-[-10%] w-64 h-64 bg-blue-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-64 h-64 bg-emerald-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>

      {showPopup && lancamentoPopup && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 border border-slate-100 shadow-2xl relative flex flex-col items-center text-center">
            <button onClick={() => setShowPopup(false)} className="absolute top-6 right-6 p-2 text-slate-400 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-full">
              <X size={16} />
            </button>
            <div className="w-12 h-12 bg-amber-500/10 text-amber-600 rounded-2xl flex items-center justify-center mb-5">
              <Sparkles size={24} className="animate-pulse" />
            </div>
            <div className="space-y-2 mb-6">
              <span className="text-[9px] font-black tracking-widest text-secondary uppercase bg-amber-500/10 px-3 py-1 rounded-full">INFORME DO PORTAL</span>
              <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight pt-2">{lancamentoPopup.titulo}</h3>
              <p className="text-xs text-slate-500 font-medium leading-relaxed">{lancamentoPopup.descricao}</p>
            </div>
            <Button
              onClick={() => {
                localStorage.setItem(`visto_popup_${lancamentoPopup.id}`, "true");
                setShowPopup(false);
                if (lancamentoPopup.checkout_url) {
                  window.open(lancamentoPopup.checkout_url, '_blank');
                }
              }}
              className="w-full bg-[#1e3a8a] hover:bg-black text-white font-black uppercase text-[10px] tracking-widest h-12 rounded-xl shadow-lg flex items-center justify-center gap-2"
            >
              Ver Detalhes <ArrowRight size={14} />
            </Button>
          </div>
        </div>
      )}

      {telaAtiva === 0 && (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-[2.5rem] shadow-xl p-8 md:p-10 relative z-10 border border-gray-100 text-center">
            <div className="flex flex-col items-center mb-6">
              <img src={logoSer2} alt="SerClin" className="w-20 h-20 object-contain mb-4" />
              <h1 className="text-xl font-black text-[#1e3a8a] uppercase tracking-tighter">Portal do Paciente</h1>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-1">Acesso Protegido • SSL Ativo</p>
            </div>

            {etapaAuth === 'cpf' ? (
              <form onSubmit={solicitarTokenAcesso} className="space-y-5">
                <div className="space-y-2 text-left">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">CPF do Paciente ou Responsável</label>
                  <div className="relative">
                    <Search className="absolute left-4 top-4 h-5 w-5 text-gray-300" />
                    <Input
                      type="text"
                      inputMode="numeric"
                      required
                      placeholder="000.000.000-00"
                      value={identificacao}
                      onChange={handleCpfInput}
                      className="bg-gray-50 border-none h-14 pl-12 text-sm font-bold rounded-2xl text-gray-700 w-full"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-left">
                  <button
                    type="button"
                    onClick={() => setCanalToken('email')}
                    className={`h-11 rounded-xl border text-xs font-black uppercase flex items-center justify-center gap-1.5 transition ${
                      canalToken === 'email'
                        ? 'border-[#1e3a8a] bg-blue-50 text-[#1e3a8a]'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    <Mail size={14} /> Token E-mail
                  </button>
                  <button
                    type="button"
                    onClick={() => setCanalToken('sms')}
                    className={`h-11 rounded-xl border text-xs font-black uppercase flex items-center justify-center gap-1.5 transition ${
                      canalToken === 'sms'
                        ? 'border-[#1e3a8a] bg-blue-50 text-[#1e3a8a]'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    <MessageSquare size={14} /> Token SMS
                  </button>
                </div>

                <Button type="submit" disabled={loading} className="w-full bg-[#1e3a8a] hover:bg-black text-white font-black uppercase tracking-widest h-14 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2">
                  {loading ? "Enviando token..." : <>Enviar Token de Acesso <ArrowRight size={18} /></>}
                </Button>
              </form>
            ) : (
              <form onSubmit={validarTokenEEntrar} className="space-y-5">
                <div className="rounded-2xl bg-blue-50 border border-blue-100 p-3.5 text-left">
                  <p className="text-[10px] font-black uppercase text-[#1e3a8a] flex items-center gap-1.5">
                    <ShieldCheck size={14} /> Token enviado por {canalToken.toUpperCase()}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    Destino: <strong>{destinoMascarado}</strong>. Válido por 10 minutos.
                  </p>
                </div>

                <div className="space-y-2 text-left">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Código Temporário (6 dígitos)</label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    placeholder="000000"
                    value={codigoToken}
                    onChange={(e) => setCodigoToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="bg-gray-50 border-none h-14 text-center text-lg font-black tracking-[0.35em] rounded-2xl text-[#1e3a8a] w-full"
                  />
                </div>

                <Button type="submit" disabled={loading} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-widest h-14 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2">
                  {loading ? "Validando..." : <>Confirmar e Entrar <ArrowRight size={18} /></>}
                </Button>

                <button
                  type="button"
                  onClick={() => { setEtapaAuth('cpf'); setCodigoToken(""); }}
                  className="w-full text-xs font-bold text-slate-500 hover:text-[#1e3a8a] py-1"
                >
                  Alterar CPF ou reenviar token
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {telaAtiva === 1 && paciente && (
        <div className="flex-1 flex flex-col z-10 w-full max-w-md mx-auto bg-white shadow-2xl min-h-[100dvh] relative pb-24">

          <div className="bg-[#1e3a8a] px-5 pt-10 pb-6 text-white rounded-b-[2rem] shadow-md flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-full bg-white/20 border-2 border-white/50 flex items-center justify-center overflow-hidden shrink-0">
                {paciente.foto_url ? <img src={paciente.foto_url} alt="Perfil" className="w-full h-full object-cover" /> : <User size={24} className="text-white" />}
              </div>
              <div className="truncate">
                <p className="text-[10px] font-bold text-blue-200 uppercase tracking-widest">Bem-vindo (a),</p>
                <h2 className="text-lg font-black uppercase leading-tight text-white truncate">{paciente.nome.split(' ')[0]}</h2>
              </div>
            </div>

            <button onClick={sair} className="p-2.5 bg-white/10 rounded-full hover:bg-white/20 transition shrink-0" title="Sair">
              <LogOut size={18} className="text-white" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-6">

            {abaAtiva === 'inicio' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                {documentoRecente && linkDocumentoRecente ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 shadow-sm flex flex-col gap-3 relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1.5 h-full bg-emerald-500"></div>
                    <div className="flex items-start gap-3">
                      <FileText className="text-emerald-600 mt-0.5 shrink-0" size={22} />
                      <div className="space-y-1 min-w-0">
                        <span className="text-[9px] font-black text-emerald-700 bg-emerald-200/60 px-2 py-0.5 rounded uppercase tracking-wider">LAUDO DISPONÍVEL</span>
                        <h4 className="text-sm font-black text-slate-800 leading-tight pt-1 truncate">{documentoRecente.nome_arquivo}</h4>
                        <p className="text-xs text-slate-600 font-medium">
                          {recenteExpirado
                            ? `Prazo de ${PRAZO_LAUDO_DIAS} dias encerrado.`
                            : `Disponível até ${format(new Date(documentoRecente.expira_em), "dd/MM/yyyy")}. Comprovante CFP 06/2019 ativo.`}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      disabled={recenteExpirado}
                      onClick={() => void baixarLaudoComComprovante(documentoRecente, 'BAIXOU')}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-[11px] tracking-widest py-3.5 rounded-2xl flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-50"
                    >
                      <Download size={15} /> {recenteExpirado ? "Prazo Encerrado" : "Baixar Laudo em PDF"}
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAbaAtiva('laudos')}
                    className="w-full bg-blue-50/70 hover:bg-blue-50 border border-blue-100 rounded-2xl p-4 flex items-center justify-between text-left transition"
                  >
                    <div className="flex items-center gap-3">
                      <FileText className="text-[#1e3a8a] shrink-0" size={20} />
                      <div>
                        <p className="text-xs font-black text-[#1e3a8a] uppercase">Área de Laudos</p>
                        <p className="text-[11px] text-slate-500">Consulte seus documentos liberados</p>
                      </div>
                    </div>
                    <ArrowRight size={16} className="text-[#1e3a8a]" />
                  </button>
                )}

                <h3 className="font-black text-gray-800 uppercase text-sm tracking-widest">Consulta de Hoje</h3>

                {consultaHoje ? (
                  <div className="bg-blue-50 border border-blue-100 rounded-3xl p-6 relative overflow-hidden shadow-sm">
                    <div className="absolute top-0 left-0 w-2 h-full bg-blue-500"></div>
                    <div className="flex items-center gap-3 mb-4">
                      <Clock className="text-blue-500" size={20} />
                      <div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1">Horário</p>
                        <p className="text-base font-black text-[#1e3a8a]">{format(new Date(consultaHoje.data_inicio), "HH:mm", { locale: ptBR })}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 mb-6">
                      <User className="text-blue-500" size={20} />
                      <div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1">Profissional</p>
                        <p className="text-sm font-bold text-[#1e3a8a]">{consultaHoje.profissional_nome}</p>
                      </div>
                    </div>

                    {consultaHoje.status === 'Presenca' || consultaHoje.status === 'Presença' ? (
                      <div className="bg-emerald-100 text-emerald-700 font-black uppercase tracking-widest h-12 rounded-xl flex items-center justify-center gap-2 text-[11px]">
                        <CheckCircle size={18} /> Recepção Avisada
                      </div>
                    ) : (
                      <Button onClick={confirmarChegada} disabled={loading} className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-black uppercase tracking-widest h-14 rounded-xl shadow-md flex items-center justify-center gap-2">
                        {loading ? "Avisando..." : "Cheguei na Clínica"}
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="bg-gray-50 border border-gray-100 rounded-3xl p-8 text-center">
                    <CalendarDays size={32} className="mx-auto text-gray-300 mb-3" />
                    <p className="text-xs font-bold text-gray-400 uppercase">Você não tem consultas agendadas para hoje.</p>
                  </div>
                )}

                {consultasFuturas.length > 0 && (
                  <div className="pt-2">
                    <h3 className="font-black text-gray-800 uppercase text-sm tracking-widest mb-3">Próximos Agendamentos</h3>
                    <div className="space-y-3">
                      {consultasFuturas.map(ag => (
                        <div key={ag.id} className="bg-white border rounded-2xl p-4 flex justify-between items-center shadow-sm">
                          <div>
                            <p className="text-[10px] font-black text-blue-500 uppercase">{format(new Date(ag.data_inicio), "dd/MM/yyyy")}</p>
                            <p className="text-sm font-bold text-gray-700">{ag.profissional_nome}</p>
                          </div>
                          <span className="font-black text-gray-800">{format(new Date(ag.data_inicio), "HH:mm")}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {abaAtiva === 'laudos' && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-gray-800 uppercase text-sm tracking-widest">Meus Laudos</h3>
                  <span className="text-[10px] font-black bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full">
                    {arquivos.length} arquivo(s)
                  </span>
                </div>

                {arquivos.length > 0 ? (
                  <div className="space-y-3">
                    {arquivos.map((doc) => {
                      const expirado = doc?.expira_em
                        ? new Date(doc.expira_em).getTime() < Date.now()
                        : false;
                      return (
                        <div key={doc.id} className="bg-white border border-gray-200 rounded-3xl p-5 shadow-sm space-y-3">
                          <div className="flex items-start gap-3">
                            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                              <FileText size={22} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="text-[9px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded uppercase tracking-wider">
                                {doc.tipo_documento || "Laudo"}
                              </span>
                              <h4 className="text-sm font-black text-gray-800 mt-1 break-all">{doc.nome_arquivo}</h4>
                              {doc.expira_em && (
                                <p className={`text-[11px] mt-0.5 ${expirado ? 'text-red-600 font-bold' : 'text-gray-400'}`}>
                                  {expirado
                                    ? `Prazo de ${PRAZO_LAUDO_DIAS} dias encerrado`
                                    : `Disponível até ${format(new Date(doc.expira_em), "dd/MM/yyyy")}`}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <Button
                              type="button"
                              disabled={expirado}
                              onClick={() => void baixarLaudoComComprovante(doc, 'VISUALIZOU')}
                              className="bg-[#1e3a8a] hover:bg-black text-white font-black text-[10px] uppercase tracking-wider py-3 rounded-xl flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                            >
                              <ExternalLink size={14} /> Abrir
                            </Button>
                            <Button
                              type="button"
                              disabled={expirado}
                              onClick={() => void baixarLaudoComComprovante(doc, 'BAIXOU')}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase tracking-wider py-3 rounded-xl flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                            >
                              <Download size={14} /> Baixar
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-gray-50 rounded-3xl p-10 text-center border-2 border-dashed border-gray-200">
                    <FileText className="mx-auto text-gray-300 mb-2.5" size={34} />
                    <p className="text-xs font-black text-gray-500 uppercase">Nenhum laudo liberado ainda</p>
                    <p className="text-[11px] text-gray-400 mt-1">Assim que sua equipe anexar, o download aparecerá aqui.</p>
                  </div>
                )}
              </div>
            )}

            {abaAtiva === 'historico' && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <h3 className="font-black text-gray-800 uppercase text-sm tracking-widest mb-4">Meu Histórico Clínico</h3>
                {consultasPassadas.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-10 font-bold uppercase">Nenhum histórico encontrado.</p>
                ) : (
                  consultasPassadas.map(ag => {
                    const isFalta = ag.status === 'Falta';
                    return (
                      <div key={ag.id} className={`bg-white border rounded-2xl p-4 shadow-sm ${isFalta ? 'opacity-60' : ''}`}>
                        <div className="flex justify-between items-start mb-3">
                          <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase">{format(new Date(ag.data_inicio), "dd/MM/yyyy 'às' HH:mm")}</p>
                            <p className="text-sm font-bold text-gray-800 uppercase">{ag.profissional_nome}</p>
                          </div>
                          <span className={`text-[9px] px-2 py-1 rounded-md font-black uppercase tracking-widest ${isFalta ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'}`}>
                            {isFalta ? 'Falta' : 'Concluído'}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            if (documentoRecente && linkDocumentoRecente) {
                              void baixarLaudoComComprovante(documentoRecente, 'VISUALIZOU');
                            } else {
                              setAbaAtiva('laudos');
                              toast.info("Confira a aba de Laudos para documentos disponíveis.");
                            }
                          }}
                          className="w-full h-11 text-[10px] font-black uppercase text-blue-600 border-blue-100 bg-blue-50/50 flex gap-2 rounded-xl"
                        >
                          <FileText size={14} /> Ver Laudo / Evolução
                        </Button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* ABA SERVIÇOS: SOMENTE E-BOOKS + CADASTRO DE NOVO E-BOOK */}
            {abaAtiva === 'servicos' && (
              <div className="space-y-6 animate-in fade-in duration-200 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-black text-gray-800 uppercase text-sm tracking-widest flex items-center gap-2">
                      <BookOpen size={18} className="text-amber-500" /> E-books SerClin
                    </h3>
                    <p className="text-[11px] text-slate-500">Entrega automática via e-mail cadastrado na compra.</p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => setMostrarFormEbook((prev) => !prev)}
                    className="bg-[#1e3a8a] hover:bg-black text-white font-black text-[10px] uppercase h-10 px-3 rounded-xl flex items-center gap-1 shrink-0"
                  >
                    <Plus size={14} /> {mostrarFormEbook ? "Fechar" : "Novo E-book"}
                  </Button>
                </div>

                {mostrarFormEbook && (
                  <form onSubmit={adicionarEbook} className="bg-slate-50 border border-slate-200 rounded-3xl p-4 space-y-3">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#1e3a8a]">Cadastrar Novo E-book</p>
                    <Input
                      required
                      placeholder="Título do e-book"
                      value={novoEbook.titulo}
                      onChange={(e) => setNovoEbook({ ...novoEbook, titulo: e.target.value })}
                      className="bg-white h-10 text-xs font-bold"
                    />
                    <Input
                      placeholder="Descrição curta"
                      value={novoEbook.descricao}
                      onChange={(e) => setNovoEbook({ ...novoEbook, descricao: e.target.value })}
                      className="bg-white h-10 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        required
                        placeholder="Valor (ex: 47,90)"
                        value={novoEbook.preco}
                        onChange={(e) => setNovoEbook({ ...novoEbook, preco: e.target.value })}
                        className="bg-white h-10 text-xs font-bold"
                      />
                      <Input
                        type="url"
                        placeholder="Link de pagamento (https://...)"
                        value={novoEbook.checkout_url}
                        onChange={(e) => setNovoEbook({ ...novoEbook, checkout_url: e.target.value })}
                        className="bg-white h-10 text-xs"
                      />
                    </div>
                    <Input
                      type="email"
                      placeholder="E-mail cadastrado para entrega automática"
                      value={novoEbook.email_entrega}
                      onChange={(e) => setNovoEbook({ ...novoEbook, email_entrega: e.target.value })}
                      className="bg-white h-10 text-xs"
                    />
                    <Button
                      type="submit"
                      disabled={salvandoEbook}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase h-11 rounded-xl flex items-center justify-center gap-1.5"
                    >
                      <Send size={13} /> {salvandoEbook ? "Salvando..." : "Salvar E-book"}
                    </Button>
                  </form>
                )}

                <div className="grid grid-cols-1 gap-4">
                  {ebooks.map((item) => (
                    <div key={item.id} className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
                      <div className={`bg-gradient-to-br ${item.cor || "from-[#1e3a8a] to-blue-900"} p-4 text-white flex items-center justify-between gap-3`}>
                        <div className="min-w-0">
                          <span className="text-[9px] font-black uppercase tracking-widest bg-white/15 px-2 py-0.5 rounded-full">
                            E-book • E-mail automático
                          </span>
                          <h4 className="font-black text-base leading-tight mt-1.5 truncate">{item.titulo}</h4>
                        </div>
                        <span className="text-sm font-black bg-white text-[#1e3a8a] px-3 py-1 rounded-xl shrink-0">
                          R$ {item.preco}
                        </span>
                      </div>

                      <div className="p-4 space-y-3">
                        <p className="text-xs text-slate-600 leading-relaxed">{item.descricao}</p>
                        <Button
                          type="button"
                          onClick={() => void comprarEbookComEntregaEmail(item)}
                          className="w-full bg-[#1e3a8a] hover:bg-black text-white font-black text-[10px] uppercase tracking-widest h-11 rounded-xl flex items-center justify-center gap-1.5"
                        >
                          <Play size={12} fill="currentColor" /> Comprar e Receber por E-mail
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-3 pt-2">
                  <h3 className="font-black text-gray-800 uppercase text-xs tracking-widest flex items-center gap-2">
                    <Megaphone size={16} className="text-[#1e3a8a]" /> Informes e Matérias
                  </h3>
                  {materiasPortal.map((mat) => (
                    <div key={mat.id} className="bg-blue-50/60 border border-blue-100 rounded-3xl p-5 space-y-2">
                      <span className="text-[9px] font-black uppercase tracking-wider bg-white text-[#1e3a8a] px-2.5 py-1 rounded-full inline-block">
                        {mat.tag}
                      </span>
                      <h4 className="font-black text-sm text-slate-900 leading-snug">{mat.titulo}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{mat.resumo}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {abaAtiva === 'perfil' && (
              <div className="space-y-6 animate-in fade-in duration-200 text-center">
                <h3 className="font-black text-gray-800 uppercase text-sm tracking-widest text-left mb-6">Meu Cadastro</h3>

                <div className="flex flex-col items-center justify-center p-6 bg-white border border-gray-100 rounded-3xl shadow-sm">
                  <div className="relative mb-4 group">
                    <div className="w-28 h-28 rounded-full bg-gray-100 border-4 border-white shadow-lg overflow-hidden flex items-center justify-center">
                      {paciente.foto_url ? <img src={paciente.foto_url} alt="Perfil" className="w-full h-full object-cover" /> : <User size={40} className="text-gray-300" />}
                    </div>
                    <input type="file" accept="image/*" ref={fileInputRef} onChange={handleFotoUpload} className="hidden" />
                    <button onClick={() => fileInputRef.current?.click()} className="absolute bottom-0 right-0 w-10 h-10 bg-blue-600 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-black transition-colors">
                      <Camera size={18} />
                    </button>
                  </div>
                  <h2 className="text-lg font-black uppercase text-gray-800">{paciente.nome}</h2>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-1">Clique na câmera para alterar a foto</p>
                </div>

                <div className="space-y-4">
                  <h3 className="font-black text-gray-800 uppercase text-[12px] tracking-[0.2em] flex items-center gap-2 px-2 text-left">
                    <FileText size={16} className="text-blue-600" /> Meus Documentos e Laudos
                  </h3>

                  {arquivos.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3">
                      {arquivos.map((doc) => {
                        const expirado = doc?.expira_em
                          ? new Date(doc.expira_em).getTime() < Date.now()
                          : false;
                        return (
                          <div key={doc.id} className="bg-blue-50/50 border border-blue-100 rounded-2xl p-4 flex items-center justify-between">
                            <div className="flex items-center gap-3 text-left min-w-0">
                              <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-blue-600 shadow-sm shrink-0">
                                <FileText size={20} />
                              </div>
                              <div className="truncate">
                                <p className="text-[9px] font-black text-blue-600 uppercase tracking-widest">{doc.tipo_documento || "Documento"}</p>
                                <p className="text-[11px] font-bold text-gray-700 truncate">{doc.nome_arquivo}</p>
                              </div>
                            </div>
                            <Button
                              type="button"
                              disabled={expirado}
                              onClick={() => void baixarLaudoComComprovante(doc, 'VISUALIZOU')}
                              className="p-3 bg-white text-blue-600 rounded-xl shadow-sm hover:bg-blue-600 hover:text-white transition-all shrink-0 disabled:opacity-50"
                            >
                              <ExternalLink size={18} />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-gray-50 rounded-2xl p-10 text-center border-2 border-dashed border-gray-100">
                      <FileText className="mx-auto text-gray-200 mb-2" size={32} />
                      <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest leading-relaxed">
                        Nenhum documento <br /> disponível para visualização.
                      </p>
                    </div>
                  )}
                </div>

                <div className="bg-gray-50 rounded-2xl p-4 text-left space-y-3">
                  <div>
                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Telefone / WhatsApp</p>
                    <p className="text-sm font-bold text-gray-700">
                      {paciente.telefone
                        ? paciente.telefone.replace(/\D/g, "").length === 11
                          ? paciente.telefone.replace(/\D/g, "").replace(/(\d{2})(\d)(\d{4})(\d{4})/, "($1) $2 $3-$4")
                          : paciente.telefone.replace(/\D/g, "").replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3")
                        : 'Não informado'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white border-t border-gray-100 pb-[calc(env(safe-area-inset-bottom,0px)+8px)] pt-2 px-2 flex justify-between z-50 shadow-[0_-10px_40px_rgba(0,0,0,0.06)]">
            <button onClick={() => setAbaAtiva('inicio')} className={`flex flex-col items-center p-2 flex-1 transition-colors ${abaAtiva === 'inicio' ? 'text-[#1e3a8a]' : 'text-gray-400'}`}>
              <CalendarDays size={20} className="mb-1" />
              <span className="text-[9px] font-black uppercase tracking-wider">Início</span>
            </button>
            <button onClick={() => setAbaAtiva('laudos')} className={`flex flex-col items-center p-2 flex-1 transition-colors relative ${abaAtiva === 'laudos' ? 'text-[#1e3a8a]' : 'text-gray-400'}`}>
              <FileText size={20} className="mb-1" />
              {arquivos.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 absolute top-1.5 right-5"></span>
              )}
              <span className="text-[9px] font-black uppercase tracking-wider">Laudos</span>
            </button>
            <button onClick={() => setAbaAtiva('historico')} className={`flex flex-col items-center p-2 flex-1 transition-colors ${abaAtiva === 'historico' ? 'text-[#1e3a8a]' : 'text-gray-400'}`}>
              <History size={20} className="mb-1" />
              <span className="text-[9px] font-black uppercase tracking-wider">Histórico</span>
            </button>
            <button onClick={() => setAbaAtiva('servicos')} className={`flex flex-col items-center p-2 flex-1 transition-colors ${abaAtiva === 'servicos' ? 'text-[#1e3a8a]' : 'text-gray-400'}`}>
              <ShoppingBag size={20} className="mb-1" />
              <span className="text-[9px] font-black uppercase tracking-wider">E-books</span>
            </button>
            <button onClick={() => setAbaAtiva('perfil')} className={`flex flex-col items-center p-2 flex-1 transition-colors ${abaAtiva === 'perfil' ? 'text-[#1e3a8a]' : 'text-gray-400'}`}>
              <User size={20} className="mb-1" />
              <span className="text-[9px] font-black uppercase tracking-wider">Perfil</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
