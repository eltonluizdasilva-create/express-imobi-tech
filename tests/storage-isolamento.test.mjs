/**
 * storage-isolamento.test.mjs — isolamento do Firebase Storage (D-23.45).
 *
 * Verificações TEXTUAIS (sem Emulator), rodam em `node --test tests/`.
 * A matriz dinâmica contra o Storage Emulator fica em
 * tests/storage.rules.test.mjs (`npm run test:rules`).
 *
 * O que este teste protege — regressões reais da versão anterior:
 *   1. `oficinas/{id}/{allPaths=**}` com `read: if autenticado()` expunha
 *      vistoria, nota fiscal e documento de crédito de qualquer tenant a
 *      qualquer conta logada → o padrão agora é MEMBRO;
 *   2. `write` + `tamanhoOk()` negava todo `delete` (request.resource não
 *      existe no delete) → deletes têm regra própria;
 *   3. upload sem metadata de contentType gravava octet-stream → todo upload
 *      passa por src/lib/uploadStorage.js;
 *   4. falha de upload virava `null` silencioso e a tela salvava registro sem
 *      arquivo → agora avisa e lança `ErroUpload`;
 *   5. prefixo novo de Storage sem classificação pública/privada.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');

const rules = ler('storage.rules');
const uploadStorage = ler('src/lib/uploadStorage.js');
const uploadImage = ler('src/components/desmanche/uploadImage.js');
const gravacao = ler('src/lib/importacao/gravacao.js');

/** Pasta de Storage liberada para leitura anônima (página pública / portal). */
const PASTAS_PUBLICAS = ['imoveis', 'migracao-imoveis', 'vistorias', 'desmanche', 'os'];
/** Pasta de Storage só para membro do tenant (nome citado no código). */
const PASTAS_PRIVADAS = ['desmanche_doc', 'credito'];

/**
 * Corpo de um `match /<caminho> {` do storage.rules, contando chaves.
 * Devolve `null` quando o caminho não é declarado.
 */
function corpoDoMatch(caminho) {
  const linhas = rules.split(/\r?\n/);
  const inicio = linhas.findIndex(
    (linha) => linha.includes(`match /${caminho}`) && /\{\s*$/.test(linha),
  );
  if (inicio < 0) return null;

  const corpo = [];
  let nivel = 0;
  for (let i = inicio; i < linhas.length; i += 1) {
    const linha = linhas[i];
    if (i > inicio) corpo.push(linha);
    nivel += (linha.match(/\{/g) || []).length;
    nivel -= (linha.match(/\}/g) || []).length;
    if (nivel <= 0 && i > inicio) break;
  }
  return corpo.join('\n');
}

/** Quantas vezes um trecho aparece (para contar permissões do bloco). */
const contar = (texto, alvo) => texto.split(alvo).length - 1;

test('1. storage.rules compila na forma: um rules_version, um service, chaves fechadas', () => {
  assert.equal((rules.match(/rules_version\s*=/g) || []).length, 1, 'rules_version duplicado quebra o deploy');
  assert.equal((rules.match(/service firebase\.storage/g) || []).length, 1, 'um único service');
  assert.equal(
    (rules.match(/\{/g) || []).length,
    (rules.match(/\}/g) || []).length,
    'chaves desbalanceadas = arquivo truncado',
  );
  assert.ok(rules.trimEnd().endsWith('}'), 'o arquivo tem que terminar no fecho do service');
});

test('2. membroOficina() repete as três condições de firestore.rules', () => {
  const corpo = corpoDoMatch('b/{bucket}/o');
  assert.ok(corpo, 'o match raiz existe');

  const funcao = corpo.slice(corpo.indexOf('function membroOficina'));
  assert.ok(funcao, 'membroOficina() precisa existir');

  assert.match(funcao, /request\.auth\.uid == oficinaId/, 'dono da conta: uid == oficinaId');
  assert.match(
    funcao,
    /firestore\.exists\(\/databases\/\(default\)\/documents\/usuarios\/\$\(request\.auth\.uid\)\)/,
    'corretor da equipe: usuarios/{uid} existe (cross-service)',
  );
  assert.match(
    funcao,
    /firestore\.get\(\/databases\/\(default\)\/documents\/usuarios\/\$\(request\.auth\.uid\)\)\.data\.oficinaId == oficinaId/,
    'e aponta para o tenant',
  );

  assert.match(funcao, /adminPlataforma\(\) \|\|/, 'admin da plataforma continua passando por membroOficina()');
  assert.match(
    corpo,
    /function adminPlataforma\(\) \{\s*return autenticado\(\) && request\.auth\.token\.get\('admin', false\) == true;/,
    "claim admin: true lido com token.get('admin', false) — acesso direto a claim ausente gera EvaluationException",
  );

});

test('3. leitura pública é lista explícita e SÓ leitura', () => {
  for (const pasta of PASTAS_PUBLICAS) {
    const corpo = corpoDoMatch(`oficinas/{oficinaId}/${pasta}/{allPaths=**}`);
    assert.ok(corpo, `storage.rules precisa declarar o bloco público de ${pasta}/`);
    assert.match(corpo, /allow read: if true;/, `${pasta}/ é lida por visitante anônimo`);
    assert.ok(
      !/allow (write|create|update|delete)/.test(corpo),
      `${pasta}/ é público só para LER — escrita passa pela regra de membro`,
    );
  }
});

test('4. nada de "qualquer conta logada lê tudo" (regressão do vazamento)', () => {
  assert.ok(
    !/allow read[^;]*if autenticado\(\)/.test(rules),
    'a regra antiga `read: if autenticado()` expunha arquivo de outro tenant',
  );
  assert.ok(
    !/allow read, write:\s*if\s+(true|autenticado\(\))/.test(rules),
    'nenhum bloco libera leitura e escrita juntas',
  );


  for (const pasta of PASTAS_PUBLICAS) {
    const corpo = corpoDoMatch(`oficinas/{oficinaId}/${pasta}/{allPaths=**}`);
    assert.ok(!corpo.includes('desmanche_doc'), `${pasta}/ não pode arrastar desmanche_doc/ para o público`);
  }

  const generico = corpoDoMatch('oficinas/{oficinaId}/{pasta}/{allPaths=**}');
  assert.ok(generico, 'existe o bloco genérico de pasta do tenant');
  assert.match(generico, /allow read: if pasta != 'credito' && membroOficina\(oficinaId\);/);
});


test('5. crédito é o caminho mais estrito: só membro, só imagem/PDF, 12 MB', () => {
  for (const caminho of [
    'oficinas/{oficinaId}/credito/{processoId}/{arquivo}',
    'oficinas/{oficinaId}/credito/{arquivo}',
  ]) {
    const corpo = corpoDoMatch(caminho);
    assert.ok(corpo, `falta o bloco ${caminho}`);
    assert.match(corpo, /allow read: if membroOficina\(oficinaId\);/, 'documento de crédito não é público');
    assert.match(
      corpo,
      /allow create, update: if membroOficina\(oficinaId\) && tipoPermitido\(\) && tamanhoOk\(\);/,
    );
    assert.match(corpo, /allow delete: if membroOficina\(oficinaId\);/);
  }

  assert.match(rules, /function tipoPermitido\(\)[\s\S]*?contentType\.matches\('image\/\.\*'\)/, 'image/*');
  assert.match(rules, /contentType == 'application\/pdf'/, 'PDF');

  const generico = corpoDoMatch('oficinas/{oficinaId}/{pasta}/{allPaths=**}');
  assert.ok(
    !generico.includes('tipoPermitido'),
    'tipoPermitido() não entra no bloco genérico: regra somada reabriria o crédito',
  );
  assert.equal(
    contar(generico, "pasta != 'credito'"),
    3,
    'as três permissões do bloco genérico excluem credito/',
  );
});

test('6. delete tem regra própria (não herda tamanhoOk de write)', () => {
  const deletes = rules.match(/allow delete:/g) || [];
  assert.equal(deletes.length, 3, 'delete no crédito (2 blocos) + bloco genérico do tenant');

  assert.ok(!/allow write:/.test(rules), '`allow write` somado com tamanhoOk() negava todo delete');

  const generico = corpoDoMatch('oficinas/{oficinaId}/{pasta}/{allPaths=**}');
  assert.match(generico, /allow delete: if pasta != 'credito' && membroOficina\(oficinaId\);/);
});

test('7. fora de oficinas/ é negado por padrão', () => {
  const negado = corpoDoMatch('{allPaths=**}');
  assert.ok(negado, 'o default deny precisa existir');
  assert.match(negado, /allow read, write: if false;/);
});

test('8. limite de 12 MB é o mesmo nos dois lados (rules × uploadStorage)', () => {
  assert.match(rules, /request\.resource\.size < 12 \* 1024 \* 1024/, 'tamanhoOk() usa 12 MB');
  assert.match(
    uploadStorage,
    /export const TAMANHO_MAXIMO_UPLOAD = 12 \* 1024 \* 1024/,
    'a validação local precisa espelhar o limite da regra',
  );
});

test('9. todo upload manda contentType real e nunca engole falha em null', () => {
  for (const [nome, fonte] of [
    ['src/components/desmanche/uploadImage.js', uploadImage],
    ['src/lib/importacao/gravacao.js', gravacao],
  ]) {
    assert.match(fonte, /from '[^']*uploadStorage(\.js)?'/, `${nome} importa o contrato único`);

    assert.match(fonte, /contentType:\s*contentTypeDoUpload\(/, `${nome} envia o contentType real no metadata`);
    assert.match(fonte, /validarArquivoParaUpload\(/, `${nome} valida antes de gastar banda`);
    assert.match(fonte, /avisarErroUpload\(/, `${nome} avisa o usuário`);
    assert.match(fonte, /throw new ErroUpload/, `${nome} lança ErroUpload em vez de devolver null`);
    assert.ok(!/catch\s*\([^)]*\)\s*\{\s*return null/.test(fonte), `${nome} não pode ter catch → return null`);
  }

  assert.ok(
    /return Promise\.all\(lista\.map/.test(uploadImage),
    'uploadImages não pode mais filtrar as falhas: um arquivo que não subiu aborta o lote',
  );
  assert.match(uploadImage, /return Promise\.all\(/, 'o lote inteiro falha junto');
  assert.match(uploadImage, /prefix = 'desmanche'/, 'prefixo padrão do desmanche continua o mesmo');
});

test('10. o prefixo de toda pasta usada no código está classificado nas rules', () => {
  const arquivos = readdirSync(new URL('../src', import.meta.url), { recursive: true })
    .map((caminho) => String(caminho).replace(/\\/g, '/'))
    .filter((caminho) => /\.(js|jsx)$/.test(caminho));

  const prefixos = new Set();
  const escreveNoStorage = (fonte) =>
    fonte.includes("from 'firebase/storage'") || fonte.includes('from "firebase/storage"');

  for (const arquivo of arquivos) {
    const fonte = ler(`src/${arquivo}`);

    for (const achado of fonte.matchAll(/uploadImages?\([^;]*?oficinaId\s*,\s*'([^']+)'/g)) {
      prefixos.add(achado[1]);
    }
    for (const achado of fonte.matchAll(/PASTA_FOTOS\s*=\s*'([^']+)'/g)) prefixos.add(achado[1]);

    // `oficinas/${id}/pasta/...` só interessa em módulo que fala com o Storage:
    // o mesmo formato é usado em caminho de documento do Firestore.
    if (!escreveNoStorage(fonte) && arquivo !== 'lib/credito/documentos.js') continue;
    for (const achado of fonte.matchAll(/oficinas\/\$\{[a-zA-Z]+\}\/([a-zA-Z0-9_-]+)\//g)) {
      prefixos.add(achado[1]);
    }
  }

  // Guarda da própria extração: os prefixos conhecidos têm que aparecer.
  const conhecidos = PASTAS_PUBLICAS.filter((pasta) => pasta !== 'imoveis' && pasta !== 'os');
  for (const esperado of [...conhecidos, ...PASTAS_PRIVADAS]) {
    assert.ok(prefixos.has(esperado), `a extração deveria achar o prefixo '${esperado}' no src/`);
  }

  const classificados = new Set([...PASTAS_PUBLICAS, ...PASTAS_PRIVADAS]);
  for (const prefixo of prefixos) {
    assert.ok(
      classificados.has(prefixo),
      `o prefixo '${prefixo}' subiu no código mas não está classificado em storage.rules — decida se é público (allow read: if true) ou privado (só membro) antes de publicar`,
    );
  }
});
