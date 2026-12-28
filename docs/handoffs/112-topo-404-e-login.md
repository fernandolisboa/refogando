# Handoff 112 — Topo, 404 e login (review geral, parte 8)

Achados N3, N4 (#660), N6, N8, N9, V6, V11, C5 e E7 do review geral de 2026-12-28. Sem migração.

## O que mudou

- **404 (#660):** `src/app/[locale]/[...resto]/page.tsx` (ADR-0020, atualização de 2026-12-28). O `not-found.tsx` ajusta o título da aba, porque o metadata de quem chamou `notFound()` (ex.: `@handle`) não sabe que a página não existe.
- **Título de aba:** template `%s — Refogando` no layout. Página nova declara só o nome (sem a marca); a home usa `title.absolute`.
- **Notificações:** o header busca UMA caixa (`useNotifications`) e a passa aos dois sinos; o hambúrguer mostra um ponto quando há não lida. O painel do menu do celular abre para cima e cabe na gaveta.
- **Idioma e tema:** `PreferencesMenuItems` no menu da conta; no menu do celular, o seletor e o botão do rodapé (também para o Visitante). No desktop o Visitante segue com o rodapé.
- **Entrar/criar conta com sessão:** redireciona ao destino (`redirectIfSignedIn`); `postAuthPath` troca telas de conta por `/`. O login por senha navega com `replace`.
- **Campos vazios:** o `AuthForm` diz o que falta em cada campo; as regras de valor (tamanho da senha) seguem no servidor.
- **Topo em 768 px:** entre `sm` e `lg` o nome da conta sai da tela (continua no nome acessível).

## Armadilhas

- **Fluxo "entrar de novo":** link para `/sign-in` que precisa do formulário com a sessão aberta leva `reauth=1` (hoje: excluir a própria conta e eliminar conta no Console). Sem isso a pessoa é devolvida ao destino e o 403 `reautenticar` se repete.
- Teste de UI que renderiza o `SiteHeader` ou o `AuthSlot` precisa mockar `useRouter` (o menu troca idioma).
