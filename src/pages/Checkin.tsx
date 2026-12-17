import { useState, useRef, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import {
  CheckCircle, Search, Clock, ArrowRight, User,
  CalendarDays, FileText, ShoppingBag, History, Camera, LogOut,
  Check, Brain, BookOpen, Play,
  ExternalLink, X, Sparkles, Download, Plus, Megaphone, Send
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { format, startOfDay, endOfDay, isAfter, isBefore } from "date-fns";
import { ptBR } from "date-fns/locale";
import logoSer2 from "@/assets/ser2.png";

const planosSerClin = [
  { nome: "Protocolo Essencial", preco: "99,90", desc: "A porta de entrada para o seu autocuidado.", destaque: null, link: "https://invoice.infinitepay.io/plans/instituto-serclin/wCZ4iNP4x", itens: ["Atendimento Quinzenal", "Sessões de até 40 minutos", "Acolhimento pontual", "Orientação básica"] },
  { nome: "Protocolo Acolher", preco: "149,90", desc: "Manutenção emocional com suporte regular.", destaque: null, link: "https://invoice.infinitepay.io/plans/instituto-serclin/7VchlOCeiX", itens: ["Atendimento Quinzenal", "Sessões de 50 minutos", "Suporte via WhatsApp", "Horários diferenciados"] },
  { nome: "Protocolo Cuidado Premium", preco: "189,90", desc: "Para quem busca ferramentas práticas de evolução.", destaque: "MAIS PROCURADO", link: "https://invoice.infinitepay.io/plans/instituto-serclin/7Vcj15B2cN", itens: ["Atendimento Quinzenal (50 min)", "Exercícios de fixação entre sessões", "Curadoria de materiais (livros/vídeos)", "Devolutiva verbal trimestral"] },
  { nome: "Protocolo Mente Brilhante", preco: "249,90", desc: "Foco total em desempenho cognitivo e estudos.", destaque: null, link: "https://invoice.infinitepay.io/plans/instituto-serclin/7VclVHytVV", itens: ["Ideal para estudantes/concurseiros", "Treino de memória e foco", "Organização de rotina de estudos", "Material PDF exclusivo"] },
  { nome: "Protocolo Jornada Contínua", preco: "319,90", desc: "Acelere resultados com acompanhamento semanal.", destaque: null, link: "https://invoice.infinitepay.io/plans/instituto-serclin/JOrjMk9CT", itens: ["Atendimento Semanal (4 sessões/mês)", "Relatório de Evolução Semestral", "Monitoramento contínuo de metas", "1 Sessão Bônus a cada 6 meses"] },
  { nome: "Protocolo Família Prestige", preco: "1.200,00", desc: "Cuidado integral para o seu maior patrimônio.", destaque: "EXCLUSIVO FAMÍLIA", link: "https://invoice.infinitepay.io/plans/instituto-serclin/1FbTSP1Qcr", itens: ["Cobertura para até 4 pessoas", "Terapias Semanais para todos", "Reunião mensal de alinhamento familiar", "Cuidado completo", "Sessões mensais não cumulativas"] },
];

const ebooksSerClin = [
  { id: 1, titulo: "Entendendo o TDAH", subtitulo: "Guia prático para pais", cor: "from-[#1e3a8a] to-blue-900" },
  { id: 2, titulo: "Rotinas Saudáveis", subtitulo: "Autismo no dia a dia", cor: "from-amber-500 to-orange-600" },
  { id: 3, titulo: "Regulação Emocional", subtitulo: "Exercícios em casa", cor: "from-emerald-500 to-teal-700" },
  { id: 4, titulo: "A Magia do Brincar", subtitulo: "Ludoterapia essencial", cor: "from-purple-600 to-indigo-800" },
];

export function Checkin() {
  const [identificacao, setIdentificacao] = useState("");
  const [loading, setLoading] = useState(false);
  const [telaAtiva, setTelaAtiva] = useState<0 | 1>(0);
  const [abaAtiva, setAbaAtiva] = useState<'inicio' | 'laudos' | 'historico' | 'servicos' | 'perfil'>('inicio');
  const [paciente, setPaciente] = useState<any>(null);
  const [agendamentos, setAgendamentos] = useState<any[]>([]);
  const [arquivos, setArquivos] = useState<any[]>([]);
  const [postagens, setPostagens] = useState<any[]>([]);
  const [consultaHoje, setConsultaHoje] = useState<any>(null);
  const [podeCriarPostagem, setPodeCriarPostagem] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showPopup, setShowPopup] = useState(false);
  const [lancamentoPopup, setLancamentoPopup] = useState<any>(null);

  // Modal de criação de postagem/serviço
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [salvandoPost, setSalvandoPost] = useState(false);
  const [novoPost, setNovoPost] = useState({
    titulo: "",
    categoria: "Serviço",
    preco_label: "",
    descricao: "",
    checkout_url: "",
    is_new: true,
  });

  const verificarPermissaoPostagem = async (pac: any) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const email = (user?.email || pac?.email || "").toLowerCase().trim();
      const gestoresEmail = ["romulochaves77@gmail.com", "nahpsicologiachaves@gmail.com"];
      const role = String(pac?.role || "").toLowerCase();
      if (gestoresEmail.includes(email) || role === "admin" || Boolean(pac?.is_admin)) {
        setPodeCriarPostagem(true);
        return;
      }
      if (email) {
        const { data: perfil } = await supabase
          .from("perfis")
          .select("role, permissao_financeiro")
          .ilike("email", email)
          .limit(1);
        if (perfil && perfil[0] && (perfil[0].role === "admin" || perfil[0].permissao_financeiro)) {
          setPodeCriarPostagem(true);
          return;
        }
      }
    } catch {
      // ignora erro de sessão anônima no portal do paciente
    }
    setPodeCriarPostagem(false);
  };

  const carregarPostagens = async () => {
    try {
      const { data, error } = await supabase
        .from("infoprodutos")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);

      if (!error && Array.isArray(data)) {
        setPostagens(data);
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

  const carregarArquivos = async (pacienteId: any, dadosPaciente?: any) => {
    const listaFinal: any[] = [];

    const { data } = await supabase
      .from('pacientes_arquivos')
      .select('*')
      .eq('paciente_id', pacienteId)
      .order('created_at', { ascending: false });

    if (Array.isArray(data)) {
      listaFinal.push(...data);
    }

    const pacRef = dadosPaciente || paciente;
    if (pacRef?.laudo_url) {
      const jaExiste = listaFinal.some(
        (item) => (item.url_arquivo || item.url) === pacRef.laudo_url
      );
      if (!jaExiste) {
        const nomeExtraido =
          String(pacRef.laudo_url).split('/').pop()?.split('?')[0] || 'Laudo_Clinico.pdf';
        listaFinal.unshift({
          id: `pac-laudo-${pacienteId}`,
          paciente_id: pacienteId,
          nome_arquivo: nomeExtraido,
          tipo_documento: 'Laudo',
          url_arquivo: pacRef.laudo_url,
          created_at: pacRef.laudo_anexado_em || new Date().toISOString(),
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
      verificarPermissaoPostagem(paciente);
    }
  }, [paciente?.id]);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = e.target.value.replace(/\D/g, "");
    if (v.length > 11) v = v.slice(0, 11);

    if (v.length <= 9) {
      v = v.replace(/^(\d{4,5})(\d{4})$/, "$1-$2");
    } else if (v.length === 10) {
      v = v.replace(/^(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
    } else if (v.length === 11) {
      if (v[0] !== '0' && v[2] === '9') {
        v = v.replace(/^(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
      } else {
        v = v.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
      }
    }
    setIdentificacao(v);
  };

  const entrarNoPortal = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpo = identificacao.replace(/\D/g, "");

    if (limpo.length < 8) return toast.error("Digite o número completo (mínimo de 8 dígitos).");

    setLoading(true);
    try {
      const { data: todosPacientes, error: errPac } = await supabase.from('pacientes').select('*');
      if (errPac || !todosPacientes) throw errPac;

      const pEncontrado = todosPacientes.find(p => {
        const cpf = (p.cpf || "").replace(/\D/g, "");
        const resp = (p.responsavel_cpf || "").replace(/\D/g, "");
        const tel = (p.telefone || "").replace(/\D/g, "");
        if (cpf === limpo || resp === limpo) return true;
        if (tel && (tel === limpo || tel.endsWith(limpo))) return true;
        return false;
      });

      if (!pEncontrado) {
        toast.error("Cadastro não encontrado. Verifique o número ou fale com a recepção.");
        setLoading(false);
        return;
      }

      setPaciente(pEncontrado);
      await carregarArquivos(pEncontrado.id, pEncontrado);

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
    } catch (error) {
      toast.error("Erro no sistema.");
    } finally {
      setLoading(false);
    }
  };

  const confirmarChegada = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.from('agendamentos').update({ status: 'Presenca' }).eq('id', consultaHoje.id);
      if (error) throw error;
      setConsultaHoje({ ...consultaHoje, status: 'Presenca' });
      toast.success("Recepção notificada com sucesso!");
    } catch (error) {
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
      } catch (err) {
        toast.error("Erro ao salvar foto.");
      } finally {
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCriarPostagem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoPost.titulo.trim() || !novoPost.descricao.trim()) {
      return toast.error("Preencha o título e a descrição da postagem.");
    }

    setSalvandoPost(true);
    try {
      const payload: any = {
        titulo: novoPost.titulo.trim(),
        descricao: novoPost.descricao.trim(),
        checkout_url: novoPost.checkout_url.trim() || null,
        is_new: novoPost.is_new,
        categoria: novoPost.categoria || "Serviço",
      };
      if (novoPost.preco_label.trim()) {
        payload.preco_label = novoPost.preco_label.trim();
      }

      const { data, error } = await supabase
        .from("infoprodutos")
        .insert([payload])
        .select("*");

      if (error) throw error;

      if (Array.isArray(data) && data[0]) {
        setPostagens((prev) => [data[0], ...prev]);
      } else {
        await carregarPostagens();
      }

      setNovoPost({
        titulo: "",
        categoria: "Serviço",
        preco_label: "",
        descricao: "",
        checkout_url: "",
        is_new: true,
      });
      setIsPostModalOpen(false);
      setAbaAtiva('servicos');
      toast.success("Postagem publicada no portal!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao publicar postagem.");
    } finally {
      setSalvandoPost(false);
    }
  };

  const sair = () => {
    setPaciente(null);
    setIdentificacao("");
    setTelaAtiva(0);
    setAbaAtiva('inicio');
    setShowPopup(false);
    setPodeCriarPostagem(false);
  };

  const handleComprarServico = (nomeDoServico: string, linkCheckout?: string) => {
    if (linkCheckout && linkCheckout.startsWith('http')) {
      window.open(linkCheckout, '_blank');
      return;
    }

    const telefoneClinica = "5568992161717";
    const mensagem = `Olá! Sou o(a) paciente *${paciente?.nome.trim()}* e tenho interesse em contratar o *${nomeDoServico}* pelo Portal SerClin. Podem me passar as orientações?`;
    const url = `https://wa.me/${telefoneClinica}?text=${encodeURIComponent(mensagem)}`;
    window.open(url, '_blank');
  };

  const consultasFuturas = agendamentos.filter(ag => isAfter(new Date(ag.data_inicio), endOfDay(new Date())));
  const consultasPassadas = agendamentos.filter(ag => isBefore(new Date(ag.data_inicio), startOfDay(new Date())));

  const documentoRecente = arquivos.length > 0 ? arquivos[0] : null;
  const linkDocumentoRecente = documentoRecente?.url_arquivo || documentoRecente?.url || "";

  return (
    <div className="min-h-[100dvh] bg-gray-50 flex flex-col font-sans antialiased selection:bg-blue-100 relative overflow-x-hidden text-left">
      <div className="absolute top-[-10%] left-[-10%] w-64 h-64 bg-blue-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-64 h-64 bg-emerald-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>

      {/* POPUP NOVIDADE */}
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
              <span className="text-[9px] font-black tracking-widest text-secondary uppercase bg-amber-500/10 px-3 py-1 rounded-full">NOVIDADE NO PORTAL</span>
              <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight pt-2">{lancamentoPopup.titulo}</h3>
              <p className="text-xs text-slate-500 font-medium leading-relaxed">{lancamentoPopup.descricao}</p>
            </div>
            <Button
              onClick={() => {
                localStorage.setItem(`visto_popup_${lancamentoPopup.id}`, "true");
                setShowPopup(false);
                if (lancamentoPopup.checkout_url) {
                  window.open(lancamentoPopup.checkout_url, '_blank');
                } else {
                  handleComprarServico(lancamentoPopup.titulo);
                }
              }}
              className="w-full bg-[#1e3a8a] hover:bg-black text-white font-black uppercase text-[10px] tracking-widest h-12 rounded-xl shadow-lg flex items-center justify-center gap-2"
            >
              Ver Detalhes <ArrowRight size={14} />
            </Button>
          </div>
        </div>
      )}

      {/* MODAL CRIAR POSTAGEM / SERVIÇO */}
      {isPostModalOpen && (
        <div
          className="fixed inset-0 z-[999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/50 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={(e) => e.target === e.currentTarget && setIsPostModalOpen(false)}
        >
          <div className="bg-white w-full max-w-md rounded-t-[2.2rem] sm:rounded-[2.2rem] p-6 shadow-2xl border border-gray-100 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1e3a8a] flex items-center justify-center">
                  <Megaphone size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#1e3a8a] uppercase tracking-wider">Nova Postagem / Serviço</h3>
                  <p className="text-[10px] font-bold text-gray-400 uppercase">Aparece na aba Serviços do Portal</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPostModalOpen(false)}
                className="p-2 rounded-full bg-gray-100 text-gray-500 hover:text-red-500"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCriarPostagem} className="space-y-4 mt-4">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Título da Oferta ou Aviso</label>
                <Input
                  required
                  placeholder="Ex: Avaliação Online Adolescentes / Grupo TEA"
                  value={novoPost.titulo}
                  onChange={(e) => setNovoPost({ ...novoPost, titulo: e.target.value })}
                  className="bg-gray-50 border-none h-11 rounded-xl text-sm font-bold text-gray-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Categoria</label>
                  <select
                    value={novoPost.categoria}
                    onChange={(e) => setNovoPost({ ...novoPost, categoria: e.target.value })}
                    className="w-full bg-gray-50 border-none h-11 rounded-xl px-3 text-xs font-bold text-gray-800"
                  >
                    <option value="Serviço">Serviço Clínico</option>
                    <option value="Grupo">Grupo Terapêutico</option>
                    <option value="E-book">Material / E-book</option>
                    <option value="Aviso">Aviso Importante</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Valor / Condição</label>
                  <Input
                    placeholder="Ex: R$ 220 ou 12x de 114"
                    value={novoPost.preco_label}
                    onChange={(e) => setNovoPost({ ...novoPost, preco_label: e.target.value })}
                    className="bg-gray-50 border-none h-11 rounded-xl text-xs font-bold text-gray-800"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Descrição para o Paciente</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Explique o benefício, formato ou como funciona..."
                  value={novoPost.descricao}
                  onChange={(e) => setNovoPost({ ...novoPost, descricao: e.target.value })}
                  className="w-full bg-gray-50 border-none rounded-xl p-3 text-xs font-medium text-gray-800 resize-none focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Link de Checkout / Pagamento (Opcional)</label>
                <Input
                  placeholder="https://invoice.infinitepay.io/... (vazio abre WhatsApp)"
                  value={novoPost.checkout_url}
                  onChange={(e) => setNovoPost({ ...novoPost, checkout_url: e.target.value })}
                  className="bg-gray-50 border-none h-11 rounded-xl text-xs font-medium text-gray-800"
                />
              </div>

              <label className="flex items-center gap-2.5 bg-amber-50 p-3 rounded-xl border border-amber-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={novoPost.is_new}
                  onChange={(e) => setNovoPost({ ...novoPost, is_new: e.target.checked })}
                  className="w-4 h-4 accent-[#1e3a8a] rounded"
                />
                <span className="text-[11px] font-bold text-amber-900">Destacar como novidade no portal</span>
              </label>

              <Button
                type="submit"
                disabled={salvandoPost}
                className="w-full bg-[#1e3a8a] hover:bg-black text-white font-black uppercase text-xs tracking-widest h-12 rounded-xl shadow-lg flex items-center justify-center gap-2"
              >
                <Send size={15} /> {salvandoPost ? "Publicando..." : "Publicar Agora"}
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* --- TELA 0: LOGIN --- */}
      {telaAtiva === 0 && (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-[2.5rem] shadow-xl p-8 md:p-10 relative z-10 border border-gray-100 text-center">
            <div className="flex flex-col items-center mb-8">
              <img src={logoSer2} alt="SerClin" className="w-20 h-20 object-contain mb-4" />
              <h1 className="text-xl font-black text-[#1e3a8a] uppercase tracking-tighter">Portal do Paciente</h1>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-1">Seu Espaço SerClin</p>
            </div>

            <form onSubmit={entrarNoPortal} className="space-y-6">
              <div className="space-y-2 text-left">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Telefone, CPF DO PACIENTE ou RESPONSÁVEL</label>
                <div className="relative">
                  <Search className="absolute left-4 top-4 h-5 w-5 text-gray-300" />
                  <Input type="tel" required placeholder="Digite os números..." value={identificacao} onChange={handleInput} className="bg-gray-50 border-none h-14 pl-12 text-sm font-bold rounded-2xl text-gray-700 w-full" />
                </div>
              </div>
              <Button type="submit" disabled={loading} className="w-full bg-[#1e3a8a] hover:bg-black text-white font-black uppercase tracking-widest h-14 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2">
                {loading ? "Acessando..." : <>Entrar no Portal <ArrowRight size={18} /></>}
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* --- TELA 1: PORTAL INTERNO --- */}
      {telaAtiva === 1 && paciente && (
        <div className="flex-1 flex flex-col z-10 w-full max-w-md mx-auto bg-white shadow-2xl min-h-[100dvh] relative pb-24">

          {/* CABEÇALHO MOBILE */}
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

            <div className="flex items-center gap-2 shrink-0">
              {podeCriarPostagem && (
                <button
                  type="button"
                  onClick={() => setIsPostModalOpen(true)}
                  className="px-3 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-full font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow transition"
                >
                  <Plus size={14} strokeWidth={3} /> Postar
                </button>
              )}
              <button onClick={sair} className="p-2.5 bg-white/10 rounded-full hover:bg-white/20 transition" title="Sair">
                <LogOut size={18} className="text-white" />
              </button>
            </div>
          </div>

          {/* CONTEÚDO ROLÁVEL */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6">

            {/* ABA INÍCIO */}
            {abaAtiva === 'inicio' && (
              <div className="space-y-6 animate-in fade-in duration-200">

                {/* CARD DE ACESSO RÁPIDO AO LAUDO */}
                {documentoRecente && linkDocumentoRecente ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 shadow-sm flex flex-col gap-3 relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1.5 h-full bg-emerald-500"></div>
                    <div className="flex items-start gap-3">
                      <FileText className="text-emerald-600 mt-0.5 shrink-0" size={22} />
                      <div className="space-y-1 min-w-0">
                        <span className="text-[9px] font-black text-emerald-700 bg-emerald-200/60 px-2 py-0.5 rounded uppercase tracking-wider">LAUDO DISPONÍVEL</span>
                        <h4 className="text-sm font-black text-slate-800 leading-tight pt-1 truncate">{documentoRecente.nome_arquivo}</h4>
                        <p className="text-xs text-slate-600 font-medium">Seu documento clínico está pronto para baixar ou abrir.</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 mt-1">
                      <a
                        href={linkDocumentoRecente}
                        target="_blank"
                        rel="noreferrer"
                        download
                        className="w-full bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-[11px] tracking-widest uppercase py-3.5 rounded-2xl flex items-center justify-center gap-2 shadow-md transition-all"
                      >
                        <Download size={15} /> Baixar Laudo em PDF
                      </a>
                    </div>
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

            {/* ABA LAUDOS (ACESSO RÁPIDO MOBILE) */}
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
                      const urlDoc = doc.url_arquivo || doc.url || "#";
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
                              {doc.created_at && (
                                <p className="text-[11px] text-gray-400 mt-0.5">
                                  Disponível em {format(new Date(doc.created_at), "dd/MM/yyyy 'às' HH:mm")}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <a
                              href={urlDoc}
                              target="_blank"
                              rel="noreferrer"
                              className="bg-[#1e3a8a] hover:bg-black text-white font-black text-[10px] uppercase tracking-wider py-3 rounded-xl flex items-center justify-center gap-1.5 transition"
                            >
                              <ExternalLink size={14} /> Abrir
                            </a>
                            <a
                              href={urlDoc}
                              target="_blank"
                              rel="noreferrer"
                              download
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase tracking-wider py-3 rounded-xl flex items-center justify-center gap-1.5 transition"
                            >
                              <Download size={14} /> Baixar
                            </a>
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

            {/* ABA HISTÓRICO */}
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
                            if (linkDocumentoRecente) {
                              window.open(linkDocumentoRecente, '_blank');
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

            {/* ABA SERVIÇOS + POSTAGENS DINÂMICAS */}
            {abaAtiva === 'servicos' && (
              <div className="space-y-8 animate-in fade-in duration-200 pb-4">

                {podeCriarPostagem && (
                  <button
                    type="button"
                    onClick={() => setIsPostModalOpen(true)}
                    className="w-full bg-[#1e3a8a] hover:bg-black text-white rounded-2xl p-4 flex items-center justify-between shadow-md transition"
                  >
                    <div className="flex items-center gap-3 text-left">
                      <Plus size={20} className="text-amber-400 shrink-0" />
                      <div>
                        <p className="text-xs font-black uppercase tracking-wider">Criar Nova Postagem ou Serviço</p>
                        <p className="text-[10px] text-blue-200">Divulgue ofertas, grupos ou avisos direto no portal</p>
                      </div>
                    </div>
                    <ArrowRight size={16} />
                  </button>
                )}

                {/* POSTAGENS PUBLICADAS NO SUPABASE */}
                {postagens.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-black text-gray-800 uppercase text-xs tracking-widest flex items-center gap-2">
                      <Megaphone size={16} className="text-[#1e3a8a]" /> Destaques e Novidades
                    </h3>
                    <div className="space-y-3">
                      {postagens.map((post) => (
                        <div key={post.id} className="bg-white border border-blue-100 rounded-3xl p-5 shadow-sm space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[9px] font-black uppercase tracking-wider bg-blue-50 text-[#1e3a8a] px-2.5 py-1 rounded-full">
                              {post.categoria || "Serviço"}
                            </span>
                            {post.preco_label && (
                              <span className="text-xs font-black text-emerald-700">{post.preco_label}</span>
                            )}
                          </div>
                          <h4 className="font-black text-base text-slate-900 leading-snug">{post.titulo}</h4>
                          <p className="text-xs text-slate-600 leading-relaxed">{post.descricao}</p>
                          <Button
                            type="button"
                            onClick={() => handleComprarServico(post.titulo, post.checkout_url)}
                            className="w-full bg-[#1e3a8a] hover:bg-black text-white font-black text-[10px] uppercase tracking-widest h-11 rounded-xl flex items-center justify-center gap-1.5"
                          >
                            Quero Saber Mais <ArrowRight size={13} />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* GRUPO TERAPÊUTICO AUTISMO ADULTO */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-gray-800 uppercase text-xs tracking-widest flex items-center gap-2">
                      <Sparkles size={16} className="text-secondary animate-pulse" /> Vagas Prioritárias
                    </h3>
                    <span className="text-[9px] bg-red-100 text-red-600 font-black px-2 py-0.5 rounded uppercase tracking-wide">Apenas 8 Vagas</span>
                  </div>

                  <div className="bg-gradient-to-br from-[#1e3a8a] to-slate-900 rounded-3xl p-6 text-white shadow-xl border border-blue-800 relative overflow-hidden">
                    <div className="absolute -right-6 -bottom-6 opacity-5 font-black text-9xl italic select-none pointer-events-none">8V</div>

                    <span className="text-[9px] font-black tracking-widest text-secondary uppercase bg-amber-500/10 px-3 py-1 rounded-full border border-secondary/20">
                      PROGRAMA EXCLUSIVO ADULTOS
                    </span>

                    <h4 className="font-serif font-bold italic text-2xl text-white mt-3 leading-tight">
                      Grupo de Desenvolvimento <br />
                      <span className="font-sans font-light text-slate-300 not-italic text-lg lowercase block mt-0.5">
                        de conexões sociais e autonomia
                      </span>
                    </h4>

                    <p className="text-xs text-slate-300 font-normal leading-relaxed mt-3 mb-6">
                      Desenvolvido para adultos neuroatípicos focando em comunicação prática, nuances sociais (ironia/sarcasmo), autorregulação e decodificação do ambiente profissional.
                    </p>

                    <div className="flex items-center justify-between gap-4 pt-4 border-t border-white/10">
                      <div>
                        <p className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">Triagem Obrigatória</p>
                        <p className="text-base font-black text-secondary">R$ 100,00</p>
                      </div>
                      <Button
                        onClick={() => handleComprarServico("Triagem OBRIGATÓRIA - Grupo Terapêutico Adulto")}
                        className="bg-secondary hover:bg-white text-primary font-black text-[10px] uppercase tracking-wider h-11 px-5 rounded-xl shadow-md transition-all shrink-0"
                      >
                        Garantir Minha Vaga <ArrowRight size={12} className="ml-1" />
                      </Button>
                    </div>
                  </div>
                </div>

                {/* CLUB SERCLIN */}
                <div className="space-y-3">
                  <h3 className="font-black text-gray-800 uppercase text-sm tracking-widest">Acesso de Alta Performance</h3>

                  <div className="bg-gradient-to-r from-amber-500 to-orange-600 rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
                    <div className="absolute right-[-20px] top-[-20px] text-white/5 text-[8rem] font-black pointer-events-none">CLUB</div>

                    <h4 className="font-black uppercase text-xl tracking-tight mb-1 flex items-center gap-2">
                      <Brain size={20} className="text-white animate-pulse" /> Club SerClin
                    </h4>
                    <p className="text-xs font-bold text-orange-50 uppercase mb-5 w-11/12 leading-relaxed">
                      Seu ecossistema completo de saúde, inteligência emocional e evolução contínua com condições exclusivas na clínica.
                    </p>

                    <Button
                      onClick={() => handleComprarServico("Adesão ao Club SerClin", "https://invoice.infinitepay.io/plans/instituto-serclin/0HJPOIpqjg")}
                      className="w-full bg-white text-orange-600 hover:bg-orange-50 font-black text-[11px] uppercase tracking-widest h-12 rounded-xl shadow-md flex items-center justify-center gap-1.5"
                    >
                      Fazer Parte do Club <ArrowRight size={14} />
                    </Button>
                  </div>
                </div>

                {/* CARROSSEL DE E-BOOKS */}
                <div className="space-y-3">
                  <h3 className="font-black text-gray-800 uppercase text-sm tracking-widest flex items-center gap-2">
                    <BookOpen size={18} className="text-amber-500" /> E-books SerClin
                  </h3>

                  <div className="flex overflow-x-auto gap-4 pb-4 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                    {ebooksSerClin.map((ebook) => (
                      <div key={ebook.id} className={`min-w-[140px] h-[200px] rounded-2xl bg-gradient-to-br ${ebook.cor} p-4 flex flex-col justify-end relative shadow-lg snap-center shrink-0 group cursor-pointer hover:scale-105 transition-transform`} onClick={() => toast.info("Em breve: Visualizador de PDF")}>
                        <div className="absolute inset-0 bg-black/20 rounded-2xl group-hover:bg-transparent transition-colors"></div>
                        <div className="relative z-10 text-left">
                          <p className="text-[9px] font-black text-white/80 uppercase tracking-widest mb-1">{ebook.subtitulo}</p>
                          <h4 className="text-sm font-black text-white leading-tight mb-3">{ebook.titulo}</h4>
                          <button className="bg-white text-gray-900 text-[10px] font-black uppercase px-3 py-1.5 rounded-full flex items-center gap-1 shadow-md">
                            <Play size={10} fill="currentColor" /> Ler
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* OFICINA DAS EMOÇÕES */}
                <div className="space-y-3">
                  <h3 className="font-black text-gray-800 uppercase text-sm tracking-widest">Serviços Especiais</h3>
                  <div className="bg-gradient-to-r from-orange-400 to-amber-500 rounded-3xl p-6 text-white shadow-md relative overflow-hidden">
                    <div className="absolute -right-4 -bottom-4 opacity-20">
                      <User size={100} />
                    </div>
                    <h4 className="font-black uppercase text-xl mb-1 relative z-10">Oficina das Emoções</h4>
                    <p className="text-xs font-bold text-orange-50 uppercase mb-4 w-4/5 relative z-10">
                      Desenvolvimento infantil através da ludoterapia em grupo. Em breve novas turmas!
                    </p>
                    <Button
                      onClick={() => handleComprarServico("Oficina das Emoções (Lista de Espera)")}
                      className="bg-white text-orange-600 hover:bg-orange-50 font-black text-[10px] uppercase h-10 rounded-xl relative z-10 shadow-sm"
                    >
                      Entrar na Lista
                    </Button>
                  </div>
                </div>

                {/* OUTROS PROTOCOLOS */}
                <div className="space-y-4 pt-2">
                  <div className="flex flex-col space-y-1">
                    <h3 className="font-black text-gray-800 uppercase text-xs tracking-widest">Outros Protocolos de Cuidados</h3>
                    <p className="text-[11px] text-gray-400 font-medium">Opções de manutenção emocional individual regular</p>
                  </div>

                  <div className="grid grid-cols-1 gap-5">
                    {planosSerClin.map((plano, idx) => (
                      <div key={idx} className={`bg-white rounded-3xl shadow-sm border ${plano.destaque ? 'border-amber-400/60 ring-1 ring-amber-400/10' : 'border-gray-100'} p-5 relative overflow-hidden`}>

                        {plano.destaque && (
                          <div className="absolute top-0 right-0 bg-amber-400 text-amber-950 text-[8px] font-black uppercase tracking-widest px-3 py-1 rounded-bl-lg shadow-sm">
                            {plano.destaque}
                          </div>
                        )}

                        <h4 className="font-black text-[#1e3a8a] text-base mb-0.5">{plano.nome}</h4>
                        <p className="text-[13px] text-gray-500 font-normal mb-3 pr-10 leading-tight">{plano.desc}</p>

                        <div className="flex items-end gap-1 mb-4">
                          <span className="text-sm font-bold text-gray-400">R$</span>
                          <span className="text-2xl font-black text-[#1e3a8a] leading-none">{plano.preco}</span>
                          <span className="text-[10px] font-bold text-gray-400 mb-0.5">/mês</span>
                        </div>

                        <div className="space-y-2.5 mb-5 border-t border-gray-50 pt-4">
                          {plano.itens.slice(0, 3).map((item, i) => (
                            <div key={i} className="flex items-start gap-2">
                              <div className="mt-0.5 bg-amber-100 rounded-full p-0.5 shrink-0">
                                <Check size={8} className="text-amber-600 font-bold" />
                              </div>
                              <p className="text-[13px] font-normal text-gray-600 leading-none">{item}</p>
                            </div>
                          ))}
                        </div>

                        <Button
                          onClick={() => handleComprarServico(plano.nome, plano.link)}
                          className="w-full h-11 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all bg-gray-50 hover:bg-gray-100 text-[#1e3a8a] border border-gray-100"
                        >
                          Contratar Protocolo
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            )}

            {/* ABA PERFIL */}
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
                        const urlDoc = doc.url_arquivo || doc.url || "#";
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
                            <a
                              href={urlDoc}
                              target="_blank"
                              rel="noreferrer"
                              className="p-3 bg-white text-blue-600 rounded-xl shadow-sm hover:bg-blue-600 hover:text-white transition-all shrink-0"
                            >
                              <ExternalLink size={18} />
                            </a>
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

          {/* BARRA INFERIOR MOBILE */}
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
              <span className="text-[9px] font-black uppercase tracking-wider">Serviços</span>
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
