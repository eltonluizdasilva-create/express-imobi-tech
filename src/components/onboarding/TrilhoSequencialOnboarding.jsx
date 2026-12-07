import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Loader2,
  MessageSquareQuote,
  Plus,
  Rocket,
  User,
  Users,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { normalizarPolenConfig } from '../../data/polenPresets';
import {
  CHAVE_PERFIL_ATUACAO,
  gravarEstadoLocalOnboarding,
  lerEstadoLocalOnboarding,
} from '../../lib/perfilAtuacao';


export default function TrilhoSequencialOnboarding({
  config = {},
  dadosImobiliaria = null,
  imoveis = [],
  leads = [],
  oficinaId = '',
  uid = '',
  perfilAtuacao = null,
  onMudarPerfilAtuacao = null,
  onMarcaSalva = null,
  onIrPara = null,
  onNovoImovel = null,
  imovelRecemSalvo = false,
  onConsumirImovelRecemSalvo = null,
  temaClaro = false,
}) {
  const inicialLocal = useMemo(() => lerEstadoLocalOnboarding(), []);

  const [dispensado, setDispensado] = useState(() => Boolean(inicialLocal.dispensado));
  const [minimizado, setMinimizado] = useState(() => Boolean(inicialLocal.minimizado));
  const [passo2Confirmado, setPasso2Confirmado] = useState(() => Boolean(inicialLocal.passo2Confirmado));
  const [passo3Concluido, setPasso3Concluido] = useState(
    () => Boolean(inicialLocal.passo3Concluido || dadosImobiliaria?.onboardingPassos?.contatos),
  );
  const [passo4Concluido, setPasso4Concluido] = useState(
    () => Boolean(inicialLocal.passo4Concluido || dadosImobiliaria?.onboardingPassos?.polen),
  );

  // Campos inline do Passo 1 — Sua Marca
  const [nomeMarca, setNomeMarca] = useState(
    () =>
      config?.nome ||
      dadosImobiliaria?.polenConfig?.imobiliaria?.nome ||
      dadosImobiliaria?.nome ||
      '',
  );
  const [cidadeMarca, setCidadeMarca] = useState(
    () =>
      config?.cidade ||
      dadosImobiliaria?.polenConfig?.imobiliaria?.cidade ||
      dadosImobiliaria?.cidade ||
      '',
  );
  const [creciMarca, setCreciMarca] = useState(
    () => config?.creci || dadosImobiliaria?.creci || '',
  );
  const [whatsappMarca, setWhatsappMarca] = useState(
    () =>
      config?.whatsapp ||
      dadosImobiliaria?.polenConfig?.imobiliaria?.whatsappTransbordo ||
      dadosImobiliaria?.whatsapp ||
      '',
  );
  const [salvandoMarca, setSalvandoMarca] = useState(false);
  const [msgMarca, setMsgMarca] = useState('');

  useEffect(() => {
    const n = config?.nome || dadosImobiliaria?.polenConfig?.imobiliaria?.nome || dadosImobiliaria?.nome || '';
    const c = config?.cidade || dadosImobiliaria?.polenConfig?.imobiliaria?.cidade || dadosImobiliaria?.cidade || '';
    const cr = config?.creci || dadosImobiliaria?.creci || '';
    const w =
      config?.whatsapp ||
      dadosImobiliaria?.polenConfig?.imobiliaria?.whatsappTransbordo ||
      dadosImobiliaria?.whatsapp ||
      '';
    if (n) setNomeMarca((atual) => atual || n);
    if (c) setCidadeMarca((atual) => atual || c);
    if (cr) setCreciMarca((atual) => atual || cr);
    if (w) setWhatsappMarca((atual) => atual || w);
  }, [config, dadosImobiliaria]);

  const temMarcaPronta = useMemo(() => {
    const nome = String(
      config?.nome ||
        dadosImobiliaria?.polenConfig?.imobiliaria?.nome ||
        dadosImobiliaria?.nome ||
        '',
    ).trim();
    const zap = String(
      config?.whatsapp ||
        dadosImobiliaria?.polenConfig?.imobiliaria?.whatsappTransbordo ||
        dadosImobiliaria?.whatsapp ||
        '',
    ).replace(/\D/g, '');
    return Boolean(nome && zap.length >= 10) || Boolean(inicialLocal.passo1Salvo);
  }, [config, dadosImobiliaria, inicialLocal.passo1Salvo]);

  const totalImoveis = Array.isArray(imoveis) ? imoveis.length : 0;
  const totalLeads = Array.isArray(leads) ? leads.length : 0;

  const passo1Ok = temMarcaPronta || Boolean(msgMarca);
  const passo2Ok = totalImoveis >= 1;
  const passo3Ok = passo3Concluido || totalLeads >= 1;
  const passo4Ok = passo4Concluido;

  const concluidosCount = [passo1Ok, passo2Ok, passo3Ok, passo4Ok].filter(Boolean).length;
  const todosConcluidos = concluidosCount === 4;

  // Determina qual passo está aberto na trilha sequencial
  const passoSugerido = !passo1Ok
    ? 1
    : !passo2Ok || (imovelRecemSalvo && !passo2Confirmado)
      ? 2
      : !passo3Ok
        ? 3
        : 4;

  const [passoAberto, setPassoAberto] = useState(passoSugerido);

  useEffect(() => {
    setPassoAberto(passoSugerido);
  }, [passoSugerido]);

  if (dispensado || todosConcluidos) return null;

  const escolherPerfil = async (novoPerfil) => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(CHAVE_PERFIL_ATUACAO, novoPerfil);
      }
    } catch {
      /* storage indisponível: o passo segue apenas no estado da sessão */
    }
    if (typeof onMudarPerfilAtuacao === 'function') {
      onMudarPerfilAtuacao(novoPerfil);
    }
    if (oficinaId && db) {
      Promise.all([
        setDoc(
          doc(db, 'oficinas', oficinaId),
          { perfilAtuacao: novoPerfil, atualizadoEm: serverTimestamp() },
          { merge: true },
        ).catch(() => null),
        setDoc(
          doc(db, 'oficinas', oficinaId, 'config', 'geral'),
          { perfilAtuacao: novoPerfil, atualizadoEm: serverTimestamp() },
          { merge: true },
        ).catch(() => null),
        uid
          ? setDoc(
              doc(db, 'usuarios', uid),
              { perfilAtuacao: novoPerfil },
              { merge: true },
            ).catch(() => null)
          : Promise.resolve(),
      ]).catch(() => null);
    }
  };

  const salvarPasso1Marca = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    const nomeLimpo = String(nomeMarca || '').trim();
    const zapLimpo = String(whatsappMarca || '').replace(/\D/g, '');
    const cidadeLimpa = String(cidadeMarca || '').trim();
    const creciLimpo = String(creciMarca || '').trim();

    if (!nomeLimpo || zapLimpo.length < 10) {
      setMsgMarca('Preencha o nome e o WhatsApp com DDD (mínimo 10 dígitos).');
      return;
    }

    setSalvandoMarca(true);
    setMsgMarca('');

    const polenAtualizada = normalizarPolenConfig(
      {
        ...(dadosImobiliaria?.polenConfig || {}),
        imobiliaria: {
          ...(dadosImobiliaria?.polenConfig?.imobiliaria || {}),
          nome: nomeLimpo,
          cidade: cidadeLimpa,
          whatsappTransbordo: zapLimpo,
        },
      },
      dadosImobiliaria || {},
    );

    const payloadConfig = {
      nome: nomeLimpo,
      nomeImobiliaria: nomeLimpo,
      nomeOficina: nomeLimpo,
      cidade: cidadeLimpa,
      creci: creciLimpo,
      whatsapp: zapLimpo,
      telefone: zapLimpo,
      ...(perfilAtuacao ? { perfilAtuacao } : {}),
      polenConfig: polenAtualizada,
      atualizadoEm: serverTimestamp(),
    };

    try {
      if (oficinaId && db) {
        await Promise.all([
          setDoc(doc(db, 'oficinas', oficinaId, 'config', 'geral'), payloadConfig, { merge: true }),
          setDoc(doc(db, 'oficinas', oficinaId, 'configuracoes', 'geral'), payloadConfig, { merge: true }),
          setDoc(
            doc(db, 'oficinas', oficinaId),
            {
              nome: nomeLimpo,
              nomeOficina: nomeLimpo,
              cidade: cidadeLimpa,
              creci: creciLimpo,
              whatsapp: zapLimpo,
              ...(perfilAtuacao ? { perfilAtuacao } : {}),
              polenConfig: polenAtualizada,
            },
            { merge: true },
          ).catch(() => null),
        ]);
      }

      gravarEstadoLocalOnboarding({ passo1Salvo: true });
      if (typeof onMarcaSalva === 'function') {
        onMarcaSalva({
          nome: nomeLimpo,
          cidade: cidadeLimpa,
          creci: creciLimpo,
          whatsapp: zapLimpo,
          polenConfig: polenAtualizada,
        });
      }
      setMsgMarca('Marca salva e sincronizada com a Pólen!');
      setPassoAberto(2);
    } catch (err) {
      setMsgMarca(`Aviso ao salvar no banco: ${err?.message || 'dados aplicados localmente'}`);
      gravarEstadoLocalOnboarding({ passo1Salvo: true });
      setPassoAberto(2);
    } finally {
      setSalvandoMarca(false);
    }
  };

  const avancarAposImovel = () => {
    setPasso2Confirmado(true);
    gravarEstadoLocalOnboarding({ passo2Confirmado: true });
    if (typeof onConsumirImovelRecemSalvo === 'function') {
      onConsumirImovelRecemSalvo();
    }
    setPassoAberto(3);
  };

  const concluirPasso3Contatos = (irParaMigracao = false) => {
    setPasso3Concluido(true);
    gravarEstadoLocalOnboarding({ passo3Concluido: true });
    if (oficinaId && db) {
      setDoc(
        doc(db, 'oficinas', oficinaId),
        { onboardingPassos: { contatos: true } },
        { merge: true },
      ).catch(() => null);
    }
    if (irParaMigracao && typeof onIrPara === 'function') {
      onIrPara('migracao');
    } else {
      setPassoAberto(4);
    }
  };

  const abrirTestePolen = () => {
    setPasso4Concluido(true);
    gravarEstadoLocalOnboarding({ passo4Concluido: true });
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('expressimobi:polenVisaoAtiva', 'simulador');
      }
    } catch {
      /* sessionStorage bloqueado: navega pelo estado do React */
    }
    if (oficinaId && db) {
      setDoc(
        doc(db, 'oficinas', oficinaId),
        { onboardingPassos: { contatos: true, polen: true } },
        { merge: true },
      ).catch(() => null);
    }
    if (typeof onIrPara === 'function') {
      onIrPara('sofia_whatsapp');
    }
  };

  const alternarMinimizado = () => {
    setMinimizado((prev) => {
      const prox = !prev;
      gravarEstadoLocalOnboarding({ minimizado: prox });
      return prox;
    });
  };

  const fecharGuia = () => {
    setDispensado(true);
    gravarEstadoLocalOnboarding({ dispensado: true });
  };

  const pct = Math.round((concluidosCount / 4) * 100);

  /* ─── Contraste por tema ──────────────────────────────────────────────────
     No tema claro o card era um bloco #020408 cujos filhos (`bg-slate-950`,
     `bg-[#020408]`) o CSS global convertia em branco — o texto cinza-claro
     ficava ilegível. Aqui as superfícies acompanham o tema: claro = branco com
     texto escuro; escuro = como antes. Os botões de escolha são sempre claros
     (fundo branco + texto escuro + borda visível) para não sumirem no fundo. */
  const clsCard = temaClaro
    ? 'rounded-3xl border border-slate-300 bg-white p-4 sm:p-5 shadow-sm space-y-4 text-slate-800'
    : 'rounded-3xl border border-emerald-500/35 bg-[#020408] p-4 sm:p-5 shadow-2xl space-y-4 text-slate-100';
  const clsTitulo = temaClaro ? 'text-slate-900' : 'text-white';
  const clsTexto = temaClaro ? 'text-slate-700' : 'text-slate-300';
  const clsTextoFraco = temaClaro ? 'text-slate-600' : 'text-slate-400';
  const clsPainel = temaClaro
    ? 'border-slate-300 bg-slate-50'
    : 'border-slate-800 bg-slate-950';
  const clsOpcao = 'border-slate-300 bg-white text-slate-800 hover:border-emerald-500 hover:text-emerald-700';
  const clsOpcaoAtiva = 'border-emerald-500 bg-emerald-400 text-slate-900 shadow-lg shadow-emerald-500/25';
  const clsBotaoSecundario = temaClaro
    ? 'border-slate-300 bg-white text-slate-800 hover:border-emerald-500'
    : 'border-slate-700 bg-[#020408] text-slate-200 hover:border-emerald-500/50';
  const clsInput = temaClaro
    ? 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
    : 'border-slate-700 bg-[#020408] text-slate-100 placeholder:text-slate-500';
  const clsLabel = temaClaro ? 'text-slate-700' : 'text-slate-300';

  return (
    <section
      data-testid="trilho-sequencial-onboarding"
      data-bloco-escuro={temaClaro ? undefined : 'true'}
      style={temaClaro ? undefined : { backgroundColor: '#020408' }}
      className={clsCard}
    >
      {/* Cabeçalho da Barra Sequencial */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-[#10b981]">
            <Rocket size={17} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 data-escuro={temaClaro ? undefined : 'titulo'} className={`text-xs sm:text-sm font-black uppercase tracking-wider ${clsTitulo}`}>
                Configuração Guiada em 4 Passos
              </h2>
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black text-[#10b981]">
                {concluidosCount}/4 concluídos ({pct}%)
              </span>
            </div>
            <p className={`text-[11px] truncate ${clsTexto}`}>
              Deixe sua vitrine e sua Secretária Pólen prontas para atender em poucos minutos.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={alternarMinimizado}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[10px] font-bold transition cursor-pointer ${clsOpcao}`}
          >
            {minimizado ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            <span>{minimizado ? 'Expandir passos' : 'Minimizar'}</span>
          </button>
          <button
            type="button"
            onClick={fecharGuia}
            title="Ocultar guia de primeiros passos"
            aria-label="Ocultar guia de primeiros passos"
            className={`rounded-xl border p-1.5 transition cursor-pointer ${
              temaClaro
                ? 'border-slate-300 bg-white text-slate-500 hover:text-slate-900'
                : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
            }`}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Barra de progresso contínua */}
      <div className={`h-1.5 w-full overflow-hidden rounded-full ${temaClaro ? 'bg-slate-200' : 'bg-slate-900'}`}>
        <div
          className="h-full rounded-full bg-[#10b981] transition-all duration-500"
          style={{ width: `${Math.max(8, pct)}%` }}
        />
      </div>

      {!minimizado && (
        <div className="space-y-4">
          {/* PERGUNTA INICIAL (1 CLIQUE): VOCÊ ATUA COMO? */}
          <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-3.5 ${clsPainel}`}>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-[#10b981] block">
                Personalização Instantânea
              </span>
              <strong data-escuro={temaClaro ? undefined : 'titulo'} className={`text-xs sm:text-sm font-extrabold ${clsTitulo}`}>
                Você atua como?
              </strong>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => escolherPerfil('autonomo')}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-black transition cursor-pointer border ${
                  perfilAtuacao === 'autonomo' ? clsOpcaoAtiva : clsOpcao
                }`}
              >
                <User size={14} />
                <span>Corretor Autônomo</span>
              </button>

              <button
                type="button"
                onClick={() => escolherPerfil('imobiliaria')}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-black transition cursor-pointer border ${
                  perfilAtuacao === 'imobiliaria' ? clsOpcaoAtiva : clsOpcao
                }`}
              >
                <Users size={14} />
                <span>Imobiliária / Equipe</span>
              </button>
            </div>
          </div>

          {/* SELETOR HORIZONTAL DOS 4 PASSOS */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {[
              { num: 1, titulo: 'Sua Marca', ok: passo1Ok },
              { num: 2, titulo: '1º Imóvel', ok: passo2Ok },
              { num: 3, titulo: 'Contatos (Opcional)', ok: passo3Ok },
              { num: 4, titulo: 'Testar a Pólen', ok: passo4Ok },
            ].map((etapa) => {
              const ativo = passoAberto === etapa.num;
              return (
                <button
                  key={etapa.num}
                  type="button"
                  onClick={() => setPassoAberto(etapa.num)}
                  className={`flex items-center gap-2 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    ativo
                      ? temaClaro
                        ? 'border-emerald-500 bg-emerald-50 text-slate-900'
                        : 'border-[#10b981] bg-emerald-500/15 text-white'
                      : etapa.ok
                        ? temaClaro
                          ? 'border-emerald-500/60 bg-white text-emerald-700'
                          : 'border-emerald-500/30 bg-slate-950 text-emerald-300'
                        : temaClaro
                          ? 'border-slate-300 bg-white text-slate-600 hover:text-slate-900'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                      etapa.ok
                        ? 'bg-[#10b981] text-slate-950'
                        : ativo
                          ? temaClaro
                            ? 'border border-emerald-500 text-emerald-700'
                            : 'border border-[#10b981] text-[#10b981]'
                          : temaClaro
                            ? 'border border-slate-300 text-slate-500'
                            : 'border border-slate-700 text-slate-400'
                    }`}
                  >
                    {etapa.ok ? <Check size={13} /> : etapa.num}
                  </span>
                  <div className="min-w-0">
                    <span className={`block text-[9.5px] font-black uppercase tracking-wider ${clsTextoFraco}`}>
                      Passo {etapa.num}
                    </span>
                    <span className="block text-xs font-bold truncate">{etapa.titulo}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* CONTEÚDO ATIVO DO PASSO SELECIONADO */}
          {passoAberto === 1 && (
            <form
              autoComplete="off"
              onSubmit={salvarPasso1Marca}
              className={`rounded-2xl border p-4 space-y-3.5 ${clsPainel}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 data-escuro={temaClaro ? undefined : 'titulo'} className={`text-xs sm:text-sm font-black ${clsTitulo}`}>
                    Passo 1 — Identidade & WhatsApp de Transbordo
                  </h3>
                  <p className={`text-[11px] ${clsTexto}`}>
                    Esses dados alimentam automaticamente sua vitrine e o atendimento da Secretária Pólen.
                  </p>
                </div>

                {perfilAtuacao === 'imobiliaria' && typeof onIrPara === 'function' && (
                  <button
                    type="button"
                    onClick={() => onIrPara('equipe')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-black text-[#10b981] hover:bg-emerald-500/20 transition cursor-pointer"
                  >
                    <Plus size={13} /> Convidar Corretores
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className={`block text-[10px] font-black uppercase tracking-wider mb-1 ${clsLabel}`}>
                    {perfilAtuacao === 'autonomo' ? 'Seu Nome Profissional' : 'Nome da Imobiliária / Corretor'}
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={nomeMarca}
                    onChange={(e) => setNomeMarca(e.target.value)}
                    placeholder="Ex: Hubner Imóveis"
                    className={`w-full rounded-xl border px-3 py-2 text-xs focus:border-[#10b981] outline-none ${clsInput}`}
                  />
                </div>
                <div>
                  <label className={`block text-[10px] font-black uppercase tracking-wider mb-1 ${clsLabel}`}>
                    Cidade / UF
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={cidadeMarca}
                    onChange={(e) => setCidadeMarca(e.target.value)}
                    placeholder="Ex: Araguari - MG"
                    className={`w-full rounded-xl border px-3 py-2 text-xs focus:border-[#10b981] outline-none ${clsInput}`}
                  />
                </div>
                <div>
                  <label className={`block text-[10px] font-black uppercase tracking-wider mb-1 ${clsLabel}`}>
                    CRECI (Opcional)
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={creciMarca}
                    onChange={(e) => setCreciMarca(e.target.value)}
                    placeholder="Ex: MG 12345"
                    className={`w-full rounded-xl border px-3 py-2 text-xs focus:border-[#10b981] outline-none ${clsInput}`}
                  />
                </div>
                <div>
                  <label className={`block text-[10px] font-black uppercase tracking-wider mb-1 ${clsLabel}`}>
                    WhatsApp que recebe o lead
                  </label>
                  <input
                    type="tel"
                    autoComplete="off"
                    value={whatsappMarca}
                    onChange={(e) => setWhatsappMarca(e.target.value)}
                    placeholder="Ex: (34) 98858-8613"
                    className={`w-full rounded-xl border px-3 py-2 text-xs focus:border-[#10b981] outline-none ${clsInput}`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                {msgMarca ? (
                  <span className="text-xs font-bold text-[#10b981]">{msgMarca}</span>
                ) : (
                  <span className={`text-[11px] ${clsTextoFraco}`}>
                    Pode alterar esses dados a qualquer momento em Ajustes → Configurações.
                  </span>
                )}

                <button
                  type="submit"
                  disabled={salvandoMarca}
                  style={{ backgroundColor: '#10b981', color: '#020408' }}
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {salvandoMarca ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>Salvar Marca & Próximo Passo →</span>
                </button>
              </div>
            </form>
          )}

          {passoAberto === 2 && (
            <div className={`rounded-2xl border p-4 space-y-3.5 ${clsPainel}`}>
              <div>
                <h3 data-escuro={temaClaro ? undefined : 'titulo'} className={`text-xs sm:text-sm font-black ${clsTitulo}`}>
                  Passo 2 — Seu Primeiro Imóvel na Carteira
                </h3>
                <p className={`text-[11px] ${clsTexto}`}>
                  Cadastre 1 imóvel rápido ou importe sua planilha para a Pólen já apresentar fotos e valores reais.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onNovoImovel && onNovoImovel()}
                  style={{ backgroundColor: '#10b981', color: '#020408' }}
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider transition hover:opacity-90 cursor-pointer"
                >
                  <Building2 size={15} />
                  <span>Cadastro Express (Rápido)</span>
                </button>

                <button
                  type="button"
                  onClick={() => onIrPara && onIrPara('migracao')}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition cursor-pointer ${clsBotaoSecundario}`}
                >
                  <FileSpreadsheet size={15} className="text-[#10b981]" />
                  <span>Importar Planilha / XML</span>
                </button>

                {passo2Ok && (
                  <button
                    type="button"
                    onClick={avancarAposImovel}
                    style={{ backgroundColor: '#10b981', color: '#020408' }}
                    className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-lg shadow-emerald-500/25 transition hover:opacity-95 cursor-pointer"
                  >
                    <CheckCircle2 size={15} />
                    <span>Imóvel salvo! Próximo passo →</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {passoAberto === 3 && (
            <div className={`rounded-2xl border p-4 space-y-3.5 ${clsPainel}`}>
              <div>
                <h3 data-escuro={temaClaro ? undefined : 'titulo'} className={`text-xs sm:text-sm font-black ${clsTitulo}`}>
                  Passo 3 — Seus Contatos (Opcional)
                </h3>
                <p className={`text-[11px] ${clsTexto}`}>
                  Traga gratuitamente sua planilha/backup de outro CRM ou pule para começar direto com leads novos.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => concluirPasso3Contatos(true)}
                  style={{ backgroundColor: '#10b981', color: '#020408' }}
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider transition hover:opacity-90 cursor-pointer"
                >
                  <FileSpreadsheet size={15} />
                  <span>Migração de CRM (Grátis)</span>
                </button>

                <button
                  type="button"
                  onClick={() => concluirPasso3Contatos(false)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition cursor-pointer ${clsBotaoSecundario}`}
                >
                  <span>Pular e começar com leads novos</span>
                  <ArrowRight size={14} className="text-[#10b981]" />
                </button>
              </div>
            </div>
          )}

          {passoAberto === 4 && (
            <div className={`rounded-2xl border p-4 space-y-3.5 ${temaClaro ? 'border-emerald-500/50 bg-slate-50' : 'border-emerald-500/40 bg-slate-950'}`}>
              <div>
                <h3 data-escuro={temaClaro ? undefined : 'titulo'} className={`text-xs sm:text-sm font-black ${clsTitulo}`}>
                  Passo 4 — Testar a Secretária Pólen em Ação
                </h3>
                <p className={`text-[11px] ${temaClaro ? 'text-slate-700' : 'text-slate-300'}`}>
                  Converse agora no simulador usando a marca{' '}
                  <strong className={temaClaro ? 'text-slate-900' : 'text-white'}>{nomeMarca || 'da sua imobiliária'}</strong> e{' '}
                  <strong className="text-emerald-700">{totalImoveis} imóvel(is)</strong> cadastrados.
                </p>
              </div>

              <button
                type="button"
                onClick={abrirTestePolen}
                style={{ backgroundColor: '#10b981', color: '#020408' }}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-black uppercase tracking-wider shadow-xl shadow-emerald-500/25 transition hover:opacity-90 cursor-pointer"
              >
                <MessageSquareQuote size={16} />
                <span>Abrir Simulador da Pólen Agora →</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
