/**
 * Catálogo de chrome em pt-BR (issue #4). `Messages = typeof ptBR` ancora o shape;
 * o en-US DEVE ter exatamente as mesmas chaves (teste de paridade T3 garante).
 */
import type { Categoria, Restricao, Unidade } from '@/domain/vocabulary'
import type { NivelChef } from '@/domain/briefing'
import type { ImageSceneRegistro } from '@/domain/image-scene'
import type { ModerationCategory } from '@/domain/moderation-category'
// Import relativo (valor, não tipo): o E2E (`e2e/fixtures/test.ts`) importa este catálogo fora do bundler do Next.
import {
  DATA_POLITICA_V3_2,
  DATA_POLITICA_V3_3,
  DATA_POLITICA_V3_4,
  DATA_POLITICA_V3_5,
  DATA_POLITICA_V3_6,
  DATA_POLITICA_V3_7,
  DATA_PUBLICACAO_TERMOS_V1,
  DATA_TERMOS_V1_1,
  DATA_TERMOS_V1_2,
  DATA_TERMOS_V1_3,
  DATA_TERMOS_V1_4,
} from '../../domain/legal-notice'

export const ptBR = {
  app: {
    name: 'Refogando',
    tagline: 'Cozinhe qualquer ideia',
    // Textos de vitrine (/super-copy, 2026-11-03): o que aparece na aba, no Google e no card do WhatsApp.
    // `descricao` é a padrão de toda página sem descrição própria (layout) e a do manifest; a home tem as suas.
    // Sem "grátis"/"sem anúncios": o dono pensa em cobrar por gerações e em parcerias (decisão de 2026-11-06).
    descricao: 'Receitas do catálogo, da comunidade e do que sobrou na sua geladeira.',
    tituloHome: 'Refogando: receitas com o que você tem em casa',
    descricaoHome:
      'Busque por prato ou ingrediente, ou diga o que sobrou na geladeira e saia com uma receita.',
  },
  // #451: sufixo do aria-label dos links de rede social do rodapé (só o sufixo é traduzido; o nome
  // de marca da rede, não). NUNCA rotular o app como "bilíngue" em texto ao usuário (regra do dono).
  footer: { abreEmNovaAba: 'abre em nova aba' },
  nav: {
    // #277/ADR-0043: rótulo da SEÇÃO "Explorar" (a home em si é a aba "Descobrir"). O key segue `home`
    // (a seção linka a `/`, e not-found reusa este valor de "voltar pra home"); só o RÓTULO mudou.
    home: 'Explorar',
    // #277: aba "Seguindo" — feed das Receitas de quem o viewer segue. Só-logada (gateada por authed).
    seguindo: 'Seguindo',
    // #236: a antiga entrada "Receitas" (índice do feed) fundiu na home (a Descoberta É a home);
    // a chave foi removida por ficar órfã.
    create: 'Criar',
    // "Painel" (#125): entrada para o Console de admin, só aparece a curador+. Curto e neutro
    // — não revela "admin" a quem não acessa.
    painel: 'Painel',
    signIn: 'Entrar',
    signOut: 'Sair',
    // Menu da conta (#267): itens do dropdown do avatar. "Painel" (curador+) e "Sair" também
    // moram nesse menu, reusando `painel`/`signOut` acima (não duplicar).
    verPerfilPublico: 'Ver meu perfil público',
    editarPerfil: 'Editar perfil',
    // Menu mobile (#163): rótulos acessíveis do gatilho hambúrguer e do título do painel
    // (drawer). Só aparecem abaixo de `sm:`; no desktop a nav completa segue inline.
    abrirMenu: 'Abrir menu',
    abrirMenuComAviso: 'Abrir menu (há notificação nova)',
    fecharMenu: 'Fechar menu',
    menu: 'Menu',
    menuDescricao: 'Navegação do site e conta',
    // #461 (a11y): skip-link (1º tab stop, oculto até focar) que pula o header repetido e leva ao
    // conteúdo principal (`#conteudo`, o wrapper do `<main>` de cada página).
    pularParaConteudo: 'Pular para o conteúdo',
    // ADR-0035: "Cardápio" (Plano de refeições da semana), aba de "Planejar" (ADR-0043). A aba das Listas
    // de compras reusa `listaDeCompras.indiceTitulo`.
    cardapio: 'Cardápio',
    // ADR-0038: "Despensa", aba de "Planejar" (ADR-0043).
    despensa: 'Despensa',
    // ADR-0043: as 3 seções do header (Explorar reusa `home`) e as abas sem rótulo próprio no catálogo
    // ("Seguindo", "Salvos", "Cardápio", "Listas de compras" e "Despensa" reusam rótulos já existentes).
    // `secoesAria` nomeia a nav do header, que agora divide a página com a nav da tira de abas.
    secoesAria: 'Seções',
    minhasReceitas: 'Minhas receitas',
    planejar: 'Planejar',
    descobrir: 'Descobrir',
    cozinheiros: 'Cozinheiros',
    criacoes: 'Criações',
    // ADR-0039: página "Como usar" (/guia), no menu da conta e no rodapé.
    comoUsar: 'Como usar',
  },
  // Caixa de notificações (#371, ADR-0028): sininho na chrome (só-logado) + painel. O texto de cada
  // evento é um TEMPLATE localizado (dado estruturado na linha, frase montada na renderização) —
  // `renderNotification` escolhe a chave por tipo e interpola `{name}` por `String.replace`. Chaves
  // FLAT (a seção é folha-de-string): o tipo `Messages` deriva só 2 níveis, então nada de sub-objeto.
  notifications: {
    ariaLabel: 'Notificações',
    // #461 (a11y): quando há não-lidas, o rótulo do sino ANUNCIA a contagem (o badge é só visual —
    // `aria-hidden`). `{n}` interpolado na renderização; singular/plural como os demais contadores.
    ariaLabelUmaNaoLida: 'Notificações (1 não lida)',
    ariaLabelNaoLidas: 'Notificações ({n} não lidas)',
    tituloPainel: 'Notificações',
    vazio: 'Nenhuma notificação',
    // Evento `new_follower` — {name} = nome do ator (interpolado na renderização).
    novoSeguidor: '{name} começou a seguir você',
    // Ator soft-deletado (nome degradado a null) — variante sem nome, a notificação NÃO some.
    novoSeguidorAnon: 'Alguém começou a seguir você',
    // Eventos N2 de curadoria/moderação (#373, ADR-0028): ações impessoais (Curador/sistema),
    // SEM interpolação de ator e SEM o motivo livre embutido (a categoria do motivo entra por `comMotivo`, #609).
    sugestaoCozinhaResolvida: 'Sua sugestão de cozinha foi analisada',
    receitaModerada: 'Uma receita sua foi removida da descoberta por um moderador',
    imagemModerada: 'Uma imagem sua foi moderada',
    contaRestringida: 'Sua conta foi restringida (geração de imagem bloqueada)',
    // Eventos N3 de avaliação (#374, ADR-0028): {name} = nome do avaliador (só no com-ator);
    // {stars} = a nota renderizada (ex.: "4★", `renderStars` no domínio, DADO VIVO via join).
    avaliacaoNaReceita: '{name} avaliou sua receita ({stars})',
    // Avaliador soft-deletado (nome degradado a null) — variante sem nome, a notificação NÃO some.
    avaliacaoNaReceitaAnon: 'Sua receita recebeu uma avaliação ({stars})',
    // Sua avaliação foi removida pelo Curador — impessoal (sem ator), mostra as estrelas da nota.
    avaliacaoModerada: 'Sua avaliação ({stars}) foi removida por um moderador',
    // #609: nas 3 retiradas, a CATEGORIA do motivo (lista fechada, `MODERATION_CATEGORIES`) vai depois do texto:
    // {texto} = a frase do tipo; {motivo} = o rótulo da seção `categoriaModeracaoDono`. Nunca o texto livre do
    // Curador nem quem decidiu. Linha antiga, sem categoria → só a frase do tipo.
    comMotivo: '{texto}. Motivo: {motivo}.',
    // #609: link irmão do item nas retiradas (Termos, item 8) — abre um e-mail para o canal de privacidade. O
    // assunto nomeia o conteúdo pelo id da receita ({id}); sem o id, o genérico.
    pedirNovaAnalise: 'Pedir nova análise',
    // Nome acessível do link: diz a que item ele se refere e que abre o e-mail. {texto} = a frase da notificação.
    pedirNovaAnaliseAria: 'Pedir nova análise por e-mail: {texto}',
    novaAnaliseAssunto: 'Pedido de nova análise de uma retirada',
    novaAnaliseAssuntoReceita: 'Pedido de nova análise: receita {id}',
    novaAnaliseAssuntoAvaliacao: 'Pedido de nova análise: avaliação na receita {id}',
    novaAnaliseAssuntoImagem: 'Pedido de nova análise: imagem da receita {id}',
    // Fallback dos tipos ainda não ligados nesta fatia (tracer bullet).
    generico: 'Você tem uma nova notificação',
  },
  locale: { label: 'Idioma', ptBR: 'Português (Brasil)', enUS: 'Inglês (EUA)' },
  // Toggle de tema claro/escuro (ADR-0018), no header. `light`/`dark` nomeiam o DESTINO da
  // ação (a11y): o aria-label muda conforme o tema atual ("Mudar para o tema claro/escuro").
  theme: {
    light: 'Mudar para o tema claro',
    dark: 'Mudar para o tema escuro',
  },
  system: {
    loading: 'Carregando…',
    error: 'Algo deu errado.',
    // A leitura da sessão falhou (rede, 5xx, 429): vale para quem tem conta e para quem não tem.
    contaNaoVerificada: 'Não deu para confirmar se você entrou na sua conta.',
    notFound: 'Não encontrado.',
    paginaNaoEncontrada: 'Página não encontrada',
    retry: 'Tentar de novo',
  },
  // Aviso de restrição (#7): template interpolado por `String.replace` ({restricao}/{alergeno}),
  // sem ICU. `mensagem` nasce na vista, renderizada no requestLocale.
  aviso: {
    contradicao: 'Marcada como {restricao}, mas contém {alergeno} — declarado, não verificado.',
  },
  // Ciclo de vida da tradução (#23, AC3): aviso leve de tradução obsoleta + rótulo
  // "ver o original". Renderizados na vista (recipe-read.ts) no requestLocale — só
  // quando a tradução pedida é stale E difere da origem (a origem nunca é sinalizada).
  traducao: {
    staleAviso: 'Esta tradução pode estar desatualizada em relação ao original.',
    verOriginal: 'Ver o original',
    // #642 (ADR-0056): 429 `limite_traducao` do POST de tradução sob demanda; `{tempo}` vem de `formatCountdown`.
    limite: 'Você atingiu o limite de traduções por enquanto. Libera em ~{tempo}.',
  },
  // Rótulo amigável por valor do enum RESTRICOES (#7). Adjetivos no feminino concordam com
  // o sujeito "Receita" do template. `satisfies Record<Restricao, string>` trava drift do enum
  // (chave faltante/extra/typo) no site de definição.
  restricaoLabel: {
    sem_gluten: 'sem glúten',
    sem_lactose: 'sem lactose',
    vegano: 'vegana',
    vegetariano: 'vegetariana',
    sem_acucar: 'sem açúcar',
    low_carb: 'low carb',
    sem_oleaginosas: 'sem oleaginosas',
    sem_frutos_do_mar: 'sem frutos do mar',
  } satisfies Record<Restricao, string>,
  // Nível de habilidade (#421, ADR-0029 dec.2): rótulo compartilhado entre o wizard de geração e o
  // Perfil (fonte única dos 3 nomes). PARA QUEM a receita é escrita — distinto da Dificuldade do prato.
  nivelChefLabel: {
    iniciante: 'Iniciante',
    intermediario: 'Intermediário',
    avancado: 'Avançado',
  } satisfies Record<NivelChef, string>,
  // #609: categoria do motivo de uma retirada pela curadoria (lista fechada, `MODERATION_CATEGORIES`), em duas formas.
  // Para o DONO, no texto da notificação depois de "Motivo:" (`notifications.comMotivo`): minúscula, sem os itens.
  categoriaModeracaoDono: {
    direitos_autorais: 'direitos autorais',
    pessoa_real: 'imagem ou dados de uma pessoa real',
    conteudo_ofensivo: 'conteúdo ofensivo, discriminatório, de assédio ou de ódio',
    spam: 'spam, propaganda ou golpe',
    conteudo_ilegal: 'conteúdo ilegal',
    outro: 'outra regra dos Termos de Uso',
  } satisfies Record<ModerationCategory, string>,
  // Para o CURADOR, nas filas de moderação e de revisão de imagens, com o item dos Termos a que ela se refere.
  categoriaModeracaoLabel: {
    direitos_autorais: 'Direitos autorais (Termos, itens 4, 5 e 7)',
    pessoa_real: 'Imagem ou dados de uma pessoa real (itens 4 e 7)',
    conteudo_ofensivo: 'Ofensivo, discriminatório, de assédio ou de ódio (itens 4 e 7)',
    spam: 'Spam, propaganda ou golpe (item 7)',
    conteudo_ilegal: 'Conteúdo ilegal (itens 7 e 8)',
    outro: 'Outra regra dos Termos',
  } satisfies Record<ModerationCategory, string>,
  // Tela de Busca (#56): título, campo, estados (inicial/vazio), seções e selos de
  // proveniência por item. Os rótulos de SELO ("Do catálogo"/"Da comunidade") são
  // distintos dos de SEÇÃO ("Catálogo"/"Comunidade") de propósito — desambigua heading
  // de etiqueta de item e lê melhor.
  busca: {
    // #5 (Direção C): a Busca É a home-Descoberta (ADR-0020). O `titulo` é a IDENTIDADE da página —
    // serve de `<h1>` (sr-only, o mock não tem título visível) E de `<title>` de SEO (generateMetadata).
    // Por isso "Descobrir receitas" (não "Buscar receitas", que descrevia só a caixa). O rótulo do INPUT
    // mudou-se pra `buscarLabel` (o propósito do campo), pra o `<h1>`/SEO e o label do input divergirem.
    titulo: 'Descobrir receitas',
    // #5: rótulo sr-only do <input> de busca (o propósito do campo, separado do <h1>/título de SEO).
    buscarLabel: 'Buscar receitas',
    placeholder: 'Prato, ingrediente ou estilo…',
    buscar: 'Buscar',
    // #5: rótulo sr-only do botão × que limpa o termo (a pílula esconde o × nativo do <input type=search>).
    limparBusca: 'Limpar busca',
    // #5: prefixo do eco "Resultados para «termo»" na barra de ferramentas (o termo entra num <strong>
    // com aspas curvas no componente — não interpolado na string).
    resultadosPara: 'Resultados para',
    dicaInicial: 'Comece digitando um prato, ingrediente ou estilo que você curte — ou use os filtros.',
    // #116: usuário LOGADO busca também nas PRÓPRIAS receitas (privadas inclusive).
    dicaInicialLogado: 'Comece digitando um prato, ingrediente ou estilo — buscamos nas suas receitas e nas da comunidade.',
    // #5 (Direção C): o estado VAZIO honesto. `vazioKicker` (rótulo em caixa-alta) + `vazioTitulo`
    // (manchete serifada) emolduram o `semResultado` (corpo). `semResultado` foi REPROPOSTO p/ a copy
    // do mock ("a Busca não cria") — segue sendo o texto-âncora do vazio (referenciado pelos testes).
    vazioKicker: 'Sem resultados',
    vazioTitulo: 'Nada por aqui — nem no catálogo, nem na comunidade.',
    semResultado: 'A busca não cria receitas. Mas dá pra seguir por outro caminho:',
    // #116/own-label: seção das PRÓPRIAS Receitas do viewer (logado), mostrada PRIMEIRO. Selo
    // "Sua receita" no item próprio (busca e feed), no lugar de "Da comunidade".
    secaoMinhas: 'Minhas',
    seloMinha: 'Sua receita',
    secaoCatalogo: 'Catálogo',
    secaoComunidade: 'Comunidade',
    seloCatalogo: 'Do catálogo',
    seloComunidade: 'Da comunidade',
    traducaoAutomatica: 'tradução automática',
    talvezQueira: 'Talvez você queira',
    consultaLabel: 'Você está buscando:',
    filtroCozinha: 'Cozinha',
    filtroCategoria: 'Categoria',
    filtroRestricao: 'Restrição',
    // #5 (Direção C): rótulo do gatilho "Filtros" (mobile) que recolhe a trilha de facetas. No DESKTOP
    // a trilha é permanente (à esquerda); no MOBILE vira este botão (disclosure). `filtrosContagem`
    // mostra o nº de facetas ativas (soma de cozinha+categoria+restrição); {count} é interpolado via
    // `.replace` (folhas do tipo são string).
    filtros: 'Filtros',
    filtrosContagem: 'Filtros · {count}',
    // Autoria (#129): crédito "por <nome>" no item de receita do pool, linkando /u/<handle>.
    // {name} interpolado no componente via `.replace` (folhas do tipo são string).
    porAutor: 'por {name}',
    // Selo "gerada por IA" (#132, ADR-0017) — sobre imagens ai_generated no card e no detalhe.
    // O protótipo do Claude Design usa o ✨ neste selo (RefoStage "Minhas criações"/Busca).
    imagemSeloIa: '✨ gerada por IA',
    imagemSeloIaCurto: '✨ IA',
    // Selo "texto gerado por IA" (#597) no detalhe da Receita cujo texto veio da IA (`textAiGenerated`).
    textoSeloIa: '✨ texto gerado por IA',
    // #5 (ADR-0019 emenda): "Gerar com IA" REBAIXADO do CTA permanente para o ESTADO VAZIO (cartão de
    // saída). NÃO auto-dispara (a Busca nunca cria): leva a /create?q=<termo> pré-preenchendo o texto
    // livre. Visitante vê o convite de entrar (reusa `minhasCriacoes.convidaEntrar*`). A entrada SEMPRE
    // disponível pra criar é o "Criar" do header global. `vazioGerarTitulo`/`vazioGerarTexto` = o cartão.
    gerarComIa: 'Gerar com IA',
    vazioGerarTitulo: 'Gerar receita com IA',
    vazioGerarTexto: 'Criamos uma receita a partir da sua busca.',
    // Gerar a partir da busca (ADR-0019, atualização 2026-09-24): termo com < 3 letras no vazio mostra
    // `digiteMaisLetras` no lugar do cartão; com resultados, o atalho `gerarAtalhoLead` + `gerarAtalho`
    // ({termo} interpolado no componente) aparece sob a lista. Tudo link para /create — nunca gera sozinho.
    digiteMaisLetras: 'Digite mais algumas letras para gerar uma receita com IA.',
    gerarAtalhoLead: 'Não é bem isso?',
    gerarAtalho: 'Gerar “{termo}” com IA',
    // #5 (protótipo final): 2º cartão do estado VAZIO — "Buscar na web" (gatilho MANUAL). O mock final
    // mostra ESTE cartão no vazio (não a "Da web" automática — o auto-gate #164 só acende no raso-não-
    // vazio). O rótulo do botão reusa `buscar`="Buscar".
    vazioWebTitulo: 'Buscar na web',
    vazioWebTexto: 'Procurar essa receita em outros sites.',
    // #164: seção SEPARADA de links da web (ADR-0019) — só aparece quando o nosso acervo veio RASO.
    // São LINKS externos, marcados "da web", NÃO armazenados nem ranqueados (a Busca só encontra).
    secaoDaWeb: 'Da web',
    daWebDescricao: 'Não achamos isso no nosso acervo ainda. Estes são links externos — abrem no site de origem.',
    // #275: 2º gatilho EXPLÍCITO "buscar na web" ao FIM dos resultados — acende a web por AÇÃO do
    // usuário MESMO com acervo suficiente ("rolei até o fim e nada serviu"). Coexiste com o automático
    // (#164). Reusa a MESMA /api/discovery/web; degrada gracioso (aviso neutro, nunca erro vermelho).
    webManualCta: 'Não achou? Buscar na web',
    webManualBuscando: 'Buscando…',
    webManualNada: 'Nada encontrado na web agora.',
    // Visitante: a descoberta na web exige conta (a rota devolve vazio p/ anônimo), então os gatilhos
    // "Buscar na web" viram convite de entrar — `webEntrarBotao` no cartão do vazio e `webEntrarCta` no
    // fim dos resultados. Ambos voltam à busca depois do login.
    webEntrarBotao: 'Entrar para buscar',
    webEntrarCta: 'Não achou? Entre para buscar na web',
    webCriarContaBotao: 'Criar conta para buscar',
    webManualErro: 'Não deu para buscar na web agora.',
    // Selo de proveniência da receita IMPORTADA da web (#169, ADR-0019) — distinto de Catálogo/
    // Comunidade. Aparece no detalhe da importada (que é privada e creditada à fonte).
    seloImportada: 'Importada da web',
    // #169: modal de importação na Busca. Clicar num resultado "da web" abre uma confirmação de que
    // a receita será COPIADA pro perfil privado do usuário (atribuída à fonte, nunca republicada).
    // {fonte} interpolado no componente via `.replace`. Visitante vê o convite de entrar.
    importarTitulo: 'Importar esta receita',
    importarTexto: 'Vamos copiar esta receita para o seu perfil privado, com o crédito à fonte ({fonte}). Ela fica só sua — importar não é republicar.',
    importarConfirmar: 'Importar para o meu perfil',
    importarVerNoSite: 'Ver no site',
    importarCancelar: 'Cancelar',
    importarImportando: 'Importando…',
    // Erros do import (mapeados das respostas da rota /api/recipes/import).
    importarErroNaoImportavel: 'Não foi possível importar esta receita: o site não publica os dados estruturados de que precisamos.',
    // #272: o robots.txt do site proíbe a busca automática — a saída é "Ver no site".
    importarErroRobotsBloqueado: 'Este site não permite a importação automática das suas receitas. Você ainda pode abri-la no site de origem.',
    // #272: rate-limit por domínio — muitas importações do mesmo site em sequência.
    importarErroLimite: 'Muitas importações desse site agora há pouco. Espere um instante e tente de novo.',
    importarErroGenerico: 'Não foi possível importar agora. Tente de novo ou abra no site de origem.',
    // Visitante: gerar/importar exige conta — reusa o convite de entrar.
    importarConviteTitulo: 'Entre para importar',
    importarConviteTexto: 'Crie uma conta ou entre para importar receitas da web para o seu perfil.',
  },
  // Feed da Descoberta-home (#103/#236): lista plana e cronológica do pool, scroll infinito, em
  // REPOUSO sob `/{locale}`. Reusa `busca.*` (título da home, selos, tradução automática); só os
  // textos próprios do feed vivem aqui. O `titulo`/`subtituloLogado` saíram com a fusão (#236): o
  // `<h1>` é o da Busca e o feed de repouso é sempre o pool PÚBLICO anônimo (sem cópia "suas receitas").
  feed: {
    // #5 (Direção C): manchete serifada VISÍVEL do feed de repouso — dá à home INDEXÁVEL um heading real
    // (o `<h1>` é sr-only). Honesta com a ordenação (recência): o pool público, do mais novo ao mais antigo.
    // O feed mistura catálogo e comunidade (os cards dizem "Do catálogo"/"Da comunidade"): o título não pode
    // prometer só a comunidade.
    titulo: 'Novas receitas',
    subtitulo: 'Do catálogo e da comunidade.',
    vazio: 'Ainda não há receitas por aqui.',
    carregarMais: 'Carregar mais',
    fim: 'Você chegou ao fim.',
    // Só no feed da home (o Seguindo reusa só o `fim`): o botão põe o foco na caixa de busca do header.
    fimPergunta: 'Não achou o que procurava?',
    fimBuscar: 'Procurar uma receita',
  },
  // #457: slot editorial "Receita da semana" — acima do feed de repouso na home. Escolhida pelo
  // Curador ou, na ausência de escolha, pela mais popular do catálogo aprovado (fallback mecânico).
  // O item em si reusa `RecipeResultItem` (mesmo card do feed) + `busca.selo*`/`porAutor`/etc.
  receitaDaSemana: {
    titulo: 'Receita da semana',
    // Sem "escolhido pela curadoria": sem escolha do Curador o slot cai na mais popular (recipe-of-week.ts).
    subtitulo: 'Um destaque do catálogo para cozinhar esta semana.',
  },
  // Faixa da home para quem não entrou na conta (#472). Uma frase por carregamento, sorteada pela home no
  // servidor. Listas por índice (titulos[i], textos[i], botoes[i]); um teste exige o mesmo tamanho nas três e
  // nos dois idiomas. Todas levam ao cadastro.
  faixaHome: {
    titulos: ['Bateu vontade de quê?', 'Sobrou meio frango e um resto de arroz?', 'Da vontade ao prato.'],
    textos: [
      'Diga o que tem em casa e sai uma receita.',
      'O Refogando transforma isso no jantar.',
      'Você diz o que quer comer, o Refogando monta a receita.',
    ],
    // O botão leva ao cadastro e diz isso ("Começar"/"Experimentar" escondiam o destino).
    botoes: ['Criar conta', 'Criar conta', 'Criar conta'],
  },
  // Feed SEGUINDO (#277, ADR-0024) — superfície SÓ-LOGADA e NÃO-indexável (separada da home anon,
  // Modelo B). Reusa `feed.carregarMais`/`feed.fim` e `system.loading`/`system.error` na paginação.
  // O empty state é cause-NEUTRO (dispara em "não segue ninguém" E "seguidos sem receita pública"):
  // a copy é verdadeira nos dois casos e faz a ponte pra descoberta (AC4).
  seguindoFeed: {
    titulo: 'Seguindo',
    subtitulo: 'Receitas de quem você segue.',
    precisaEntrar: 'Entre para ver as receitas de quem você segue.',
    vazioTitulo: 'Nada por aqui ainda',
    vazioCorpo: 'Siga cozinheiros para ver as receitas deles no seu feed.',
    // CTA leva à Descoberta (`/`), onde vive o trilho de Cozinheiros recomendados (#278).
    vazioCta: 'Descobrir cozinheiros',
  },
  // Trilho "Cozinheiros em alta" (#278, ADR-0024 emendado) — recomendados por popularidade global na home,
  // como coluna à direita em telas largas, cada cartão com 1–3 receitas do cozinheiro.
  cozinheirosSugeridos: {
    titulo: 'Cozinheiros em alta',
    receitaContagem: '{n} receita',
    receitasContagem: '{n} receitas',
    seguir: 'Seguir',
    seguindo: 'Seguindo',
    erroSeguir: 'Não deu pra atualizar. Tente de novo.',
    // #308: link no fim do trilho → Descoberta de Cozinheiros dedicada.
    verMais: 'Ver mais',
  },
  // Descoberta de Cozinheiros dedicada (#308, `/cooks`) — busca + filtro de cozinha + lista paginada.
  descobrirCozinheiros: {
    titulo: 'Descobrir cozinheiros',
    subtitulo: 'Encontre cozinheiros para seguir.',
    buscarLabel: 'Buscar cozinheiros',
    buscarPlaceholder: 'Nome ou @usuário',
    cozinhaLabel: 'Cozinha',
    vazioBusca: 'Nenhum cozinheiro encontrado.',
    vazioLista: 'Ainda não há cozinheiros para mostrar.',
    carregando: 'Carregando…',
  },
  // Cluster de Cozinheiros na Busca mesclada (#279, ADR-0024) — flutua acima das receitas por força-de-match.
  buscaCozinheiros: {
    titulo: 'Cozinheiros',
    verTodos: 'Ver todos',
    verMenos: 'Ver menos',
  },
  // Receita DERIVADA (#17): rótulos do diff congelado (recipe-diff.ts) + o Aviso de que editar
  // uma receita que não é sua CRIA UMA CÓPIA (fork), nunca altera a base. Os rótulos são
  // chrome da UI #61 (render dos arrays/campos do `derivedDiff`); o Aviso é o sinal pós-fork.
  derivada: {
    adicionado: 'Adicionado',
    removido: 'Removido',
    quantidadeAlterada: 'Quantidade alterada',
    restricaoAlterada: 'Restrição alterada',
    passosReordenados: 'Ordem dos passos alterada',
    copiaAviso: 'Você está editando uma receita que não é sua — vamos criar uma cópia sua.',
  },
  // #317 (ADR-0025): `cozinhaLabel` saiu do i18n — os rótulos de cozinha agora vêm da tabela
  // `vocabulary_term` (leitor #315), resolvidos por `domain/cozinha-label.ts`. O enum estático
  // virou dado curado.
  // Rótulo amigável por valor do enum CATEGORIAS (#56).
  categoriaLabel: {
    entrada: 'Entrada',
    prato_principal: 'Prato principal',
    sobremesa: 'Sobremesa',
    bebida: 'Bebida',
    molho: 'Molho',
    acompanhamento: 'Acompanhamento',
    lanche: 'Lanche',
    cafe_da_manha: 'Café da manhã',
  } satisfies Record<Categoria, string>,
  // ADR-0044: rótulo de cada registro de cenário da imagem (seletor do modal).
  cenarioLabel: {
    caseiro: 'Mesa de casa',
    rustico_tradicional: 'Rústico e tradicional',
    bistro: 'Bistrô',
    alta_gastronomia: 'Restaurante refinado',
    comida_de_rua: 'Comida de rua',
    boteco: 'Boteco',
    cafe_padaria: 'Café e padaria',
    festa: 'Festa',
    ao_ar_livre: 'Ao ar livre',
    estudio: 'Estúdio',
  } satisfies Record<ImageSceneRegistro, string>,
  // Rótulo amigável por valor do enum UNIDADES (#57). Os valores do enum são tokens
  // machine-readable (snake_case); este mapa os converte em texto legível na linha do
  // ingrediente. `satisfies Record<Unidade, string>` trava drift do enum.
  unidadeLabel: {
    g: 'g',
    kg: 'kg',
    ml: 'ml',
    l: 'l',
    colher_de_sopa: 'colher de sopa',
    colher_de_cha: 'colher de chá',
    xicara: 'xícara',
    unidade: 'unidade',
    dente: 'dente',
    fatia: 'fatia',
    pitada: 'pitada',
    a_gosto: 'a gosto',
    q_b: 'q.b.',
  } satisfies Record<Unidade, string>,
  // Rótulo PLURAL por unidade (ADR-0012 Adendo 2): a exibição flexiona a UNIDADE pela quantidade
  // (qty ≠ 1 → plural; fração < 1 → singular) — "3 dentes de alho", "2 colheres de sopa de azeite".
  // Conjunto FECHADO e REGULAR (colher→colheres, dente→dentes, xícara→xícaras, fatia→fatias,
  // pitada→pitadas); `g/kg/ml/l` invariáveis. O NOME do ingrediente NUNCA é flexionado (plurais
  // especiais do pt-BR moram lá). `unidade`/`a_gosto`/`q_b` nunca são lidos pelo caminho plural
  // (contável larga a palavra; a_gosto/q.b. são sufixo) — presentes só para satisfazer o Record.
  unidadeLabelPlural: {
    g: 'g',
    kg: 'kg',
    ml: 'ml',
    l: 'l',
    colher_de_sopa: 'colheres de sopa',
    colher_de_cha: 'colheres de chá',
    xicara: 'xícaras',
    unidade: 'unidades',
    dente: 'dentes',
    fatia: 'fatias',
    pitada: 'pitadas',
    a_gosto: 'a gosto',
    q_b: 'q.b.',
  } satisfies Record<Unidade, string>,
  // Conector LOCALIZADO entre medida e nome na linha do ingrediente ("200 g DE farinha"). String
  // (não objeto) — a unidade não-contável compõe "{qtd} {unidade flexionada} {conector} {nome}".
  unidadeConector: 'de',
  // Página de detalhe da Receita (#57): headings/rótulos da leitura localizada. Os SELOS
  // de proveniência REUSAM busca.seloCatalogo/seloComunidade (mesmo conceito/componente
  // ProvenanceBadge da #56) — não duplicar aqui.
  detalhe: {
    ingredientes: 'Ingredientes',
    passos: 'Modo de preparo',
    notas: 'Notas',
    descricao: 'Descrição',
    // #454: trilho "Receitas semelhantes" (fim do detalhe, server-rendered via recipe_embedding
    // já existente). AUSENTE quando não há vizinho elegível (sem embedding próprio / nenhum
    // candidato passa o piso de similaridade) — a página omite a seção inteira nesse caso.
    receitasSemelhantes: 'Receitas semelhantes',
    // #453: botão compartilhar (Web Share API + fallback copiar-link). Funciona pro Visitante
    // anônimo também (CONTEXT.md:168, "compartilha por texto") — não é gateado por sessão/pool.
    compartilhar: 'Compartilhar',
    linkCopiado: 'Link copiado!',
    compartilharErro: 'Não foi possível copiar o link. Tente de novo.',
    // #455: Modo cozinha — visão passo-a-passo em tela cheia. Timers são PARSING EFÊMERO do texto
    // do passo (ADR-0023: tempo-por-passo é proibido como dado); `{tempo}` interpolado via
    // `.replace` com o rótulo já formatado (`formatDuracao`, ex. "20 min").
    modoCozinha: 'Modo cozinha',
    modoCozinhaFechar: 'Sair do modo cozinha',
    modoCozinhaPassoDe: 'Passo {atual} de {total}',
    modoCozinhaAnterior: 'Passo anterior',
    modoCozinhaProximo: 'Próximo passo',
    modoCozinhaConcluir: 'Marcar passo como feito',
    modoCozinhaIniciarTimer: 'Iniciar timer de {tempo}',
    modoCozinhaPararTimer: 'Parar timer',
    modoCozinhaTempoEsgotado: 'Tempo esgotado!',
    porcoes: 'Porções',
    // #452: escalador de porções — controles "−/+" client-side sobre a LISTA de ingredientes
    // (aritmética `quantidade × ratio`, CONTEXT.md:192). Rótulos acessíveis dos botões (o número
    // corrente é lido por `aria-live`, sem texto próprio).
    porcoesDiminuir: 'Diminuir porções',
    porcoesAumentar: 'Aumentar porções',
    dificuldade: 'Dificuldade',
    tempoAtivo: 'Tempo ativo',
    tempoTotal: 'Tempo total',
    cozinha: 'Cozinha',
    categoria: 'Categoria',
    restricoes: 'Restrições',
    tags: 'Tags',
    avisoTitulo: 'Aviso de restrição',
    // #237 (aviso de catálogo AI-assistido, SEO #187): rótulo acessível do bloco de CORTESIA editorial
    // ("em colaboração entre curadoria e IA"). O TEXTO exibido vem da config admin (editável); aqui só
    // o nome acessível do bloco. NÃO é o selo obrigatório de proveniência — é um aviso adicional.
    catalogoAvisoRotulo: 'Sobre este catálogo',
    // Atribuição à FONTE (#169, ADR-0019): no detalhe da receita IMPORTADA da web, "fonte: …"
    // SUBSTITUI o crédito "por <Usuário>". {fonte} (nome do site ou host) interpolado via `.replace`;
    // o texto linka a URL de origem. `fonteVerNoSite` é o rótulo acessível do link externo.
    fonte: 'fonte: {fonte}',
    fonteVerNoSite: 'Ver no site de origem',
    // #272 (LGPD, ADR-0019): o dono de uma importada com nome de fonte humano pode REMOVÊ-LO; a
    // atribuição passa a mostrar só o site (o source_url fica). Confirmação inline (baixo-risco).
    removerNomeFonte: 'Remover o nome da fonte',
    removerNomeFonteAjuda: 'A atribuição passa a mostrar só o site de origem (o link para a página continua). O nome não volta depois.',
    removerNomeFonteConfirma: 'Remover',
    removerNomeFonteCancela: 'Cancelar',
    removerNomeFonteErro: 'Não foi possível remover agora. Tente de novo.',
    // Link de volta no topo do detalhe (#57) → "/" (a home É a busca).
    voltar: 'Voltar',
    // Gestão da Imagem da receita (#130) — bloco do dono.
    imagemTitulo: 'Foto do prato',
    imagemDescricao: 'Adicione uma foto da sua receita. Ela aparece no detalhe e na busca.',
    imagemRevisar: 'Sua receita mudou bastante. Quer trocar a foto para combinar com a nova versão?',
    imagemAdicionar: 'Adicionar foto',
    imagemTrocar: 'Trocar foto',
    imagemRemover: 'Remover foto',
    imagemEnviando: 'Enviando…',
    imagemTipoInvalido: 'Use uma imagem JPG, PNG ou WebP.',
    imagemGrande: 'Imagem muito grande. Tente uma menor.',
    imagemErro: 'Não foi possível salvar a foto. Tente de novo.',
    // Geração por IA (#132). {tempo} interpolado no componente via `.replace`.
    imagemGerar: '✨ Gerar com IA',
    imagemGerarComPrompt: 'Gerar com este prompt',
    imagemGerando: 'Gerando…',
    imagemRefinar: 'Refinar o prompt',
    imagemPromptRotulo: 'Prompt da imagem',
    imagemPromptPlaceholder: 'Descreva o prato como quer que a foto fique (opcional).',
    // #223: rótulo do prompt-base READ-ONLY (montado da receita; o refino é sempre adicionado a ele).
    imagemPromptBase: 'Prompt-base (gerado da receita)',
    imagemGerarErro: 'Não foi possível gerar a imagem. Tente de novo.',
    // #134: geração desligada pelo admin (a UI esconde o botão; cobre a corrida de desligar no meio).
    imagemGerarDesabilitada: 'A geração de imagem por IA está desativada no momento.',
    // #226 (ADR-0022 dec.3): o Curador bloqueou a geração-de-imagem-por-IA DESTE usuário (abuso
    // confirmado). Nota proativa (esconde "Gerar com IA"; o upload de foto segue) + aviso no modal
    // (defesa-em-profundidade na corrida de bloquear no meio). DISTINTO de `imagemGerarDesabilitada`
    // (config-global do admin) — aqui é a restrição por-CONTA.
    imagemGerarBloqueadaNota:
      'A geração de imagem por IA foi desativada para esta conta. Você ainda pode enviar suas próprias fotos.',
    imagemGerarBloqueada:
      'A geração de imagem por IA foi desativada para a sua conta. Você ainda pode enviar suas próprias fotos.',
    // Janela DESLIZANTE de 24h (não "hoje"/dia-calendário): copy neutra à janela.
    imagemLimite: 'Você atingiu o limite de gerações por enquanto. Libera em ~{tempo}.',
    // Estúdio de imagem (#222, ADR-0022): preview-modal + galeria re-selecionável.
    imagemSeloIa: '✨ gerada por IA',
    // #285 (image-to-image): editar a partir de outra imagem da galeria (selo distinto + modo edição).
    imagemSeloIaEditada: '✨ editada com IA',
    imagemEditarDesta: 'Editar a partir desta',
    imagemEditandoDesta: 'Editando a partir desta imagem',
    imagemCancelarEdicao: 'Cancelar edição',
    imagemEdicaoPlaceholder: 'Descreva a mudança que você quer nesta imagem.',
    imagemPreviewTitulo: 'Gerar imagem com IA',
    imagemPreviewDescricao: 'Veja a imagem gerada antes de usá-la. Gerar outra mantém as anteriores na galeria.',
    imagemUsarEsta: 'Usar esta',
    imagemGerarOutra: 'Gerar outra',
    // #265: CTA primário do modal no estado de REPOUSO (sem preview ainda). Distinto de
    // `imagemGerar` ("✨ Gerar com IA", botão externo) — não gera ao abrir, só no clique.
    imagemGerarAgora: 'Gerar',
    // ADR-0044: seletor de cenário no modal. "Automático" = o diretor de arte escolhe pela receita.
    imagemCenarioRotulo: 'Cenário',
    imagemCenarioAutomatico: 'Automático (pela receita)',
    // {cenario}, {acao} e {selo} interpolados no componente via `.replace`. Nome acessível da seta do
    // botão dividido (anuncia o cenário atual) e o rótulo do botão com um cenário escolhido.
    imagemCenarioEscolher: 'Escolher o cenário, agora: {cenario}',
    imagemGerarNoCenario: '{acao} · {cenario}',
    // Selo da prévia com o cenário que o servidor usou.
    imagemSeloComCenario: '{selo} · Cenário: {cenario}',
    imagemFechar: 'Fechar',
    imagemGaleria: 'Galeria de imagens',
    imagemGaleriaVazia: 'Nenhuma imagem ainda. Gere uma com IA ou envie a sua foto.',
    imagemSelecionar: 'Usar esta',
    imagemSelecionada: 'Em uso',
    imagemApagar: 'Apagar',
    // 409 in_use: a imagem ainda é a face de alguma versão — desselecione antes de apagar.
    imagemApagarEmUso: 'Esta imagem está em uso por uma versão. Escolha outra antes de apagá-la.',
    // #225: moderação × galeria (ADR-0022). A imagem moderada (#133) fica na galeria do dono marcada
    // "removida"; não pode virar a face pública.
    imagemRemovida: 'Removida pela moderação',
    // 409 imagem_moderada: tentar selecionar uma imagem moderada como face.
    imagemModeradaNaoSelecionavel: 'Esta imagem foi removida pela moderação e não pode ser usada como capa. Escolha outra.',
    // US21: a face SELECIONADA foi moderada — o público vê um placeholder; sugira escolher outra.
    imagemSelecionadaModerada: 'A imagem selecionada foi removida pela moderação; o público vê um placeholder. Escolha outra imagem como capa.',
  },
  // Telas de autenticação (#55): entrar / criar conta. Objeto PLANO (folhas string) —
  // o TIPO `Messages` exige um nível de namespace. Guarda só o CONTEXTUAL das telas; o
  // que é idêntico ao header REUSA `nav.signIn`/`nav.signOut` (não duplicar — ADR-0001).
  // Erros traduzidos por CHAVE (mapErrorToKey casa `error.code` do Better Auth, nunca o
  // status); NUNCA exibir a mensagem crua do servidor.
  auth: {
    criarConta: 'Criar conta',
    // Por que criar conta (#472): bullets no cartão de cadastro, logo abaixo do título.
    vantagens: [
      'Transforme uma ideia, ou o que sobrou na geladeira, numa receita.',
      'Guarde as receitas de que gostou e faça a sua versão delas.',
      'Planeje a semana e saia com a lista de compras pronta.',
    ],
    nome: 'Nome',
    email: 'Email',
    senha: 'Senha',
    senhaDica: 'Mínimo de 8 caracteres',
    enviando: 'Enviando…',
    continuarComGoogle: 'Continuar com o Google',
    ou: 'ou',
    jaTemConta: 'Já tem uma conta?',
    semConta: 'Ainda não tem conta?',
    erroCredencialInvalida: 'Email ou senha incorretos.',
    erroEmailEmUso: 'Este email já está cadastrado.',
    erroSenhaCurta: 'A senha precisa ter pelo menos 8 caracteres.',
    faltaNome: 'Preencha seu nome.',
    faltaEmail: 'Preencha seu email.',
    emailInvalido: 'Digite um email válido, como nome@exemplo.com.',
    faltaSenha: 'Preencha sua senha.',
    erroRede: 'Não foi possível conectar. Tente de novo.',
    erroGenerico: 'Não foi possível concluir. Tente de novo.',
    // Esqueci minha senha (#469). A confirmação é NEUTRA de propósito: nunca diz se o email tem conta.
    esqueciSenha: 'Esqueceu a senha?',
    redefinirTitulo: 'Redefinir senha',
    redefinirDescricao: 'Informe o email da sua conta e enviaremos um link para criar uma nova senha.',
    enviarLink: 'Enviar link',
    linkEnviado:
      'Se houver uma conta com este email, enviamos um link para redefinir a senha. Confira a caixa de entrada e o spam.',
    voltarEntrar: 'Voltar para entrar',
    novaSenhaTitulo: 'Criar nova senha',
    novaSenha: 'Nova senha',
    salvarSenha: 'Salvar nova senha',
    senhaRedefinida: 'Senha alterada. Entre com a nova senha.',
    erroLinkInvalido: 'Este link expirou ou já foi usado. Peça um novo.',
    pedirNovoLink: 'Pedir novo link',
    erroMuitasTentativas: 'Muitas tentativas. Aguarde um minuto e tente de novo.',
    // E-mail transacional de redefinição (#469). `{nome}` interpolado no servidor.
    emailResetAssunto: 'Redefina sua senha do Refogando',
    emailResetSaudacao: 'Olá, {nome}!',
    emailResetCorpo:
      'Recebemos um pedido para redefinir a senha da sua conta no Refogando. Use o link abaixo para criar uma nova senha. Ele vale por 1 hora e só pode ser usado uma vez.',
    emailResetBotao: 'Criar nova senha',
    emailResetIgnorar: 'Se não foi você, ignore este email. Sua senha atual continua valendo.',
    // E-mail de encerramento da conta por violação grave dos Termos (#606, Termos item 8). Enviado depois da
    // eliminação feita pela equipe no Console. `{nome}` interpolado no servidor; o botão leva aos Termos.
    emailEncerradaAssunto: 'Sua conta no Refogando foi encerrada',
    emailEncerradaSaudacao: 'Olá, {nome}.',
    emailEncerradaCorpo:
      'Encerramos a sua conta no Refogando por uma violação grave dos Termos de Uso (item 8). A conta foi eliminada: os seus dados de identificação foram anonimizados e o seu conteúdo privado foi apagado. As receitas públicas e as avaliações que ficaram no app aparecem sem o seu nome.',
    emailEncerradaBotao: 'Ler os Termos de Uso',
    emailEncerradaRevisao:
      'Se você acha que houve um engano, pode pedir explicações ou contestar a decisão escrevendo para privacidade@refogando.com.',
    // Confirmação de email (#470). O cadastro NÃO entra direto: a tela pede pra abrir o link. A copy é
    // igual exista ou não conta com o email (sem enumeração) — por isso o lembrete de "já tem conta".
    confirmeEmailTitulo: 'Confira seu email',
    confirmeEmailCorpo:
      'Enviamos um link de confirmação para {email}. Abra o link para ativar sua conta e entrar. Confira também o spam.',
    confirmeEmailJaTemConta:
      'Se este email já tiver uma conta, você pode entrar ou redefinir a senha — e confira sua caixa de entrada.',
    reenviarEmail: 'Reenviar email',
    // Neutra de propósito: o servidor responde igual exista ou não conta (e o reenvio público manda o link de
    // "conclua seu cadastro", não o de confirmação — ver #470 B1 em auth.ts).
    confirmacaoReenviada:
      'Se houver uma conta não confirmada com este email, enviamos um link para concluir o cadastro. Confira a caixa de entrada e o spam.',
    // Reenvio com sessão aberta (a lib recusa com 400): conta já confirmada, ou email de outra conta.
    emailJaConfirmado: 'Este email já está confirmado.',
    erroOutraConta: 'Você está conectado com outra conta. Saia dela para reenviar o link.',
    // Login recusado (#470 F1): o 401 é o MESMO para senha errada e conta não confirmada — a dica cobre os dois.
    dicaConfirmarEmail: 'Acabou de criar a conta? Confirme seu email pelo link que enviamos antes de entrar.',
    emailConfirmado: 'Email confirmado. Entre para continuar.',
    verificarErroTitulo: 'Link de confirmação inválido',
    verificarErroDescricao: 'Este link expirou ou já foi usado. Informe seu email para receber um novo.',
    // E-mail transacional de confirmação (#470). `{nome}` interpolado no servidor.
    emailVerificarAssunto: 'Confirme seu email no Refogando',
    emailVerificarSaudacao: 'Olá, {nome}!',
    emailVerificarCorpo:
      'Falta pouco para começar a cozinhar com o Refogando. Use o link abaixo para confirmar seu email e entrar na sua conta. Ele vale por 24 horas.',
    emailVerificarBotao: 'Confirmar email',
    emailVerificarIgnorar: 'Se não foi você que criou esta conta, ignore este email.',
    // "Conclua seu cadastro" (#470 B1): reenvio público para conta não confirmada — link de SENHA (1h, uso único).
    emailConcluirAssunto: 'Conclua seu cadastro no Refogando',
    emailConcluirSaudacao: 'Olá, {nome}!',
    emailConcluirCorpo:
      'Recebemos um pedido para concluir o cadastro da sua conta no Refogando. Para ativá-la, crie sua senha pelo link abaixo — é ela que vale daqui em diante. O link vale por 1 hora e só pode ser usado uma vez.',
    emailConcluirBotao: 'Criar senha e ativar conta',
    emailConcluirIgnorar: 'Se não foi você, ignore este email. Nenhuma conta é ativada sem este link.',
    // Aviso de idade e Termos no cadastro (ADR-0051; #595 criou a linha), no formulário e no Google. `{termos}`
    // vira o link `termos.nome`; `{privacidade}`, o link `privacidade.titulo`. Sem caixa de marcar.
    privacidadeCadastro:
      'Ao criar a conta, você declara ter 16 anos ou mais e concorda com os {termos}. A {privacidade} explica como tratamos os seus dados.',
  },
  // Tela CRIAR estruturada (#58): o Briefing por campos → resultado de geração. ESTENDE
  // `system` com a taxonomia de desfecho da geração (success/degraded/playful/impossible)
  // — `system` só cobre loading/error/notFound/retry, insuficiente aqui. Termos seguem
  // CONTEXT.md: Briefing/pedido, força (required/preferred), Aviso (toque leve, âmbar só
  // via RestrictionWarning), comentário consultivo (advisory) fora do objeto Receita,
  // playful distinto e não publicável. Erros traduzidos por CHAVE (mapErroMensagem casa o
  // código de validação do handler), nunca a mensagem crua do servidor.
  criar: {
    titulo: 'Criar receita',
    descricao: 'Escolha ingredientes, cozinha e restrições, e a IA gera a receita.',
    descricaoPromptAberto: 'Descreva a receita que você quer e a IA gera para você.',
    modoLegenda: 'Modo de criação',
    modoEstruturado: 'Escolher ingredientes',
    modoPromptAberto: 'Descrever o prato',
    textareaLabel: 'Sua ideia de receita',
    textareaPlaceholder:
      'Ex.: um curry vegano de grão-de-bico, rápido e sem pimenta, para 4 pessoas.',
    erroTextoVazio:
      'Escreva um pouco mais sobre a receita que você quer (mínimo de 10 caracteres).',
    erroTextoMuitoLongo: 'Sua descrição está muito longa. Use no máximo 2000 caracteres.',
    precisaEntrar: 'Entre na sua conta para criar receitas.',
    legendaIngredientes: 'Ingredientes',
    ingrediente: 'Ingrediente',
    adicionarIngrediente: 'Adicionar ingrediente',
    removerIngrediente: 'Remover ingrediente',
    ingredientePlaceholder: 'Ex.: cebola',
    quantidade: 'Quantidade',
    quantidadePlaceholder: 'Ex.: 2',
    unidade: 'Unidade',
    unidadeNenhuma: 'Sem unidade',
    forca: 'Força',
    forcaObrigatorio: 'Obrigatório',
    forcaPreferido: 'Preferido',
    cozinha: 'Cozinha',
    cozinhaNenhuma: 'Qualquer cozinha',
    legendaRestricoes: 'Restrições alimentares',
    porcoes: 'Porções',
    dificuldade: 'Dificuldade (1 a 5)',
    tempoAtivoMin: 'Tempo ativo (min)',
    tempoTotalMin: 'Tempo total (min)',
    tempoAtivoExcedeTotal: 'O tempo ativo não passa do total — ao salvar, ele será ajustado.',
    observacoes: 'Observações',
    observacoesPlaceholder: 'Ex.: sem pimenta, bem dourado',
    gerar: 'Gerar receita',
    gerando: 'Gerando receita…',
    resultadoSucesso: 'Receita pronta.',
    resultadoDegradado: 'Geramos a receita, mas não foi possível atender tudo o que você pediu.',
    playfulTitulo: 'Essa foi uma brincadeira.',
    playfulNota:
      'A IA respondeu no humor. Fica salva só no seu espaço privado e não pode ser publicada.',
    consultoria: 'A IA comentou',
    resultadoImpossivel: 'Não deu para criar uma receita com esse pedido.',
    erroCarregarReceita:
      'A receita foi criada e está no seu espaço, mas não conseguimos carregá-la agora. Tente de novo.',
    tentarCarregarNovamente: 'Tentar carregar de novo',
    tentarNovamente: 'Ajustar e tentar de novo',
    criarOutra: 'Criar outra receita',
    verReceita: 'Ver receita',
    erroGeracao: 'Não foi possível gerar a receita. Tente de novo.',
    erroConexao: 'Não foi possível conectar. Tente de novo.',
    // #167: teto diário de geração de receita por papel atingido (janela 24h deslizante). Copy
    // neutra à janela ("por enquanto", não "hoje"/dia-calendário) — espelha imagemLimite.
    erroLimiteGeracao: 'Você atingiu o limite de receitas geradas por enquanto. Tente de novo mais tarde.',
    erroBriefingVazio:
      'Adicione ao menos um ingrediente, uma cozinha, uma restrição ou uma observação.',
    erroPorcoes: 'As porções devem ficar entre 1 e 50.',
    erroObservacoesLongas: 'As observações estão muito longas.',
    erroIngrediente: 'Preencha o ingrediente nas linhas que você começou.',
    erroCampos: 'Verifique os campos preenchidos.',
    // Entrada inteligente (#112): a IA ORGANIZA os ingredientes que você escreveu em texto
    // natural nas linhas estruturadas. NÃO inventa nem gera a receita (Extração ≠ Geração).
    entradaInteligente: 'Escreva os ingredientes do seu jeito',
    entradaPlaceholder: 'Ex.: 2 cebolas, sal a gosto, um pouco de salsinha, 200g de queijo',
    estruturar: 'Estruturar',
    estruturando: 'Estruturando…',
    entradaDistincao:
      'A IA organiza os ingredientes que você escreveu — não inventa nem gera a receita.',
    erroEntradaVazia:
      'Escreva um pouco mais sobre os ingredientes (mínimo de 10 caracteres).',
    erroEntradaLonga: 'Sua lista está muito longa. Use no máximo 500 caracteres.',
    erroEstruturacao: 'Não foi possível organizar os ingredientes agora. Tente de novo.',
    itemUnidadeDesconhecida: 'Não reconhecemos a unidade — escolha uma na lista.',
    // Alternância de modo EXTERNA da tela CRIAR unificada (#104): Formulário (estruturado +
    // prompt aberto) ↔ Conversa (chat focado). `seletorModo` é o rótulo do segmented control.
    modoFormulario: 'Formulário',
    modoConversa: 'Conversa',
    seletorModo: 'Como criar',
    // #423 (ADR-0029 dec.6): "gerar 2, o usuário escolhe". Opt-in no modo estruturado (só quando o admin
    // liga a feature) + a tela de escolha entre as 2 versões.
    variar2Label: 'Gerar 2 versões para eu escolher',
    variar2Ajuda: 'A IA cria duas versões diferentes; você escolhe a preferida.',
    variacaoTitulo: 'Escolha uma versão',
    variacaoIntro:
      'Geramos duas versões. Escolha a que você prefere — a outra fica salva no seu espaço.',
    variacaoColuna: 'Versão {n}',
    variacaoEscolher: 'Escolher esta',
    variacaoCorpoIndisponivel:
      'Não foi possível carregar esta versão agora, mas ela está salva no seu espaço.',
    erroLimiteVariacao:
      'Você não tem espaço para gerar 2 versões agora. Tente uma versão só ou volte mais tarde.',
  },
  // Drawer "Nova receita" (#191, ADR-0021) — reorganiza a criação por IA num drawer da direita
  // (sobre o Sheet). O kicker em versalete + o título do passo dão o nome acessível do diálogo; o
  // `<h1>` do nome da Receita continua sendo dos componentes internos (seam de heading, F1
  // cancelado). Esta fatia entrega o método-picker + o caminho Prompt aberto ponta-a-ponta.
  criarDrawer: {
    kicker: 'Nova receita',
    fechar: 'Fechar',
    voltar: 'Voltar',
    descricaoAcessivel: 'Crie uma receita com a ajuda da IA.',
    // Título do diálogo por passo (vira o SheetTitle / nome acessível do drawer).
    tituloPicker: 'Como você quer criar?',
    tituloPrompt: 'Descrever o prato',
    tituloEstruturado: 'Escolher ingredientes',
    tituloConversa: 'Conversa',
    // Método-picker (3 cards).
    metodoEstruturadoTitulo: 'Escolher ingredientes',
    metodoEstruturadoDesc:
      'Diga os ingredientes, a cozinha e as restrições. A IA preenche o resto.',
    metodoPromptTitulo: 'Descrever o prato',
    metodoPromptDesc: 'Conte com as suas palavras o que quer comer. Sem idas e vindas.',
    metodoConversaTitulo: 'Conversa',
    metodoConversaDesc: 'Converse com a IA até a receita ficar do seu jeito.',
    // Volta à Receita gerada que saiu da tela sem ser aberta.
    ultimaReceita: 'Sua última receita',
    // Caminho Conversa (#194) — chat multi-turno + "Destilar receita" dentro do drawer. O resto
    // dos rótulos (bolhas, enviar, resultado/erro/queda, Ver receita) REUSA `conversa.*`.
    conversaIntro:
      'Converse para chegar na receita. Quando quiser, peça a receita pronta.',
    destilarReceita: 'Montar receita',
    // Placeholder do antigo caminho ainda-não-entregue (mantido por compat). O Formulário
    // estruturado já é o wizard real (#193) e a Conversa agora é funcional (#194).
    emBreve: 'Em breve',
    emBreveConversa: 'O modo Conversa chega em breve por aqui.',
  },
  // Wizard do Formulário estruturado dentro do drawer (#193, ADR-0021) — 3 passos que montam o
  // Briefing. A submissão REUSA o caminho `structured` de POST /api/generations (mesmo payload/
  // Briefing) e os estados de cap/erro/foco do spine (#191). O stepper no header mostra o
  // progresso; Voltar preserva o estado. Os RÓTULOS de resultado/erro/Ver receita REUSAM
  // `criar.*` (mesmo pipeline de resultado). Seção própria (folhas string/array, sem aninhar —
  // o tipo Messages é raso por seção).
  criarWizard: {
    // Passos do stepper (índice 0..2). Nomes curtos pra caberem no header.
    passoIngredientes: 'Ingredientes',
    passoCozinha: 'Cozinha',
    passoDetalhes: 'Detalhes',
    passoLabel: 'Passo {n} de 3',
    // Rodapé.
    continuar: 'Continuar',
    gerar: 'Gerar receita',
    // Passo 1 — Ingredientes.
    ingredientesTitulo: 'Ingredientes',
    ingredientesIntro:
      'Liste tudo de uma vez ou adicione um a um — você pode voltar e ajustar qualquer item.',
    modoUmAUm: 'Um a um',
    modoDeUmaVez: 'De uma vez',
    modoIngredientesLabel: 'Como informar os ingredientes',
    itemPosicao: 'Ingrediente {atual} de {total}',
    itemAnterior: 'Ingrediente anterior',
    itemProximo: 'Próximo ingrediente',
    irParaItem: 'Ir para o ingrediente {n}',
    adicionarOutro: 'Adicionar outro',
    bulkLabel: 'Liste os ingredientes',
    bulkPlaceholder:
      'Um ingrediente por linha ou separados por vírgula\nEx.: 2 xícaras de fubá, 1 cebola, 200 g de goiabada',
    bulkDistincao:
      'Um ingrediente por linha ou separados por vírgula — a IA separa quantidade, unidade e item.',
    // Passo 2 — Cozinha + Restrições.
    cozinhaTitulo: 'Cozinha',
    cozinhaIntro: 'De onde vem o tempero? Opcional.',
    // "Outra" (#319): cozinha fora do vocabulário — vira sugestão pro Curador.
    cozinhaOutra: 'Outra',
    cozinhaOutraLabel: 'Qual cozinha?',
    cozinhaOutraPlaceholder: 'Ex.: Cozinha georgiana',
    restricoesTitulo: 'Restrições alimentares',
    restricoesIntro: 'Marque o que a receita precisa respeitar. Declarado, não verificado.',
    // Passo 3 — Detalhes.
    porcoesTitulo: 'Porções',
    porcoesMenos: 'Menos porções',
    porcoesMais: 'Mais porções',
    // Nível de habilidade (#421, ADR-0029 dec.2): PARA QUEM a receita é escrita (minúcia/tom do texto).
    // Substitui a antiga Dificuldade-como-entrada; a dificuldade do prato agora é ESTIMADA pela IA.
    nivelTitulo: 'Nível de habilidade',
    nivelIntro: 'Para quem a receita é escrita — quanto detalhe e que tom. A dificuldade do prato quem estima é a IA.',
    // Chip que reverte ao default do Perfil (nenhum override nesta geração).
    nivelPadrao: 'Usar meu padrão',
    observacoesTitulo: 'Observações',
    observacoesPlaceholder:
      'Algo a mais? Ex.: sem pimenta, rende bem congelado, ponto bem cremoso…',
  },
  conversa: {
    titulo: 'Conversar com a IA',
    descricao:
      'Converse para chegar na receita. Quando quiser, peça a receita pronta.',
    precisaEntrar: 'Entre na sua conta para conversar e criar receitas.',
    voce: 'Você',
    assistente: 'IA',
    inputLabel: 'Sua mensagem',
    inputPlaceholder: 'Ex.: quero um jantar rápido com o que tenho na geladeira…',
    enviar: 'Enviar',
    enviando: 'Enviando…',
    pensando: 'A IA está respondendo…',
    destilando: 'Montando a receita…',
    conversaVazia: 'Comece a conversa: descreva o que você quer cozinhar.',
    resultadoSucesso: 'Receita pronta a partir da conversa.',
    resultadoDegradado:
      'Montamos a receita, mas não foi possível atender tudo o que a conversa pediu.',
    playfulTitulo: 'Essa foi uma brincadeira.',
    playfulNota:
      'A IA respondeu no humor. Fica salva só no seu espaço privado e não pode ser publicada.',
    consultoria: 'A IA comentou',
    resultadoImpossivel: 'Não deu para montar uma receita a partir desta conversa.',
    erroCarregarReceita:
      'A receita foi criada e está no seu espaço, mas não conseguimos carregá-la agora. Tente de novo.',
    tentarCarregarNovamente: 'Tentar carregar de novo',
    erroGeracao: 'Não foi possível montar a receita agora.',
    redestilar: 'Montar de novo',
    erroConflito: 'Outra ação concorreu com esta conversa. Tente enviar de novo.',
    erroConexao: 'Não foi possível conectar. Tente de novo.',
    quedaTitulo: 'A conexão caiu antes de terminar.',
    quedaNota: 'Sua conversa está salva. Você pode retomar e tentar de novo.',
    retomar: 'Retomar conversa',
    retomarFalhou: 'Esta conversa não foi encontrada ou expirou.',
    verReceita: 'Ver e publicar receita',
    novaConversa: 'Nova conversa',
    apagarTranscricao: 'Apagar conversa',
    apagarTituloConfirma: 'Apagar esta conversa?',
    apagarAviso:
      'A conversa será apagada para sempre e não dá para desfazer. A receita já criada continua salva.',
    apagarConfirmar: 'Apagar para sempre',
    apagarCancelar: 'Cancelar',
    apagarErro: 'Não foi possível apagar a conversa. Tente de novo.',
    // Vista FOCADA (#104): o histórico fica atrás de "Ver transcrição" (modal read-only).
    verTranscricao: 'Ver transcrição',
    transcricaoTitulo: 'Transcrição da conversa',
    // Rótulo da bolha do Assistente na vista focada (resposta concisa do último par de falas).
    respostaIA: 'Resposta da IA',
    // Placeholders ROTATIVOS do input (só ciclam com o campo vazio e ocioso) — exemplos com o
    // jeitão caseiro do Refogando. EXATAMENTE 8, mesmo comprimento que o array en-US (a paridade
    // recursiva trata o array como objeto de chaves numéricas).
    placeholders: [
      'um bobó de camarão pra 4',
      'sobremesa sem açúcar com banana',
      'jantar rápido com o que tem na geladeira',
      'feijoada vegetariana pro fim de semana',
      'almoço leve sem glúten pra hoje',
      'um bolo de fubá com goiabada',
      'marmita fitness com frango e batata-doce',
      'café da manhã reforçado pra quem treina',
    ],
  },
  visibilidade: {
    titulo: 'Visibilidade',
    privadaBadge: 'Privada',
    publicaBadge: 'Pública',
    privadaDescricao: 'Só você vê esta receita.',
    publicaDescricao: 'Esta receita está no acervo da comunidade.',
    publicar: 'Publicar',
    despublicar: 'Despublicar',
    atualizando: 'Atualizando…',
    playfulBloqueio: 'Receitas de zoeira ficam privadas e não podem ser publicadas.',
    // ADR-0019/#168: importada da web é sempre privada (atribuída à fonte, nunca republicada).
    webImportedBloqueio: 'Receitas importadas da web ficam privadas e não podem ser publicadas.',
    erroPlayful: 'Esta receita de zoeira não pode ser publicada.',
    erroWebImported: 'Receitas importadas da web não podem ser publicadas.',
    erroNaoEncontrada: 'Não foi possível encontrar esta receita.',
    erroGenerico: 'Não foi possível mudar a visibilidade. Tente de novo.',
    // #195/ADR-0021 (decisão 4): toggle de Visibilidade DENTRO do modal de edição — rascunho local
    // (não chama o servidor até o Salvar). O conteúdo grava primeiro; só depois, se a visibilidade
    // mudou, a publicação comita por request separado.
    rascunhoLegenda: 'Visibilidade',
    rascunhoTornarPublica: 'Tornar pública',
    rascunhoTornarPublicaAjuda: 'Aparece no acervo da comunidade quando você salvar.',
    rascunhoManterPrivada: 'Só você vê esta receita.',
    // Falha PARCIAL no Salvar: o conteúdo gravou, mas publicar/despublicar falhou. A edição NÃO se
    // perde; só a visibilidade não mudou.
    erroVisibilidadeParcial:
      'Salvamos suas mudanças, mas não foi possível alterar a visibilidade. Tente de novo.',
    // Chip de status (não-clicável) no detalhe — o dono vê o estado de relance.
    chipRotulo: 'Visibilidade',
  },
  // Edição IN-PLACE + apagar a PRÓPRIA receita (#21). Confirmar editar a pública (história #277:
  // a mudança fica visível a quem salvou), apagar com aviso de irreversibilidade (#157), e o
  // rótulo de "vínculo perdido" quando a base de uma derivada foi apagada (#289).
  // Diálogo de "tem certeza?" antes de jogar fora o que a pessoa digitou (ADR-0067).
  descarte: {
    titulo: 'Descartar o que você escreveu?',
    aviso: 'Se sair agora, o que você digitou se perde.',
    continuar: 'Continuar aqui',
    descartar: 'Descartar',
  },
  edicaoPropria: {
    campoTitulo: 'Título',
    editarPublicaTitulo: 'Editar receita pública',
    editarPublicaAviso:
      'Esta receita é pública. Suas mudanças ficam visíveis para quem já a salvou ou está vendo na comunidade.',
    editarPublicaConfirmar: 'Salvar mudanças',
    editarPublicaCancelar: 'Cancelar',
    apagarTitulo: 'Apagar receita',
    apagarAviso: 'Apagar é permanente: a receita some de vez e não dá para recuperar.',
    apagarConfirmar: 'Apagar para sempre',
    apagarCancelar: 'Cancelar',
    apagando: 'Apagando…',
    apagarErro: 'Não foi possível apagar a receita. Tente de novo.',
    vinculoPerdido: 'A receita original foi apagada — sua versão continua completa, só sem o vínculo com ela.',
    // #192/ADR-0021: modal centrado de edição IN-PLACE (a tela de detalhe vira só-leitura). O
    // botão "Editar" abre o modal; o título/descrição/fechar são do `SheetContent`.
    modalTitulo: 'Editar receita',
    modalDescricao: 'Altere o conteúdo da sua receita. As mudanças valem para esta mesma receita.',
    modalFechar: 'Fechar',
    // #196/ADR-0021: o MESMO modal abre para DERIVAR uma receita NÃO-própria. Salvar não muta a
    // base — cria uma cópia sua (privada) e leva você até ela. Sem toggle de Visibilidade nem
    // Apagar (a base não é sua); o aviso de cópia reusa `derivada.copiaAviso`.
    modalDerivarTitulo: 'Criar minha versão',
    modalDerivarDescricao: 'Edite o conteúdo. Vamos salvar como uma cópia sua, privada — a receita original não muda.',
  },
  // Regeneração: nova versão imutável por linhagem (#20). Regenerar a PRÓPRIA receita cria uma
  // NOVA versão a partir do mesmo pedido — nunca sobrescreve; as versões anteriores ficam salvas.
  // Os rótulos são chrome da UI #61 (linhagem/versões); `semFonte` é o erro 409 quando a receita
  // não tem fonte recuperável para regenerar (catálogo, editada por pessoa, ou conversa apagada).
  versao: {
    novaVersao: 'Nova versão',
    versaoAnterior: 'Versão anterior',
    versaoAtual: 'Versão atual',
    regenerar: 'Gerar nova versão',
    regenerando: 'Gerando nova versão…',
    semFonte: 'Não dá para gerar uma nova versão desta receita: o pedido original não está disponível.',
  },
  // Minhas criações (#61) — a tela integradora do épico. Lista as Receitas do dono (cards com
  // selos NEUTROS de visibilidade/linhagem/origem), os rótulos das AFORDÂNCIAS do dono no
  // detalhe (editar/apagar/regenerar/ver versões/criar minha versão) e os CONVITES de entrar
  // para o Visitante (descope #22: anônimo é read-only; toda ação de conta convida a entrar).
  // Os selos REUSAM conceitos já localizados onde possível; aqui só o que é próprio da tela.
  minhasCriacoes: {
    titulo: 'Minhas criações',
    subtitulo: 'Tudo o que você criou.',
    vazio: 'Você ainda não criou nenhuma receita.',
    criarPrimeira: 'Criar minha primeira receita',
    // Card tracejado "começar outra" no grid (protótipo RefoStage "Minhas criações").
    comecarOutra: 'Quer começar outra?',
    criarReceita: 'Criar receita',
    precisaEntrar: 'Entre na sua conta para ver suas criações.',
    erro: 'Não foi possível carregar suas criações. Tente de novo.',
    semTitulo: 'Receita sem título',
    // Selos de estado por card (NEUTROS — âmbar é exclusivo do Aviso de restrição).
    seloPrivada: 'Privada',
    seloPublica: 'Pública',
    seloRemovida: 'Fora do acervo',
    seloPlayful: 'Zoeira',
    seloDerivada: 'Derivada',
    seloRegenerada: 'Regenerada',
    // #169/ADR-0019: receita IMPORTADA da web (origin=web_imported) — marcador na lista de criações.
    seloImportada: 'Importada da web',
    // Afordâncias do dono no detalhe (aparecem só sob canManage, vindo do servidor).
    gerenciarTitulo: 'Gerenciar receita',
    editar: 'Editar',
    apagar: 'Apagar',
    regenerar: 'Gerar nova versão',
    // CTA de derivar uma receita NÃO-própria (catálogo/pública de outra pessoa).
    criarMinhaVersao: 'Criar minha versão',
    // ADR-0045: atalho de cópia fiel num clique, ao lado de "Criar minha versão".
    clonar: 'Clonar',
    clonarDica: 'Cria uma cópia sua, igual à original, sem passar pela edição',
    clonarErro: 'Não deu para clonar a receita. Tente de novo.',
    // #588: teto anti-abuso de Derivar/Clonar (24h deslizante, o mesmo pros dois). {tempo} interpolado
    // no componente via `.replace` (countdown do `retryAfterMs` do 429).
    derivarLimite: 'Você atingiu o limite de cópias de receita por enquanto. Libera em ~{tempo}.',
    // Bloco do diff da derivada (título da seção; os rótulos das linhas vêm de `derivada`).
    diffTitulo: 'O que mudou em relação à original',
    // Convites de entrar (gating consistente em /create, /conversation e nos botões do detalhe).
    convidaEntrarTitulo: 'Entre para fazer isso',
    convidaEntrarTexto: 'Com uma conta, você cria receitas, guarda as que gostou e faz a sua versão delas.',
  },
  // Perfil do Usuário (#124, frente Perfil — primeira fatia: nome + bio). Tela de edição
  // em /me/profile que consome o contrato `/api/me`. `email` é read-only (identidade). A
  // `bioContador` interpola {n} via `.replace` no componente (folhas do tipo são string).
  perfil: {
    titulo: 'Seu perfil',
    subtitulo: 'Edite como você aparece para a comunidade.',
    nome: 'Nome de exibição',
    email: 'Email',
    emailDica: 'Seu email é usado para entrar e não pode ser alterado aqui.',
    handle: 'Nome de usuário',
    // {handle} interpolado no componente via `.replace` (folhas do tipo são string).
    handleDica: 'O endereço do seu perfil público: /u/{handle}. Trocar quebra os links antigos.',
    handlePlaceholder: 'seu-nome',
    handleInvalido: 'Use 3 a 30 letras minúsculas, números e hífens (sem acento, espaço ou hífen nas bordas).',
    handleReservado: 'Esse nome de usuário é reservado. Escolha outro.',
    handleEmUso: 'Esse nome de usuário já está em uso. Escolha outro.',
    bio: 'Bio',
    bioPlaceholder: 'Conte um pouco sobre você e o que você gosta de cozinhar.',
    bioContador: '{n}/280',
    // Nível de habilidade padrão (#421, ADR-0029 dec.2): default do eixo de geração, sobrescrevível
    // em cada geração. A opção vazia limpa o default (sem preferência = eixo neutro).
    nivelPadrao: 'Nível de habilidade padrão',
    nivelPadraoDica: 'Usado como padrão ao gerar receitas — você pode mudar em cada geração.',
    nivelPadraoNenhum: 'Sem preferência',
    // Links sociais (#127). Editor de até 5 linhas (tipo + url) no perfil.
    links: 'Links',
    linksDica: 'Adicione até 5 links (redes sociais, site). Só endereços http(s) são aceitos.',
    linkTipoRotulo: 'Tipo do link',
    linkUrlRotulo: 'URL do link',
    linkUrlPlaceholder: 'https://…',
    linkAdicionar: 'Adicionar link',
    linkRemover: 'Remover link',
    linkInvalido: 'Use um endereço http(s) válido (sem javascript:, espaços ou esquemas inseguros).',
    linkTipoInstagram: 'Instagram',
    linkTipoX: 'X',
    linkTipoGithub: 'GitHub',
    linkTipoYoutube: 'YouTube',
    linkTipoSite: 'Site',
    // Avatar (#126). {name} interpolado no componente via `.replace` (folhas do tipo são string).
    avatarAlt: 'Foto de {name}',
    avatarEnviar: 'Enviar foto',
    avatarTrocar: 'Trocar foto',
    avatarRemover: 'Remover foto',
    avatarEnviando: 'Enviando…',
    avatarTipoInvalido: 'Use uma imagem JPG, PNG ou WebP.',
    avatarGrande: 'Imagem muito grande. Tente uma menor.',
    avatarErro: 'Não foi possível salvar sua foto. Tente de novo.',
    salvar: 'Salvar',
    salvando: 'Salvando…',
    salvo: 'Perfil salvo.',
    precisaEntrar: 'Entre na sua conta para editar seu perfil.',
    erro: 'Não foi possível salvar seu perfil. Tente de novo.',
  },
  // Restrições alimentares SALVAS no perfil (ADR-0041): a seção do /me/profile e as indicações de que o
  // default veio de lá, nas superfícies que o aplicam (criação, Sugestão de cardápio, Busca).
  restricoesPerfil: {
    titulo: 'Restrições alimentares',
    descricao:
      'Marque o que você costuma precisar respeitar. Elas já vêm marcadas quando você cria uma receita, pede uma sugestão de cardápio ou busca — e dá para mudar em cada pedido.',
    privado: 'Só você vê. Não aparece no seu perfil público.',
    aviso: 'As receitas declaram as restrições que atendem; isso não é verificado. Em caso de alergia, confira os ingredientes.',
    legenda: 'Suas restrições',
    consentimento:
      'Ao salvar, você autoriza o Refogando a guardar estas restrições só para pré-marcar os seus pedidos e a enviá-las à IA (Anthropic) quando você gerar com elas marcadas. O app funciona no Brasil e a IA, nos Estados Unidos. Desmarque tudo e salve para apagar.',
    // Aviso da mudança de 2026-10-23 (LGPD art. 8º, §6), só para quem tem restrições salvas com uma versão anterior
    // do texto (inclusive de antes de 2026-10-22, quando o texto ainda não falava dos Estados Unidos).
    avisoMudanca: `Atualizamos a Política de Privacidade em ${DATA_POLITICA_V3_6.split('-').reverse().join('/')}: o app passou a funcionar no Brasil, e a IA (Anthropic), que só recebe as suas restrições salvas quando você gera com elas marcadas, fica nos Estados Unidos. Para mantê-las, salve de novo e o aviso some; se não concordar, desmarque tudo e salve para apagar.`,
    avisoMudancaFechar: 'Entendi',
    salvar: 'Salvar restrições',
    salvando: 'Salvando…',
    salvo: 'Restrições salvas.',
    erro: 'Não foi possível salvar as restrições. Tente de novo.',
    erroCarregar: 'Não foi possível carregar suas restrições.',
    vemDoPerfil: 'Marcadas a partir do seu perfil.',
    editarNoPerfil: 'Editar no perfil',
    considerarLegenda: 'Considerar suas restrições',
    considerarDica: 'Do seu perfil. Toque numa para tirá-la deste pedido.',
    buscaAviso: 'Mostrando só receitas que declaram: {lista} (do seu perfil).',
    buscaMostrarTudo: 'Mostrar tudo',
  },
  // #610 (ADR-0052): crédito na Receita derivada. Na página dela, "Baseada na receita <título> de @handle" (ou "do
  // catálogo"); o título e o @ são links, então a frase vem em pedaços (`baseadaEm` + título + `de` + @handle). O dono
  // da base vê "Retirar meu nome" ali mesmo. Em Editar perfil, a escolha de ser creditado nas cópias.
  creditoCopias: {
    baseadaEm: 'Baseada na receita',
    de: 'de',
    doCatalogo: 'do catálogo',
    seuNome: 'Esta é uma cópia de uma receita sua, e o seu nome aparece nela.',
    retirar: 'Retirar meu nome',
    retirado: 'Você retirou o seu nome desta cópia da sua receita.',
    mostrarDeNovo: 'Mostrar meu nome de novo',
    salvando: 'Salvando…',
    erro: 'Não foi possível salvar. Tente de novo.',
    perfilTitulo: 'Crédito nas cópias',
    perfilDescricao:
      'Quando alguém publica uma cópia de uma receita sua ("Criar minha versão" ou "Clonar"), a página dela mostra "Baseada na receita … de @você", com link para a sua, enquanto a sua estiver publicada. Para retirar o seu nome de uma cópia só, use "Retirar meu nome" na página dela.',
    perfilToggle: 'Mostrar meu nome nas cópias das minhas receitas',
    perfilSalvo: 'Preferência salva.',
    perfilErroCarregar: 'Não foi possível carregar esta preferência.',
  },
  // #605: denúncia de uma Receita pública na página dela (`RecipeReportButton`), só para quem tem conta e não é
  // o dono. Mesmo molde do "Reportar" das avaliações (`avaliacoes.reportar`).
  denunciaReceita: {
    reportar: 'Reportar',
    motivo: 'Motivo da denúncia',
    dica: 'Conte o que há de errado: conteúdo ilegal, ofensivo, cópia sem autorização, spam ou outro problema. A moderação analisa cada denúncia.',
    enviar: 'Enviar denúncia',
    enviando: 'Enviando…',
    cancelar: 'Cancelar',
    enviada: 'Denúncia enviada. A moderação vai analisar.',
    erro: 'Não foi possível enviar a denúncia. Tente de novo.',
    erroLimite: 'Você chegou ao limite de denúncias por agora. Tente de novo mais tarde.',
    erroIndisponivel: 'Esta receita não está mais disponível. Talvez já tenha sido retirada.',
    erroSessao: 'A sua sessão expirou. Entre de novo para denunciar.',
  },
  // "Seus dados" no /me/profile (#595; LGPD Art. 18, II e V; eliminação: arts. 15, III e 16 (18, VI para as
  // restrições salvas)): baixar o export da conta e excluir a conta pela interface. O diálogo de exclusão diz o
  // que é apagado e o que fica sem o nome da pessoa (o mesmo que o `eraseOwnAccount` faz); `excluida` é o
  // aviso da home depois da exclusão, e `erroSessao` também aparece no aviso depois da recarga.
  seusDados: {
    titulo: 'Seus dados',
    descricao: 'Baixe uma cópia do que o Refogando guarda sobre você ou exclua a sua conta.',
    baixar: 'Baixar meus dados',
    baixando: 'Preparando o arquivo…',
    baixarDica:
      'Um arquivo JSON com o seu perfil, receitas, imagens, avaliações, denúncias, salvos, coleções, listas de compras, Cardápio, Despensa, quem você segue, notificações, acessos, logins, registros de uso e histórico de criação.',
    // O navegador só começou a salvar: quem vai excluir a conta confere o arquivo antes.
    baixado: 'Download iniciado. Confira se o arquivo foi salvo antes de excluir a conta.',
    erroBaixar: 'Não foi possível baixar seus dados. Tente de novo.',
    erroBaixarSessao: 'Sua sessão expirou. Entre de novo para baixar seus dados.',
    excluir: 'Excluir minha conta',
    excluirDica: 'Apaga o que é só seu e tira o seu nome do que você publicou. Não dá para desfazer.',
    saibaMais: 'Saiba mais:',
    dialogoTitulo: 'Excluir sua conta?',
    dialogoDescricao:
      'A exclusão é definitiva: a conta não pode ser recuperada. Você sai em todos os aparelhos e não consegue mais entrar com ela.',
    apagadoTitulo: 'O que é apagado',
    apagadoItens: [
      'Seu perfil: nome, @ de usuário, e-mail, foto, bio, links, idioma, nível padrão e restrições alimentares.',
      'Suas receitas privadas.',
      'Seu histórico de criação: os pedidos que você fez e as conversas com a IA.',
      'Seus salvos, coleções, listas de compras, Cardápio e Despensa.',
      'Quem você segue, quem segue você e as suas notificações.',
      'Sua senha, o login com o Google e todas as sessões abertas.',
    ],
    mantidoTitulo: 'O que fica, sem o seu nome',
    mantidoItens: [
      'As receitas que você publicou e as avaliações que você escreveu continuam no Refogando, mas sem o seu nome: outras pessoas salvaram, avaliaram ou planejaram com elas.',
      'As fotos das suas avaliações são apagadas 180 dias depois.',
      'As denúncias que você fez continuam com a moderação, sem o seu nome.',
      'Os registros de uso da IA (data, modelo, tokens e custo, sem o texto dos seus pedidos) ficam na conta anonimizada e são apagados 24 meses depois de criados; os de extração de ingredientes, 30 dias depois.',
      'Um registro de que você pediu a exclusão (data e contagens, sem os seus dados) fica guardado por 5 anos, como prova de que atendemos o pedido.',
    ],
    // `{link}` vira o link "Minhas receitas" (o rótulo da seção do header), onde a pessoa apaga uma receita sua.
    apagarPublicadas: 'Quer que uma receita publicada suma? Apague-a em {link} antes de excluir a conta.',
    baixarAntes: 'Quer guardar uma cópia? Baixe seus dados antes de excluir.',
    entendo: 'Entendo que a exclusão é definitiva e não pode ser desfeita.',
    cancelar: 'Cancelar',
    // ≠ `excluir` (o gatilho que abre o diálogo): o botão final nunca se confunde com ele.
    confirmar: 'Excluir definitivamente',
    excluindo: 'Excluindo…',
    fechar: 'Fechar',
    erroExcluir: 'Não foi possível excluir sua conta. Tente de novo.',
    erroSessao: 'Sua sessão expirou. Entre de novo para excluir a conta.',
    // #602: a exclusão exige ter entrado nas últimas 24 h. O link leva ao login e volta a "Seus dados".
    reautenticar: 'Por segurança, entre de novo para excluir a conta.',
    reautenticarLink: 'Entrar de novo',
    excluida: 'Sua conta foi excluída.',
  },
  // Perfil PÚBLICO (#129) — a página `/u/<handle>` que um Visitante anônimo vê: nome, avatar,
  // bio, links e as receitas PÚBLICAS daquela pessoa. Distinto de `perfil` (a tela de EDIÇÃO do
  // próprio dono em /me/profile). `receitasTitulo`/`semReceitas` rotulam a seção de receitas.
  perfilPublico: {
    receitasTitulo: 'Receitas',
    // Link de volta no topo do perfil público (#129) → "/".
    voltar: 'Voltar',
    semReceitas: 'Esta pessoa ainda não publicou nenhuma receita.',
    // Rótulo acessível do avatar (alt). {name} interpolado via `.replace` no componente.
    avatarAlt: 'Foto de {name}',
    // Rótulo acessível do bloco de links sociais.
    linksLabel: 'Links',
    // Social (#274, ADR-0024) — voz Cozinheiro. Contadores com placeholder '{n}' (.replace no
    // componente); nudge espelha `comunidade.convidaEntrarSalvar`.
    seguir: 'Seguir',
    seguindo: 'Seguindo',
    // Contador de seguidores tem singular ("1 seguidor") — como o de receitas abaixo. O de
    // "seguindo" é gerúndio invariante ("1 seguindo" / "2 seguindo"), uma chave só basta.
    seguidorContagem: '{n} seguidor',
    seguidoresContagem: '{n} seguidores',
    seguindoContagem: '{n} seguindo',
    // Contador de RECEITAS na linha de stats (perfil estilo Instagram) — vem de `recipes.length` (sem
    // nova query). Tem singular ("1 receita"), espelhando o de seguidores.
    receitaContagem: '{n} receita',
    receitasContagem: '{n} receitas',
    entrarParaSeguir: 'Entrar para seguir',
    erroSeguir: 'Não foi possível concluir. Tente de novo.',
    seguidoresTitulo: 'Seguidores',
    seguindoTitulo: 'Seguindo',
    // Lista COMPLETA (#307) — modal "ver todos" aberto pelos contadores. Título reusa seguidores/seguindo;
    // a descrição é o aria-describedby (#181). "Carregar mais" pagina; vazio/erro localizados.
    listaDescricao: 'Lista completa de cozinheiros.',
    carregarMais: 'Carregar mais',
    // Estado de carregamento da página 1; rótulo do X (≠ 'Voltar', que é navegação); erro de "carregar
    // mais" é INLINE (não apaga a lista já carregada) e separado do erro da página 1.
    listaCarregando: 'Carregando…',
    listaFechar: 'Fechar',
    listaVazia: 'Ninguém por aqui ainda.',
    listaErro: 'Não foi possível carregar a lista. Tente de novo.',
    listaErroMais: 'Não foi possível carregar mais. Tente de novo.',
  },
  comunidade: {
    titulo: 'Comunidade',
    salvar: 'Salvar',
    salvo: 'Salvo',
    ordenarPor: 'Ordenar a Comunidade por',
    toggleRelevancia: 'Relevância',
    togglePopularidade: 'Popularidade',
    convidaEntrarSalvar: 'Entrar para salvar',
    erroSalvar: 'Não foi possível salvar. Tente de novo.',
  },
  // Coleções (#364, ADR-0027) — pastas PRIVADAS sobre o Salvar. Namespace próprio. A página
  // /me/saved lista "Todos" (todos os saves) + as coleções; o picker do detalhe adiciona/remove.
  // Contadores compostos via `.replace('{n}', …)` no componente (folhas do tipo são string).
  colecoes: {
    titulo: 'Salvos',
    subtitulo: 'Suas receitas salvas, organizadas em coleções.',
    todos: 'Todos',
    colecoes: 'Coleções',
    novaColecao: 'Nova coleção',
    nomeColecao: 'Nome da coleção',
    criar: 'Criar',
    renomear: 'Renomear',
    apagar: 'Apagar',
    salvarNome: 'Salvar',
    cancelar: 'Cancelar',
    // Confirmação de apagar (deixa claro que os saves permanecem).
    confirmarApagar: 'Apagar esta coleção?',
    apagarConsequencia: 'As receitas continuam salvas.',
    apagarConfirmar: 'Apagar coleção',
    apagando: 'Apagando…',
    erroApagar: 'Não foi possível apagar a coleção.',
    erroCarregarColecoes: 'Não foi possível carregar suas coleções.',
    // Picker no detalhe.
    adicionarAColecao: 'Adicionar a coleção',
    // Contador de itens por coleção (singular + plural, {n}) — rótulo acessível do chip.
    itemContagem: '{n} receita',
    itensContagem: '{n} receitas',
    // Estados vazios.
    vazio: 'Você ainda não salvou nenhuma receita.',
    vazioCta: 'Descobrir receitas',
    vazioColecao: 'Nenhuma receita nesta coleção ainda.',
    semColecoes: 'Você ainda não criou nenhuma coleção.',
    // Erros (nome inválido/duplicado/limite) + genéricos.
    erroNomeInvalido: 'Escolha um nome (até 60 caracteres).',
    erroNomeDuplicado: 'Você já tem uma coleção com esse nome.',
    erroLimite: 'Você atingiu o limite de coleções.',
    erro: 'Algo deu errado. Tente de novo.',
    erroCarregar: 'Não foi possível carregar. Tente de novo.',
    precisaEntrar: 'Entre na sua conta para ver seus salvos.',
  },
  // Lista de compras (#474, ADR-0032) — namespace PRÓPRIO, separado de `colecoes` (entidades
  // distintas). Reúne: a multi-seleção de N Receitas (fatia E, #530, dec.7: selecionar em
  // `SavedRecipesView` e adicionar todas a uma Lista numa ação, quantidade BASE), o check-off
  // PERSISTENTE (fatia D, #529, dec.6: marca/desmarca comprado; nada expira sozinho, "remover
  // marcados"/"limpar lista" são sempre EXPLÍCITAS), a EDIÇÃO À MÃO (fatia C, #528, dec.5: item
  // avulso + editar quantidade + remover linha) E o botão de adicionar UMA Receita com porções-alvo
  // do detalhe (fatia B, #527, dec.3 — `RecipeShoppingListButton`).
  listaDeCompras: {
    // ADR-0038 dec.6: copia os marcados para a Despensa (não apaga nada da Lista).
    guardarNaDespensa: 'Guardar marcados na despensa',
    guardadosNaDespensa: '{n} itens foram para a despensa.',
    guardadoNaDespensaSingular: '1 item foi para a despensa.',
    guardadosJaNaDespensa: 'Os marcados já estavam na despensa.',
    nadaMarcadoParaDespensa: 'Nenhum item marcado para guardar na despensa.',
    erroDespensaCheia: 'Sua despensa está cheia. Tire alguns itens dela antes.',
    abrirDespensa: 'Abrir despensa',
    // Multi-seleção (fatia E, #530).
    selecionarReceita: 'Selecionar {nome}',
    selecionadaSingular: '{n} receita selecionada',
    selecionadasPlural: '{n} receitas selecionadas',
    cancelarSelecao: 'Cancelar seleção',
    escolherLista: 'Escolher lista',
    novaLista: '+ Nova lista',
    nomeNovaLista: 'Nome da nova lista',
    confirmarAdicionar: 'Adicionar à lista',
    adicionando: 'Adicionando…',
    sucessoSingular: '{n} receita adicionada à lista.',
    sucessoPlural: '{n} receitas adicionadas à lista.',
    algumasNaoAdicionadas: 'Algumas receitas não puderam ser adicionadas.',
    erroCarregarListas: 'Não foi possível carregar suas listas. Tente de novo.',
    erroNomeInvalido: 'Escolha um nome para a lista (até 60 caracteres).',
    erroNomeDuplicado: 'Você já tem uma lista com esse nome.',
    erroLimiteListas: 'Você atingiu o limite de listas.',
    erroAdicionar: 'Não foi possível adicionar as receitas. Tente de novo.',
    // Check-off persistente (fatia D, #529).
    titulo: 'Lista de compras',
    itemMarcarAria: 'Marcar {nome} como comprado',
    itemDesmarcarAria: 'Desmarcar {nome}',
    removerMarcados: 'Remover marcados',
    limparLista: 'Limpar lista',
    confirmarRemoverMarcados: 'Remover os itens marcados?',
    naoDaParaDesfazer: 'Não dá para desfazer.',
    confirmarLimparLista: 'Limpar a lista inteira?',
    limparListaConsequencia: 'Todos os itens serão apagados. Não dá para desfazer.',
    removendo: 'Removendo…',
    erroRemover: 'Não foi possível remover.',
    erroSalvarItem: 'Não foi possível salvar. Tente de novo.',
    erroCarregarLista: 'Não foi possível carregar a lista.',
    erroAtualizar: 'Não foi possível atualizar a lista.',
    naoEncontrada: 'Esta lista não existe ou foi apagada.',
    verListas: 'Ver minhas listas',
    vazia: 'Sua lista está vazia.',
    precisaEntrar: 'Entre na sua conta para ver sua lista de compras.',
    // Adicionar UMA Receita do detalhe, com porções-alvo (fatia B, #527) — o ícone no topo abre um
    // popover ancorado com as Listas + criar nova inline; a porção-alvo reusa o MESMO valor corrente
    // do escalador da página (`usePortionScale`), sem campo numérico próprio.
    adicionar: 'Adicionar à lista de compras',
    adicionarALista: 'Adicionar à lista de compras',
    // Botão CURTO de cada linha de Lista dentro do popover (distinto do aria-label do ícone acima —
    // os dois nunca são o mesmo texto acessível ao mesmo tempo, senão o popover teria dois botões
    // "Adicionar à lista de compras" ambíguos pra leitor de tela).
    adicionarBotao: 'Adicionar',
    adicionado: 'Adicionado',
    criarEAdicionar: 'Criar e adicionar',
    semListas: 'Você ainda não tem nenhuma lista de compras.',
    avisoSemPorcoes: 'Esta receita não tem porções definidas — adicionada na quantidade original.',
    convidaEntrarAdicionar: 'Entre na sua conta para adicionar à lista de compras.',
    // Edição à mão (fatia C, #528, dec.5) — item avulso + editar quantidade + remover linha.
    // `unidade`/`unidadeNenhuma` do select reusam o mapa GLOBAL `messages.unidadeLabel` pros
    // rótulos; aqui só o LABEL do campo. Reusa `titulo`/`vazia`/`adicionando`/`adicionarBotao`/
    // `precisaEntrar`/`erro` acima (não duplicados).
    nomeItem: 'Item',
    nomeItemPlaceholder: 'Ex.: guardanapos',
    quantidade: 'Quantidade',
    quantidadePlaceholder: 'Ex.: 2',
    unidade: 'Unidade',
    unidadeNenhuma: 'Sem unidade',
    editarQuantidade: 'Editar quantidade',
    salvar: 'Salvar',
    cancelar: 'Cancelar',
    remover: 'Remover',
    confirmarRemover: 'Remover este item da lista?',
    erroItemNomeInvalido: 'Escolha um nome pro item (até 200 caracteres).',
    erroQuantidadeInvalida: 'Quantidade inválida — use um número maior que zero.',
    erroUnidadeInvalida: 'Unidade inválida.',
    // Comum às fatias.
    erro: 'Algo deu errado. Tente de novo.',
    // Índice das Listas (`/me/shopping-lists`, ADR-0035 Consequências — antes não havia como chegar
    // a uma lista depois de criá-la).
    indiceTitulo: 'Listas de compras',
    itemContagem: '1 item',
    itensContagem: '{n} itens',
    vazioIndice: 'Você ainda não tem listas de compras. Adicione ingredientes a partir de uma receita ou gere uma lista pelo cardápio.',
    criarLista: 'Criar lista',
    apagarLista: 'Apagar {nome}',
    confirmarApagarLista: 'Apagar a lista “{nome}”?',
    apagarListaConsequencia: 'Os itens serão perdidos.',
    apagarListaConfirmar: 'Apagar lista',
    apagando: 'Apagando…',
    erroApagarLista: 'Não foi possível apagar a lista.',
    todasAsListas: 'Todas as listas',
  },
  // Avaliação (#363, ADR-0027) — nota 1–5★ + comentário. Namespace SEPARADO de `comunidade`.
  // Plurais compostos via `.replace('{n}'/'{media}', …)` no componente (folhas do tipo
  // `Messages` são string).
  avaliacoes: {
    titulo: 'Avaliações',
    editar: 'Editar',
    apagar: 'Apagar',
    enviar: 'Enviar',
    salvando: 'Salvando…',
    comentarioLabel: 'Comentário (opcional)',
    comentarioPlaceholder: 'Conte como ficou…',
    notaLabel: 'Sua nota',
    estrela: '{n} estrela',
    estrelas: '{n} estrelas',
    media: '★ {media} · {n} avaliações',
    mediaUma: '★ {media} · 1 avaliação',
    semAvaliacoes: 'Ainda sem avaliações. Seja a primeira pessoa a avaliar.',
    convidaEntrar: 'Entrar para avaliar',
    erroEnviar: 'Não foi possível enviar sua avaliação. Tente de novo.',
    erroApagar: 'Não foi possível apagar sua avaliação. Tente de novo.',
    // #366: a própria avaliação do viewer foi MODERADA (removida pelo Curador). Estado só-leitura —
    // sem estrelas/Editar/Apagar (o delete é no-op no servidor; não oferecemos a ação que mente).
    suaAvaliacaoRemovida: 'Sua avaliação foi removida por um moderador.',
    // #366: reportar a avaliação de outra pessoa (report→Curador). O autor NÃO reporta a própria;
    // ninguém REMOVE (só o Curador, na fila). Sucesso ⇒ estado "Reportado" desabilitado.
    reportar: 'Reportar',
    reportado: 'Reportado',
    motivoReport: 'Motivo do report',
    cancelarReport: 'Cancelar',
    erroReport: 'Não foi possível reportar. Tente de novo.',
    // #365: FOTO do prato na avaliação (upload/câmera, SEM IA). Adicionar/trocar/remover + erros de
    // tipo/tamanho/envio; `fotoAlt` é o texto alternativo (conteúdo/prova, não decorativo).
    adicionarFoto: 'Adicionar foto',
    trocarFoto: 'Trocar foto',
    removerFoto: 'Remover foto',
    fotoTipoInvalido: 'Use uma imagem JPG, PNG ou WebP.',
    fotoGrande: 'Imagem muito grande. Tente uma menor.',
    erroFoto: 'Não foi possível enviar a foto. Tente de novo.',
    fotoAlt: 'Foto do prato',
  },
  // Console de administração (#63). Namespaces FLAT (o tipo `Messages` só aceita 1 nível):
  // os rótulos de VALOR de enum (origin/resultKind/provenance) viram chaves planas, e o
  // COMPONENTE monta lookups `satisfies Record<Enum,string>` a partir delas para travar drift.
  admin: {
    titulo: 'Console',
    subtitulo: 'Administração do Refogando',
    acessoNegadoTitulo: 'Acesso restrito',
    acessoNegado: 'Você não tem permissão para acessar esta área.',
    voltarInicio: 'Voltar ao início',
    // ADR-0034: modelo + esforço + thinking POR TAREFA de IA de texto (config-section.tsx).
    configTitulo: 'Modelos de IA de texto',
    configDescricao:
      'Cada tarefa tem o próprio modelo e ajustes, guardados por modelo. Ao salvar, uma chamada de teste confirma que a Anthropic aceita a combinação.',
    tarefaGeracaoTitulo: 'Geração de receita',
    tarefaGeracaoDescricao:
      'Receitas novas, variações e a conversa com o chef.',
    tarefaTraducaoTitulo: 'Tradução',
    tarefaTraducaoDescricao:
      'Tradução de receitas entre pt-BR e en-US. Tarefa fiel: por padrão, thinking desligado quando o modelo permite.',
    tarefaExtracaoTitulo: 'Extração de ingredientes',
    tarefaExtracaoDescricao:
      'Lê a lista de ingredientes colada pelo usuário. Por padrão, thinking desligado quando o modelo permite.',
    tarefaCardapioTitulo: 'Sugestão de cardápio',
    tarefaCardapioDescricao:
      'Monta a semana no Cardápio escolhendo receitas do acervo do usuário e da comunidade. Esforço baixo por padrão.',
    tarefaCenarioTitulo: 'Cenário da imagem',
    tarefaCenarioDescricao:
      'O diretor de arte lê a receita e escolhe o cenário da foto antes de cada imagem gerada. Por padrão, esforço baixo e thinking desligado quando o modelo permite.',
    modeloLabel: 'Modelo',
    modeloForaDaLista: 'em uso, fora da lista atual',
    salvar: 'Salvar',
    salvando: 'Salvando…',
    salvo: 'Configuração salva.',
    erroModelo: 'Modelo inválido.',
    esforcoLabel: 'Esforço',
    esforcoLow: 'Baixo',
    esforcoMedium: 'Médio',
    esforcoHigh: 'Alto',
    esforcoXhigh: 'Muito alto',
    esforcoMax: 'Máximo',
    thinkingLabel: 'Thinking',
    padraoDoModelo: 'Padrão do modelo',
    thinkingAdaptativo: 'Ligado (adaptativo)',
    thinkingDesligado: 'Desligado',
    thinkingMinimo: 'Mínimo (between_tools)',
    iaAutoAtualizarLabel: 'Atualizar sozinho para a versão nova da família (após uma chamada de teste)',
    iaTarefaErroConfig: 'Ajuste inválido.',
    erroAjusteNaoSuportado: 'Este modelo não oferece esse ajuste.',
    erroAjusteRecusado: 'A Anthropic recusou esse ajuste para este modelo.',
    // ── Lista de Usuários (aba "Usuários", admin-only): atalhos, tabela e gaveta de detalhes. ──
    usuariosAtalhosAria: 'Atalhos de filtro',
    usuariosPresetTodos: 'Todos',
    usuariosPresetNovos: 'Novos (7 dias)',
    usuariosPresetSemPapel: 'Sem papel',
    usuariosPresetEquipe: 'Equipe',
    usuariosPresetPendentes: 'Cadastro pendente',
    usuariosPresetPro: 'Pro',
    usuariosPresetDesativadas: 'Desativadas',
    usuariosBuscaLabel: 'Buscar usuários',
    usuariosBuscaPlaceholder: 'Nome, @usuário, email ou ID',
    usuariosOrdenarLabel: 'Ordenar',
    usuariosOrdemRecentes: 'Mais recentes',
    usuariosOrdemAntigos: 'Mais antigos',
    usuariosOrdemAcesso: 'Último acesso',
    usuariosOrdemNome: 'Nome',
    usuariosTotalUm: '1 conta',
    usuariosTotal: '{n} contas',
    usuariosTabelaAria: 'Lista de usuários',
    usuariosColUsuario: 'Usuário',
    usuariosColEmail: 'Email',
    usuariosColPapelPlano: 'Papel / plano',
    usuariosColReceitas: 'Receitas',
    usuariosColCadastro: 'Cadastro',
    usuariosColAcesso: 'Último acesso',
    usuariosStatusAtiva: 'Email confirmado',
    usuariosStatusNaoConfirmada: 'Email não confirmado',
    usuariosStatusPendente: 'Cadastro pendente',
    usuariosStatusPendenteExpira: 'Cadastro pendente · expira em {h} h',
    usuariosStatusDesativada: 'Conta desativada',
    usuariosStatusEliminada: 'Conta eliminada',
    usuariosSemSessao: 'Sem sessão',
    usuariosCarregando: 'Carregando…',
    usuariosVazio: 'Nenhuma conta neste filtro.',
    usuariosErroCarregar: 'Não deu para carregar a lista.',
    usuariosTentarDeNovo: 'Tentar de novo',
    usuariosPaginacao: 'Mostrando {de}–{ate} de {total}',
    usuariosAnterior: 'Anterior',
    usuariosProxima: 'Próxima',
    usuariosAbrirDetalhes: 'Ver detalhes de {nome}',
    usuariosVoce: 'você',
    usuariosDetalheSituacao: 'Situação',
    usuariosDetalheEmail: 'Email',
    usuariosDetalheCadastro: 'Cadastro',
    usuariosDetalheAcesso: 'Último acesso',
    usuariosDetalheReceitas: 'Receitas',
    usuariosDetalheReceitasValor: '{n} ({p} públicas)',
    usuariosDetalhePlano: 'Plano',
    usuariosDetalheIdioma: 'Idioma',
    usuariosDetalheImagem: 'Geração de imagem',
    usuariosImagemLiberada: 'Liberada',
    usuariosImagemBloqueada: 'Bloqueada pela moderação',
    usuariosDetalheId: 'ID',
    usuariosCopiarId: 'Copiar ID',
    usuariosIdCopiado: 'ID copiado',
    usuariosVerPerfil: 'Ver perfil público',
    usuariosDetalheDesativadaEm: 'Desativada em',
    usuariosPapelLegenda: 'Papel',
    usuariosPapelAtual: 'atual',
    usuariosPapelDescUsuario: 'Cria, salva e publica as próprias receitas.',
    usuariosPapelDescCurador: 'Também modera, cuida das traduções e do Catálogo.',
    usuariosPapelDescAdmin: 'Acesso total ao Console, inclusive IA, plano e papéis.',
    usuariosPapelProprio: 'Você não pode mudar o próprio papel. Peça a outro admin.',
    usuariosPapelContaInativa: 'Conta desativada: o papel não muda.',
    // ── Eliminar conta pela equipe (#606, ADR-0051 P1/P3): seção da gaveta e diálogo de confirmação. ──
    usuariosEliminarTitulo: 'Eliminar conta',
    usuariosEliminarDescricao:
      'Para a conta de alguém com menos de 16 anos ou encerrada por violação grave dos Termos. Quem quer sair elimina a própria conta em Seus dados.',
    usuariosEliminarBotao: 'Eliminar conta',
    usuariosEliminarTravaPropria: 'Você não pode eliminar a própria conta aqui. Use Editar perfil → Seus dados.',
    usuariosEliminarTravaAdmin: 'Conta de administrador: mude o papel antes de eliminar.',
    usuariosEliminarDialogoTitulo: 'Eliminar a conta de {nome}',
    usuariosEliminarDialogoDescricao:
      'Os dados de identificação são anonimizados e o conteúdo privado é apagado agora. Não dá para desfazer.',
    usuariosEliminarMotivoLegenda: 'Motivo',
    usuariosEliminarMotivoMenor: 'Menos de 16 anos',
    usuariosEliminarMotivoMenorAjuda:
      'Antes: escrevemos para o e-mail da conta pedindo a idade, e ela não foi confirmada em 7 dias (Termos, item 2).',
    usuariosEliminarMotivoViolacao: 'Violação grave ou repetida dos Termos',
    usuariosEliminarMotivoViolacaoAjuda:
      'Antes: avisamos a pessoa por e-mail, com o motivo, e, salvo conteúdo ilegal, esperamos 15 dias para ela baixar os dados (Termos, item 8).',
    usuariosEliminarRemoverPublico: 'As receitas públicas e as avaliações da pessoa saem junto.',
    usuariosEliminarRemoverPublicoAjuda:
      'A licença dada por quem tem menos de 16 anos é nula (Código Civil, arts. 3º e 166, I), e os Termos prometem eliminar o que a conta publicou.',
    usuariosEliminarAvisar: 'Avisar por e-mail que a conta foi encerrada',
    usuariosEliminarAvisarAjuda: 'Desmarque só se houver impedimento legal.',
    usuariosEliminarConfirmarLabel: 'Para confirmar, digite o @ da conta: {handle}',
    usuariosEliminarCancelar: 'Cancelar',
    usuariosEliminarConfirmar: 'Eliminar definitivamente',
    usuariosEliminarEliminando: 'Eliminando…',
    usuariosEliminarFeito: 'Conta eliminada.',
    usuariosEliminarEmailNaoEnviado: 'O e-mail de aviso não saiu. Avise a pessoa pelo privacidade@refogando.com.',
    usuariosEliminarReautenticar: 'Por segurança, entre de novo antes de eliminar uma conta.',
    usuariosEliminarReautenticarLink: 'Entrar de novo',
    usuariosEliminarErroInativa: 'Esta conta já está desativada ou eliminada.',
    usuariosEliminarErroConfirmacao: 'O @ digitado não confere com o da conta.',
    usuariosEliminarErroNaoEncontrada: 'Conta não encontrada.',
    usuariosEliminarErro: 'Não deu para eliminar a conta. Tente de novo.',
    papelUsuario: 'Usuário',
    papelCurador: 'Curador',
    papelAdmin: 'Administrador',
    // Rótulo NEUTRO: a ação define QUALQUER papel (inclui rebaixar admin→usuário), não só
    // promover — `aplicarPapel`/`aplicandoPapel` casam a semântica genérica de set-role.
    aplicarPapel: 'Aplicar papel',
    aplicandoPapel: 'Aplicando…',
    promovido: 'Papel atualizado.',
    // Rótulos de AGRUPAMENTO (governança da Plataforma vs Curadoria de conteúdo).
    grupoPlataforma: 'Plataforma',
    grupoCuradoria: 'Curadoria',
    grupoPessoas: 'Pessoas',
    // Rótulos CURTOS da navegação por seção (#125, rotas aninhadas). `navAria` nomeia a
    // <nav> de seções para AT (distinta da nav principal do header).
    navAria: 'Seções do Console',
    navIa: 'IA',
    navUsuarios: 'Usuários',
    abrirSecoes: 'Abrir as seções do Console',
    fechar: 'Fechar',
    descUsuarios: 'Todas as contas do Refogando. Filtre pelos atalhos, busque por nome, @usuário, email ou ID e mude o papel na gaveta de detalhes.',
    descPlano: 'Tetos do plano Pro e concessão manual do plano a uma conta.',
    descIa: 'Modelos e ajustes de cada tarefa de IA, geração de imagem e custo.',
    descDescoberta: 'Busca na web, embeddings, re-tradução em lote, atribuição e pedidos de remoção.',
    descComparador: 'Compare a saída de dois prompts ou modelos lado a lado.',
    descVocabulario: 'Cozinhas, notas visuais por cozinha e o vocabulário da casa.',
    descSite: 'Links sociais e outras configurações públicas do site.',
    descModeracao: 'Denúncias, avaliações e cozinhas sugeridas esperando decisão.',
    descTraducoes: 'Traduções defasadas ou divergentes do original.',
    descCatalogo: 'Rascunhos do Catálogo, curadoria, Receita da semana e aviso de IA.',
    // ── Fase 2 de billing (#466): aba "Plano" (Governança, admin-only). Bloco CONTÍGUO. ──
    navPlano: 'Plano',
    // Parte 1: editar a tabela `pro` dos tetos (proCaps) das três dimensões por papel.
    planoProCapsTitulo: 'Tetos do plano Pro',
    planoProCapsDescricao:
      'Tetos diários maiores para quem é Pro, por dimensão e por papel. Com a tabela Pro desligada (vazio), todo mundo — inclusive quem é Pro — pega o teto do plano gratuito de hoje.',
    // Aviso concierge: deixa EXPLÍCITO que nada disto cobra.
    planoConciergeAviso:
      'Isto não cobra nada. A cobrança automática ainda não está ligada — conceder Pro é uma liberação manual para os primeiros usuários.',
    planoProAtivarLabel: 'Ligar a tabela de tetos Pro',
    planoProAtivarAjuda:
      'Desligado = nenhuma tabela Pro: todo mundo pega o teto do plano gratuito de hoje (nada muda). Ligado = quem é Pro passa a usar os tetos abaixo.',
    planoProReceitaLabel: 'Tetos Pro de geração de receita por papel (janela de 24h)',
    planoProImagemLabel: 'Tetos Pro de geração de imagem por papel (janela de 24h)',
    planoProExtracaoLabel: 'Tetos Pro de extração de ingredientes por papel (janela de 24h)',
    planoErroConfig: 'Configuração inválida. Revise os tetos (número inteiro ≥ 0, ou vazio para ilimitado).',
    // Parte 2: conceder/reverter o plano de um usuário (concierge manual).
    planoConcederTitulo: 'Conceder plano a um usuário',
    planoConcederDescricao:
      'Informe o @usuário ou o email e escolha o plano. Conceder Pro é uma liberação manual (concierge): não cobra nada — a cobrança automática ainda não está ligada.',
    planoIdentificadorLabel: 'Usuário (@usuário ou email)',
    planoIdentificadorPlaceholder: '@usuário ou email',
    planoBotaoPro: 'Conceder Pro',
    planoBotaoFree: 'Reverter para gratuito',
    planoAplicando: 'Aplicando…',
    planoPlanoFree: 'gratuito',
    planoPlanoPro: 'Pro',
    planoSucesso: '{user} agora está no plano {plano}.',
    planoErroNaoEncontrado: 'Usuário não encontrado. Confira o @usuário ou o email.',
    planoErroPlanoInvalido: 'Plano inválido.',
    navModeracao: 'Moderação',
    navTraducoes: 'Traduções',
    navCatalogo: 'Catálogo',
    // ── #321: CRUD da taxonomia de cozinhas (Governança, admin-only). Bloco CONTÍGUO p/ facilitar
    //    o merge com #319 (que também edita estes arquivos i18n). ──
    navVocabulario: 'Cozinhas',
    vocabTitulo: 'Taxonomia de cozinhas',
    vocabDescricao:
      'Adicione, renomeie e deprecie cozinhas. Depreciar tira a cozinha das opções novas, mas mantém o que já foi gravado.',
    vocabSlugLabel: 'Slug (identificador, ex.: coreana)',
    vocabRotuloPt: 'Rótulo (pt-BR)',
    vocabRotuloEn: 'Rótulo (en-US)',
    vocabAdicionar: 'Adicionar cozinha',
    vocabAdicionando: 'Adicionando…',
    vocabSalvar: 'Salvar',
    vocabSalvando: 'Salvando…',
    vocabEditar: 'Editar rótulos',
    // #422: nota de voz curada por cozinha (instrui a IA a cozinhar autenticamente; sem deploy).
    vocabNotaVoz: 'Nota de voz (opcional)',
    vocabNotaVozPlaceholder:
      'Como a IA deve cozinhar nesta tradição: técnicas, ingredientes e temperos típicos. Deixe em branco para usar só a instrução genérica.',
    // ADR-0044: nota visual curada por cozinha (entra no prompt da IMAGEM do prato; sem deploy).
    vocabNotaVisual: 'Nota visual da imagem (opcional)',
    vocabNotaVisualPlaceholder:
      'Louça, empratamento e superfície típicos desta cozinha, para a foto gerada. Ex.: panela de barro e colher de pau, tons terrosos.',
    vocabCancelar: 'Cancelar',
    vocabDepreciar: 'Depreciar',
    vocabReativar: 'Reativar',
    vocabStatusAtiva: 'Ativa',
    vocabStatusDepreciada: 'Depreciada',
    vocabSalvo: 'Alterações salvas.',
    vocabCarregando: 'Carregando…',
    vocabErroCarregar: 'Não foi possível carregar as cozinhas.',
    vocabTentarNovamente: 'Tentar de novo',
    vocabErroSlug: 'Slug inválido: use só minúsculas, números e hífens (ex.: coreana).',
    vocabErroRotulos: 'Preencha os dois rótulos (pt-BR e en-US).',
    vocabErroSlugEmUso: 'Já existe uma cozinha com esse slug.',
    vocabErroNaoEncontrado: 'Cozinha não encontrada.',
    vocabErroInterno: 'Algo deu errado. Tente de novo.',
    vocabErroNotaLonga: 'A nota está longa demais. Encurte e tente de novo.',
    // #268: a aba /admin/descoberta abriga a infra de BUSCA — descoberta na web + embeddings; a IA
    // generativa (modelo de receita + geração de imagem + tetos) foi p/ a aba "IA" (/admin/ia).
    navDescoberta: 'Descoberta',
    // ── #425 (ADR-0029 dec.7): Comparador de prompt antes/depois (Governança, admin-only). ──
    navComparador: 'Comparador',
    comparadorTitulo: 'Comparador de prompt (antes/depois)',
    comparadorDescricao:
      'Portão de qualidade: roda briefings fixos pelo prompt velho (congelado) vs. o novo (vivo) e mostra a receita lado a lado. Não salva nada.',
    comparadorRodar: 'Rodar comparação',
    comparadorRodando: 'Rodando…',
    comparadorGerarImagem: 'Gerar imagem (mais lento)',
    comparadorVelho: 'Velho',
    comparadorNovo: 'Novo',
    comparadorSystemPrompt: 'Prompt de sistema',
    comparadorIngredientes: 'Ingredientes',
    comparadorPassos: 'Passos',
    comparadorSemReceita: 'Sem receita entregue.',
    comparadorErro: 'Falha ao rodar esta comparação.',
    comparadorImagemAlt: 'Imagem gerada do prato',
    comparadorOutcomeSuccess: 'sucesso',
    comparadorOutcomeDegraded: 'degradado',
    comparadorOutcomePlayful: 'lúdico',
    comparadorOutcomeImpossible: 'impossível',
    comparadorOutcomeInvalid: 'inválido',
    // ── #451: aba "Site" (Governança, admin-only) — links de redes sociais do rodapé, editáveis sem deploy. ──
    navSite: 'Site',
    redesTitulo: 'Redes sociais (rodapé)',
    redesDescricao:
      'Links que aparecem no rodapé do site. Cadastre a conta e ligue quando ela existir. Vazio = rodapé sem links.',
    redesPlataformaLabel: 'Rede',
    redesUrlLabel: 'URL (https://…)',
    redesRotuloLabel: 'Rótulo (opcional)',
    redesLigadoLabel: 'Mostrar no rodapé',
    redesAdicionar: 'Adicionar rede',
    redesRemover: 'Remover',
    redesSalvar: 'Salvar',
    redesSalvando: 'Salvando…',
    redesSalvo: 'Alterações salvas.',
    redesErro: 'Não foi possível salvar. Confira as URLs (só http/https) e evite plataformas repetidas.',
    redesCarregando: 'Carregando…',
    redesVazio: 'Nenhuma rede cadastrada ainda.',
    // Seção "Geração de imagem" (#134) — vive na aba "IA" (/admin/ia); liga/desliga, modelo e tetos.
    aiTitulo: 'Geração de imagem por IA',
    aiDescricao: 'Controle a geração de imagem das receitas: ligar/desligar, modelo e tetos diários por papel.',
    aiHabilitadaLabel: 'Geração de imagem ligada',
    aiCenarioDiretorLabel: 'Diretor de arte escolhe o cenário',
    aiCenarioDiretorAjuda:
      'Antes de cada imagem, uma chamada curta à IA lê a receita e escolhe o cenário da foto (mesa de casa, restaurante refinado, comida de rua…). Desligado, o cenário sai de regras simples por categoria e cozinha. O modelo fica na tarefa "Cenário da imagem".',
    aiModeloLabel: 'Modelo',
    aiModeloNanoBanana: 'Nano Banana 2 (Gemini)',
    aiModeloNanoBanana3: 'Nano Banana 3 (Gemini)',
    aiImagemThinkingLabel: 'Thinking',
    aiImagemThinkingMinimo: 'Mínimo',
    aiImagemThinkingMedio: 'Médio',
    aiImagemThinkingAlto: 'Alto',
    aiImagemTamanhoLabel: 'Tamanho',
    aiImagemTamanho512: '512 px',
    aiImagemTamanho1K: '1K (1024 px)',
    aiImagemTamanho2K: '2K (2048 px)',
    aiImagemPadrao: '(padrão)',
    aiImagemAjustesAjuda:
      'Thinking e tamanho valem só para o modelo escolhido. Thinking mais alto e imagem maior encarecem cada imagem: o thinking é cobrado à parte, e a imagem em 2K sai cerca de 50% mais cara que em 1K.',
    aiTetosLabel: 'Tetos de imagem por papel (janela de 24h)',
    // #167: teto de geração de RECEITA por papel (eixo separado do teto de imagem).
    aiTetoReceitaLabel: 'Tetos de geração de receita por papel (janela de 24h)',
    aiTetoIlimitado: 'ilimitado',
    aiTetoAjuda: 'Deixe em branco para ilimitado. 0 bloqueia o papel.',
    aiErroConfig: 'Configuração inválida. Revise os tetos e o modelo.',
    // #423 (ADR-0029 dec.6): variação de geração ("gerar 2, o usuário escolhe") — liga/desliga + o eixo
    // de divergência (pólos + como divergir), editável sem deploy.
    aiVariacaoLabel: 'Variação de geração (gerar 2, o usuário escolhe)',
    aiVariacaoAjuda:
      'Uma única chamada gera duas versões divergentes; o usuário escolhe. Custa cerca de 2× tokens — mantenha como opt-in.',
    aiVariacaoHabilitadaLabel: 'Oferecer "Gerar 2 versões" na criação',
    aiVariacaoPoloA: 'Pólo A',
    aiVariacaoPoloB: 'Pólo B',
    aiVariacaoInstrucao: 'Como divergir',
    // #164: descoberta na web (ADR-0019) — liga/desliga + allowlist de domínios. A allowlist é fonte
    // ÚNICA tanto da busca na web quanto do guard de SSRF do import. Um domínio por linha.
    webTitulo: 'Descoberta na web',
    webDescricao: 'Quando o nosso acervo está raso, mostre links externos da web. Defina os domínios permitidos (um por linha).',
    webHabilitadaLabel: 'Descoberta na web ligada',
    webAllowlistLabel: 'Domínios permitidos',
    webAllowlistAjuda: 'Um domínio por linha (ex.: tudogostoso.com.br). Vazio bloqueia tudo.',
    webErroConfig: 'Configuração inválida. Revise os domínios (um hostname por linha, sem http:// nem caminho).',
    // #273: domínios sugeridos (click-to-add) — atalho de curadoria. Clicar SÓ acrescenta ao campo acima;
    // adicionar = vetar (não salva nem liga sozinho). Os DOIS grupos aparecem (a allowlist é global).
    webSugeridosTitulo: 'Domínios sugeridos',
    webSugeridosDescricao:
      'Atalhos para preencher a lista. Clicar só acrescenta o domínio ao campo acima — não salva nem liga a descoberta.',
    webSugeridosGrupoBrasil: 'Brasil',
    webSugeridosGrupoInternacional: 'Internacional',
    webSugeridoAdicionarAria: 'Adicionar {dominio} à lista',
    webSugeridoJaAdicionado: 'já na lista',
    webVetarLembrete:
      'Adicionar um domínio = vetá-lo. Confira o robots.txt e os termos de uso do site antes.',
    // #273: probe de saúde — cola uma URL de receita e checa (a) JSON-LD schema.org/Recipe e (b) o
    // robots.txt da origem, ANTES de vetar. Veredito por cópia + estado (sem cor isolada — a11y AA).
    webProbeUrlLabel: 'Checar uma receita de exemplo',
    webProbePlaceholder: 'https://site.com/receita-de-bolo',
    webProbeChecar: 'Checar',
    webProbeChecando: 'Checando…',
    webProbeJsonLdSim: 'Tem receita em JSON-LD (schema.org/Recipe).',
    webProbeJsonLdIdiomaNaoSuportado: 'Tem receita em JSON-LD, mas em idioma fora de PT/EN.',
    webProbeJsonLdNao: 'Sem receita em JSON-LD utilizável.',
    webProbeRobotsPermite: 'O robots.txt permite o RefogandoBot nesse caminho.',
    webProbeRobotsBloqueia: 'O robots.txt bloqueia o RefogandoBot nesse caminho.',
    webProbeImportavel: 'Pronto para importar depois de vetar o domínio.',
    webProbeNaoImportavel: 'Ainda não dá para importar dessa página.',
    webProbeNaoCarregou: 'Não foi possível carregar a página. Confira a URL.',
    webProbeErro: 'Não foi possível checar agora. Tente de novo.',
    webProbeUrlInvalida: 'URL inválida. Use http(s) de um site público.',
    // #237: aviso de catálogo AI-assistido (SEO #187) — liga/desliga + texto editável. CORTESIA
    // editorial: aparece só em receitas de catálogo quando ligado; NUNCA substitui os selos obrigatórios.
    catalogoAvisoTitulo: 'Aviso do catálogo (IA-assistido)',
    catalogoAvisoDescricao:
      'Mostre um aviso opcional nas receitas do catálogo informando que elas podem ser produzidas em colaboração entre a curadoria e a IA. Não substitui os selos obrigatórios de geração por IA.',
    catalogoAvisoHabilitadoLabel: 'Aviso do catálogo ligado',
    catalogoAvisoTextoLabel: 'Texto do aviso',
    catalogoAvisoTextoAjuda: 'Frase exibida nas receitas do catálogo quando o aviso está ligado.',
    catalogoAvisoErroConfig: 'Configuração inválida. O texto do aviso não pode ficar vazio.',
    // #457: "Receita da semana" — slot editorial da home. O Curador busca por título (restrito ao
    // catálogo aprovado) e escolhe; sem escolha, a home cai no destaque automático por Popularidade.
    receitaSemanaTitulo: 'Receita da semana',
    receitaSemanaDescricao:
      'Escolha uma receita do catálogo para destacar na home nesta semana. Sem escolha, a home mostra automaticamente a receita mais popular do catálogo.',
    receitaSemanaAtualLabel: 'Escolha atual',
    receitaSemanaAtualVazio: 'Nenhuma — a home está usando o destaque automático por popularidade.',
    receitaSemanaLimpar: 'Remover escolha',
    receitaSemanaLimpando: 'Removendo…',
    receitaSemanaBuscaLabel: 'Buscar receita do catálogo',
    receitaSemanaBuscaPlaceholder: 'Título da receita',
    receitaSemanaBuscaCarregando: 'Buscando…',
    receitaSemanaBuscaVazio: 'Nenhuma receita do catálogo encontrada com esse título.',
    receitaSemanaBuscaContagem: '{n} resultado(s)',
    receitaSemanaBuscaResultados: 'Resultados da busca',
    receitaSemanaSelecionada: 'Selecionada',
    receitaSemanaTrocar: 'Trocar',
    receitaSemanaSalvo: 'Receita da semana atualizada.',
    receitaSemanaErroReceita: 'Essa receita não é (ou deixou de ser) do catálogo aprovado.',
    // Backfill dos embeddings da busca semântica (#119) — recompute em lote, retomável.
    backfillTitulo: 'Embeddings da busca semântica',
    backfillDescricao:
      'Recomputa os vetores de busca das receitas que ainda não têm (criadas antes do recurso). Rode até "faltam: 0".',
    backfillBtn: 'Recomputar embeddings',
    backfillRodando: 'Recomputando…',
    backfillResultado: 'Recomputados: {recomputados} · faltam: {restantes}.',
    backfillResultadoParcial:
      'Recomputados: {recomputados} · faltam: {restantes}. O serviço de embedding parou (sem chave ou limite). Rode de novo mais tarde.',
    backfillErro: 'Não foi possível recomputar. Tente de novo.',
    // Re-tradução de defasadas (#499, ADR-0031) — lote retomável, mesma UX do backfill de embedding.
    retranslateTitulo: 'Re-tradução de defasadas',
    retranslateDescricao:
      'Re-traduz traduções derivadas cujo original mudou ou cujo tradutor melhorou — só as que ninguém editou à mão desde a última tradução automática. Rode até "faltam: 0".',
    retranslateBtn: 'Re-traduzir defasadas',
    retranslateRodando: 'Re-traduzindo…',
    retranslateResultado: 'Re-traduzidas: {retraduzidas} · puladas: {puladas} · faltam: {restantes}.',
    retranslateErro: 'Não foi possível re-traduzir. Tente de novo.',
    // Atendimento ao autor externo (titular B, sem conta) — #396/GAP-4. Remove o NOME da fonte em lote
    // por nome/URL, sem exigir que a receita seja do operador. Mantém a URL; irreversível pro nome.
    takedownTitulo: 'Remover atribuição (pedido do autor)',
    takedownDescricao:
      'Atende o autor de um site externo que pediu para tirar o nome dele. Remove o nome da fonte de TODAS as receitas importadas (inclusive privadas de usuários) que casem o nome ou a URL. A URL de origem é mantida (a atribuição passa a mostrar só o site). Rode a prévia antes de remover.',
    takedownNomeLabel: 'Nome exibido da fonte',
    takedownNomePlaceholder: 'Ex.: Cozinha da Vovó',
    takedownUrlLabel: 'URL de origem',
    takedownUrlPlaceholder: 'https://site.com/receita',
    takedownCaseIdLabel: 'ID do ticket DSAR (opcional)',
    takedownCaseIdPlaceholder: 'uuid do ticket, se houver',
    takedownPrevia: 'Prévia',
    takedownPreviaRodando: 'Buscando…',
    takedownRemover: 'Remover nome',
    takedownRemovendo: 'Removendo…',
    takedownPreviaResultado: 'Casaram: {casaram} · com nome a remover: {removiveis}.',
    takedownNomesRemovidos: 'Nomes que serão removidos',
    takedownRemovido: 'Nome removido de {removiveis} receita(s). URL preservada.',
    takedownNada: 'Nenhuma receita com nome humano a remover casou o critério.',
    takedownCriterioObrigatorio: 'Informe ao menos o nome OU a URL da fonte.',
    takedownCaseIdInvalido: 'ID de ticket inválido (precisa ser um uuid).',
    takedownErro: 'Não foi possível concluir. Tente de novo.',
    // Escalada além do nome (titular B) — #397/GAP-3. Desvincular a URL inteira ou apagar a importada.
    // O critério de quando usar está no parecer interno de 2026-10-22 (§2, item 2); o mecanismo não decide sozinho.
    escalonarTitulo: 'Escalar além do nome (desvincular URL / apagar importada)',
    escalonarAviso:
      'Quando escalar (parecer interno de 2026-10-22, §2): desvincule a URL se ela identifica a pessoa ou se a pessoa se opõe ao tratamento como um todo; apague a importada se quem pede é o dono do site ou dos direitos (o domínio também entra na denylist, no código). Nos demais casos, remova só o nome. Reaproveita o nome/URL preenchidos acima.',
    escalonarAcaoLabel: 'Ação',
    escalonarAcaoUnlink: 'Desvincular URL (zera URL e nome)',
    escalonarAcaoDelete: 'Apagar receita importada (irreversível)',
    escalonarPrevia: 'Prévia do escalonamento',
    escalonarPreviaRodando: 'Buscando…',
    escalonarPreviaResultado: '{casaram} receita(s) importada(s) casaram o critério.',
    escalonarUrlsAfetadas: 'URLs que serão removidas',
    escalonarNomesAfetados: 'Nomes que serão removidos',
    // Aviso lido ANTES de confirmar a ação destrutiva: a seleção é OR (união), não AND (interseção),
    // e o efeito é irreversível. Preencher nome E url arrasta a UNIÃO das duas buscas.
    escalonarUniaoAviso:
      'Atenção: a seleção é por nome OU URL (união) — preencher os dois casa TODAS as receitas com aquele nome MAIS todas com aquela URL, não a interseção. Confira o escopo acima; a ação é IRREVERSÍVEL.',
    escalonarConfirmUnlink: 'Confirmar: desvincular URL',
    escalonarConfirmDelete: 'Confirmar: apagar importada',
    escalonarAplicando: 'Aplicando…',
    escalonarUnlinkOk: 'URL e nome desvinculados de {n} receita(s).',
    escalonarDeleteOk: '{n} receita(s) importada(s) apagada(s).',
    escalonarNada: 'Nenhuma receita importada casou o critério.',
    escalonarErro: 'Não foi possível concluir a escalada. Tente de novo.',
    // Painel de SLA dos tickets de takedown/DSAR ABERTOS (#412/GAP-7). Só leitura; a rota filtra os
    // resolvidos (fulfilled/rejected). Ordenado por urgência: nível de alerta mais alto no topo.
    slaTitulo: 'SLA dos pedidos de takedown (abertos)',
    slaDescricao:
      'Tickets de takedown/DSAR com o prazo de 15 dias AINDA correndo (os resolvidos saem da lista). Os mais urgentes — nível de alerta mais alto — aparecem no topo. Só acompanhamento; o atendimento e o escalonamento ficam nas seções acima.',
    slaVazio: 'Nenhum pedido de takedown em aberto.',
    slaTipoLabel: 'Tipo do pedido',
    slaFonteLabel: 'Fonte',
    slaUrlLabel: 'URL de origem',
    slaMensagemLabel: 'Pedido',
    slaRecebidoLabel: 'Recebido em',
    slaMarcarAtendido: 'Marcar como atendido',
    slaRecusar: 'Recusar',
    slaMotivoLabel: 'Motivo da recusa',
    slaConfirmarRecusa: 'Confirmar recusa',
    slaCancelar: 'Cancelar',
    slaEncerrarErro: 'Não foi possível encerrar o pedido. Tente de novo.',
    slaSemFonte: '(sem nome nem URL)',
    slaIdadeDias: 'Há {dias} dia(s)',
    slaTipoNameRemoval: 'Remoção de nome',
    slaTipoFullRemoval: 'Remoção total',
    slaTipoOther: 'Outro',
    slaNivelNone: 'No prazo',
    slaNivelYellow: 'Prazo se aproximando',
    slaNivelRed: 'Escalonar ao controlador',
    slaNivelOverdue: 'Prazo vencido',
    // Painel de custo de IA (#465) — agrega os ledgers de texto (#463) e imagem (#224).
    custoTitulo: 'Custo de IA',
    custoDescricao:
      'Quanto a geração por IA custou nos últimos {dias} dias — texto (receitas) e imagem. Só o que foi realmente medido entra nas somas; gerações sem telemetria de custo ficam de fora. Só visibilidade de margem e uso; nada aqui muda o app.',
    custoJanela: 'Últimos {dias} dias',
    custoTotalTexto: 'Texto',
    custoTotalImagem: 'Imagem',
    custoTotalGeral: 'Total',
    custoDiaTitulo: 'Custo por dia',
    custoDiaData: 'Dia',
    custoDiaVazio: 'Sem custo medido na janela.',
    custoUsuariosTitulo: 'Maiores gastos por usuário',
    custoUsuarioCol: 'Usuário',
    custoUsuariosVazio: 'Nenhum usuário com custo medido na janela.',
    custoDesfechoTitulo: 'Custo do texto por desfecho',
    custoDesfechoDescricao:
      'Do gasto com geração de texto que produziu Receita, quanto virou Receita que alguém salvou ou avaliou. Salvos e avaliados se sobrepõem (uma Receita pode ter os dois).',
    custoDesfechoTotal: 'Gerado (com Receita)',
    custoDesfechoSalvos: 'Salvos',
    custoDesfechoAvaliados: 'Avaliados',
    custoContagem: '{n} geração(ões)',
    erroPapelInvalido: 'Papel inválido.',
    erroNaoAplicado: 'Não foi possível aplicar o papel.',
    erroGenerico: 'Algo deu errado. Tente de novo.',
  },
  moderacao: {
    titulo: 'Fila de moderação',
    receita: 'Receita',
    origem: 'Origem',
    tipoResultado: 'Tipo de resultado',
    motivoReport: 'Motivo do report',
    status: 'Status',
    statusPendente: 'Pendente',
    // Rótulos de VALOR de `origin` (6 valores de ORIGENS) — NÃO vazar token cru.
    origemCatalog: 'Catálogo',
    origemAiChat: 'Conversa com IA',
    origemAiStructured: 'Escolha de ingredientes',
    origemAiFreeText: 'Descrição do prato',
    origemUserEdited: 'Editada por pessoa',
    origemWebImported: 'Importada da web',
    // Rótulos de VALOR de `resultKind` (3 valores de RESULT_KINDS).
    tipoSucesso: 'Sucesso',
    tipoDegradado: 'Degradado',
    tipoPlayful: 'Bem-humorado',
    manter: 'Manter no pool',
    remover: 'Remover do pool',
    motivoRemocao: 'Detalhes do motivo (não aparecem na notificação; o dono pode vê-los na exportação dos dados dele)',
    // #609: categoria do motivo, da lista fechada (`categoriaModeracaoLabel`); o dono a vê na notificação. O texto
    // livre (`motivoRemocao`) segue obrigatório: fora da notificação, mas sai na exportação dos dados do dono.
    categoriaRemocao: 'Motivo mostrado ao dono',
    categoriaPlaceholder: 'Escolha um motivo',
    categoriaAjuda:
      'O dono vê este motivo na notificação, com um link para pedir nova análise. Os detalhes abaixo não aparecem na notificação, mas o dono pode vê-los na exportação dos dados dele: não escreva ali dados de outras pessoas (por exemplo, quem denunciou).',
    erroCategoria: 'Escolha o motivo mostrado ao dono.',
    motivoPlaceholder: 'Explique por que esta receita sai do pool',
    confirmarRemocao: 'Confirmar remoção',
    cancelar: 'Cancelar',
    removendo: 'Removendo…',
    // "Remover só a imagem" (#133): esconde a foto do público SEM tirar a Receita do pool.
    removerImagem: 'Remover só a imagem',
    removendoImagem: 'Removendo imagem…',
    filaVazia: 'Nenhum report pendente.',
    erroMotivo: 'Informe o motivo da remoção.',
    erroSemImagem: 'Esta receita não tem imagem para remover.',
    erroJaResolvido: 'Este report já foi resolvido.',
    erroGenerico: 'Não foi possível processar o report. Tente de novo.',
    // #226 (ADR-0022 dec.3 / 1º gancho do ADR-0007): o Curador bloqueia/desbloqueia a geração-de-
    // imagem-por-IA do AUTOR da receita reportada (abuso confirmado). Só aparece quando há dono
    // (Catálogo → sem ação). O motivo é OBRIGATÓRIO ao bloquear (espelha o remove-do-pool).
    bloquearGeracao: 'Bloquear geração de imagem do autor',
    confirmarBloqueio: 'Confirmar bloqueio',
    desbloquearGeracao: 'Desbloquear geração de imagem do autor',
    bloqueandoGeracao: 'Bloqueando…',
    desbloqueandoGeracao: 'Desbloqueando…',
    motivoBloqueioGeracao: 'Motivo do bloqueio',
    motivoBloqueioPlaceholder: 'Explique por que o autor perde a geração de imagem por IA',
    erroUsuarioNaoEncontrado: 'Não foi possível encontrar o autor desta receita.',
    // #366: card de report de uma AVALIAÇÃO. O Curador remove a avaliação INTEIRA (nota+comentário+
    // foto) — remoção LÓGICA — ou MANTÉM (keep, único descarte). O dono NÃO tem ação aqui.
    avaliacaoDe: 'Autor da avaliação',
    avaliacaoNota: 'Nota',
    avaliacaoComentario: 'Comentário',
    avaliacaoSemComentario: 'Sem comentário',
    // #365: a FOTO reportada, mostrada ao Curador (rota gated) pra julgar com visibilidade.
    avaliacaoFoto: 'Foto',
    avaliacaoFotoAlt: 'Foto da avaliação',
    removerAvaliacao: 'Remover avaliação',
    removendoAvaliacao: 'Removendo avaliação…',
    erroSemAvaliacao: 'Este report não é de uma avaliação.',
  },
  // #227 (ADR-0022 dec.3): fila PROATIVA e NÃO-BLOQUEANTE do Curador — gerações por IA COM refino.
  // Só a foto de receita publicada (#599). A imagem segue pública (default-open, ADR-0020); o Curador só
  // monitora e pode REMOVER (moderar, esconde do público) OU DISPENSAR (julgou ok, mantém pública). Espelha a
  // fila de moderação.
  revisaoImagens: {
    titulo: 'Imagens para revisar',
    descricao:
      'Gerações por IA com refino do autor que viraram a foto de uma receita publicada. A imagem continua visível ao público — esta fila é só para monitorar. Remova (esconde do público) ou dispense (mantém visível).',
    receita: 'Receita',
    autor: 'Autor',
    semReceita: 'Sem receita vinculada',
    refinada: 'Gerada com refino',
    abrirReceita: 'Abrir receita',
    remover: 'Remover',
    removendo: 'Removendo…',
    confirmarRemocao: 'Confirmar remoção',
    motivoRemocao: 'Detalhes do motivo (não aparecem na notificação; o dono pode vê-los na exportação dos dados dele)',
    // #609: categoria do motivo, da lista fechada (`categoriaModeracaoLabel`); o dono a vê na notificação. O texto
    // livre (`motivoRemocao`) segue obrigatório: fora da notificação, mas sai na exportação dos dados do dono.
    categoriaRemocao: 'Motivo mostrado ao dono',
    categoriaPlaceholder: 'Escolha um motivo',
    categoriaAjuda:
      'O dono vê este motivo na notificação, com um link para pedir nova análise. Os detalhes abaixo não aparecem na notificação, mas o dono pode vê-los na exportação dos dados dele: não escreva ali dados de outras pessoas (por exemplo, quem denunciou).',
    erroCategoria: 'Escolha o motivo mostrado ao dono.',
    motivoPlaceholder: 'Explique por que esta imagem sai do público',
    dispensar: 'Dispensar',
    dispensando: 'Dispensando…',
    cancelar: 'Cancelar',
    filaVazia: 'Nenhuma imagem para revisar.',
    erroMotivo: 'Informe o motivo da remoção.',
    erroNaoEncontrada: 'Esta imagem não está mais na fila.',
    erroGenerico: 'Não foi possível processar a imagem. Tente de novo.',
  },
  // #320 (ADR-0025 Decisão 5): fila REATIVA do Curador para as cozinhas SUGERIDAS pelo fluxo "Outra"
  // (#319). É o único lugar do Curador que mostra o slug CRU sugerido. O Curador aprova (vira faceta,
  // batizando os rótulos e podendo corrigir o slug canônico), mescla numa cozinha ativa, ou rejeita.
  filaCozinhas: {
    titulo: 'Cozinhas sugeridas',
    descricao:
      'Cozinhas propostas por usuários (opção "Outra"). Aprove para virar uma faceta, mescle numa existente, ou rejeite.',
    cozinha: 'Cozinha sugerida',
    receitas: 'Receitas',
    rotuloPtBr: 'Rótulo (português)',
    rotuloEnUs: 'Rótulo (inglês)',
    slugCanonico: 'Corrigir o slug (opcional)',
    slugCanonicoPlaceholder: 'ex.: georgiana',
    alvoMesclar: 'Mesclar na cozinha (slug)',
    alvoPlaceholder: 'ex.: italiana',
    aprovar: 'Aprovar',
    confirmarAprovacao: 'Confirmar aprovação',
    aprovando: 'Aprovando…',
    mesclar: 'Mesclar',
    confirmarMesclagem: 'Confirmar mesclagem',
    mesclando: 'Mesclando…',
    rejeitar: 'Rejeitar',
    rejeitando: 'Rejeitando…',
    cancelar: 'Cancelar',
    filaVazia: 'Nenhuma cozinha sugerida.',
    erroRotulos: 'Informe os dois rótulos (português e inglês).',
    erroSlugInvalido: 'Slug inválido. Use apenas letras minúsculas, números e hífens.',
    erroSlugEmUso: 'Já existe uma cozinha com esse slug.',
    erroAlvoInvalido: 'Escolha uma cozinha ativa existente para mesclar.',
    erroJaResolvido: 'Esta sugestão já foi resolvida.',
    erroNaoEncontrado: 'Esta sugestão não existe mais.',
    erroGenerico: 'Não foi possível processar a sugestão. Tente de novo.',
  },
  traducoesStale: {
    titulo: 'Traduções desatualizadas',
    receita: 'Receita',
    idioma: 'Idioma',
    origem: 'Origem',
    provAutomaticaNaoRevisada: 'Automática (não revisada)',
    provAutomaticaRevisada: 'Automática (revisada)',
    provEscritaPorPessoa: 'Escrita por pessoa',
    marcarRevisada: 'Marcar como revisada',
    marcando: 'Marcando…',
    listaVazia: 'Nenhuma tradução desatualizada.',
    erroGenerico: 'Não foi possível marcar como revisada. Tente de novo.',
    // #498 (ADR-0031 companheiro iii): edição do nome de ingrediente traduzido.
    editarNomes: 'Editar nomes de ingrediente',
    fecharNomes: 'Fechar',
    carregandoIngredientes: 'Carregando ingredientes…',
    erroCarregarIngredientes: 'Não foi possível carregar os ingredientes.',
    semIngredientesNomeados: 'Nenhum ingrediente com nome nesta receita.',
    nomeIngredienteLabel: 'Nome do ingrediente',
    salvarNomes: 'Salvar',
    salvando: 'Salvando…',
    nomesSalvos: 'Nomes salvos.',
    erroSalvarNomes: 'Não foi possível salvar os nomes. Tente de novo.',
  },
  // Lista do Curador — defasadas-E-divergentes (#500, ADR-0031 dec.6): a fonte mudou e o
  // conteúdo já diverge da última MT (editado à mão) ou é legado sem prova de intocabilidade.
  // Reusa os rótulos de proveniência/editor de nomes de `traducoesStale` (mesma ação de correção).
  traducoesDivergentes: {
    titulo: 'Traduções para re-revisão',
    descricao:
      'A fonte mudou e o conteúdo já diverge da última tradução automática — corrija à mão.',
    receita: 'Receita',
    idioma: 'Idioma',
    origem: 'Origem',
    listaVazia: 'Nenhuma tradução para re-revisão.',
    motivo: 'Motivo',
    motivoDivergente: 'Conteúdo editado à mão',
    motivoFalhaTraducao: 'A tradução automática falhou repetidamente',
  },
  curadoria: {
    titulo: 'Curadoria de catálogo',
    ingredientesTitulo: 'Ingredientes recorrentes',
    aparicoes: 'Aparições',
    promover: 'Promover a canônico',
    promovendo: 'Promovendo…',
    promocaoVazia: 'Nenhum ingrediente recorrente para promover.',
    erroSlugEmUso: 'Este ingrediente já existe.',
    erroGenerico: 'Não foi possível promover. Tente de novo.',
    // #266: gatilho do drawer lateral + label do X (ADR-0021).
    criarReceitaBotao: 'Nova receita de catálogo',
    criarReceitaFechar: 'Fechar',
    criarReceitaTitulo: 'Criar receita do catálogo',
    criarReceitaDescricao: 'Cadastre uma receita completa para a coleção editorial.',
    criarReceitaTituloCampo: 'Título',
    criarReceitaObrigatorio: '(obrigatório)',
    criarReceitaTituloPlaceholder: 'Ex.: Feijoada',
    criarReceitaIdiomaOriginal: 'Idioma original',
    criarReceitaDescricaoCampo: 'Descrição',
    criarReceitaIngredientes: 'Ingredientes',
    criarReceitaIngrediente: 'Ingrediente',
    criarReceitaIngredientePlaceholder: 'Ex.: feijão preto',
    criarReceitaQuantidade: 'Quantidade',
    criarReceitaQuantidadePlaceholder: 'Ex.: 500',
    criarReceitaUnidade: 'Unidade',
    criarReceitaUnidadeNenhuma: 'Sem unidade',
    criarReceitaAdicionarIngrediente: 'Adicionar ingrediente',
    criarReceitaRemoverIngrediente: 'Remover',
    criarReceitaCozinha: 'Cozinha',
    criarReceitaCozinhaNenhuma: 'Nenhuma',
    criarReceitaCategoria: 'Categoria',
    criarReceitaCategoriaNenhuma: 'Nenhuma',
    criarReceitaRestricoes: 'Restrições',
    criarReceitaPorcoes: 'Porções',
    criarReceitaDificuldade: 'Dificuldade (1 a 5)',
    criarReceitaPassos: 'Modo de preparo',
    criarReceitaPasso: 'Passo',
    criarReceitaAdicionarPasso: 'Adicionar passo',
    criarReceitaRemoverPasso: 'Remover',
    criarReceitaNotas: 'Notas',
    criarReceitaEnviar: 'Criar receita',
    criarReceitaEnviando: 'Criando…',
    criarReceitaSucesso: 'Receita criada no catálogo.',
    criarReceitaErroTitulo: 'Informe o título da receita.',
    criarReceitaErroDados: 'Verifique os campos: algum valor está inválido.',
    criarReceitaErroConexao: 'Não foi possível conectar. Tente de novo.',
    criarReceitaErroGenerico: 'Não foi possível criar a receita. Tente de novo.',
    // #238/ADR-0026: fila de curadoria de RECEITAS de catálogo (rascunhos pendentes da IA).
    filaTitulo: 'Receitas pendentes de curadoria',
    filaVazia: 'Nenhuma receita pendente.',
    filaAprovar: 'Aprovar',
    filaAprovando: 'Aprovando…',
    filaRejeitar: 'Rejeitar',
    filaRejeitando: 'Rejeitando…',
    filaRejeitarNota: 'Motivo da rejeição (opcional)',
    filaRejeitarConfirmar: 'Confirmar rejeição',
    filaRejeitarCancelar: 'Cancelar',
    filaErro: 'Não foi possível concluir. Tente de novo.',
    filaCozinha: 'Cozinha',
    filaCategoria: 'Categoria',
    filaPorcoes: 'Porções',
    filaDificuldade: 'Dificuldade',
    filaRejeitadasTitulo: 'Rejeitadas',
    filaRejeitadasVazia: 'Nenhuma rejeitada.',
    filaRestaurar: 'Restaurar à fila',
    filaRestaurando: 'Restaurando…',
    filaVer: 'Ver receita',
    filaOcultar: 'Ocultar',
    filaIngredientes: 'Ingredientes',
    filaPreparo: 'Modo de preparo',
    filtroTodasCozinhas: 'Todas as cozinhas',
    filtroTodasCategorias: 'Todas as categorias',
    filtroBusca: 'Buscar por título…',
    filaVerMais: 'Ver mais',
    filaSemFiltro: 'Nenhuma receita pendente com esse filtro.',
    filaContagem: 'pendentes',
    // #238 (emenda): editar antes de aprovar + imagem do catálogo.
    filaEditar: 'Editar',
    filaEditarSalvar: 'Salvar',
    filaEditarTitulo: 'Editar rascunho',
    filaEditarDescricao: 'Ajuste o conteúdo antes de aprovar. As mudanças não vão ao ar até você aprovar.',
    filaImagem: 'Imagem',
    filaImagemOcultar: 'Ocultar imagem',
    filaImagemGerar: 'Gerar imagem',
    filaImagemGerarOutra: 'Gerar outra',
    filaImagemSubir: 'Subir foto',
    filaImagemRemover: 'Remover foto',
    filaImagemSemFoto: 'Sem foto',
    filaImagemUsarEsta: 'Usar esta',
    filaImagemFaceAtual: 'Foto atual',
    filaImagemApagar: 'Apagar imagem',
    filaImagemErro: 'Não foi possível atualizar a imagem. Tente de novo.',
    filaImagemTipoInvalido: 'Formato inválido (use JPG, PNG ou WebP).',
    filaImagemGrande: 'Imagem muito grande (máx. 2 MB).',
  },
  // Política de Privacidade (#398 / parte de #276) — PUBLICADA (indexável, linkada no rodapé + sitemap).
  // Chaves FLAT dentro da seção (o tipo `Messages` deriva só 2 níveis): folhas string ou
  // `readonly string[]` (listas/tabelas por índice). Os contatos reais estão escritos DIRETO nestas
  // strings (esta seção é o único lugar pra editar o canal de privacidade).
  // Revisada no parecer interno de 2026-10-22 (`docs/legal/parecer-interno-2026-10-22.md`), que fechou o #276.
  // Mudou dado coletado, finalidade, fornecedor, prazo ou log? O MESMO PR atualiza esta seção (nova linha em
  // `s10Historico` + rodapé) e `docs/legal/registro-de-operacoes.md` (CLAUDE.md, "Privacidade").
  privacidade: {
    metaTitulo: 'Política de Privacidade',
    titulo: 'Política de Privacidade',

    parteATitulo: 'Parte (a) — Política de Privacidade',
    resumoTitulo: 'Resumo em 30 segundos',
    resumoItens: [
      'O Refogando é um app de receitas com IA.',
      'Coletamos o mínimo: o necessário para você ter uma conta e usar o app e, quando você importa uma receita de um site externo, o nome do autor/site e o link de origem, só para dar o crédito.',
      'Não vendemos seus dados nem usamos publicidade. Compartilhamos só com prestadores que fazem o app funcionar (hospedagem, banco, IA, e-mail), em sua maioria empresas dos Estados Unidos.',
      'Você tem direitos (acesso, correção, exclusão etc. — Art. 18 da LGPD). Você baixa seus dados e exclui sua conta em Editar perfil → Seus dados; para o resto, escreva para privacidade@refogando.com. Respondemos em até 15 dias.',
      'Este texto pode mudar: cada versão fica registrada na seção "Alterações desta política" e, se a mudança alterar algo que você autorizou com consentimento, avisamos com destaque.',
    ],

    s1Titulo: '1. Quem somos (identificação do controlador) — Art. 9º, III',
    s1Corpo: [
      'O controlador dos dados é Fernando Lisboa, pessoa física responsável pelo aplicativo Refogando (https://www.refogando.com).',
      'Como o Refogando é operado por pessoa física, não há razão social nem CNPJ associados; o contato oficial é o e-mail de privacidade indicado abaixo.',
    ],

    s2Titulo: '2. Contato do controlador — Art. 9º, IV; Art. 41',
    s2Itens: [
      'Canal de privacidade e exercício de direitos: privacidade@refogando.com, atendido pelo próprio controlador.',
      'O Refogando é agente de tratamento de pequeno porte e, como permite a Resolução CD/ANPD nº 2/2022 (art. 11), não indicou encarregado (DPO); este canal cumpre essa função.',
      'Prazo de resposta: respondemos a pedidos dos titulares em até 15 dias corridos (LGPD, Art. 19, II).',
    ],

    s3Titulo: '3. Para que usamos seus dados (finalidade específica) — Art. 9º, I; Art. 6º, I',
    s3Intro:
      'Tratamos dados pessoais apenas para finalidades específicas e informadas. Cada atividade segue o padrão Dados / Finalidade / Base legal / Retenção.',
    s3Nota:
      'A exportação (Editar perfil → Seus dados) traz o que os itens 3.1 a 3.6 descrevem ligado à sua conta, menos as credenciais (o hash da senha e os tokens do login com o Google, que não saem por segurança) e a lista de quem segue você (vai só a contagem, porque seguir é escolha de outra pessoa). A Descoberta na web está detalhada na Parte (b).',

    rotuloDados: 'Dados',
    rotuloFinalidade: 'Finalidade',
    rotuloBaseLegal: 'Base legal',
    rotuloRetencao: 'Retenção',

    s31Titulo: '3.1. Conta de usuário e autenticação',
    s31Valores: [
      'e-mail, nome/identificador de exibição (handle), senha (guardada só como hash), foto de perfil, biografia, links, idioma preferido e nível de habilidade padrão; e se você quer o seu nome nas cópias que outras pessoas publicam das suas receitas. Se você entra com o Google, recebemos do Google o seu nome, e-mail e foto, e guardamos os tokens desse login.',
      'criar e manter sua conta, autenticar o acesso e permitir o uso do app. O seu nome, o @, a foto, a bio e os links ficam numa página pública (/u/seu-@), que qualquer pessoa vê, mesmo sem conta, e que buscadores podem indexar; ali aparecem também quem você segue e quem segue você. O seu nome e o @ aparecem ainda nas receitas que você publica, nas avaliações que escreve, na busca de cozinheiros e nas notificações que outras pessoas recebem quando você as segue ou avalia uma receita delas. Quando alguém publica uma cópia de uma receita sua ("Criar minha versão" ou "Clonar"), a página dela mostra "Baseada na receita … de @você", com link para a sua, enquanto a sua estiver publicada (é o seu direito de autor de ter o nome indicado, Lei 9.610/98, art. 24, II); você pode desligar isso em Editar perfil ou retirar o seu nome de uma cópia na página dela. E-mail, restrições alimentares e conteúdo privado nunca aparecem.',
      'execução de contrato com o titular (os Termos de Uso) — Art. 7º, V da LGPD.',
      'enquanto a conta existir. Se você eliminar a conta, anonimizamos na hora os dados de identificação e apagamos a senha, o login do Google e todas as sessões. Um cadastro com e-mail e senha que não é confirmado é apagado depois de 48 horas; para barrar reenvios abusivos, guardamos por 90 dias só um código derivado do e-mail, que não permite recuperá-lo.',
    ],
    s32Titulo: '3.2. Conteúdo criado no app (receitas, coleções, avaliações, Cardápio, listas de compras e Despensa)',
    s32Valores: [
      'receitas que você cria, salva, avalia e organiza; as fotos que você envia (removemos no envio os metadados, como a localização); conteúdo textual que você escreve; o seu Cardápio (as refeições planejadas por dia, com as porções e as anotações livres que você escreve, como "jantar fora"); as suas listas de compras (nome da lista e itens, com quantidade, unidade, receita de origem e a marcação de comprado); e a sua Despensa (os nomes dos itens que você diz ter em casa e, se você a editar, a sua lista de básicos).',
      'entregar a funcionalidade do app (guardar e exibir seu conteúdo, montar coleções, feed e busca, planejar refeições, montar listas de compras e mostrar o que dá pra fazer com o que você tem em casa). Para a busca, o título, a descrição e os ingredientes de cada receita, inclusive das privadas, vão ao Google (Gemini), que devolve um vetor de busca; para traduzir, a receita vai à Anthropic.',
      'execução de contrato — Art. 7º, V.',
      'enquanto a conta existir ou até você apagar o conteúdo. Se você eliminar a conta, apagamos na hora tudo o que é só seu: receitas privadas, salvos, coleções, listas de compras, Cardápio, Despensa, quem você segue e quem segue você, e as notificações. As receitas que você publicou e as avaliações que escreveu ficam no Refogando sem o seu nome, porque outras pessoas salvaram, avaliaram ou planejaram com elas; as fotos das avaliações são apagadas 180 dias depois. Se quiser que uma receita pública suma, apague-a antes de eliminar a conta.',
    ],
    s33Titulo: '3.3. Criação com IA, imagens e tradução',
    s33Valores: [
      'o que você pede à IA: o texto livre, o formulário de criação (com as restrições marcadas no pedido) e a conversa; os pedidos e refinos de imagem e, quando você pede para editar uma foto, a própria foto; o pedido à Sugestão de cardápio (refeições, porções e uma nota livre opcional), enviado com o título e a classificação das receitas candidatas e não guardado por nós; os registros de uso (data e, quando houver, modelo, tokens e custo, sem o conteúdo); e os ingredientes escritos à mão que não estão no vocabulário: os que se repetem entram, sem o seu nome, numa lista para a curadoria ampliar o vocabulário; e as cozinhas novas que você escreve em "Outra", que entram, sem o seu nome, numa fila da curadoria e, se aprovadas, viram opção para todos.',
      'gerar receitas e imagens de pratos, escolher o cenário da foto, traduzir receitas entre português e inglês, extrair ingredientes de um texto, sugerir um cardápio com receitas existentes, revisar imagens geradas com um pedido de estilo ou editadas por IA quando viram a foto de uma receita publicada, ampliar o vocabulário de ingredientes e de cozinhas e controlar limites de uso e custo.',
      'execução de contrato — Art. 7º, V; e legítimo interesse para prevenção de abuso/controle de custo, para a revisão das imagens pela curadoria e para ampliar o vocabulário — Art. 7º, IX.',
      'os pedidos de texto e as conversas ficam enquanto a conta existir (você pode apagar a conversa de cada criação) e são apagados se você eliminar a conta; os pedidos de imagem não são guardados, só a imagem gerada. Uma sugestão de cardápio só é guardada como refeição planejada se você a aceitar. Os registros de uso são apagados depois de 24 meses (os de extração de ingredientes, depois de 30 dias); se você eliminar a conta antes, eles ficam até lá sem nada que identifique você.',
    ],
    s34Titulo: '3.4. Atribuição de receitas importadas da web ("Descoberta na web")',
    s34Corpo:
      'Detalhada na Parte (b). Em resumo: guardamos nome do autor/site e URL de origem, só para dar crédito. Base legal: legítimo interesse — Art. 7º, IX —, com o teste de balanceamento documentado (o fato de o próprio autor ter publicado o nome pesa a favor).',
    s35Titulo: '3.5. Restrições alimentares salvas',
    s35Valores: [
      'as Restrições alimentares que você salva no perfil (ex.: vegana, sem glúten, sem frutos do mar), escolhidas de uma lista fixa — sem texto livre. É dado pessoal sensível (Art. 5º, II da LGPD): pode revelar saúde ou convicção religiosa. Só você vê: não aparece no perfil público. Junto delas guardamos a data e a versão do texto com que você consentiu, como prova do consentimento (Art. 8º, §2º).',
      'uma só: pré-marcar os seus próprios pedidos — criação de receita, Sugestão de cardápio e busca —, sempre com aviso e mudáveis em cada pedido. Elas só vão ao provedor de IA (Anthropic, nos Estados Unidos) dentro de um pedido em que você as mantém marcadas.',
      'consentimento específico e destacado — Art. 11, I —, dado ao salvar (o texto fica junto do botão e informa que o app funciona no Brasil e a IA, nos Estados Unidos, Art. 33, VIII) e revogável a qualquer momento desmarcando todas e salvando.',
      'até você desmarcá-las ou excluir a conta (a data e a versão do consentimento saem junto); entram na exportação dos seus dados e são apagadas na exclusão da conta.',
    ],
    s36Titulo: '3.6. Segurança da conta e prevenção de abuso',
    s36Valores: [
      'o endereço IP e o navegador (user agent) de cada sessão de login; o IP nos limites de tentativas das rotas de conta (como login, cadastro e senha), apagado em até 2 horas após a última tentativa; nos limites do formulário de Seus direitos e do vetor da busca, um código calculado do IP (ou, na busca de quem está conectado, da conta) com uma chave secreta guardada fora do banco de dados (sem essa chave, não dá para recuperar o IP ou a conta a partir do código), apagado em até 2 horas; e, só na memória, o IP para limitar o ritmo do formulário de Seus direitos e da Descoberta; as denúncias que você faz sobre receitas ou avaliações; as decisões de moderação sobre o seu conteúdo ou a sua conta (por exemplo, uma imagem escondida do público ou o bloqueio da geração de imagens), com o motivo; e, se a equipe encerrar a sua conta (conta de alguém com menos de 16 anos ou violação grave dos Termos de Uso), um registro dessa decisão: o motivo, de uma lista fechada, a data, se as suas receitas públicas e avaliações foram removidas e se tentamos avisar você por e-mail.',
      'proteger a sua conta, impedir abuso e uso excessivo de recursos pagos e moderar o conteúdo público.',
      'legítimo interesse — Art. 7º, IX (com avaliação de legítimo interesse registrada); para o registro do encerramento da conta, exercício regular de direitos — Art. 7º, VI.',
      'a sessão vale 7 dias, renovados com o uso, e é apagada em até 1 dia depois de vencer, com o IP e o navegador; o IP dos limites de tentativas, em até 2 horas após a última tentativa; o código dos limites do formulário de Seus direitos e da busca, em até 2 horas; as denúncias ficam enquanto o conteúdo denunciado existir; as decisões de moderação, enquanto a conta ou o conteúdo existir (se você eliminar a conta, ficam sem nada que identifique você); o registro do encerramento da conta pela equipe, por 5 anos, para a nossa defesa num eventual processo, ligado só à conta já anonimizada e sem nenhum outro dado seu.',
    ],
    s37Titulo: '3.7. Registros técnicos',
    s37Valores: [
      'quando algo dá errado, registramos o formato da página (sem o endereço completo nem o que foi buscado), o método, o tipo de erro e um código técnico; se o erro aconteceu no seu navegador, também uma mensagem curta, de até 160 caracteres, em que e-mails, nomes de usuário, identificadores, endereços, tokens e números longos são mascarados. O navegador envia esse relato sem cookies; o IP de quem envia é usado só na memória, para limitar o número de relatos, e não é gravado. As linhas que nós escrevemos não trazem IP, cookies, identificador da sua conta nem o conteúdo das suas receitas. Num erro inesperado do servidor, a plataforma (Next.js) grava também a mensagem técnica e o rastro do erro, que em casos raros pode trazer um trecho do dado que estava sendo processado. A Vercel, que hospeda o app, registra por conta própria o IP, o navegador e o endereço de cada página pedida (que pode trazer o termo de uma busca).',
      'descobrir e corrigir erros e manter o app seguro.',
      'legítimo interesse — Art. 7º, IX.',
      'não vão para o nosso banco de dados: ficam nos registros da Vercel por até 30 dias e são apagados por ela.',
    ],
    s38Titulo: '3.8. Pedidos de titulares (formulário de Seus direitos)',
    s38Valores: [
      'o tipo de pedido, o link ou o nome que você informa, a sua mensagem, o idioma e, se você quiser, um e-mail para resposta; e um registro de auditoria de cada pedido (datas, tipo, o canal, o motivo de uma recusa e, quando algo é removido, só um código que comprova a remoção, nunca o dado em si).',
      'atender o seu pedido e comprovar que o atendemos.',
      'cumprimento de obrigação legal — Art. 7º, II (Arts. 18 e 19) — e, para o registro de auditoria e a guarda dos e-mails como prova, exercício regular de direitos — Art. 7º, VI.',
      'o pedido é apagado 12 meses depois de encerrado; o registro de auditoria, depois de 5 anos; os e-mails trocados pelo canal de privacidade ficam guardados por até 5 anos, como prova do atendimento.',
    ],
    s39Titulo: '3.9. Busca',
    s39Valores: [
      'o termo que você digita na busca, com ou sem conta.',
      'encontrar receitas: o termo é transformado num vetor de busca pelo Google (Gemini) e, se você está conectado e a Descoberta na web está ativa, enviado à Brave restrito aos sites aprovados. Para controlar o custo, reaproveitamos o vetor de um termo já buscado e limitamos quantos vetores novos cada IP ou conta pede em poucos minutos (item 3.6); acima do limite, a busca continua, só pelo texto.',
      'execução de contrato para quem tem conta; legítimo interesse — Art. 7º, IX — para visitantes e, para o vetor guardado e os limites, prevenção de abuso e controle de custo.',
      'não guardamos o termo (ver 3.7 sobre os registros da hospedagem). O vetor de cada termo fica guardado por até 24 horas, sem guardar o termo nem quem buscou: ele é identificado por um código calculado do termo com uma chave secreta, o mesmo para todos que buscam a mesma coisa, e a hora em que foi guardado fica arredondada para a hora cheia. Como o vetor é derivado do termo, nós o tratamos como dado pessoal.',
    ],

    s4Titulo: '4. Como e por quanto tempo tratamos (forma e duração) — Art. 9º, II',
    s4Itens: [
      'Como: os dados são tratados por meios eletrônicos, em servidores de prestadores de serviço contratados (item 5). Aplicamos medidas de segurança compatíveis (Art. 46): acesso só com autenticação, senhas guardadas como hash, conexões sempre cifradas (HTTPS), remoção dos metadados das fotos enviadas e cada conteúdo privado aparece só para o dono, com uma exceção: os ingredientes fora do vocabulário que se repetem e as cozinhas novas que você escreve em "Outra" chegam à curadoria sem o seu nome (item 3.3). Quando a foto de uma receita publicada é uma imagem gerada com um pedido de estilo seu ou editada por IA, ela entra numa fila de revisão da curadoria, que vê a imagem, o título da receita, o seu nome e o seu @; as outras imagens da galeria e as de receitas privadas ficam fora da fila. As imagens ficam em endereços públicos que não são listados nem fáceis de adivinhar.',
      'Por quanto tempo: mantemos cada dado apenas pelo tempo necessário à finalidade que o justifica ou por obrigação legal. Ao encerrar a finalidade, eliminamos ou anonimizamos os dados (Arts. 15, 16 e 12). Os prazos de cada tratamento estão no item 3. Fazemos uma cópia de segurança do banco por semana e guardamos as três mais recentes: o que é apagado ou anonimizado sai delas em até 4 semanas. Cópias temporárias do banco usadas para testar mudanças são apagadas quando o teste termina.',
    ],

    s5Titulo: '5. Com quem compartilhamos (uso compartilhado) — Art. 9º, V',
    s5Intro:
      'Não vendemos dados pessoais. Compartilhamos dados só com os prestadores abaixo, estritamente para operar o app. Quase todos são operadores (tratam dados em nosso nome, sob contrato); no login com o Google, o Google é um provedor independente da sua conta Google (item 6):',
    s5Cabecalho: ['Prestador', 'Para quê', 'Categoria'],
    s5Prestadores: [
      'Vercel',
      'Neon',
      'Google (Gemini)',
      'Anthropic (Claude)',
      'Brave Search',
      'Resend',
      'Proton',
      'Google (login)',
    ],
    s5ParaQue: [
      'Hospedagem do aplicativo e armazenamento das imagens (em São Paulo), registros técnicos',
      'Banco de dados (em São Paulo)',
      'Geração e edição de imagens (inclusive a foto que você manda editar) e vetores de busca',
      'Geração de receitas e conversa, extração de ingredientes, Sugestão de cardápio, tradução e escolha do cenário da foto',
      'Busca de links externos na "Descoberta na web"',
      'Envio de e-mails transacionais (confirmação de cadastro, redefinição de senha, aviso de encerramento da conta, alertas de privacidade)',
      'Caixa de e-mail do canal de privacidade',
      '"Continuar com o Google" (opcional) e exibição da foto do Google no perfil',
    ],
    s5Categorias: [
      'Operador de infraestrutura',
      'Operador de infraestrutura',
      'Operador de IA',
      'Operador de IA',
      'Operador de busca',
      'Operador de infraestrutura',
      'Operador de infraestrutura',
      'Provedor de login',
    ],
    s5Nota:
      'Finalidade do compartilhamento: exclusivamente a operação técnica das funções acima; nenhum parceiro recebe dados para finalidade própria de marketing. Se você usa o login do Google, a sua foto do Google é carregada dos servidores do Google, que recebem o IP de quem vê a sua foto no Refogando (perfil, busca e lista de cozinheiros, listas de seguidores e notificações).',
    s5Transferencia:
      'Transferência internacional: as funções do app rodam na Vercel em São Paulo, onde ficam também o banco de dados (Neon) e as imagens; a Vercel e a Neon são empresas dos Estados Unidos, e o suporte e os registros técnicos delas (item 3.7) podem ser tratados lá. Anthropic, Google, Brave e Resend processam nos Estados Unidos, e a caixa de e-mail fica na Suíça (Proton). Usamos o Art. 33, IX da LGPD: a transferência é necessária para executar o serviço que você pede (Art. 7º, V) ou para atender pedidos de titulares (Art. 7º, II). Com o Google (Gemini), valem também as cláusulas-padrão contratuais da ANPD que o Google incorpora ao contrato (Art. 33, II, "b"). As restrições alimentares salvas só vão aos Estados Unidos, para a IA, com o seu consentimento específico (Art. 33, VIII). Nenhum prestador de IA pode usar o seu conteúdo para treinar modelos.',

    s6Titulo: '6. Responsabilidades dos agentes de tratamento — Art. 9º, VI; Arts. 37–39',
    s6Itens: [
      'Fernando Lisboa atua como controlador e é responsável pelas decisões sobre o tratamento.',
      'Os prestadores do item 5 atuam como operadores, tratando dados conforme nossas instruções e sob contrato; no login com o Google, o Google atua como provedor independente da sua conta Google.',
      'Mantemos registro das operações de tratamento (Art. 37) e adotamos medidas de segurança (Art. 46). Em caso de incidente de segurança com risco relevante, comunicamos a ANPD e os titulares (Art. 48).',
    ],

    s7Titulo: '7. Seus direitos (direitos do titular) — Art. 9º, VII; Art. 18',
    s7Intro:
      'Você, titular dos dados, tem os direitos garantidos pelo Art. 18 da LGPD, mediante requisição, entre eles:',
    s7Direitos: [
      'Confirmação da existência de tratamento;',
      'Acesso aos dados;',
      'Correção de dados incompletos, inexatos ou desatualizados;',
      'Anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desconformidade;',
      'Portabilidade a outro fornecedor, mediante requisição;',
      'Eliminação dos dados tratados com consentimento (ressalvadas as hipóteses do Art. 16);',
      'Informação sobre entidades com as quais compartilhamos dados;',
      'Informação sobre a possibilidade de não fornecer consentimento e as consequências;',
      'Revogação do consentimento;',
      'Quando o tratamento se basear em legítimo interesse, o direito de opor-se e de solicitar informações (Art. 18, §2º, e Art. 37).',
      'Revisão de decisões tomadas unicamente por tratamento automatizado que afetem os seus interesses (Art. 20) — fora limites automáticos iguais para todos (cotas diárias de IA, limites de tentativas, remoção de cadastro não confirmado), o Refogando não toma esse tipo de decisão; você pode pedir revisão pelo canal de privacidade.',
    ],
    s7ComoExercer:
      'Como exercer: baixe uma cópia dos seus dados ou exclua a sua conta em Editar perfil → Seus dados; para o resto, use a página Seus Direitos (/seus-direitos) ou escreva para privacidade@refogando.com. Respondemos em até 15 dias corridos (Art. 19, II), sem custo. Você também pode peticionar à Autoridade Nacional de Proteção de Dados (ANPD).',

    // Seção 8 (v3): tabela Nome / Para quê / Duração, linhas por índice (s8Nomes[i], s8ParaQue[i], s8Duracoes[i]).
    s8Titulo: '8. Cookies e armazenamento no navegador',
    s8Intro:
      'Usamos só cookies e armazenamento estritamente necessários para o app funcionar. Não há cookies de publicidade, de análise ou de terceiros; por isso não pedimos consentimento para eles (Guia de cookies da ANPD).',
    s8Cabecalho: ['Nome', 'Para quê', 'Duração'],
    s8Nomes: [
      'Cookie de sessão',
      'locale',
      'theme',
      'Cookies temporários do login com o Google',
      'localStorage',
      'sessionStorage',
    ],
    s8ParaQue: [
      'manter você conectado com segurança',
      'lembrar o idioma escolhido',
      'lembrar o tema claro ou escuro',
      'proteger o login com o Google contra fraude',
      'lembrar a última aba, o tour de boas-vindas, as porções da Sugestão de cardápio e se você já viu o aviso de mudança dos Termos e da Política',
      'evitar relatos de erro repetidos e recargas em sequência após uma atualização, lembrar o "Mostrar tudo" da busca e guardar por alguns segundos, até a página seguinte, o pedido de refazer o tour e o aviso da exclusão da conta',
    ],
    s8Duracoes: [
      'até a sessão vencer',
      '1 ano',
      '1 ano',
      'minutos',
      'a última aba, até você sair da conta; o resto, até você limpar os dados do navegador',
      'até fechar a aba',
    ],

    // Seção 9 (v3.1, ADR-0051): idade mínima de 16 anos. Os Termos de Uso dizem o mesmo (item 2).
    s9Titulo: '9. Crianças e adolescentes',
    s9Corpo:
      'O Refogando é destinado a pessoas com 16 anos ou mais e não é dirigido a crianças. Adolescentes de 16 e 17 anos podem ter conta; para eles, como para todos, as receitas novas nascem privadas, não há publicidade, perfilamento nem localização, as restrições alimentares só são guardadas com consentimento, e tratamos os dados no melhor interesse deles (LGPD, Art. 14). O perfil público e as avaliações aparecem para todos, como em qualquer conta (item 3.1). Se soubermos que uma conta é de alguém com menos de 16 anos, avisamos pelo e-mail da conta e, se a idade não for confirmada, eliminamos a conta e o que ela publicou.',

    s10Titulo: '10. Alterações desta política',
    s10Corpo:
      'Podemos atualizar esta política. Cada versão fica registrada abaixo, com a data e o que mudou. Se a mudança alterar algo que você autorizou com consentimento, avisamos com destaque no lugar onde você o deu, e você pode revogá-lo ali.',
    // Uma linha por versão publicada (a mais nova por último); o rodapé repete a última. Cada versão desde a
    // v3.1 tem a sua constante de data em `src/domain/legal-notice.ts` (a v3.1 é `DATA_PUBLICACAO_TERMOS_V1`).
    s10Historico: [
      'v1 — 2026-07-03: primeira versão publicada.',
      'v2 — 2026-10-13: Cardápio, listas de compras, Despensa e restrições alimentares salvas.',
      'v3 — 2026-10-23: revisão interna completa: eliminação e prazos de retenção, login com o Google, perfil público, busca e revisão de imagens pela curadoria, segurança e registros técnicos, cópias de segurança, cookies, transferência internacional (restrições salvas tratadas nos Estados Unidos), pedidos de titulares e canal de privacidade.',
      `v3.1 — ${DATA_PUBLICACAO_TERMOS_V1}: idade mínima de 16 anos (seção 9), Termos de Uso como contrato da conta (item 3.1) e o navegador lembrar o aviso de mudança (item 8).`,
      `v3.2 — ${DATA_POLITICA_V3_2}: a curadoria revisa só a foto de receitas publicadas; as outras imagens da galeria e as de receitas privadas ficam fora da fila (item 3.3 e seção 4).`,
      `v3.3 — ${DATA_POLITICA_V3_3}: guardamos a data e a versão do texto com que você consentiu com as restrições salvas, como prova do consentimento (item 3.5); o aviso de mudança das restrições deixa de ficar no navegador e aparece até você salvar de novo (seção 8).`,
      `v3.4 — ${DATA_POLITICA_V3_4}: quando a equipe encerra uma conta, guardamos por 5 anos um registro da decisão (motivo, data, se o conteúdo público foi removido e se tentamos avisar a pessoa por e-mail), sem outro dado pessoal (item 3.6); o aviso de encerramento por e-mail entra nos envios do Resend (item 5).`,
      `v3.5 — ${DATA_POLITICA_V3_5}: a cópia que outra pessoa publica de uma receita sua mostra "Baseada na receita … de @você", com link; você pode desligar isso em Editar perfil ou retirar o seu nome de uma cópia, e guardamos essa escolha (item 3.1).`,
      `v3.6 — ${DATA_POLITICA_V3_6}: as funções do app passaram a rodar em São Paulo, junto do banco de dados; a IA continua nos Estados Unidos, e o texto do consentimento das restrições salvas diz isso (itens 3.5 e 5).`,
      `v3.7 — ${DATA_POLITICA_V3_7}: os limites do formulário de Seus direitos e do vetor da busca passaram a valer em todos os servidores, guardando por até 2 horas só um código do IP ou da conta, calculado com uma chave secreta guardada fora do banco de dados (item 3.6); a busca guarda por até 24 horas o vetor de cada termo, sem guardar o termo nem quem buscou (item 3.9).`,
    ],

    parteBTitulo: 'Parte (b) — "Descoberta na web"',
    resumoBTitulo: 'Resumo desta seção',
    resumoBItens: [
      'Quando você importa uma receita de um site externo, guardamos duas coisas sobre a origem: o nome do autor/site e o link (URL) — só para creditar a fonte.',
      'Não copiamos a foto nem o texto de apresentação (a receita importada nasce sem imagem e sem descrição); o modo de preparo vem como o site o publicou.',
      'A receita importada é sempre privada — você não pode publicá-la nem republicá-la.',
      'O dado pessoal aqui é o nome do autor da receita de terceiro — e você, autor, pode pedir a remoção do seu nome (o crédito passa a exibir só o site).',
    ],

    b1Titulo: 'b.1. O que é a Descoberta na web',
    b1Corpo: [
      'O Refogando pode mostrar, na busca, alguns links de receitas de sites externos (marcados "da web"), a partir de uma lista fechada de domínios que aprovamos um a um (allowlist; provedor de busca: Brave). Se você clica e confirma, o app importa aquela receita para a sua coleção privada.',
    ],
    b1Itens: [
      'A busca nunca cria nem republica conteúdo de terceiros. Linkar ≠ importar; importar ≠ republicar.',
      'A allowlist é a fonte única de domínios (gerida por admin; com limites de domínios consultados e de resultados por busca).',
      'Guard-rails técnicos já implementados: respeito ao robots.txt (RFC 9309), User-Agent identificado (RefogandoBot/1.0), rate-limit de cortesia e busca/import só por ação explícita do usuário — nunca crawl automático de fundo.',
    ],

    b2Titulo: 'b.2. Quem é o titular do dado aqui',
    b2Corpo:
      'O dado pessoal tratado nesta feature é o nome do autor/publisher da receita de terceiro — ou seja, o titular é o autor da receita externa, e não o usuário do app. Essa distinção importa para o exercício de direitos (item b.5).',

    b3Titulo: 'b.3. Que dados coletamos, para quê, com que base e por quanto tempo',
    b3Rotulos: ['Dados', 'O que NÃO coletamos', 'Finalidade', 'Base legal', 'Retenção'],
    b3Valores: [
      'Apenas dois campos de atribuição, gravados só em receitas importadas: o nome legível do autor/site e a URL pública de origem. Toda receita que não é importada deixa esses dois campos vazios.',
      'Não copiamos a foto (a receita importada nasce sem imagem) nem o texto de apresentação (headnote): da receita, trazemos só o título, os ingredientes e o modo de preparo, este com o texto como o site o publicou. A cópia fica privada, creditada e não pode ser publicada.',
      'Dar o crédito à fonte ("fonte: … (link)") — cumprindo o direito moral de atribuição (Lei 9.610/98) — e mandar tráfego de volta ao site de origem. A atribuição é obrigatória, não opcional.',
      'Legítimo interesse — LGPD Art. 7º, IX —, com o teste de balanceamento documentado (Art. 10). O fato de o próprio autor ter publicado o nome com a receita pesa a favor no balanceamento (Art. 7º, §§ 3º e 4º).',
      'Enquanto a receita importada existir na coleção privada do usuário, ou até o autor pedir a remoção do nome (item b.5), ou até o usuário apagar a receita. Ao remover o nome, o crédito passa a exibir apenas o site (host) derivado da URL.',
    ],

    b4Titulo: 'b.4. Compartilhamento nesta feature',
    b4Corpo:
      'Para encontrar os links externos, consultamos o provedor de busca Brave (operador), enviando o termo de busca restrito aos domínios da allowlist. A importação é uma cópia feita a pedido do usuário, guardada de forma privada na conta dele — não é republicada nem compartilhada com terceiros.',

    b5Titulo: 'b.5. Direitos do titular (autor da receita externa) e como exercer — Art. 18',
    b5Intro:
      'Se você é autor de uma receita que foi importada para o Refogando e quer remover o seu nome da atribuição, você tem esse direito (Art. 18, IV; e o direito de oposição ao tratamento fundado em legítimo interesse, Art. 18, §2º).',
    b5ComoFunciona: [
      'A remoção padrão zera só o nome; a URL de origem permanece, porque o crédito à fonte é obrigatório, e o crédito passa a exibir o nome do site (host) derivado da URL. Se a própria URL identifica você (por exemplo, o seu nome no endereço do blog) ou se você se opõe ao tratamento como um todo, desvinculamos também a URL.',
      'Se você é o dono do site ou dos direitos sobre o conteúdo e não quer cópias no Refogando, apagamos as receitas importadas do seu site e o tiramos da lista de sites aprovados.',
      'A remoção não é reversível para o nome original — o que é adequado ao direito de remoção.',
    ],
    b5Contato:
      'Contato para esta finalidade: privacidade@refogando.com — resposta em até 15 dias. Você também pode usar o formulário público na página Seus Direitos (/seus-direitos).',

    todoRotulo: 'campo a preencher',
    rodapeVersaoRotulo: 'Versão',
    rodapeVersao: 'v3.7',
    rodapeDataRotulo: 'Data',
    rodapeData: DATA_POLITICA_V3_7,
    rodapeStatusRotulo: 'Status',
    rodapeStatus: 'Publicada — revisão interna concluída em 2026-10-22',
  },

  // Página "Seus direitos" + formulário público de intake (#399, GAP-2; parte de #276). PUBLICADA:
  // indexável, linkada no rodapé e no sitemap; o canal (e-mail + formulário) já existe e é funcional.
  seusDireitos: {
    metaTitulo: 'Seus direitos / Privacidade',
    titulo: 'Seus direitos',
    intro:
      'Você tem direitos sobre os seus dados pessoais (LGPD, Art. 18): confirmação, acesso, correção, eliminação, oposição e outros. Nesta página explicamos como exercê-los e você pode abrir um pedido pelo formulário abaixo. Respondemos em até 15 dias (Art. 19, II).',

    titularATitulo: 'Você tem conta no Refogando',
    titularACorpo:
      'Se você é usuário do app, baixa os seus dados e exclui a sua conta em Editar perfil → Seus dados, e corrige perfil, receitas, coleções, Cardápio, listas de compras e Despensa direto na conta. Para o que não é self-service, escreva para privacidade@refogando.com — sempre dentro do prazo de 15 dias.',
    titularBTitulo: 'Você é autor de uma receita importada da web',
    titularBCorpo:
      'Se uma receita sua foi importada de um site externo para o Refogando, guardamos sobre você apenas o seu nome (crédito) e o link de origem; da receita, ficam só o título, os ingredientes e o modo de preparo como o site o publicou, numa cópia privada que não pode ser publicada — nunca a foto nem o texto de apresentação. Você pode pedir a remoção do seu nome (o crédito passa a exibir só o site), a remoção também do link ou, se você é o dono do site, a remoção das cópias. Você NÃO precisa ter conta: use o formulário abaixo.',

    fluxoTitulo: 'Como funciona o pedido',
    fluxoPassos: [
      'Você envia o pedido pelo formulário (ou pelo e-mail de privacidade), identificando o conteúdo (link de origem e/ou nome exibido) e o que deseja.',
      'Abrimos um protocolo e registramos a data de recebimento — é quando começa a contar o prazo de 15 dias (Art. 19, II).',
      'Confirmamos a sua identidade do modo mais simples possível (em regra, a correspondência com o contato já ligado à origem). Não exigimos documentos como condição (Art. 6º, III).',
      'Executamos o pedido e respondemos dentro do prazo, informando o que foi feito — ou, em caso de recusa justificada, o motivo.',
    ],
    prazoNota: 'Prazo de resposta: até 15 dias corridos, contados do recebimento (LGPD, Art. 19, II).',
    naoExigimosDocumentos:
      'Coletamos apenas o mínimo necessário para localizar o conteúdo e atender o pedido. Não exigimos documentos nem dados pessoais adicionais como condição (Art. 6º, III — necessidade).',

    canalTitulo: 'Canal de contato',
    canalCorpo:
      'Canal de privacidade e exercício de direitos: privacidade@refogando.com, atendido pelo controlador, Fernando Lisboa. Como agente de pequeno porte, o Refogando não indicou encarregado (Res. CD/ANPD nº 2/2022, art. 11).',

    formTitulo: 'Abrir um pedido',
    formIntro:
      'Preencha o pedido abaixo. Informe o link de origem e/ou o nome exibido para localizarmos o conteúdo, e descreva o que você deseja.',
    formTipoRotulo: 'Tipo de pedido',
    formTipoNameRemoval: 'Remover o meu nome do crédito (mantendo o link)',
    formTipoFullRemoval: 'Remover a receita importada ou o link',
    formTipoOther: 'Outro pedido sobre meus dados',
    formUrlRotulo: 'Link de origem (URL)',
    formUrlPlaceholder: 'https://site-de-origem.com/receita',
    formNomeRotulo: 'Nome exibido no crédito',
    formNomePlaceholder: 'Ex.: Cozinha da Vovó',
    formIdentificacaoDica: 'Informe ao menos um: o link de origem OU o nome exibido.',
    formPedidoRotulo: 'Seu pedido',
    formPedidoPlaceholder: 'Descreva o que você deseja (ex.: remover meu nome do crédito desta receita).',
    formContatoRotulo: 'E-mail para resposta (opcional)',
    formContatoPlaceholder: 'seu@email.com',
    formContatoDica: 'Opcional. Se informar, usamos apenas para responder a este pedido; o pedido é apagado 12 meses depois de encerrado.',
    formEnviar: 'Enviar pedido',
    formEnviando: 'Enviando…',
    formSucessoTitulo: 'Pedido recebido',
    formSucessoCorpo:
      'Recebemos o seu pedido e registramos a data de recebimento. Responderemos em até 15 dias. Guarde o número de protocolo abaixo.',
    formProtocoloRotulo: 'Protocolo',
    erroPedido: 'Descreva o seu pedido para continuar.',
    erroIdentificacao: 'Informe ao menos um: o link de origem ou o nome exibido.',
    erroEnvio: 'Não foi possível enviar o pedido agora. Tente novamente em instantes.',
    // #648: 429 do limitador persistido (por IP ou o teto total do formulário). O e-mail é a via que nunca fecha.
    erroLimite:
      'Recebemos muitos pedidos agora e o formulário está pausado por alguns minutos. Tente de novo mais tarde ou escreva para privacidade@refogando.com: o prazo de 15 dias vale do mesmo jeito.',
    // 429 do freio em memória (1 envio por segundo do mesmo IP): um clique duplo, não o limite do formulário.
    erroRapido: 'Espere um instante e envie de novo.',

    todoRotulo: 'campo a preencher',
    rodapeVersaoRotulo: 'Versão',
    rodapeVersao: 'v3.7',
    rodapeDataRotulo: 'Data',
    rodapeData: DATA_POLITICA_V3_7,
    rodapeStatusRotulo: 'Status',
    rodapeStatus: 'Publicada — revisão interna concluída em 2026-10-22',
  },
  // Termos de Uso v1 (ADR-0051; parecer interno §7 e §8) — PUBLICADOS: indexáveis, linkados no rodapé, no sitemap
  // e na linha do cadastro (`auth.privacidadeCadastro`). Chaves FLAT, como `privacidade`: arrays viram parágrafos
  // (`s7Itens` e `s10Historico` viram listas). O que fica em negrito (CDC art. 54, §§ 3º e 4º) é decidido no
  // componente (`src/components/legal/terms-of-use.tsx`), não aqui. Mudança relevante só vale 15 dias depois de
  // avisar no app ou por e-mail (item 10): o MESMO PR troca `AVISO_LEGAL_VERSAO` (`src/domain/legal-notice.ts`) e
  // ganha nova linha em `s10Historico` + rodapé. Feature que muda o que os Termos afirmam (denúncia, moderação,
  // sanções, importação, cópias, eliminação) muda o texto no mesmo PR (CLAUDE.md, "Privacidade").
  termos: {
    metaTitulo: 'Termos de Uso',
    titulo: 'Termos de Uso do Refogando',
    // Rótulo curto dos links (rodapé, cadastro, aviso de mudança).
    nome: 'Termos de Uso',
    intro:
      'Estes Termos são o acordo entre você e o Refogando para usar o app. São curtos de propósito: leia antes de criar a conta. A forma como tratamos os seus dados está na Política de Privacidade (/privacidade).',

    s1Titulo: '1. Quem somos',
    s1Corpo: [
      'O Refogando (https://www.refogando.com) é mantido por Fernando Lisboa, pessoa física, no Brasil. Contato: privacidade@refogando.com.',
      'O app é gratuito, não tem publicidade e pode mudar ou deixar de existir. Avisamos com antecedência quando a mudança afetar o que você guardou nele.',
    ],

    s2Titulo: '2. Quem pode usar',
    s2Corpo: [
      'Você precisa ter 16 anos ou mais para criar uma conta. Ao criar a conta, você declara que tem.',
      'Se você tem 16 ou 17 anos, use o Refogando com o conhecimento do seu pai, mãe ou responsável, e leia estes Termos com eles. Se você é responsável por alguém de 16 ou 17 anos e quer que a conta seja excluída, escreva para privacidade@refogando.com.',
      'Se soubermos que uma conta é de alguém com menos de 16 anos, avisamos pelo e-mail da conta e, se a idade não for confirmada, eliminamos a conta e o que ela publicou.',
      'Sem conta, você pode ler as receitas públicas e usar a busca.',
    ],

    s3Titulo: '3. Sua conta',
    s3Corpo: [
      'Use um e-mail que seja seu e não se passe por outra pessoa. Mantenha a sua senha em segurança. O que for feito na sua conta é responsabilidade sua, salvo se ela for usada sem a sua culpa; nesse caso, avise-nos logo.',
      'Uma conta é de uma pessoa. Não venda, empreste nem transfira a sua conta.',
      'Você pode baixar os seus dados e excluir a conta quando quiser, em Editar perfil → Seus dados.',
    ],

    s4Titulo: '4. Receitas e imagens geradas por IA',
    s4Corpo: [
      'As receitas, sugestões, traduções e imagens geradas por IA podem ter erros: quantidades, tempos, temperaturas, ingredientes que não combinam com a sua restrição, alergênicos não sinalizados. Confira antes de cozinhar, principalmente se você ou quem vai comer tem alergia, intolerância ou dieta por motivo de saúde.',
      'O Refogando não dá orientação médica, nutricional nem de segurança alimentar. Marcar uma restrição ajuda a IA, mas não garante que a receita seja segura para você.',
      'Não peça à IA imagens de pessoas reais identificáveis, conteúdo sexual, violento ou de ódio, nem imagens que imitem a marca ou o trabalho de outra pessoa como se fossem seus.',
    ],

    s5Titulo: '5. O seu conteúdo',
    s5Corpo: [
      'O que você escreve e as fotos que você envia continuam seus.',
      'Enquanto uma receita sua é privada, ela não aparece para outras pessoas e nós a usamos só para fazer o app funcionar. A exceção está na Política de Privacidade: os ingredientes que você escreve à mão e as cozinhas novas que você escreve em "Outra" podem chegar à curadoria, sem o seu nome, para ampliar o vocabulário.',
      'Quando você publica uma receita, uma avaliação ou uma foto, você dá ao Refogando uma licença gratuita, não exclusiva e válida no mundo todo para guardar esse conteúdo, exibi-lo e reproduzi-lo no app, nos buscadores e nos cards de compartilhamento, traduzi-lo automaticamente, adaptá-lo aos formatos do app (como miniaturas e lista de compras) e deixar que outras pessoas salvem e avaliem a receita, a coloquem no Cardápio e façam cópias do texto dela, sem as suas fotos ("Criar minha versão" e "Clonar"), que elas podem editar e publicar. A licença vale enquanto o conteúdo estiver publicado, inclusive depois que você excluir a conta.',
      'Você pode despublicar ou apagar o seu conteúdo a qualquer momento. As cópias que outras pessoas já fizeram de uma receita pública continuam com elas.',
      'Uma cópia feita direto da sua receita e publicada mostra "Baseada na receita … de @você", com link para a sua receita enquanto ela estiver publicada. Se não quiser o seu nome nas cópias, desligue isso em Editar perfil; para retirar o seu nome de uma cópia só, use "Retirar meu nome" na página dela.',
      'Se você eliminar a conta, as receitas que você publicou e as avaliações que escreveu continuam no Refogando sem o seu nome, porque outras pessoas dependem delas. Se quiser que uma receita pública suma, apague-a antes de eliminar a conta.',
      'Só publique o que é seu ou o que você tem direito de publicar. Não copie texto nem foto de livros, sites ou perfis de outras pessoas.',
    ],

    s6Titulo: '6. Receitas importadas da web',
    s6Corpo: [
      'Uma receita importada pela Descoberta na web fica sempre privada, para o seu uso pessoal, e mostra o crédito ao site de origem. Ela não pode ser publicada. Se o autor ou o dono do site pedir, podemos tirar o nome ou o link do crédito, ou apagar a receita importada da sua coleção.',
      'Se você é o autor ou o dono de um site e quer remover o seu nome ou as cópias, use a página Seus direitos (/seus-direitos).',
    ],

    s7Titulo: '7. O que não é permitido',
    s7Itens: [
      'Publicar conteúdo ilegal, que viole direitos de outras pessoas (autorais, de imagem, de privacidade) ou que seja ofensivo, discriminatório, de assédio ou de ódio.',
      'Usar o app para spam, propaganda, golpes ou para coletar dados de outras pessoas.',
      'Acessar o app por robôs, scripts ou outros meios automatizados, contornar os limites de uso ou tentar acessar o que não é seu.',
      'Atrapalhar o funcionamento do app ou a segurança dele.',
    ],

    s8Titulo: '8. Denúncias e moderação',
    s8Corpo: [
      'Qualquer pessoa com conta pode denunciar uma receita pública ou uma avaliação pelo botão Reportar. Você também pode escrever para privacidade@refogando.com, que é o caminho para denunciar um perfil ou para quem não tem conta.',
      'Analisamos cada denúncia. Quando o conteúdo é manifestamente ilegal ou viola estes Termos, nós o retiramos do ar e registramos a decisão, com o motivo.',
      'Se a moderação retirar uma receita, imagem ou avaliação sua, você recebe uma notificação no app com o motivo, escolhido de uma lista fechada que segue estes Termos, e um link para pedir uma nova análise por e-mail; se for o seu perfil, avisamos por e-mail. Para saber mais sobre o motivo ou pedir uma nova análise, escreva para privacidade@refogando.com.',
      'Em violações graves ou repetidas, podemos bloquear funções da conta, como a geração de imagens por IA, ou encerrar a conta. Avisamos antes, quando possível, e, salvo em caso de conteúdo ilegal, você tem 15 dias para baixar os seus dados antes do encerramento. Você pode pedir uma nova análise pelo privacidade@refogando.com.',
    ],

    s9Titulo: '9. Responsabilidade',
    s9Corpo: [
      'Fazemos o possível para manter o app funcionando e os seus dados seguros, mas o app pode ficar fora do ar ou ter falhas.',
      'O conteúdo publicado por outras pessoas é responsabilidade de quem o publicou. Quando somos avisados de conteúdo ilegal, agimos como diz o item 8, e respondemos por ele nos casos que a lei prevê.',
      'Nada nestes Termos tira de você um direito que a lei garante.',
    ],

    s10Titulo: '10. Mudanças nestes Termos',
    s10Corpo: [
      'Podemos atualizar estes Termos. Quando a mudança for relevante, avisamos no app ou por e-mail com pelo menos 15 dias de antecedência. Se você não concordar, pode excluir a sua conta antes de a mudança valer.',
      'Cada versão fica registrada abaixo, com a data.',
    ],
    // Uma linha por versão (a mais nova por último); o rodapé repete a última. Cada versão tem a sua constante de
    // data em `src/domain/legal-notice.ts`.
    s10Historico: [
      `v1 — ${DATA_PUBLICACAO_TERMOS_V1}: primeira versão.`,
      `v1.1 — ${DATA_TERMOS_V1_1}: receitas públicas também podem ser denunciadas pelo botão Reportar, na página da receita (item 8).`,
      `v1.2 — ${DATA_TERMOS_V1_2}: a curadoria deixa de revisar imagens de receitas privadas (item 5).`,
      `v1.3 — ${DATA_TERMOS_V1_3}: a notificação de retirada passa a mostrar o motivo, de uma lista fechada, e um link para pedir uma nova análise (item 8).`,
      `v1.4 — ${DATA_TERMOS_V1_4}: a cópia publicada de uma receita sua mostra "Baseada na receita … de @você", e você pode desligar isso ou retirar o seu nome de uma cópia (item 5).`,
    ],

    s11Titulo: '11. Lei e foro',
    s11Corpo: ['Estes Termos seguem a lei brasileira. Qualquer disputa pode ser levada ao foro do seu domicílio.'],

    rodapeVersaoRotulo: 'Versão',
    rodapeVersao: 'v1.4',
    rodapeDataRotulo: 'Data',
    rodapeData: DATA_TERMOS_V1_4,
  },
  // Aviso de mudança dos textos legais (ADR-0051), no layout, só para quem tem conta criada até o fim do dia da publicação
  // (`shouldShowLegalNotice`, `src/domain/legal-notice.ts`). Depois de `texto` vêm os links `termos.nome` e
  // `privacidade.titulo` e o botão `fechar`. Mudança nova = texto novo aqui + `AVISO_LEGAL_VERSAO` nova.
  avisoLegal: {
    texto: 'Publicamos os Termos de Uso e atualizamos a Política de Privacidade. Leia o que mudou.',
    fechar: 'Entendi',
  },
  // Cartão de upsell no LIMITE de cota (Fase 2 de billing, flag-off — docs/reports/
  // fase2-billing-decisao.md §6 item 5). Aparece JUNTO da mensagem de limite já existente
  // (geração/regenerar/imagem), só para o dono da sessão no plano `free`. CTA ESTÁTICO: aponta
  // pra `/plano` (placeholder "em breve") — sem checkout/PSP ligado. NUNCA afirma preço/data (a
  // decisão comercial fica para quando o billing for ligado).
  upsell: {
    titulo: 'Você atingiu o limite do plano gratuito',
    descricao:
      'Assine o Pro para gerar mais, ou compre créditos avulsos quando precisar. A cobrança ainda não está disponível — estamos preparando.',
    cta: 'Ver planos',
  },
  // Página placeholder `/plano` (Fase 2 de billing, flag-off): "em breve", sem afirmar preço nem
  // data — a decisão comercial (PSP, preço, modelo) é do dono. Indexável (sem `robots: noindex`),
  // no mesmo padrão de `privacidade`/`seusDireitos`.
  plano: {
    metaTitulo: 'Planos',
    titulo: 'Planos',
    corpo: 'Estamos preparando um plano Pro com mais gerações por IA, além de créditos avulsos para quem prefere pagar só pelo que usa. Ainda não é possível assinar ou comprar — volte em breve.',
    voltar: 'Voltar para o início',
  },
  // Despensa (ADR-0038): "o que dá pra fazer com o que eu tenho" em `/me/pantry`, e o "Guardar marcados na
  // despensa" da Lista de compras. `{…}` é interpolado por `String.replace`.
  despensa: {
    titulo: 'Despensa',
    descricao: 'Diga o que você tem em casa e veja o que dá pra cozinhar agora ou com poucas compras.',
    precisaEntrar: 'Entre na sua conta para montar sua despensa.',
    adicionarRotulo: 'O que você tem em casa',
    adicionarPlaceholder: 'Ex.: ovo, tomate, queijo',
    adicionarDica: 'Separe vários itens com vírgula.',
    adicionar: 'Adicionar',
    adicionando: 'Adicionando…',
    sugestoesTitulo: 'Itens comuns',
    sugestoes: ['ovo', 'arroz', 'feijão', 'cebola', 'alho', 'tomate', 'batata', 'frango', 'queijo', 'leite', 'manteiga', 'farinha de trigo', 'macarrão', 'limão'],
    sugestaoAdicionar: 'Adicionar {nome} à despensa',
    vazia: 'Sua despensa está vazia. Adicione o que você tem em casa para ver o que dá pra fazer.',
    itensContagem: '{n} itens na despensa',
    itemContagem: '1 item na despensa',
    remover: 'Tirar {nome} da despensa',
    limpar: 'Limpar despensa',
    confirmarLimpar: 'Tirar todos os itens da despensa?',
    limparConsequencia: 'Os seus básicos continuam. Não dá para desfazer.',
    limpando: 'Limpando…',
    erroLimpar: 'Não foi possível limpar a despensa.',
    erroAtualizar: 'Não foi possível atualizar a despensa.',
    cancelar: 'Cancelar',
    basicos: 'Tenho o básico ({lista})',
    basicosLista: 'sal, água, óleo, azeite e pimenta-do-reino',
    // Básicos da pessoa (ADR-0042).
    basicosNenhum: 'Tenho o básico (sua lista está vazia)',
    basicosEditar: 'Seus básicos',
    basicosDica: 'O que você sempre tem em casa. Com “Tenho o básico” ligado, contam como já na despensa, e “Cozinhei” no cardápio nunca tira esses itens. A lista padrão traz os nomes em português e em inglês porque vale para receitas nos dois idiomas.',
    basicosVazio: 'Nenhum básico na sua lista.',
    basicoRemover: 'Tirar {nome} dos básicos',
    basicoAdicionarRotulo: 'Adicionar básico',
    basicoAdicionarPlaceholder: 'Ex.: alho, açúcar',
    basicosPadrao: 'Voltar ao padrão',
    basicosErroDados: 'Use nomes de até {max} caracteres, no máximo {teto} básicos.',
    resultadosTitulo: 'O que dá pra fazer',
    prontasTitulo: 'Dá pra fazer agora',
    quaseProntasTitulo: 'Falta pouco',
    semResultados: 'Nenhuma receita combina com a sua despensa ainda. Adicione mais itens ou crie uma receita com o que você tem.',
    temDeTotal: 'Você tem {n} de {total}',
    falta: 'Falta: {lista}',
    porNaLista: 'Pôr o que falta na lista',
    pondoNaLista: 'Adicionando…',
    postoNaLista: 'Foi para “{lista}”.',
    abrirLista: 'Abrir lista',
    criarComDespensa: 'Criar receita com o que tenho',
    criarPrompt: 'uma receita com {lista}',
    criarComDespensaDica: 'A IA cria uma receita nova a partir da sua despensa.',
    comoCasa: 'A busca é pelo nome do ingrediente: “farinha” vale para “farinha de trigo”. Confira a receita antes de cozinhar.',
    erroCarregar: 'Não foi possível carregar sua despensa. Tente de novo.',
    erroCarregarResultados: 'Não foi possível buscar as receitas. Tente de novo.',
    erroAdicionar: 'Escreva nomes de até {max} caracteres, no máximo {lote} de uma vez.',
    erroCheia: 'Sua despensa chegou ao limite de {max} itens. Tire alguns antes de adicionar.',
    erro: 'Não foi possível salvar a mudança. Tente de novo.',
    nadaFaltando: 'Com a despensa de agora, não falta nada nesta receita.',
    erroPorNaLista: 'Não foi possível pôr na lista. Tente de novo.',
  },
  // Plano de refeições (ADR-0035): o "Cardápio da semana" em `/me/meal-plan`, o botão de calendário do
  // detalhe e o "gerar lista de compras" do período. `{…}` é interpolado por `String.replace`.
  cardapio: {
    fechar: 'Fechar',
    titulo: 'Cardápio da semana',
    descricao: 'Planeje as refeições da semana e gere a lista de compras de uma vez.',
    semanaAnterior: 'Semana anterior',
    proximaSemana: 'Próxima semana',
    estaSemana: 'Esta semana',
    hoje: 'Hoje',
    slotCafeDaManha: 'Café da manhã',
    slotAlmoco: 'Almoço',
    slotLanche: 'Lanche',
    slotJantar: 'Jantar',
    adicionar: 'Adicionar',
    adicionarAoDia: 'Adicionar receita em {dia}',
    porcoesValor: '{n} porções',
    porcaoValor: '1 porção',
    porcoesDiminuir: 'Menos porções de {nome}',
    porcoesAumentar: 'Mais porções de {nome}',
    moverPara: 'Mover {nome} para',
    remover: 'Tirar {nome} do cardápio',
    opcoesRefeicao: 'Opções de {nome}',
    removida: '“{nome}” saiu do cardápio.',
    restaurada: '“{nome}” voltou ao cardápio: {dia}, {refeicao}.',
    removidaAnuncio: '“{nome}” saiu do cardápio: {dia}, {refeicao}.',
    desfazerRemocao: 'Desfazer: devolver {nome} ao cardápio',
    receitaIndisponivel: 'Receita indisponível',
    receitaIndisponivelDica: 'Ela deixou de estar disponível para você.',
    vazioDia: 'Nada planejado',
    vazioSemana: 'Sua semana está livre. Adicione receitas dos seus Salvos ou das suas criações, ou use o botão de calendário em qualquer receita.',
    precisaEntrar: 'Entre na sua conta para planejar suas refeições.',
    erroCarregar: 'Não foi possível carregar o cardápio. Tente de novo.',
    erroSalvar: 'Não foi possível salvar a mudança. Tente de novo.',
    erroDiaCheio: 'Esse dia já está cheio.',
    erroJaPlanejada: 'Isso já está nessa refeição.',
    resumoSemana: '{n} refeições planejadas',
    resumoSemanaSingular: '1 refeição planejada',
    // Seletor de receita (adicionar a partir da página).
    escolherReceita: 'Adicionar ao cardápio',
    escolherReceitaDescricao: 'Escolha uma receita dos seus Salvos ou das suas criações, ou anote algo sem receita.',
    buscarReceita: 'Buscar receita',
    semReceitas: 'Você ainda não salvou nem criou receitas. Explore e salve algumas para planejar.',
    semResultados: 'Nenhuma receita encontrada.',
    explorar: 'Explorar receitas',
    dia: 'Dia',
    refeicao: 'Refeição',
    planejar: 'Adicionar',
    planejando: 'Adicionando…',
    erroCarregarReceitas: 'Não foi possível carregar suas receitas. Tente de novo.',
    // "Criar receita nova" no seletor e o atalho no resultado da criação (ADR-0040).
    criarNova: 'Criar receita nova com IA',
    criarNovaDica: 'Você revisa o pedido antes de gerar e, no fim, põe a receita nesta refeição com um toque.',
    criarNovaPrompt: 'uma receita para o {refeicao}',
    porNoCardapio: 'Pôr no cardápio',
    porNoCardapioAlvo: 'Pôr no cardápio: {dia}, {refeicao}',
    // Botão de calendário no detalhe da Receita.
    planejarReceita: 'Adicionar ao cardápio',
    convidaEntrar: 'Entre na sua conta para adicionar ao cardápio.',
    planejadaEm: 'Adicionada ao cardápio: {dia}, {refeicao}.',
    verCardapio: 'Ver cardápio',
    // Gerar lista de compras do período.
    gerarLista: 'Gerar lista de compras',
    gerarListaDescricao: 'Os ingredientes das receitas do período entram na lista, nas porções que você planejou. Itens iguais se somam.',
    periodo: 'Período',
    semanaInteira: 'Semana inteira',
    deHojeEmDiante: 'De hoje até domingo',
    listaDestino: 'Lista',
    nomeListaPadrao: 'Compras da semana de {data}',
    gerando: 'Gerando…',
    listaGerada: '{n} refeições foram para “{lista}”.',
    listaGeradaSingular: '1 refeição foi para “{lista}”.',
    abrirLista: 'Abrir lista',
    avisoSemPorcoes: '{n} receitas sem porções definidas entraram na quantidade original.',
    avisoSemPorcoesSingular: '1 receita sem porções definidas entrou na quantidade original.',
    algumasIndisponiveis: 'Receitas indisponíveis ficaram de fora.',
    erroPlanoVazio: 'Não há refeições com receita disponível nesse período.',
    erroGerar: 'Não foi possível gerar a lista. Tente de novo.',
    // Sugestão de cardápio pela IA (ADR-0036).
    sugerir: 'Sugerir com IA',
    sugerirTitulo: 'Sugerir cardápio com IA',
    sugerirDescricao: 'A IA escolhe receitas dos seus Salvos, das suas criações e, se você quiser, da comunidade. Nada entra no cardápio até você aceitar.',
    sugerirDias: 'Dias',
    sugerirRefeicoes: 'Refeições',
    sugerirPorcoes: 'Porções por refeição',
    sugerirRestricoes: 'Restrições (declaradas nas receitas)',
    sugerirFonte: 'De onde vêm as receitas',
    sugerirFonteTodas: 'Meu acervo e a comunidade',
    sugerirFonteMinhas: 'Só meus Salvos e minhas criações',
    sugerirSoVazias: 'Só preencher refeições vazias',
    sugerirNota: 'Algum pedido? (opcional)',
    sugerirNotaPlaceholder: 'Ex.: jantares leves, peixe na sexta',
    sugerirEnviar: 'Sugerir cardápio',
    sugerindo: 'Montando seu cardápio… pode levar até um minuto.',
    sugestaoPreviaDescricao: 'Desmarque o que não quiser e adicione o resto ao cardápio.',
    sugestaoIncluir: 'Incluir {nome} em {dia}, {refeicao}',
    sugestaoAceitar: 'Adicionar {n} ao cardápio',
    sugestaoAceitarSingular: 'Adicionar 1 ao cardápio',
    sugestaoAceitando: 'Adicionando…',
    sugestaoDeNovo: 'Sugerir de novo',
    sugestaoAjustar: 'Ajustar pedido',
    sugestaoParcial: 'A IA preencheu {n} de {total} refeições; nas outras, nada da seleção combinou.',
    sugestaoVazia: 'A IA não achou receitas que combinem com o pedido. Tente incluir a comunidade ou mudar as restrições.',
    sugestaoAdicionada: '{n} refeições entraram no cardápio.',
    sugestaoAdicionadaSingular: '1 refeição entrou no cardápio.',
    sugestaoPuladas: '{n} ficaram de fora (dia cheio, já planejada ou receita indisponível).',
    sugestaoPuladasSingular: '1 ficou de fora (dia cheio, já planejada ou receita indisponível).',
    abreNovaAba: '(abre em nova aba)',
    tempoHoras: '{n} h',
    tempoMinutos: '{n} min',
    erroSugestaoDados: 'Escolha ao menos um dia e uma refeição.',
    erroSugestaoPedido: 'Não deu para entender o pedido. Confira os dias e as refeições e tente de novo.',
    erroSugestaoNadaAPreencher: 'Essas refeições já estão planejadas. Desmarque “Só preencher refeições vazias” para sugerir mesmo assim.',
    erroSugestaoSemCandidatas: 'Nenhuma receita combina com o pedido. Salve algumas receitas, inclua a comunidade ou mude as restrições.',
    erroSugestaoPorcoes: 'As porções vão de 1 a 99.',
    erroSugestaoLimite: 'Você chegou ao limite de sugestões por hoje. Tente de novo em {tempo}.',
    erroSugestaoFalhou: 'A IA não conseguiu montar o cardápio agora. Tente de novo.',
    erroSugestaoAceitar: 'Não foi possível adicionar ao cardápio. Tente de novo.',
    // Anotação livre no lugar de uma receita (ADR-0037).
    anotacaoTitulo: 'Sem receita',
    anotacaoRotulo: 'Anotação',
    anotacaoPlaceholder: 'Ex.: jantar fora, sobras de terça',
    anotacaoSugestoes: ['Comer fora', 'Sobras', 'Delivery'],
    anotacaoDica: 'Anotações ocupam a refeição, mas não entram na lista de compras.',
    anotar: 'Anotar',
    anotando: 'Anotando…',
    anotarRapido: 'Anotar “{texto}”',
    erroAnotacao: 'Escreva de 1 a {max} caracteres.',
    // Copiar a semana anterior (ADR-0037).
    copiarSemana: 'Copiar semana anterior',
    copiarSemanaDica: 'Repete a semana anterior nas refeições ainda vazias desta semana.',
    copiarSemanaDicaHoje: 'Repete a semana anterior nas refeições ainda vazias de hoje até domingo.',
    copiando: 'Copiando…',
    copiadas: '{n} refeições copiadas da semana anterior.',
    copiadasSingular: '1 refeição copiada da semana anterior.',
    copiaPuladas: '{n} ficaram de fora (refeição já planejada, dia cheio ou receita indisponível).',
    copiaPuladasSingular: '1 ficou de fora (refeição já planejada, dia cheio ou receita indisponível).',
    copiaNada: 'Nada foi copiado: essas refeições já estavam planejadas ou as receitas ficaram indisponíveis.',
    erroCopiaVazia: 'A semana anterior não tem nada para esses dias.',
    erroCopiar: 'Não foi possível copiar a semana. Tente de novo.',
    // "Cozinhei" numa refeição com receita (ADR-0042).
    cozinhei: 'Cozinhei',
    cozinheiAria: 'Cozinhei {nome}: tirar da despensa o que a receita usa',
    cozinheiDica: 'Tira da sua despensa os ingredientes desta receita (menos os básicos).',
    cozinhando: 'Atualizando…',
    cozinheiRemovidos: 'Saiu da despensa: {lista}.',
    cozinheiBasicosFicaram: 'Os básicos ficam: {lista}.',
    cozinheiSoBasicos: 'Só bateram básicos, e eles ficam na despensa: {lista}.',
    cozinheiNada: 'Nada da sua despensa bateu com esta receita.',
    cozinheiDesfeito: 'Voltou para a despensa: {lista}.',
    desfazer: 'Desfazer',
    desfazendo: 'Desfazendo…',
    verDespensa: 'Ver despensa',
    erroCozinhei: 'Não foi possível atualizar a despensa. Tente de novo.',
    erroDesfazer: 'Não foi possível devolver os itens. Tente de novo.',
    erroDesfazerCheia: 'Sua despensa está cheia; tire alguns itens para devolver estes.',
  },
  // ADR-0039: tour guiado (tela escurecida, um componente por passo, dispensável a qualquer momento).
  // `{atual}`/`{total}` interpolados no componente.
  tour: {
    passoDe: 'Passo {atual} de {total}',
    comecar: 'Começar o tour',
    agoraNao: 'Agora não',
    voltar: 'Voltar',
    proximo: 'Próximo',
    concluir: 'Concluir',
    pular: 'Pular tour',
    fechar: 'Fechar o tour',
    noMenu: 'No celular, fica no menu ☰.',
    verGuia: 'Ver o guia completo',
    boasVindasTitulo: 'Bem-vindo ao Refogando',
    boasVindasTexto: 'Em menos de um minuto, a gente mostra onde fica cada coisa. Dá para sair a qualquer momento.',
    buscaTitulo: 'Busque qualquer prato',
    buscaTexto: 'Digite um prato, um ingrediente ou um estilo. Não achou o que queria? Com a conta, dá para gerar a receita com IA a partir da própria busca.',
    criarTitulo: 'Crie a sua receita',
    criarTexto: 'Em “Criar”, a IA monta uma receita do seu jeito: escolhendo ingredientes, descrevendo o prato de uma vez ou conversando. O que você cria fica em “Minhas receitas”.',
    minhasReceitasTitulo: 'Suas receitas',
    minhasReceitasTexto: 'Aqui ficam as receitas que você criou e as que salvou. Toque em “Salvar” numa receita e ela aparece em “Salvos”, onde dá para organizar em coleções.',
    planejarTitulo: 'Planeje a semana',
    planejarTexto: 'Em “Planejar” ficam o Cardápio da semana, as Listas de compras e a Despensa: monte a semana, gere a lista com as porções certas e veja o que dá pra fazer com o que tem em casa.',
    contaTitulo: 'Sua conta',
    contaTexto: 'Aqui ficam o seu perfil e este guia (“Como usar”), para rever o tour quando quiser.',
    contaTextoVisitante: 'Entre ou crie uma conta para salvar receitas, criar com IA e planejar a semana.',
    fimTitulo: 'Pronto!',
    fimTexto: 'Esse é o básico. O guia completo explica cada recurso com calma, e dá para refazer o tour por lá.',
  },
  // ADR-0039: página "Como usar" (/guia). Cada seção tem título + itens (lista). Pública e indexável.
  guia: {
    metaTitulo: 'Como usar',
    titulo: 'Como usar o Refogando',
    intro: 'Um passeio rápido por tudo o que dá para fazer no app: achar receitas, criar com IA, organizar o que você gostou e planejar a semana.',
    tourTitulo: 'Prefere ver na tela?',
    tourTexto: 'O tour guiado destaca cada parte do app, um passo de cada vez. Dá para pular quando quiser.',
    tourBotao: 'Fazer o tour guiado',
    indice: 'Nesta página',
    buscarTitulo: 'Encontrar receitas',
    buscarItens: [
      'Em “Explorar”, na aba “Descobrir” (a página inicial), digite um prato, um ingrediente ou um estilo na busca. Os filtros refinam por cozinha, categoria e restrição.',
      'Não achou? Com a conta e pelo menos 3 letras, use “Gerar com IA” para criar uma receita a partir do que você buscou.',
      'Com a conta, dá também para buscar na web. Receitas de outros sites podem ser importadas para o seu perfil: ficam privadas e com o crédito da fonte.',
    ],
    criarTitulo: 'Criar uma receita com IA',
    criarItens: [
      'Toque em “Criar” no topo da tela e escolha o jeito: Escolher ingredientes (e também cozinha e restrições), Descrever o prato (conte de uma vez o que quer comer) ou Conversa (vá ajustando até ficar do seu jeito e peça a receita pronta).',
      'Toda receita nasce privada. Quando quiser, publique para a comunidade.',
      'Nas suas receitas você pode editar, pedir uma nova versão à IA e adicionar uma foto (enviada por você ou gerada com IA).',
      'Gostou da receita de outra pessoa mas quer mudar algo? “Criar minha versão” faz uma cópia sua, sem mexer na original.',
      'Tudo o que você cria fica em “Minhas receitas”, na aba “Criações”.',
    ],
    receitaTitulo: 'Na página da receita',
    receitaItens: [
      'Ajuste as porções e as quantidades dos ingredientes acompanham.',
      'O Modo cozinha mostra um passo por vez, com timers para os passos que têm tempo.',
      'Compartilhe o link, avalie com estrelas e um comentário, e veja receitas semelhantes.',
      'Os botões de salvar, de lista de compras e de cardápio também ficam aqui.',
    ],
    salvosTitulo: 'Salvos e coleções',
    salvosItens: [
      'Toque em “Salvar” em qualquer receita. Todas aparecem em “Minhas receitas”, na aba “Salvos”.',
      'Crie coleções (por exemplo “Almoço de domingo”) para organizar. Tirar uma receita de uma coleção não tira dos Salvos.',
      'Em “Salvos”, selecione várias receitas para mandá-las de uma vez para uma lista de compras.',
    ],
    listaTitulo: 'Lista de compras',
    listaItens: [
      'Na receita, “Adicionar à lista de compras” leva os ingredientes nas porções que você escolher. Itens iguais se somam.',
      'Marque o que já comprou, edite quantidades e inclua itens avulsos. Nada some sozinho: limpar a lista é sempre uma ação sua.',
      'Suas listas ficam em “Planejar”, na aba “Listas de compras”.',
    ],
    cardapioTitulo: 'Cardápio da semana',
    cardapioItens: [
      'Em “Planejar”, na aba “Cardápio”, adicione receitas a cada dia e refeição, com o número de porções. Depois dá para mover ou tirar (tirar tem “Desfazer”). No celular, o botão “…” da refeição abre mover, porções e “Cozinhei”.',
      'Refeição sem receita? Anote um texto livre, como “comer fora” ou “sobras”.',
      'Nada no acervo serve? Em “Adicionar”, “Criar receita nova com IA” abre a criação com o pedido pronto; depois de gerar, um toque põe a receita naquela refeição.',
      '“Sugerir com IA” propõe um cardápio a partir dos seus Salvos, das suas criações e, se você quiser, da comunidade. Nada entra até você aceitar.',
      '“Copiar semana anterior” repete a semana passada nas refeições que ainda estão vazias.',
      '“Gerar lista de compras” junta os ingredientes da semana numa lista, nas porções planejadas.',
      'Cozinhou? “Cozinhei” na refeição tira da Despensa o que a receita usou, menos os seus básicos. Dá para desfazer.',
    ],
    despensaTitulo: 'Despensa',
    despensaItens: [
      'Em “Planejar”, na aba “Despensa”, diga o que você tem em casa: vários nomes de uma vez, separados por vírgula. Sem quantidade.',
      'O app mostra as receitas que dá pra fazer agora e as que falta pouco (até 3 ingredientes), com o que falta.',
      '“Tenho o básico” conta os seus básicos (por padrão, sal, água, óleo, azeite e pimenta-do-reino) como já em casa. Dá para desligar, e em “Seus básicos” você troca a lista ou volta ao padrão.',
      '“Pôr o que falta na lista” leva só os ingredientes que faltam para a sua lista de compras.',
      '“Pôr no cardápio” planeja a receita direto da Despensa, no dia e na refeição que você escolher.',
      'Na lista de compras, “Guardar marcados na despensa” passa o que você comprou para a Despensa.',
    ],
    comunidadeTitulo: 'Comunidade',
    comunidadeItens: [
      'Siga cozinheiros que você curte; as receitas deles aparecem em “Explorar”, na aba “Seguindo”. Na aba “Cozinheiros” você encontra quem seguir.',
      'Cada pessoa tem um perfil público com as receitas que publicou.',
      'O sino no topo avisa quando alguém segue você ou avalia uma receita sua.',
    ],
    contaTitulo: 'Conta e preferências',
    contaItens: [
      'No menu da sua conta (seu nome, no topo): perfil público, editar perfil e este guia.',
      'Em “Editar perfil”, salve suas restrições alimentares (só você vê). Elas já vêm marcadas ao criar uma receita, ao pedir uma sugestão de cardápio e ao buscar — e dá para mudar ou tirar em cada pedido.',
      'Em “Editar perfil”, na seção “Seus dados”, baixe uma cópia dos seus dados ou exclua a sua conta.',
      'No menu da sua conta (no celular, no menu do topo) ou no rodapé, troque o idioma (português ou inglês) e o tema claro ou escuro.',
    ],
  },
} as const

/**
 * Shape do catálogo, derivado de `ptBR` mas com as folhas alargadas de literal para `string`.
 * Assim o en-US herda exatamente as MESMAS chaves (paridade garantida pelo compilador) sem
 * ficar preso aos literais em português. As folhas em si continuam literais em `typeof ptBR`
 * para quem lê o catálogo pt-BR.
 *
 * Folhas-ARRAY (ex.: `conversa.placeholders`, exemplos rotativos do input, #104) viram
 * `readonly string[]` em vez de `string` — alargadas no elemento mas mantendo a forma de lista.
 * A paridade de COMPRIMENTO entre locales é exigida pelo teste recursivo (que trata o array
 * como objeto de chaves numéricas), não pelo tipo.
 */
export type Messages = {
  // Uma SEÇÃO de topo costuma ser um objeto de folhas (`{ chave: 'texto' }`); o ramo escalar abaixo
  // libera uma seção que é uma STRING direta (ex.: `unidadeConector: 'de'`), traduzível como folha
  // de topo sem virar `{ k: v }` artificial. Nenhuma seção-objeto existente casa `extends string`,
  // então o ramo é puramente ADITIVO (não muda o tipo das seções atuais).
  [Section in keyof typeof ptBR]: (typeof ptBR)[Section] extends string
    ? string
    : {
        [Key in keyof (typeof ptBR)[Section]]: (typeof ptBR)[Section][Key] extends readonly string[]
          ? readonly string[]
          : string
      }
}
