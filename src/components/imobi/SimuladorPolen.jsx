/**
 * src/components/imobi/SimuladorPolen.jsx — telemóvel interativo da Pólen.
 * ============================================================================
 * Recursos de realismo comercial e estabilidade:
 *   1. Janela de debounce humano de 5000ms: agrupa mensagens picadas enviadas
 *      em sequência (ex.: "oi" + "quero saber do apê") em um único turno antes
 *      de responder.
 *   2. Ritmo verdadeiramente humano pós-debounce:
 *        - 2500ms em "online no WhatsApp" (simulando leitura da mensagem);
 *        - 4500ms em "digitando..." + balão animado de 3 pontinhos antes do 1º balão;
 *        - Se houver 2º+ balão: pausa de 800ms em "online no WhatsApp" + 4000ms
 *          em "digitando..." antes de soltar o próximo balão.
 *   3. Pílulas contextuais por turno olhando a última pergunta enviada pela Pólen +
 *      botão discreto para ocultar/mostrar sugestões em gravações de tela.
 *   4. Persistência em `sessionStorage` para não perder o fio da conversa.
 * ============================================================================
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Eye, EyeOff, Rocket, RotateCcw, Send, Sparkles } from 'lucide-react';
import { cabecalhosIA } from '../../lib/aiAuth';
import {
  ACOES_POLEN,
  AVISO_CATALOGO_VAZIO,
  AVISO_SEM_DISPONIVEIS,
  descreverHandoff,
  filtrarCatalogoDisponivel,
  responderSofiaSimulacao,
} from '../../lib/simuladorSofia';
import {
  DEBOUNCE_CLIENTE_POLEN_MS,
  DIGITANDO_PRIMEIRO_BALAO_MS,
  DIGITANDO_SEGUNDO_BALAO_MS,
  LEITURA_ONLINE_POLEN_MS,
  PAUSA_ONLINE_ENTRE_BALOES_MS,
  quebrarEmBaloesWhatsApp,
  resolverSugestoesContextuais,
} from '../../agent/sofiaPrompt';
import { obterRespostaRapida0Tokens } from '../../data/cerebroPolen';
import { LIMITE_DEMO, podeUsarDemo, registrarUsoDemo, restantesDemo } from '../../lib/limiteDemo';

/** Saudação fixa: é a única frase do fio que não vem da IA. */
export const SAUDACAO_POLEN_SIMULACAO =
  'Olá! Sou a Pólen, secretária comercial 24h da sua imobiliária no WhatsApp. Teste como se fosse um cliente interessado em um imóvel — posso tirar dúvidas sobre valores, condomínio, localização e agendar visitas com base no seu catálogo real.';

const CHAVE_CHAT_SESSION = 'expressimobi:polenChatSessao';
const CHAVE_OCULTAR_SUGESTOES = 'expressimobi:polenOcultarSugestoes';

function horaAgora() {
  try {
    return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

const historicoInicial = (polenConfig) => {
  const campAtiva = polenConfig?.campanhaAtiva?.ativa && polenConfig?.campanhaAtiva?.nome;
  const nomeImob = polenConfig?.imobiliaria?.nome;
  const nomeAssistente = polenConfig?.nomeAssistente || 'Pólen';
  const saudacao = campAtiva
    ? `Olá! Sou ${nomeAssistente}, secretária 24h da ${nomeImob || 'sua imobiliária'}. Campanha ativa detectada: "${polenConfig.campanhaAtiva.nome}". Teste como comprador perguntando sobre o lançamento, MCMV ou imóveis da carteira!`
    : nomeAssistente === 'Pólen'
      ? SAUDACAO_POLEN_SIMULACAO
      : SAUDACAO_POLEN_SIMULACAO.replaceAll('Pólen', nomeAssistente);
  return [{ autor: 'ia', texto: saudacao, hora: horaAgora() }];
};

function lerSessaoSalva() {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const bruto = sessionStorage.getItem(CHAVE_CHAT_SESSION);
    if (!bruto) return null;
    const obj = JSON.parse(bruto);
    if (Array.isArray(obj?.historico) && obj.historico.length > 0) return obj;
  } catch {
    /* sessionStorage indisponível */
  }
  return null;
}

export default function SimuladorPolen({
  catalogoImoveis = [],
  nomeImobiliaria = '',
  nomeCorretor = '',
  polenConfig = null,
  liberado = false,
  onAbrirPlanos = null,
  onAbrirCaptacao = null,
  className = '',
}) {
  const sessaoInicial = useMemo(() => lerSessaoSalva(), []);

  const [msg, setMsg] = useState('');
  const [historico, setHistorico] = useState(
    () => sessaoInicial?.historico || historicoInicial(polenConfig),
  );
  const [aguardandoDebounce, setAguardandoDebounce] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [digitando, setDigitando] = useState(false);
  const [erro, setErro] = useState('');
  const [gatilho, setGatilho] = useState(() => sessaoInicial?.gatilho || null);
  const [ultimoRetorno, setUltimoRetorno] = useState(() => sessaoInicial?.ultimoRetorno || null);
  const [restantes, setRestantes] = useState(() => restantesDemo('polen'));
  const [mostrarSugestoes, setMostrarSugestoes] = useState(() => {
    try {
      return typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(CHAVE_OCULTAR_SUGESTOES) !== '1'
        : true;
    } catch {
      return true;
    }
  });

  const conversaRef = useRef(null);
  const sessaoRef = useRef(0);
  const timersRef = useRef(new Set());
  const debounceTimerRef = useRef(null);
  const filaMensagensRef = useRef([]);
  const historicoPreRajadaRef = useRef(null);
  const historicoAtualRef = useRef(historico);
  const ultimoRetornoRef = useRef(ultimoRetorno);

  useEffect(() => {
    historicoAtualRef.current = historico;
  }, [historico]);

  useEffect(() => {
    ultimoRetornoRef.current = ultimoRetorno;
  }, [ultimoRetorno]);

  // Persiste a sessão ativa do chat contra qualquer re-render externo
  useEffect(() => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(
          CHAVE_CHAT_SESSION,
          JSON.stringify({ historico, gatilho, ultimoRetorno }),
        );
      }
    } catch {
      /* sessionStorage indisponível */
    }
  }, [historico, gatilho, ultimoRetorno]);

  const limparTimers = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current.clear();
  }, []);

  useEffect(() => () => {
    sessaoRef.current += 1;
    limparTimers();
  }, [limparTimers]);

  const aguardar = useCallback((ms) => new Promise((resolve) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      resolve();
    }, ms);
    timersRef.current.add(id);
  }), []);

  const campanhaAtiva = Boolean(polenConfig?.campanhaAtiva?.ativa);

  const acoesRapidas = useMemo(
    () =>
      resolverSugestoesContextuais({
        historico,
        leadData: ultimoRetorno?.leadData || null,
        campanhaAtiva,
        fallbackPadrao: ACOES_POLEN,
      }),
    [historico, ultimoRetorno, campanhaAtiva],
  );

  const alternarSugestoes = useCallback(() => {
    setMostrarSugestoes((prev) => {
      const novo = !prev;
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(CHAVE_OCULTAR_SUGESTOES, novo ? '0' : '1');
        }
      } catch {
        /* sessionStorage indisponível */
      }
      return novo;
    });
  }, []);

  const disponiveis = useMemo(
    () => filtrarCatalogoDisponivel(Array.isArray(catalogoImoveis) ? catalogoImoveis : []),
    [catalogoImoveis],
  );
  const totalCadastrado = Array.isArray(catalogoImoveis) ? catalogoImoveis.length : 0;
  const bloqueado = !liberado && restantes <= 0;
  const podeFalar = !bloqueado;

  const rolarParaFim = useCallback(() => {
    try {
      const caixa = conversaRef.current;
      if (caixa) caixa.scrollTo({ top: caixa.scrollHeight, behavior: 'smooth' });
    } catch {
      /* ambiente sem layout (SSR/teste) */
    }
  }, []);

  useEffect(() => {
    rolarParaFim();
  }, [historico, digitando, enviando, aguardandoDebounce, erro, rolarParaFim]);

  /**
   * Entrega os balões sequenciais após a leitura inicial de 2500ms e os 4500ms
   * de digitação do 1º balão:
   *   - Solta o 1º balão e volta o status para "online no WhatsApp";
   *   - Se houver 2º+ balão: faz pausa de 800ms em "online no WhatsApp", liga
   *     "digitando..." + 3 pontinhos por 4000ms e solta o balão seguinte.
   */
  const entregarBaloesEmCadencia = useCallback(
    async (textoCompleto, idSessao) => {
      const baloes = quebrarEmBaloesWhatsApp(textoCompleto);
      if (!baloes.length || sessaoRef.current !== idSessao) return;

      setDigitando(false);
      setHistorico((prev) => [...prev, { autor: 'ia', texto: baloes[0], hora: horaAgora() }]);

      for (let i = 1; i < baloes.length; i += 1) {
        // Pausa natural de 800ms em "online no WhatsApp" entre os balões
        await aguardar(PAUSA_ONLINE_ENTRE_BALOES_MS);
        if (sessaoRef.current !== idSessao) return;

        // Liga "digitando..." + balão de 3 pontinhos por 4000ms antes do próximo balão
        setDigitando(true);
        await aguardar(DIGITANDO_SEGUNDO_BALAO_MS);
        if (sessaoRef.current !== idSessao) return;

        setDigitando(false);
        setHistorico((prev) => [...prev, { autor: 'ia', texto: baloes[i], hora: horaAgora() }]);
      }
    },
    [aguardar],
  );

  /**
   * Dispara a rotina humana após 5000ms sem novas mensagens do cliente:
   *   1. 2500ms em "online no WhatsApp" (simulando leitura da mensagem);
   *   2. 4500ms em "digitando..." + 3 pontinhos antes do 1º balão (a chamada /api/ai
   *      roda em paralelo desde o início da leitura para não somar latência de rede);
   *   3. 800ms em "online" + 4000ms em "digitando..." para cada balão adicional.
   */
  const processarRajadaAgrupada = useCallback(
    async (idSessao) => {
      const rajada = filaMensagensRef.current.splice(0);
      const historicoBase = historicoPreRajadaRef.current || [];
      historicoPreRajadaRef.current = null;
      setAguardandoDebounce(false);

      const mensagemAgrupada = rajada.join('\n').trim();
      if (!mensagemAgrupada || sessaoRef.current !== idSessao) return;

      const imovelRef = disponiveis[0] || null;
      const resposta0Tokens = !campanhaAtiva && imovelRef
        ? obterRespostaRapida0Tokens({
            mensagem: mensagemAgrupada,
            imovel: imovelRef,
            nomeImobiliaria: polenConfig?.imobiliaria?.nome || nomeImobiliaria,
            nomeCorretor,
          })
        : null;

      if (!resposta0Tokens && !podeUsarDemo('polen', { liberado })) {
        setRestantes(0);
        setErro(
          `Você usou as ${LIMITE_DEMO} mensagens gratuitas de demonstração da Pólen. Contrate o módulo de atendimento 24h para falar com ela sem limite.`,
        );
        return;
      }

      // Fase 1: mantém "online no WhatsApp" (digitando = false) por 2500ms simulando leitura,
      // enquanto já inicia a requisição ao backend em paralelo.
      setEnviando(true);
      setDigitando(false);

      const promessaResultado = (async () => {
        if (resposta0Tokens) {
          return { ok: true, texto: resposta0Tokens, local0Tokens: true };
        }
        const cabecalhos = await cabecalhosIA();
        const leadPrevio = ultimoRetornoRef.current?.leadData
          ? { leadData: ultimoRetornoRef.current.leadData }
          : null;

        return responderSofiaSimulacao({
          mensagem: mensagemAgrupada,
          historico: historicoBase,
          catalogoImoveis,
          nomeImobiliaria: polenConfig?.imobiliaria?.nome || nomeImobiliaria,
          nomeCorretor,
          polenConfig,
          leadExistente: leadPrevio,
          cabecalhos,
        });
      })();

      try {
        await aguardar(LEITURA_ONLINE_POLEN_MS);
        if (sessaoRef.current !== idSessao) return;

        // Fase 2: liga "digitando..." + 3 pontinhos por 4500ms antes do 1º balão
        setDigitando(true);
        const [resultado] = await Promise.all([
          promessaResultado,
          aguardar(DIGITANDO_PRIMEIRO_BALAO_MS),
        ]);

        if (sessaoRef.current !== idSessao) return;

        if (!resultado.ok) {
          setDigitando(false);
          setErro(resultado.erro);
          return;
        }

        if (resultado.local0Tokens) {
          await entregarBaloesEmCadencia(resultado.texto, idSessao);
          return;
        }

        if (!liberado) {
          registrarUsoDemo('polen');
          setRestantes(restantesDemo('polen'));
        }

        await entregarBaloesEmCadencia(resultado.texto, idSessao);
        if (sessaoRef.current !== idSessao) return;

        setGatilho(descreverHandoff(resultado.gatilho));
        setUltimoRetorno({
          leadData: resultado.leadData || null,
          resumoPolen: resultado.resumoPolen || {
            nomeCompleto: resultado.leadData?.nomeCompleto || '',
            objetivo: resultado.leadData?.objetivo || '',
            perfil: resultado.leadData?.perfil || resultado.leadData?.mentalidade || '',
            regiao: resultado.leadData?.bairro || '',
            dossiePublico: null,
          },
          shouldHandoff: Boolean(resultado.shouldHandoff),
          handoffSummary: resultado.handoffSummary || '',
          provider: resultado.provider || '',
        });
      } catch (e) {
        if (sessaoRef.current === idSessao) {
          setDigitando(false);
          setErro(e?.message || 'Falha inesperada ao chamar a Pólen.');
        }
      } finally {
        if (sessaoRef.current === idSessao) {
          setDigitando(false);
          setEnviando(false);
        }
      }
    },
    [
      aguardar,
      campanhaAtiva,
      catalogoImoveis,
      disponiveis,
      entregarBaloesEmCadencia,
      liberado,
      nomeCorretor,
      nomeImobiliaria,
      polenConfig,
    ],
  );

  /**
   * Enfileira cada mensagem do cliente imediatamente na tela e (re)inicia o
   * debounce humano de 5000ms para agrupar mensagens picadas.
   */
  const enviar = useCallback(
    (mensagemBruta) => {
      const mensagem = String(mensagemBruta || '').trim();
      if (!mensagem || enviando) return;

      if (!podeUsarDemo('polen', { liberado })) {
        setRestantes(0);
        setErro(
          `Você usou as ${LIMITE_DEMO} mensagens gratuitas de demonstração da Pólen. Contrate o módulo de atendimento 24h para falar com ela sem limite.`,
        );
        return;
      }

      if (filaMensagensRef.current.length === 0) {
        historicoPreRajadaRef.current = historicoAtualRef.current;
      }
      filaMensagensRef.current.push(mensagem);

      setMsg('');
      setErro('');
      setGatilho(null);
      setAguardandoDebounce(true);
      setHistorico((prev) => [...prev, { autor: 'cliente', texto: mensagem, hora: horaAgora() }]);

      // Cancela o timer anterior se o usuário mandou outra mensagem dentro dos 5s
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      const idSessao = sessaoRef.current + 1;
      sessaoRef.current = idSessao;

      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        processarRajadaAgrupada(idSessao);
      }, DEBOUNCE_CLIENTE_POLEN_MS);
    },
    [enviando, liberado, processarRajadaAgrupada],
  );

  const reiniciar = useCallback(() => {
    sessaoRef.current += 1;
    limparTimers();
    filaMensagensRef.current = [];
    historicoPreRajadaRef.current = null;
    setAguardandoDebounce(false);
    setEnviando(false);
    setDigitando(false);
    setMsg('');
    setErro('');
    setGatilho(null);
    setUltimoRetorno(null);
    const inicial = historicoInicial(polenConfig);
    setHistorico(inicial);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(CHAVE_CHAT_SESSION);
      }
    } catch {
      /* sessionStorage indisponível */
    }
  }, [limparTimers, polenConfig]);

  const mensagensFeitas = Math.min(Math.max(0, LIMITE_DEMO - restantes), LIMITE_DEMO);

  return (
    <div className={className}>
      {/* Barra de controle do simulador (fora do telemóvel) */}
      <div className="mx-auto mb-2 flex w-full max-w-[340px] flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {!liberado && (
            <span
              data-bloco-escuro="true"
              data-escuro="titulo"
              title="Mensagens gratuitas de demonstração neste navegador"
              className="rounded-md border border-slate-700 bg-[#020408] px-2 py-0.5 text-[10px] font-bold text-white"
            >
              {mensagensFeitas}/{LIMITE_DEMO} mensagens grátis
            </span>
          )}
          <span
            data-bloco-escuro="true"
            title={
              disponiveis.length === totalCadastrado
                ? 'Catálogo enviado à Pólen'
                : 'Vendidos, alugados e inativos não são enviados à Pólen'
            }
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#020408] px-2 py-0.5 text-[10px] font-bold text-slate-100"
          >
            <Building2 size={10} /> {disponiveis.length}/{totalCadastrado}
          </span>
          {campanhaAtiva && (
            <span
              title={`Campanha ativa: ${polenConfig?.campanhaAtiva?.nome || 'Lista VIP'}`}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-[#10b981]"
            >
              <Rocket size={10} /> VIP
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            data-bloco-escuro="true"
            onClick={alternarSugestoes}
            title={mostrarSugestoes ? 'Ocultar sugestões rápidas para gravação limpa' : 'Mostrar sugestões rápidas'}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-[#020408] px-2 py-0.5 text-[10px] font-bold text-slate-300 transition hover:border-emerald-500 hover:text-emerald-400"
          >
            {mostrarSugestoes ? <EyeOff size={10} /> : <Eye size={10} />}
            <span>{mostrarSugestoes ? 'Ocultar dicas' : 'Dicas'}</span>
          </button>

          <button
            type="button"
            data-bloco-escuro="true"
            onClick={reiniciar}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-[#020408] px-2 py-0.5 text-[10px] font-bold text-slate-100 transition hover:border-emerald-500 hover:text-emerald-400"
          >
            <RotateCcw size={10} /> Reiniciar
          </button>
        </div>
      </div>

      {/* Telemóvel */}
      <div className="relative mx-auto flex h-[560px] w-full max-w-[340px] flex-col overflow-hidden rounded-[2.5rem] border-[6px] border-zinc-900 bg-zinc-950 shadow-2xl">
        <div
          className="absolute left-1/2 top-0 z-20 h-6 w-28 -translate-x-1/2 rounded-b-2xl"
          style={{ backgroundColor: '#0b1220' }}
        />

        {/* Barra de topo (estilo WhatsApp) */}
        <div className="whatsapp-barra relative z-10 flex shrink-0 items-center gap-3 bg-[#075E54] px-4 pb-3 pt-7">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-emerald-300/40 bg-zinc-900 shadow-sm">
            <img
              src="/images/avatar-polen.png"
              onError={(e) => { e.currentTarget.src = '/images/avatar-polen.svg'; }}
              alt="Pólen"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h5 className="whatsapp-barra-titulo truncate text-xs font-bold text-white">
              IA {polenConfig?.nomeAssistente || 'Pólen'} · {polenConfig?.nomeEmpresa || polenConfig?.imobiliaria?.nome || '24h'}
            </h5>
            <span
              className={
                digitando
                  ? 'whatsapp-barra-digitando block text-[10px] font-extrabold text-[#4ade80] transition-colors'
                  : 'whatsapp-barra-status block text-[10px] text-emerald-200 transition-colors'
              }
            >
              {digitando ? 'digitando...' : 'online no WhatsApp'}
            </span>
          </div>
          {(gatilho || ultimoRetorno?.shouldHandoff) && (
            <span
              title={gatilho?.motivo ? `Motivo interno: ${gatilho.motivo}` : 'Transbordo comercial acionado'}
              className="shrink-0 rounded-md border border-amber-300/50 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-amber-100"
            >
              ⚡ handoff
            </span>
          )}
        </div>

        {/* Conversa */}
        <div ref={conversaRef} className="flex-1 space-y-2.5 overflow-y-auto bg-[#E5DDD5] p-3">
          {historico.map((m, idx) => (
            <div
              key={idx}
              className={
                m.autor === 'cliente'
                  ? 'ml-auto max-w-[85%] whitespace-pre-line rounded-lg rounded-tr-none bg-[#DCF8C6] px-2.5 py-2 text-[11px] leading-relaxed text-zinc-800 shadow-sm animate-in fade-in duration-200'
                  : 'max-w-[88%] whitespace-pre-line rounded-lg rounded-tl-none bg-white px-2.5 py-2 text-[11px] leading-relaxed text-zinc-800 shadow-sm animate-in fade-in slide-in-from-bottom-1 duration-200'
              }
            >
              {m.autor === 'ia' && (
                <span className="mb-1 flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-emerald-700">
                  <Sparkles size={9} /> Pólen
                </span>
              )}
              {m.texto}
              <span className="mt-1 block text-right text-[9px] text-zinc-500">{m.hora || ''}</span>
            </div>
          ))}

          {/* Balão animado com três pontinhos pulsando */}
          {digitando && (
            <div
              role="status"
              aria-label="Pólen está digitando…"
              className="inline-flex items-center gap-1.5 rounded-2xl rounded-tl-none bg-white px-3.5 py-2.5 shadow-sm animate-in fade-in duration-150"
            >
              <span className="sr-only">Pólen está digitando…</span>
              <span
                className="h-2 w-2 rounded-full bg-emerald-600/80 animate-bounce"
                style={{ animationDelay: '0ms', animationDuration: '900ms' }}
              />
              <span
                className="h-2 w-2 rounded-full bg-emerald-600/80 animate-bounce"
                style={{ animationDelay: '180ms', animationDuration: '900ms' }}
              />
              <span
                className="h-2 w-2 rounded-full bg-emerald-600/80 animate-bounce"
                style={{ animationDelay: '360ms', animationDuration: '900ms' }}
              />
            </div>
          )}

          {erro && (
            <div className="mx-auto max-w-[92%] rounded-xl border border-amber-500/60 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-900">
              {erro}
            </div>
          )}

          {disponiveis.length === 0 && !campanhaAtiva && (
            <div className="mx-auto max-w-[92%] space-y-1.5 rounded-xl border border-amber-500/60 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-900">
              <p>{totalCadastrado ? AVISO_SEM_DISPONIVEIS : AVISO_CATALOGO_VAZIO}</p>
              {onAbrirCaptacao && (
                <button
                  type="button"
                  onClick={onAbrirCaptacao}
                  className="cursor-pointer rounded-lg border border-amber-600/60 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-amber-900 transition hover:bg-amber-100"
                >
                  Cadastrar primeiro imóvel →
                </button>
              )}
            </div>
          )}

          {bloqueado && (
            <div
              data-bloco-escuro="true"
              className="mx-auto max-w-[92%] space-y-2 rounded-xl border border-emerald-500/50 bg-[#020408] p-3 text-[10.5px] leading-relaxed text-slate-100 shadow-lg"
            >
              <p className="flex items-center gap-1.5 font-black uppercase tracking-wide text-[#10b981]">
                <Sparkles size={12} /> Veja a Pólen em ação 24 horas
              </p>
              <p className="text-slate-200">
                Veja como ela atende seus clientes às 2h da manhã e entrega a visita agendada na sua agenda.
              </p>
              {onAbrirPlanos && (
                <button
                  type="button"
                  onClick={onAbrirPlanos}
                  className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 py-2 text-center text-[10px] font-black uppercase tracking-wider text-slate-950 transition hover:opacity-90 shadow-md shadow-emerald-500/20"
                >
                  Quero a Pólen no meu WhatsApp →
                </button>
              )}
            </div>
          )}

        </div>

        {/* Pílulas de sugestão contextuais por turno (ocultáveis para gravações) */}
        {mostrarSugestoes && (
          <div className="flex shrink-0 gap-1.5 overflow-x-auto border-t border-black/10 bg-[#ECE5DD] px-2 py-1.5">
            {acoesRapidas.map((acao) => (
              <button
                key={acao.key}
                type="button"
                disabled={!podeFalar || enviando}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  enviar(acao.pergunta);
                }}
                className="shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-[#075E54]/40 bg-white px-2.5 py-1 text-[10px] font-bold text-[#075E54] transition hover:bg-[#DCF8C6] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {acao.rotulo}
              </button>
            ))}
          </div>
        )}

        {/* Campo de digitação (permanece livre durante os 5s de debounce para agrupar mensagens picadas) */}
        <div
          role="group"
          aria-label="Enviar mensagem no simulador da Pólen"
          className="flex shrink-0 items-center gap-2 border-t border-black/10 bg-[#F0F0F0] px-2 py-2 pb-3"
        >
          <input
            type="text"
            autoComplete="off"
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                if (podeFalar && !enviando && msg.trim()) {
                  enviar(msg);
                }
              }
            }}
            disabled={!podeFalar || enviando}
            placeholder={
              aguardandoDebounce
                ? 'Pode complementar a mensagem…'
                : 'Escreva como o cliente…'
            }
            aria-label="Mensagem para a Pólen"
            className="min-w-0 flex-1 rounded-full border border-black/10 bg-white px-3 py-2 text-[11px] text-slate-900 outline-none placeholder:text-slate-500 focus:border-[#075E54] disabled:opacity-60"
          />
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              enviar(msg);
            }}
            disabled={!podeFalar || enviando || !msg.trim()}
            aria-label="Enviar mensagem"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#075E54] text-white transition hover:bg-[#0a7a6d] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send size={14} />
          </button>
        </div>
      </div>

      {/* Painel diagnóstico em tempo real dos dados extraídos pela Pólen */}
      {ultimoRetorno?.leadData && (
        <div
          data-bloco-escuro="true"
          className="mx-auto mt-3 max-w-[380px] rounded-2xl border border-emerald-500/30 bg-[#020408] p-3.5 text-left space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#10b981]">
              ⚡ Extração Estruturada ({ultimoRetorno.provider || 'IA'})
            </span>
            {ultimoRetorno.shouldHandoff && (
              <span className="rounded-full bg-[#10b981]/20 border border-[#10b981]/50 px-2 py-0.5 text-[9.5px] font-black text-[#10b981]">
                Transbordo Ativo
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10.5px] text-slate-100">
            <div><strong className="text-slate-300">Nome:</strong> {ultimoRetorno.leadData.nomeCompleto || '—'}</div>
            <div><strong className="text-slate-300">Objetivo:</strong> {ultimoRetorno.leadData.objetivo || '—'}</div>
            <div><strong className="text-slate-300">Renda:</strong> {ultimoRetorno.leadData.rendaFamiliar || '—'}</div>
            <div>
              <strong className="text-slate-300">FGTS:</strong>{' '}
              {typeof ultimoRetorno.leadData.possuiFgts === 'boolean'
                ? ultimoRetorno.leadData.possuiFgts ? 'Sim' : 'Não'
                : '—'}
            </div>
          </div>
          {ultimoRetorno.shouldHandoff && ultimoRetorno.handoffSummary && (
            <pre
              data-bloco-escuro="true"
              className="mt-1.5 whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-2.5 text-[10px] text-slate-100 font-sans leading-relaxed"
            >
              {ultimoRetorno.handoffSummary}
            </pre>
          )}
          {ultimoRetorno.shouldHandoff && ultimoRetorno.resumoPolen && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-2.5 text-[10px] text-slate-100 space-y-1">
              <strong className="text-[#10b981]">Resumo Pólen para o corretor</strong>
              <p>Nome: {ultimoRetorno.resumoPolen.nomeCompleto || '—'}</p>
              <p>Objetivo: {ultimoRetorno.resumoPolen.objetivo || '—'} · Perfil: {ultimoRetorno.resumoPolen.perfil || '—'}</p>
              <p>Região: {ultimoRetorno.resumoPolen.regiao || '—'}</p>
              <p>Dossiê público: {ultimoRetorno.resumoPolen.dossiePublico?.resumoParaCorretor || 'Aguardando enriquecimento público.'}</p>
            </div>
          )}
        </div>
      )}

      <p className="polen-subtitulo-externo mx-auto mt-2 max-w-[340px] text-center text-[10px] leading-relaxed text-slate-600">
        Mesma inteligência comercial da Pólen no WhatsApp, qualificando compradores e agendando visitas com base no seu catálogo e campanhas ativas.
      </p>
    </div>
  );
}
