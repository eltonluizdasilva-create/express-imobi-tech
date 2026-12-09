/**
 * storage.rules.test.mjs — suíte DINÂMICA do isolamento do Firebase Storage
 * ============================================================================
 * Exercita o `storage.rules` real contra o Storage Emulator (e o Firestore
 * Emulator, por causa do `firestore.get()` cross-service de membroOficina),
 * no projeto isolado `demo-express-imobi`.
 *
 * O que muda em relação à regra antiga (D-23.45):
 *   • `read: if autenticado()` em `oficinas/{id}/{allPaths=**}` vazava vistoria,
 *     nota fiscal e documento de crédito entre tenants → aqui o caso
 *     "oficina B lê arquivo privado de A" tem que ser NEGADO;
 *   • `write` com `tamanhoOk()` negava todo delete → o caso "membro apaga" tem
 *     que ser PERMITIDO;
 *   • contentType sem metadata quebrava `tipoPermitido()` → crédito é testado
 *     com imagem, PDF e text/html.
 *
 * Negação é validada como `storage/unauthorized`; qualquer outro erro faz o
 * teste falhar com a causa na mensagem. Sem emulador no ar, a suíte se marca
 * como SKIP (para `node --test tests/` continuar verde).
 *
 * Execução:
 *   npm run test:rules
 *   # ou: npx firebase emulators:exec --only firestore,storage \
 *   #       --project demo-express-imobi "node --test tests/storage.rules.test.mjs"
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const PROJETO = 'demo-express-imobi';
const RAIZ = new URL('../', import.meta.url);

function hostDaEnv(valor, portaPadrao) {
  const [host, porta] = String(valor).split(':');
  return { host: host || '127.0.0.1', port: Number(porta) || portaPadrao };
}

const hostFirestore = process.env.FIRESTORE_EMULATOR_HOST || '';
const hostStorage =
  process.env.FIREBASE_STORAGE_EMULATOR_HOST || process.env.STORAGE_EMULATOR_HOST || '';

if (!hostFirestore || !hostStorage) {
  test('storage.rules (dinâmico) — emulador fora do ar', (t) => {
    t.skip('Rode `npm run test:rules` (sobe Firestore + Storage Emulator).');
  });
} else {
  const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');

  const ambiente = await initializeTestEnvironment({
    projectId: PROJETO,
    firestore: {
      rules: readFileSync(new URL('firestore.rules', RAIZ), 'utf8'),
      ...hostDaEnv(hostFirestore, 8080),
    },
    storage: {
      rules: readFileSync(new URL('storage.rules', RAIZ), 'utf8'),
      ...hostDaEnv(hostStorage, 9199),
    },
  });

  const DONO_A = 'oficinaA';
  const DONO_B = 'oficinaB';
  const CORRETOR_A = 'corretor-da-oficina-a';
  const SEM_VINCULO = 'turista-sem-oficina';
  const ADMIN = 'admin-da-plataforma';

  const CAMINHOS = {
    desmanche: 'oficinas/oficinaA/desmanche/1712345678_peca.jpg',
    vistoria: 'oficinas/oficinaA/vistorias/1712345678_sala.jpg',
    migracao: 'oficinas/oficinaA/migracao-imoveis/1712345678-foto.webp',
    vitrine: 'oficinas/oficinaA/imoveis/1712345678-capa.jpg',
    os: 'oficinas/oficinaA/os/1712345678-status.jpg',
    notaFiscal: 'oficinas/oficinaA/desmanche_doc/1712345678_nota.pdf',
    credito: 'oficinas/oficinaA/credito/processo-1/renda.pdf',
  };

  /** Pastas liberadas ao visitante anônimo (página pública / portal). */
  const PUBLICAS = [
    CAMINHOS.desmanche,
    CAMINHOS.vistoria,
    CAMINHOS.migracao,
    CAMINHOS.vitrine,
    CAMINHOS.os,
  ];

  const BYTES = new Uint8Array([37, 80, 68, 70]); // %PDF — conteúdo irrelevante para a regra

  const storageDe = (uid, claims = {}) => ambiente.authenticatedContext(uid, claims).storage();
  const storageAnonimo = () => ambiente.unauthenticatedContext().storage();

  async function semear(caminho, contentType = 'image/jpeg') {
    await ambiente.withSecurityRulesDisabled(async (contexto) => {
      await contexto.storage().ref(caminho).put(BYTES, { contentType });
    });
  }

  async function devePermitir(promessa, descricao) {
    try {
      await promessa;
    } catch (erro) {
      assert.fail(`${descricao}: deveria ser PERMITIDO, mas veio ${erro?.code || erro?.message}`);
    }
  }

  async function deveNegar(promessa, descricao) {
    try {
      await promessa;
    } catch (erro) {
      assert.equal(
        erro?.code,
        'storage/unauthorized',
        `${descricao}: esperado storage/unauthorized, veio ${erro?.code} (${erro?.message})`,
      );
      return;
    }
    assert.fail(`${descricao}: a operação foi PERMITIDA e devia ser NEGADA`);
  }

  // Fixtures: o corretor da equipe precisa de usuarios/{uid}.oficinaId no
  // Firestore (é o que a regra lê via cross-service); os arquivos cobrem
  // cada pasta que o produto usa hoje.
  await ambiente.withSecurityRulesDisabled(async (contexto) => {
    await contexto
      .firestore()
      .doc(`usuarios/${CORRETOR_A}`)
      .set({ oficinaId: DONO_A, papel: 'corretor', nome: 'Corretor A' });
  });
  for (const caminho of Object.values(CAMINHOS)) await semear(caminho);

  test('1. dono lê e envia na própria oficina', async () => {
    const storage = storageDe(DONO_A);
    await devePermitir(storage.ref(CAMINHOS.desmanche).getMetadata(), 'dono lê foto de desmanche');
    await devePermitir(
      storage
        .ref('oficinas/oficinaA/desmanche/1712345678_nova.jpg')
        .put(BYTES, { contentType: 'image/jpeg' }),
      'dono envia foto nova',
    );
  });

  test('2. corretor da equipe entra pelo usuarios/{uid}.oficinaId (cross-service)', async () => {
    const storage = storageDe(CORRETOR_A);
    await devePermitir(
      storage.ref(CAMINHOS.vistoria).getMetadata(),
      'corretor lê foto de vistoria do tenant',
    );
    await devePermitir(
      storage
        .ref('oficinas/oficinaA/vistorias/1712345678_sala2.jpg')
        .put(BYTES, { contentType: 'image/jpeg' }),
      'corretor envia foto de vistoria',
    );
    await devePermitir(storage.ref(CAMINHOS.notaFiscal).getMetadata(), 'corretor lê a nota fiscal');
  });

  test('3. admin da plataforma (claim admin) alcança qualquer oficina', async () => {
    const storage = storageDe(ADMIN, { admin: true });
    await devePermitir(storage.ref(CAMINHOS.notaFiscal).getMetadata(), 'admin lê nota fiscal');
    await devePermitir(storage.ref(CAMINHOS.credito).getMetadata(), 'admin lê documento de crédito');
  });

  test('4. visitante anônimo lê as cinco pastas públicas', async () => {
    const storage = storageAnonimo();
    for (const caminho of PUBLICAS) {
      await devePermitir(storage.ref(caminho).getMetadata(), `anônimo lê ${caminho}`);
    }
  });

  test('5. visitante anônimo NÃO lê nota fiscal nem crédito', async () => {
    const storage = storageAnonimo();
    await deveNegar(storage.ref(CAMINHOS.notaFiscal).getMetadata(), 'anônimo na nota fiscal');
    await deveNegar(storage.ref(CAMINHOS.credito).getMetadata(), 'anônimo no crédito');
  });

  test('6. oficina B não lê arquivo privado da oficina A', async () => {
    const storage = storageDe(DONO_B);
    await deveNegar(storage.ref(CAMINHOS.notaFiscal).getMetadata(), 'B na nota fiscal de A');
    await deveNegar(storage.ref(CAMINHOS.credito).getMetadata(), 'B no crédito de A');
  });

  test('7. oficina B não escreve na oficina A (nem em pasta pública)', async () => {
    const storage = storageDe(DONO_B);
    await deveNegar(
      storage
        .ref('oficinas/oficinaA/desmanche/1712345678_invasao.jpg')
        .put(BYTES, { contentType: 'image/jpeg' }),
      'B envia foto em A',
    );
    await deveNegar(
      storage
        .ref('oficinas/oficinaA/credito/processo-1/invasao.pdf')
        .put(BYTES, { contentType: 'application/pdf' }),
      'B envia documento de crédito em A',
    );
  });

  test('8. usuário logado sem vínculo em usuarios/ não lê pasta privada', async () => {
    const storage = storageDe(SEM_VINCULO);
    await deveNegar(storage.ref(CAMINHOS.notaFiscal).getMetadata(), 'sem vínculo na nota fiscal');
    await deveNegar(storage.ref(CAMINHOS.credito).getMetadata(), 'sem vínculo no crédito');
    // Pasta pública continua acessível: é vitrine, não documento.
    await devePermitir(storage.ref(CAMINHOS.vitrine).getMetadata(), 'sem vínculo na vitrine pública');
  });

  test('9. fora do crédito o tipo é livre (nota fiscal em PDF, planilha do portal)', async () => {
    const storage = storageDe(DONO_A);
    await devePermitir(
      storage
        .ref('oficinas/oficinaA/desmanche_doc/1712345678_nota2.pdf')
        .put(BYTES, { contentType: 'application/pdf' }),
      'membro envia PDF de nota fiscal',
    );
    await devePermitir(
      storage
        .ref('oficinas/oficinaA/imoveis/1712345678.xml')
        .put(BYTES, { contentType: 'text/xml' }),
      'membro envia XML dos portais (tipoPermitido é exclusivo do crédito)',
    );
  });

  test('10. crédito aceita imagem e PDF', async () => {
    const storage = storageDe(DONO_A);
    await devePermitir(
      storage
        .ref('oficinas/oficinaA/credito/processo-1/rg.jpg')
        .put(BYTES, { contentType: 'image/jpeg' }),
      'crédito: JPEG',
    );
    await devePermitir(
      storage
        .ref('oficinas/oficinaA/credito/processo-1/comprovante.pdf')
        .put(BYTES, { contentType: 'application/pdf' }),
      'crédito: PDF',
    );
  });

  test('11. crédito recusa tipo fora de imagem/PDF', async () => {
    const storage = storageDe(DONO_A);
    await deveNegar(
      storage
        .ref('oficinas/oficinaA/credito/processo-1/pagina.html')
        .put(BYTES, { contentType: 'text/html' }),
      'crédito: text/html',
    );
    await deveNegar(
      storage
        .ref('oficinas/oficinaA/credito/processo-1/binario')
        .put(BYTES, { contentType: 'application/octet-stream' }),
      'crédito: octet-stream (upload sem metadata tem que falhar aqui)',
    );
  });

  test('12. arquivo de 12 MB é recusado (tamanhoOk)', async () => {
    const storage = storageDe(DONO_A);
    const grande = new Uint8Array(12 * 1024 * 1024);
    await deveNegar(
      storage.ref('oficinas/oficinaA/desmanche/1712345678_grande.jpg').put(grande, {
        contentType: 'image/jpeg',
      }),
      '12 MB exatos',
    );
  });

  test('13. membro apaga arquivo (delete não depende de request.resource)', async () => {
    const proprio = 'oficinas/oficinaA/credito/processo-2/apagar.pdf';
    await semear(proprio, 'application/pdf');
    await devePermitir(storageDe(DONO_A).ref(proprio).delete(), 'dono apaga documento do crédito');

    const deOutro = 'oficinas/oficinaA/desmanche_doc/1712345678_nota3.pdf';
    await semear(deOutro, 'application/pdf');
    await deveNegar(storageDe(DONO_B).ref(deOutro).delete(), 'oficina B apaga nota fiscal de A');
  });

  test('14. nada fora de oficinas/ é acessível', async () => {
    const storage = storageDe(DONO_A);
    await deveNegar(
      storage.ref('raiz/arquivo.jpg').put(BYTES, { contentType: 'image/jpeg' }),
      'dono envia fora de oficinas/',
    );
    await deveNegar(storageAnonimo().ref('raiz/arquivo.jpg').getMetadata(), 'anônimo fora de oficinas/');
  });

  after(async () => {
    await ambiente.cleanup();
  });
}
