import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { 
  Receipt, Plus, Trash2, CheckCircle, 
  AlertCircle, Calendar, ArrowLeft, RefreshCw 
} from "lucide-react";
import { format } from "date-fns";
import { formatCurrency } from "@/lib/utils";

export function Despesas() {
  const navigate = useNavigate();
  const [despesas, setDespesas] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    descricao: "",
    recebedor: "",
    valor: "",
    data_vencimento: format(new Date(), "yyyy-MM-dd"),
    forma_pagamento: "Pix",
    categoria: "Geral"
  });

  const fetchDespesas = async () => {
    const { data } = await supabase
      .from("despesas")
      .select("*")
      .order("data_vencimento", { ascending: true });
    if (data) setDespesas(data);
  };

  useEffect(() => { fetchDespesas(); }, []);

  const handleAddDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from("despesas").insert([{
      ...form,
      valor: parseFloat(form.valor.replace(",", "."))
    }]);
    setLoading(false);
    if (error) {
      toast.error("Erro ao salvar despesa.");
    } else {
      toast.success("Despesa registrada!");
      setForm({ 
        descricao: "", 
        recebedor: "", 
        valor: "", 
        data_vencimento: format(new Date(), "yyyy-MM-dd"), 
        forma_pagamento: "Pix",
        categoria: "Geral" 
      });
      fetchDespesas();
    }
  };

  const toggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === "Pago" ? "Pendente" : "Pago";
    const { error } = await supabase.from("despesas").update({ 
      status: newStatus,
      data_pagamento: newStatus === "Pago" ? new Date().toISOString() : null 
    }).eq("id", id);
    if (!error) fetchDespesas();
  };

  const deleteDespesa = async (id: string) => {
    if (!confirm("Excluir esta despesa permanentemente?")) return;
    const { error } = await supabase.from("despesas").delete().eq("id", id);
    if (!error) {
      toast.success("Despesa excluída.");
      fetchDespesas();
    }
  };

  const totalPendente = despesas.filter(d => d.status === "Pendente").reduce((acc, d) => acc + d.valor, 0);

  return (
    <div className="min-h-screen bg-[#f7f8fb] text-[#071a38] font-sans text-left pb-16">
      
      {/* CABEÇALHO UNIFICADO */}
      <header className="bg-[#071a38] text-white border-b border-[#d4a84b]/30 shadow-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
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
                <Receipt className="text-[#e8c266]" size={24} /> Gestão de Despesas
              </h1>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e8c266] mt-1">Controle de saídas e vencimentos da SerClin</p>
            </div>
          </div>
          
          <div className="rounded-2xl bg-red-500/20 border border-red-400/40 px-5 py-2.5">
            <p className="text-[10px] font-bold text-red-200 uppercase tracking-widest">Total Pendente</p>
            <p className="text-xl md:text-2xl font-extrabold text-white">{formatCurrency(totalPendente)}</p>
          </div>
        </div>
      </header>

      <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6 animate-in fade-in duration-500">

      {/* FORMULÁRIO DE CADASTRO CONSOLIDADO */}
      <Card className="shadow-sm border border-[#e2e6ef] bg-white rounded-3xl overflow-hidden">
        <CardHeader className="bg-[#f8fafc] border-b border-[#e2e6ef]">
          <CardTitle className="text-xs font-extrabold text-[#071a38] uppercase tracking-wider">Nova Despesa / Pagamento</CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          <form onSubmit={handleAddDespesa} className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end">
            <div className="md:col-span-1 space-y-1">
              <label className="text-[11px] font-bold text-[#334155] uppercase ml-1">Descrição</label>
              <Input value={form.descricao} onChange={e => setForm({...form, descricao: e.target.value})} placeholder="Ex: Aluguel" required className="h-10 font-semibold text-[#071a38] border-[#d6dce8]" />
            </div>
            <div className="md:col-span-1 space-y-1">
              <label className="text-[11px] font-bold text-[#334155] uppercase ml-1">Recebedor</label>
              <Input value={form.recebedor} onChange={e => setForm({...form, recebedor: e.target.value})} placeholder="Nome" required className="h-10 font-semibold text-[#071a38] border-[#d6dce8]" />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#334155] uppercase ml-1">Valor (R$)</label>
              <Input type="number" step="0.01" value={form.valor} onChange={e => setForm({...form, valor: e.target.value})} placeholder="0,00" required className="h-10 font-semibold text-[#071a38] border-[#d6dce8]" />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#334155] uppercase ml-1">Vencimento</label>
              <Input type="date" value={form.data_vencimento} onChange={e => setForm({...form, data_vencimento: e.target.value})} required className="h-10 font-semibold text-[#071a38] border-[#d6dce8]" />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#334155] uppercase ml-1">Forma</label>
              <Select value={form.forma_pagamento} onValueChange={v => setForm({...form, forma_pagamento: v})}>
                <SelectTrigger className="h-10 font-semibold text-[#071a38] border-[#d6dce8]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Pix">Pix</SelectItem>
                  <SelectItem value="Dinheiro">Dinheiro</SelectItem>
                  <SelectItem value="Cartão">Cartão</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" disabled={loading} className="bg-[#071a38] hover:bg-[#0d2752] text-white h-10 font-bold uppercase text-xs rounded-xl">
              {loading ? <RefreshCw className="animate-spin" /> : "Lançar"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* TABELA DE GESTÃO COMPLETA */}
      <Card className="shadow-sm border border-[#e2e6ef] bg-white rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#f8fafc] text-[11px] font-extrabold uppercase text-[#334155] border-b border-[#e2e6ef]">
              <tr>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Vencimento</th>
                <th className="px-6 py-4">Forma</th>
                <th className="px-6 py-4">Descrição / Recebedor</th>
                <th className="px-6 py-4">Valor</th>
                <th className="px-6 py-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e6ef] font-semibold">
              {despesas.map(item => (
                <tr key={item.id} className={`hover:bg-[#f7f8fb] transition-colors ${item.status === 'Pago' ? 'opacity-70' : ''}`}>
                  <td className="px-6 py-4">
                    <button 
                      onClick={() => toggleStatus(item.id, item.status)} 
                      className={`flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all ${item.status === 'Pago' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800 hover:bg-emerald-50'}`}
                    >
                      {item.status === 'Pago' ? <CheckCircle size={12} /> : <AlertCircle size={12} />}
                      {item.status}
                    </button>
                  </td>
                  <td className="px-6 py-4 text-[#334155]">
                    <div className="flex items-center gap-2">
                      <Calendar size={14} className="text-[#b8892d]" /> 
                      {format(new Date(item.data_vencimento), "dd/MM/yyyy")}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-[#475569] uppercase text-xs">{item.forma_pagamento}</td>
                  <td className="px-6 py-4">
                    <p className="font-bold text-[#071a38] uppercase text-xs">{item.descricao}</p>
                    <p className="text-[11px] text-[#475569] font-semibold uppercase">{item.recebedor}</p>
                  </td>
                  <td className="px-6 py-4 text-[#071a38] font-bold">{formatCurrency(item.valor)}</td>
                  <td className="px-6 py-4 text-center">
                    <button onClick={() => deleteDespesa(item.id)} className="text-slate-400 hover:text-red-600 transition-colors">
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {despesas.length === 0 && (
            <div className="p-10 text-center text-[#475569] italic text-sm">Nenhuma despesa lançada.</div>
          )}
        </div>
      </Card>
      </div>
    </div>
  );
}