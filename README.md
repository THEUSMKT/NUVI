# Nuvi

A previsão do tempo do seu dinheiro: um mini-app que calcula quanto dá para gastar por dia, avisa antes de o dinheiro faltar e tem um mascote (o Nuvi) que reage a tudo, ganha medalhas e enfrenta chefões.

## O que tem aqui

| Pasta | Conteúdo |
|---|---|
| `docs/` | O site pronto: página do anúncio (raiz), app (`docs/app/`), painel (`docs/admin/`) e aviso de privacidade |
| `banco/schema.sql` | Banco de dados no Supabase (rodar uma vez, num projeto novo) |
| `ferramentas/` | Scripts que geram os ícones, a fonte, o recorte do mascote e as prévias (anúncio e sistema, separados) |
| `testes/` | Testes do motor, do banco, das telas e do fluxo completo |

## Ver no computador

```bash
python3 testes/demo.py
```

Abra `http://localhost:8765`. Esse servidor liga o **modo demonstração** mesmo com o `docs/config.js` já preenchido: nada sai do aparelho e o banco de verdade não é tocado. A página do anúncio fica na raiz e o sisteminha em `app/`; uma não leva à outra.

No sisteminha há **uma porta só**: `nuvem` entra como jogadora e `tempestade-demo` abre o painel (essas duas valem só na demonstração). O painel não tem tela de entrada própria: quem abre `admin/` sem acesso vê apenas a porta do Nuvi.

## Colocar no ar de verdade

O banco já está criado e o `docs/config.js` já aponta para ele; faltam o passo 2 (palavras-chave) e o 4 (hospedagem). Os passos completos, para o caso de recomeçar do zero:

1. No Supabase, abra o **SQL Editor** de um projeto novo e rode todo o `banco/schema.sql`.
2. Ainda no SQL Editor, crie as duas palavras-chave (troque pelos seus textos). Maiúsculas e minúsculas não fazem diferença, e a do painel precisa de pelo menos 12 caracteres, porque é digitada na mesma porta de todo mundo:

   ```sql
   select nuvi.definir_palavras('palavra-das-pessoas', 'uma frase longa so sua para o painel');
   ```

3. Em `docs/config.js`, preencha `supabaseUrl` e `supabaseChave` com o endereço do projeto e a chave **publicável**.
4. Publique a pasta `docs/` numa hospedagem de site estático.

Este repositório é público. **Nunca** coloque nele a chave `service_role`/secreta nem as suas palavras-chave.

**Pela Cloudflare** (lê este repositório e publica a cada mudança no `main`): crie a conta gratuita, entre em **Workers & Pages**, crie um aplicativo importando este repositório do GitHub, use o nome `nuvi`, deixe o comando de montagem vazio e o de publicação como `npx wrangler deploy`. O `wrangler.jsonc` já aponta para `docs/`.

Sobre a hospedagem: os [limites do GitHub Pages](https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits) não permitem usá-lo para um serviço pago. Como o Nuvi tem plano Premium, prefira uma hospedagem que permita uso comercial (ela pode ler este mesmo repositório).

## Premium pelo painel

Cada Nuvi tem um código curto (`NV-XXXXXX`), que aparece em Meu Nuvi e vai junto na mensagem de WhatsApp de quem pede o Premium. No painel, aba **Nuvis**, aparece todo mundo que está no jogo, com busca por nome do Nuvi ou código e o botão **Dar 1 mês de Premium**. O app da pessoa recebe e comemora sozinho. O mesmo botão serve para presente e para pagamento confirmado; cada toque soma um mês ao que ainda resta. Não há botão para retirar.

## No dia do lançamento

- No painel, aperte **Começar a primeira semana**. Só quem der nome ao Nuvi nesses 7 dias vira Fundador. Antes disso, nenhum número é gasto.
- Projetos gratuitos do Supabase [podem ser pausados](https://supabase.com/docs/guides/platform/free-project-pausing) após cerca de uma semana com pouco uso. Abra o painel do Supabase na véspera para conferir se está ativo.

## Privacidade, em resumo

- Valores, contas, gastos e o nome da pessoa ficam só no aparelho.
- A comunidade é opcional e mostra apenas: nome do Nuvi, aparência, medalhas, dias seguidos, posição e número de Fundador.
- Os chefões são personagens do jogo, numa área separada. Eles nunca aparecem como pessoas.
- As medalhas contam o que o app informa ao servidor, com limite por dia. Alguém com conhecimento técnico ainda conseguiria inflar a própria contagem dentro desses limites.

## Testes

```bash
node --test testes/motor.test.js                 # contas do app
bash testes/banco.sh && python3 testes/banco_regras.py   # regras do banco (Postgres local)
python3 testes/demo.py                           # site em modo demonstração na porta 8765 (deixe ligado)
python3 testes/fumaca.py                         # telas, em outro terminal
bash testes/banco.sh && python3 testes/ponte.py   # banco local na porta 8766 (deixe ligado)
python3 testes/ponta_a_ponta.py                  # fluxo completo, em outro terminal
```

## Créditos

Fonte [Inter](https://rsms.me/inter) (SIL Open Font License 1.1).
