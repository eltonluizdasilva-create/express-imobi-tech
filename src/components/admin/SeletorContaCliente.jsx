import React, { useCallback, useEffect, useRef, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { Building2, ChevronDown, Loader2, RefreshCw, Search, ShieldCheck, Undo2 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { CONTA_BASE_PLATAFORMA, filtrarTenants, listaTenantsParaSelecao } from '../../lib/tenantGestao';

/**
 * SeletorContaCliente — dropdown da ADMIN TOTAL no topbar.
 * ============================================================================
 * D-23.42 — Lista as contas de `oficinas` para o administrador da plataforma
 * abrir o painel dentro da conta de um cliente (Pólen, imóveis, plano).
 * Só é renderizado quando `ehMasterPlataforma` é verdadeiro (TopbarAdmin).
 *
 * A leitura de `oficinas` depende da regra `membroOficina(admin)` do
 * firestore.rules: quem não tem o claim `admin=true` recebe lista vazia.
 * ============================================================================
 */
export default function SeletorContaCliente({
  isEscuro = true,
  contaAtiva = null,
  onSelecionar = () => {},
  onVoltar = () => {},
}) {
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [tenants, setTenants] = useState([]);
  const [termo, setTermo] = useState('');
  const [erro, setErro] = useState('');
  const caixaRef = useRef(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const snap = await getDocs(query(collection(db, 'oficinas'), limit(300)));
      setTenants(
        listaTenantsParaSelecao(snap.docs.map((doc) => ({ id: doc.id, dados: doc.data() || {} }))),
      );
    } catch (e) {
      const codigo = String(e?.code || '');
      setTenants([]);
      setErro(
        codigo.includes('permission-denied')
          ? 'Somente o administrador da plataforma (claim admin=true) pode listar as contas.'
          : `Não foi possível carregar as contas: ${e?.message || 'erro desconhecido'}`,
      );
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (!aberto) return undefined;
    carregar();
    const fecharFora = (e) => {
      if (caixaRef.current && !caixaRef.current.contains(e.target)) setAberto(false);
    };
    const fecharEsc = (e) => {
      if (e.key === 'Escape') setAberto(false);
    };
    document.addEventListener('mousedown', fecharFora);
    window.addEventListener('keydown', fecharEsc);
    return () => {
      document.removeEventListener('mousedown', fecharFora);
      window.removeEventListener('keydown', fecharEsc);
    };
  }, [aberto, carregar]);

  const visiveis = filtrarTenants(tenants, termo);

  const escolher = (tenant) => {
    onSelecionar(tenant);
    setAberto(false);
    setTermo('');
  };

  const corBotao = contaAtiva
    ? isEscuro
      ? 'border-amber-500/50 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
      : 'border-amber-500/50 bg-amber-100 text-amber-900 hover:bg-amber-200'
    : isEscuro
      ? 'border-slate-700/80 bg-slate-800/60 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-400'
      : 'border-slate-200 bg-slate-100 text-slate-600 hover:border-emerald-500/50 hover:text-emerald-700';

  return (
    <div className="relative" ref={caixaRef}>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        className={`flex h-8 max-w-[9.5rem] items-center gap-1.5 rounded-lg border px-2 text-[10px] font-black uppercase tracking-wider transition cursor-pointer sm:max-w-[13rem] sm:text-xs ${corBotao}`}
        title={
          contaAtiva
            ? `Editando a conta de ${contaAtiva.nome} — clique para trocar de cliente`
            : 'Abrir o painel dentro da conta de um cliente (Pólen, imóveis e plano)'
        }
        aria-haspopup="dialog"
        aria-expanded={aberto}
      >
        <Building2 size={13} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{contaAtiva ? contaAtiva.nome : 'Conta cliente'}</span>
        <ChevronDown size={12} className="shrink-0 opacity-70" aria-hidden="true" />
      </button>

      {aberto && (
        <div
          role="dialog"
          aria-label="Gerenciar conta de cliente"
          className={`absolute right-0 top-full z-50 mt-2 w-[19rem] overflow-hidden rounded-2xl border shadow-2xl ${
            isEscuro
              ? 'border-slate-700 bg-[#05080c] text-slate-200 shadow-black/50'
              : 'border-slate-200 bg-white text-slate-800 shadow-slate-900/10'
          }`}
        >
          <div className={`border-b px-3 py-2 ${isEscuro ? 'border-slate-800' : 'border-slate-200'}`}>
            <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider">
              <ShieldCheck size={12} className="text-amber-400" aria-hidden="true" />
              Admin Total · contas de clientes
            </p>
            <p className={`mt-0.5 text-[10px] ${isEscuro ? 'text-slate-400' : 'text-slate-500'}`}>
              Sua conta base é {CONTA_BASE_PLATAFORMA}. Escolher um cliente muda o painel inteiro.
            </p>
          </div>

          <div className={`flex items-center gap-1.5 border-b px-2.5 py-2 ${isEscuro ? 'border-slate-800' : 'border-slate-200'}`}>
            <Search size={12} className={isEscuro ? 'text-slate-500' : 'text-slate-400'} aria-hidden="true" />
            <input
              type="text"
              autoComplete="off"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar por nome, e-mail, cidade ou id"
              aria-label="Buscar conta de cliente"
              className={`w-full bg-transparent text-[11px] outline-none ${
                isEscuro ? 'text-slate-100 placeholder:text-slate-500' : 'text-slate-900 placeholder:text-slate-400'
              }`}
            />
            <button
              type="button"
              onClick={carregar}
              disabled={carregando}
              className={`shrink-0 rounded-md p-1 transition cursor-pointer disabled:cursor-wait ${
                isEscuro ? 'text-slate-400 hover:text-emerald-400' : 'text-slate-500 hover:text-emerald-600'
              }`}
              title="Recarregar lista de contas"
              aria-label="Recarregar lista de contas"
            >
              {carregando ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5">
            {carregando && (
              <p className={`px-2 py-3 text-center text-[11px] ${isEscuro ? 'text-slate-400' : 'text-slate-500'}`}>
                Carregando contas…
              </p>
            )}

            {!carregando && erro && (
              <p className="px-2 py-3 text-center text-[11px] font-bold text-rose-400">{erro}</p>
            )}

            {!carregando && !erro && visiveis.length === 0 && (
              <p className={`px-2 py-3 text-center text-[11px] ${isEscuro ? 'text-slate-400' : 'text-slate-500'}`}>
                {tenants.length === 0
                  ? 'Nenhuma conta de cliente encontrada.'
                  : 'Nenhuma conta com esse termo.'}
              </p>
            )}

            {!carregando &&
              !erro &&
              visiveis.map((tenant) => {
                const selecionado = contaAtiva?.id === tenant.id;
                return (
                  <button
                    key={tenant.id}
                    type="button"
                    onClick={() => escolher(tenant)}
                    className={`flex w-full items-start gap-2 rounded-xl px-2 py-1.5 text-left transition cursor-pointer ${
                      selecionado
                        ? 'bg-amber-500/15 ring-1 ring-amber-500/40'
                        : isEscuro
                          ? 'hover:bg-slate-800/70'
                          : 'hover:bg-slate-100'
                    }`}
                    title={tenant.id}
                  >
                    <Building2 size={13} className="mt-0.5 shrink-0 text-emerald-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate text-[11px] font-black">{tenant.nome}</strong>
                      <span className={`block truncate text-[10px] ${isEscuro ? 'text-slate-400' : 'text-slate-500'}`}>
                        {[tenant.plano, tenant.cidade, tenant.email].filter(Boolean).join(' · ') || tenant.id}
                      </span>
                    </span>
                  </button>
                );
              })}
          </div>

          {contaAtiva && (
            <div className={`border-t p-1.5 ${isEscuro ? 'border-slate-800' : 'border-slate-200'}`}>
              <button
                type="button"
                onClick={() => {
                  onVoltar();
                  setAberto(false);
                }}
                className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-[11px] font-black transition cursor-pointer ${
                  isEscuro ? 'text-emerald-400 hover:bg-slate-800/70' : 'text-emerald-700 hover:bg-slate-100'
                }`}
              >
                <Undo2 size={13} aria-hidden="true" />
                Voltar para {CONTA_BASE_PLATAFORMA}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
