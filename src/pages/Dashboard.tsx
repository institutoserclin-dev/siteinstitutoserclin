<header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white/95 pt-[var(--safe-top)] shadow-sm backdrop-blur">
  <div className="mx-auto flex min-h-[72px] max-w-[1800px] items-center justify-between gap-3 px-4 py-2 md:px-6">
    {/* Marca */}
    <button
      type="button"
      onClick={() => navigate("/")}
      aria-label="Ir para a página inicial"
      className="flex shrink-0 items-center gap-2.5 rounded-xl text-left focus:outline-none focus:ring-2 focus:ring-[#1e3a8a] focus:ring-offset-2"
    >
      <img
        src={logoSer2}
        className="h-10 w-10 object-contain md:h-11 md:w-11"
        alt="SerClin"
      />
      <span className="hidden flex-col text-left sm:flex">
        <span className="text-base font-extrabold leading-tight tracking-tight text-[#1e3a8a] md:text-lg">
          SerClin
        </span>
        <span className="text-[11px] font-medium leading-tight text-slate-500">
          Neuropsicologia Integrada
        </span>
      </span>
    </button>

    {/* Navegação principal do computador */}
    <nav
      aria-label="Navegação principal"
      className="hidden min-w-0 flex-1 items-center justify-center gap-1 lg:flex"
    >
      <button
        type="button"
        onClick={() => navigate("/sistema/pacientes")}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-[#1e3a8a]"
      >
        <Users size={18} />
        Pacientes
      </button>

      <button
        type="button"
        onClick={() => navigate("/sistema/crm")}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-50 px-3 text-sm font-bold text-indigo-800 transition hover:bg-indigo-100"
        aria-current="page"
      >
        <Kanban size={18} />
        CRM
      </button>

      <button
        type="button"
        onClick={() => navigate("/sistema/contrato")}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-[#1e3a8a]"
      >
        <FileCheck size={18} />
        Contratos
      </button>

      {meuPerfil?.permissao_financeiro && (
        <details className="group relative">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-[#1e3a8a]">
            Financeiro
            <span className="text-xs text-slate-400 transition group-open:rotate-180">
              ▾
            </span>
          </summary>

          <div className="absolute left-0 top-full z-[60] mt-2 min-w-48 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
            <button
              type="button"
              onClick={() => navigate("/sistema/despesas")}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Receipt size={17} className="text-red-600" />
              Despesas
            </button>

            <button
              type="button"
              onClick={() => navigate("/sistema/repasses")}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <HandCoins size={17} className="text-blue-600" />
              Repasses
            </button>

            <button
              type="button"
              onClick={() => navigate("/sistema/taxas")}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Calculator size={17} className="text-amber-600" />
              Taxas
            </button>

            <button
              type="button"
              onClick={() => navigate("/sistema/fechamento")}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Scale size={17} className="text-indigo-600" />
              Caixa
            </button>
          </div>
        </details>
      )}

      <details className="group relative">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-[#1e3a8a]">
          Mais
          <span className="text-xs text-slate-400 transition group-open:rotate-180">
            ▾
          </span>
        </summary>

        <div className="absolute left-0 top-full z-[60] mt-2 min-w-52 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          <button
            type="button"
            onClick={() => navigate("/sistema/relatorios")}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Search size={17} className="text-amber-600" />
            Relatórios
          </button>

          <button
            type="button"
            onClick={() => navigate("/sistema/encaminhamentos")}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <GraduationCap size={17} className="text-emerald-600" />
            Encaminhamentos
          </button>

          {(isAdmin || isGestorSeguro) && (
            <button
              type="button"
              onClick={() => navigate("/sistema/permissoes")}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <User size={17} className="text-purple-600" />
              Equipe
            </button>
          )}
        </div>
      </details>
    </nav>

    {/* Ações principais */}
    <div className="flex shrink-0 items-center gap-2">
      {meuPerfil?.permissao_confirmacao_amanha && (
        <button
          type="button"
          onClick={() => setIsConfirmacaoAmanhaOpen(true)}
          aria-label={
            new Date().getDay() === 5
              ? "Abrir confirmações de segunda-feira"
              : "Abrir confirmações de amanhã"
          }
          className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
        >
          <Send size={20} />
          {agendamentosAmanha.length > 0 && (
            <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[11px] font-bold text-white">
              {agendamentosAmanha.length}
            </span>
          )}
        </button>
      )}

      <Button
        type="button"
        onClick={() => {
          setEventoSelecionadoId(null);
          setIsAgendamentoOpen(true);
        }}
        className="hidden min-h-11 items-center gap-2 rounded-xl bg-[#1e3a8a] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#172f70] sm:inline-flex"
      >
        <Plus size={18} />
        Agendar
      </Button>

      <span className="hidden text-sm font-semibold text-slate-700 xl:block">
        {nomeLogado?.split(" ")[0]}
      </span>

      <Button
        type="button"
        variant="ghost"
        onClick={() => setIsMenuMobileOpen(true)}
        aria-label="Abrir menu"
        className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#1e3a8a] hover:bg-blue-50 lg:hidden"
      >
        <Layout size={23} />
      </Button>

      <Button
        type="button"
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
        className="hidden min-h-11 items-center gap-2 rounded-xl border border-red-100 bg-red-50 px-3 text-sm font-semibold text-red-700 transition hover:bg-red-100 lg:inline-flex"
      >
        <LogOut size={16} />
        Sair
      </Button>
    </div>
  </div>

  {/* Menu do celular */}
  {isMenuMobileOpen && (
    <div
      className="fixed inset-0 z-[100] flex justify-end bg-slate-950/50 backdrop-blur-sm lg:hidden"
      onClick={() => setIsMenuMobileOpen(false)}
    >
      <nav
        aria-label="Menu do celular"
        className="flex h-[100dvh] w-[88%] max-w-[360px] flex-col bg-white pt-[calc(env(safe-area-inset-top,0px)+12px)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 pb-4">
          <div className="flex items-center gap-3">
            <img
              src={logoSer2}
              className="h-10 w-10 object-contain"
              alt=""
            />
            <div>
              <p className="font-bold text-[#1e3a8a]">Menu SerClin</p>
              <p className="text-xs text-slate-500">
                {nomeLogado?.split(" ")[0] || "Dashboard"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsMenuMobileOpen(false)}
            aria-label="Fechar menu"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X size={22} />
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-4">
          <button
            type="button"
            onClick={() => {
              navigate("/sistema/pacientes");
              setIsMenuMobileOpen(false);
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Users size={19} className="text-blue-700" />
            Pacientes
          </button>

          <button
            type="button"
            onClick={() => {
              navigate("/sistema/crm");
              setIsMenuMobileOpen(false);
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-indigo-50 px-3 text-left text-sm font-bold text-indigo-800 hover:bg-indigo-100"
          >
            <Kanban size={19} />
            CRM
          </button>

          <button
            type="button"
            onClick={() => {
              navigate("/sistema/contrato");
              setIsMenuMobileOpen(false);
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileCheck size={19} className="text-amber-600" />
            Contratos
          </button>

          {meuPerfil?.permissao_financeiro && (
            <div className="border-t border-slate-100 pt-2">
              <p className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-slate-400">
                Financeiro
              </p>

              <button
                type="button"
                onClick={() => {
                  navigate("/sistema/despesas");
                  setIsMenuMobileOpen(false);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Receipt size={19} className="text-red-600" />
                Despesas
              </button>

              <button
                type="button"
                onClick={() => {
                  navigate("/sistema/repasses");
                  setIsMenuMobileOpen(false);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <HandCoins size={19} className="text-blue-600" />
                Repasses
              </button>

              <button
                type="button"
                onClick={() => {
                  navigate("/sistema/taxas");
                  setIsMenuMobileOpen(false);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Calculator size={19} className="text-amber-600" />
                Taxas
              </button>

              <button
                type="button"
                onClick={() => {
                  navigate("/sistema/fechamento");
                  setIsMenuMobileOpen(false);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Scale size={19} className="text-indigo-600" />
                Caixa
              </button>
            </div>
          )}

          <div className="border-t border-slate-100 pt-2">
            <p className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              Outros acessos
            </p>

            <button
              type="button"
              onClick={() => {
                navigate("/sistema/relatorios");
                setIsMenuMobileOpen(false);
              }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Search size={19} className="text-amber-600" />
              Relatórios
            </button>

            <button
              type="button"
              onClick={() => {
                navigate("/sistema/encaminhamentos");
                setIsMenuMobileOpen(false);
              }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <GraduationCap size={19} className="text-emerald-600" />
              Encaminhamentos
            </button>

            {(isAdmin || isGestorSeguro) && (
              <button
                type="button"
                onClick={() => {
                  navigate("/sistema/usuarios");
                  setIsMenuMobileOpen(false);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <User size={19} className="text-purple-600" />
                Gerenciar acesso
              </button>
            )}
          </div>

          {meuPerfil?.permissao_confirmacao_amanha && (
            <button
              type="button"
              onClick={() => {
                setIsMenuMobileOpen(false);
                setIsConfirmacaoAmanhaOpen(true);
              }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-emerald-50 px-3 text-left text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Send size={19} />
              {new Date().getDay() === 5
                ? "Confirmar segunda-feira"
                : "Confirmar amanhã"}
              {agendamentosAmanha.length > 0 && (
                <span className="ml-auto rounded-full bg-white px-2.5 py-1 text-xs font-bold">
                  {agendamentosAmanha.length}
                </span>
              )}
            </button>
          )}
        </div>

        <div className="space-y-2 border-t border-slate-100 p-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)]">
          {meuPerfil?.permissao_agendar && (
            <button
              type="button"
              onClick={() => {
                setEventoSelecionadoId(null);
                setBuscaPaciente("");
                setForm({
                  ...form,
                  profissional: isGestorSeguro ? "" : nomeLogado,
                  paciente_id: null,
                  status: "Agendado",
                  duracao: "40",
                  assinatura_url: null,
                  inicio: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
                  telefone: "",
                  valor_atendimento: "0,00",
                  forma_pagamento: "Pix",
                  cid: "",
                });
                setIsMenuMobileOpen(false);
                setIsAgendamentoOpen(true);
              }}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1e3a8a] px-4 text-sm font-bold text-white hover:bg-[#172f70]"
            >
              <Plus size={18} />
              Agendar atendimento
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              try {
                await supabase.auth.signOut();
              } catch (e) {
                console.error(e);
              } finally {
                window.location.href =
                  "https://institutoserclin.vercel.app";
              }
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-red-700 hover:bg-red-50"
          >
            <LogOut size={19} />
            Sair do sistema
          </button>
        </div>
      </nav>
    </div>
  )}
</header>
