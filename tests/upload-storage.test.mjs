/**
 * upload-storage.test.mjs — contrato único de upload (D-23.45).
 *
 * O que este teste protege:
 *   1. `contentTypeDoUpload` devolve o tipo REAL (antes ia sem metadata e o
 *      Storage gravava application/octet-stream — preview quebrado e
 *      `tipoPermitido()` do crédito derrubando JPEG/PDF legítimo);
 *   2. `validarArquivoParaUpload` usa o MESMO limite de `storage.rules`
 *      (`tamanhoOk()` = 12 MB, comparação estrita) — erro local e imediato;
 *   3. `mensagemDoErroUpload` traduz o código do SDK para português;
 *   4. `avisarErroUpload` nunca é silencioso: entrega a mensagem ao ouvinte
 *      registrado e sempre loga (antes o catch devolvia `null` calado);
 *   5. `ErroUpload` preserva código/arquivo/causa para o caller decidir.
 *
 * Funções puras → sem Emulator, roda em `node --test tests/`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ErroUpload,
  TAMANHO_MAXIMO_UPLOAD,
  avisarErroUpload,
  contentTypeDoUpload,
  formatarTamanho,
  mensagemDoErroUpload,
  registrarOuvinteAvisoUpload,
  validarArquivoParaUpload,
} from '../src/lib/uploadStorage.js';

test('1. contentTypeDoUpload devolve o tipo real, com o blob compactado na frente', () => {
  assert.equal(
    contentTypeDoUpload({ type: 'image/jpeg' }, { type: 'image/png' }),
    'image/jpeg',
    'o que o Storage recebe é o blob compactado, então ele manda',
  );
  assert.equal(
    contentTypeDoUpload({ type: '' }, { type: 'image/png' }),
    'image/png',
    'compressão devolveu blob sem tipo → cai no original',
  );
  assert.equal(contentTypeDoUpload({ type: 'APPLICATION/PDF' }), 'application/pdf', 'normaliza caixa');
  assert.equal(contentTypeDoUpload({ type: '  image/webp  ' }), 'image/webp', 'apararia espaços');
  assert.equal(contentTypeDoUpload({ type: 'image/svg+xml' }), 'image/svg+xml', 'aceita subtipo com +');
  assert.equal(contentTypeDoUpload({ type: 'text/plain' }), 'text/plain', 'fora do crédito, qualquer tipo');
});

test('2. contentTypeDoUpload nunca inventa tipo: sem metadata vira octet-stream', () => {
  const padrao = 'application/octet-stream';
  assert.equal(contentTypeDoUpload(null), padrao);
  assert.equal(contentTypeDoUpload(undefined, undefined), padrao);
  assert.equal(contentTypeDoUpload({ type: 'image/' }), padrao, 'tipo truncado não passa na regex');
  assert.equal(contentTypeDoUpload({ type: 'jpeg' }), padrao, 'sem barra não é mime type');
  assert.equal(contentTypeDoUpload({ type: 42 }), padrao, 'type não-string é ignorado');
});

test('3. validarArquivoParaUpload usa o mesmo limite das rules (12 MB, estrito)', () => {
  assert.equal(TAMANHO_MAXIMO_UPLOAD, 12 * 1024 * 1024);
  assert.equal(validarArquivoParaUpload(null), 'Nenhum arquivo selecionado.');
  assert.equal(validarArquivoParaUpload({ size: 0 }), 'Arquivo vazio — escolha outro arquivo.');

  assert.equal(validarArquivoParaUpload({ size: 1 }), '', '1 byte é válido');
  assert.equal(
    validarArquivoParaUpload({ size: TAMANHO_MAXIMO_UPLOAD - 1 }),
    '',
    'um byte abaixo do limite ainda sobe (rules usa <)',
  );

  const noLimite = validarArquivoParaUpload({ size: TAMANHO_MAXIMO_UPLOAD });
  assert.match(noLimite, /muito grande \(12,0 MB\)/, 'exatamente 12 MB é recusado — igual a tamanhoOk()');
  assert.match(noLimite, /limite por arquivo é 12,0 MB/);
  assert.equal(
    validarArquivoParaUpload({ size: TAMANHO_MAXIMO_UPLOAD + 1 }),
    noLimite,
    'acima do limite, mesma mensagem',
  );
});

test('4. formatarTamanho escreve em português (B / KB / MB com vírgula)', () => {
  assert.equal(formatarTamanho(0), '0 B');
  assert.equal(formatarTamanho(512), '512 B');
  assert.equal(formatarTamanho(1024), '1 KB');
  assert.equal(formatarTamanho(830 * 1024), '830 KB');
  assert.equal(formatarTamanho(12 * 1024 * 1024), '12,0 MB');

test('5. mensagemDoErroUpload traduz o código do SDK (e não vaza stack)', () => {
  assert.match(mensagemDoErroUpload({ code: 'storage/unauthorized' }), /Sem permissão/);
  assert.match(mensagemDoErroUpload({ code: 'storage/quota-exceeded' }), /espaço de armazenamento/);
  assert.match(mensagemDoErroUpload({ code: 'storage/retry-limit-exceeded' }), /A conexão caiu/);
  assert.match(mensagemDoErroUpload({ code: 'storage/network-request-failed' }), /A conexão caiu/);
  assert.match(mensagemDoErroUpload({ code: 'storage/canceled' }), /cancelado/);
  assert.match(mensagemDoErroUpload({ code: 'storage/invalid-argument' }), /Arquivo inválido/);

  const generica = mensagemDoErroUpload({ code: 'storage/unknown' });
  assert.equal(generica, 'Não foi possível enviar o arquivo. Tente novamente.');
  assert.equal(mensagemDoErroUpload(null), generica, 'erro sem código também tem mensagem');
  assert.match(mensagemDoErroUpload({ name: 'StorageUnauthorizedError' }), /Sem permissão/, 'aceita name');
});

test('6. ErroUpload preserva código, arquivo e causa', () => {
  const causa = new Error('boom');
  const erro = new ErroUpload('não subiu', { causa, codigo: 'storage/unauthorized', arquivo: 'foto.jpg' });
  assert.ok(erro instanceof Error);
  assert.equal(erro.name, 'ErroUpload');
  assert.equal(erro.message, 'não subiu');
  assert.equal(erro.codigo, 'storage/unauthorized');
  assert.equal(erro.arquivo, 'foto.jpg');
  assert.equal(erro.causa, causa);

  const vazio = new ErroUpload('sem extras');
  assert.equal(vazio.codigo, '');
  assert.equal(vazio.arquivo, '');
  assert.equal(vazio.causa, null);
});

test('7. avisarErroUpload entrega ao ouvinte registrado e sempre loga', () => {
  const recebidos = [];
  const cancelar = registrarOuvinteAvisoUpload((texto, contexto) => recebidos.push({ texto, contexto }));

  const logOriginal = console.error;
  const logs = [];
  console.error = (...args) => logs.push(args);
  try {
    const texto = avisarErroUpload('Foto 2 do imóvel não subiu.', { arquivo: 'foto-2.webp' });
    assert.equal(texto, 'Foto 2 do imóvel não subiu.');
  } finally {
    console.error = logOriginal;
  }

  assert.equal(recebidos.length, 1, 'a tela é avisada');
  assert.equal(recebidos[0].texto, 'Foto 2 do imóvel não subiu.');
  assert.equal(recebidos[0].contexto.arquivo, 'foto-2.webp');
  assert.equal(logs.length, 1, 'nunca é silencioso: o console.error acontece sempre');
  assert.equal(logs[0][0], '[upload]');

  cancelar();
  const log2 = console.error;
  console.error = () => {};
  try {
    avisarErroUpload('depois de cancelar');
  } finally {
    console.error = log2;
  }
  assert.equal(recebidos.length, 1, 'depois de cancelar o ouvinte não recebe mais nada');
});

test('8. ouvinte que quebra não derruba o upload nem esconde o aviso', () => {
  const cancelarQuebrado = registrarOuvinteAvisoUpload(() => {
    throw new Error('ouvinte com bug');
  });
  const recebidos = [];
  const cancelarBom = registrarOuvinteAvisoUpload((texto) => recebidos.push(texto));

  const logOriginal = console.error;
  console.error = () => {};
  try {
    const texto = avisarErroUpload('mensagem crítica');
    assert.equal(texto, 'mensagem crítica');
  } finally {
    console.error = logOriginal;
  }

  assert.deepEqual(recebidos, ['mensagem crítica'], 'o ouvinte bom continua recebendo');
  cancelarQuebrado();
  cancelarBom();
});

test('9. registrarOuvinteAvisoUpload ignora o que não é função', () => {
  const descartar = registrarOuvinteAvisoUpload(null);
  assert.equal(typeof descartar, 'function');
  assert.equal(descartar(), undefined, 'cancelar um ouvinte inexistente não estoura');
});

  assert.equal(formatarTamanho(1.5 * 1024 * 1024), '1,5 MB');
  assert.equal(formatarTamanho(null), '0 B');
});
