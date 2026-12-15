import test from 'node:test';
import assert from 'node:assert/strict';
import { planejarTenantPiloto } from '../scripts/tenant-piloto.mjs';

const authUser = {
  uid: 'uid-dono',
  email: 'dono@example.test',
  displayName: 'Responsável',
};

test('planeja o tenant operacional, o espelho Zara e o vínculo sem conceder plano pago', () => {
  const plano = planejarTenantPiloto({
    tenantId: 'imob-piloto',
    uid: 'uid-dono',
    nome: 'Imobiliária Piloto',
    authUser,
  });

  assert.equal(plano.oficina.uid, 'imob-piloto');
  assert.equal(plano.oficina.plano, 'gratis');
  assert.equal(plano.oficina.isPro, false);
  assert.equal(plano.imobiliaria.donoUid, 'uid-dono');
  assert.equal(plano.usuario.oficinaId, 'imob-piloto');
  assert.equal(plano.usuario.imobiliariaId, 'imob-piloto');
});

test('segunda execução não reescreve documentos já completos', () => {
  const dados = {
    tenantId: 'imob-piloto',
    uid: 'uid-dono',
    nome: 'Imobiliária Piloto',
    authUser,
    oficina: {
      uid: 'imob-piloto', donoUid: 'uid-dono', nomeOficina: 'Imobiliária Piloto',
      nome: 'Imobiliária Piloto', segmento: 'imobiliario', ativo: true,
      plano: 'gratis', isPro: false, nivelInteligencia: 'padrao',
    },
    imobiliaria: {
      id: 'imob-piloto', uid: 'imob-piloto', donoUid: 'uid-dono',
      nome: 'Imobiliária Piloto', nomeImobiliaria: 'Imobiliária Piloto',
      ativo: true, status: 'ativo', origem: 'espelho_oficinas',
    },
    usuario: {
      uid: 'uid-dono', oficinaId: 'imob-piloto', imobiliariaId: 'imob-piloto',
      papel: 'dono', email: authUser.email, nome: authUser.displayName,
    },
  };
  const plano = planejarTenantPiloto(dados);

  assert.deepEqual(plano, { oficina: {}, imobiliaria: {}, usuario: {} });
});

test('recusa trocar o tenant de um usuário já vinculado a outra imobiliária', () => {
  assert.throws(() => planejarTenantPiloto({
    tenantId: 'imob-piloto',
    uid: 'uid-dono',
    nome: 'Imobiliária Piloto',
    authUser,
    usuario: { oficinaId: 'imob-alheia' },
  }), /vinculado a outra oficina/);
});

test('não reativa tenant inativo nem promove corretor a dono', () => {
  assert.throws(() => planejarTenantPiloto({
    tenantId: 'imob-piloto',
    uid: 'uid-dono',
    nome: 'Imobiliária Piloto',
    authUser,
    oficina: { ativo: false },
  }), /não reativa contas/);
  assert.throws(() => planejarTenantPiloto({
    tenantId: 'imob-piloto',
    uid: 'uid-dono',
    nome: 'Imobiliária Piloto',
    authUser,
    usuario: { papel: 'corretor' },
  }), /não promove corretores/);
});
