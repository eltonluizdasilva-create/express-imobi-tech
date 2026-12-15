import process from 'node:process';

const PROVEDORES_ZARA = [
  {
    nome: 'deepseek',
    chave: () => process.env.DEEPSEEK_API_KEY,
    modelos: ['deepseek-chat'],
    url: 'https://api.deepseek.com/chat/completions',
    formato: 'openai',
  },
  {
    nome: 'groq',
    chave: () => process.env.GROQ_API_KEY,
    modelos: ['openai/gpt-oss-120b'],
    url: 'https://api.groq.com/openai/v1/chat/completions',
    formato: 'openai',
  },
  {
    nome: 'gemini',
    chave: () => process.env.GEMINI_API_KEY,
    modelos: ['gemini-3.5-flash-lite'],
    formato: 'gemini',
  },
];

function extrairTexto(provedor, corpo) {
  if (provedor.formato === 'gemini') {
    return (corpo?.candidates?.[0]?.content?.parts || [])
      .map((parte) => parte?.text || '')
      .join('')
      .trim();
  }
  return String(corpo?.choices?.[0]?.message?.content || '').trim();
}

async function chamarModelo(provedor, modelo, chave, sistema, prompt, timeoutMs) {
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  };
  let url;
  if (provedor.formato === 'gemini') {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`;
    init.headers['x-goog-api-key'] = chave;
    init.body = JSON.stringify({
      systemInstruction: { parts: [{ text: sistema }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 1400 },
    });
  } else {
    url = provedor.url;
    init.headers.Authorization = `Bearer ${chave}`;
    init.body = JSON.stringify({
      model: modelo,
      messages: [
        { role: 'system', content: sistema },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 1400,
    });
  }

  const resposta = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const texto = await resposta.text();
  let dados;
  try {
    dados = texto ? JSON.parse(texto) : {};
  } catch {
    throw new Error(`${provedor.nome}/${modelo}: resposta inválida do provedor`);
  }
  if (!resposta.ok) {
    const motivo = String(dados?.error?.message || resposta.statusText || 'erro do provedor').slice(0, 180);
    throw new Error(`${provedor.nome}/${modelo}: HTTP ${resposta.status} — ${motivo}`);
  }

  const conteudo = extrairTexto(provedor, dados);
  if (!conteudo) throw new Error(`${provedor.nome}/${modelo}: resposta sem texto`);
  return { provedor: provedor.nome, modelo, texto: conteudo };
}

export async function gerarRespostaZara({ sistema, prompt } = {}) {
  const disponiveis = PROVEDORES_ZARA
    .map((provedor) => ({ provedor, chave: String(provedor.chave() || '').trim() }))
    .filter((item) => item.chave);
  if (!disponiveis.length) {
    throw Object.assign(new Error('Nenhuma chave de IA do servidor está configurada.'), {
      codigo: 'ia-sem-chave',
      status: 503,
    });
  }

  const primario = disponiveis.find((item) => item.provedor.nome !== 'gemini') || disponiveis[0];
  const fallback =
    disponiveis.find((item) => item.provedor.nome === 'gemini' && item !== primario) ||
    disponiveis.find((item) => item !== primario);
  const fila = [primario, fallback].filter(Boolean);
  const falhas = [];
  for (const [indice, { provedor, chave }] of fila.entries()) {
    for (const modelo of provedor.modelos) {
      try {
        return await chamarModelo(provedor, modelo, chave, sistema, prompt, indice === 0 ? 6000 : 3000);
      } catch (erro) {
        falhas.push(String(erro?.message || erro));
      }
    }
  }

  throw Object.assign(
    new Error(`Nenhum provedor de IA respondeu: ${falhas.slice(0, 3).join(' | ')}`),
    { codigo: 'ia-indisponivel', status: 502 },
  );
}
