/**
 * AcaoRapidaFab.jsx
 *
 * Botão flutuante "+" da rotina diária. Abre as três coisas que o corretor faz
 * todo dia sem perder a aba em que está: novo imóvel, novo lead e nova avaliação.
 *
 * Fica ancorado no canto inferior direito e é o ÚNICO botão flutuante do
 * painel: o hub das assistentes (Sofia • Zara • Tom) passou a abrir pelo ícone
 * "?" da topbar, para não haver dois botões lado a lado cobrindo o conteúdo.
 * Desaparece na aba da Secretária IA — lá o simulador da Pólen já ocupa a tela
 * inteira.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Building2, FileText, Plus, UserPlus } from 'lucide-react';

/** Ações declaradas uma única vez (rótulo + ícone) e usadas no menu. */
const ACOES_RAPIDAS = [
  { id: 'imovel', label: 'Novo imóvel', icone: Building2 },
  { id: 'lead', label: 'Novo lead', icone: UserPlus },
  { id: 'avaliacao', label: 'Nova avaliação', icone: FileText },
];

export default function AcaoRapidaFab({
  onNovoImovel = null,
  onNovoLead = null,
  onNovaAvaliacao = null,
  oculto = false,
  temaClaro = false,
}) {
  const [aberto, setAberto] = useState(false);
  const raizRef = useRef(null);

  useEffect(() => {
    if (!aberto) return undefined;
    const fecharFora = (e) => {
      if (raizRef.current && !raizRef.current.contains(e.target)) setAberto(false);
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
  }, [aberto]);

  const handlers = { imovel: onNovoImovel, lead: onNovoLead, avaliacao: onNovaAvaliacao };
  // Só entra no menu a ação que tem para onde ir (evita botão morto na tela).
  const acoes = ACOES_RAPIDAS.filter((a) => typeof handlers[a.id] === 'function');

  if (oculto || acoes.length === 0) return null;

  const disparar = (id) => {
    setAberto(false);
    handlers[id]?.();
  };

  return (
    <div
      ref={raizRef}
      className="fixed bottom-20 right-4 z-[85] flex flex-col items-end gap-2 md:bottom-6 md:right-6"
    >
      {aberto && (
        <div className="flex flex-col items-end gap-2 pb-1">
          {acoes.map((acao) => {
            const Icone = acao.icone;
            return (
              <button
                key={acao.id}
                type="button"
                onClick={() => disparar(acao.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-black uppercase tracking-wider shadow-xl backdrop-blur transition cursor-pointer ${
                  temaClaro
                    ? 'border-slate-200 bg-white/95 text-slate-800 hover:border-emerald-500/60 hover:text-emerald-700'
                    : 'border-slate-700/80 bg-[#0b1220]/95 text-slate-200 hover:border-emerald-500/60 hover:text-emerald-300'
                }`}
              >
                <Icone size={13} />
                <span>{acao.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-label={aberto ? 'Fechar ações rápidas' : 'Abrir ações rápidas: novo imóvel, novo lead, nova avaliação'}
        title="Ações rápidas"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 active:scale-95 cursor-pointer"
      >
        <Plus size={22} className={`transition-transform duration-200 ${aberto ? 'rotate-45' : ''}`} />
      </button>
    </div>
  );
}
