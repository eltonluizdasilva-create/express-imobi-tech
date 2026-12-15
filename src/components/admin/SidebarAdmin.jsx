import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Lock,
  X,
  LayoutDashboard,
  Building2,
  Users,
  CircleDollarSign,
  Briefcase,
  Award,
  Settings,
  Sliders,
  Scale,
  Target,
  Landmark,
  Rocket,
  KeyRound,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import { DOR_SOLUCAO } from '../../lib/copyAbas';
import { AVISO_ABA_GESTAO } from '../../lib/permissoes-menu';

/**
 * SimboloPrismaE — marca vetorial da Express Imobi Tech.
 */
export function SimboloPrismaE({ tamanho = 'md', className = '', temaClaro = false }) {
  const caixa =
    tamanho === 'sm'
      ? 'h-8 w-8 rounded-[11px] p-[7px]'
      : tamanho === 'lg'
        ? 'h-11 w-11 rounded-[14px] p-[9px]'
        : 'h-9 w-9 rounded-xl p-2 md:h-10 md:w-10 md:rounded-[13px]';

  return (
    <div
      className={`group relative flex shrink-0 items-center justify-center overflow-hidden ring-1 transition-all duration-300 ${caixa} ${
        temaClaro
          ? 'ring-black/10 shadow-[0_6px_18px_-10px_rgba(13,148,136,0.7)]'
          : 'ring-white/20 shadow-[0_10px_28px_-12px_rgba(16,185,129,0.95)]'
      } ${className}`}
      style={{
        background: 'linear-gradient(142deg, #34D399 0%, #10B981 40%, #0D9488 70%, #0284C7 100%)',
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'radial-gradient(120% 90% at 20% 0%, rgba(255,255,255,0.55), rgba(255,255,255,0) 62%)',
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-6 top-0 h-full w-14 rotate-[18deg] bg-white/15 blur-[6px] transition-transform duration-500 group-hover:translate-x-6"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/25"
      />

      <svg
        viewBox="0 0 32 32"
        className="relative h-full w-full transition-transform duration-300 group-hover:scale-105"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Express Imobi Tech"
      >
        <path
          d="M9.3 7H22.7l-1.5 4.1h-7.4v3.1h6l-1.5 4.1h-4.5v3.1h7.4L22.7 25H9.3V7Z"
          fill="#FFFFFF"
        />
        <path
          d="M25.9 4.6c.28 1.72.84 2.28 2.56 2.56-1.72.28-2.28.84-2.56 2.56-.28-1.72-.84-2.28-2.56-2.56 1.72-.28 2.28-.84 2.56-2.56Z"
          fill="#FFFFFF"
          fillOpacity="0.85"
        />
      </svg>
    </div>
  );
}

function TechIconBadge({ icon: Icon, color = 'emerald', temaClaro = false, size = 18, className = '' }) {
  if (!Icon) return null;

  const colorMap = {
    emerald: temaClaro
      ? 'bg-emerald-50 text-emerald-600 border-emerald-200/90 shadow-xs'
      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    sky: temaClaro
      ? 'bg-sky-50 text-sky-600 border-sky-200/90 shadow-xs'
      : 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    purple: temaClaro
      ? 'bg-purple-50 text-purple-600 border-purple-200/90 shadow-xs'
      : 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    amber: temaClaro
      ? 'bg-amber-50 text-amber-600 border-amber-200/90 shadow-xs'
      : 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    teal: temaClaro
      ? 'bg-teal-50 text-teal-600 border-teal-200/90 shadow-xs'
      : 'bg-teal-500/15 text-teal-400 border-teal-500/30',
    slate: temaClaro
      ? 'bg-slate-100 text-slate-700 border-slate-200/90'
      : 'bg-slate-800/80 text-slate-300 border-slate-700/80',
  };

  const badgeStyle = colorMap[color] || colorMap.slate;

  return (
    <div
      className={`flex items-center justify-center rounded-xl border p-2 transition-transform duration-200 group-hover:scale-105 shrink-0 ${badgeStyle} ${className}`}
    >
      <Icon size={size} strokeWidth={2.2} />
    </div>
  );
}

function SpotlightCard({
  children,
  className = '',
  corGlow = 'rgba(16, 185, 129, 0.22)',
  corBordaHover = 'hover:border-emerald-500/50',
  onClick,
  title,
  dataTour,
}) {
  const [pos, setPos] = useState({ x: 0, y: 0, active: false });

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setPos((prev) => ({ ...prev, active: false }));
  };

  return (
    <div
      data-tour={dataTour}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      title={title}
      className={`relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 cursor-pointer ${corBordaHover} ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: pos.active ? 1 : 0,
          background: `radial-gradient(160px circle at ${pos.x}px ${pos.y}px, ${corGlow}, transparent 75%)`,
        }}
      />
      <div className="relative z-10 w-full h-full">
        {children}
      </div>
    </div>
  );
}

export default function SidebarAdmin({
  abaAtiva,
  setAbaAtiva,
  nivelVisao = 'gratis',
  ehAdminTotal = false,
  ehMasterReal = false,
  acessoProLiberado = false,
  acessoPlusLiberado = false,
  brainLiberado = false,
  bloqueioProAtivo = true,
  bloqueioPlusAtivo = true,
  totalImoveisCadastrados = 0,
  ehMasterPlataforma = false,
  filtrarPorPapel = (x) => x,
  sidebarRecuada = true,
  onToggleRecuada = () => {},
  sidebarAbertaMobile = false,
  setSidebarAbertaMobile = () => {},
  onUpgrade = () => {},
  temaClaro = false,
  ehGestor = false,
  modoLite = true,
  perfilAtuacao = null,
  nomeAssistente = 'Pólen',
  alertasHandoffCount = 0,
}) {
  const ehGestorEfetivo = Boolean(
    ehGestor ||
    ehAdminTotal ||
    ehMasterPlataforma ||
    (typeof filtrarPorPapel === 'function' && filtrarPorPapel([{ id: 'notafiscal' }]).length > 0)
  );

  const ehAutonomo = perfilAtuacao === 'autonomo';
  const mostrarEquipe = !ehAutonomo;
  const nomeSecretariaCurto = String(nomeAssistente || 'Pólen').trim() || 'Pólen';

  // Grupo selecionado para o Painel Central no Modo Completo (`Gestão`)
  const [grupoCentralAtivo, setGrupoCentralAtivo] = useState(null);
  // Popover do ícone de Engrenagem no rodapé
  const [menuEngrenagemAberto, setMenuEngrenagemAberto] = useState(false);
  const engrenagemRef = useRef(null);

  const fecharSidebarMobile = useCallback(() => {
    if (typeof setSidebarAbertaMobile === 'function') setSidebarAbertaMobile(false);
  }, [setSidebarAbertaMobile]);

  useEffect(() => {
    if (!menuEngrenagemAberto) return undefined;
    const fecharFora = (e) => {
      if (engrenagemRef.current && !engrenagemRef.current.contains(e.target)) {
        setMenuEngrenagemAberto(false);
      }
    };
    const fecharEsc = (e) => {
      if (e.key === 'Escape') setMenuEngrenagemAberto(false);
    };
    document.addEventListener('mousedown', fecharFora);
    window.addEventListener('keydown', fecharEsc);
    return () => {
      document.removeEventListener('mousedown', fecharFora);
      window.removeEventListener('keydown', fecharEsc);
    };
  }, [menuEngrenagemAberto]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setGrupoCentralAtivo(null);
    };
    if (grupoCentralAtivo) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
    return undefined;
  }, [grupoCentralAtivo]);

  useEffect(() => {
    if (!sidebarAbertaMobile) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') fecharSidebarMobile();
    };
    window.addEventListener('keydown', handleKeyDown);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = overflowAnterior;
    };
  }, [sidebarAbertaMobile, fecharSidebarMobile]);

  // ─── ROTINA DIÁRIA: 3 ABAS CURTAS + O BLOCO DESTACADO DO TIME IA ──────────
  // Ordem oficial (D-23.40): Início → Imóveis → Clientes → Time IA.
  // Rótulos com no máximo 8 letras: na barra recuada (w-20) e no rodapé do
  // celular nenhuma palavra é cortada. Os atalhos (`atalhos`) são sub-abas
  // visíveis — a Avaliação de Imóvel mora dentro de Imóveis porque faz parte da
  // captação inicial, e Visitas/Propostas/Importar moram dentro de Clientes.
  const ABAS_ROTINA = [
    {
      id: 'dashboard_imobi',
      rotasEquivalentes: ['dashboard_imobi'],
      icone: LayoutDashboard,
      corKey: 'emerald',
      label: 'Início',
      labelMobile: 'Início',
      subtitulo: alertasHandoffCount > 0
        ? `${alertasHandoffCount} conversa(s) para o corretor assumir`
        : 'Visão Geral & Passos',
      badge: alertasHandoffCount > 0 ? `${alertasHandoffCount}` : null,
      badgeCor: 'bg-emerald-500 text-slate-950 border-emerald-400',
    },
    {
      id: 'captacao_imobi',
      rotasEquivalentes: ['captacao_imobi', 'avaliacao_imovel'],
      icone: Building2,
      corKey: 'emerald',
      label: 'Imóveis',
      labelMobile: 'Imóveis',
      subtitulo: !acessoProLiberado && !ehAdminTotal
        ? `Carteira (${Math.min(totalImoveisCadastrados, 5)}/5 grátis)`
        : 'Captação & Vitrine',
      badge: totalImoveisCadastrados > 0 ? String(totalImoveisCadastrados) : null,
      badgeCor: temaClaro
        ? 'bg-slate-100 text-slate-700 border-slate-300'
        : 'bg-slate-800 text-slate-300 border-slate-700',
      atalhos: [
        { id: 'avaliacao_imovel', label: 'Avaliação', titulo: 'Avaliação de Imóvel (dentro da captação)' },
      ],
    },
    {
      id: 'funil_leads',
      rotasEquivalentes: ['funil_leads', 'visitas_imobi', 'historico', 'migracao'],
      icone: Users,
      corKey: 'emerald',
      label: 'Clientes',
      labelMobile: 'Clientes',
      subtitulo: 'CRM, Visitas & Propostas',
      badge: null,
      atalhos: [
        { id: 'visitas_imobi', label: 'Visitas', titulo: 'Agenda de Visitas' },
        { id: 'historico', label: 'Propostas', titulo: 'Propostas & Negócios' },
        { id: 'migracao', label: 'Importar', titulo: 'Importar Contatos (Migração de CRM)' },
      ],
    },
    {
      // Bloco destacado: abre a Pólen por padrão e mantém as 3 abas grandes no
      // topo da tela (Pólen · Zara · Tom). `abaAoAbrir` garante que o clique caia
      // numa rota que existe de verdade — `time_ia` é só o rótulo do bloco.
      id: 'time_ia',
      abaAoAbrir: 'sofia_whatsapp',
      rotasEquivalentes: ['time_ia', 'sofia_whatsapp', 'whatsapp_hub', 'secretaria', 'agentes_ia', 'brain'],
      icone: Sparkles,
      corKey: 'emerald',
      label: 'Time IA',
      labelMobile: 'Time IA',
      subtitulo: `${nomeSecretariaCurto} · Zara · Tom`,
      // O Tom (`brain`) tem regra própria: quem contratou a IA Tom entra mesmo
      // sem PLUS (D-23.27). O aviso no tooltip evita cobrar de novo quem já tem.
      titulo: brainLiberado
        ? `${nomeSecretariaCurto} · Zara · Tom`
        : `${nomeSecretariaCurto} · Zara · Tom (Tom no PLUS)`,
      badge: '3 IAs',
      badgeCor: temaClaro
        ? 'bg-emerald-500 text-white border-emerald-600'
        : 'bg-emerald-500 text-slate-950 border-emerald-400',
      destaque: true,
    },
  ];

  // Rota efetiva de cada aba: o bloco `time_ia` é um rótulo, não uma aba real.
  const destinoAba = (aba) => aba.abaAoAbrir || aba.id;
  const rolarParaTopo = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  const abrirAbaRotina = (aba) => {
    setAbaAtiva(destinoAba(aba));
    if (aba.destaque) rolarParaTopo();
    setGrupoCentralAtivo(null);
    setMenuEngrenagemAberto(false);
  };

  // Itens do Rodapé (Ícone de Engrenagem)
  const ITENS_ENGRENAGEM = filtrarPorPapel([
    {
      id: 'config',
      icone: Sliders,
      label: 'Configurações',
      descricao: 'Marca, CRECI, contatos e dados institucionais',
    },
    ...(mostrarEquipe
      ? [
          {
            id: 'equipe',
            icone: Briefcase,
            label: 'Corretores & Equipe',
            descricao: 'Convidar corretores, acessos e metas',
          },
        ]
      : []),
    {
      id: 'meuplano',
      icone: Award,
      label: 'Meu Plano',
      descricao: ehMasterReal && ehAdminTotal
        ? 'Admin Total'
        : `Plano ${nivelVisao === 'master' ? 'PLUS' : nivelVisao.toUpperCase()}`,
    },
  ]);

  // ─── MODO COMPLETO: UM ÚNICO GRUPO (`Gestão`) ─────────────────────────────
  // Substitui os antigos "Ferramentas de Fechamento" e "Avançado": dois nomes
  // longos que cortavam na barra recuada (FECHAMENTO aparecia como "ECHAMENT").
  // As três IAs saíram daqui — elas vivem no bloco destacado `Time IA` da rotina.
  // Standby ocultos da vitrine (rotas preservadas em AdminNovo.jsx):
  // radar_captacao, tarefa (Vistoria), reunioes-atas, guia_campo_bonus (Arena).
  const SECOES_MODO_COMPLETO = [
    {
      key: 'gestao',
      corKey: 'teal',
      iconePilar: Rocket,
      rotuloCurto: 'Gestão',
      titulo: 'Gestão do Negócio',
      tituloComPreco: 'Gestão · Completo',
      corPilar: '#10b981',
      corGlow: 'rgba(16, 185, 129, 0.22)',
      corHaloShadow: 'hover:shadow-[0_0_20px_rgba(16,185,129,0.2)]',
      corBordaHover: 'hover:border-emerald-500/50',
      corBadge: temaClaro
        ? 'text-emerald-700 bg-emerald-50 border-emerald-300'
        : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
      corAtivoBotao: temaClaro
        ? 'border-emerald-500 bg-emerald-50/90 text-emerald-900 shadow-sm'
        : 'border-emerald-500 bg-emerald-500/20 text-emerald-300',
      corInativoBotao: temaClaro
        ? 'border-slate-200/90 bg-slate-50/60 text-slate-700 hover:border-slate-300 hover:bg-white'
        : 'border-slate-800/90 bg-[#060a10] text-slate-300 hover:border-emerald-500/40 hover:bg-[#0c141a]',
      descricaoGrupo: 'Simulador financeiro/crédito, jurídico, comissões, tráfego e pós-venda.',
      mostrarPreco: false,
      incluso: acessoPlusLiberado || ehAdminTotal,
      itens: [
        {
          id: 'credito',
          rotasEquivalentes: ['credito', 'contador'],
          icone: Landmark,
          label: 'Simulador Financeiro & Crédito',
          descricao: 'Financiamento habitacional unificado aos simuladores de custos e ITBI.',
          bloqueado: bloqueioPlusAtivo && !ehAdminTotal,
        },
        {
          id: 'juridico_imobi',
          rotasEquivalentes: ['juridico_imobi'],
          icone: Scale,
          label: 'Assistente Legal',
          descricao: 'Minutas de compra e venda, distrato e conferência documental.',
          bloqueado: bloqueioPlusAtivo && !ehAdminTotal,
        },
        {
          id: 'financeiro',
          rotasEquivalentes: ['financeiro', 'notafiscal'],
          icone: CircleDollarSign,
          label: 'Financeiro & Comissões',
          descricao: 'Previsão de VGV, caixa, repasses, esteira de cartório e notas.',
          badge: !ehGestorEfetivo ? 'Gestão' : undefined,
          badgeCor: !ehGestorEfetivo ? 'bg-amber-500/10 text-amber-500 border-amber-500/30' : undefined,
          bloqueado: !ehGestorEfetivo,
          bloqueadoGestao: !ehGestorEfetivo,
          avisoGestao: AVISO_ABA_GESTAO,
        },
        {
          id: 'marketing',
          rotasEquivalentes: ['marketing'],
          icone: Target,
          label: 'Meta Ads & Criativos',
          descricao: 'Geração rápida de anúncios, copys e segmentação para redes sociais.',
          bloqueado: bloqueioProAtivo && !ehAdminTotal,
        },
        {
          id: 'pos_venda',
          rotasEquivalentes: ['pos_venda'],
          icone: KeyRound,
          label: 'Pós-Venda & Carteira',
          descricao: 'Entrega de chaves, marcos pós-fechamento e geração de indicações.',
          bloqueado: bloqueioPlusAtivo && !ehAdminTotal,
        },
      ],
    },
  ];

  const secoesVisiveis = modoLite ? [] : SECOES_MODO_COMPLETO;
  const secaoModalCentral = SECOES_MODO_COMPLETO.find((s) => s.key === grupoCentralAtivo) || null;

  const handleItemClick = (item) => {
    fecharSidebarMobile();
    setMenuEngrenagemAberto(false);
    if (item.bloqueadoGestao) {
      alert(item.avisoGestao || 'Área de gestão: pergunte ao dono da conta.');
      return;
    }
    if (item.bloqueado) {
      if (typeof onUpgrade === 'function') {
        onUpgrade(item);
      } else {
        setAbaAtiva('meuplano');
      }
      setGrupoCentralAtivo(null);
      return;
    }

    setAbaAtiva(item.id);
    setGrupoCentralAtivo(null);
  };

  // Atalho = sub-aba VISÍVEL dentro de uma aba da rotina (ex.: Avaliação de
  // Imóvel dentro de Imóveis, porque a avaliação nasce na captação inicial).
  // Usa a mesma regra de cadeado do módulo de origem.
  const atalhoBloqueado = (atalho) => {
    if (atalho.id === 'avaliacao_imovel') return bloqueioPlusAtivo && !ehAdminTotal;
    return false;
  };

  const handleAtalhoClick = (e, atalho) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (atalhoBloqueado(atalho)) {
      if (typeof onUpgrade === 'function') onUpgrade(atalho);
      return;
    }
    fecharSidebarMobile();
    setMenuEngrenagemAberto(false);
    setGrupoCentralAtivo(null);
    setAbaAtiva(atalho.id);
  };

  const abaEngrenagemAtiva = ['config', 'equipe', 'meuplano'].includes(abaAtiva);
  const rotuloPlanoVisivel =
    ehMasterReal && ehAdminTotal
      ? 'Admin Total'
      : nivelVisao === 'master'
        ? 'PLUS'
        : nivelVisao.toUpperCase();

  return (
    <>
      {/* ─── 1. SIDEBAR LATERAL (DESKTOP: md:flex) ───────────────────────────── */}
      <aside
        style={{ backgroundColor: temaClaro ? '#ffffff' : '#020408' }}
        className={`hidden md:flex fixed top-0 bottom-0 left-0 z-40 flex-col border-r transition-all duration-300 ease-in-out ${
          temaClaro
            ? 'border-slate-200/90 bg-white/95 text-slate-800 shadow-sm backdrop-blur-md'
            : 'border-slate-800/80 bg-[#020408] text-white'
        } ${sidebarRecuada ? 'w-20' : 'w-64'}`}
      >
        <button
          type="button"
          onClick={onToggleRecuada}
          className={`absolute -right-3.5 top-12 z-50 flex h-7 w-7 items-center justify-center rounded-full border transition shadow-lg cursor-pointer text-xs font-black ${
            temaClaro
              ? 'border-slate-200 bg-white text-slate-600 hover:text-emerald-600 hover:border-emerald-500 hover:bg-slate-50'
              : 'border-slate-700 bg-[#0a0d14] text-slate-300 hover:text-emerald-400 hover:border-emerald-500 hover:bg-slate-800'
          }`}
          title={sidebarRecuada ? 'Expandir barra lateral (»)' : 'Recuar barra lateral («)'}
          aria-label={sidebarRecuada ? 'Expandir barra lateral' : 'Recuar barra lateral'}
        >
          {sidebarRecuada ? '»' : '«'}
        </button>

        {/* TOPO: MARCA */}
        <div
          className={`flex items-center justify-between px-3 py-3.5 border-b ${
            temaClaro ? 'border-slate-200/90 bg-slate-50/80' : 'border-slate-800/80 bg-[#04070c]'
          }`}
        >
          {sidebarRecuada ? (
            <div className="w-full flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAbaAtiva('dashboard_imobi');
                  setGrupoCentralAtivo(null);
                }}
                className="cursor-pointer"
                title="Express Imobi Tech — Ir para Visão Geral"
              >
                <SimboloPrismaE tamanho="md" temaClaro={temaClaro} />
              </button>
            </div>
          ) : (
            <div className="w-full flex items-center justify-between gap-2 min-w-0">
              <div
                className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                onClick={() => setAbaAtiva('dashboard_imobi')}
                title="Express Imobi Tech — Ir para Visão Geral"
              >
                <SimboloPrismaE tamanho="sm" temaClaro={temaClaro} />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1 leading-none">
                    <span className={`text-xs font-black tracking-wider ${temaClaro ? 'text-slate-900' : 'text-white'}`}>
                      EXPRESS
                    </span>
                    <span className="text-xs font-bold text-emerald-500">Imobi</span>
                    <span className={`text-xs font-light ${temaClaro ? 'text-slate-500' : 'text-slate-300'}`}>
                      Tech
                    </span>
                  </div>
                  <span
                    className={`text-[9px] font-bold tracking-widest uppercase mt-0.5 truncate ${
                      temaClaro ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {ehAutonomo ? 'Corretor Autônomo' : 'Painel Executivo'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleRecuada}
                className={`h-7 w-7 rounded-lg border flex items-center justify-center transition cursor-pointer text-xs font-black shrink-0 ${
                  temaClaro
                    ? 'border-slate-200 bg-white text-slate-500 hover:text-emerald-600 hover:border-emerald-400'
                    : 'border-slate-800 bg-[#060a10] text-slate-400 hover:text-emerald-400'
                }`}
                title="Recuar barra lateral («)"
                aria-label="Recuar barra lateral"
              >
                «
              </button>
            </div>
          )}
        </div>

        {/* ─── CORPO DA SIDEBAR: 4 ABAS DA ROTINA DIÁRIA (+ GRUPOS NO COMPLETO) ─── */}
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-2 scrollbar-none flex flex-col justify-start">
          <span
            className={`text-[9px] font-black uppercase tracking-widest px-1.5 ${
              temaClaro ? 'text-slate-500' : 'text-slate-400'
            } ${sidebarRecuada ? 'text-center block' : 'block'}`}
          >
            {sidebarRecuada ? 'Rotina' : 'Rotina Diária'}
          </span>

          {ABAS_ROTINA.map((aba) => {
            const ativo = aba.rotasEquivalentes.includes(abaAtiva);
            const IconAba = aba.icone;

            return (
              <SpotlightCard
                key={aba.id}
                dataTour={`tab-${aba.id}`}
                onClick={() => abrirAbaRotina(aba)}
                corGlow="rgba(16, 185, 129, 0.2)"
                corBordaHover="hover:border-emerald-500/50"
                className={`rounded-2xl border transition-all ${aba.destaque ? 'mt-2.5' : ''} ${
                  aba.destaque
                    ? ativo
                      ? temaClaro
                        ? 'border-emerald-600 bg-emerald-100 text-emerald-950 shadow-sm ring-1 ring-emerald-500/40'
                        : 'border-emerald-400 bg-emerald-500/25 text-white shadow-[0_0_20px_rgba(16,185,129,0.32)]'
                      : temaClaro
                        ? 'border-emerald-300/80 bg-white text-slate-800 shadow-xs hover:border-emerald-500/70 hover:bg-emerald-50/40'
                        : 'border-emerald-500/30 bg-[#060a10] text-slate-200 hover:border-emerald-500/60 hover:bg-[#0b121b]'
                    : ativo
                      ? temaClaro
                        ? 'border-emerald-500 bg-emerald-50/95 text-emerald-900 shadow-sm ring-1 ring-emerald-400/30'
                        : 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                      : temaClaro
                        ? 'border-slate-200/90 bg-slate-50/70 text-slate-700 hover:bg-white hover:border-slate-300 shadow-xs'
                        : 'border-slate-800/80 bg-[#050911] text-slate-300 hover:bg-[#0b121b]'
                }`}
                title={`${aba.label} — ${aba.titulo || aba.subtitulo}`}
              >
                <div
                  className={`flex items-center ${
                    sidebarRecuada
                      ? 'flex-col justify-center py-2.5 px-1 w-full'
                      : 'justify-between gap-2 px-3 py-2.5 w-full'
                  }`}
                >
                  <div className={`flex items-center ${sidebarRecuada ? 'flex-col' : 'gap-3'} min-w-0`}>
                    <TechIconBadge icon={IconAba} color="emerald" temaClaro={temaClaro} size={17} />
                    {sidebarRecuada ? (
                      <span
                        className={`mt-1 text-[9.5px] font-extrabold tracking-tight truncate max-w-[66px] ${
                          ativo ? 'text-[#10b981]' : temaClaro ? 'text-slate-700' : 'text-slate-300'
                        }`}
                      >
                        {aba.labelMobile}
                      </span>
                    ) : (
                      <div className="flex flex-col min-w-0">
                        <span className={`text-xs font-black truncate ${temaClaro ? 'text-slate-900' : 'text-white'}`}>
                          {aba.label}
                        </span>
                        <span className={`text-[10px] truncate ${temaClaro ? 'text-slate-500' : 'text-slate-400'}`}>
                          {aba.subtitulo}
                        </span>
                      </div>
                    )}
                  </div>

                  {!sidebarRecuada && aba.badge && (
                    <span className={`shrink-0 text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full border ${aba.badgeCor}`}>
                      {aba.badge}
                    </span>
                  )}

                  {sidebarRecuada && (ativo || (aba.badge && !aba.destaque)) && (
                    <span
                      className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#10b981] ring-2 ring-white dark:ring-[#020408]"
                    />
                  )}
                </div>
                {!sidebarRecuada && Array.isArray(aba.atalhos) && aba.atalhos.length > 0 && (
                  <div className="flex flex-wrap gap-1 px-3 pb-2.5">
                    {aba.atalhos.map((atalho) => {
                      const atalhoAtivo = (atalho.rotasEquivalentes || [atalho.id]).includes(abaAtiva);
                      const travado = atalhoBloqueado(atalho);
                      return (
                        <button
                          key={atalho.id}
                          type="button"
                          data-tour={`atalho-${atalho.id}`}
                          onClick={(e) => handleAtalhoClick(e, atalho)}
                          title={travado ? `${atalho.titulo} — disponível no PLUS` : atalho.titulo}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide transition-colors cursor-pointer ${
                            atalhoAtivo
                              ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                              : temaClaro
                                ? 'border-slate-300 bg-white text-slate-600 hover:border-emerald-500 hover:text-emerald-700'
                                : 'border-slate-700 bg-[#0b121b] text-slate-300 hover:border-emerald-500/60 hover:text-emerald-400'
                          }`}
                        >
                          {travado && <Lock size={8} aria-hidden="true" />}
                          {atalho.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </SpotlightCard>
            );
          })}

          {/* ─── GRUPOS SECUNDÁRIOS (APENAS NO MODO COMPLETO) ──────────────── */}
          {secoesVisiveis.length > 0 && (
            <div className="pt-3 mt-1 border-t border-slate-800/60 space-y-2">
              <span
                className={`text-[9px] font-black uppercase tracking-widest px-1.5 ${
                  temaClaro ? 'text-slate-500' : 'text-slate-400'
                } ${sidebarRecuada ? 'text-center block' : 'block'}`}
              >
                {sidebarRecuada ? 'Mais' : 'Modo Completo'}
              </span>

              {secoesVisiveis.map((secao) => {
                const grupoTemAbaAtiva = secao.itens.some((it) =>
                  (it.rotasEquivalentes || [it.id]).includes(abaAtiva),
                );
                const IconPilar = secao.iconePilar;

                return (
                  <SpotlightCard
                    key={secao.key}
                    onClick={() => setGrupoCentralAtivo(secao.key)}
                    corGlow={secao.corGlow}
                    corBordaHover={secao.corBordaHover}
                    className={`rounded-2xl border transition-all ${
                      grupoTemAbaAtiva ? secao.corAtivoBotao : secao.corInativoBotao
                    } ${secao.corHaloShadow}`}
                    title={`${secao.titulo} — Clique para escolher a ferramenta`}
                  >
                    <div
                      className={`flex items-center ${
                        sidebarRecuada
                          ? 'flex-col justify-center py-2 px-1 w-full'
                          : 'justify-between px-3 py-2.5 w-full'
                      }`}
                    >
                      <div className={`flex items-center ${sidebarRecuada ? 'flex-col' : 'gap-3'} min-w-0`}>
                        <TechIconBadge
                          icon={IconPilar}
                          color={secao.corKey}
                          temaClaro={temaClaro}
                          size={17}
                        />
                        <div className={`${sidebarRecuada ? 'text-center mt-1' : 'flex flex-col min-w-0'}`}>
                          <span
                            className="text-[10.5px] font-black uppercase tracking-wider truncate block"
                            style={{
                              color: grupoTemAbaAtiva
                                ? secao.corPilar
                                : temaClaro
                                  ? '#0f172a'
                                  : '#f1f5f9',
                            }}
                          >
                            {secao.rotuloCurto}
                          </span>
                          {!sidebarRecuada && (
                            <span className={`text-[10px] truncate block ${temaClaro ? 'text-slate-500' : 'text-slate-400'}`}>
                              {secao.itens.length} ferramentas
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </SpotlightCard>
                );
              })}
            </div>
          )}
        </div>

        {/* ─── RODAPÉ DA SIDEBAR: ÍCONE DE ENGRENAGEM (CONFIG, EQUIPE, PLANO) ─── */}
        <div
          ref={engrenagemRef}
          className={`relative p-2 border-t ${
            temaClaro ? 'border-slate-200/90 bg-slate-50/80' : 'border-slate-800/80 bg-[#04070c]'
          }`}
        >
          {menuEngrenagemAberto && (
            <div
              style={{ backgroundColor: temaClaro ? '#ffffff' : '#060b12' }}
              className={`absolute bottom-full mb-2 left-2 z-50 w-60 rounded-2xl border p-2 shadow-2xl space-y-1 animate-in fade-in ${
                temaClaro
                  ? 'border-slate-200 text-slate-800'
                  : 'border-slate-700/90 text-slate-100'
              }`}
            >
              <div className="px-2.5 py-1.5 border-b border-slate-800/60 flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#10b981]">
                  Ajustes & Conta
                </span>
                <button
                  type="button"
                  onClick={() => setMenuEngrenagemAberto(false)}
                  className="text-slate-400 hover:text-white text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>
              {ITENS_ENGRENAGEM.map((item) => {
                const IconItem = item.icone;
                const ativo = abaAtiva === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                      ativo
                        ? 'bg-emerald-500/15 border border-emerald-500/40 text-[#10b981]'
                        : temaClaro
                          ? 'hover:bg-slate-100 text-slate-700 border border-transparent'
                          : 'hover:bg-slate-800/80 text-slate-200 border border-transparent'
                    }`}
                  >
                    <IconItem size={15} className="text-[#10b981] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs font-bold truncate">{item.label}</span>
                      <span className="block text-[10px] text-slate-400 truncate">{item.descricao}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMenuEngrenagemAberto((v) => !v)}
            aria-expanded={menuEngrenagemAberto}
            aria-label="Abrir Configurações, Equipe e Meu Plano"
            title="Configurações, Equipe e Meu Plano"
            className={`w-full rounded-2xl border transition cursor-pointer ${
              abaEngrenagemAtiva || menuEngrenagemAberto
                ? 'border-emerald-500/60 bg-emerald-500/15 text-[#10b981]'
                : temaClaro
                  ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs'
                  : 'border-slate-800/80 bg-[#060a10] hover:bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <div className={`flex items-center ${sidebarRecuada ? 'justify-center h-11 w-full' : 'justify-between px-3 py-2.5 w-full'}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <TechIconBadge icon={Settings} color="slate" temaClaro={temaClaro} size={16} />
                {!sidebarRecuada && (
                  <div className="flex flex-col text-left min-w-0">
                    <span className={`text-xs font-black truncate ${temaClaro ? 'text-slate-900' : 'text-white'}`}>
                      Ajustes & Conta
                    </span>
                    <span className="text-[10px] text-slate-400 truncate">
                      {mostrarEquipe ? 'Config · Equipe · Plano' : 'Configurações · Meu Plano'}
                    </span>
                  </div>
                )}
              </div>
              {!sidebarRecuada && (
                <ChevronUp
                  size={14}
                  className={`transition-transform ${menuEngrenagemAberto ? 'rotate-180 text-[#10b981]' : 'text-slate-400'}`}
                />
              )}
            </div>
          </button>
        </div>
      </aside>

      {/* ─── 1.b DRAWER LATERAL MOBILE (ABERTO PELO HAMBÚRGUER ☰ OU ENGRENAGEM) ─── */}
      {sidebarAbertaMobile && (
        <div className="md:hidden fixed inset-0 z-[130] flex">
          <div
            role="presentation"
            onClick={fecharSidebarMobile}
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu de navegação, abas e planos"
            style={{ backgroundColor: temaClaro ? '#ffffff' : '#020408' }}
            className={`relative z-10 flex h-full w-[86%] max-w-xs flex-col border-r shadow-2xl ${
              temaClaro ? 'border-slate-200 text-slate-800' : 'border-slate-800 text-white'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-2 border-b px-3 py-3 ${
                temaClaro ? 'border-slate-200 bg-slate-50/80' : 'border-slate-800 bg-[#04070c]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <SimboloPrismaE tamanho="sm" temaClaro={temaClaro} />
                <div className="flex min-w-0 flex-col">
                  <div className="flex items-center gap-1 leading-none">
                    <span className={`text-xs font-black tracking-wider ${temaClaro ? 'text-slate-900' : 'text-white'}`}>
                      EXPRESS
                    </span>
                    <span className="text-xs font-bold text-emerald-500">Imobi</span>
                    <span className={`text-xs font-light ${temaClaro ? 'text-slate-500' : 'text-slate-300'}`}>
                      Tech
                    </span>
                  </div>
                  <span
                    className={`mt-0.5 text-[9px] font-bold uppercase tracking-widest ${
                      temaClaro ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    Painel Executivo
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={fecharSidebarMobile}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                  temaClaro
                    ? 'border-slate-200 bg-white text-slate-500 hover:border-emerald-400 hover:text-emerald-600'
                    : 'border-slate-800 bg-[#060a10] text-slate-400 hover:border-emerald-500/50 hover:text-emerald-400'
                }`}
                aria-label="Fechar menu"
                title="Fechar menu"
              >
                <X size={16} />
              </button>
            </div>

            <nav className="flex-1 space-y-3 overflow-y-auto px-2 py-3" aria-label="Abas e planos">
              <div className="space-y-1.5">
                <span className="px-1.5 text-[10px] font-black uppercase tracking-wider text-[#10b981]">
                  Rotina Diária
                </span>
                {ABAS_ROTINA.map((aba) => {
                  const IconeItem = aba.icone;
                  const ativo = aba.rotasEquivalentes.includes(abaAtiva);
                  return (
                    <div key={aba.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        abrirAbaRotina(aba);
                        fecharSidebarMobile();
                      }}
                      aria-current={ativo ? 'page' : undefined}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2.5 text-left transition cursor-pointer ${
                        ativo
                          ? temaClaro
                            ? 'border-emerald-500 bg-emerald-50/90 text-emerald-900'
                            : 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                          : aba.destaque
                            ? temaClaro
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                              : 'border-emerald-500/60 bg-emerald-900 text-white'
                            : temaClaro
                              ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              : 'border-slate-800 bg-[#060a10] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <IconeItem size={15} aria-hidden="true" className="shrink-0 text-[#10b981]" />
                        <span className="min-w-0 text-xs font-bold leading-tight">{aba.label}</span>
                      </span>
                      {aba.badge && (
                        <span className={`rounded border px-1.5 py-0.5 text-[8.5px] font-black uppercase ${aba.badgeCor}`}>
                          {aba.badge}
                        </span>
                      )}
                    </button>
                    {Array.isArray(aba.atalhos) && aba.atalhos.length > 0 && (
                      <div className="flex flex-wrap gap-1 pl-1">
                        {aba.atalhos.map((atalho) => {
                          const atalhoAtivo = abaAtiva === atalho.id;
                          const travado = atalhoBloqueado(atalho);
                          return (
                            <button
                              key={atalho.id}
                              type="button"
                              onClick={(e) => handleAtalhoClick(e, atalho)}
                              title={atalho.titulo}
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-wide transition cursor-pointer ${
                                atalhoAtivo
                                  ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                                  : temaClaro
                                    ? 'border-slate-300 bg-white text-slate-600'
                                    : 'border-slate-700 bg-[#0b121b] text-slate-300'
                              }`}
                            >
                              {travado && <Lock size={8} aria-hidden="true" />}
                              {atalho.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    </div>
                  );
                })}
              </div>

              {secoesVisiveis.map((secao) => {
                const IconePilar = secao.iconePilar;
                const rotuloPlano = secao.tituloComPreco || secao.titulo;
                const precoCurto = rotuloPlano.includes('·')
                  ? rotuloPlano.split('·').pop().trim()
                  : rotuloPlano;
                const precoBadge = precoCurto.startsWith('R$')
                  ? precoCurto
                  : secao.incluso
                    ? 'Incluso'
                    : precoCurto;

                return (
                  <section key={secao.key} className="space-y-1.5 pt-2 border-t border-slate-800/60" aria-label={`Grupo ${secao.titulo}`}>
                    <div className="flex items-center justify-between gap-2 px-1.5">
                      <span
                        className="flex min-w-0 items-center gap-1.5 text-[10px] font-black uppercase tracking-wider"
                        style={{ color: secao.corPilar }}
                      >
                        <IconePilar size={13} aria-hidden="true" className="shrink-0" />
                        <span className="truncate">{secao.titulo}</span>
                      </span>
                      <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-extrabold ${secao.corBadge}`}>
                        {precoBadge}
                      </span>
                    </div>

                    {secao.itens.map((item) => {
                      const IconeItem = item.icone;
                      const ativo = (item.rotasEquivalentes || [item.id]).includes(abaAtiva);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleItemClick(item)}
                          aria-current={ativo ? 'page' : undefined}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                            ativo
                              ? temaClaro
                                ? 'border-emerald-500 bg-emerald-50/90 text-emerald-900'
                                : 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                              : temaClaro
                                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                : 'border-slate-800 bg-[#060a10] text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {IconeItem ? <IconeItem size={14} aria-hidden="true" className="shrink-0" /> : null}
                            <span className="min-w-0 text-[11px] font-bold leading-tight">{item.label}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            {item.bloqueado ? (
                              <Lock size={11} aria-hidden="true" className="text-amber-500" />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </section>
                );
              })}

              {/* Ajustes & Conta no Drawer Mobile */}
              <div className="space-y-1.5 pt-2 border-t border-slate-800/60">
                <span className="px-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Ajustes & Conta
                </span>
                {ITENS_ENGRENAGEM.map((item) => {
                  const IconItem = item.icone;
                  const ativo = abaAtiva === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleItemClick(item)}
                      className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                        ativo
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                          : temaClaro
                            ? 'border-slate-200 bg-white text-slate-700'
                            : 'border-slate-800 bg-[#060a10] text-slate-300'
                      }`}
                    >
                      <IconItem size={14} className="shrink-0 text-[#10b981]" />
                      <span className="text-[11px] font-bold">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>

            <div
              className={`border-t px-3 py-3 ${
                temaClaro ? 'border-slate-200 bg-slate-50/80' : 'border-slate-800 bg-[#04070c]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${temaClaro ? 'text-slate-500' : 'text-slate-400'}`}>
                  Plano atual
                </span>
                <span className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#10b981]">
                  {rotuloPlanoVisivel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAbaAtiva('meuplano');
                  setGrupoCentralAtivo(null);
                  fecharSidebarMobile();
                }}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3 py-2 text-[11px] font-black uppercase tracking-wider text-emerald-500 transition cursor-pointer hover:bg-emerald-500/25"
              >
                <Award size={14} aria-hidden="true" /> Ver planos e upgrade
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ─── 2. BARRA INFERIOR FIXA NO CELULAR (< 768px): 4 ABAS + ENGRENAGEM ─── */}
      <nav
        style={{ backgroundColor: temaClaro ? '#ffffff' : '#070a0f' }}
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 border-t px-1.5 py-1.5 flex items-center justify-around shadow-2xl backdrop-blur-md ${
          temaClaro
            ? 'border-slate-200 bg-white/95 text-slate-700'
            : 'border-slate-800/90 bg-[#070a0f]/95 text-slate-300'
        }`}
        aria-label="Navegação móvel"
      >
        {ABAS_ROTINA.map((aba) => {
          const ativo = aba.rotasEquivalentes.includes(abaAtiva);
          const IconAba = aba.icone;
          return (
            <button
              key={aba.id}
              type="button"
              onClick={() => abrirAbaRotina(aba)}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition cursor-pointer relative active:scale-95 ${
                ativo
                  ? 'text-[#10b981] font-black'
                  : 'text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <IconAba size={18} strokeWidth={2.2} />
              <span className="text-[10px] font-bold mt-0.5 tracking-tight">{aba.labelMobile}</span>
              {ativo && <span className="absolute -bottom-1 h-1 w-4 rounded-full bg-[#10b981]" />}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setSidebarAbertaMobile(true)}
          aria-label="Ajustes e mais ferramentas"
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition cursor-pointer active:scale-95 ${
            abaEngrenagemAtiva ? 'text-[#10b981] font-black' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Settings size={18} strokeWidth={2.2} />
          <span className="text-[10px] font-bold mt-0.5 tracking-tight">Ajustes</span>
        </button>
      </nav>

      {/* ─── 3. MODAL DE GRUPO DO MODO COMPLETO (FECHAMENTO / ESCALA) ───────── */}
      {grupoCentralAtivo && secaoModalCentral && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-painel-central"
          className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-slate-900/40 backdrop-blur-md transition-all duration-300 ease-out animate-in fade-in"
          onClick={() => setGrupoCentralAtivo(null)}
        >
          <div
            style={{ backgroundColor: temaClaro ? '#ffffff' : '#020408' }}
            className={`w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden ${
              temaClaro
                ? 'border-slate-200 bg-white text-slate-900'
                : 'border-slate-700/80 bg-[#020408] text-slate-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 ${
                temaClaro ? 'border-slate-200 bg-slate-50/90' : 'border-slate-800 bg-[#070d10]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <TechIconBadge
                  icon={secaoModalCentral.iconePilar}
                  color={secaoModalCentral.corKey}
                  temaClaro={temaClaro}
                  size={22}
                />
                <div className="min-w-0">
                  <h2
                    id="titulo-painel-central"
                    className={`text-base sm:text-lg font-black truncate ${
                      temaClaro ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {secaoModalCentral.titulo}
                  </h2>
                  <p className={`text-xs truncate mt-0.5 ${temaClaro ? 'text-slate-600' : 'text-slate-400'}`}>
                    {secaoModalCentral.descricaoGrupo}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setGrupoCentralAtivo(null)}
                className="h-8 w-8 rounded-full border border-slate-700 bg-slate-900 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                aria-label="Fechar painel"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {secaoModalCentral.itens.map((item) => {
                  const ativo = (item.rotasEquivalentes || [item.id]).includes(abaAtiva);
                  const bloqueado = item.bloqueado;
                  const ganhoContextual = item.descricao || DOR_SOLUCAO[item.id]?.ganho;
                  const IconItem = item.icone;

                  return (
                    <SpotlightCard
                      key={item.id}
                      dataTour={`tab-${item.id}`}
                      onClick={() => handleItemClick(item)}
                      corGlow={secaoModalCentral.corGlow}
                      corBordaHover={secaoModalCentral.corBordaHover}
                      className={`text-left p-4 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 group ${
                        ativo
                          ? 'border-emerald-500 bg-emerald-500/15 text-white'
                          : temaClaro
                            ? 'border-slate-200 bg-white hover:border-emerald-400 text-slate-900'
                            : 'border-slate-800 bg-[#070c10] hover:bg-[#0e161c] text-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TechIconBadge
                            icon={IconItem}
                            color={secaoModalCentral.corKey}
                            temaClaro={temaClaro}
                            size={18}
                          />
                          <div className="min-w-0">
                            <h3 className={`text-xs sm:text-sm font-black truncate ${temaClaro ? 'text-slate-900' : 'text-white'}`}>
                              {item.label}
                            </h3>
                            {item.badge && (
                              <span className="inline-block mt-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded border border-slate-700 bg-slate-800 text-slate-300">
                                {item.badge}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {bloqueado ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full">
                              <Lock size={10} /> Upgrade
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-[#10b981]">Abrir →</span>
                          )}
                        </div>
                      </div>

                      {ganhoContextual && (
                        <p className={`text-[11px] leading-relaxed line-clamp-2 ${temaClaro ? 'text-slate-600' : 'text-slate-400'}`}>
                          {ganhoContextual}
                        </p>
                      )}
                    </SpotlightCard>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
