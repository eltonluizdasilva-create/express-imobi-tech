import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Camera,
  Zap,
  Sparkles,
  Clock,
  TrendingUp,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  CalendarCheck,
  Users,
  CheckCircle2,
  Phone,
  Video,
  MoreVertical,
  CheckCheck,
  Building,
  Play,
  Settings,
  Save,
  Rocket,
  Search,
  Volume2,
  Database,
  Loader2,
} from 'lucide-react';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import SimuladorPolen from '../imobi/SimuladorPolen';
import { linkWhatsApp } from '../../lib/contato';
import {
  DEFAULT_POLEN_PRESET_ID,
  OPCOES_RESPONDER_AUDIO,
  POLEN_PRESET_OPTIONS,
  POLEN_PRESETS,
  normalizarPolenConfig,
} from '../../data/polenPresets';

const LABELS_AUDIO = {
  nunca: 'Nunca responder com áudio (apenas texto curto)',
  quando_receber_audio: 'Responder em áudio somente quando o cliente enviar áudio',
  sempre: 'Sempre responder com áudio sintetizado (TTS)',
};

const CLASSE_INPUT_ESCURO =
  'w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-400 focus:border-[#10b981] outline-none';

export default function SofiaWhatsAppTab({
  abaInicial = 'simulador',
  childrenMap = {},
  onAbrirCopiloto = null,
  liberado = true,
  onAbrirPlanos = null,
  onAbrirCaptacao = null,
  catalogoImoveis = [],
  dadosOficina = {},
  oficinaId: oficinaIdProp = '',
  leads = [],
}) {
  const oficinaEfetivaId = oficinaIdProp || dadosOficina?.id || dadosOficina?.oficinaId || dadosOficina?.uid || '';
  const presetEnv = import.meta.env?.VITE_POLEN_PRESET;
  const presetInicialId = POLEN_PRESETS[presetEnv] ? presetEnv : DEFAULT_POLEN_PRESET_ID;

  const [cenarioAtivo, setCenarioAtivo] = useState('madrugada');
  const [visaoAtiva, setVisaoAtiva] = useState(() => {
    if (abaInicial === 'secretaria' || abaInicial === 'whatsapp_hub' || abaInicial === 'configuracao' || abaInicial === 'conexao') {
      return abaInicial;
    }
    try {
      const salva = sessionStorage.getItem('expressimobi:polenVisaoAtiva');
      if (salva === 'configuracao' || salva === 'simulador' || salva === 'conexao') return salva;
    } catch {
      /* sessionStorage indisponível */
    }
    return 'simulador';
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('expressimobi:polenVisaoAtiva', visaoAtiva);
    } catch {
      /* sessionStorage indisponível */
    }
  }, [visaoAtiva]);

  // Estado da Arquitetura Híbrida (`polenConfig`)
  const [polenConfig, setPolenConfig] = useState(() =>
    normalizarPolenConfig(
      dadosOficina?.polenConfig ||
        POLEN_PRESETS[presetInicialId] ||
        POLEN_PRESETS[DEFAULT_POLEN_PRESET_ID],
      dadosOficina,
    ),
  );
  const [presetSelecionado, setPresetSelecionado] = useState(presetInicialId);
  const [diferenciaisTexto, setDiferenciaisTexto] = useState(() =>
    (normalizarPolenConfig(dadosOficina?.polenConfig || {}, dadosOficina).campanhaAtiva.diferenciais || []).join('\n'),
  );
  const [abaConfigInterna, setAbaConfigInterna] = useState('imobiliaria');
  const [salvandoConfig, setSalvandoConfig] = useState(false);
  const [feedbackConfig, setFeedbackConfig] = useState('');
  const [erroConfig, setErroConfig] = useState('');
  const ultimoTenantCarregadoRef = useRef('');
  const edicaoLocalRef = useRef(false);

  // Sincroniza `polenConfig` salvo em `oficinas/{id}/config/geral` ou `oficinas/{id}`
  // sem jamais resetar `visaoAtiva` ou desmontar o simulador quando troca de oficina
  useEffect(() => {
    let ativo = true;
    async function carregarPolenFirestore() {
      if (!oficinaEfetivaId || !db) return;
      const trocouDeOficina = ultimoTenantCarregadoRef.current !== oficinaEfetivaId;
      if (!trocouDeOficina && edicaoLocalRef.current) return;

      try {
        const [snapConfig, snapOficina] = await Promise.all([
          getDoc(doc(db, 'oficinas', oficinaEfetivaId, 'config', 'geral')).catch(() => null),
          getDoc(doc(db, 'oficinas', oficinaEfetivaId)).catch(() => null),
        ]);
        if (!ativo) return;
        ultimoTenantCarregadoRef.current = oficinaEfetivaId;
        edicaoLocalRef.current = false;

        const dadosCfg = snapConfig && typeof snapConfig.exists === 'function' && snapConfig.exists()
          ? snapConfig.data()
          : {};
        const dadosOf = snapOficina && typeof snapOficina.exists === 'function' && snapOficina.exists()
          ? snapOficina.data()
          : dadosOficina;

        const bruto = dadosCfg?.polenConfig || dadosOf?.polenConfig;
        if (bruto) {
          const norm = normalizarPolenConfig(bruto, dadosOf || dadosOficina);
          setPolenConfig(norm);
          setPresetSelecionado(norm.presetId);
          setDiferenciaisTexto((norm.campanhaAtiva.diferenciais || []).join('\n'));
        }
      } catch (err) {
        console.warn('Aviso ao ler polenConfig:', err?.message);
      }
    }
    carregarPolenFirestore();
    return () => {
      ativo = false;
    };
  }, [dadosOficina, oficinaEfetivaId]);

  const atualizarImobiliaria = (campo, valor) => {
    edicaoLocalRef.current = true;
    setPolenConfig((prev) => ({
      ...prev,
      ...(campo === 'nome' ? { nomeEmpresa: valor } : {}),
      imobiliaria: { ...prev.imobiliaria, [campo]: valor },
    }));
  };

  const atualizarNomeAssistente = (valor) => {
    edicaoLocalRef.current = true;
    setPolenConfig((prev) => ({ ...prev, nomeAssistente: valor }));
  };

  const atualizarCampanha = (campo, valor) => {
    edicaoLocalRef.current = true;
    setPolenConfig((prev) => ({
      ...prev,
      campanhaAtiva: { ...prev.campanhaAtiva, [campo]: valor },
    }));
  };

  const atualizarRecurso = (campo, valor) => {
    edicaoLocalRef.current = true;
    setPolenConfig((prev) => ({
      ...prev,
      recursos: { ...prev.recursos, [campo]: valor },
    }));
  };

  const carregarPreset = (presetId) => {
    const configPreset = POLEN_PRESETS[presetId];
    if (!configPreset) {
      setErroConfig(`Preset Pólen desconhecido: ${presetId}`);
      return;
    }
    const preset = normalizarPolenConfig(configPreset);
    setPresetSelecionado(presetId);
    setPolenConfig(preset);
    setDiferenciaisTexto(preset.campanhaAtiva.diferenciais.join('\n'));
    setFeedbackConfig(
      presetId === 'hubner_imoveis'
        ? 'Preset piloto da Hubner Imóveis carregado. Revise e salve para aplicar.'
        : 'Preset imobiliário padrão carregado. Personalize os dados da imobiliária e salve para aplicar.',
    );
    setErroConfig('');
    setTimeout(() => setFeedbackConfig(''), 7000);
  };

  const salvarPolenConfigFirestore = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    setErroConfig('');
    setFeedbackConfig('');

    const configFinal = normalizarPolenConfig(
      {
        ...polenConfig,
        campanhaAtiva: {
          ...polenConfig.campanhaAtiva,
          diferenciais: diferenciaisTexto
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean),
        },
      },
      dadosOficina,
    );
    setPolenConfig(configFinal);

    if (!oficinaEfetivaId) {
      setErroConfig('Sessão sem identificador de imobiliária (oficinaId). Configuração aplicada apenas ao simulador local.');
      return;
    }

    setSalvandoConfig(true);
    try {
      const payloadEspelho = {
        polenConfig: configFinal,
        ...(configFinal.imobiliaria.nome ? { nome: configFinal.imobiliaria.nome, nomeImobiliaria: configFinal.imobiliaria.nome } : {}),
        ...(configFinal.imobiliaria.cidade ? { cidade: configFinal.imobiliaria.cidade } : {}),
        ...(configFinal.imobiliaria.whatsappTransbordo ? { whatsapp: configFinal.imobiliaria.whatsappTransbordo } : {}),
        atualizadoEm: serverTimestamp(),
      };

      await Promise.all([
        setDoc(doc(db, 'oficinas', oficinaEfetivaId, 'config', 'geral'), payloadEspelho, { merge: true }),
        setDoc(doc(db, 'oficinas', oficinaEfetivaId, 'configuracoes', 'geral'), payloadEspelho, { merge: true }),
        updateDoc(doc(db, 'oficinas', oficinaEfetivaId), {
          polenConfig: configFinal,
          polenAtualizadoEm: serverTimestamp(),
        }).catch(() => null),
      ]);

      setFeedbackConfig('Configuração híbrida da Pólen salva com sucesso no Firestore!');
      setTimeout(() => setFeedbackConfig(''), 6000);
    } catch (err) {
      setErroConfig(`Falha ao salvar polenConfig: ${err?.message || 'verifique permissões de gestor'}`);
    } finally {
      setSalvandoConfig(false);
    }
  };

  // Cenários do Mockup de Celular ao vivo
  const cenariosWhatsApp = {
    madrugada: {
      titulo: 'Lead de Madrugada (02:14)',
      descricao: 'Cliente busca imóvel no anúncio às 02h da manhã e recebe resposta imediata com agendamento.',
      horario: '02:14',
      mensagens: [
        {
          id: 1,
          autor: 'cliente',
          hora: '02:14',
          texto: 'Boa noite! Ainda tá disponível aquele apartamento de 3 quartos no Centro que vi no anúncio? Qual o valor do condomínio?',
        },
        {
          id: 2,
          autor: 'polen',
          hora: '02:14',
          texto: 'Olá! Sim, está disponível! 🏢 O condomínio é R$ 420/mês e o imóvel já conta com varanda gourmet e 2 vagas cobertas.',
          temCard: true,
          imovel: {
            titulo: 'Residencial Boulevard Jardins',
            detalhes: '3 Quartos (1 Suíte) • 88m² • 2 Vagas',
            valor: 'R$ 490.000',
            condominio: 'Condomínio: R$ 420/mês',
            local: 'Centro, Uberlândia - MG',
            foto: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=600&auto=format&fit=crop&q=80',
          },
        },
        {
          id: 3,
          autor: 'cliente',
          hora: '02:15',
          texto: 'Consigo visitar esse fim de semana? Sábado pela manhã seria perfeito.',
        },
        {
          id: 4,
          autor: 'polen',
          hora: '02:15',
          texto: 'Combinado! Pré-reservei seu horário para este Sábado às 10:00 com o corretor responsável da nossa equipe. Já deixei a chave e a ficha separadas!',
          seloAgendamento: '✓ Visita Agendada Automaticamente (Sábado · 10h)',
        },
      ],
    },
    qualificacao: {
      titulo: '2. Qualificação & Envio do Catálogo',
      descricao: 'Cliente informa bairro e perfil desejado; Pólen filtra o catálogo, envia imóvel compatível e encaminha lead qualificado ao corretor.',
      horario: '19:42',
      mensagens: [
        {
          id: 1,
          autor: 'cliente',
          hora: '19:42',
          texto: 'Boa noite! Procuro um apartamento de 2 ou 3 quartos no Jardim Finotti ou Santa Mônica, com varanda gourmet e até R$ 450 mil. Tem opções no catálogo?',
        },
        {
          id: 2,
          autor: 'polen',
          hora: '19:42',
          texto: 'Olá! Temos excelentes opções dentro do seu perfil! 🏢 Separei a melhor oportunidade no Jardim Finotti, recém-anunciada e pronta para morar:',
          temCard: true,
          imovel: {
            titulo: 'Residencial Grand Park',
            detalhes: '3 Quartos (1 Suíte) • 82m² • Varanda Gourmet',
            valor: 'R$ 440.000',
            condominio: 'Condomínio: R$ 380/mês',
            local: 'Jardim Finotti, Uberlândia - MG',
            foto: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=600&auto=format&fit=crop&q=80',
          },
        },
        {
          id: 3,
          autor: 'cliente',
          hora: '19:43',
          texto: 'Gostei muito dessa unidade! Quero falar com um corretor para ver a documentação.',
        },
        {
          id: 4,
          autor: 'polen',
          hora: '19:43',
          texto: 'Excelente escolha! Acabei de qualificar seus dados e o corretor especialista dessa região já recebeu sua ficha e vai entrar em contato em instantes.',
          seloAgendamento: '✓ Lead Qualificado & Encaminhado ao Corretor',
        },
      ],
    },
  };

  const metricas = useMemo(() => {
    const totalLeads = Array.isArray(leads) && leads.length > 0 ? leads.length : 124;
    const qualificados = Math.round(totalLeads * 0.69);
    const agendadas = Math.round(totalLeads * 0.25);

    return {
      totalLeads,
      qualificados,
      agendadas,
      turnos: [
        { id: 'manha', nome: 'Manhã (06h–12h)', pct: 28, cor: 'from-emerald-500 to-emerald-400', icone: Sunrise },
        { id: 'tarde', nome: 'Tarde (12h–18h)', pct: 34, cor: 'from-emerald-500 to-teal-400', icone: Sun },
        { id: 'noite', nome: 'Noite (18h–00h)', pct: 26, cor: 'from-amber-500 to-amber-400', icone: Sunset },
        { id: 'madrugada', nome: 'Madrugada (00h–06h)', pct: 12, cor: 'from-amber-400 to-amber-300', icone: Moon, destaque: true },
      ],
      pctForaComercial: 38,
    };
  }, [leads]);

  const handleQueroPolen = () => {
    const url = linkWhatsApp('Olá! Quero saber mais sobre a IA Pólen e ativar o atendimento 24h no meu WhatsApp.');
    window.open(url, '_blank');
  };

  const cenario = cenariosWhatsApp[cenarioAtivo] || cenariosWhatsApp.madrugada;

  const polenConfigSimulador = useMemo(
    () =>
      normalizarPolenConfig(
        {
          ...polenConfig,
          campanhaAtiva: {
            ...polenConfig.campanhaAtiva,
            diferenciais: diferenciaisTexto
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter(Boolean),
          },
        },
        dadosOficina,
      ),
    [polenConfig, diferenciaisTexto, dadosOficina],
  );

  return (
    <div
      className="space-y-8 animate-in fade-in duration-500 rounded-3xl p-2 md:p-4"
      style={{ backgroundColor: '#020408' }}
    >
      {/* ─── HERO TECNOLÓGICO ESCURO COM MALHA NEURAL ESMERALDA & MOCKUP WHATSAPP ─── */}
      <div
        data-tema="escuro-forcado"
        data-bloco-escuro="true"
        className="painel-escuro relative overflow-hidden rounded-3xl border border-emerald-500/30 p-6 md:p-8 shadow-2xl"
        style={{
          backgroundColor: '#070C12',
          backgroundImage:
            'radial-gradient(900px 320px at 10% -20%, rgba(16, 185, 129, 0.18), transparent 70%), radial-gradient(700px 280px at 90% -10%, rgba(245, 158, 11, 0.10), transparent 60%)',
        }}
      >
        <div className="pointer-events-none absolute inset-0 opacity-25">
          <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="neural-grid-polen" width="40" height="40" patternUnits="userSpaceOnUse">
                <circle cx="20" cy="20" r="1" fill="#10b981" fillOpacity="0.4" />
                <path d="M 20 0 L 20 40 M 0 20 L 40 20" stroke="#10b981" strokeWidth="0.5" strokeOpacity="0.12" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#neural-grid-polen)" />
          </svg>
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/50 text-[10.5px] font-black uppercase tracking-wider text-[#10b981]">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                ● {polenConfig.ativa ? 'ATENDENDO 24H' : 'PAUSADA'}
              </span>
              <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-[10.5px] font-black uppercase tracking-wider text-amber-300">
                Arquitetura Híbrida · {polenConfig.provider?.toUpperCase() || 'DEEPSEEK'}
              </span>
              {polenConfig.campanhaAtiva?.ativa && (
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-[10.5px] font-black uppercase tracking-wider text-[#10b981]">
                  🚀 Campanha VIP Ativa
                </span>
              )}
            </div>

            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <div className="h-20 w-20 md:h-24 md:w-24 rounded-2xl overflow-hidden border-2 border-emerald-400/80 bg-zinc-950 shadow-2xl shadow-emerald-500/30">
                  <img
                    src="/images/avatar-polen.png"
                    onError={(e) => { e.currentTarget.src = '/images/avatar-polen.svg'; }}
                    alt="IA Pólen"
                    className="h-full w-full object-cover"
                  />
                </div>
                <span className="absolute -bottom-1 -right-1 flex h-4 w-4">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-[#020408]"></span>
                </span>
              </div>

              <div className="space-y-1.5">
                <h1 data-escuro="titulo" className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white">
                  IA PÓLEN · <span className="text-[#10b981]" style={{ color: '#10b981', WebkitTextFillColor: '#10b981' }}>SECRETÁRIA 24H</span>
                </h1>
                <p className="text-sm md:text-base font-semibold text-emerald-300">
                  {polenConfig.imobiliaria?.nome
                    ? `Configurada para ${polenConfig.imobiliaria.nome}${polenConfig.imobiliaria.cidade ? ` (${polenConfig.imobiliaria.cidade})` : ''}`
                    : 'Atendimento Comercial Ativo no WhatsApp da sua Imobiliária'}
                </p>
                <p className="text-xs md:text-sm text-slate-200 leading-relaxed max-w-xl">
                  Core Geral anti-alucinação somado à Camada Específica da imobiliária: campanhas Lista VIP, coleta de nome completo, dossiê assíncrono via Google Search e transbordo imediato para o corretor.
                </p>
              </div>
            </div>

            {/* Alternador de Visões da Pólen */}
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setVisaoAtiva('configuracao')}
                style={visaoAtiva === 'configuracao' ? { backgroundColor: '#10b981', color: '#020408' } : undefined}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition cursor-pointer ${
                  visaoAtiva === 'configuracao'
                    ? 'shadow-xl shadow-emerald-500/25'
                    : 'bg-slate-950 hover:bg-slate-900 border border-emerald-500/40 text-[#10b981]'
                }`}
              >
                <Settings size={14} />
                Configurar Pólen & Campanha
              </button>

              <button
                type="button"
                data-bloco-escuro={visaoAtiva !== 'simulador' ? 'true' : undefined}
                onClick={() => setVisaoAtiva('simulador')}
                style={visaoAtiva === 'simulador' ? { backgroundColor: '#10b981', color: '#020408' } : undefined}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition cursor-pointer ${
                  visaoAtiva === 'simulador'
                    ? 'shadow-xl shadow-emerald-500/25'
                    : 'bg-slate-950 hover:bg-slate-900 border border-slate-700 text-slate-100'
                }`}
              >
                <Sparkles size={14} />
                Simulador & Métricas 24h
              </button>

              <button
                type="button"
                data-bloco-escuro="true"
                onClick={() => setVisaoAtiva(visaoAtiva === 'conexao' ? 'simulador' : 'conexao')}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-700 px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-100 transition cursor-pointer"
              >
                <Camera size={14} />
                Ativação Oficial WhatsApp
              </button>
            </div>
          </div>

          {/* Coluna Direita: Mockup de Celular Moderno */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-[340px] rounded-[2.8rem] border-[6px] border-slate-800 bg-[#075E54] shadow-2xl overflow-hidden shadow-emerald-950/50">
              <div className="absolute left-1/2 top-0 z-30 h-5 w-32 -translate-x-1/2 rounded-b-xl bg-slate-900 flex items-center justify-center">
                <div className="h-2 w-12 rounded-full bg-slate-800/80" />
              </div>

              <div className="whatsapp-barra relative z-20 flex items-center justify-between bg-[#075E54] px-4 pt-6 pb-2.5 text-white">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-full overflow-hidden border border-white/30 bg-emerald-800">
                    <img src="/images/avatar-polen.png" alt="Pólen" className="h-full w-full object-cover" />
                  </div>
                  <div>
                    <h4 data-escuro="titulo" className="whatsapp-barra-titulo text-xs font-black text-white leading-tight">
                      IA {polenConfig.nomeAssistente || 'Pólen'} · {polenConfig.nomeEmpresa || polenConfig.imobiliaria?.nome || 'Imobiliária'}
                    </h4>
                    <span className="whatsapp-barra-status text-[9.5px] text-emerald-200 block">online às {cenario.horario}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-white/80">
                  <Video size={14} />
                  <Phone size={14} />
                  <MoreVertical size={14} />
                </div>
              </div>

              <div
                className="h-[380px] overflow-y-auto p-3 space-y-3"
                style={{
                  backgroundColor: '#0c1317',
                  backgroundImage:
                    'radial-gradient(circle at 50% 50%, rgba(16, 185, 129, 0.05) 0%, transparent 80%)',
                }}
              >
                <div className="text-center my-1 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCenarioAtivo('madrugada')}
                    className={`px-2 py-0.5 rounded text-[9px] font-bold cursor-pointer ${cenarioAtivo === 'madrugada' ? 'bg-[#10b981] text-slate-950' : 'bg-[#182229] text-slate-300'}`}
                  >
                    02:14 Madrugada
                  </button>
                  <button
                    type="button"
                    onClick={() => setCenarioAtivo('qualificacao')}
                    className={`px-2 py-0.5 rounded text-[9px] font-bold cursor-pointer ${cenarioAtivo === 'qualificacao' ? 'bg-[#10b981] text-slate-950' : 'bg-[#182229] text-slate-300'}`}
                  >
                    19:42 Qualificação
                  </button>
                </div>

                {cenario.mensagens.map((msg) => {
                  const ehCliente = msg.autor === 'cliente';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${ehCliente ? 'items-end' : 'items-start'} space-y-1`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl p-2.5 text-[11px] leading-relaxed shadow-sm ${
                          ehCliente
                            ? 'bg-[#005c4b] text-white rounded-tr-none'
                            : 'bg-[#202c33] text-slate-100 rounded-tl-none border border-slate-700/40'
                        }`}
                      >
                        {!ehCliente && (
                          <div className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-[#10b981] mb-1">
                            <Sparkles size={10} /> IA Pólen 24h
                          </div>
                        )}
                        <p data-escuro={ehCliente ? 'titulo' : undefined} className="whitespace-pre-line">{msg.texto}</p>

                        {msg.temCard && msg.imovel && (
                          <div className="mt-2 rounded-xl overflow-hidden bg-[#111b21] border border-slate-700/60 p-2 space-y-1.5">
                            <img
                              src={msg.imovel.foto}
                              alt={msg.imovel.titulo}
                              className="h-24 w-full object-cover rounded-lg"
                            />
                            <div>
                              <span data-escuro="titulo" className="text-[10px] font-black text-white block">{msg.imovel.titulo}</span>
                              <span className="text-[9px] text-slate-300 block">{msg.imovel.detalhes}</span>
                              <span className="text-[10px] font-black text-emerald-400 block mt-0.5">{msg.imovel.valor}</span>
                            </div>
                          </div>
                        )}

                        {msg.seloAgendamento && (
                          <div className="mt-2 rounded-lg bg-emerald-500/20 border border-emerald-400/50 p-2 text-center">
                            <span className="text-[10px] font-black text-emerald-300 flex items-center justify-center gap-1">
                              <CalendarCheck size={12} />
                              {msg.seloAgendamento}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-1 text-[8.5px] mt-1" style={{ color: ehCliente ? '#A7F3D0' : '#94a3b8' }}>
                          <span>{msg.hora}</span>
                          <CheckCheck size={11} className={ehCliente ? 'text-emerald-300' : 'text-[#53bdeb]'} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-[#202c33] p-2 flex items-center gap-2 border-t border-slate-800">
                <div className="flex-1 rounded-full bg-[#2a3942] px-3 py-1.5 text-[10px] text-slate-300">
                  Resposta automática em segundos...
                </div>
                <div className="h-7 w-7 rounded-full bg-[#10b981] flex items-center justify-center text-slate-950 font-bold">
                  <Play size={10} className="fill-current" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── VISÃO: CONFIGURAÇÃO DA ARQUITETURA HÍBRIDA (`polenConfig`) ──────── */}
      {visaoAtiva === 'configuracao' && (
        <div
          className="rounded-3xl border border-emerald-500/30 p-6 md:p-8 shadow-2xl space-y-6 animate-in fade-in duration-300"
          style={{ backgroundColor: '#020408' }}
        >
        <form
          autoComplete="off"
          onSubmit={salvarPolenConfigFirestore}
          className="space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-[#10b981] flex items-center gap-1.5">
                <Settings size={12} /> Core Geral + Camada Específica por Tenant
              </span>
              <h2 className="text-xl md:text-2xl font-black text-white mt-1">
                Configuração da Pólen & Campanhas Ativas
              </h2>
              <p className="polen-subtitulo-externo text-xs text-slate-600 mt-1">
                Personalize dados da imobiliária, lançamento prioritário (Lista VIP) e recursos inteligentes (Dossiê Google Search & Áudio).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Preset da Pólen"
                value={presetSelecionado}
                onChange={(e) => setPresetSelecionado(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs font-bold text-slate-100"
              >
                {POLEN_PRESET_OPTIONS.map((preset) => (
                  <option key={preset.id} value={preset.id}>{preset.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => carregarPreset(presetSelecionado)}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#10b981] transition cursor-pointer"
              >
                <Rocket size={14} />
                Aplicar Preset
              </button>

              <button
                type="submit"
                disabled={salvandoConfig}
                style={{ backgroundColor: '#10b981', color: '#020408' }}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black uppercase tracking-wider transition hover:opacity-90 disabled:opacity-50 cursor-pointer shadow-lg shadow-emerald-500/20"
              >
                {salvandoConfig ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {salvandoConfig ? 'Salvando...' : 'Salvar Configuração'}
              </button>
            </div>
          </div>

          {feedbackConfig && (
            <div className="rounded-xl border border-emerald-500/50 bg-emerald-500/10 p-3.5 text-xs font-bold text-[#10b981] flex items-center gap-2">
              <CheckCircle2 size={16} />
              <span>{feedbackConfig}</span>
            </div>
          )}

          {erroConfig && (
            <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3.5 text-xs font-bold text-amber-300">
              {erroConfig}
            </div>
          )}

          {/* Sub-abas da configuração */}
          <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-4">
            {[
              { id: 'imobiliaria', label: '1. Dados da Imobiliária & Transbordo', icone: Building },
              { id: 'campanha', label: '2. Campanha / Lançamento Ativo', icone: Rocket },
              { id: 'recursos', label: '3. Recursos Inteligentes & Flags', icone: Search },
            ].map((aba) => {
              const Icone = aba.icone;
              const ativa = abaConfigInterna === aba.id;
              return (
                <button
                  key={aba.id}
                  type="button"
                  data-bloco-escuro={!ativa ? 'true' : undefined}
                  onClick={() => setAbaConfigInterna(aba.id)}
                  style={ativa ? { backgroundColor: '#10b981', color: '#020408' } : undefined}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider transition cursor-pointer border ${
                    ativa
                      ? 'border-emerald-400'
                      : 'bg-slate-950 border-slate-800 text-slate-100 hover:border-emerald-500/40'
                  }`}
                >
                  <Icone size={14} />
                  {aba.label}
                </button>
              );
            })}
          </div>

          {/* SUB-ABA 1: DADOS DA IMOBILIÁRIA */}
          {abaConfigInterna === 'imobiliaria' && (
            <div className="space-y-5">
              <div
                data-bloco-escuro="true"
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-950 p-4"
              >
                <div>
                  <span data-escuro="titulo" className="text-xs font-black uppercase text-white block">
                    Atendimento Automático da Pólen
                  </span>
                  <span className="text-[11px] text-slate-300">
                    Quando desativada, o webhook ignora mensagens sem responder no WhatsApp.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    data-bloco-escuro="true"
                    value={polenConfig.provider || 'deepseek'}
                    onChange={(e) => setPolenConfig((p) => ({ ...p, provider: e.target.value }))}
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-slate-100"
                  >
                    <option value="deepseek">Motor: DeepSeek V3 (Fallback Gemini)</option>
                    <option value="gemini">Motor: Google Gemini Flash</option>
                    <option value="groq">Motor: Groq</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setPolenConfig((p) => ({ ...p, ativa: !p.ativa }))}
                    style={polenConfig.ativa ? { backgroundColor: '#10b981', color: '#020408' } : undefined}
                    className={`rounded-xl px-4 py-2 text-xs font-black uppercase cursor-pointer ${
                      polenConfig.ativa ? '' : 'bg-slate-800 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {polenConfig.ativa ? '● Pólen Ativa' : '○ Pausada'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    Nome da Assistente
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.nomeAssistente}
                    onChange={(e) => atualizarNomeAssistente(e.target.value)}
                    placeholder="Pólen"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    Nome da Imobiliária
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.imobiliaria.nome}
                    onChange={(e) => atualizarImobiliaria('nome', e.target.value)}
                    placeholder="Ex: Hubner Imóveis"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    Cidade / UF
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.imobiliaria.cidade}
                    onChange={(e) => atualizarImobiliaria('cidade', e.target.value)}
                    placeholder="Ex: Araguari - MG"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    WhatsApp de Transbordo Principal (Corretor/Plantão)
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.imobiliaria.whatsappTransbordo}
                    onChange={(e) => atualizarImobiliaria('whatsappTransbordo', e.target.value)}
                    placeholder="Ex: 5534988588613"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    WhatsApp Secundário
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.imobiliaria.whatsappSecundario}
                    onChange={(e) => atualizarImobiliaria('whatsappSecundario', e.target.value)}
                    placeholder="Ex: 5534988943810"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    Endereço Completo
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.imobiliaria.endereco}
                    onChange={(e) => atualizarImobiliaria('endereco', e.target.value)}
                    placeholder="Rua Uberaba, 551, Centro - Araguari/MG"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                      CNPJ
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      data-bloco-escuro="true"
                      value={polenConfig.imobiliaria.cnpj}
                      onChange={(e) => atualizarImobiliaria('cnpj', e.target.value)}
                      placeholder="36.366.202/0001-07"
                      className={CLASSE_INPUT_ESCURO}
                    />
                  </div>
                  <div>
                    <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                      Site Oficial
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      data-bloco-escuro="true"
                      value={polenConfig.imobiliaria.site}
                      onChange={(e) => atualizarImobiliaria('site', e.target.value)}
                      placeholder="https://hubnerimoveis.com.br"
                      className={CLASSE_INPUT_ESCURO}
                    />
                  </div>
                </div>
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    Horário de Atendimento Humano
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.imobiliaria.horarioHumano}
                    onChange={(e) => atualizarImobiliaria('horarioHumano', e.target.value)}
                    placeholder="Segunda a sexta das 08h às 18h"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    Tom de Voz Personalizado
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.imobiliaria.tomDeVoz}
                    onChange={(e) => atualizarImobiliaria('tomDeVoz', e.target.value)}
                    placeholder="Acolhedor, próximo, direto e consultivo"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SUB-ABA 2: CAMPANHA / LANÇAMENTO ATIVO */}
          {abaConfigInterna === 'campanha' && (
            <div className="space-y-5">
              <div
                data-bloco-escuro="true"
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-slate-950 p-4"
              >
                <div>
                  <span data-escuro="titulo" className="text-xs font-black uppercase text-white block">
                    Campanha de Lançamento / Lista VIP Prioritária
                  </span>
                  <span className="text-[11px] text-slate-300">
                    Permite qualificar leads de pré-lançamento sem tabela oficial liberada, mesmo quando o catálogo de imóveis avulsos estiver vazio.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => atualizarCampanha('ativa', !polenConfig.campanhaAtiva.ativa)}
                  style={polenConfig.campanhaAtiva.ativa ? { backgroundColor: '#10b981', color: '#020408' } : undefined}
                  className={`rounded-xl px-4 py-2 text-xs font-black uppercase cursor-pointer ${
                    polenConfig.campanhaAtiva.ativa ? '' : 'bg-slate-800 text-slate-200 border border-slate-700'
                  }`}
                >
                  {polenConfig.campanhaAtiva.ativa ? '🚀 Campanha Ativa' : 'Campanha Inativa'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    Nome da Campanha
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.campanhaAtiva.nome}
                    onChange={(e) => atualizarCampanha('nome', e.target.value)}
                    placeholder="Breve Lançamento Realiza Construtora - Araguari"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    Construtora / Incorporadora
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.campanhaAtiva.construtora}
                    onChange={(e) => atualizarCampanha('construtora', e.target.value)}
                    placeholder="Realiza Construtora"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
                <div>
                  <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                    Status Comercial
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    data-bloco-escuro="true"
                    value={polenConfig.campanhaAtiva.status}
                    onChange={(e) => atualizarCampanha('status', e.target.value)}
                    placeholder="Pré-lançamento (Lista VIP aberta)"
                    className={CLASSE_INPUT_ESCURO}
                  />
                </div>
              </div>

              <div>
                <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                  Diferenciais Reais Confirmados (1 item por linha)
                </label>
                <textarea
                  rows={5}
                  autoComplete="off"
                  data-bloco-escuro="true"
                  value={diferenciaisTexto}
                  onChange={(e) => setDiferenciaisTexto(e.target.value)}
                  placeholder="Condomínio fechado de apartamentos em Araguari/MG&#10;A 2 minutos do Supermercado Bahamas"
                  className={`${CLASSE_INPUT_ESCURO} leading-relaxed`}
                />
              </div>

              <div>
                <label className="polen-label-externo block text-[11px] font-black uppercase text-slate-700 mb-1.5">
                  Regra Estrita de Preço & Anti-Alucinação da Campanha
                </label>
                <textarea
                  rows={3}
                  autoComplete="off"
                  data-bloco-escuro="true"
                  value={polenConfig.campanhaAtiva.regraPreco}
                  onChange={(e) => atualizarCampanha('regraPreco', e.target.value)}
                  placeholder="Nunca inventar valores de parcelas, metragem ou entrada..."
                  className={`${CLASSE_INPUT_ESCURO} leading-relaxed`}
                />
              </div>
            </div>
          )}

          {/* SUB-ABA 3: RECURSOS INTELIGENTES & FLAGS FUTURAS */}
          {abaConfigInterna === 'recursos' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                data-bloco-escuro="true"
                className="rounded-2xl border border-slate-800 bg-slate-950 p-4 flex items-start justify-between gap-4"
              >
                <div className="space-y-1">
                  <span data-escuro="titulo" className="text-xs font-black text-white flex items-center gap-1.5">
                    <Database size={14} className="text-[#10b981]" /> Consultar Histórico no CRM (`leads_imobi`)
                  </span>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Reconhece leads que já conversaram antes pelo telefone, evitando repetir perguntas já respondidas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => atualizarRecurso('consultarHistoricoCrm', !polenConfig.recursos.consultarHistoricoCrm)}
                  style={polenConfig.recursos.consultarHistoricoCrm ? { backgroundColor: '#10b981', color: '#020408' } : undefined}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-[10px] font-black uppercase cursor-pointer ${
                    polenConfig.recursos.consultarHistoricoCrm ? '' : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {polenConfig.recursos.consultarHistoricoCrm ? 'Ativo' : 'Inativo'}
                </button>
              </div>

              <div
                data-bloco-escuro="true"
                className="rounded-2xl border border-emerald-500/30 bg-slate-950 p-4 flex items-start justify-between gap-4"
              >
                <div className="space-y-1">
                  <span data-escuro="titulo" className="text-xs font-black text-white flex items-center gap-1.5">
                    <Search size={14} className="text-[#10b981]" /> Enriquecimento Google Search (Background)
                  </span>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Ao coletar nome + sobrenome, monta em segundo plano o dossiê público do cliente para o corretor (uso 100% interno).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => atualizarRecurso('enriquecimentoGoogle', !polenConfig.recursos.enriquecimentoGoogle)}
                  style={polenConfig.recursos.enriquecimentoGoogle ? { backgroundColor: '#10b981', color: '#020408' } : undefined}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-[10px] font-black uppercase cursor-pointer ${
                    polenConfig.recursos.enriquecimentoGoogle ? '' : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {polenConfig.recursos.enriquecimentoGoogle ? 'Ativo' : 'Inativo'}
                </button>
              </div>

              <div
                data-bloco-escuro="true"
                className="rounded-2xl border border-slate-800 bg-slate-950 p-4 flex items-start justify-between gap-4"
              >
                <div className="space-y-1">
                  <span data-escuro="titulo" className="text-xs font-black text-white flex items-center gap-1.5">
                    <Volume2 size={14} className="text-[#10b981]" /> Transcrever Áudio Recebido (Flag Preparada)
                  </span>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Quando ativado, encaminha mídias de áudio de clientes para transcrição multimodal antes da resposta.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => atualizarRecurso('transcreverAudioRecebido', !polenConfig.recursos.transcreverAudioRecebido)}
                  style={polenConfig.recursos.transcreverAudioRecebido ? { backgroundColor: '#10b981', color: '#020408' } : undefined}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-[10px] font-black uppercase cursor-pointer ${
                    polenConfig.recursos.transcreverAudioRecebido ? '' : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {polenConfig.recursos.transcreverAudioRecebido ? 'Ativo' : 'Desligado'}
                </button>
              </div>

              <div
                data-bloco-escuro="true"
                className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-2.5"
              >
                <span data-escuro="titulo" className="text-xs font-black text-white flex items-center gap-1.5">
                  <Volume2 size={14} className="text-[#10b981]" /> Política de Resposta em Áudio (TTS Futuro)
                </span>
                <select
                  data-bloco-escuro="true"
                  value={polenConfig.recursos.responderComAudio}
                  onChange={(e) => atualizarRecurso('responderComAudio', e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-slate-100 focus:border-[#10b981] outline-none"
                >
                  {OPCOES_RESPONDER_AUDIO.map((op) => (
                    <option key={op} value={op}>
                      {LABELS_AUDIO[op] || op}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </form>

          {/* Simulador embarcado logo abaixo (fora do <form> para o Enter enviar apenas no chat) */}
          <div className="pt-6 border-t border-slate-800">
            <div className="mb-4 text-center max-w-xl mx-auto space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#10b981]">
                Teste em Tempo Real da Configuração Acima
              </span>
              <h3 className="text-lg font-black text-white">
                Valide o Fluxo da Pólen ({polenConfigSimulador.nomeEmpresa || polenConfigSimulador.imobiliaria.nome || 'Imobiliária'})
              </h3>
              <p className="polen-subtitulo-externo text-xs text-slate-600">
                Converse abaixo para validar em tempo real os diferenciais da campanha, a coleta do nome completo e o resumo de transbordo.
              </p>
            </div>
            <SimuladorPolen
              catalogoImoveis={catalogoImoveis}
              nomeImobiliaria={polenConfigSimulador.nomeEmpresa || polenConfigSimulador.imobiliaria.nome || dadosOficina?.nome || 'Sua Imobiliária'}
              nomeCorretor={dadosOficina?.nomeResponsavel || 'Corretor'}
              polenConfig={polenConfigSimulador}
              liberado={liberado}
              onAbrirPlanos={onAbrirPlanos}
              onAbrirCaptacao={onAbrirCaptacao}
            />
          </div>
        </div>
      )}

      {/* ─── VISÃO: ATIVAÇÃO OFICIAL PÓS-CONTRATAÇÃO ────────── */}
      {visaoAtiva === 'conexao' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-xs font-bold text-slate-200 flex items-center gap-2">
              <ShieldCheck size={16} className="text-[#10b981]" />
              Ativação Oficial da IA Pólen no WhatsApp da sua Imobiliária
            </span>
            <button
              type="button"
              onClick={() => setVisaoAtiva('simulador')}
              className="text-xs text-[#10b981] font-bold hover:underline cursor-pointer"
            >
              ← Voltar ao Simulador de Atendimento
            </button>
          </div>

          <div
            className="rounded-3xl border border-emerald-500/30 p-6 md:p-8 shadow-2xl relative overflow-hidden"
            style={{ backgroundColor: '#020408' }}
          >
            <div className="max-w-3xl mx-auto space-y-6">
              <div className="text-center space-y-2">
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-black uppercase tracking-wider text-[#10b981]">
                  Webhook REST Oficial: /api/polen-webhook
                </span>
                <h3 className="text-xl md:text-2xl font-black text-white">
                  Como funciona a ativação da Pólen no seu número
                </h3>
                <p className="polen-subtitulo-externo text-xs md:text-sm text-slate-600 leading-relaxed">
                  O conector OpenBot / WhatsApp aponta para <code className="text-[#10b981] font-bold">/api/polen-webhook?oficinaId={oficinaEfetivaId || 'hubner_imoveis'}</code>, aplicando automaticamente o seu <code className="text-[#10b981] font-bold">polenConfig</code> salvo no Firestore.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div data-bloco-escuro="true" className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[#10b981] font-black text-sm flex items-center justify-center">
                    1
                  </div>
                  <h4 data-escuro="titulo" className="text-sm font-black text-white">Configuração do Tenant</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Configure imobiliária, WhatsApp de transbordo e campanha ativa na aba Configurar Pólen.
                  </p>
                </div>

                <div data-bloco-escuro="true" className="p-5 rounded-2xl bg-slate-950 border border-emerald-500/30 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-[#10b981] text-slate-950 font-black text-sm flex items-center justify-center shadow-lg shadow-emerald-500/20">
                    2
                  </div>
                  <h4 className="text-sm font-black text-[#10b981]">Pareamento Seguro</h4>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    Conectamos o número oficial da imobiliária com token validado em tempo constante.
                  </p>
                </div>

                <div data-bloco-escuro="true" className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[#10b981] font-black text-sm flex items-center justify-center">
                    3
                  </div>
                  <h4 data-escuro="titulo" className="text-sm font-black text-white">Dossiê & Transbordo 24H</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Leads qualificados entram no Funil de Vendas com dossiê Google Search pronto para o corretor.
                  </p>
                </div>
              </div>

              <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={handleQueroPolen}
                  style={{ backgroundColor: '#10b981', color: '#020408' }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-7 py-4 text-xs font-black uppercase tracking-wider transition shadow-xl shadow-emerald-500/25 cursor-pointer"
                >
                  Quero Ativar a Pólen no Meu WhatsApp →
                </button>

                <button
                  type="button"
                  data-bloco-escuro="true"
                  onClick={() => setVisaoAtiva('configuracao')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-700 px-6 py-4 text-xs font-black uppercase tracking-wider text-slate-100 transition cursor-pointer"
                >
                  Abrir Configuração da Pólen
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── VISÃO: GRÁFICO DE CONVERSÃO & SIMULADOR DO COMPRADOR ──────── */}
      {(visaoAtiva === 'simulador' || visaoAtiva === 'whatsapp_hub' || visaoAtiva === 'secretaria') && (
        <div className="space-y-8">
          <div
            className="rounded-3xl border border-emerald-500/25 p-6 shadow-2xl space-y-6"
            style={{ backgroundColor: '#020408' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-[#10b981] flex items-center gap-1.5">
                  <TrendingUp size={12} /> Desempenho Operacional 24 Horas
                </span>
                <h3 className="text-base md:text-lg font-black text-white mt-1">
                  Atendimentos por Turno & Esteira Comercial
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs font-black text-amber-300">
                  🔥 {metricas.pctForaComercial}% dos leads atendidos fora do horário comercial
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <h4 className="polen-label-externo text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                  <Clock size={14} className="text-[#10b981]" />
                  Volume de Atendimento por Horário
                </h4>
                <div className="space-y-3">
                  {metricas.turnos.map((t) => {
                    const IconeTurno = t.icone;
                    return (
                      <div
                        key={t.id}
                        data-bloco-escuro="true"
                        className="space-y-1.5 p-3.5 rounded-2xl border border-slate-800 bg-slate-950"
                      >
                        <div className="flex justify-between items-center text-xs">
                          <span data-escuro="titulo" className="text-white font-bold flex items-center gap-2">
                            <IconeTurno size={14} className={t.destaque ? 'text-amber-400' : 'text-emerald-400'} />
                            {t.nome}
                          </span>
                          <span className={`font-black ${t.destaque ? 'text-amber-300' : 'text-emerald-400'}`}>
                            {t.pct}% {t.destaque && '★ Madrugada'}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-800/80 overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${t.cor} transition-all duration-700`}
                            style={{ width: `${t.pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div
                data-bloco-escuro="true"
                className="lg:col-span-5 flex flex-col justify-between p-5 rounded-2xl border border-emerald-500/20 bg-slate-950"
              >
                <div className="space-y-4">
                  <h4 data-escuro="titulo" className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
                    <CalendarCheck size={14} className="text-[#10b981]" />
                    Funil da Esteira Comercial no WhatsApp
                  </h4>

                  <div className="space-y-3">
                    <div data-bloco-escuro="true" className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Users size={16} className="text-slate-300" />
                        <span className="text-xs font-bold text-slate-100">Mensagens Recebidas</span>
                      </div>
                      <span data-escuro="titulo" className="text-sm font-black text-white">{metricas.totalLeads}</span>
                    </div>

                    <div data-bloco-escuro="true" className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/30 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 size={16} className="text-[#10b981]" />
                        <span className="text-xs font-bold text-slate-100">Interessados Qualificados</span>
                      </div>
                      <span className="text-sm font-black text-[#10b981]">{metricas.qualificados} <span className="text-[10px] text-slate-300 font-normal">(69%)</span></span>
                    </div>

                    <div data-bloco-escuro="true" className="p-3.5 rounded-xl bg-slate-950 border border-emerald-400/40 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <CalendarCheck size={16} className="text-emerald-300" />
                        <span className="text-xs font-bold text-slate-100">Visitas Agendadas</span>
                      </div>
                      <span className="text-sm font-black text-[#10b981]">{metricas.agendadas} <span className="text-[10px] text-slate-300 font-normal">(25%)</span></span>
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-[11px] text-slate-300 leading-relaxed border-t border-slate-800 pt-3">
                  A Pólen filtra compradores descompromissados e entrega para sua equipe apenas quem tem perfil e horário confirmado para visita.
                </p>
              </div>
            </div>
          </div>

          {/* SIMULADOR INTERATIVO DO COMPRADOR */}
          <div
            className="rounded-3xl border border-slate-800 p-6 md:p-8 shadow-2xl"
            style={{ backgroundColor: '#020408' }}
          >
            <div className="mb-6 text-center max-w-xl mx-auto space-y-2">
              <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-black uppercase tracking-wider text-[#10b981]">
                Simulação Direta · Catálogo Real & Campanhas Ativas
              </span>
              <h3 className="text-xl md:text-2xl font-black text-white">
                Simulador de Atendimento ao Comprador
              </h3>
              <p className="polen-subtitulo-externo text-xs text-slate-600">
                Faça perguntas como se fosse um cliente interessado em um imóvel ou pré-lançamento. A Pólen responde com base no catálogo e no <code className="text-[#10b981] font-bold">polenConfig</code> ativo.
              </p>
            </div>

            <SimuladorPolen
              catalogoImoveis={catalogoImoveis}
              nomeImobiliaria={polenConfigSimulador.nomeEmpresa || polenConfigSimulador.imobiliaria.nome || dadosOficina?.nome || 'Sua Imobiliária'}
              nomeCorretor={dadosOficina?.nomeResponsavel || 'Corretor'}
              polenConfig={polenConfigSimulador}
              liberado={liberado}
              onAbrirPlanos={onAbrirPlanos}
              onAbrirCaptacao={onAbrirCaptacao}
            />
          </div>

          {childrenMap?.[visaoAtiva] || null}
        </div>
      )}

      {onAbrirCopiloto && (
        <div className="text-center pt-2">
          <button
            type="button"
            onClick={onAbrirCopiloto}
            className="polen-subtitulo-externo inline-flex items-center gap-1.5 rounded-full border border-slate-700/40 bg-white/[0.02] px-3.5 py-1.5 text-[10.5px] font-bold text-slate-600 transition-all hover:text-[#10b981]"
          >
            <Zap size={12} />
            Abrir Hermes Copiloto
          </button>
        </div>
      )}
    </div>
  );
}
