MODO SOMENTE LEITURA. Não edite nada do projeto, não faça deploy, não faça commit. Nunca escreva valores de chaves, CPFs, telefones ou e-mails reais: só nomes, arquivos, linhas e contagens. Escreva o resultado em LGPD_RELATORIO.md.

1. Páginas legais (Termos, Privacidade, Reembolso, SolicitacaoExclusaoDados, conteudoLegal): para cada uma, diga se menciona: papel de controlador/operador, lista de fornecedores/suboperadores, transferência internacional, prazo de retenção, contato do encarregado/privacidade, direitos do titular, versão e data. Responda sim/não por item, sem copiar o texto.
2. Cadastro: existe checkbox de aceite dos Termos e da Política? O aceite é gravado (usuário, data/hora, versão)? Há consentimento de marketing separado? Mostre o trecho de código.
3. SolicitacaoExclusaoDados e exportação: o que a página faz de fato (só envia pedido, ou apaga/exporta)? Existe função de exportar os dados do usuário?
4. Dados enviados às IAs: para cada agente (Pólen, Zara, Tom, Sofia, triagem de crédito, captação por voz), liste os CAMPOS pessoais enviados (nome, telefone, CPF, renda, etc.), o provedor/modelo usado, e se há mascaramento antes do envio.
5. Triagem de crédito e roleta: a decisão é só automatizada? Existe revisão humana, explicação ao titular ou registro da decisão?
6. Rastreadores: no site público/vitrine e no app, há Google Analytics, Meta Pixel, Hotjar, Firebase Analytics ou similares? Existe banner de cookies?
7. Retenção: há alguma rotina que apaga ou anonimiza leads, conversas da Pólen, documentos e logs? Quanto tempo ficam guardados?
8. Marketing e site: liste as promessas e números de marketing (ex.: 24h, 100%, resultados, depoimentos, selos de segurança/LGPD, uptime) com arquivo e linha, e diga quais não têm prova no código.
9. Preço e checkout: o preço total (incluindo taxa de implantação) aparece antes do pagamento? Existe aviso antes da renovação (principalmente planos anuais)? Onde o usuário cancela e em quantos cliques?
10. Rodapé/contato: aparecem CNPJ, endereço e canal de contato? Existe canal para denúncia de conteúdo e de direitos autorais na vitrine?
11. Licenças: rode `npx license-checker --summary` e liste dependências AGPL/GPL.
12. Incidente: existe plano ou rotina de resposta (alerta, responsável, registro)? Diga sim/não.

No fim, uma tabela: item | situação (existe/parcial/não existe) | risco (alto/médio/baixo) | correção sugerida.
