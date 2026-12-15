export function contarTransbordosPolen(leads = []) {
  const contagens = { polenEmAtendimento: 0, polenAguardandoCorretor: 0 };
  if (!Array.isArray(leads)) return contagens;

  for (const lead of leads) {
    if (lead?.statusAtendimento === 'ia_polen') contagens.polenEmAtendimento += 1;
    if (lead?.statusAtendimento === 'aguardando_corretor') contagens.polenAguardandoCorretor += 1;
  }

  return contagens;
}
