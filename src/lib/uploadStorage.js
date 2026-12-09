/**
 * uploadStorage.js — contrato único de upload para o Firebase Storage (D-23.45)
 * ============================================================================
 * Todo ponto de upload do produto passa por aqui. Três garantias:
 *
 *  1. contentType REAL no metadata (`file.type` / `blob.type`).
 *     Sem metadata o Storage grava `application/octet-stream` e a regra
 *     `tipoPermitido()` do crédito derruba upload legítimo (JPEG, PDF).
 *
 *  2. Falha de upload NUNCA vira `null` silencioso.
 *     Antes: `catch { return null }` → a foto sumia da tela e o usuário
 *     achava que tinha salvo. Agora: toast visível na tela + `ErroUpload`
 *     lançado, para o fluxo parar em vez de gravar registro sem arquivo.
 *
 *  3. Limite espelhado de `storage.rules` (`tamanhoOk()`), validado ANTES de
 *     gastar banda — erro local e imediato em vez de permission-denied.
 *
 * As funções puras (`contentTypeDoUpload`, `mensagemDoErroUpload`,
 * `validarArquivoParaUpload`) são cobertas por tests/upload-storage.test.mjs.
 * ============================================================================
 */

/** Limite do arquivo no Storage. Espelha `tamanhoOk()` em storage.rules. */
export const TAMANHO_MAXIMO_UPLOAD = 12 * 1024 * 1024; // 12 MB

const TIPO_PADRAO = 'application/octet-stream';
const REGEX_TIPO = /^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/i;

/** Erro de upload com código do SDK preservado (para o caller decidir). */
export class ErroUpload extends Error {
  constructor(mensagem, { causa = null, codigo = '', arquivo = '' } = {}) {
    super(mensagem);
    this.name = 'ErroUpload';
    this.causa = causa;
    this.codigo = codigo;
    this.arquivo = arquivo;
  }
}

/** Formata bytes para a mensagem do usuário (12 MB, 830 KB…). */
export function formatarTamanho(bytes) {
  const valor = Number(bytes) || 0;
  if (valor < 1024) return `${valor} B`;
  if (valor < 1024 * 1024) return `${Math.round(valor / 1024)} KB`;
  return `${(valor / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/**
 * contentType REAL do que está subindo.
 * O blob compactado manda (é o que o Storage recebe); o original é o
 * fallback quando a compressão devolveu o próprio arquivo.
 */
export function contentTypeDoUpload(compactado, original = null) {
  const candidatos = [compactado?.type, original?.type];
  for (const tipo of candidatos) {
    if (typeof tipo !== 'string') continue;
    const limpo = tipo.trim().toLowerCase();
    if (REGEX_TIPO.test(limpo)) return limpo;
  }
  return TIPO_PADRAO;
}

/** Erro do SDK → mensagem em português que o usuário entende. */
export function mensagemDoErroUpload(erro) {
  const codigo = String(erro?.code || erro?.name || '').toLowerCase();
  if (codigo.includes('unauthorized'))
    return 'Sem permissão para enviar arquivos nesta conta. Confirme se a sessão está ativa e se o arquivo é da sua imobiliária/oficina.';
  if (codigo.includes('quota-exceeded'))
    return 'O espaço de armazenamento da conta acabou. Libere arquivos antigos e tente de novo.';
  if (codigo.includes('retry-limit-exceeded') || codigo.includes('network') || codigo.includes('unavailable'))
    return 'A conexão caiu durante o envio. Tente novamente.';
  if (codigo.includes('canceled')) return 'O envio foi cancelado antes de terminar.';
  if (codigo.includes('invalid-argument')) return 'Arquivo inválido para envio. Escolha outro arquivo.';
  return 'Não foi possível enviar o arquivo. Tente novamente.';
}

/** Validação local (mesmo limite das rules). Devolve '' quando está ok. */
export function validarArquivoParaUpload(arquivo) {
  if (!arquivo) return 'Nenhum arquivo selecionado.';
  const tamanho = Number(arquivo.size) || 0;
  if (tamanho <= 0) return 'Arquivo vazio — escolha outro arquivo.';
  if (tamanho >= TAMANHO_MAXIMO_UPLOAD)
    return `Arquivo muito grande (${formatarTamanho(tamanho)}). O limite por arquivo é ${formatarTamanho(TAMANHO_MAXIMO_UPLOAD)}.`;
  return '';
}

/* ------------------------- aviso visível ao usuário ------------------------ */

const ouvintes = new Set();

/**
 * Permite que uma tela (React) mostre o erro do jeito dela.
 * Sem ouvinte registrado, o módulo renderiza o toast sozinho.
 */
export function registrarOuvinteAvisoUpload(ouvinte) {
  if (typeof ouvinte !== 'function') return () => {};
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

function exibirToast(mensagem) {
  if (typeof document === 'undefined' || !document.body) return false;

  let container = document.getElementById('expressimobi-aviso-upload');
  if (!container) {
    container = document.createElement('div');
    container.id = 'expressimobi-aviso-upload';
    container.setAttribute('role', 'alert');
    container.setAttribute('aria-live', 'assertive');
    Object.assign(container.style, {
      position: 'fixed',
      right: '24px',
      bottom: '24px',
      zIndex: '2147483647',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      maxWidth: '380px',
      pointerEvents: 'none',
    });
    document.body.appendChild(container);
  }

  const aviso = document.createElement('div');
  aviso.textContent = mensagem;
  aviso.title = 'Clique para fechar';
  Object.assign(aviso.style, {
    pointerEvents: 'auto',
    cursor: 'pointer',
    background: '#0f172a',
    color: '#fecdd3',
    border: '1px solid #f43f5e',
    borderLeft: '4px solid #f43f5e',
    borderRadius: '12px',
    padding: '12px 14px',
    fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    fontSize: '13px',
    lineHeight: '1.45',
    boxShadow: '0 18px 40px rgba(2,4,8,0.55)',
  });

  const remover = () => aviso.remove();
  aviso.addEventListener('click', remover);
  container.appendChild(aviso);
  setTimeout(remover, 9000);
  return true;
}

/**
 * Avisa o usuário que o upload falhou. Sempre loga; na tela vira toast
 * (ou o que o ouvinte registrado decidir mostrar). Nunca silencioso.
 */
export function avisarErroUpload(mensagem, contexto = {}) {
  const texto = String(mensagem || 'Não foi possível enviar o arquivo.');
  console.error('[upload]', texto, contexto?.arquivo || '', contexto?.erro || '');

  let mostrado = false;
  ouvintes.forEach((ouvinte) => {
    try {
      ouvinte(texto, contexto);
      mostrado = true;
    } catch (erroOuvinte) {
      console.error('[upload] ouvinte de aviso falhou:', erroOuvinte);
    }
  });

  if (!mostrado) mostrado = exibirToast(texto);
  if (!mostrado && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(texto);
  }

  return texto;
}
