import test from 'node:test';
import assert from 'node:assert/strict';
import { contarTransbordosPolen } from '../src/lib/polenTomContext.js';

test('conta somente os estados reais de atendimento IA e transbordo', () => {
  const contagens = contarTransbordosPolen([
    { statusAtendimento: 'ia_polen' },
    { statusAtendimento: 'aguardando_corretor' },
    { statusAtendimento: 'aguardando_corretor' },
    { statusAtendimento: 'atendimento_humano' },
    null,
  ]);

  assert.deepEqual(contagens, {
    polenEmAtendimento: 1,
    polenAguardandoCorretor: 2,
  });
});

test('retorna contagens zeradas quando ainda não há leads carregados', () => {
  assert.deepEqual(contarTransbordosPolen(null), {
    polenEmAtendimento: 0,
    polenAguardandoCorretor: 0,
  });
});
