# Central do Tohr

Site com a agenda das lives do tohr, os reacts do Incentive e o ranking dos covers do Lee Mujin Service: contagem dos artistas e das músicas com mais covers, com fotos dos artistas do Deezer e capas das músicas do iTunes.

## O que tem aqui

```
index.html          a página (HTML) e a lista de estilos e scripts
css/                estilos, um arquivo por área
js/                 código do site, um arquivo por área (+ rules.js)
assets/img/         imagens do site (foto do tohr, logos do Cinefy e da Twitch, ícone do iPhone)
data/               dados iniciais (episódios e grupos sugeridos)
api/                rotas da API (funções da Vercel)
tests/              testes automáticos (npm test)
vercel.json         publicação, cache, backup diário e endereços de compartilhamento
build.mjs           junta e compacta css/ e js/ em dist/ (npm run build)
```

| Arquivo | Para que serve |
| --- | --- |
| `index.html` | A estrutura da página e a lista de estilos e scripts, na ordem em que carregam |
| `css/`, `js/` | Estilos e código do site, um arquivo por área (veja "Estrutura do front-end") |
| `js/rules.js` | Regras usadas pelo site e pelos testes: ordem dos episódios, títulos parecidos, semelhanças entre convidados, gerações |
| `data/seed.json` | Os 83 episódios já contados, para carregar no primeiro acesso |
| `data/seed-groups.json` | Lista sugerida de 48 grupos de K-pop e seus integrantes |
| `assets/audio/` | Trecho de 좋은 날 usado no segredo da IU |
| `assets/img/` | `tohr.jpg` (ícone da aba e logo), `cinefy.png`, `twitch.png`, `incentive.png`, `apple-touch-icon.png` |
| `api/_lib.js` | Conexão com o Redis, senha e validação |
| `api/_backup.js` | Grava os backups no Vercel Blob e mantém os 30 mais recentes |
| `api/_sentry.js` | Envio de erros do servidor ao Sentry (opcional) |
| `api/episodes.js` | Lê e grava os episódios no Redis |
| `api/groups.js` | Lê e grava os grupos e integrantes no Redis |
| `api/artwork.js` | Busca fotos de artistas e convidados no Deezer, capa e prévia das músicas no iTunes, capas dos Reacts do Incentive, e guarda no Redis por 60 dias (com consulta de várias imagens de uma vez) |
| `api/login.js` | Confere a senha de edição |
| `api/settings.js` | Guarda o guia de maratona e a agenda da live; diz se a live está no ar |
| `api/log.js` | Lista das modificações (com a senha) |
| `api/polls.js` | Enquetes e cards: listar e votar (público); criar, editar, encerrar e excluir (com a senha) |
| `api/_log.js` | Descreve e grava cada modificação |
| `api/backup.js` | Lista, cria e restaura backups (com senha) |
| `api/cron-backup.js` | Backup diário automático, chamado pela Vercel |
| `api/config.js` | Configuração pública do site (DSN do Sentry) |
| `api/meta.js` | Prévia dos links compartilhados (`/artista/…`, `/episodio/…`, `/musica/…`, `/live/…`, `/retrospectiva/…`) |
| `api/og.js` | Imagem dos cards para compartilhar |
| `api/youtube.js` | Acha o vídeo do episódio no YouTube e lê os capítulos (com a senha; precisa de `YOUTUBE_API_KEY`) |
| `api/_year.js` | Números da retrospectiva do ano (usado pelo card e pela prévia do link) |
| `tests/` | Testes automáticos (`npm test`) |
| `overlay/` | Tela para o OBS (veja "Tela para o OBS") |
| `vercel.json` | Publicação (`npm run build` → `dist/`), cache dos arquivos, backup diário (09:00 UTC = 06:00 em Brasília) e endereços de compartilhamento |
| `build.mjs` | Junta e compacta estilos e scripts para publicar (veja "Estrutura do front-end") |

Qualquer pessoa com o link pode **ver** o ranking. Para **cadastrar, editar, importar ou trocar imagem** é preciso a senha definida em `APP_PASSWORD`.

## Publicar na Vercel

1. **Suba a pasta para um repositório no GitHub.** Ou, sem GitHub, rode `npx vercel` dentro da pasta e responda às perguntas.
2. **Importe o repositório na Vercel** (Add New → Project). Em *Framework Preset* escolha **Other** e deixe os comandos em branco: o `vercel.json` já diz para rodar `npm run build` e publicar a pasta `dist/`.
3. **Crie o banco:** no projeto, abra **Storage → Create Database → Upstash for Redis** (plano grátis) e conecte ao projeto. A Vercel cria sozinha as variáveis de conexão. O app reconhece `KV_REST_API_URL`/`KV_REST_API_TOKEN`, `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN`, as mesmas com prefixo (por exemplo `STORAGE_KV_REST_API_URL`) e também `REDIS_URL`. Se nenhuma existir, o site mostra o aviso "O banco de dados não está conectado" e não deixa salvar.
4. **Defina a senha:** em **Settings → Environment Variables**, crie `APP_PASSWORD` com a senha que você quiser.
5. **Faça um novo deploy** (Deployments → ⋯ → Redeploy), para as variáveis valerem.
6. Abra o site, clique em **Entrar para editar**, digite a senha e use **Carregar os episódios já contados**.

## Estrutura do front-end

Você edita os arquivos separados de `css/` e `js/`, e o `index.html` carrega um por um, então a pasta funciona como está (útil para testar). Para os visitantes, a Vercel roda **`npm run build`** antes de publicar (`build.mjs`):

- junta os estilos e os scripts, na ordem do `index.html`, em um arquivo de cada e compacta os dois (esbuild);
- dá a eles um nome com um código do conteúdo (`build/app.<código>.js`), que muda a cada versão. Por isso o navegador pode guardá-los por **1 ano** (`headers` no `vercel.json`): uma versão nova tem outro nome e é baixada de novo;
- grava tudo em `dist/` (o `index.html` reescrito, os dois arquivos, `assets/` e `data/`), que é a pasta publicada (`outputDirectory`). As rotas de `api/` não mudam.

Imagens e áudio ficam guardados por 1 dia (com atualização em segundo plano por mais 7), e `data/` por 1 hora. A biblioteca de planilha (SheetJS, ~900 KB) só é baixada quando alguém importa ou exporta. O GitHub Actions também roda o `npm run build`, então um erro de digitação que quebre a junção aparece antes de publicar.

**Estilos (`css/`)**, nesta ordem (a ordem importa para a cascata):

| Arquivo | Conteúdo |
| --- | --- |
| `base.css` | Cores e temas, layout (barra lateral e coluna principal), controles |
| `ranking.css` | Tabela do ranking, avatares, cartões de episódio |
| `forms.css` | Formulário de episódio, grupos, planilha |
| `artist.css` | Página do artista |
| `conexoes.css` | Conexões, gerações, gráficos, mapa da comunidade, explorador |
| `extras.css` | Card do artista, logo, "voltar ao topo", compartilhar, página do convidado, revisão de dados |
| `agenda.css` | Agenda da live, Reacts do Incentive, folha da semana (PDF e imagem) |

**Scripts (`js/`)**: são scripts comuns (não módulos), que compartilham as mesmas variáveis globais (`state`, `$`, `esc`, `toast`...). Por isso a **ordem no `index.html` importa**: um arquivo só pode *executar na hora* código de arquivos carregados antes dele. Antes deles carrega `js/rules.js` (as regras, também usadas pelos testes). Funções chamadas depois (num clique, num `fetch`) podem estar em qualquer arquivo. O `main.js` vem por último e é ele que inicia o app.

| Arquivo | Conteúdo |
| --- | --- |
| `rules.js` | Regras puras (sem DOM), também usadas pelos testes; ficam em `globalThis.MujinRules` |
| `monitoring.js` | Sentry e Vercel Web Analytics |
| `spreadsheet.js` | Leitura da planilha (SheetJS) |
| `core.js` | Utilitários (`$`, `esc`, `toast`...), `state`, acesso às APIs, login, dados derivados (contagens) |
| `share.js` | Ajudantes de compartilhar: copiar imagem, janelinha do X/Telegram, baixar arquivo |
| `panels.js` | Minimizar/expandir quadros e cards de episódio (Compacto) |
| `favorites.js` | Episódios favoritos (estrela e filtro Favoritos) |
| `render.js` | `render()`, ranking (filtros, períodos, paginação) e lista de episódios |
| `form.js` | Formulário de episódio |
| `import.js` | Importar planilha |
| `artwork.js` | Fotos e capas (Deezer / iTunes) e prévias de áudio |
| `changelog.js` | Quadro Modificações (Planilha) |
| `polls.js` | Página Enquetes |
| `backup-export.js` | Backups, exportar planilha, tema claro/escuro |
| `wikidata.js` | Busca de grupos e integrantes no Wikidata |
| `groups.js` | Aba Grupos: quem já foi ao programa, formulário do grupo, busca automática de integrantes |
| `groups-auto.js` | Grupos criados sozinhos a partir do nome do convidado |
| `artist.js` | Página do artista e nomes duplicados |
| `conexoes.js` | Linha do tempo do artista e aba Conexões |
| `youtube-fill.js` | "Puxar do YouTube" no cadastro de episódio |
| `episode-songs.js` | Músicas do artista no formulário, títulos parecidos, foto do grupo |
| `conexoes-events.js` | Cliques e mudanças da aba Conexões e das gerações |
| `graph.js` | Gráfico de conexões (d3) |
| `community-map.js` | Mapa da comunidade |
| `explorer.js` | Explorador musical |
| `episode-tools.js` | Títulos oficiais, reordenar músicas, filtro de autocovers |
| `marathon.js` | Guia de maratona e grupo x grupo |
| `reveal.js` | Revelação do ranking (▶ Ranking em cada episódio) |
| `ui-extras.js` | Menu dos convidados, juntar músicas, card do artista, "voltar ao topo", compartilhar |
| `guest.js` | Novo episódio (rascunho), página do convidado, revisão de dados |
| `agenda.js` | Agenda da live: calendário da semana, editor, status da live, eventos da aba |
| `agenda-reacts.js` | Reacts do Incentive (cards com pôster e andamento) |
| `agenda-export.js` | PDF, imagem da semana e compartilhar (X, Telegram) |
| `easter-iu.js` | Segredos da IU (veja "Segredos da IU") |
| `search.js` | Busca global (Ctrl+K) |
| `main.js` | Navegação entre abas, rotas, eventos gerais e início do app |

Para adicionar um arquivo novo, crie em `js/` e inclua um `<script src="/js/...">` no `index.html` antes do `main.js` (um estilo novo: `<link rel="stylesheet" href="/css/...">` junto dos outros). O `build.mjs` acha os arquivos pelo próprio `index.html`, não é preciso mexer nele.

## Grupos de K-pop

A aba **Grupos** mostra, para cada grupo, quais integrantes já foram ao programa (✓). O app reconhece o grupo pelo começo do nome do convidado: "IVE Rei" marca a Rei no IVE, e "NMIXX" sozinho conta como o grupo inteiro.

- **Mais de um convidado:** separe com `&` ou vírgula. "fromis_9 Hayoung & Jiwon" marca as duas no fromis_9, e "IVE Leeseo & ITZY Yeji" marca uma em cada grupo.
- **Primeiro acesso:** entre com a senha e clique em **Carregar grupos sugeridos**. Grupos com "lista incompleta" só têm os integrantes que já apareceram. Complete em **Editar grupo**.
- **Nomes diferentes:** variações pequenas de grafia são aceitas ("Heesung" e "Heeseung"). Se o grupo tiver outro nome, cadastre em "Outros nomes" (por exemplo "(G)I-DLE" para i-dle).
- **Grupos criados sozinhos:** ao salvar um episódio com convidado como "ILLIT Wonhee & IVE Liz", o app separa os convidados e confere cada grupo. O IVE já existe e fica como está. O ILLIT não existe, então o app confirma no [Wikidata](https://www.wikidata.org) que é um grupo coreano, cria o grupo com os integrantes atuais e já marca a Wonhee. Funciona também com nomes de mais de uma palavra ("Girls' Generation Taeyeon"). Se o grupo já estiver cadastrado com outro nome (SNSD), o nome novo entra em "Outros nomes" em vez de criar um grupo repetido. Solistas não viram grupo. O mesmo acontece depois de importar uma planilha. Para os convidados que já estavam cadastrados, use **Procurar e criar os grupos automaticamente** em "Convidados sem grupo".
- **Busca automática de integrantes:** ao criar um grupo (inclusive pelo botão "Criar grupo" dos convidados sem grupo) ou ao completar uma lista incompleta, o app busca os integrantes no [Wikidata](https://www.wikidata.org) e preenche o formulário. Ex-integrantes ficam de fora, e dados conflitantes aparecem para você conferir. Nada é salvo antes de você revisar e clicar em Salvar. O botão **Buscar integrantes** repete a busca, e "Não é este grupo?" troca o resultado.
- **Outros nomes:** cada integrante pode ter outros nomes entre parênteses, como `DK (Lee Seok-min, Dokyeom)`. O ✓ reconhece qualquer um deles no nome do convidado.
- **Marcar à mão:** clique no quadradinho de quem foi num episódio que não está na contagem.
- Convidados que não pertencem a nenhum grupo cadastrado aparecem em **Convidados sem grupo**, com um botão para criar o grupo.
- Os grupos entram nos backups diários.

## Agenda da live

A aba do navegador mostra a foto do tohr (`assets/img/tohr.jpg`) e o título "Agenda · Central do Tohr" na aba Agenda. No menu lateral, "Assista os reacts em: tohr | Cinefy" usa a logo do Cinefy (arquivo `assets/img/cinefy.png`). Abaixo dele fica **Assista a live em: tohr | Twitch**, com a logo da Twitch (arquivo `assets/img/twitch.png`) e uma bolinha: **vermelha** quando o canal está ao vivo de verdade e **cinza** quando está offline. O site confere a cada 2 minutos pela rota `/api/settings?live=1`, sem precisar de chave da Twitch (usa a imagem de prévia da live, que só existe com o canal no ar, e o DecAPI como reserva). Na aba Agenda, o aviso do topo também usa isso: mostra "Ao vivo agora" mesmo fora do horário previsto e avisa quando é horário de live mas o canal ainda está offline.

A aba **Home e Agenda** (título "Home") substitui a planilha "Calendário Live do Tohr". O site abre nela: no topo do menu ficam a marca "Live do Tohr" e a Agenda, e abaixo, no grupo "Lee Mujin Service", as abas dos covers (Ranking, Episódios, Grupos, Conexões, Planilha). Ela não mostra os números nem os avisos dos covers. Ela mostra:

- **Ao vivo agora / Próxima live:** "Ao vivo agora" (e o dia em vermelho) segue o status real do canal na Twitch, o mesmo da bolinha do menu lateral; no horário previsto com o canal offline aparece "Horário da live", sem vermelho. A próxima live é calculada sempre no horário de Brasília, seja qual for o fuso de quem abre. Uma live que termina "00h" acaba à meia-noite do dia seguinte. Tem o botão **Assistir na Twitch**.
- **A semana:** um quadro por dia, com horário e conteúdos. O dia de hoje fica destacado, os que já passaram ficam apagados e o dia com live em andamento fica em vermelho. Linhas que começam com `Gameplay:`, `Anime:`, `K-Drama:`, `Filme:`, `Série:` ou `*publi` ganham ícone, e animes, doramas e filmes que estão na lista de conteúdos mostram o episódio em que parou. "Lee Mujin Service" leva à aba Episódios.
- **Histórico dos Reacts:** cada conteúdo guarda quando começou, quando terminou e quando o andamento mudou pela última vez. O card mostra "Visto por último ontem" ("Jogado por último…" nos jogos) ou "Terminou em 30/10". O botão **Histórico** abre:
  - **Filtros:** período (**Semana** e **Mês**, com ‹ › para voltar às anteriores, 12 meses, cada ano ou tudo), tipo (Anime, K-drama, Filme, Jogo…) e, clicando numa barra do gráfico, um dia ou mês só (clique de novo para voltar). Em Semana e Mês o gráfico mostra um dia por barra: a contagem por dia (`seenD`) guarda os últimos 1000 dias com episódios e começou agora, então episódios de antes só aparecem em 12 meses, ano e tudo;
  - **Resumo do período:** episódios vistos, conteúdos assistidos, finalizados, tempo médio até terminar e o mais visto;
  - **Gráfico** de episódios por mês, ou por dia em Semana e Mês (passe o mouse para ver quais);
  - **Listas** "Em andamento" e "Finalizados", com busca pelo nome e ordem (mais recentes, mais episódios, A–Z); cada item tem a cor do tipo, o episódio em que parou e os episódios vistos no período;
  - **Exportar imagem**, que sai com os filtros escolhidos (escritos abaixo do título).
  As datas são registradas sozinhas ao salvar (+1 ep., Finalizado, Editar). Conteúdos de antes disso ganham data quando o andamento muda, ou à mão nos campos "Começou em" e "Terminou em" do formulário. Se o episódio voltar para um número menor (um +1 ep. por engano), a contagem do mês desconta; e o campo "Episódios vistos em mês/ano" do formulário corrige a contagem do mês à mão.
- **Avisar quando começar:** botão com sino no aviso do topo da Agenda. Depois de permitir as notificações, o navegador avisa quando a live começar (o site confere a cada 2 minutos). Funciona com o site aberto, mesmo em outra aba; fica salvo só naquele navegador. Clique de novo para desligar.
- **Exportar imagem:** gera um PNG com a mesma folha do PDF (semana, reacts em andamento e links). No computador abre uma janelinha com a prévia e a imagem **já copiada**: em **Postar no X** ou **Enviar no Telegram** a janela do post abre com a legenda pronta e é só colar a imagem com Ctrl+V (⌘+V no Mac). Nenhum site consegue anexar a imagem sozinho no post de outro site, então esse Ctrl+V é o único passo manual. Também há **Copiar imagem** e **Baixar imagem**. Se o navegador não deixar copiar na hora, a imagem é copiada ao clicar num dos botões. No celular abre a tela de compartilhar (WhatsApp, X, Telegram, Instagram, Salvar imagem). A biblioteca que desenha a imagem (html2canvas) só é carregada quando você clica.
- **Compartilhar o dia:** o ícone de compartilhar em cada dia com live abre **Postar no X**, **Enviar no Telegram** e **Copiar texto**, com o texto "LIVE ON 🔴", os conteúdos do dia (um por linha) e twitch.tv/tohr. No X a lista é cortada se passar de 280 caracteres. No computador, o X e o Telegram abrem numa janela pequena por cima do site, já com a mensagem escrita (é só clicar em Postar/Enviar); no celular abrem numa aba nova ou no aplicativo. Se o navegador bloquear a janela, aparece um aviso com o botão **Abrir no X** (ou Telegram), que abre a mensagem pronta numa aba; para não ver mais o aviso, permita pop-ups do site no ícone de bloqueio da barra de endereço.
- **Exportar PDF:** monta uma folha A4 deitada com a semana, os reacts em andamento e os links, e abre a janela de impressão do navegador. Escolha "Salvar como PDF" (no celular: Compartilhar → Imprimir → Salvar PDF). O arquivo já vem com o nome "Lives do Tohr 26-10 a 01-11".
- **Conteúdos da live e Reacts do Incentive** (a antiga aba "Conteúdos Incentive"): um card por conteúdo, com capa, andamento, episódio em que parou e uma barra de progresso quando o total de episódios é conhecido. **Ordenar** por andamento, visto/jogado por último, iniciado por último, iniciado primeiro, terminado por último, nome (A–Z) ou mais avançado; **Exibir** em **Páginas** (12 por página, com 1 2 3 ‹ ›), **Lista com rolagem** (uma caixa que rola) ou **Todos**. As duas escolhas ficam salvas no navegador. Clicar na capa ou no nome abre a **página do conteúdo** (`#conteudo/<id>`, com link para copiar): capa, andamento e progresso, as datas (começou, visto/jogado por último, terminou ou dropado), episódios contados, o botão **Abrir a ficha** (AniList, TVmaze, iTunes ou Steam), **Lives em que apareceu** (a semana atual e todas as do Arquivo de agendas, com o dia, o horário e o episódio previsto) e **Episódios vistos por mês**; com a senha, **Editar**. A busca do site também abre essa página. O andamento **Dropado** (no formulário de editar) mostra "Parou em …" e "Dropado em dd/mm", com a capa em cinza. Filtro por andamento (Vendo/jogando, Não iniciado, Pausado, Finalizado, Dropado; no card aparece "Vendo" ou, para jogos, "Jogando") e por tipo. Clicar na capa abre a ficha (AniList, TVmaze, iTunes ou Steam).
- **Links da live e canais oficiais.**
- **Arquivo** (ao lado de Exportar PDF): todas as semanas que a agenda já mostrou, da mais nova para a mais antiga, cada uma com os dias de live e os conteúdos (clique na semana para abrir ou fechar). A busca procura em todas as semanas ("quando ele jogou tal jogo?") e mostra em quantas lives o conteúdo apareceu, a primeira e a última, com o dia e o horário de cada uma. O servidor guarda a semana cada vez que a agenda é salva (a última versão de cada semana) em `mujin:agarchive`, pela rota `/api/settings?archive=1`. Com a senha, **Recuperar semanas dos backups** traz as semanas que ainda estão nos backups diários (os últimos 30 dias).

Com a senha:

- **Editar semana:** horário de começo e fim, "Sem live" e os conteúdos de cada dia, um item por vez: escolha o tipo (Quadro, Gameplay, Anime, K-Drama, Filme, Série, Reality, Publi ou Outro), digite o nome (com sugestões dos conteúdos já usados) e use ↑ ↓ × para reordenar ou remover. Enter cria o próximo item, e um nome que está nos Reacts do Incentive já ganha o tipo certo. Em Anime, K-Drama, Série, Reality e Outro aparece o campo **Ep.** para o episódio daquela live (um número ou vários, como `94-96`); a dica cinza é o episódio seguinte ao que parou. Na semana ele aparece em azul, no lugar do "parou em". **Começar a próxima semana** avança as datas sete dias e pergunta se você quer limpar os conteúdos ou mantê-los para ajustar (os horários continuam). **Limpar tudo** apaga os conteúdos de todos os dias (pede um segundo toque) e **Limpar dia** apaga só os daquele dia. Nada disso é gravado antes de **Salvar semana**, e **Cancelar** desfaz. Escolher outra data em "Segunda-feira da semana" alinha a semana inteira.
- **Agendar publicação:** no fim de "Editar semana", **Publicar** tem **Agora** ou **Agendar para** um dia e hora (Brasília; a sugestão é o domingo antes da semana, ao meio-dia). A semana agendada fica guardada à parte (`agsched`) e só quem edita a vê: um aviso acima da semana mostra quando ela publica, com **Ver e editar** e **Cancelar agendamento**. A primeira visita depois do horário publica a semana (troca só a semana; links e Reacts continuam como estão), e isso aparece em Modificações como "Agenda publicada no horário agendado", com desfazer. Agendar outra semana substitui a anterior.
- **Jogos:** em vez do episódio, o formulário pede o **Progresso em %** (0 a 100). O card mostra "45% concluído" com a barra, e o botão **+5%** avança de 5 em 5; ao chegar em 100% o jogo vai para "Finalizado".
- **Reacts do Incentive:** **+1 ep.** avança um episódio em quem está em "Vendo/jogando", **✓ Finalizado** marca como finalizado com um toque (e **↺ Reabrir** volta para "Vendo/jogando"), **✎ Editar** abre o formulário, e "Excluir" pede um segundo toque para confirmar. Se a capa ou o total de episódios vierem errados, informe um link de imagem ou o total em ✎ Editar.

As capas são buscadas sozinhas pela rota `/api/artwork?poster=1` (AniList para animes, TVmaze para doramas, séries e realities, iTunes para filmes, com AniList para filmes de anime, e Steam para jogos; para filmes e jogos que não estão nesses lugares, como os da Nintendo, a capa vem da Wikipédia em inglês; títulos em português, como "Os Vingadores (2012)", são achados pelo Wikidata, que liga o nome em português ao artigo em inglês, conferindo o ano) e ficam guardadas no Redis por 60 dias. Quando nada é encontrado, o card mostra o nome sobre um fundo colorido.
- **Editar links:** um por linha, no formato `Nome | https://endereço`.

Até a primeira vez que algo for salvo, a aba mostra os dados copiados da planilha (semana de 26/10 a 01/11/2026). A partir daí tudo fica no banco, pela rota `/api/settings`, e entra nos backups.

## Organizar a página da Agenda

A semana tem o título **Agenda** em destaque, separado dos blocos de cima.

A Agenda é feita de blocos: **Aviso da live**, **Links da live e canais oficiais**, **Vídeos novos nos canais**, **Programação especial**, **Semana** e **Reacts do Incentive**. Com a senha, **Organizar página** (no topo da página, à direita, acima de "Agenda, vídeos e links do Tohr") lista os blocos: arraste uma linha (no computador) ou use ↑ ↓ para mudar a ordem, e desmarque **Mostrar** para esconder um bloco de quem visita (a Semana sempre aparece). A página logo abaixo já mostra como fica, com cada bloco contornado e com o nome; nada é gravado antes de **Salvar** (**Cancelar** desfaz, **Voltar ao padrão** volta à ordem original). Quem edita continua vendo os blocos escondidos, apagados e com o aviso "Escondido de quem visita", para poder mexer neles. Fica em `/api/settings` (`aglayout`) e aparece em Modificações, com desfazer. Código em `js/agenda-layout.js`.

## Vídeos novos nos canais (Agenda)

Um banner abaixo dos links da live com os vídeos mais recentes dos canais do YouTube, para divulgar: miniatura com a duração, título, canal e "há 2 dias", com os selos **NOVO** (últimas 48 h), **AO VIVO** e **Destaque**. Cada card abre o vídeo no YouTube; embaixo ficam os canais com **Inscreva-se** (abre a página do canal já pedindo a inscrição). No computador as setas ‹ › passam os vídeos; no celular é só arrastar.

Com a senha, **Configurar**: ligar/desligar, título, os canais (os do YouTube que estão nos links da live já aparecem marcados; outros com `@canal | Nome`), vídeos por canal (1 a 4), no máximo (3 a 20), **Lado a lado no computador** (2 a 6 vídeos; no tablet e no celular continua do tamanho de antes), **Carrossel automático** (passa uma página por vez a cada 4, 6, 8 ou 12 s quando há mais vídeos do que cabem, volta ao começo no fim, com bolinhas de página; pausa com o mouse em cima, ao tocar e com a aba em segundo plano), **Incluir Shorts** (vídeos de até 1 minuto; fora por padrão) e até 6 vídeos **Em destaque** (links), que aparecem primeiro. Estreias marcadas ficam de fora. Os vídeos vêm da API do YouTube com a mesma chave `YOUTUBE_API_KEY` do preenchimento dos episódios (sem a chave, só quem edita vê o quadro, com o aviso) pela rota pública `/api/youtube?latest=1`, guardados por 20 minutos (gasta poucas unidades da cota: o canal é procurado uma vez por mês). A configuração fica em `/api/settings` (`ytpromo`) e aparece em Modificações, com desfazer. Código em `js/agenda-yt.js` e `api/_ytpromo.js`; testes em `tests/ytpromo.test.mjs`.

## Programação especial (Agenda)

Banners acima da semana para eventos especiais (MAMA, lançamento de um jogo, aniversário…). Com a senha, **+ Programação especial** cadastra: tipo (premiação, lançamento de jogo, show/comeback, maratona, aniversário, evento da comunidade ou outro, cada um com cor e ícone), título, descrição, data (e **Até o dia**, para eventos de vários dias: os horários valem para cada dia e o selo aparece em todos), horário de início e fim (Brasília), onde, selo curto para o dia, cor própria, imagem de fundo (**Enviar imagem** do computador ou do celular, que o navegador reduz para até 1600 px antes de mandar e o servidor guarda no Vercel Blob, ou junto do evento se o Blob não aceitar; **Buscar capa** para jogos e filmes; ou **Colar link**), até 3 botões (links https ou do próprio site começando com `#`, por exemplo `#enquetes` para votar) e quantos dias antes o banner aparece. Ele some sozinho quando o evento acaba. Em **Publicação**, **Agendar para** um dia e hora deixa o banner escondido de quem visita até esse momento (o servidor nem o envia); quem edita vê o banner com o selo amarelo "Agendado · publica em…".

- Contagem regressiva (dias/horas/min; no celular fica na linha da data) e "Ao vivo agora" durante o evento.
- Com a senha, **Exibição** (ao lado de **+ Programação especial**) escolhe como os banners aparecem para todo mundo: **Empilhados** (um embaixo do outro) ou **Carrossel automático**, que mostra um por vez e troca sozinho a cada 5, 8, 12 ou 20 s, com setas e bolinhas para navegar. A troca pausa com o mouse em cima, ao tocar no celular, com a aba em segundo plano e para quem pediu menos animação no sistema. A escolha vai para Modificações e pode ser desfeita. Cada visitante pode esconder um banner (×), e isso fica só no navegador dele.
- O dia do evento ganha destaque e um selo na semana.
- **Compartilhar** gera uma imagem do evento (mesma janela das outras imagens), com a capa do evento de fundo quando houver; na janela dá para trocar o fundo (**Cores do tipo**, **Capa do evento** ou **Outra imagem…**, só para aquele card) e **Escurecer** pouco, médio ou muito.
- Opções por evento: **Mostrar no Exportar imagem / PDF da semana** (faixa no topo da folha e o dia destacado, para eventos daquela semana ou dos 7 dias seguintes), **Faixa no topo de todas as abas no dia** e **Site com a cor do evento no dia** (não muda no modo UAENA).

Fica salvo em `/api/settings` (`specials`) e aparece em Modificações, com desfazer. Código em `js/agenda-special.js`; testes em `tests/favorites.test.mjs`.

## Página do artista

Abra um artista no ranking e clique em **Abrir a página de…** (ou clique no nome de um artista na aba Episódios ou em Conexões). A página tem endereço próprio (`#artista/Nome`), então dá para mandar o link para alguém. Ela mostra:

- total de covers (principal e feat), episódios, músicas diferentes, convidados diferentes, primeira e última vez;
- uma linha do tempo com todos os episódios, marcando onde o artista aparece. Por padrão vai do Ep. 1 ao último, em ordem numérica (Ep. 2 vem antes do Ep. 10, que vem antes do Ep. 186). Também dá para ver em ordem decrescente, pela data do vídeo ou na ordem em que você assistiu. Episódios especiais, sem número, ficam no fim;
- as músicas cantadas, com prévia e quem cantou cada uma;
- quem cantou o artista, por convidado ou por grupo.


**Gerar card:** na página do artista, o botão **Gerar card** mostra a imagem de compartilhamento (1200×630): foto, nome, covers, episódios e posição no ranking, as três músicas mais cantadas e quem cantou. O botão vira **Fechar card**, e o × ou a tecla Esc também fecham. Dá para **baixar a imagem**, **compartilhar** (no celular, manda a imagem direto para o app) ou **copiar o link** `central-do-tohr.vercel.app/artista/Nome`, que mostra o card como prévia no WhatsApp, Discord e X. A imagem vem de `/api/og`, que roda no Edge da Vercel com `@vercel/og` **1.0.1** (fixo de propósito: as versões 1.0.2 e 1.0.3 importam módulos do Node e quebram no Edge com `FUNCTION_INVOCATION_FAILED`). No computador, **Gerar card** abre a mesma janelinha dos outros cards, com a imagem já copiada e os botões **Postar no X** e **Enviar no Telegram**.
**Outros nomes (alias):** com a senha, **+ Outro nome (alias)** na página do artista guarda outros nomes dele, separados por vírgula (por exemplo `아이유, Lee Ji-eun` para IU). Nos episódios, um cover escrito com um desses nomes conta como o artista no ranking, na página dele, nas conexões e na busca, sem mudar nada nos episódios; `#artista/아이유` abre a página de IU. Quem visita vê "Outros nomes" na página. No cadastro de episódio, digitar um outro nome deixa o campo lilás e avisa de quem ele é. Um nome só pode ser de um artista. Fica em `/api/settings` (`artistaliases`) e aparece em Modificações (área Artistas), com desfazer.

## Conexões (quem canta quem)

A aba **Conexões** cruza convidados e artistas. Por padrão cada convidado conta separado, como foi ao programa: "IVE Liz & ILLIT Wonhee" são dois convidados, e o mesmo integrante escrito de dois jeitos continua sendo um só. O botão **Por grupo** junta os integrantes de um grupo cadastrado (IVE Rei e IVE Liz viram IVE). A escolha fica salva e vale também para "Quem cantou" na página do artista.

- **Artistas que mais convidados escolheram:** quantos convidados diferentes cantaram cada artista, que é diferente de ter mais covers.
- **A mesma música, convidados diferentes:** músicas repetidas em episódios diferentes.
- **Convidados com gosto parecido:** pares que cantaram pelo menos 2 artistas em comum.

Filtros (combinam entre si): **Grupo**, **Geração** e **Convidado**.

- **Mesma música × mesmo artista:** nos pares, ♪ marca a mesma música cantada em episódios diferentes, e "mesmo artista, músicas diferentes" aparece separado. Um dueto num mesmo episódio aparece como "cantaram juntos" e não conta como gosto parecido.
- **Grupo escolhido:** aparece o quadro **Semelhanças entre os integrantes**, com uma tabela de afinidade (quantas músicas e artistas cada par tem em comum), os pares com mais afinidade, os artistas que vários integrantes cantaram e quem do grupo ainda não tem covers registrados.
- **Geração:** calculada automaticamente pelo ano de estreia dos grupos (veja **Gerações** abaixo). Com gerações, o filtro **Geração** funciona, os pares podem ser vistos só da mesma geração ou só entre gerações diferentes, cada convidado mostra a geração ao lado do nome e o quadro **Por geração** conta convidados e músicas. Solistas e grupos sem ano de estreia entram em "Sem geração".
- **Explorador:** busque por integrante, artista ou música. Um integrante abre o mapa dele; um artista ou uma música mostra quem cantou, para você escolher por onde começar. Escolha um integrante e veja o mapa das conexões dele: quem cantou as mesmas músicas (à esquerda), os artistas originais que outros convidados também cantaram (no alto) e os grupos com mais afinidade (à direita). Linha mais grossa significa mais em comum. Clicar numa ligação, no mapa ou nas listas, abre os **episódios que comprovam** a relação. Clicar no episódio leva até ele na aba Episódios, e "Explorar a partir de…" troca o integrante do centro. Afinidade de grupo: cada música igual vale 2 e cada artista em comum com músicas diferentes vale 1. Duetos no mesmo episódio aparecem como "juntos" e não contam.
- **Grupo × grupo:** escolha dois grupos (por exemplo NMIXX × IVE) e veja a semelhança em %, as músicas iguais e os artistas em comum, cada um com os episódios e quem cantou, além de quantos artistas só um dos dois cantou. Abaixo fica a lista **Gêmeos musicais**, com os pares de grupos de repertório mais parecido. Clique num par para comparar. Cada grupo soma tudo o que os integrantes cantaram. A semelhança é o que os dois têm em comum (em episódios diferentes) dividido por todos os artistas que os dois já cantaram.
- **Mapa de comunidades** (primeiro modo do Grafo): um mapa no estilo dos mapas de público feitos no Gephi. Cada artista original é um círculo do tamanho do número de convidados que o cantaram. Dois artistas ficam ligados (linha curva, mais grossa quando há mais em comum) quando os mesmos convidados cantaram os dois. As cores são comunidades encontradas pelo método de Louvain: grupos de artistas escolhidos pelas mesmas pessoas. A legenda dá nome a cada comunidade pelos três maiores e mostra a % de internacionais; clicar nela destaca a comunidade. O painel mostra as **pontes** (quem tem as ligações mais espalhadas entre as comunidades), e clicar num ponto lista os mais ligados, com os convidados em comum. Em "Mapa de" dá para trocar para **convidados** (ligados quando cantaram os mesmos artistas). Os filtros Grupo, Geração e Convidado também valem aqui. Uma **comunidade** é um grupo de artistas escolhidos juntos pelos mesmos convidados com mais frequência do que o acaso explicaria; artistas que quase todo mundo canta pesam menos. A legenda mostra quanto das ligações de cada comunidade fica dentro dela, e o quadro “Como ler” mostra a modularidade (o quanto a divisão é clara). Convidados que só foram juntos ao programa (um trio no mesmo episódio) contam como uma escolha só. Todos os grafos têm um quadro **Como ler**, com a pergunta que o grafo responde e o que cada marca significa; ele pode ser fechado e a escolha fica salva.
- **Grafo:** três modos, cada um responde uma pergunta. **Artistas em comum**: os artistas originais mais cantados são círculos (quanto maior, mais convidados cantaram), e só aparecem como ponto os convidados que cantaram dois ou mais desses artistas, ou seja, quem liga um artista ao outro. Quem cantou um só artista vira "+N" no círculo. **Gosto parecido**: só convidados, ligados quando cantaram a mesma música (linha grossa) ou artistas em comum (linha fina). **Um artista**: o artista no centro, as músicas dele num anel e quem cantou cada uma no anel de fora. Os nomes nunca se sobrepõem: os menos importantes somem e voltam ao aproximar. Passar o mouse ou tocar num ponto acende as ligações dele. "Cor por geração" pinta os convidados pela geração. "Achar no grafo" localiza e centraliza um ponto. Em **Mostrar** dá para escolher **Todos os artistas** (ou todos os pares), e **Todos os convidados** mostra também quem cantou um só artista, em vez do "+N". Afastado, os nomes continuam legíveis e só os que cabem aparecem.

## Gerações

A geração de cada grupo é **calculada pelo ano de estreia**. Os intervalos ficam num lugar só, `config.generations` em `js/rules.js`, e podem ser mudados sem mexer no resto:

| Geração | Estreia |
| --- | --- |
| 1ª | 1992–2002 |
| 2ª | 2003–2011 |
| 3ª | 2012–2017 |
| 4ª | 2018–2022 |
| 5ª | 2023 em diante |

- **Ano de estreia:** cada grupo tem o seu, com a origem registrada (Wikidata ou digitado à mão). Em **Conexões → Listas → Gerações dos grupos**, o botão **Buscar anos de estreia no Wikidata** procura o ano dos grupos que ainda não têm: o início das atividades (P2031) ou, sem ele, a data de fundação (P571). Cada ano aparece com o link para o item do Wikidata, e nada é salvo antes de você aceitar. Também dá para digitar o ano na tabela ou em **Editar grupo**. "Buscar integrantes" também traz o ano.
- **Sem ano válido:** o grupo fica "não classificado".
- **Correção à mão:** em **Editar grupo** ou na tabela, escolha a geração e escreva a justificativa. A correção nunca é trocada pelo cálculo, e a tabela mostra as duas ("à mão (calculada: 4ª)"). Na lista de grupos, a geração à mão aparece com ✎.
- **Integrantes:** herdam a geração do grupo. Uma pessoa em mais de um grupo só é reconhecida como a mesma pelo **id do Wikidata** (salvo quando os integrantes vêm de "Buscar integrantes"), nunca por nome parecido. Nesse caso ela aparece uma vez só, com todas as gerações ("3ª/4ª"), e entra no filtro de cada uma.
- **Solistas:** ficam sem geração.
- **Episódios:** a geração nunca vem do episódio em que a pessoa apareceu no programa.
- **Migração:** a geração digitada à mão na versão anterior passa a valer como correção à mão, com a justificativa "Definida à mão antes da classificação automática". Nada é apagado.

Onde aparece: filtros e quadro **Por geração** em Conexões, selos ao lado dos convidados (listas, grafo, explorador, "Quem cantou"), página do artista (geração e estreia, quando o artista é um grupo cadastrado), linha do tempo ("Quem cantou, por geração" e geração em cada episódio) e lista de grupos.

## Cadastro de episódio: músicas do artista

Ao clicar no campo **Música**, abre uma lista com as músicas do artista daquela linha que já estão cadastradas. Digitar filtra a lista, as setas e o Enter escolhem, e o Esc fecha. Se a música não estiver lá, a última opção, **Cadastrar título novo**, usa o que você digitou. Trocar o artista troca a lista.

Se um título novo parecer um erro de digitação de uma música já cadastrada **do mesmo artista** ("Hug Mee" e "Hug Me"), o app avisa antes de salvar e você escolhe entre **Usar** o título existente ou **É outra música**. Nada é trocado sem você confirmar.

Se a música ainda não foi cantada no programa, a lista também mostra o **título oficial** da faixa (♫), buscado no Deezer (e no iTunes, se precisar) só entre as músicas daquele artista. Isso evita erros de digitação. A busca começa sozinha quando você para de digitar e fica guardada por alguns dias.

Para mudar a ordem das músicas, use **↑** e **↓** na linha (ou Alt+↑ / Alt+↓ com o cursor na linha). Os feats vão junto com a música.

## Revelação do ranking

Cada episódio tem o botão **▶ Ranking**, que abre uma tela cheia escura (boa para mostrar na live): primeiro o top 10 de artistas como estava **antes** do episódio, e depois de um segundo as linhas se movem para onde ficaram **depois** dele, com ▲/▼, "novo" e a nova contagem. Os artistas cantados no episódio ficam destacados, inclusive os que estão abaixo do top 10. **▶ De novo** repete a animação; Esc ou × fecham. A conta é a mesma do Ranking (covers com feats, empates dividem a posição). Código em `js/reveal.js`.

## Tela para o OBS

O endereço **`central-do-tohr.vercel.app/overlay`** é uma página com fundo transparente para usar na live, como fonte **Navegador** no OBS (1920×1080). Ela confere os episódios a cada 10 segundos e mostra:

- **Agora na live:** o último episódio cadastrado hoje, com o convidado e as músicas, que aparecem conforme são cadastradas. Fica escondido enquanto não houver episódio do dia.
- **Ranking dos covers:** quando o ranking muda (episódio novo ou música nova), entra um aviso por 12 segundos com quem subiu (▲) ou estreou no ranking, e em que posição está. A conta é a mesma do Ranking do site (covers com feats, empates dividem a posição).

Opções no endereço (podem ser combinadas, como `/overlay?pos=br&scale=1.3`):

| Opção | O que faz |
| --- | --- |
| `pos=bl`, `br`, `tl`, `tr` | Canto da tela: baixo à esquerda (padrão), baixo à direita, cima à esquerda, cima à direita |
| `scale=1.3` | Tamanho (de 0.5 a 3) |
| `show=now` ou `show=rank` | Mostra só o episódio ou só os avisos do ranking |
| `every=5` | Segundos entre as conferências (de 5 a 120) |
| `always=1` | Mostra o último episódio mesmo que não seja de hoje |
| `demo=1` | Dados de exemplo e um aviso a cada 15 segundos, para posicionar no OBS |
| `bg=1` | Fundo escuro, para ver no navegador |

Os arquivos ficam em `overlay/` e não dependem do resto do site.

## Retrospectiva do ano

No Ranking, ao lado de "Card da live", o botão **Retrospectiva 2026** abre um card para compartilhar com o que foi assistido **nas lives daquele ano** (pela data da live, não do vídeo): episódios, músicas e artistas diferentes, o **artista mais cantado**, o **convidado com mais músicas** e a **música mais repetida** (só aparece quando alguma música foi cantada mais de uma vez). Na janelinha dá para trocar o ano. O link `central-do-tohr.vercel.app/retrospectiva/2026` mostra o card como prévia e, ao abrir, já mostra a janelinha. O cálculo fica em `api/_year.js` (com testes em `tests/year.test.mjs`).

## Segredos da IU (spoiler)

Há easter eggs sobre a IU escondidos no site (código em `js/easter-iu.js`):

- Digitar **iu** ou **dlwlrma** em qualquer lugar da página (fora dos campos de texto): corações roxos. dlwlrma é o nome do Instagram dela, 이지금 digitado no teclado em inglês.
- Digitar **uaena** (o fandom, 유애나) ou **lilac** (a música de 2021): o site todo fica lilás (fundo, menu, botões, barras) e continua assim neste navegador, mesmo recarregando, até ser desligado, com um selo "💜 Modo UAENA" no topo e uma coroa 👑 na foto da IU onde ela aparecer (página dela, ranking, conexões); digitar de novo ou clicar no selo desliga.
- Na página da IU, **três cliques rápidos na foto**: o 3단 고음 (as três notas altas seguidas) de 좋은 날 (Good Day, 2010). A foto sobe, notinhas flutuam e toca o trecho do 3단 고음 (`assets/audio/iu-good-day-high-note.mp3`, 28 s, carregado só nessa hora); três cliques de novo param. Se o arquivo não tocar, o navegador gera três notas subindo no lugar. O áudio é um trecho de música com direitos autorais: para tirar, apague o arquivo e o site volta a usar as notas geradas.
- Em **16/05** (aniversário, 1993) e **18/09** (estreia com 미아, 2008), um aviso aparece no topo.
- A busca entende **아이유**, **이지은**, **Lee Ji-eun** e **dlwlrma** como IU.
- Na página dela, **↑ ↑ ↑** (três degraus para cima) faz o mesmo que os três cliques na foto.
- **palette** (2017): a cor de destaque passa por uma paleta e para numa delas; digitar de novo volta ao normal.
- **blueming** (2019): flores azuis sobem dos cantos de baixo.
- **Hotel del Luna** (2019): entre meia-noite e 6h (Brasília) a página dela mostra uma lua; digitar **luna** mostra/esconde a lua a qualquer hora.
- **celebrity** (2021): as fotos na tela brilham por alguns segundos.
- **mymister** ou **my mister** (나의 아저씨, 2018, uma história de inverno): a tela escurece e cai uma neve lenta por alguns segundos.
- **wlgt**, **wlgyt** ou **tangerines** (When Life Gives You Tangerines / 폭싹 속았수다, 2025, que se passa em Jeju): chove tangerina.
- **Segurar o mouse na foto dela**: quantos dias faltam para o aniversário.
- **No celular** (sem teclado fora de um campo de texto), as palavras secretas funcionam digitadas inteiras na **busca do site**: dlwlrma, uaena, lilac, palette, blueming, celebrity, luna, my mister, tangerines/wlgt. A busca continua aberta (várias são nomes de músicas) e "iu" não dispara nada ali. Segurar o dedo na foto da IU mostra os dias até o aniversário, e os três toques na foto continuam tocando o 3단 고음.
- No modo UAENA (ou, para sempre neste navegador, depois de digitar **palette**) aparece a aba secreta **IU's Palette** (`#palette`, `js/iu-palette.js`), com todos os episódios do talk show da IU no YouTube (número, data, convidado e título), do mais novo para o mais antigo, com busca e o filtro "Só com Color Switch". Os cards ficam alinhados, do mesmo tamanho, e cada um mostra o **Color Switch**: a **música da IU** (cantada pelo convidado) e a **música do convidado** (cantada pela IU), cada uma com a marca **🎤 Dueto** quando foi cantada junto e abre o episódio no YouTube. Os episódios conferidos em notícias já vêm preenchidos (`PAL_KNOWN`); com a senha, **Editar Color Switch** preenche ou corrige os outros e o link do vídeo (que vira a miniatura). Com a senha também dá para **+ Novo episódio** (número, data, convidado, título, nome para a foto, link e Color Switch) quando sair um episódio novo; os episódios criados assim podem ser editados por inteiro ou excluídos. Tudo fica salvo em `/api/settings` (`palette`) e aparece em Modificações, com desfazer. Ao desligar o modo, a aba some.
- Buscar **uaena**, **아이유**, **이지은** ou **dlwlrma** (não "iu") mostra um resultado a mais, **💜 Arquivo da IU**. No modo UAENA ele também abre pelo botão **Arquivo da IU**, ao lado do selo. É um mini-arquivo sobre ela, com a foto de perfil no topo, em abas: **Discografia** (álbuns, mini-álbuns e regravações com a capa, ano e música de destaque com prévia, e os singles marcantes, com link para o Spotify), **Atuação** (dramas e filmes com o pôster, ano e personagem), **Curiosidades** (de fã de verdade: audições, a estreia, a primeira vitória, o significado de UAENA, a trilogia da idade…) e o **Quiz da IU** (5 perguntas sorteadas; o recorde fica no navegador e acertar as 5 solta corações). O botão **💜 Gerar card** faz uma imagem lilás com o perfil dela, na mesma janela das outras imagens. Os dados ficam em listas no começo do arquivo (`IU_DISCO`, `IU_SINGLES`, `IU_ACTING`, `IU_FACTS`, `IU_QUIZ` em `js/easter-iu.js`): para incluir um lançamento novo, basta acrescentar uma linha.
- No modo lilás, as músicas da IU no ranking ganham um 💜 ao lado do título.
- Nenhum segredo mostra aviso na tela: o próprio efeito é a resposta.
- Uma mensagem no console do navegador dá a primeira dica.

## Busca em todo o site

O botão **Buscar** no topo (ou **Ctrl+K**, **⌘K** no Mac, ou a tecla **/**) abre uma busca em **todo o site**, de qualquer aba. Use ↑ ↓ e Enter, ou clique. Os resultados vêm em grupos:

- **Seções e ferramentas** (Home e Agenda, Enquetes e pesquisas, Ranking, Episódios, Grupos, Conexões, Planilha, Arquivo de agendas, Formulários, Histórico; também por palavras como "backup", "maratona", "votar");
- **Agenda da semana** (os conteúdos de cada dia: abre a Agenda e destaca o dia), **Conteúdos da live e Reacts** (abre a página do card e destaca), **Programação especial** (vai ao banner);
- **Enquetes e pesquisas** (cards, enquetes, pelas opções também, e formulários, pelas perguntas também), **Vídeos novos** e **Links oficiais** (abrem numa aba nova);
- **Artistas**, **Músicas**, **Convidados**, **Episódios** e **Grupos** (pelo nome, outros nomes e integrantes);
- e **Buscar "…" nas agendas antigas**, que abre o Arquivo de agendas já com a busca.

O artista abre a página dele; a música abre o ranking de músicas com a linha dela aberta; o convidado abre a página do convidado; o episódio rola até o card dele; o grupo abre a aba Grupos já filtrada.

## Minimizar quadros, modo compacto e Spotify

- Todo quadro com título (Links da live, Reacts, Linha do tempo, Quem cantou, Conexões…) tem uma **seta** para minimizar ou expandir; clicar no título de um quadro minimizado também abre. A escolha fica salva neste navegador.
- Na aba Episódios, cada card tem a mesma seta para esconder as músicas, e o botão **Compacto** esconde as de todos (dá para abrir um por um).
- O **nome de cada música** no card do episódio abre a busca dela no **Spotify** (título + artista original).

## Episódios favoritos

Cada episódio tem uma **estrela** no canto: toque para favoritar. O botão **Favoritos**, ao lado da busca na aba Episódios, mostra só os favoritos (com a quantidade) e combina com a busca e a ordenação. Para quem visita, os favoritos ficam salvos **só neste navegador** (não precisam de senha e cada pessoa tem os seus).

**No modo editor** (com a senha), os favoritos ficam salvos **no servidor** (`mujin:settings`, campo `favs`, pela rota `/api/settings`): aparecem em qualquer aparelho ou navegador em que se entre com a senha, e marcar ou desmarcar num aparelho vale para os outros. Ao entrar com a senha num navegador que já tinha estrelas, elas são juntadas às do servidor. O navegador guarda uma cópia, que continua lá depois de sair. Estrelas não aparecem em Modificações.

## Puxar o episódio do YouTube

No cadastro de episódio, depois de digitar o **Nº do episódio**, o botão **▶ Puxar do YouTube** acha o vídeo do 리무진서비스 com esse número e preenche o formulário pelos **capítulos da descrição** (como `05:09 이런 엔딩 (원곡: 아이유)`):

- A **primeira música do vídeo** (a de abertura) não entra; **todas as outras entram**. Capítulo com "원곡" é cover (o artista original vem dali); capítulo sem "원곡" é música do próprio convidado, e o artista fica sendo o convidado (destacado para conferir o nome). Feats viram linhas de feat.
- Os nomes coreanos dos artistas viram os nomes romanizados do **Deezer** (아이유 → IU, 김동률 → Kim Dong Ryul) e depois os **nomes já usados no site** (aceitando uma ou duas letras de diferença). Títulos com o nome em inglês entre parênteses, como "미워 (Ego)", viram o título já cadastrado ("Ego").
- **Título internacional:** títulos em coreano são procurados no **iTunes dos EUA** (pelo nome coreano do artista + o título), que costuma ter o nome internacional: 이런 엔딩 → Ending Scene, 비상 → The Flight, 서울의 달 → The Moon of Seoul. Versões instrumentais, remix, ao vivo etc. são ignoradas, e "(2021 Remaster)", "(feat. …)" saem do título. Se a música já existe no site com esse nome (ou um nome que contém o outro, como "That's How I Am" / "How I Am"), entra o nome do site; senão, entra o do iTunes, **destacado** com o título do vídeo para conferir, porque não há como garantir que é a mesma faixa. Sem resultado no iTunes, o título fica em coreano.
- O que o site não reconhece fica **destacado em laranja** para conferir (artista novo, música nova daquele artista, título sugerido pelo iTunes), com o motivo ao passar o mouse.
- Também preenche o **convidado** (se vazio, com a grafia já usada em outros episódios, como "BTOB Lee Changsub") e a **data do vídeo**.
- **Nada é salvo sozinho.** Os capítulos às vezes não trazem músicas curtas cantadas fora das apresentações principais (no EP.30 e no EP.238, faltavam 1 e 2 músicas): confira e complete antes de salvar.

**Configurar (uma vez):** a busca usa a API oficial do YouTube, que precisa de uma chave gratuita.

1. Em [console.cloud.google.com](https://console.cloud.google.com), crie um projeto (ou use um existente).
2. Em **APIs e serviços → Biblioteca**, ative a **YouTube Data API v3**.
3. Em **APIs e serviços → Credenciais → Criar credenciais → Chave de API**. Em "Restringir chave", limite à YouTube Data API v3.
4. Na Vercel, em **Settings → Environment Variables**, crie `YOUTUBE_API_KEY` com a chave e faça um **Redeploy**.
5. Opcional: `YOUTUBE_CHANNEL_ID` com o ID do canal oficial, para a busca olhar só nele.

A cota gratuita é de 10.000 unidades por dia e cada busca gasta cerca de 100, ou seja, uns 100 episódios por dia. Cada resultado fica guardado por uma semana, então puxar o mesmo episódio de novo não gasta cota. A rota (`/api/youtube`) exige a senha de edição. O código fica em `api/youtube.js`, `api/_youtube.js` (leitura dos capítulos, com testes em `tests/youtube.test.mjs`) e `js/youtube-fill.js`.

## Guia de maratona e convidados

- **Guia de maratona** (aba Episódios): um quadradinho por episódio, de 1 até o último. Cheio quer dizer visto (cadastrado), vazio quer dizer que falta. Mostra quantos faltam e qual é o próximo. Clicar num quadradinho cheio abre o episódio, e num vazio (com a senha) abre o cadastro com o número preenchido. Em "Episódios lançados até agora" você informa até onde o programa já foi, para os mais novos aparecerem como faltando. Episódios que não serão assistidos, como recaps e especiais sem covers (por exemplo o Ep. 234), podem ser marcados clicando no quadradinho vazio: ficam listrados e saem da conta de "faltam". Para voltar a contar, clique de novo. Essas marcações e o último episódio ficam salvos no banco (rota `/api/settings`) e entram nos backups.
- **Convidado clicável:** clique no nome de um convidado num episódio, ou num integrante que já foi na aba Grupos. Dá para **ver só os episódios dele** (com um botão para mostrar todos de novo) ou abrir o **resumo no Explorador** da aba Conexões.
- **Ignorar auto-covers** (ranking): tira as músicas do próprio convidado ou do grupo dele, inclusive quando ele aparece como feat, para ver só as escolhas de fora. A escolha fica salva.

Quando a mesma música foi cadastrada com dois títulos que não se parecem na escrita, como duas traduções do título coreano (Sondia: “Adult” e “Grown Ups”), abra a página do artista e use **Juntar duas músicas que são a mesma**, embaixo de “Músicas cantadas”: escolha o título a manter e a música que entra nele. Antes, é feito um backup.

## Nomes parecidos

Cada grafia de um artista conta separado no ranking ("Yang Da Il" e "Yang Dail" viram dois artistas). Quem entrou com a senha vê um aviso no ranking e, na aba **Planilha**, o quadro **Nomes parecidos**, que aponta:

- nomes que só mudam espaço, maiúscula ou pontuação;
- nomes com um complemento entre parênteses;
- nomes coreanos na ordem inversa ("Baek Ye Rin" e "Yerin Baek");
- nomes que são do mesmo grupo cadastrado ("SNSD" e "Girls' Generation");
- diferença de uma ou duas letras ("Jang Pill Soon" e "Jang Pil Soon").

Escolha qual nome fica e todos os episódios passam a usar esse nome.

O mesmo quadro tem **Títulos parecidos do mesmo artista**, para músicas já cadastradas com grafias diferentes. Como funciona a comparação:

- Maiúsculas, acentos, espaços e pontuação não contam: "Don't Stop Me Now" e "Dont Stop Me Now" já são a mesma música.
- Erros de digitação são medidos pela semelhança entre os títulos. O padrão é 85%, e uma letra a mais, a menos ou trocada em títulos de 5 letras ou mais também conta. A **Sensibilidade** pode ser trocada no quadro.
- Só compara músicas do mesmo artista. Títulos iguais de artistas diferentes nunca são juntados.
- Remix, ao vivo, acústico, instrumental, versões em outro idioma e partes diferentes ("Pt. 1" e "Pt. 2") são sempre músicas diferentes. Antes de juntar, o app faz um backup "Antes de juntar nomes" (se o Blob estiver conectado), que pode ser restaurado na mesma aba. **Não são o mesmo** esconde o par neste navegador.

## Modificações

Na aba **Planilha** (com a senha), o quadro **Modificações** lista tudo o que foi salvo no site, do mais novo para o mais antigo, agrupado por dia e com a **hora (Brasília)**:

- **Episódios:** criado, editado (o que mudou: convidado, datas, link do react, músicas que entraram "+" e saíram "−", ordem) ou excluído; planilha importada; guia de maratona.
- **Agenda e Reacts:** andamento ("Naruto: Ep. 18 → Ep. 19"), mudanças de status, conteúdos novos ou removidos, dias da semana alterados, links.
- **Grupos:** criado, editado (integrantes, outros nomes, estreia, geração) ou excluído; grupos sugeridos carregados.
- **Backups:** feito agora ou restaurado.

**Desfazer:** cada modificação de episódio, grupo, agenda/Reacts, guia de maratona, enquete ou card tem o botão **↶ Desfazer** (pede confirmação) durante **30 dias**. Ele volta aquilo exatamente como estava antes, inclusive uma exclusão (uma enquete excluída volta com os votos). Para não apagar trabalho mais novo, o desfazer é recusado se aquilo foi alterado de novo depois: aí é preciso desfazer antes as modificações mais recentes. Cada modificação só pode ser desfeita uma vez, e o próprio desfazer aparece na lista ("desfeito") com o botão para refazer. Importações de planilha e backups não têm desfazer (backups têm o próprio Restaurar). O "antes" fica guardado à parte no Redis (`mujin:undo:<id>`, expira em 30 dias); código em `api/_log.js` (`undoChange`), rota `POST /api/log?undo=<id>`, testes em `tests/undo.test.mjs`.

Cada pessoa pode escrever **Seu nome** no quadro: ele fica salvo naquele navegador e aparece como "por Fulano" nas modificações que ela fizer. Dá para filtrar por área e buscar. Ficam as **1.000 modificações mais recentes** (lista `mujin:log` no Redis). Só quem tem a senha vê. Código: `api/_log.js` (o que mudou, com testes em `tests/log.test.mjs`), `api/log.js` e `js/changelog.js`.

## Idol Draft (o jogo, antes chamado Debut)

Aba **Debut** (em Live do Tohr, `#debut`): monte um grupo de K-pop e viva a carreira dele, jogando sozinho contra grupos rivais (bots). Tudo roda no navegador e fica salvo nele (dá para parar e continuar depois); nada vai para o servidor.

0. **Só no modo UAENA (ou liberado para todos):** a aba **Idol Draft** aparece no menu (e na busca) com o **Modo UAENA** ligado, ou para todos os visitantes quando um editor liga **Idol Draft para todos** na aba **Planilha** (o painel só aparece com a senha; fica salvo no servidor, entra em Modificações com desfazer e leva até 1 minuto para chegar aos visitantes por causa do cache). Desligado, volta a valer só o Modo UAENA (o easter egg da IU, `js/easter-iu.js`); desligar o modo fecha a página do jogo, menos durante uma partida com amigos. Um **link de convite** para uma sala (`#debut/CÓDIGO`) abre o jogo mesmo fora do modo UAENA, para os amigos conseguirem entrar (no código e nos links a página continua sendo `#debut`, então convites antigos `#debut/CÓDIGO` seguem valendo). **Produtor e grupo:** ao começar, cada jogador informa o seu nome de produtor (é o jogador, por exemplo "PD Tohr") e o nome do grupo, tanto na partida solo quanto ao criar ou entrar numa sala. Na sala, a lista de jogadores mostra o grupo e o produtor; no leilão, o lance atual mostra "GRUPO · PD", e os grupos de bots recebem produtores inventados ("PD Kang", "PD Yoon"…). **Tamanho da sala:** ao criar a sala, o slider "Jogadores na sala" escolhe quantos jogadores ela aceita (2 a 10, começa em 4); no lobby, o anfitrião pode mudar pelo slider "Vagas para jogadores" (nunca abaixo de quem já entrou). Quem tenta entrar numa sala cheia vê "A sala está cheia (N jogadores)". **Queda de jogador:** se alguém sai da sala no meio da partida (fecha a página, perde a conexão) por mais de **25 segundos**, um **bot joga no lugar dele** até ele voltar: dá lances no leilão, escolhe o comeback do ano e marca "pronto", e a rodada não fica esperando. Na barra da sala ele aparece como "🤖 (bot no lugar)" e o anfitrião recebe um aviso. Quando o jogador reabre o link (no mesmo navegador), volta a controlar o grupo, com tudo o que o bot fez. Uma recarga rápida de página não aciona o bot. **Tempo de simulação** (na partida solo e nas regras da sala): 0 (sem animação, direto ao resultado), 10, 20 (padrão) ou 30 segundos para o show do ano; durante o show, o botão de velocidade alterna 1x, 2x e 4x, e **Pular para o resultado** vai direto ao fim. **Sons** curtos feitos no navegador (sem arquivos): o martelo quando um idol é arrematado, um "plim" quando seu grupo ganha posição no chart e uma fanfarra quando você fecha o ano em #1; o botão de alto-falante (na barra da partida solo ou da sala) liga e desliga, e a escolha fica no navegador. Na **Repercussão & manchetes** do resultado do ano entram também o #1 do ano (quando não é você) e as sabotagens entre os rivais. **Sabotagem (opcional)**: nas escolhas do ano, abaixo dos investimentos, dá para pagar para atrapalhar o comeback de um rival: **Boato nas redes** (12 moedas, −6 na nota do alvo, 25% de chance de dar errado) ou **Escândalo plantado** (25 moedas, −12, 40% de chance de dar errado). Os preços acompanham as moedas iniciais. Se der errado (backfire), o golpe cai na sua própria nota e 5% do seu fandom vai embora; o dinheiro é gasto de qualquer jeito. O resultado aparece na análise do comeback e nas manchetes; quem foi alvo fica sabendo. Os bots também sabotam de vez em quando (quase sempre o #1 do ano anterior). **Personalidades dos bots** (sorteadas a cada partida, uma diferente para cada bot, aparecem ao lado do nome na lista de rivais): **Gastador** (vai com tudo nos primeiros lotes), **Equilibrado** (divide o orçamento pelas vagas), **Estrategista** (procura quem completa a formação), **Poupador** (guarda moedas para o fim), **Caçador de estrelas** (paga caro só pelas estrelas) e **Oportunista** (espera e ataca nos últimos segundos do cronômetro). Todos seguem um ritmo de compra pelo orçamento e pela quantidade de lotes que ainda faltam, e no fim, com poucos lotes para muitas vagas, disputam o que der. Os três últimos (há sempre pelo menos um na partida) **guardam a última vaga e uma reserva de moedas para uma Lenda** (geral 90+): se uma aparecer nos últimos lotes, gastam quase tudo nela, então o jogador precisa pagar caro para levá-la. Os bots podem terminar o leilão quase sem moedas. **Abertura do leilão**: antes do primeiro lote, uma animação de uns 5 segundos ("O leilão vai começar", o número de idols, as agências com produtor ou personalidade do bot e a contagem 3, 2, 1, Valendo!). **Mercado de trocas**: na tela "Os grupos estão formados", antes da estreia, cada agência pode propor até 6 trocas: um idol seu por um idol de outra agência, com moedas extras se quiser convencer (até 40, na escala das moedas iniciais). Os bots respondem na hora, cada um pela sua personalidade (avaliam o geral, o que completa a formação deles e as moedas; quase nunca soltam uma Lenda sem ganhar bem); outro jogador recebe a proposta com **Aceitar** e **Recusar**. A troca vale na hora (a formação troca o idol na mesma posição) e quem trocou precisa confirmar "pronto" de novo. Nas salas, a regra **Mercado de trocas** do lobby define o tempo (sem trocas, 1, 2 (padrão), 3 ou 5 minutos), com relógio na tela; quando acaba, o mercado fecha. Na partida solo não há relógio. A tela segue o layout do Stitch ("Mercado de Trocas Pré-Debut"): proposta recebida em destaque, seletor "Com quem negociar", as colunas **Você oferece** e **Você recebe** com foto, geral, raridade, ponto forte e posição na formação, moedas de incentivo (+5, +10, +20 ou digitadas), o **balanço de geral** da troca no meio e, para os bots, a **chance de aceite** de cada idol (alta, média, baixa ou quase nenhuma, pela mesma conta que o bot usa, sem o sorteio). **Eventos**: 24 eventos do ano (entre eles Inverno das baladas, Ano dos comerciais, Febre dos covers vocais, Ano dos novatos, Volta dos veteranos, Ano dos fanmeetings, Onda de escândalos e Febre latina, cada um com a sua regra de pontos) e 21 eventos ao vivo durante a simulação (como Billboard Global 200, embaixadora de marca de luxo, remix com DJ, cover viral, integrante passa mal, sasaeng, polêmica na letra e suspeita de manipulação de ranking). **Efeitos e chances**: nas escolhas do ano, o painel **O que pode acontecer neste ano** mostra as tendências (+9, +6, +5, +3, −7 e a chance de cada uma bater), cada evento do ano com a regra e a chance (1 em 24) e cada evento ao vivo com o efeito na nota para o seu grupo com as escolhas atuais e a chance de aparecer no ano. A **Proposta do ano** mostra a chance de dar certo para o seu grupo (calculada pelos atributos e pela formação) e o que acontece se der certo, se der errado ou se recusar; **Escolher por mim (IA)** agora também responde a proposta (aceita quando vale a pena na média). **Perfect All-Kill (PAK)**: quem fecha o ano em #1 com 14 pontos de nota ou mais de folga sobre o 2º faz um PAK, #1 no MelOn, Genie, Bugs e Spotify KR ao mesmo tempo por 1 a 6 semanas (fandom +6% e vendas +10%); com 9 a 13 pontos de folga é um All-Kill, #1 em todas as paradas diárias (fandom +3%). Nos testes, cerca de 8% dos anos têm PAK e 17% têm All-Kill. No gráfico ao vivo, nas últimas semanas do show o dono do PAK fica em #1 em todas as abas, o indicador mostra "👑 PERFECT ALL-KILL!" e o chat comemora; no resultado, aparece na Repercussão e nas notas do comeback; o painel de chances explica o que é preciso. O histórico da carreira guarda os PAKs de cada ano. **Quem está na frente no leilão** aparece numa faixa grande no card do lote (verde quando é você, vermelha quando é um rival, com o produtor e o lance), que pisca quando a liderança muda. **Sair da partida solo:** contra os bots, a barra "Partida solo contra bots" no topo tem **Sair da partida** (clique duas vezes para confirmar), em qualquer fase; a partida é perdida e volta a tela inicial.
1. **Montar:** nome do grupo, tipo (**Misto**, só **Girl group** ou só **Boy group**; o tipo vem do nome do grupo numa lista do jogo, e grupo fora da lista só entra no Misto), 3 a 7 integrantes, 3, 5 ou 7 grupos rivais, quantos **idols extras** vão a leilão (de +2 a +5 por grupo: com 5 grupos e formação de 7, +2 dá (7+2)×5 = 45 lotes), as **moedas iniciais** (50 a 300; os preços dos bots acompanham), se os **atributos** ficam visíveis ou **escondidos até o fim do leilão** (o padrão; aí você escolhe só pelo nome, grupo e foto; os bots sabem os números, então os lances deles dão pistas) e a duração da carreira (um controle deslizante de 5 a 15 anos, padrão 8, também nas regras da sala; em carreiras curtas a fase de crescimento das promessas e o desgaste dos últimos anos encolhem junto). O Debut tem paleta escura e **paleta clara** (segue o modo do site); a imagem comemorativa continua escura. Depois de lançar o comeback, a **roleta das tendências** aparece numa janela por cima da tela, gira e some; a tela da simulação mostra as tendências sorteadas, o simulador das paradas ao vivo (com pausar e 2x), as vendas, os troféus dos programas musicais, a câmera de palco e o chat. Quando a simulação acaba aparecem as **premiações do ano** e o **relatório financeiro** da agência (vendas, investimentos, saldo e treino). Na tela de escolhas, o pentágono de poder do grupo fica no canto da formação tática. **Fadiga:** treino intensivo (+16), turnê (+10) e clipe (+3) cansam o elenco; um ano sem treino intensivo nem turnê é descanso (−22). Integrantes cansadas treinam menos, a fadiga média acima de 25% tira pontos da nota, e acima de 60% há risco de lesão (−5 na nota por lesão). A tela de escolhas mostra a fadiga de cada integrante e a previsão do ano; o resultado mostra as lesões. A tela inicial segue o layout do Stitch e o lobby da sala mostra o tamanho do leilão ("8 grupos × (5 + 2) = 56 idols"). Na configuração do lançamento, a formação tática fica dentro do painel (cartas arrastáveis, destaque coreográfico, frente de palco, bônus de palco do gênero escolhido e sinergias passivas). Com o tempo por rodada ligado, um timer flutuante fica no canto superior direito da tela e acompanha a rolagem (fica vermelho nos últimos 10 segundos). **Eventos ao vivo:** a cada ano, 3 a 7 acontecimentos são sorteados (cada um num momento diferente) junto com o resultado e aparecem durante a simulação, no momento sorteado (fancam viral +6, desafio no TikTok +5 ou +8 com point dance, participação surpresa +4, streaming party +3, Perfect All-Kill +5, programa de variedades +4, show surpresa +3, rumor de namoro −5, acusação de plágio −6, MV vazado −4, boicote de fãs −4, microfone falhando ao vivo −3, ou o MelOn fora do ar, que congela as paradas de todos). Eles mudam a nota de quem é atingido, entortam a curva no gráfico, deixam um marcador e um aviso na tela e viram mensagem no chat; os do seu grupo aparecem também no resumo do ano. **Eventos do ano** (um por ano, junto com as tendências): além dos de antes, febre da nostalgia Y2K, era do girl crush, boom de variedades, ano da dança, programa de rap em alta, guerra de MVs, ano das turnês, ano das amizades no palco (química em dobro) e pressão das agências (elenco cansado perde pontos). **Análise do comeback** no resultado do ano: o desempenho crítico (rank S+ a D, pontos, qualidade musical, impacto visual e sincronia de palco) e os modificadores do ano (evento da indústria, o que subiu ou desceu a nota e os eventos ao vivo). No celular (até 640px de largura), o leilão, a configuração do comeback e a graduação seguem o layout móvel do Stitch: carta do idol compacta com o radar ao lado, cronômetro do martelo no painel de lances, rivais em chips roláveis, escolhas em pílulas roláveis, investimentos em lista e a formação compacta. Na formação, com o dedo: arraste pela foto, ou segure a carta por um instante e arraste; um deslize rápido continua rolando a página. No celular a formação segue o "mapa coreográfico": fundo do palco e frente de câmera em cartas horizontais, a linha intermediária em três cartas verticais, e dá para trocar por toques (toque numa carta e depois em outra posição; tocar de novo na escolhida mostra os atributos). Clicando numa música do ranking (no simulador, na legenda do gráfico ou no pódio) abre uma janela com as estatísticas daquele grupo: durante a simulação, só o que não entrega o resultado (escolhas, elenco, pentágono, streams e posição até agora); depois, posição, nota, pico, vitórias, vendas, batalhas, eventos ao vivo e o que entrou na nota.
2. **Leilão:** cada um começa com as moedas escolhidas. Os idols da aba Grupos (mais a lista sugerida) entram um por um, com cronômetro; **+1**, **+3**, **+5** (com 200 moedas ou mais, **+1**, **+5**, **+10**) ou **Passar**; quem dá o maior lance leva. Sempre fica 1 moeda guardada para cada vaga que falta. **Completar meu grupo automaticamente** escolhe os melhores idols que cabem no orçamento. Os bots dão lances pelo quanto cada idol vale para eles. Quem ficar com vaga sobrando no fim leva idols da reserva. Embaixo do leilão fica o palco com a **formação provisória** do seu grupo: cada idol que você leva entra na posição em que encaixa melhor (com atributos escondidos, na ordem do leilão), e as vagas abertas aparecem com “?”. Cada idol tem **foto**: a busca de fotos do site por “Grupo Nome”, que cai na foto do grupo quando não acha a pessoa.
3. **Formação:** como a escalação de um time, cada integrante ocupa uma posição: **Líder**, **Main Vocal**, **Main Dancer**, **Main Rapper**, **Visual**, **Center** e **Lead Vocal** (um grupo de n integrantes usa as n primeiras). As posições aparecem num palco, cada uma com o encaixe de quem está nela (0 a 100); trocar alguém de posição troca as duas pessoas de lugar, e **Montar automaticamente** acha uma boa formação. Quem está na posição principal de um atributo puxa esse atributo do grupo, e o encaixe da formação e o Líder somam na nota de cada ano. Dá para mudar a formação a cada comeback; os bots montam a deles sozinhos.
4. **Carreira:** a cada ano você escolhe o **ritmo**, o **conceito**, o **estilo de coreografia** do comeback e o **treino do ano** (Vocal, Dança, Rap, Visual ou Palco: cada integrante ganha de +1 a +6 nesse atributo, mais quem está mais fraco ali, até 99; nos 4 primeiros anos as **promessas** (geral abaixo de 74) crescem 60% mais rápido e os **destaques** (74 a 81) 20%, marcados com 🌱 no resultado; nos últimos 4 anos os outros atributos caem um pouco; os bots também treinam) (ou **Escolher por mim**, ou **Simular até o fim**), e os rivais também escolhem. Só **depois** que todos escolheram o jogo sorteia as tendências do ano (gênero, conceito e coreografia em alta, um gênero saturado e um acontecimento, como desafio viral, boom internacional ou ano dos OSTs); na hora de escolher, dá para ver só as tendências do ano anterior. Todos os grupos lançam uma música e o ano é simulado, e o resultado mostra as tendências sorteadas e o que você acertou: ranking do ano, pico nas paradas, vitórias em programas musicais, batalhas de palco contra os rivais, vendas, fandom, acontecimentos (fancam viral, hiato, polêmica, turnê) e a premiação de fim de ano (Revelação, Daesangs, Melhor performance, Bonsangs). Combinar o que o grupo faz melhor com o que está em alta ajuda; repetir gênero ou conceito cansa o público; o grupo cresce nos primeiros anos e perde força perto da graduação.
5. **Graduação:** o resumo da carreira, um título (de "Um sonho que valeu" a "Lenda do K-pop"), a carreira ano a ano, o legado de toda a geração, as melhores carreiras deste navegador e **Gerar imagem** para compartilhar.

**De onde vêm os atributos** (vocal, dança, rap, visual, palco): `data/debut-stats.json` tem os números pesquisados para os 321 idols dos grupos do site, montados em três camadas:
1. **Sucesso do grupo** (consenso de fama e carreira) define a base de todos os integrantes: ícones (SNSD, EXO, SEVENTEEN, Stray Kids), topo atual e grandes nomes (IVE, LE SSERAFIM, i-dle, ATEEZ, ENHYPEN, TXT, NCT, BABYMONSTER, GOT7, MONSTA X, DAY6, ITZY, SISTAR, BTOB, Jaurim), consolidados (NMIXX, RIIZE, BOYNEXTDOOR, STAYC, KISS OF LIFE, ILLIT, TWS etc.) e novatos. Quanto maior o grupo, mais "Palco".
2. **Posições oficiais** de cada integrante, tiradas do perfil do grupo no kprofiles.com: Main Vocalist / Lead / Vocalist sobem o Vocal, Main/Lead Dancer a Dança, Main/Lead Rapper o Rap, Visual, Face of the Group e Center o Visual e o Palco, Líder o Palco. Bandas (DAY6, Xdinary Heroes, Jaurim) têm Dança baixa.
3. **Consenso dos fãs** para os nomes mais conhecidos, com valores definidos à mão (ex.: Taeyeon 97 de Vocal, Kai 97 de Dança, Wonyoung 97 de Visual, Changbin 95 de Rap).
Além dos grupos da aba Grupos, o jogo tem idols especiais: a **IU** (solista, girl group, a mais forte do jogo: Vocal 99, Palco 97, Visual 95, com a foto de artista do site), o **BLACKPINK** (Jisoo, Jennie, Rosé, Lisa) e o **BTS** (RM, Jin, Suga, J-Hope, Jimin, V, Jungkook), o **aespa** (Karina, Giselle, Winter, Ningning) e o **TWICE** (Nayeon, Jeongyeon, Momo, Sana, Jihyo, Mina, Dahyun, Chaeyoung, Tzuyu), todos Estrela ou Lenda, e o **Hearts2Hearts** (Jiwoo, Carmen, Yuha, Stella, Juun, A-na, Ian, Ye-on), grupo novato (Promessa e Destaque), o **Red Velvet** (Irene, Seulgi, Wendy, Joy, Yeri, todas Estrela ou Lenda), **SHINee** (Onew, Key, Minho, Taemin), **2NE1** (CL, Bom, Dara, Minzy), **PENTAGON**, **NewJeans**, **ZEROBASEONE** (Sung Hanbin, Kim Jiwoong, Seok Matthew, Kim Taerae, Park Gunwook: Zhang Hao, Ricky, Kim Gyuvin e Han Yujin continuam só no AND2BLE, para não haver idol duplicado), **BIGBANG** (só os membros ativos: G-Dragon, Taeyang, Daesung), **GFRIEND** (Sowon, Yerin, Yuju: Eunha, SinB e Umji continuam no VIVIZ), **miss A**, **2PM** e **MAMAMOO**, com atributos pelas posições oficiais e pelo consenso dos fãs; eles entram nas partidas "Misto" e na do tipo deles (girl ou boy group), e podem ser ajustados na aba Idols do Debut (lista `DB_EXTRA` em `js/debut.js`). O geral nunca passa de 99. Na aba **Idols do Debut**, "Excluir do jogo" tira um idol das partidas novas (ele fica marcado como excluído na lista e "Voltar ao jogo" o traz de volta); um idol adicionado à mão é apagado de vez. No jogo, as **estrelas** (geral 82 ou mais: Estrela e Lenda) entram com +2 em todos os atributos, um pouco acima da média também fora do ponto forte. A média do "geral" ficou perto da dos números antigos, para o leilão não ficar mais caro. Idols que não estão nesse arquivo (grupos novos na aba Grupos, idols adicionados à mão) continuam com números inventados a partir do nome. Os ajustes feitos na aba Idols do Debut valem por cima de tudo. Código em `js/debut.js`.

**Visual:** cada lote é uma carta de idol com o nível (Lenda a partir de 90 de geral, Estrela 82, Destaque 74, Promessa), a foto, o geral e um radar com os 5 atributos; o lance atual pulsa a cada lance e o cronômetro fica amarelo e vermelho no fim; quando o lote fecha aparece o carimbo **Vendido!** (verde quando é para o seu grupo). Os grupos mostram o radar do poder deles, as escolhas do ano têm ícones, o resultado do ano tem um pódio com os 3 primeiros e ícones nas premiações, e a tela do ano e a graduação mostram o gráfico da posição do grupo ano a ano e a estante de troféus.

**Mais emoção no jogo:**
- **Relógio do lance:** cada lote tem 9 s, com contagem em segundos num anel que fica amarelo e vermelho; nos últimos 3 s aparece "Dou-lhe uma… duas… três…", e um lance nos últimos segundos faz o relógio voltar para 3 s (aviso verde "+ lance no fim").
- **Formação por arrastar:** na formação (e também durante o leilão, no palco provisório) arraste uma pessoa até outra posição e as duas trocam (mouse ou dedo). Tocar numa carta (ou num integrante dos cards dos grupos) abre os atributos dela: nível, radar e o encaixe em cada posição, com **Mover** para levá-la a outra posição do seu grupo. O arranjo feito no leilão continua depois dele.
- **Roleta das tendências:** depois que todos escolhem, três roletas (gênero, conceito e coreografia em alta) giram e param no que foi sorteado; depois aparecem o gênero saturado e o acontecimento do ano ("Pular a roleta" para ir direto). As duas opções vizinhas da que caiu, em cada roleta, também ganham um bônus menor (gênero +3 em vez de +9, conceito +2 em vez de +6, coreografia +2 em vez de +5), mostrado embaixo de cada roleta.
- **Chart ao vivo:** em seguida, por uns 30 s, as músicas do ano sobem e descem no chart (▲▼, "Semana 1 de 15", contagem em segundos), e as vitórias em programas musicais de cada grupo vão subindo, com um troféu 🏆 voando a cada vitória, até parar no ranking final com a coroa no 1º lugar. Se a página for redesenhada no meio (outro jogador ficou pronto), o chart continua de onde estava. Depois vem a **premiação de fim de ano**, um prêmio por vez, e então o resultado do seu grupo e o pódio ("Pular para o resultado" para ir direto). No último ano o botão é **🏁 Finalizar a carreira e ver a graduação**, e na graduação **🏁 Finalizar** volta para o começo (com amigos, sai da sala).
- **Caixa da agência:** as moedas que sobram do leilão viram o caixa do grupo, e as vendas de cada ano rendem mais (quanto mais vende, mais rende). Antes de cada comeback dá para investir em **🏋️ Treino intensivo** (o treino do ano rende o dobro), **🎬 Clipe de alto orçamento** (+5 na nota) e **✈️ Turnê antes do lançamento** (fandom +8% e +1 na nota); os preços acompanham as moedas iniciais e os bots também investem. O resultado mostra quanto as vendas renderam e o caixa.
- **Química e rivais:** idols que eram do mesmo grupo dão química ao seu (+2,5 por ex-colega, até +8 na nota do ano), mostrada nos cards dos grupos; dois grupos da geração com idols do mesmo grupo original são rivais, e todo ano o melhor do duelo ganha fãs do outro.
- **Propostas do ano:** a partir do 2º ano, às vezes chega uma proposta (reality de sobrevivência, subgrupo, turnê mundial, programa de variedades, OST de dorama, collab estrangeira), cada uma com risco e recompensa; você aceita ou recusa antes de lançar o comeback, e o resultado do ano conta como foi. Os bots também recebem e decidem.
- **Imagem da carreira:** "Gerar imagem" abre a imagem para baixar ou postar, com as fotos dos integrantes e as posições, o radar do grupo, os troféus e os números.
- **Tempo por rodada (com amigos):** quem cria a sala escolhe o tempo (sem limite, 30 s, 1, 1,5, 2 ou 3 min; 1 min por padrão), que aparece na barra da sala. Quando acaba, a rodada segue sozinha: nas escolhas do ano vale o que cada um já tinha marcado e o resto é sorteado; na formação e no resultado (depois das animações), quem não marcou pronto entra assim mesmo.
- **Com amigos:** no lobby cada jogador marca **Estou pronto**; o anfitrião vê quem está pronto e pode **Forçar o começo**. Durante o jogo, a barra da sala mostra cada jogador com ✓ (escolheu, pronto, na frente) ou ⏳, e o anfitrião tem **Encerrar o lote** e **Forçar a rodada**.

**Jogar com amigos (2 a 10 jogadores, ao vivo):** na tela inicial do Debut, **Criar sala** gera um código de 5 letras e um link (`/#debut/CÓDIGO`) para mandar aos amigos, que entram com **Entrar na sala** (ou pelo link) dando o nome do grupo deles. Na sala, quem criou escolhe as regras (as mesmas do jogo solo, mais quantos grupos de bots completam a geração, de nenhum a 7) e começa quando houver pelo menos 2 jogadores. Todos disputam o mesmo leilão ao vivo, cada um com o próprio orçamento e a própria formação; a cada ano cada um faz as escolhas e o ano só é simulado quando todos enviaram (o anfitrião pode **Seguir sem esperar**: o jogo escolhe por quem falta); a formação antes do debut e o "próximo ano" esperam todos marcarem **Pronto**. No fim, cada um vê a sua graduação e guarda a carreira no próprio navegador.
- Como funciona: o navegador de quem criou a sala (o anfitrião) roda o jogo inteiro, com o cronômetro e os bots; os outros mandam os lances e as escolhas e recebem o jogo atualizado em tempo real pelo **Ably** (plano grátis: 6 milhões de mensagens e 200 conexões por mês, sem cartão). Se o anfitrião fechar a página, a partida para e continua quando ele voltar (a partida fica salva no navegador dele); se um jogador recarregar, ele volta para a sala sozinho.
- Configurar (uma vez): criar a conta grátis em ably.com, criar um app, copiar a **API key** (Root, com publish/subscribe/presence) e colocar na Vercel como variável de ambiente `ABLY_API_KEY`, depois fazer um novo deploy. A chave fica só no servidor: o navegador recebe um token de 1 hora em `/api/settings?ably=1&cid=<jogador>`, que só vale para as salas `debut:*`. Sem a chave, o botão avisa que o multiplayer ainda não foi configurado.
- Testar sem o Ably: com `localStorage.mujin_dbnet_local = "1"`, as salas funcionam entre abas do mesmo navegador (cada aba é um jogador). A biblioteca do Ably usada é a `@ably/pubsub-device` 3.x (as contas novas, com preço por usuário ativo, recusam o pacote antigo `ably` 2.x com o erro 40168). Código em `js/debut-net.js`.

**Fotos dos idols do Debut:** o jogo tem fotos próprias de 329 idols, em `assets/idols/<grupo>/<idol>.webp` (recortadas em 3:4, 360×480, WebP, uns 6 MB no total), ligadas a cada idol por `data/debut-photos.json` (`"<idol>|<grupo>"` → caminho). Elas são a foto padrão no leilão, na formação, no show e nos cards gerados; uma foto escolhida na aba Idols do Debut vale por cima. Idols sem arquivo continuam com a foto automática (Deezer) ou as iniciais. Para trocar ou acrescentar, ponha o arquivo `.webp` na pasta do grupo e a linha correspondente no JSON. Os arquivos de `data/` (fotos e atributos do jogo) são servidos com `max-age=0, must-revalidate`: o navegador confere a cada carregamento se mudaram, então uma atualização publicada aparece na hora.

**Idols do Idol Draft (aba escondida):** aparece depois de digitar **omoto** em qualquer lugar da página (ou na busca), e fica liberada naquele navegador. A página segue o layout do Stitch ("Idol Stage Drafting System"): cabeçalho com **Exportar tabela (CSV)** e **Adicionar idol**; números (idols no jogo, grupos, média geral no jogo, ajustados); filtros por busca, grupo, ordem (maior/menor geral, nome, grupo), **posição** (o atributo mais forte: Main Vocal, Main Dancer, Main Rapper, Visual, Palco), **gênero** (boy, girl, solistas) e **raridade** (SSR 90+, SR+ 82–89, SR 74–81, R <74, pelo geral no jogo); cards com foto, raridade, geral e as cinco barras, 12 por página; e, ao lado (no celular, embaixo), a **ficha técnica** do idol escolhido, com radar, total de pontos e a edição. **Geral no jogo** (controle deslizante ou número, 40 a 99) muda os cinco atributos na mesma proporção, mantendo os pontos fortes; o geral mostrado já conta o bônus de estrela (+2 em tudo a partir de 82). **Desativar sem excluir:** na ficha, **Desativar no jogo** tira o idol das próximas partidas, mas ele continua na lista com os números e a foto (**Ativar no jogo** traz de volta); vale também para os adicionados à mão (que ainda podem ser apagados de vez com **Apagar idol**). **Desativar grupo inteiro** (na ficha, ou no filtro de grupo) faz o mesmo com todos os idols de um grupo; os grupos desativados aparecem em chips no topo, com o botão para ativar de novo. O filtro **Situação** mostra só os que estão no jogo ou só os desativados. Fica salvo no servidor (`debutOff` em `/api/settings?debut=1`) e entra em Modificações, com desfazer. **Importar CSV** (com a senha) lê uma tabela com as mesmas colunas do **Exportar** (Idol, Grupo, Vocal, Dança, Rap, Visual, Palco, Geral no jogo; separadas por `;` ou `,`): exporte, corrija no Excel ou no Google Planilhas e importe. Uma linha com atributos diferentes muda esses atributos; uma linha em que só o **Geral no jogo** mudou escala os cinco atributos para ele. Antes de salvar aparece a lista do que muda (e das linhas não encontradas ou com número fora de 1 a 99); **Aplicar** grava tudo de uma vez (`debutBatch`), num único registro em Modificações, com desfazer. **NCT:** no jogo, NCT 127, NCT DREAM e WayV são um grupo só, **NCT** (a aba Grupos continua com as três unidades); quem está em duas unidades (Mark, Haechan) é um idol só, com os números da versão mais forte. Outras duplicatas de grafia também viram um idol só (Mark Lee = Mark, Seo Dahyun = Dahyun no tripleS, An Xin = Anxin no ALPHA DRIVE ONE; lista `DB_NAME_ALIAS` em `js/debut.js`). Lista todos os idols do jogo, com busca, filtro por grupo e “Só os ajustados”; em cada um dá para mudar os cinco atributos (1 a 99) e a foto (colar o endereço de uma imagem https://, **Buscar fotos** e escolher uma, ou **Enviar foto** do celular ou do computador). A foto enviada é recortada em 3:4 e reduzida para 360×480 em WebP pelo navegador (uns 10 a 40 KB), guardada no Vercel Blob (`debut/idol-….webp`) e servida pelo próprio site em `/api/artwork?ph=…` com cache de um ano, por isso também entra nos cards gerados. Sem o Blob conectado, o envio avisa e é preciso colar um endereço. Salvar exige estar no modo de edição; vale para todas as partidas novas, em qualquer navegador, e entra em Modificações (com desfazer). **Voltar ao padrão** devolve os números do jogo e a foto automática. **＋ Adicionar idol** cadastra um idol que não está na aba Grupos: nome, grupo (um do jogo ou um novo), tipo (pelo nome do grupo, girl group, boy group ou misto), atributos (em branco, o jogo inventa a partir do nome) e foto; ele entra no leilão das partidas novas, aparece na lista marcado como “adicionado” e pode ser editado ou excluído do jogo (**Excluir do jogo**, com confirmação). Fica salvo no servidor em `/api/settings` (`debutIdol`, lido com `?debut=1`); código em `js/debut-edit.js` e `api/_debut.js`.

## Visitas (Planilha)

Com a senha, o quadro **Visitas** da aba Planilha mostra, para 7, 30 ou 90 dias: visitantes hoje e em 7 dias, páginas vistas, votos em enquetes e respostas de formulário; **Visitantes por dia** (passe o mouse para ver páginas, votos e respostas do dia) e **Seções mais abertas**. Não se guarda nada sobre quem visita: cada abertura de seção soma 1 no contador do dia (`mujin:stats:AAAA-MM-DD`, guardado por 400 dias) e cada navegador conta como 1 visitante na primeira visita do dia (a data fica só no navegador). Quem está logado não entra na conta. Rota `/api/settings?hit=1` (contar, pública) e `/api/settings?stats=1` (ler, com a senha); código em `js/stats.js`. O Vercel Analytics, se estiver ligado no projeto, continua funcionando à parte.

## Celular: menu ☰

No celular (telas até 860 px) o topo é uma barra fixa com o botão **☰**, a foto e o nome do site com a seção aberta embaixo ("Home e Agenda", "Ranking"…) e o atalho **Live** para a Twitch, com a bolinha vermelha quando o canal está ao vivo. O ☰ abre o menu lateral por cima da página, com as mesmas seções, os links do Cinefy e da Twitch, o tema e o botão de entrar. Fecha ao escolher uma seção, no ×, tocando fora ou com Esc. O selo das Enquetes e pesquisas também aparece no ☰.

## Enquetes e pesquisas

A aba se chama **Enquetes e pesquisas**. Quando há enquetes ou formulários abertos que este navegador ainda não respondeu, a aba mostra um selo vermelho com quantos são (some quando tudo foi respondido). O site confere ao abrir e a cada 10 minutos, então o selo aparece em qualquer aba.

Aba **Enquetes**, em "Live do Tohr" (endereço `#enquetes`).

**Cards:** um card reúne várias enquetes, por exemplo **Premiação MAMA 2026** com uma enquete para cada categoria (Música do ano, Artista do ano…). O card mostra quantas categorias há, quantas esperam o seu voto e uma barra de "você votou em X de Y". Ao clicar, o card abre (endereço `#enquetes/<card>`) com todas as categorias; depois de cada voto o aviso diz quantas faltam. Enquetes fora de um card aparecem em "Enquetes avulsas".

**Abas:** **Em aberto** (cards com alguma categoria aberta e enquetes avulsas abertas) e **Encerradas** (cards com todas as categorias encerradas e enquetes avulsas encerradas, para ver o resultado). A aba escolhida fica lembrada no navegador.

**Cards com muitas categorias (ex.: MAMA com 12+):** dentro do card há dois modos.
- **Uma por uma** (padrão): à esquerda, o índice de todas as categorias, na ordem em que foram criadas: número = falta votar, ✓ = já votou. No celular, o índice vira uma fileira de bolinhas numeradas. À direita fica só a categoria atual, em largura total, com as opções em colunas (todas visíveis, com um filtro quando são mais de 12), "Categoria 3 de 14" e Anterior/Próxima. Depois de votar, o resultado aparece e um botão leva à **próxima categoria que falta**. No fim aparece "Você votou em todas as categorias abertas!".
- **Resumo**: uma linha por categoria, com o seu voto ou "Falta votar" e quem está liderando (só depois de você votar, para não influenciar). Clicar numa linha abre a categoria.

**Votar:** qualquer pessoa vota sem senha: escolhe a opção e confirma em **Votar** (não dá para mudar depois). Em seguida aparece o resultado, da mais votada para a menos votada, com porcentagem e votos; o próprio voto fica destacado e, quando a enquete encerra, a vencedora ganha um troféu. Listas com mais de 6 opções começam recolhidas ("Mostrar todas"). **Compartilhar como imagem:** dentro de um card há **Imagem dos meus votos** (aparece depois do primeiro voto: a escolha de cada categoria, para postar "meus votos") e **Imagem do resultado** (as 3 mais votadas de cada categoria, com porcentagem; aparece quando você votou em todas as categorias abertas, quando o card encerrou, ou para quem edita). Enquetes avulsas têm um ícone de imagem com o resultado (depois de votar ou quando encerra). A imagem segue o visual escuro das outras (parcial ou final; o troféu só aparece no resultado final) e abre na mesma janela da agenda: já copiada, com Postar no X, Telegram, Copiar e Baixar. No celular abre direto o menu de compartilhar. O ícone de link copia o endereço da enquete (`#enquete/<id>`, abre o card certo e destaca a enquete) ou do card. Com mais de 4 enquetes aparece uma busca.

**Com a senha:** **Novo card** (nome e descrição; ao criar, já abre o card com o formulário da primeira categoria), **+ Nova enquete / + Nova categoria** (pergunta, de 2 a 40 opções, uma por linha, o card e uma data opcional para encerrar sozinha), e em cada enquete editar, encerrar/reabrir e excluir. No card: editar, **Encerrar todas / Reabrir todas** e excluir (apaga o card e as enquetes dele, com confirmação). Quem edita pode ver a parcial antes de votar. Mudar o texto de uma opção mantém os votos dela. Tudo aparece em **Modificações**.

**Mostrar ou não o resultado:** ao criar ou editar uma enquete avulsa ou um card, a opção **Mostrar o resultado para quem não está logado** (marcada por padrão) decide se o público vê porcentagens e votos (depois de votar ou quando encerra). Desmarcada, quem não tem a senha vota normalmente e vê só o próprio voto, com o aviso "O resultado desta enquete não é divulgado aqui"; a imagem do resultado some para eles (a dos meus votos continua). No card, a escolha vale para todas as categorias. O servidor nem envia os números nesse caso, então não dá para ver pelo navegador. Quem edita sempre vê tudo, com a marca "resultado oculto do público".

Para evitar votos repetidos: cada navegador vota uma vez por enquete, e cada rede (mesmo Wi-Fi) conta no máximo 3 votos por enquete. O endereço de IP não é guardado, só um código gerado a partir dele, que expira junto com a enquete. Dados no Redis: `mujin:polls`, `mujin:pollfolders` e `mujin:pollvotes:<id>`. Código: `api/_polls.js` (validação, com testes em `tests/polls.test.mjs`), `api/polls.js` e `js/polls.js`.


Todas as seções têm o título no mesmo tamanho da Home, com o ícone da seção ao lado.

### Uma lista só

Cards, enquetes e formulários aparecem juntos em **Em aberto** e **Encerradas**, com o mesmo tipo de cartão: ícone e faixa colorida do tipo (card em laranja, enquete em azul, formulário em verde), situação ("Aberta", "Você votou", "3 esperando seu voto", "Encerrada"), título, descrição ou as opções, quem está na frente (quando o resultado pode ser visto) ou quanto você já votou no card, e um botão **Votar**, **Responder**, **Abrir** ou **Ver resultado**. O que ainda espera a sua resposta vem primeiro, depois o mais novo. Uma enquete avulsa abre numa página só dela (`#enquete/<id>`), onde se vota e vê o resultado. A busca da página procura nos três.

### Formulários

Os **formulários** (pesquisas com várias perguntas) ficam na mesma lista das enquetes. Com a senha, **Novo formulário** abre o montador: título, descrição e perguntas de sete tipos (**Uma escolha**, **Várias escolhas** e **Lista suspensa**, com opções de resposta; **Resposta curta**, **Parágrafo**, **Escala** de 1 a 5 ou 1 a 10 com rótulos nas pontas, e **Número**). A pergunta nova já vem como Uma escolha com duas opções em branco. Nas **Opções de resposta** cada opção é uma linha, com ↑ ↓ ×; **+ Opção** (ou Enter numa opção) cria a próxima, colar uma lista (uma por linha, com ou sem marcadores) cria várias de uma vez, e **+ “Outro”** acrescenta a opção em que a pessoa escreve a própria resposta (no painel, ela vira a barra "Outro" com o que foi escrito, agrupado). Até 30 opções; mudar o texto de uma opção mantém as respostas dela, cada uma com explicação opcional, **Obrigatória**, ↑ ↓ para reordenar, ⧉ para duplicar e × para remover. Opções: data para encerrar, **Mostrar o resumo das respostas para todos** e **Quem respondeu pode mudar a resposta enquanto estiver aberto** (ligada por padrão).

Cada formulário tem a própria página (`#formulario/<id>`, com o ícone de link para copiar) e duas abas:

- **Responder:** as perguntas, com aviso nas obrigatórias que ficaram em branco. Cada navegador responde uma vez (o mesmo id das enquetes; o servidor também limita 5 respostas novas por rede); depois aparece "Resposta enviada" e, se permitido, **Mudar minha resposta**.
- **Respostas** (`#formulario/<id>/respostas`), o painel (só mostra; as respostas não mudam):
  - **No topo:** Respostas, **Últimas 24h** (some quando é igual ao total), **Última** ("há 13 min", com a data ao passar o mouse) e **Editadas após envio**, que é um filtro para "Uma por uma". **Baixar planilha (.csv)** fica ao lado do título. O gráfico por dia aparece com respostas em dias diferentes; senão, uma linha discreta.
  - **Agrupadas / Todas** (um só, para a página toda): Agrupadas junta as respostas iguais (sem contar maiúsculas, acentos, pontuação e espaços) e as muito parecidas; Todas conta cada forma de escrever separada.
  - **Um card por pergunta**, na ordem do formulário, em grade de 3 colunas (2 no tablet, 1 no celular), com a mesma altura máxima. Cabeçalho "112 respostas · 97 diferentes". A barra é a porcentagem real das respostas da pergunta; com menos de 10 respostas, só o número. Até 8 respostas diferentes, aparecem todas; com mais, as 6 mais dadas (empate em ordem alfabética), **Outras (N diferentes)** em cinza e **Ver todas as N →**. As formas como cada grupo foi escrito ficam num **+N** que abre ao clicar. "N respostas parecidas foram juntadas · ver / desfazer".
  - **Ver todas** abre um painel lateral: busca, ordem (mais comum, A–Z, mais recente), a lista com contagem, as que apareceram só 1 vez recolhidas, **Possíveis duplicatas** (Juntar / Ignorar), **renomear** um grupo e **tirar do grupo** uma forma de escrever. Essas escolhas só mudam a forma de mostrar (as respostas não mudam) e ficam salvas no servidor junto do formulário (`mujin:formview`), valendo para todos os editores em qualquer aparelho; o que tinha ficado salvo só no navegador vai para o servidor na primeira vez que o painel é aberto.
  - **Uma por uma:** setas ← → (também do teclado) e um campo para pular para a resposta N; clicar numa resposta de um card (ex.: "KAI") mostra só os envios com ela, com uma etiqueta para tirar o filtro; **⋯ → Excluir esta resposta**, com "Resposta excluída · Desfazer" por 5 segundos.

Com a senha também: **Editar** (mudar o texto de uma pergunta ou opção mantém as respostas), **Encerrar/Reabrir** e **Excluir** (com as respostas). Criar, editar, excluir formulários e respostas aparece em Modificações, com desfazer. Tudo passa por `/api/polls?form=<id>` (sem rota nova); regras em `api/_forms.js`, tela em `js/forms.js`, testes em `tests/forms.test.mjs`.
## Backups

Todo dia, por volta das 06:00 (horário de Brasília), a Vercel copia todos os episódios para o **Vercel Blob**, um armazenamento separado do banco Redis. Ficam os 30 backups mais recentes.

**Para ativar (uma vez só):**

1. No projeto da Vercel, abra **Storage → Create Storage → Blob → Continue**, escolha o acesso **Private**, crie e conecte ao projeto. A Vercel cria sozinha a variável `BLOB_STORE_ID` (em lojas mais antigas, `BLOB_READ_WRITE_TOKEN`); o app aceita as duas.
2. Faça um **Redeploy**.
3. (Opcional) Em **Settings → Environment Variables**, crie `CRON_SECRET` com um texto aleatório. Assim, só a própria Vercel consegue disparar o backup diário. Sem ela, qualquer um pode chamar o endereço, mas o backup só é feito se o último tiver mais de 20 horas, então não há risco.

**Para usar:** na aba **Planilha**, depois de entrar com a senha, aparece a lista de backups com data, tipo e quantidade de episódios.

- **Fazer backup agora** cria um backup manual na hora.
- **Restaurar** troca os episódios atuais pelos do backup. Antes, o app guarda uma cópia do estado atual ("Antes de restaurar"), então dá para desfazer.
- Um banco vazio nunca vira backup, para não empurrar os backups bons para fora da lista.
- A agenda da live e as marcações do guia de maratona entram no backup junto com os episódios.
- As escolhas de **Trocar imagem** não entram no backup. Se forem perdidas, o app busca as imagens de novo.

A exportação em .xlsx continua valendo como cópia extra, guardada onde você quiser.

## Busca de integrantes (Wikidata)

Em outubro de 2026 o Wikidata deixou de responder ao endereço de busca que o site usava, e por isso "Buscar integrantes" dava erro. Agora o grupo é procurado pelo nome exato, ou por um dos outros nomes, no serviço de consultas do Wikidata (query.wikidata.org). Isso vale para "Buscar integrantes" e para a criação automática de grupos. Se o grupo estiver cadastrado lá com outra grafia (por exemplo "Big Bang" em vez de "BIGBANG"), tente essa grafia ou escolha outro resultado em "Não é este grupo?".

## Visitas (Vercel Analytics)

O site já vem com o script do **Vercel Web Analytics**. Para começar a contar:

1. No painel da Vercel, abra o projeto e clique em **Analytics** no menu lateral.
2. Clique em **Enable**.
3. Faça um **Redeploy** (ou suba qualquer arquivo no GitHub).

Depois disso, a mesma aba Analytics mostra visitantes, visualizações, de onde as pessoas vieram (X, Telegram, Google…), países, aparelhos e quais abas foram abertas: como o site usa `#abas`, "/#agenda" aparece como **/agenda**, e trocar de aba conta como uma visualização (artistas e convidados aparecem agrupados como /artista/[nome] e /convidado/[nome]). Só quem tem acesso ao projeto na Vercel vê esses números; nada aparece no site.

No plano Hobby são 50 mil eventos por mês (cada visualização é um evento), com histórico de 1 mês. Se passar disso, a Vercel pausa a contagem até o mês seguinte, sem cobrar nada. O script só funciona no site publicado; no `npm run dev` ele não carrega, e tudo bem.

## Testes automáticos

```bash
npm install
npm test
```

Testam as gerações (limites de cada intervalo, ano ausente, intervalos configuráveis, correção à mão, pessoa em vários grupos, migração do campo antigo), o explorador (provas por episódio, artistas recorrentes, afinidade de grupos), a ordem numérica dos episódios (EP2 antes de EP10, EP10 antes de EP186, especiais no fim), a comparação de títulos (mesmo artista, versões separadas, limite ajustável), o mapa de comunidades (ligações por convidados em comum, comunidades de Louvain estáveis), as semelhanças entre convidados (mesma música, mesmo artista, cantaram juntos, convidado sem covers) a validação da geração no servidor e a busca de títulos oficiais (só do artista certo, sem repetir versões).

## Monitoramento de erros (opcional)

O site usa Sentry para capturar erros do backend e do navegador. É opcional: sem configurar, o app funciona exatamente igual e nada é enviado.

**Para ativar:**

1. Crie um projeto em https://sentry.io e copie o DSN.
2. Na Vercel, em **Settings → Environment Variables**, crie:
   - `SENTRY_DSN_FRONTEND` — o DSN do navegador (pode ser o mesmo do backend)
   - `SENTRY_DSN_BACKEND` — o DSN do backend
3. Faça um **Redeploy**.

**O que é capturado:** erros 5xx das rotas `/api/*` (exceto `login` e `cron-backup`) e erros não tratados no navegador. Erros esperados (senha errada, banco não conectado, rate limit do Deezer/iTunes, 4xx do backup) são ignorados.

**O que NÃO é capturado:** senhas, cabeçalho `x-app-password`, conteúdo de importação (arrays grandes são substituídos por `[N episódios]` ou `[N grupos]`).

**Para testar sem esperar um erro real:** com o DSN configurado, abra o console em qualquer página do site e rode:

```js
setTimeout(() => { throw new Error("teste do sentry " + new Date().toISOString()); }, 0);
```

O erro deve aparecer no dashboard do Sentry em ~30 segundos.

## Compartilhar um artista, episódio ou música

O app tem rotas de verdade para cada página, além do `#` interno:

- `/artista/<nome>` — ex.: `/artista/Crush`
- `/episodio/<id>` — ex.: `/episodio/ep-238`
- `/musica/<artistKey>|<songKey>` — ex.: `/musica/iu|endingscene` (use `%7C` para o `|` na URL)

Ao colar uma dessas rotas no Discord, Twitter ou WhatsApp, o card mostra título e descrição com dados do cover (quantos covers, quantos episódios, quais músicas). **Sem imagem customizada nesta versão** — só título e descrição.

Os links internos do app continuam usando `#` (`#artista/Crush`), porque funcionam sem reload. As rotas de barra servem para acesso externo. Um link `#artista/X` também funciona (o JS lê o hash e navega).

**Como testar:**

```bash
curl -s https://central-do-tohr.vercel.app/artista/Crush | grep 'og:title'
# <meta property="og:title" content="Crush · Covers no Mujin">
```

O CDN da Vercel cacheia a resposta por 1h. Se o card no Discord ainda mostrar a versão antiga, force um redeploy e aguarde.

**Sobre o `meta.js`:** ele lê o `index.html` do próprio site (fetch interno), injeta as meta tags e devolve. Se o fetch falhar, devolve uma página de fallback com as meta tags e redireciona para `/#artista/X`.

## Testar no computador

```bash
npm install
npx vercel dev
```

Sem as variáveis do Redis, a API usa um armazenamento em memória que se perde ao reiniciar. Rode `npx vercel env pull` para usar o banco de verdade localmente.

Para ver a versão que os visitantes recebem (arquivos juntos e compactados), rode `npm run build` e sirva a pasta `dist/`.

## Sobre as imagens

- **Artistas:** foto do Deezer (sem chave de API). Se o Deezer não tiver foto daquele artista, o app usa a capa de um álbum dele no iTunes.
- **Músicas:** capa da própria música no iTunes e botão ▶ para ouvir a prévia de 30 segundos da versão original.
- **Convidados dos episódios:** foto do Deezer. Quando o convidado é um integrante (por exemplo "IVE Rei"), o app usa a foto do grupo ("IVE").
- Se a imagem vier errada, abra o artista ou a música no ranking e use **Trocar imagem** para escolher outra (fotos do Deezer primeiro, depois capas do iTunes) ou deixar sem imagem. A escolha fica salva.
- O iTunes limita cerca de 20 buscas por minuto e o Deezer cerca de 50 a cada 5 segundos. Por isso cada imagem só é buscada uma vez e fica guardada em dois lugares:
  - **No Redis, por 60 dias**, valendo para todos os visitantes. O navegador pergunta por todas as imagens da tela num único pedido, e só as que nunca foram buscadas vão ao Deezer ou ao iTunes, uma a uma.
  - **No próprio navegador**, por 45 dias (até 2.500 imagens). Na próxima visita elas aparecem na hora, antes de qualquer resposta do servidor. O app ainda confere com o servidor em segundo plano, então uma imagem trocada em outro aparelho também é atualizada.
- Quando nada é encontrado, o app mostra as iniciais e tenta de novo depois de 7 dias.

## Cards para compartilhar, página do convidado e revisão

- **Cards**: além do artista, há cards de **episódio** (foto do convidado, número, data e as músicas com seus artistas), de **música** (capa, artista, quantas vezes foi cantada e por quem) e da **live** ("Resumo da live": episódios assistidos naquele dia, total de músicas, artistas novos e quem subiu no ranking, dando preferência a quem subiu perto do topo). Botões: **▣ Card** em cada episódio, **Gerar card** no detalhe de uma música do ranking e **Card da live** ao lado do aviso “+/− mostra a variação…”. No computador, a janelinha mostra a prévia com o card **já copiado**: **Postar no X** ou **Enviar no Telegram** abre o post com o título e o link, e é só colar a imagem com Ctrl+V (⌘+V no Mac); também há **Copiar imagem**, **Baixar imagem** e **Copiar link**. No celular os botões são **Baixar imagem**, **Compartilhar** e **Copiar link**. A janelinha fecha no ×, no Esc ou clicando fora. Os links `/episodio/…`, `/musica/…` e `/live/AAAA-MM-DD` mostram o card como prévia.
- **Novo episódio**: o número já vem preenchido com o próximo episódio a assistir do Guia de maratona (pulando recaps marcados). Abaixo das músicas aparecem artistas para tocar: os que o grupo do convidado já cantou e os mais cantados; o toque preenche o artista da linha em que você está (ou da primeira vazia) e leva o cursor para a música. “usar hoje” coloca a data de hoje na live. O episódio que você está cadastrando fica guardado no navegador: se a página recarregar, ao clicar em “+ Novo episódio” ele volta como estava (“Começar do zero” descarta). Salvar ou Cancelar apaga o rascunho. O feat continua pelo botão “+ feat” de cada música.
- **Página do convidado** (`#convidado/…`): clique no nome de um convidado num episódio e escolha **Página de …**. Mostra o que cantou em cada episódio, o artista favorito, % de internacionais, **com quem se parece** (♪ = a mesma música em outro episódio) e a **comunidade** dele no mapa de convidados, com atalhos para o mapa e o Explorador.
- **Revisão dos dados** (aba Planilha, com a senha): lista num lugar só episódios sem data do vídeo ou da live, sem número, com número repetido, sem convidado ou sem músicas; músicas sem título; títulos que podem ser a mesma música (coreano de um lado e a tradução do outro); nomes de artista e títulos parecidos; grupos sem ano de estreia ou com lista incompleta; e nomes que começam vários convidados sem grupo cadastrado (por exemplo “The Boyz”, “Oh My Girl”).


### Imagens compartilháveis com fotos de outros sites

Ao gerar um card (html2canvas), as fotos de sites que não permitem o desenho pelo navegador (CORS) passam por `GET /api/artwork?img=<url>`: só endereços http(s) de hosts públicos, até 4 MB, apenas imagens, com o site como referer (se o site recusar, a foto fica de fora e aparecem as iniciais).

Fotos do **kprofiles.com** aparecem nas páginas, mas o site recusa o uso das imagens em outros sites; por isso elas não entram nos cards gerados: no card comemorativo do Debut entra a foto automática do jogo (Deezer) ou, sem ela, as iniciais. Para ter a foto do idol nos cards, use uma imagem da **Wikipédia**: no editor "Idols do Debut", "Buscar fotos" traz também as imagens de licença livre dos artigos da Wikipédia (em inglês e coreano, marcadas com **W**), que o Wikimedia Commons libera para uso em outros sites.

### Cache das leituras

As leituras públicas (episódios, grupos, configurações, idols do Debut, arquivo da agenda) ficam 60 segundos no cache da Vercel, e as enquetes 20 segundos (`readCache` em `api/_lib.js`); enquanto o cache se renova, o visitante recebe a versão anterior. Assim o mesmo dado não é lido do Redis a cada visita. Quem está logado como editor sempre lê direto do banco (o site acrescenta `ed=1` às leituras de editor). Uma mudança leva até 1 minuto para aparecer para os visitantes.
