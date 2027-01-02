import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { 
  Calculator, ArrowLeft, ClipboardList, Download, FileSpreadsheet, FileText,
  TrendingUp, Building2, UserCircle 
} from "lucide-react";

// Bibliotecas de Exportação (Certifique-se de ter rodado npm install jspdf jspdf-autotable)
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function Repasses() {
  const navigate = useNavigate();
  const [equipe, setEquipe] = useState<any[]>([]);
  const [atendimentos, setAtendimentos] = useState<any[]>([]);
  const [filtroMes, setFiltroMes] = useState(new Date().getMonth().toString());
  const [filtroAno, setFiltroAno] = useState(new Date().getFullYear().toString());
  const [profissionalSelecionado, setProfissionalSelecionado] = useState<string>("todos");

  const meses = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", 
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];

  const fetchData = async () => {
    const { data: p } = await supabase.from('perfis').select('*').order('nome');
    const { data: a } = await supabase.from('agendamentos').select('*').eq('status', 'Presenca');
    if (p) setEquipe(p);
    if (a) setAtendimentos(a);
  };

  useEffect(() => { fetchData(); }, []);

  // --- LÓGICA DE CÁLCULO FINANCEIRO ---
  const relatorio = equipe.map(prof => {
    const atendimentosProf = atendimentos.filter(at => {
      const dataAt = new Date(at.data_inicio);
      return at.profissional_nome === prof.nome && 
             dataAt.getMonth().toString() === filtroMes &&
             dataAt.getFullYear().toString() === filtroAno;
    });

    const totalBruto = atendimentosProf.reduce((acc, at) => acc + (at.valor_atendimento || 0), 0);
    const impostoRetido = totalBruto * ((prof.imposto_retido || 0) / 100);
    const valorLiquido = totalBruto - impostoRetido;
    const parteProfissional = valorLiquido * ((prof.porcentagem_repasse || 50) / 100);
    const parteEmpresa = valorLiquido - parteProfissional;

    return {
      ...prof,
      totalBruto,
      impostoRetido,
      valorLiquido,
      parteProfissional,
      parteEmpresa,
      qtd: atendimentosProf.length
    };
  }).filter(p => p.qtd > 0);

  // Filtro para a lista lateral de detalhes
  const atendimentosDetalhado = atendimentos.filter(at => {
    const dataAt = new Date(at.data_inicio);
    const matchesMes = dataAt.getMonth().toString() === filtroMes;
    const matchesAno = dataAt.getFullYear().toString() === filtroAno;
    const matchesProf = profissionalSelecionado === "todos" || at.profissional_nome === profissionalSelecionado;
    return matchesMes && matchesAno && matchesProf;
  }).sort((a, b) => new Date(a.data_inicio).getTime() - new Date(b.data_inicio).getTime());

  const totalClinica = relatorio.reduce((acc, p) => acc + p.parteEmpresa, 0);
  const totalPagamentos = relatorio.reduce((acc, p) => acc + p.parteProfissional, 0);

  // --- FUNÇÃO EXPORTAR PDF ---
  const exportarPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text("Relatório de Repasses - SerClin", 14, 20);
    doc.setFontSize(10);
    doc.text(`Competência: ${meses[parseInt(filtroMes)]} / ${filtroAno}`, 14, 28);

    autoTable(doc, {
      startY: 35,
      head: [['Profissional', 'Qtd', 'Faturamento Bruto', 'Repasse (Líquido)', 'Lucro Clínica']],
      body: relatorio.map(p => [
        p.nome, p.qtd, 
        `R$ ${p.totalBruto.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, 
        `R$ ${p.parteProfissional.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, 
        `R$ ${p.parteEmpresa.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
      ]),
      headStyles: { fillColor: [30, 58, 138] },
      foot: [['TOTAIS', '', `R$ ${(totalClinica+totalPagamentos).toLocaleString('pt-BR')}`, `R$ ${totalPagamentos.toLocaleString('pt-BR')}`, `R$ ${totalClinica.toLocaleString('pt-BR')}`]],
      footStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold' }
    });

    doc.save(`repasses-serclin-${meses[parseInt(filtroMes)]}.pdf`);
  };

  // --- FUNÇÃO EXPORTAR EXCEL (CSV) ---
  const exportarCSV = () => {
    let csv = "\uFEFFProfissional;Atendimentos;Faturamento Bruto;Repasse Profissional;Lucro Clinica\n";
    relatorio.forEach(p => {
      csv += `${p.nome};${p.qtd};${p.totalBruto.toFixed(2).replace('.', ',')};${p.parteProfissional.toFixed(2).replace('.', ',')};${p.parteEmpresa.toFixed(2).replace('.', ',')}\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.setAttribute("download", `financeiro-serclin-${filtroMes}-${filtroAno}.csv`);
    link.click();
  };

  return (
    <div className="min-h-screen bg-[#f7f8fb] text-[#071a38] font-sans text-left pb-16">
      {/* HEADER UNIFICADO */}
      <header className="bg-[#071a38] text-white border-b border-[#d4a84b]/30 shadow-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate('/sistema')} className="rounded-xl text-white/85 hover:text-white hover:bg-white/10">
              <ArrowLeft size={18} className="mr-1" /> Voltar
            </Button>
            <div>
              <h1 className="font-serif text-2xl md:text-3xl font-semibold text-white flex items-center gap-2.5 leading-none">
                <Calculator className="text-[#e8c266]" size={24} /> Repasses e Comissões
              </h1>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e8c266] mt-1">
                Instituto SerClin • Gestão Financeira
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-white/10 p-1 rounded-xl border border-white/20">
              <Button onClick={exportarPDF} variant="ghost" size="sm" className="text-red-200 hover:bg-white/15 hover:text-white font-bold gap-1 h-8"><FileText size={15} /> PDF</Button>
              <Button onClick={exportarCSV} variant="ghost" size="sm" className="text-emerald-200 hover:bg-white/15 hover:text-white font-bold gap-1 h-8"><FileSpreadsheet size={15} /> EXCEL</Button>
            </div>

            <Select value={profissionalSelecionado} onValueChange={setProfissionalSelecionado}>
              <SelectTrigger className="w-44 bg-white text-[#071a38] font-bold border-white/20 h-10 rounded-xl"><SelectValue placeholder="Profissional" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos Profissionais</SelectItem>
                {equipe.map(p => <SelectItem key={p.id} value={p.nome}>{p.nome}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={filtroMes} onValueChange={setFiltroMes}>
              <SelectTrigger className="w-32 bg-white text-[#071a38] font-bold border-white/20 h-10 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                {meses.map((m, i) => <SelectItem key={i} value={i.toString()}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
            
            <Select value={filtroAno} onValueChange={setFiltroAno}>
              <SelectTrigger className="w-24 bg-white text-[#071a38] font-bold border-white/20 h-10 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="2025">2025</SelectItem>
                <SelectItem value="2026">2026</SelectItem>
                <SelectItem value="2027">2027</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </header>

      <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-500">

      {/* CARDS DE RESUMO RÁPIDO */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card className="bg-[#071a38] text-white shadow-lg border border-[#d4a84b]/30 relative overflow-hidden rounded-3xl">
          <CardHeader className="pb-2"><CardTitle className="text-[11px] uppercase text-[#e8c266] font-bold tracking-wider">Faturamento Bruto</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-extrabold text-white">R$ {(totalClinica + totalPagamentos).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            <TrendingUp size={48} className="absolute right-2 bottom-2 text-[#d4a84b]/20" />
          </CardContent>
        </Card>

        <Card className="bg-white border border-[#e2e6ef] shadow-sm border-l-4 border-l-emerald-600 rounded-3xl relative overflow-hidden">
          <CardHeader className="pb-2"><CardTitle className="text-[11px] uppercase text-emerald-700 font-bold tracking-wider">Lucro Líquido Clínica</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-extrabold text-emerald-700">R$ {totalClinica.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            <Building2 size={40} className="absolute right-4 bottom-4 text-emerald-100" />
          </CardContent>
        </Card>

        <Card className="bg-white border border-[#e2e6ef] shadow-sm border-l-4 border-l-[#b8892d] rounded-3xl relative overflow-hidden">
          <CardHeader className="pb-2"><CardTitle className="text-[11px] uppercase text-[#946b1a] font-bold tracking-wider">Total a Repassar</CardTitle></CardHeader>
          <CardContent>
            <p className="text-3xl font-extrabold text-[#071a38]">R$ {totalPagamentos.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            <UserCircle size={40} className="absolute right-4 bottom-4 text-amber-100" />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* LADO ESQUERDO: TABELA CONSOLIDADA */}
        <div className="lg:col-span-2 space-y-6">
          <h3 className="text-sm font-black text-gray-400 uppercase tracking-wider px-1">Divisão por Profissional</h3>
          <Card className="shadow-sm border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-[10px] font-black uppercase text-gray-400 border-b">
                  <tr>
                    <th className="px-6 py-4">Profissional</th>
                    <th className="px-6 py-4 text-center">Atend.</th>
                    <th className="px-6 py-4">Bruto</th>
                    <th className="px-6 py-4">Comissão</th>
                    <th className="px-6 py-4 bg-blue-50/50 text-blue-700 text-right">Lucro Clínica</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-bold text-gray-700">
                  {relatorio.map(p => (
                    <tr key={p.id} className={`hover:bg-gray-50 transition-colors ${profissionalSelecionado === p.nome ? 'bg-blue-50' : ''}`}>
                      <td className="px-6 py-4 uppercase text-[#1e3a8a] text-xs">
                        {p.nome}
                        <span className="block text-[9px] text-gray-400 font-normal">{p.cargo}</span>
                      </td>
                      <td className="px-6 py-4 text-center">{p.qtd}</td>
                      <td className="px-6 py-4 text-gray-400 font-normal">R$ {p.totalBruto.toLocaleString('pt-BR')}</td>
                      <td className="px-6 py-4 text-blue-600">R$ {p.parteProfissional.toLocaleString('pt-BR')}</td>
                      <td className="px-6 py-4 bg-blue-50/30 text-emerald-600 text-right">R$ {p.parteEmpresa.toLocaleString('pt-BR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* LADO DIREITO: LISTA DE ATENDIMENTOS INDIVIDUAIS */}
        <div className="space-y-6">
          <h3 className="text-sm font-black text-gray-400 uppercase tracking-wider flex items-center gap-2 px-1">
            <ClipboardList size={16} /> Extrato Detalhado
          </h3>
          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
            {atendimentosDetalhado.length > 0 ? (
              atendimentosDetalhado.map((at) => (
                <div key={at.id} className="bg-white border border-gray-100 p-4 rounded-xl shadow-sm hover:border-blue-200 transition-all border-l-4 border-l-blue-500">
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-[9px] font-black text-blue-500 uppercase">{new Date(at.data_inicio).toLocaleDateString('pt-BR')}</span>
                    <span className="text-emerald-600 font-black text-xs">R$ {at.valor_atendimento?.toLocaleString('pt-BR')}</span>
                  </div>
                  <h4 className="text-[#1e3a8a] font-bold uppercase text-[11px] truncate">{at.paciente_nome}</h4>
                  <p className="text-[9px] text-gray-400 uppercase font-medium">{at.profissional_nome}</p>
                </div>
              ))
            ) : (
              <div className="text-center py-10 text-[#475569] text-xs font-bold uppercase">Nenhum registro encontrado.</div>
            )}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}