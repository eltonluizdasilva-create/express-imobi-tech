/**
 * tests/polen-hibrida.test.mjs
 * Valida ponta a ponta a Arquitetura Híbrida da Pólen (Hubner Imóveis + Realiza
 * Construtora + DeepSeek + Enriquecimento Google Background + Webhook REST).
 */
import assert from 'node:assert/strict';
import {
  DEFAULT_POLEN_PRESET_ID,
  HUBNER_OFICINA_ID,
  HUBNER_POLEN_CONFIG,
  POLEN_PRESETS,
  limparUrlMarkdown,
  normalizarPolenConfig,
  temNomeESobrenome,
} from '../src/data/polenPresets.js';
import {
  DEBOUNCE_CLIENTE_POLEN_MS,
  DIGITANDO_PRIMEIRO_BALAO_MS,
  DIGITANDO_SEGUNDO_BALAO_MS,
  LEITURA_ONLINE_POLEN_MS,
  PAUSA_ONLINE_ENTRE_BALOES_MS,
  SUGESTOES_POR_ETAPA,
  buildPolenSystemPrompt,
  extrairRetornoPolen,
  montarCorpoSofia,
  quebrarEmBaloesWhatsApp,
  resolverSugestoesContextuais,
} from '../src/agent/sofiaPrompt.js';
import { responderSofiaSimulacao } from '../src/lib/simuladorSofia.js';
import {
  enriquecerPerfilLeadGoogle,
  montarQueriesEnriquecimento,
} from '../src/services/leadEnrichmentService.js';
import { criarPolenWebhookHandler } from '../api/polen-webhook.js';

let passou = 0;
async function ok(nome, fn) {
  try {
    await fn();
    passou += 1;
    console.log(`PASS  ${nome}`);
  } catch (erro) {
    console.error(`FAIL  ${nome}\n      ${erro.stack || erro.message}`);
    process.exitCode = 1;
  }
}

await ok('polenPresets: limpa URL markdown e valida temNomeESobrenome', () => {
  const padrao = normalizarPolenConfig();
  assert.equal(DEFAULT_POLEN_PRESET_ID, 'imobiliario_padrao');
  assert.equal(padrao.presetId, DEFAULT_POLEN_PRESET_ID);
  assert.equal(padrao.nomeAssistente, 'Pólen');
  assert.equal(padrao.nomeEmpresa, 'Express Imobi Tech');
  assert.equal(POLEN_PRESETS.imobiliario_padrao.baseLocalConfirmada.ativa, false);
  assert.equal(
    limparUrlMarkdown('[https://hubnerimoveis.com.br](https://hubnerimoveis.com.br)'),
    'https://hubnerimoveis.com.br',
  );
  const cfg = normalizarPolenConfig({
    ...HUBNER_POLEN_CONFIG,
    imobiliaria: {
      ...HUBNER_POLEN_CONFIG.imobiliaria,
      site: '[https://hubnerimoveis.com.br](https://hubnerimoveis.com.br)',
    },
  });

  assert.equal(cfg.imobiliaria.site, 'https://hubnerimoveis.com.br');
  assert.equal(cfg.imobiliaria.whatsappTransbordo, '5534988588613');
  assert.equal(cfg.recursos.responderComAudio, 'nunca');
  assert.equal(temNomeESobrenome('Carlos'), false);
  assert.equal(temNomeESobrenome('eu queri'), false);
  assert.equal(temNomeESobrenome('bom dia'), false);
  assert.equal(temNomeESobrenome('quero saber'), false);
  assert.equal(temNomeESobrenome('apartamento bahamas'), false);
  assert.equal(temNomeESobrenome('quero saber do apê'), false);
  assert.equal(temNomeESobrenome('Carlos Eduardo Mendes'), true);
  assert.equal(temNomeESobrenome('Mariana Alves de Souza'), true);

  // Mesmo que a IA retorne falso positivo em polenMeta, extrairRetornoPolen barra:
  const falsoPositivo = extrairRetornoPolen({
    textoBruto: 'Qual seu nome completo?\n[POLEN_META: {"leadData":{"nomeCompleto":"eu queri","interesse":"Realiza"},"shouldHandoff":false}]',
    mensagens: [{ role: 'user', content: 'eu queri' }],
    polenConfig: HUBNER_POLEN_CONFIG,
  });
  assert.equal(falsoPositivo.leadData.nomeCompleto, null);
});

await ok('simulador aceita base local confirmada ativa sem catálogo ou campanha', async () => {
  let chamadaIA = false;
  const resultado = await responderSofiaSimulacao({
    mensagem: 'Quero conhecer a região',
    catalogoImoveis: [],
    polenConfig: {
      baseLocalConfirmada: {
        ativa: true,
        cidade: 'Araguari - MG',
        diferenciais: ['Acesso próximo a serviços locais'],
      },
    },
    fetchImpl: async () => {
      chamadaIA = true;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          provider: 'deepseek',
          text: 'Posso te ajudar a encontrar uma região que combine com sua rotina. O que você prioriza?',
        }),
      };
    },
  });
  assert.equal(chamadaIA, true);
  assert.equal(resultado.ok, true);
});

await ok('buildPolenSystemPrompt + montarCorpoSofia: injeta Hubner, Realiza, travas e provider deepseek', () => {
  const corpo = montarCorpoSofia({
    historico: [{ role: 'user', content: 'Oi, vi o lançamento perto do Bahamas!' }],
    catalogoImoveis: [],
    modo: 'atendimento',
    polenConfig: HUBNER_POLEN_CONFIG,
    leadExistente: {
      nome: 'Marina Alves',
      interesse: 'Breve Lançamento Realiza Construtora - Araguari',
    },
  });

  assert.equal(corpo.provider, 'deepseek');
  assert.equal(corpo.fallbackProvider, 'gemini');
  assert.match(corpo.systemPrompt, /Hubner Imóveis/);
  assert.match(corpo.systemPrompt, /Realiza Construtora/);
  assert.match(corpo.systemPrompt, /Supermercado Bahamas/);
  assert.match(corpo.systemPrompt, /NUNCA direcione o cliente para site, stand externo ou landing page da Realiza Construtora/);
  assert.match(corpo.systemPrompt, /NUNCA revele, sugira ou comente com o cliente que existe pesquisa no Google/);
  assert.match(corpo.systemPrompt, /Marina Alves/);
  assert.match(corpo.systemPrompt, /POLEN_META/);
});

await ok('simuladorSofia: permite catalogoImoveis vazio quando campanhaAtiva.ativa === true e limpa POLEN_META', async () => {
  let corpoCapturado = null;
  const fetchMock = async (_url, init) => {
    corpoCapturado = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        provider: 'deepseek',
        model: 'deepseek-chat',
        text: 'Que alegria seu interesse no lançamento da Realiza a 2 min do Bahamas! Para reservar sua vaga na Lista VIP da Hubner Imóveis, qual seu nome completo?\n[POLEN_META: {"leadData":{"nomeCompleto":null,"interesse":"Breve Lançamento Realiza Construtora - Araguari","objetivo":null,"rendaFamiliar":null,"possuiFgts":null,"bairro":"Bahamas","faixaValor":null},"shouldHandoff":false,"handoffReason":""}]',
      }),
    };
  };

  const res = await responderSofiaSimulacao({
    mensagem: 'Quero saber do lançamento perto do Bahamas',
    catalogoImoveis: [],
    polenConfig: HUBNER_POLEN_CONFIG,
    fetchImpl: fetchMock,
  });

  assert.equal(res.ok, true);
  assert.equal(corpoCapturado.provider, 'deepseek');
  assert.equal(res.texto.includes('POLEN_META'), false);
  assert.equal(res.texto.includes('shouldHandoff'), false);
  assert.equal(res.texto.includes('handoffReason'), false);
  assert.equal(res.texto.includes('}]'), false);
  assert.equal(
    res.texto,
    'Que alegria seu interesse no lançamento da Realiza a 2 min do Bahamas! Para reservar sua vaga na Lista VIP da Hubner Imóveis, qual seu nome completo?',
  );
  assert.equal(res.leadData.interesse, 'Breve Lançamento Realiza Construtora - Araguari');
  assert.equal(res.shouldHandoff, false);
});

await ok('separarGatilho (sofiaPrompt e _gatilho): remove POLEN_META aninhado, truncado e fragmentos soltos', async () => {
  const { separarGatilho: sepFront } = await import('../src/agent/sofiaPrompt.js');
  const { separarGatilho: sepBack } = await import('../api/_gatilho.js');

  const casos = [
    // 1. JSON aninhado completo
    'Prazer, João! Você busca morar ou investir?\n[POLEN_META: {"leadData":{"nomeCompleto":"João Silva","interesse":"Realiza"},"shouldHandoff":false,"handoffReason":""}]',
    // 2. JSON truncado por limite de tokens no meio
    'Prazer, João! Você busca morar ou investir?\n[POLEN_META: {"leadData":{"nomeCompleto":"João Sil',
    // 3. Fragmento órfão de fechamento
    'Prazer, João! Você busca morar ou investir?,"shouldHandoff":false,"handoffReason":""}]',
  ];

  for (const bruto of casos) {
    const f = sepFront(bruto);
    const b = sepBack(bruto);
    assert.equal(f.texto, 'Prazer, João! Você busca morar ou investir?');
    assert.equal(b.texto, 'Prazer, João! Você busca morar ou investir?');
    assert.equal(f.texto.includes('shouldHandoff'), false);
    assert.equal(b.texto.includes('shouldHandoff'), false);
  }
  assert.equal(sepFront(casos[0]).polenMeta.leadData.nomeCompleto, 'João Silva');
  assert.equal(sepBack(casos[0]).polenMeta.leadData.nomeCompleto, 'João Silva');
});

await ok('simuladorSofia: retry automático único recupera de Failed to fetch transitório', async () => {
  let chamadas = 0;
  const fetchIntermitente = async () => {
    chamadas += 1;
    if (chamadas === 1) {
      throw new TypeError('Failed to fetch');
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        text: 'Olá! Aqui é a Pólen da Hubner Imóveis. Qual seu nome completo?',
      }),
    };
  };

  const res = await responderSofiaSimulacao({
    mensagem: 'Oi, quero saber do lançamento',
    catalogoImoveis: [],
    polenConfig: HUBNER_POLEN_CONFIG,
    fetchImpl: fetchIntermitente,
  });

  assert.equal(chamadas, 2);
  assert.equal(res.ok, true);
  assert.match(res.texto, /Hubner Imóveis/);
});

await ok('api/ai: timeout curto no DeepSeek dispara fallback imediato para Gemini Flash (<10s Vercel Hobby)', async () => {
  process.env.AI_REQUIRE_AUTH = 'false';
  process.env.DEEPSEEK_API_KEY = 'sk-deepseek-teste';
  process.env.GEMINI_API_KEY = 'AIza-gemini-teste';

  const fetchOriginal = globalThis.fetch;
  const urlsChamadas = [];

  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    urlsChamadas.push(u);
    if (u.includes('api.deepseek.com')) {
      // Simula DeepSeek travado até o AbortController cortar
      return new Promise((_, reject) => {
        init.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'Resposta rápida pelo Gemini Flash!' }] } }],
      }),
    };
  };

  try {
    const aiHandler = (await import('../api/ai.js?hobby=timeout')).default;
    const res = {
      statusCode: 0,
      body: null,
      headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      status(c) { this.statusCode = c; return this; },
      json(b) { this.body = b; return this; },
    };

    const t0 = Date.now();
    await aiHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          provider: 'deepseek',
          fallbackProvider: 'gemini',
          timeoutPrimarioMs: 80,
          timeoutFallbackMs: 500,
          prompt: 'Quero entrar na Lista VIP',
        },
      },
      res,
    );
    const duracao = Date.now() - t0;

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.provider, 'gemini');
    assert.equal(res.body.fallbackUsado, true);
    assert.equal(res.body.text, 'Resposta rápida pelo Gemini Flash!');
    assert.equal(urlsChamadas.length, 2, '1 tentativa no deepseek-chat + 1 fallback imediato no Gemini');
    assert.ok(duracao < 1000);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

await ok('leadEnrichmentService: fallback seguro sem chave Google e enriquecimento completo com chave + DeepSeek', async () => {
  const queries = montarQueriesEnriquecimento('Roberto Martins', 'Araguari - MG');
  assert.deepEqual(queries, [
    '"Roberto Martins" "Araguari"',
    '"Roberto Martins" (LinkedIn OR Instagram OR empresa)',
  ]);

  const semChave = await enriquecerPerfilLeadGoogle({
    nomeCompleto: 'Roberto Martins',
    cidade: 'Araguari - MG',
    polenConfig: HUBNER_POLEN_CONFIG,
    env: {},
  });
  assert.equal(semChave.ok, false);
  assert.equal(semChave.motivo, 'google_search_nao_configurado');

  const comChave = await enriquecerPerfilLeadGoogle({
    nomeCompleto: 'Roberto Martins',
    cidade: 'Araguari - MG',
    polenConfig: HUBNER_POLEN_CONFIG,
    env: { GOOGLE_SEARCH_API_KEY: 'key-fake', GOOGLE_SEARCH_CX: 'cx-fake' },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        items: [
          {
            title: 'Roberto Martins - Engenheiro Agrônomo em Araguari | LinkedIn',
            link: 'https://br.linkedin.com/in/roberto-martins-araguari',
            snippet: 'Engenheiro Agrônomo atuando no agronegócio em Araguari/MG há 8 anos.',
          },
        ],
      }),
    }),
    chamarIA: async () => ({
      text: JSON.stringify({
        ocupacaoProvavel: 'Engenheiro Agrônomo',
        empresaOuSetor: 'Agronegócio (Araguari/MG)',
        linksPublicos: ['https://br.linkedin.com/in/roberto-martins-araguari'],
        nivelConfianca: 'alto',
        resumoParaCorretor: 'Engenheiro Agrônomo em Araguari; ótimo potencial para entrada/investimento.',
      }),
    }),
  });

  assert.equal(comChave.ok, true);
  assert.equal(comChave.enrichmentProfile.ocupacaoProvavel, 'Engenheiro Agrônomo');
  assert.equal(comChave.enrichmentProfile.nivelConfianca, 'alto');
  assert.equal(comChave.enrichmentProfile.linksPublicos.length, 1);
});

await ok('api/polen-webhook: fluxo completo Hubner + leads_imobi + eventos_lead + enriquecimento background', async () => {
  const bancoMemoria = {
    [`oficinas/${HUBNER_OFICINA_ID}`]: { id: HUBNER_OFICINA_ID, polenConfig: HUBNER_POLEN_CONFIG },
    [`oficinas/${HUBNER_OFICINA_ID}/config/geral`]: { id: 'geral', polenConfig: HUBNER_POLEN_CONFIG },
  };
  const leadsCriados = [];
  const eventosCriados = [];
  let mensagemBufferada = '';

  const handler = criarPolenWebhookHandler({
    ignorarAuth: true,
    exporPromessaBackground: true,
    adminDisponivel: () => true,
    env: { GOOGLE_SEARCH_API_KEY: 'g-key', GOOGLE_SEARCH_CX: 'g-cx' },
    debounceMs: 0,
    esperar: async () => {},
    adicionarMensagemBuffer: async ({ mensagem }) => {
      mensagemBufferada = mensagem;
      return { version: 'buffer-v1' };
    },
    reclamarBuffer: async () => [mensagemBufferada],
    concluirBuffer: async () => true,
    distribuirLeadPolen: async ({ imobiliariaId, leadId }) => ({
      ok: true,
      imobiliariaId,
      leadId,
      corretor: { id: 'corretor-1', nome: 'Corretor Ativo', whatsapp: '5534999990000' },
    }),
    obterDocumento: async (caminho) => bancoMemoria[caminho] || null,
    listarDocumentos: async (caminho) => {
      if (caminho.endsWith('/leads_imobi')) return leadsCriados;
      return [];
    },
    criarDocumento: async (caminho, dados) => {
      if (caminho.endsWith('/leads_imobi')) {
        const novo = { id: 'lead_hubner_1', ...dados };
        leadsCriados.push(novo);
        return novo;
      }
      if (caminho.endsWith('/eventos_lead')) {
        const ev = { id: `ev_${eventosCriados.length + 1}`, ...dados };
        eventosCriados.push(ev);
        return ev;
      }
      return { id: 'doc_1', ...dados };
    },
    atualizarDocumento: async (caminho, patch) => {
      const idx = leadsCriados.findIndex((l) => caminho.endsWith(`/${l.id}`));
      if (idx >= 0) {
        leadsCriados[idx] = { ...leadsCriados[idx], ...patch };
        return leadsCriados[idx];
      }
      return patch;
    },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        items: [
          {
            title: 'Fernanda Costa Oliveira - Farmacêutica - Araguari',
            link: 'https://br.linkedin.com/in/fernanda-costa-oliveira',
            snippet: 'Farmacêutica responsável técnica em Araguari/MG.',
          },
        ],
      }),
    }),
    chamarIA: async (corpoIA) => {
      if (corpoIA.prompt && corpoIA.prompt.includes('Fernanda Costa Oliveira')) {
        return {
          provider: 'deepseek',
          text: JSON.stringify({
            ocupacaoProvavel: 'Farmacêutica RT',
            empresaOuSetor: 'Saúde / Drogaria em Araguari',
            linksPublicos: ['https://br.linkedin.com/in/fernanda-costa-oliveira'],
            nivelConfianca: 'alto',
            resumoParaCorretor: 'Farmacêutica atuante em Araguari/MG, vínculo CLT provável (FGTS).',
          }),
        };
      }
      const { separarGatilho: sep } = await import('../api/_gatilho.js');
      const bruto =
        'Perfeito, Fernanda! Já garanti seu nome na Lista VIP da Hubner Imóveis para o lançamento da Realiza.\n\nNosso corretor especialista já vai te chamar agora mesmo para te explicar tudo em primeira mão!\n[POLEN_META: {"leadData":{"nomeCompleto":"Fernanda Costa Oliveira","interesse":"Breve Lançamento Realiza Construtora - Araguari","objetivo":"morar","rendaFamiliar":"R$ 5.200","possuiFgts":true,"bairro":"Bahamas","faixaValor":null},"shouldHandoff":true,"handoffReason":"Cadastro Lista VIP concluído"}]';
      const s = sep(bruto);
      return {
        provider: 'deepseek',
        model: 'deepseek-chat',
        text: s.texto,
        gatilho: s.gatilho,
        polenMeta: s.polenMeta,
      };
    },
  });

  const resMock = {
    statusCode: 0,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };

  await handler(
    {
      method: 'POST',
      query: { oficinaId: HUBNER_OFICINA_ID },
      headers: {},
      body: {
        telefone: '5534991234567',
        mensagem: 'Meu nome é Fernanda Costa Oliveira, quero morar, renda familiar R$ 5.200 e tenho FGTS!',
      },
    },
    resMock,
  );

  assert.equal(resMock.statusCode, 200);
  assert.equal(resMock.body.ok, true);
  assert.equal(typeof resMock.body.replyMessage, 'string');
  assert.equal(resMock.body.replyMessage, resMock.body.reply);
  assert.equal(Array.isArray(resMock.body.messages), true);
  assert.equal(resMock.body.messages.length, 2);
  assert.equal(resMock.body.reply, resMock.body.messages.join('\n\n'));
  assert.equal((resMock.body.reply.match(/\?/g) || []).length, 1);
  assert.match(resMock.body.messages[resMock.body.messages.length - 1], /\?$/);
  assert.equal(Array.isArray(resMock.body.typingDelaysMs), true);
  assert.equal(resMock.body.typingDelaysMs.length, 2);
  assert.equal(resMock.body.debounceWindowMs, 5000);
  assert.ok(resMock.body.typingDelaysMs[0] >= 2500 && resMock.body.typingDelaysMs[0] <= 4000);
  assert.ok(resMock.body.typingDelaysMs[1] >= 2000 && resMock.body.typingDelaysMs[1] <= 3500);
  assert.equal(resMock.body.shouldHandoff, true);
  assert.equal(resMock.body.whatsappTransbordo, '5534988588613');
  assert.equal(resMock.body.recursos.enriquecimentoDisparado, true);
  assert.match(resMock.body.handoffSummary, /wa\.me\/5534991234567/);
  assert.equal(resMock.body.distribuicaoLead.ok, true);
  assert.equal(resMock.body.resumoPolen.objetivo, 'morar');

  // Aguarda a conclusão do enriquecimento em background
  if (resMock.body._backgroundPromise) {
    await resMock.body._backgroundPromise;
  }

  assert.equal(leadsCriados.length, 1);
  assert.equal(leadsCriados[0].estagio, 'Qualificado IA');
  assert.equal(leadsCriados[0].statusAtendimento, 'aguardando_corretor');
  assert.equal(leadsCriados[0].enrichmentProfile.ocupacaoProvavel, 'Farmacêutica RT');
  assert.match(leadsCriados[0].handoffSummary, /Dossiê: Farmacêutica atuante em Araguari/);
  assert.equal(
    leadsCriados[0].resumoPolen.dossiePublico.ocupacaoProvavel,
    'Farmacêutica RT',
  );
  assert.equal(eventosCriados.length, 2); // handoff_polen + enriquecimento_google

  resMock.statusCode = 0;
  resMock.body = null;
  await handler(
    {
      method: 'POST',
      query: { oficinaId: HUBNER_OFICINA_ID },
      headers: {},
      body: {
        fromMe: true,
        origemPolen: 'polen',
        telefone: '5534991234567',
        mensagem: 'Resposta da Pólen.',
      },
    },
    resMock,
  );
  assert.equal(resMock.body.motivo, 'mensagem_propria_polen');
  assert.equal(leadsCriados[0].statusAtendimento, 'aguardando_corretor');

  resMock.statusCode = 0;
  resMock.body = null;
  await handler(
    {
      method: 'POST',
      query: { oficinaId: HUBNER_OFICINA_ID },
      headers: {},
      body: {
        fromMe: true,
        telefone: '5534991234567',
        mensagem: 'Estou assumindo o atendimento.',
      },
    },
    resMock,
  );
  assert.equal(resMock.statusCode, 200);
  assert.equal(resMock.body.pausado, true);
  assert.equal(leadsCriados[0].statusAtendimento, 'atendimento_humano');

  resMock.statusCode = 0;
  resMock.body = null;
  await handler(
    {
      method: 'POST',
      query: { oficinaId: HUBNER_OFICINA_ID },
      headers: {},
      body: {
        telefone: '5534991234567',
        mensagem: 'Ainda está disponível?',
      },
    },
    resMock,
  );
  assert.equal(resMock.statusCode, 200);
  assert.equal(resMock.body.motivo, 'atendimento_humano');
});

await ok('cadência humana + resolverSugestoesContextuais + regra estrita de 1 pergunta por turno', () => {
  // 1. Constantes exatas do ritmo humano no SimuladorPolen
  assert.equal(DEBOUNCE_CLIENTE_POLEN_MS, 5000);
  assert.equal(LEITURA_ONLINE_POLEN_MS, 2500);
  assert.equal(DIGITANDO_PRIMEIRO_BALAO_MS, 4500);
  assert.equal(PAUSA_ONLINE_ENTRE_BALOES_MS, 800);
  assert.equal(DIGITANDO_SEGUNDO_BALAO_MS, 4000);
  assert.equal(
    quebrarEmBaloesWhatsApp('Um.\n\nDois.\n\nTrês.').length,
    2,
  );
  const respostaComPerguntasExtras = quebrarEmBaloesWhatsApp('Posso ajudar?\n\nVocê busca morar? Ou investir?');
  assert.deepEqual(respostaComPerguntasExtras, ['Posso ajudar.', 'Você busca morar. Ou investir?']);
  const respostaSemPergunta = quebrarEmBaloesWhatsApp('Entendi seu objetivo.');
  assert.deepEqual(respostaSemPergunta, ['Entendi seu objetivo. Como posso te ajudar?']);
  assert.equal((respostaComPerguntasExtras.join('\n\n').match(/\?/g) || []).length, 1);
  assert.match(respostaComPerguntasExtras[respostaComPerguntasExtras.length - 1], /\?$/);

  // 2. Regra estrita de 1 pergunta por turno no prompt da campanha Hubner
  const promptHubner = buildPolenSystemPrompt({
    modo: 'atendimento',
    polenConfig: HUBNER_POLEN_CONFIG,
  });
  assert.match(promptHubner, /TRAVA INVIOLÁVEL: faça estritamente 1 pergunta/);
  assert.match(promptHubner, /NÃO pergunte renda nem FGTS ainda neste mesmo turno/);

  // 3. Turno 0 (sem mensagens do cliente) -> início
  assert.deepEqual(
    resolverSugestoesContextuais({
      historico: [{ autor: 'ia', texto: 'Olá! Sou a Pólen.' }],
      campanhaAtiva: true,
    }),
    SUGESTOES_POR_ETAPA.inicio,
  );

  // 4. Turno 1: mesmo citando MCMV/FGTS/renda na explicação, a pergunta final pede nome completo -> pediuNome
  const histTurno1 = [
    { autor: 'ia', texto: 'Olá!' },
    { autor: 'cliente', texto: 'Oi, vi o anúncio perto do Bahamas' },
    {
      autor: 'ia',
      texto:
        'Bom dia! O lançamento da Realiza Construtora aceita Minha Casa Minha Vida, soma de renda e uso de FGTS.\n\nPara eu reservar sua vaga na Lista VIP da Hubner Imóveis, qual é o seu nome completo?',
    },
  ];
  assert.deepEqual(
    resolverSugestoesContextuais({ historico: histTurno1, leadData: { nomeCompleto: null }, campanhaAtiva: true }),
    SUGESTOES_POR_ETAPA.pediuNome,
  );

  // 5. Turno 2: Pólen tem o nome completo e pergunta apenas morar ou investir -> pediuObjetivo
  const histTurno2 = [
    ...histTurno1,
    { autor: 'cliente', texto: 'Carlos Eduardo Silva' },
    { autor: 'ia', texto: 'Prazer, Carlos! Você busca esse apartamento para morar ou para investir?' },
  ];
  assert.deepEqual(
    resolverSugestoesContextuais({
      historico: histTurno2,
      leadData: { nomeCompleto: 'Carlos Eduardo Silva' },
      campanhaAtiva: true,
    }),
    SUGESTOES_POR_ETAPA.pediuObjetivo,
  );

  // 6. Turno 3: Pólen pergunta faixa de renda familiar -> pediuRendaFgts
  const histTurno3 = [
    ...histTurno2,
    { autor: 'cliente', texto: 'Busco para morar' },
    { autor: 'ia', texto: 'Excelente escolha! Qual é a faixa de renda familiar aproximada de vocês?' },
  ];
  assert.deepEqual(
    resolverSugestoesContextuais({
      historico: histTurno3,
      leadData: { nomeCompleto: 'Carlos Eduardo Silva', objetivo: 'morar' },
      campanhaAtiva: true,
    }),
    SUGESTOES_POR_ETAPA.pediuRendaFgts,
  );

  // 7. Turno 3b: Pólen pergunta especificamente sobre FGTS -> pediuFgts
  const histTurnoFgts = [
    ...histTurno3,
    { autor: 'cliente', texto: 'Renda familiar de R$ 4.500' },
    { autor: 'ia', texto: 'Ótimo, Carlos! Vocês pretendem usar o FGTS na entrada?' },
  ];
  assert.deepEqual(
    resolverSugestoesContextuais({
      historico: histTurnoFgts,
      leadData: { nomeCompleto: 'Carlos Eduardo Silva', objetivo: 'morar', rendaFamiliar: 'R$ 4.500' },
      campanhaAtiva: true,
    }),
    SUGESTOES_POR_ETAPA.pediuFgts,
  );
});

console.log(`\n${passou} verificações PASS${process.exitCode ? ' — COM FALHAS' : ''}`);
