/**
 * api/_gatilho.js — separa os blocos internos (`[GATILHO_HERMES: {...}]` e
 * `[POLEN_META: {...}]`) do texto exibido ao cliente.
 * ============================================================================
 * REGRAS:
 *   - Suporta JSON aninhado (ex.: `{"leadData":{...},"shouldHandoff":false}`)
 *     via extração por chaves `{...}` balanceadas;
 *   - Remove 100% de `[POLEN_META...` até o fechamento ou até o fim da string
 *     (mesmo quando truncado por `maxTokens` ou com fechamentos soltos);
 *   - Nunca vaza fragmentos internos para o WhatsApp ou simulador.
 * ============================================================================
 */

export const RE_GATILHO = /\[GATILHO_HERMES\s*:?\s*(\{[\s\S]*?\})\s*\]/gi;
const RE_LINHA = /^[ \t]*\[GATILHO_HERMES\s*:?\s*\{[\s\S]*?\}\s*\][ \t]*\r?\n?/gim;

export const RE_POLEN_META = /\[POLEN_META[\s\S]*$/gi;

const RE_ACAO = /^[A-Z][A-Z0-9_]{2,39}$/;

function textoLimpo(valor) {
  return String(valor ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrai objetos JSON balanceados iniciados após um marcador como `[POLEN_META:`.
 */
export function extrairJsonBalanceadoAposMarcador(texto, regexInicio) {
  const str = String(texto ?? '');
  const match = regexInicio.exec(str);
  if (!match) return null;

  const inicioBusca = match.index + match[0].length;
  const idxAbre = str.indexOf('{', inicioBusca);
  if (idxAbre < 0) return null;

  let nivel = 0;
  let emString = false;
  let escape = false;

  for (let i = idxAbre; i < str.length; i += 1) {
    const ch = str[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\' && emString) {
      escape = true;
      continue;
    }
    if (ch === '"') {
      emString = !emString;
      continue;
    }
    if (emString) continue;

    if (ch === '{') nivel += 1;
    else if (ch === '}') {
      nivel -= 1;
      if (nivel === 0) {
        const fatia = str.slice(idxAbre, i + 1);
        try {
          const parsed = JSON.parse(fatia);
          if (parsed && typeof parsed === 'object') return parsed;
        } catch {
          return null;
        }
        return null;
      }
    }
  }

  return null;
}

/**
 * Remove completamente qualquer bloco `[POLEN_META ...]` (inclusive aninhado,
 * incompleto/truncado até o fim da string ou fragmentos órfãos de fechamento).
 */
export function limparBlocosInternosPolen(texto) {
  return String(texto ?? '')
    // 1. Remove linhas ou blocos completos de GATILHO_HERMES (mesmo truncados no fim)
    .replace(RE_LINHA, '')
    .replace(RE_GATILHO, '')
    .replace(/\[GATILHO_HERMES[\s\S]*$/gi, '')
    // 2. Remove tudo desde `[POLEN_META` até o fim da string (cobre JSON aninhado e truncado)
    .replace(/^[ \t]*\[POLEN_META[\s\S]*$/gim, '')
    .replace(/\[POLEN_META[\s\S]*$/gi, '')
    // 3. Remove eventuais fragmentos órfãos de fechamento caso o início tenha sido cortado
    .replace(/,?\s*"shouldHandoff"\s*:\s*(?:true|false)[\s\S]*?\}\s*\]?/gi, '')
    .replace(/,?\s*"handoffReason"\s*:\s*"[^"]*"\s*\}\s*\]?/gi, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * @param {string} textoBruto
 * @returns {{texto: string, gatilho: null | {acao: string, motivo: string}, polenMeta?: object | null}}
 */
export function separarGatilho(textoBruto) {
  const texto = String(textoBruto ?? '');
  const partes = [...texto.matchAll(RE_GATILHO)];
  const polenMeta = extrairJsonBalanceadoAposMarcador(texto, /\[POLEN_META\s*:?\s*/i);

  const limpo = limparBlocosInternosPolen(texto);

  let gatilho = null;
  for (const parte of partes) {
    try {
      const objeto = JSON.parse(parte[1]);
      const acao = textoLimpo(objeto?.acao).toUpperCase();
      if (RE_ACAO.test(acao)) {
        gatilho = { acao, motivo: textoLimpo(objeto?.motivo).slice(0, 160) };
        break;
      }
    } catch {
      // JSON inválido: o marcador já saiu do texto, segue sem gatilho.
    }
  }

  if (!gatilho && polenMeta?.shouldHandoff === true) {
    gatilho = {
      acao: 'CHAMAR_CORRETOR',
      motivo: textoLimpo(polenMeta.handoffReason || 'Lead qualificado pela Pólen').slice(0, 160),
    };
  }

  return {
    texto: limpo,
    gatilho,
    ...(polenMeta ? { polenMeta } : {}),
  };
}
