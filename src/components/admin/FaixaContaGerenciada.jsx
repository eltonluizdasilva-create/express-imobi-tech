import React, { useEffect, useMemo, useState } from 'react';
import { Building2, CreditCard, Loader2, Settings2, Undo2, Wallet } from 'lucide-react';
import { PLANOS_ATIVAVEIS, getPlano } from '../../lib/planos';
import { CONTA_BASE_PLATAFORMA } from '../../lib/tenantGestao';

/**
 * FaixaContaGerenciada — banner fixo no topo do conteúdo quando a ADMIN TOTAL
 * está editando a conta de um cliente (D-23.42).
 * ============================================================================
 * Deixa explícito ONDE as alterações vão cair e oferece os atalhos do fluxo
 * pós-pagamento: configurar a Pólen, cadastrar imóveis e liberar o plano.
 *
 * A liberação de plano é feita pela Cloud Function `ativarPlano` (backend), com
 * `oficinaId` do cliente — o componente nunca grava plano direto no Firestore.
 * ============================================================================
 */
export default function FaixaContaGerenciada({
  conta = null,
  isEscuro = true,
  onVoltar = () => {},
  onAbrirAba = () => {},
  onLiberarPlano = () => {},
  salvando = false,
  feedback = '',
  erro = '',
}) {
  const planoAtual = String(getPlano(conta?.plano || 'gratis')?.key || 'gratis');
  const [planoEscolhido, setPlanoEscolhido] = useState(planoAtual);

  useEffect(() => {
    setPlanoEscolhido(planoAtual);
  }, [planoAtual, conta?.id]);

  const opcoesPlano = useMemo(
    () =>
      PLANOS_ATIVAVEIS.map((chave) => {
        const item = getPlano(chave);
        return { chave, nome: item?.nome || chave.toUpperCase() };
      }),
    [],
  );

  if (!conta?.id) return null;

  const atalhoCls = `inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition cursor-pointer ${
    isEscuro
      ? 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
      : 'border-amber-500/50 bg-amber-100 text-amber-900 hover:bg-amber-200'
  }`;

  return (
    <div
      className={`sticky top-14 z-20 border-b px-3 py-2 backdrop-blur-md sm:px-5 md:px-6 ${
        isEscuro
          ? 'border-amber-500/30 bg-amber-500/[0.07] text-amber-100'
          : 'border-amber-500/40 bg-amber-50 text-amber-950'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider">
          <Building2 size={13} aria-hidden="true" />
          Editando a conta de:
          <strong className="truncate max-w-[14rem]">{conta.nome}</strong>
        </span>
        <code
          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
            isEscuro ? 'bg-black/40 text-amber-300' : 'bg-amber-100 text-amber-900'
          }`}
        >
          {conta.id}
        </code>

        <button type="button" onClick={() => onAbrirAba('sofia')} className={atalhoCls}>
          <Settings2 size={12} aria-hidden="true" /> Pólen / Sofia
        </button>
        <button type="button" onClick={() => onAbrirAba('imoveis')} className={atalhoCls}>
          <Wallet size={12} aria-hidden="true" /> Imóveis
        </button>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor="plano-do-cliente">
            Plano a liberar para {conta.nome}
          </label>
          <select
            id="plano-do-cliente"
            value={planoEscolhido}
            onChange={(e) => setPlanoEscolhido(e.target.value)}
            className={`rounded-lg border px-2 py-1.5 text-[10px] font-black uppercase tracking-wider outline-none cursor-pointer ${
              isEscuro
                ? 'border-amber-500/40 bg-[#040810] text-amber-200'
                : 'border-amber-500/50 bg-white text-amber-900'
            }`}
          >
            {opcoesPlano.map((opcao) => (
              <option key={opcao.chave} value={opcao.chave}>
                {opcao.nome}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onLiberarPlano(planoEscolhido)}
            disabled={salvando}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-950 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60 cursor-pointer"
            title={`Liberar o plano selecionado para ${conta.nome} (pela Cloud Function ativarPlano)`}
          >
            {salvando ? <Loader2 size={12} className="animate-spin" /> : <CreditCard size={12} />}
            Liberar plano
          </button>

          <button
            type="button"
            onClick={onVoltar}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition cursor-pointer ${
              isEscuro
                ? 'border-slate-600 bg-slate-800/70 text-slate-200 hover:bg-slate-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
            title={`Sair da conta do cliente e voltar para ${CONTA_BASE_PLATAFORMA}`}
          >
            <Undo2 size={12} aria-hidden="true" /> Minha conta
          </button>
        </div>
      </div>

      {(feedback || erro) && (
        <p
          role="status"
          className={`mt-1.5 text-[11px] font-bold ${erro ? 'text-rose-400' : 'text-emerald-500'}`}
        >
          {erro || feedback}
        </p>
      )}
    </div>
  );
}
