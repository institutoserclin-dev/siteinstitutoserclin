import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom"; // ADICIONADO
import { supabase } from "@/lib/supabase";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, Wallet, Link as LinkIcon, Users, ArrowLeft } from "lucide-react"; // ADICIONADO ArrowLeft
import { formatCurrency } from "@/lib/utils";

export function Planos() {
  const navigate = useNavigate(); // ADICIONADO
  const [planos, setPlanos] = useState<any[]>([]);
  const [pacientes, setPacientes] = useState<any[]>([]);
  const [novoPlano, setNovoPlano] = useState({ nome: "", valor: "", frequencia: "Mensal" });
  const [vinculo, setVinculo] = useState({ pacienteId: "", planoId: "" });
  const [loading, setLoading] = useState(false);

  const fetchData = async () => {
    const { data: planosData } = await supabase.from("planos").select("*").order("nome");
    const { data: pacientesData } = await supabase.from("pacientes").select("*").order("nome");
    if (planosData) setPlanos(planosData);
    if (pacientesData) setPacientes(pacientesData);
  };

  useEffect(() => { fetchData(); }, []);

  const handleCriarPlano = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoPlano.nome || !novoPlano.valor) return toast.error("Preencha nome e valor.");
    setLoading(true);
    const { error } = await supabase.from("planos").insert([{
      nome: novoPlano.nome,
      valor: parseFloat(novoPlano.valor.replace(",", ".")),
      frequencia: novoPlano.frequencia
    }]);
    setLoading(false);
    if (error) toast.error("Erro ao criar plano.");
    else { toast.success("Plano criado!"); setNovoPlano({ nome: "", valor: "", frequencia: "Mensal" }); fetchData(); }
  };

  const handleVincular = async () => {
    if (!vinculo.pacienteId || !vinculo.planoId) return toast.error("Selecione paciente e plano.");
    setLoading(true);
    const { error } = await supabase.from("pacientes").update({ plano_id: vinculo.planoId }).eq("id", vinculo.pacienteId);
    setLoading(false);
    if (error) toast.error("Erro ao vincular.");
    else { toast.success("Paciente vinculado com sucesso!"); setVinculo({ pacienteId: "", planoId: "" }); fetchData(); }
  };

  const receitaMensal = pacientes.reduce((total, paciente) => {
    const planoDoPaciente = planos.find(p => p.id === paciente.plano_id);
    if (planoDoPaciente && planoDoPaciente.frequencia === 'Mensal') {
      return total + (planoDoPaciente.valor || 0);
    }
    return total;
  }, 0);

  return (
    <div className="min-h-screen bg-[#f7f8fb] text-[#071a38] font-sans text-left pb-16">
      <header className="bg-[#071a38] text-white border-b border-[#d4a84b]/30 shadow-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-4 flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => navigate('/sistema')} 
            className="rounded-xl text-white/85 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ArrowLeft size={18} className="mr-1" /> Voltar
          </Button>
          <div>
            <h1 className="font-serif text-2xl md:text-3xl font-semibold text-white flex items-center gap-2.5 leading-none">
              <Wallet className="text-[#e8c266]" size={24} /> Gestão de Planos e Receitas
            </h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e8c266] mt-1">Cadastre planos e vincule aos pacientes para projetar sua receita</p>
          </div>
        </div>
      </header>

      <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6">

      <div className="grid md:grid-cols-3 gap-6">
        <Card className="bg-[#071a38] text-white border border-[#d4a84b]/30 shadow-lg rounded-3xl">
          <CardHeader className="pb-2"><CardTitle className="text-[11px] font-bold text-[#e8c266] uppercase tracking-wider">Receita Mensal Recorrente (Estimada)</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-extrabold text-white">{formatCurrency(receitaMensal)}</p>
            <p className="text-xs text-slate-300 mt-2">Baseado nos pacientes com planos mensais ativos.</p>
          </CardContent>
        </Card>

        <Card className="md:col-span-2 shadow-sm border border-[#e2e6ef] bg-white rounded-3xl">
          <CardHeader><CardTitle className="text-sm font-extrabold text-[#071a38] uppercase flex items-center gap-2"><Plus size={16} className="text-[#b8892d]" /> Criar Novo Plano</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCriarPlano} className="flex flex-wrap gap-4 items-end">
              <div className="flex-1 min-w-[180px] space-y-1"><label className="text-[11px] font-bold text-[#334155] uppercase">Nome do Plano</label>
                <Input value={novoPlano.nome} onChange={e => setNovoPlano({ ...novoPlano, nome: e.target.value })} placeholder="Ex: Plano Individual" required className="bg-white border-[#d6dce8] h-10 text-sm font-semibold text-[#071a38]" /></div>
              <div className="w-32 space-y-1"><label className="text-[11px] font-bold text-[#334155] uppercase">Valor (R$)</label>
                <Input type="number" step="0.01" value={novoPlano.valor} onChange={e => setNovoPlano({ ...novoPlano, valor: e.target.value })} placeholder="0,00" required className="bg-white border-[#d6dce8] h-10 text-sm font-semibold text-[#071a38]" /></div>
              <div className="w-40 space-y-1"><label className="text-[11px] font-bold text-[#334155] uppercase">Frequência</label>
                <Select value={novoPlano.frequencia} onValueChange={v => setNovoPlano({ ...novoPlano, frequencia: v })}>
                  <SelectTrigger className="bg-white border-[#d6dce8] h-10 text-sm font-semibold text-[#071a38]"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="Mensal">Mensal</SelectItem><SelectItem value="Anual">Anual</SelectItem></SelectContent>
                </Select></div>
              <Button type="submit" disabled={loading} className="bg-[#071a38] hover:bg-[#0d2752] text-white h-10 px-6 font-bold uppercase text-xs rounded-xl">Salvar</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <Card className="shadow-sm border border-[#e2e6ef] bg-white rounded-3xl">
          <CardHeader><CardTitle className="text-sm font-extrabold text-[#071a38] uppercase flex items-center gap-2"><LinkIcon size={16} className="text-[#b8892d]" /> Vincular Paciente a Plano</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1"><label className="text-[11px] font-bold text-[#334155] uppercase">Paciente</label>
              <Select value={vinculo.pacienteId} onValueChange={v => setVinculo({ ...vinculo, pacienteId: v })}>
                <SelectTrigger className="bg-white border-[#d6dce8] h-10 text-sm font-semibold text-[#071a38]"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent className="max-h-60">{pacientes.map(p => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent>
              </Select></div>
            <div className="space-y-1"><label className="text-[11px] font-bold text-[#334155] uppercase">Plano</label>
              <Select value={vinculo.planoId} onValueChange={v => setVinculo({ ...vinculo, planoId: v })}>
                <SelectTrigger className="bg-white border-[#d6dce8] h-10 text-sm font-semibold text-[#071a38]"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>{planos.map(p => <SelectItem key={p.id} value={p.id}>{p.nome} - {formatCurrency(p.valor)}</SelectItem>)}</SelectContent>
              </Select></div>
            <Button onClick={handleVincular} disabled={loading} className="w-full bg-[#d4a84b] hover:bg-[#e8c266] text-[#071a38] h-10 font-extrabold uppercase text-xs rounded-xl">Confirmar Vínculo</Button>
          </CardContent>
        </Card>

        <Card className="md:col-span-2 shadow-sm border border-[#e2e6ef] bg-white rounded-3xl overflow-hidden">
          <CardHeader className="bg-[#f8fafc] border-b border-[#e2e6ef]"><CardTitle className="text-sm font-extrabold text-[#071a38] uppercase flex items-center gap-2"><Users size={16} className="text-[#b8892d]" /> Visão Geral dos Planos</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="overflow-auto max-h-[400px]">
              <table className="w-full text-sm text-left">
                <thead className="text-[11px] font-extrabold uppercase text-[#334155] bg-white sticky top-0 z-10 border-b border-[#e2e6ef]">
                  <tr><th className="px-6 py-3">Plano</th><th className="px-6 py-3">Valor</th><th className="px-6 py-3">Pacientes Vinculados</th></tr>
                </thead>
                <tbody className="divide-y divide-[#e2e6ef]">
                  {planos.map(plano => {
                    const vinculados = pacientes.filter(p => p.plano_id === plano.id);
                    return (
                      <tr key={plano.id} className="hover:bg-[#f7f8fb] transition-colors">
                        <td className="px-6 py-4 font-bold text-[#071a38]">{plano.nome}</td>
                        <td className="px-6 py-4 font-bold text-emerald-700">{formatCurrency(plano.valor)}<span className="text-xs text-[#475569] ml-1 font-normal">/{plano.frequencia.toLowerCase()}</span></td>
                        <td className="px-6 py-4">
                          {vinculados.length > 0 ? (
                            <div className="flex flex-wrap gap-2">{vinculados.map(p => <span key={p.id} className="bg-[#071a38]/10 text-[#071a38] text-[10px] font-bold px-2.5 py-1 rounded-full uppercase">{p.nome}</span>)}</div>
                          ) : <span className="text-xs text-[#475569] italic">Nenhum vínculo.</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
      </div>
    </div>
  );
}