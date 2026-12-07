import React, { useEffect, useRef, useState } from 'react';
import { Menu, HelpCircle, Sun, Moon, LogOut, Sparkles, Bot, BookOpen } from 'lucide-react';

export default function TopbarAdmin({
  nomeAbaAtiva,
  pilarAbaAtiva,
  ehMasterPlataforma = false,
  nivelSimulado = 'master',
  setNivelSimulado = () => {},
  NIVEIS_SIMULACAO = [],
  acessoProLiberado = false,
  setAbaAtiva = () => {},
  isEscuro = true,
  toggleTema = () => {},
  fazerLogout = () => {},
  setSidebarAbertaMobile = () => {},
  sidebarRecuada = false,
  onToggleRecuada = () => {},
  onAbrirAjuda = () => {},
  onAbrirSuporte = () => {},
  modoLite = false,
  toggleModoLite = () => {},
}) {
  // Menu do "?": manual da aba ativa + suporte com a Sofia (o hub das
  // assistentes não tem mais botão flutuante próprio).
  const [menuAjuda, setMenuAjuda] = useState(false);
  const ajudaRef = useRef(null);

  useEffect(() => {
    if (!menuAjuda) return undefined;
    const fecharFora = (e) => {
      if (ajudaRef.current && !ajudaRef.current.contains(e.target)) setMenuAjuda(false);
    };
    const fecharEsc = (e) => {
      if (e.key === 'Escape') setMenuAjuda(false);
    };
    document.addEventListener('mousedown', fecharFora);
    window.addEventListener('keydown', fecharEsc);
    return () => {
      document.removeEventListener('mousedown', fecharFora);
      window.removeEventListener('keydown', fecharEsc);
    };
  }, [menuAjuda]);

  const itemMenuCls = `flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
    isEscuro ? 'hover:bg-slate-800/70' : 'hover:bg-slate-100'
  }`;

  return (
    <header
      style={{ backgroundColor: isEscuro ? '#020408' : '#ffffff' }}
      className={`sticky top-0 z-30 h-14 w-full border-b px-3 sm:px-5 md:px-6 backdrop-blur-md flex items-center justify-between gap-3 transition-colors ${
        isEscuro
          ? 'border-slate-800/80 bg-[#020408]/95 text-white'
          : 'border-slate-200 bg-white/95 text-slate-900 shadow-sm'
      }`}
    >
      {/* ─── LADO ESQUERDO: HAMBÚRGUER (MOBILE) / RECUAR (‹/›) + NOME DA ABA ATIVA ─── */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        {/* Botão Hambúrguer no Mobile */}
        <button
          type="button"
          onClick={() => setSidebarAbertaMobile(true)}
          className={`md:hidden flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer shrink-0 ${
            isEscuro
              ? 'border-slate-800 bg-[#05080c] text-slate-300 hover:text-white'
              : 'border-slate-200 bg-slate-100 text-slate-700 hover:text-slate-900'
          }`}
          aria-label="Abrir menu de navegação"
        >
          <Menu size={17} />
        </button>

        {/* Botão de Recuar / Expandir (» / «) no Desktop */}
        <button
          type="button"
          onClick={onToggleRecuada}
          className={`hidden md:flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer text-base font-black shrink-0 ${
            isEscuro
              ? 'border-slate-800 bg-[#05080c] text-slate-400 hover:text-emerald-400 hover:border-emerald-500/40'
              : 'border-slate-200 bg-slate-100 text-slate-600 hover:text-emerald-600 hover:border-emerald-500/40 shadow-sm'
          }`}
          title={sidebarRecuada ? 'Expandir barra lateral (»)' : 'Recuar barra lateral («)'}
          aria-label={sidebarRecuada ? 'Expandir barra lateral' : 'Recuar barra lateral'}
        >
          {sidebarRecuada ? '»' : '«'}
        </button>

        {/* Nome da Aba Ativa */}
        <div className="flex items-center gap-2 min-w-0">
          <h1 className={`text-xs sm:text-sm font-extrabold truncate tracking-tight ${
            isEscuro ? 'text-white' : 'text-slate-900'
          }`}>
            {nomeAbaAtiva}
          </h1>

          {/* Badge Discreta do Pilar Comercial */}
          {pilarAbaAtiva && (
            <span
              className={`hidden sm:inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider shrink-0 ${pilarAbaAtiva.badge}`}
            >
              {pilarAbaAtiva.nome}
            </span>
          )}
        </div>
      </div>

      {/* ─── LADO DIREITO: SIMULADOR MASTER, AJUDA '?', TEMA E LOGOUT ───────── */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Dropdown Discreto "Modo Simulador" (quando MASTER) */}
        {ehMasterPlataforma && (
          <div className="flex items-center gap-1.5">
            <select
              value={nivelSimulado}
              onChange={(e) => setNivelSimulado(e.target.value)}
              aria-label="Simular plano do painel"
              className={`rounded-lg border px-2 sm:px-2.5 py-1 text-[10px] sm:text-xs font-black uppercase tracking-wider outline-none cursor-pointer transition shadow-sm ${
                isEscuro
                  ? 'border-amber-500/40 bg-[#040810] text-amber-300 hover:border-amber-400'
                  : 'border-amber-500/40 bg-amber-50 text-amber-900 hover:border-amber-500'
              }`}
            >
              <option value="master">Admin Total</option>
              <option value="gratis">Simular Grátis</option>
              <option value="pro">Simular Pro</option>
              {!modoLite && <option value="plus">Simular Plus</option>}
            </select>
            <span className={`hidden md:inline-block rounded-md border px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest ${
              isEscuro
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-amber-500/40 bg-amber-100 text-amber-800'
            }`}>
              master
            </span>
          </div>
        )}

        {/* Botão de Upgrade "+ PRO" (quando não é master e está no gratuito) */}
        {!ehMasterPlataforma && !acessoProLiberado && (
          <button
            type="button"
            onClick={() => setAbaAtiva('meuplano')}
            style={{ backgroundColor: '#10b981' }}
            className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-black text-slate-950 transition hover:brightness-110 shadow-sm shadow-emerald-500/20"
            title="Ver planos e assinar o PRO"
          >
            + PRO
          </button>
        )}

        {/* Botão '?' — abre o menu de ajuda: manual da aba ativa + suporte com a Sofia */}
        <div className="relative" ref={ajudaRef}>
          <button
            type="button"
            onClick={() => setMenuAjuda((v) => !v)}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
              isEscuro
                ? 'border-slate-700/80 bg-slate-800/60 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-400 hover:bg-slate-800'
                : 'border-slate-200 bg-slate-100 text-slate-600 hover:border-emerald-500/50 hover:text-emerald-700 hover:bg-slate-200 shadow-sm'
            }`}
            title="Ajuda: manual desta aba e suporte com a Sofia"
            aria-label="Ajuda: manual desta aba e suporte com a Sofia"
            aria-haspopup="menu"
            aria-expanded={menuAjuda}
          >
            <HelpCircle size={15} />
          </button>

          {menuAjuda && (
            <div
              role="menu"
              aria-label="Menu de ajuda"
              className={`absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border p-1.5 shadow-2xl ${
                isEscuro
                  ? 'border-slate-700 bg-[#05080c] text-slate-200 shadow-black/50'
                  : 'border-slate-200 bg-white text-slate-800 shadow-slate-900/10'
              }`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuAjuda(false);
                  onAbrirAjuda();
                }}
                className={itemMenuCls}
              >
                <BookOpen size={14} className="mt-0.5 shrink-0 text-emerald-500" />
                <span className="min-w-0">
                  <strong className="block text-[11px] font-black">Guia e manual desta aba</strong>
                  <span className={`block truncate text-[10px] ${isEscuro ? 'text-slate-400' : 'text-slate-500'}`}>
                    Passo a passo e dica de campo
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuAjuda(false);
                  onAbrirSuporte();
                }}
                className={itemMenuCls}
              >
                <Bot size={14} className="mt-0.5 shrink-0 text-sky-500" />
                <span className="min-w-0">
                  <strong className="block text-[11px] font-black">Suporte com a Sofia</strong>
                  <span className={`block truncate text-[10px] ${isEscuro ? 'text-slate-400' : 'text-slate-500'}`}>
                    Assistentes de IA • Sofia, Zara e Tom
                  </span>
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Alternador de Tema Claro / Escuro */}
        <button
          type="button"
          onClick={toggleTema}
          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
            isEscuro
              ? 'border-slate-700/80 bg-slate-800/60 text-slate-300 hover:text-white hover:bg-slate-800'
              : 'border-slate-200 bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 shadow-sm'
          }`}
          title={isEscuro ? 'Ativar tema claro' : 'Ativar tema escuro'}
          aria-label={isEscuro ? 'Ativar tema claro' : 'Ativar tema escuro'}
          aria-pressed={!isEscuro}
        >
          {isEscuro ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
        </button>

        {/* Alternador Segmentado Modo Lite / Modo Completo */}
        <div
          role="group"
          aria-label="Alternar entre Modo Lite e Modo Completo"
          className={`flex items-center p-0.5 rounded-lg border text-[10px] sm:text-xs font-bold transition shrink-0 ${
            isEscuro ? 'border-slate-800 bg-[#060a10]' : 'border-slate-200 bg-slate-100 shadow-sm'
          }`}
        >
          {/* Opção Modo Lite */}
          <button
            type="button"
            onClick={toggleModoLite}
            disabled={modoLite}
            className={`flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-black uppercase tracking-wider transition cursor-pointer ${
              modoLite
                ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/20 cursor-default'
                : isEscuro
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Modo Lite: focado no dia a dia (apenas Grátis e PRO)"
            aria-label="Modo Lite"
            aria-pressed={modoLite}
          >
            <Sparkles size={11} className={modoLite ? 'text-slate-950 fill-slate-950' : 'text-slate-400'} aria-hidden="true" />
            <span>Lite</span>
          </button>

          {/* Opção Modo Completo */}
          <button
            type="button"
            onClick={toggleModoLite}
            disabled={!modoLite}
            className={`flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-black uppercase tracking-wider transition cursor-pointer ${
              !modoLite
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 cursor-default'
                : isEscuro
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Modo Completo: todas as ferramentas, incluindo PLUS e IA"
            aria-label="Modo Completo"
            aria-pressed={!modoLite}
          >
            <span>Completo</span>
          </button>
        </div>

        {/* Botão Sair */}
        <button
          type="button"
          onClick={fazerLogout}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 text-xs font-bold transition cursor-pointer"
          title="Encerrar sessão"
        >
          <LogOut size={13} />
          <span className="hidden sm:inline">Sair</span>
        </button>
      </div>
    </header>
  );
}
