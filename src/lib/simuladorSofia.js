/**
 * src/lib/simuladorSofia.js — chamada real da Pólen no simulador do painel.
 * ============================================================================
 *   1. o catálogo vem de `oficinas/{id}/imoveis_imobi` (estado `listaImoveis`),
 *      JÁ filtrado por disponibilidade (`filtrarCatalogoDisponivel`);
 *   2. quando `polenConfig.campanhaAtiva.ativa === true` (cenário de
 *      pré-lançamento sem tabela oficial, ex.: Realiza Construtora / Hubner),
 *      o simulador permite chamar a IA mesmo com `catalogoImoveis` vazio;
 *   3. uma base local confirmada ativa também habilita o simulador, mesmo sem
 *      imóveis cadastrados ou campanha;
 *   4. o prompt/payload é o mesmo do WhatsApp (`src/agent/sofiaPrompt.js`) em
 *      `modo: 'simulacao'`, com suporte a `provider: 'deepseek'` e fallback;
 *   5. devolvemos o `text` limpo + `gatilho` + `leadData`, `shouldHandoff` e
 *      `handoffSummary`.
 * ============================================================================
 */

import {
  extrairRetornoPolen,
  linhaSegura,
  montarCorpoSofia,
} from '../agent/sofiaPrompt.js';

/**
 * Retorna o período do dia ('Bom dia', 'Boa tarde' ou 'Boa noite')
 * no fuso horário oficial de Brasília (America/Sao_Paulo) com hourCycle h23.
 *
 * @param {Date} [data=new Date()]
 * @returns {'Bom dia' | 'Boa tarde' | 'Boa noite'}
 */
export function getPeriodoDiaBrasilia(data = new Date()) {
  const d = data instanceof Date && !Number.isNaN(data.getTime()) ? data : new Date();
  const horaStr = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(d);

  const horaBr = parseInt(horaStr, 10);

  if (horaBr >= 5 && horaBr < 12) return 'Bom dia';
  if (horaBr >= 12 && horaBr < 18) return 'Boa tarde';
  return 'Boa noite';
}

export const AVISO_CATALOGO_VAZIO =
  'Nenhum imóvel cadastrado ainda. Cadastre o primeiro imóvel em Captação & Imóveis para a Pólen responder com o catálogo real.';

export const AVISO_SEM_DISPONIVEIS =
  'Todos os imóveis do catálogo estão marcados como vendidos, alugados ou inativos. Reative um imóvel em Captação & Imóveis para a Pólen ter o que oferecer.';

/** 3 perguntas rápidas do simulador da Pólen (1 clique). */
export const ACOES_POLEN = Object.freeze([
  { key: 'visita', rotulo: 'Quero agendar uma visita nesse imóvel', pergunta: 'Quero agendar uma visita nesse imóvel.' },
  { key: 'financiamento', rotulo: 'Tenho interesse, mas preciso financiar', pergunta: 'Tenho interesse, mas preciso financiar' },
  { key: 'condominio', rotulo: 'Qual o valor do condomínio?', pergunta: 'Qual o valor do condomínio e IPTU?' },
]);

/** Perguntas rápidas específicas quando há Campanha de Lançamento ativa. */
export const ACOES_POLEN_CAMPANHA = Object.freeze([
  {
    key: 'lancamento_bahamas',
    rotulo: 'Quero saber do lançamento perto do Bahamas',
    pergunta: 'Oi! Vi o anúncio do breve lançamento da Realiza perto do Bahamas e quero saber valores!',
  },
  {
    key: 'mcmv_fgts',
    rotulo: 'Entra no Minha Casa Minha Vida com FGTS?',
    pergunta: 'Esse lançamento de apartamentos entra no Minha Casa Minha Vida e aceita FGTS?',
  },
  {
    key: 'lista_vip',
    rotulo: 'Quero entrar na Lista VIP',
    pergunta: 'Quero garantir prioridade na Lista VIP antes de sair a tabela!',
  },
]);

export const STATUS_INDISPONIVEIS = [
  'vendido',
  'alugado',
  'locado',
  'inativo',
  'indisponivel',
  'oculto',
  'encerrado',
  'concluido',
  'retirado',
  'suspenso',
  'desativado',
];

function statusNormalizado(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** `true` quando o imóvel pode ser oferecido a um lead. */
export function imovelDisponivel(imovel = {}) {
  const status = statusNormalizado(imovel?.status);
  if (!status) return true;
  return !STATUS_INDISPONIVEIS.includes(status);
}

/** Catálogo do tenant sem os imóveis que já saíram da vitrine. */
export function filtrarCatalogoDisponivel(imoveis = []) {
  const lista = Array.isArray(imoveis) ? imoveis : [];
  return lista.filter((imovel) => imovel && imovelDisponivel(imovel));
}

/** Handoffs que a esteira reconhece hoje (03-mapa-agentes.md, seção 1). */
export const ROTULOS_HANDOFF = {
  CHAMAR_IAGO: 'Handoff → Iago (qualificação)',
  CHAMAR_CORRETOR: 'Handoff → corretor (visita/proposta)',
};

const RE_ACAO = /^[A-Z][A-Z0-9_]{2,39}$/;

/** Normaliza o `gatilho` devolvido pelo proxy (validação espelhada do back). */
export function normalizarGatilho(gatilho) {
  if (!gatilho || typeof gatilho !== 'object') return null;
  const acao = linhaSegura(gatilho.acao, 40).toUpperCase();
  if (!RE_ACAO.test(acao)) return null;
  return { acao, motivo: linhaSegura(gatilho.motivo, 160) };
}

/** Rótulo curto para a badge do painel; `null` quando não é handoff conhecido. */
export function descreverHandoff(gatilho) {
  const normalizado = normalizarGatilho(gatilho);
  if (!normalizado) return null;
  return {
    acao: normalizado.acao,
    motivo: normalizado.motivo,
    rotulo: ROTULOS_HANDOFF[normalizado.acao] || `Gatilho interno: ${normalizado.acao}`,
  };
}

/** Histórico do painel ({autor, texto}) → mensagens do `/api/ai`. */
export function historicoParaMensagens(historico = []) {
  return (Array.isArray(historico) ? historico : [])
    .filter((m) => m && typeof m.texto === 'string' && m.texto.trim())
    .map((m) => ({ role: m.autor === 'cliente' ? 'user' : 'assistant', content: m.texto }));
}

function mensagemDeErroHttp(status, dados) {
  const codigo = dados?.codigo || `http_${status}`;
  if (codigo === 'nao_autorizado') {
    return 'Sessão expirada ou sem permissão: entre novamente no painel para o simulador falar com a IA.';
  }
  if (codigo === 'payload_grande') {
    return 'A conversa ficou grande demais. Reinicie o chat para continuar.';
  }
  const detalhe = linhaSegura(dados?.error || dados?.motivo, 200);
  return `A IA não respondeu (HTTP ${status})${detalhe ? `: ${detalhe}` : '.'}`;
}

/**
 * Uma resposta da Pólen real para o simulador (suporta campanha de pré-lançamento sem catálogo).
 */
export async function responderSofiaSimulacao({
  mensagem = '',
  historico = [],
  catalogoImoveis = [],
  nomeImobiliaria,
  nomeCorretor,
  periodoDia,
  polenConfig = null,
  leadExistente = null,
  provider = null,
  cabecalhos = { 'Content-Type': 'application/json' },
  fetchImpl,
} = {}) {
  const texto = String(mensagem || '').trim();
  if (!texto) {
    return { ok: false, codigo: 'mensagem_vazia', erro: 'Escreva uma mensagem como se fosse o cliente.' };
  }

  const cadastrados = (Array.isArray(catalogoImoveis) ? catalogoImoveis : []).filter(Boolean);
  const catalogo = filtrarCatalogoDisponivel(cadastrados);
  const campanhaAtiva = Boolean(polenConfig?.campanhaAtiva?.ativa);
  const baseLocal = polenConfig?.baseLocalConfirmada;
  const baseLocalAtiva = Boolean(
    baseLocal?.ativa &&
    ((Array.isArray(baseLocal.empreendimentos) && baseLocal.empreendimentos.length > 0) ||
      (Array.isArray(baseLocal.diferenciais) && baseLocal.diferenciais.length > 0)),
  );

  if (!catalogo.length && !campanhaAtiva && !baseLocalAtiva) {
    return cadastrados.length
      ? { ok: false, codigo: 'sem_disponiveis', erro: AVISO_SEM_DISPONIVEIS }
      : { ok: false, codigo: 'catalogo_vazio', erro: AVISO_CATALOGO_VAZIO };
  }

  const buscar = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!buscar) {
    return { ok: false, codigo: 'sem_fetch', erro: 'Este navegador não consegue chamar a IA.' };
  }

  const periodo = periodoDia || getPeriodoDiaBrasilia();
  const mensagensConversa = [...historicoParaMensagens(historico), { role: 'user', content: texto }];

  const corpo = montarCorpoSofia({
    historico: mensagensConversa,
    catalogoImoveis: catalogo,
    modo: 'simulacao',
    nomeImobiliaria,
    nomeCorretor,
    periodoDia: periodo,
    polenConfig,
    leadExistente,
    provider,
  });

  let resposta = null;
  let ultimoErroRede = null;
  const maxTentativas = 2; // 1 chamada normal + 1 retry automático em falha transitória de rede/504

  for (let tentativa = 1; tentativa <= maxTentativas; tentativa += 1) {
    try {
      resposta = await buscar('/api/ai', {
        method: 'POST',
        headers: cabecalhos,
        body: JSON.stringify(corpo),
      });
      ultimoErroRede = null;
      const statusTransitorio = resposta && (resposta.status === 502 || resposta.status === 503 || resposta.status === 504);
      if (!statusTransitorio || tentativa === maxTentativas) {
        break;
      }
    } catch (erro) {
      ultimoErroRede = erro;
      if (tentativa === maxTentativas) {
        return {
          ok: false,
          codigo: 'rede',
          erro: `Não foi possível falar com o servidor de IA (${erro?.message || 'falha de rede'}).`,
        };
      }
    }
    // Pausa breve antes da única tentativa extra
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  if (ultimoErroRede) {
    return {
      ok: false,
      codigo: 'rede',
      erro: `Não foi possível falar com o servidor de IA (${ultimoErroRede?.message || 'falha de rede'}).`,
    };
  }

  const dados = resposta && typeof resposta.json === 'function' ? await resposta.json().catch(() => null) : null;

  if (!resposta || resposta.ok !== true) {
    return { ok: false, codigo: dados?.codigo || `http_${resposta?.status}`, erro: mensagemDeErroHttp(resposta?.status, dados) };
  }

  const bruto = typeof dados?.text === 'string' ? dados.text : '';
  const extraido = extrairRetornoPolen({
    textoBruto: bruto,
    gatilhoExterno: normalizarGatilho(dados?.gatilho),
    polenMetaExterno: dados?.polenMeta || null,
    mensagens: mensagensConversa,
    leadExistente,
    polenConfig,
  });

  const gatilhoFinal = normalizarGatilho(extraido.gatilho);

  if (!extraido.texto) {
    return { ok: false, codigo: 'vazio', erro: 'A IA não devolveu texto nesta tentativa. Reformule a mensagem e tente de novo.' };
  }

  return {
    ok: true,
    texto: extraido.texto,
    gatilho: gatilhoFinal || null,
    leadData: extraido.leadData,
    shouldHandoff: extraido.shouldHandoff,
    handoffSummary: extraido.handoffSummary,
    provider: dados?.provider || corpo.provider,
  };
}
