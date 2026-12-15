import React from 'react';
import { Bot, Flame, Brain, Lock } from 'lucide-react';
import { LISTA_ZARA_AGENTES } from '../../config/zaraAgentsConfig.js';

/**
 * TimeIAAbas — as TRÊS abas grandes do "Time IA" (Pólen · Zara · Tom).
 *
 * Regra visual (D-23.40): o card mostra na PRIMEIRA linha apenas o título curto
 * (`IA Pólen`, `IA Zara`, `IA Tom`) ao lado de `Abrir →`; a função mora na
 * etiqueta (badge) logo abaixo e a descrição vem em seguida, sem `truncate` e
 * sem `line-clamp` — nenhuma palavra é cortada com reticências.
 *
 * As rotas continuam as de sempre (`sofia_whatsapp`, `agentes_ia`, `brain`);
 * este componente só troca de aba no `AdminNovo`, sem montar duas telas.
 */

/** Título curto + etiqueta de função + descrição comercial de cada IA. */
const ABAS_TIME_IA = [
  {
    id: 'sofia_whatsapp',
    titulo: 'IA Pólen',
    badge: 'Secretária 24h',
    plano: 'Pólen',
    descricao:
      'Responde compradores 24h no WhatsApp, faz a triagem inicial (renda e interesse) e passa o resumo para você assumir.',
    icone: Bot,
    acento: 'emerald',
  },
  {
    id: 'agentes_ia',
    titulo: 'IA Zara',
    badge: '5 especialistas',
    plano: 'PRO',
    descricao:
      'Aciona especialistas de captação, jurídico, VGV, pós-venda e criativos sobre os dados da sua imobiliária.',
    icone: Flame,
    acento: 'amber',
  },
  {
    id: 'brain',
    titulo: 'IA Tom',
    badge: 'Consultor Comercial',
    plano: 'PLUS',
    descricao:
      'Analisa o histórico e os números da sua imobiliária para responder dúvidas e sugerir ajustes nas suas campanhas e vendas.',
    icone: Brain,
    acento: 'sky',
  },
];

const ACENTOS = {
  emerald: {
    iconeClaro: 'border-emerald-300 bg-emerald-50 text-emerald-700',
    iconeEscuro: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    badgeClaro: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    badgeEscuro: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    ativoClaro: 'border-emerald-500 shadow-sm ring-2 ring-emerald-400',
    ativoEscuro: 'border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.28)] ring-2 ring-emerald-500/40',
  },
  amber: {
    iconeClaro: 'border-amber-300 bg-amber-50 text-amber-700',
    iconeEscuro: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    badgeClaro: 'border-amber-300 bg-amber-50 text-amber-800',
    badgeEscuro: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    ativoClaro: 'border-amber-500 shadow-sm ring-2 ring-amber-400',
    ativoEscuro: 'border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.25)] ring-2 ring-amber-500/40',
  },
  sky: {
    iconeClaro: 'border-sky-300 bg-sky-50 text-sky-700',
    iconeEscuro: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    badgeClaro: 'border-sky-300 bg-sky-50 text-sky-800',
    badgeEscuro: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    ativoClaro: 'border-sky-500 shadow-sm ring-2 ring-sky-400',
    ativoEscuro: 'border-sky-400 shadow-[0_0_20px_rgba(2,132,199,0.28)] ring-2 ring-sky-500/40',
  },
};

export default function TimeIAAbas({
  abaAtiva = 'sofia_whatsapp',
  temaClaro = false,
  nomePolen = 'Pólen',
  modoLite = false,
  agentes = [],
  agentesSetoriais = LISTA_ZARA_AGENTES,
  bloqueios = {},
  onSelecionar = () => {},
  onBloqueado = null,
  onSelecionarAgente = () => {},
}) {
  const tituloPolen = `IA ${String(nomePolen || 'Pólen').trim() || 'Pólen'}`;

  return (
    <section aria-label="Time IA" className="mb-4" data-testid="time-ia-abas">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p
          className={`text-[10px] font-black uppercase tracking-[0.18em] ${
            temaClaro ? 'text-emerald-700' : 'text-emerald-400'
          }`}
        >
          Time IA
        </p>
        <p className={`text-[10px] font-semibold ${temaClaro ? 'text-slate-500' : 'text-slate-400'}`}>
          Três assistentes e cinco especialidades, um só lugar
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {ABAS_TIME_IA.map((aba) => {
          const ativo = abaAtiva === aba.id;
          const bloqueado = Boolean(bloqueios[aba.id]);
          const acento = ACENTOS[aba.acento] || ACENTOS.emerald;
          const Icone = aba.icone;
          const titulo = aba.id === 'sofia_whatsapp' ? tituloPolen : aba.titulo;

          return (
            <button
              key={aba.id}
              type="button"
              data-tour={`time-ia-${aba.id}`}
              aria-pressed={ativo}
              aria-label={`${titulo} — ${aba.badge}`}
              onClick={() => {
                if (bloqueado && typeof onBloqueado === 'function') {
                  onBloqueado(aba);
                  return;
                }
                onSelecionar(aba.id);
              }}
              className={`group w-full rounded-2xl border p-3 text-left transition-all hover:-translate-y-0.5 cursor-pointer ${
                ativo
                  ? temaClaro
                    ? `${acento.ativoClaro} bg-white text-slate-900`
                    : `${acento.ativoEscuro} bg-[#0a1118] text-white`
                  : temaClaro
                    ? 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                    : 'border-slate-800 bg-[#060a10] text-slate-200 hover:border-slate-700'
              }`}
            >
              {/* Linha 1: título CURTO + ação. Sem truncate: o texto é curto de propósito. */}
              <span className="flex items-start justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                      temaClaro ? acento.iconeClaro : acento.iconeEscuro
                    }`}
                  >
                    <Icone size={15} aria-hidden="true" />
                  </span>
                  <span className="text-[13px] font-black leading-tight tracking-tight">{titulo}</span>
                </span>

                {bloqueado ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-amber-500">
                    <Lock size={9} aria-hidden="true" /> Upgrade
                  </span>
                ) : (
                  <span
                    className={`shrink-0 text-[10px] font-black uppercase tracking-wide ${
                      ativo
                        ? temaClaro
                          ? 'text-emerald-700'
                          : 'text-emerald-400'
                        : temaClaro
                          ? 'text-slate-500 group-hover:text-emerald-700'
                          : 'text-slate-400 group-hover:text-emerald-400'
                    }`}
                  >
                    Abrir →
                  </span>
                )}
              </span>

              {/* Linha 2: a função mora na etiqueta, não no título. */}
              <span
                className={`mt-2 inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${
                  temaClaro ? acento.badgeClaro : acento.badgeEscuro
                }`}
              >
                {aba.badge}
              </span>

              {/* Linha 3: descrição completa, sem clamp/ellipsis. */}
              <span
                className={`mt-1.5 block text-[11px] leading-relaxed ${
                  temaClaro ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {aba.descricao}
              </span>
              <span
                data-testid={`time-ia-plano-${aba.id}`}
                className={`mt-2 block text-[9px] font-black uppercase tracking-wide ${
                  temaClaro ? 'text-slate-500' : 'text-slate-500'
                }`}
              >
                Plano: {aba.plano}
              </span>
            </button>
          );
        })}
      </div>

      {modoLite && (
        <p
          data-testid="time-ia-modo-lite"
          className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[10px] text-emerald-200"
        >
          Modo Lite ativo — o seletor do Time IA continua disponível; recursos seguem sujeitos ao plano.
        </p>
      )}

      <div className="space-y-2" aria-label="Especialidades da Zara">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
            Agentes setoriais da Zara
          </p>
          {Array.isArray(agentes) && agentes.length > 0 && (
            <span className="text-[9px] text-slate-500">{agentes.length} agentes operacionais</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {agentesSetoriais.map((agente) => (
            <button
              key={agente.id}
              type="button"
              onClick={onSelecionarAgente}
              aria-label={`Abrir Zara · ${agente.nome}`}
              className="rounded-full border border-emerald-500/25 bg-[#060a10] px-3 py-1.5 text-[10px] font-bold text-emerald-200 transition hover:border-emerald-400/60 hover:bg-emerald-500/10"
            >
              {agente.curto}
              <span className="ml-1.5 text-[8px] uppercase text-slate-500">{agente.plano}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
