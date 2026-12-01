-- Nuvi · banco de dados (Supabase / Postgres)
-- Rode este arquivo UMA vez no SQL Editor de um projeto NOVO.
-- Depois rode a linha indicada no final para criar as duas palavras-chave.
--
-- Princípios:
--   * Nenhum valor financeiro das pessoas é enviado para cá. Só contagens de uso.
--   * As tabelas ficam no schema privado "nuvi". O site só enxerga as funções public.nuvi_*.
--   * Palavras-chave são guardadas com hash (bcrypt). Tokens e códigos, com SHA-256.
--   * Medalhas vêm só de hábitos (voltar, registrar, pagar em dia, guardar), contadas aqui no servidor.
--   * A comunidade é opcional: só aparece quem deu um nome ao próprio Nuvi. O público vê apenas
--     o nome do Nuvi, a aparência dele, as medalhas e a sequência de dias seguidos.
--     Nunca valores, datas, contagens de registros ou nomes de pessoas.
--   * Os chefões são figuras do jogo, numa área só deles: nunca aparecem na comunidade nem contam como pessoas.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists nuvi;
revoke all on schema nuvi from public, anon, authenticated;

create table if not exists nuvi.config (
  chave text primary key,
  valor jsonb not null
);

-- Código curto de cada Nuvi (ex.: NV-7K3P2Q). Serve só para o painel saber qual é qual na hora de
-- ativar o Premium: não dá acesso a nada.
create or replace function nuvi.novo_codigo() returns text
language plpgsql volatile set search_path = '' as $$
declare
  letras constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea;
  c text;
  j int;
begin
  loop
    bytes := extensions.gen_random_bytes(6);
    c := 'NV-';
    for j in 0..5 loop
      c := c || substr(letras, 1 + (get_byte(bytes, j) % length(letras)), 1);
    end loop;
    exit when not exists (select 1 from nuvi.pessoas where codigo = c);
  end loop;
  return c;
end $$;

create table if not exists nuvi.pessoas (
  id uuid primary key default gen_random_uuid(),
  token_hash text unique not null,
  criada_em timestamptz not null default now(),
  vista_em timestamptz not null default now(),
  premium_ate timestamptz,           -- Premium é mensal: vale até esta data (vazio = nunca foi)
  origem text not null default 'palavra',
  moderada boolean not null default false,  -- a moderação escondeu o Nuvi desta pessoa na comunidade
  codigo text not null unique default nuvi.novo_codigo(),
  meses_painel int not null default 0       -- meses de Premium dados direto pelo painel
);
alter table nuvi.pessoas add column if not exists moderada boolean not null default false;

create table if not exists nuvi.eventos (
  id bigint generated always as identity primary key,
  pessoa uuid not null references nuvi.pessoas(id) on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now()
);
create index if not exists eventos_quando on nuvi.eventos (criado_em);
create index if not exists eventos_pessoa on nuvi.eventos (pessoa, criado_em);

create table if not exists nuvi.funil (
  visitante uuid not null,
  passo text not null,
  criado_em timestamptz not null default now(),
  primary key (visitante, passo)
);

create table if not exists nuvi.pedidos (
  visitante uuid primary key,
  respostas jsonb not null,
  aprovado boolean not null,
  criado_em timestamptz not null default now()
);

create table if not exists nuvi.erros (
  id bigint generated always as identity primary key,
  pessoa uuid references nuvi.pessoas(id) on delete set null,
  mensagem text not null,
  pagina text,
  aparelho text,
  criado_em timestamptz not null default now()
);

create table if not exists nuvi.opinioes (
  id bigint generated always as identity primary key,
  pessoa uuid references nuvi.pessoas(id) on delete cascade,
  texto text not null,
  nota int,
  criado_em timestamptz not null default now()
);

create table if not exists nuvi.codigos (
  hash text primary key,
  tipo text not null check (tipo in ('premium','convite')),
  nota text,
  criado_em timestamptz not null default now(),
  usado_em timestamptz            -- de propósito, não guardamos quem usou
);

-- Hábitos: contadores que sobrevivem à limpeza dos eventos (que são apagados depois de 120 dias).
-- Só contagens de ações, nunca valores.
create table if not exists nuvi.habitos (
  pessoa uuid primary key references nuvi.pessoas(id) on delete cascade,
  dias int not null default 0,              -- dias diferentes em que abriu o app
  ultimo_dia date,                          -- último dia contado (horário de Brasília)
  sequencia int not null default 0,         -- dias seguidos até o último dia
  melhor_sequencia int not null default 0,
  contagens jsonb not null default '{}'::jsonb,   -- {"registro": 12, "conta_em_dia": 3, ...}
  hoje jsonb not null default '{}'::jsonb         -- o que já contou hoje, para limitar por dia
);

create table if not exists nuvi.medalhas (
  pessoa uuid not null references nuvi.pessoas(id) on delete cascade,
  medalha text not null,
  ganha_em date not null default current_date,    -- só a própria pessoa vê
  primary key (pessoa, medalha)
);

-- Perfil público do Nuvi (opcional). O apelido é do Nuvi, não da pessoa.
create table if not exists nuvi.perfis (
  pessoa uuid primary key references nuvi.pessoas(id) on delete cascade,
  id_publico uuid not null unique default gen_random_uuid(),   -- só o painel usa, para moderar
  apelido text not null,
  apelido_chave text not null unique,       -- minúsculo, sem acento e sem espaços repetidos
  visual jsonb not null default '{}'::jsonb,
  oculto boolean not null default false,    -- escondido pela moderação
  alteracoes int not null default 0,
  alterado_dia date
);

-- Fundadores: quem deu nome ao Nuvi na primeira semana do céu, em ordem. O número nunca é reaproveitado:
-- se a pessoa apagar tudo, a linha fica sem dono.
create table if not exists nuvi.fundadores (
  numero int primary key,
  pessoa uuid unique references nuvi.pessoas(id) on delete set null
);

-- Chefões vencidos (o jogo: cada chefão pede uma sequência e algumas medalhas; vencer dá um prêmio para o Nuvi)
create table if not exists nuvi.vitorias (
  pessoa uuid not null references nuvi.pessoas(id) on delete cascade,
  chefe int not null,
  em date not null,
  primary key (pessoa, chefe)
);

-- Apelidos que ninguém pode usar de novo (removidos ou ocultados pela moderação)
create table if not exists nuvi.apelidos_barrados (
  chave text primary key
);

create table if not exists nuvi.admin_sessoes (
  token_hash text primary key,
  expira_em timestamptz not null
);

create table if not exists nuvi.tentativas (
  origem text not null,
  alvo text not null,
  criado_em timestamptz not null default now()
);
create index if not exists tentativas_busca on nuvi.tentativas (alvo, criado_em);
create index if not exists tentativas_origem on nuvi.tentativas (alvo, origem, criado_em);
create index if not exists tentativas_quando on nuvi.tentativas (criado_em);
create index if not exists pessoas_quando on nuvi.pessoas (criada_em);
create index if not exists funil_quando on nuvi.funil (criado_em);
create index if not exists pedidos_quando on nuvi.pedidos (criado_em);
create index if not exists erros_quando on nuvi.erros (criado_em);
create index if not exists opinioes_quando on nuvi.opinioes (criado_em);
create index if not exists medalhas_tipo on nuvi.medalhas (medalha);

-- RLS ligado por garantia (as tabelas já não são expostas pela API).
alter table nuvi.config enable row level security;
alter table nuvi.pessoas enable row level security;
alter table nuvi.eventos enable row level security;
alter table nuvi.funil enable row level security;
alter table nuvi.pedidos enable row level security;
alter table nuvi.erros enable row level security;
alter table nuvi.opinioes enable row level security;
alter table nuvi.codigos enable row level security;
alter table nuvi.admin_sessoes enable row level security;
alter table nuvi.tentativas enable row level security;
alter table nuvi.habitos enable row level security;
alter table nuvi.medalhas enable row level security;
alter table nuvi.perfis enable row level security;
alter table nuvi.apelidos_barrados enable row level security;
alter table nuvi.fundadores enable row level security;
alter table nuvi.vitorias enable row level security;

insert into nuvi.config (chave, valor) values
  ('premium_liberado', 'false'::jsonb),
  ('preco', '"14,90"'::jsonb),
  ('recado', '""'::jsonb),
  ('link_grupo', '""'::jsonb),
  ('fundadores', '0'::jsonb)
on conflict (chave) do nothing;

-- ---------- auxiliares (privadas) ----------

create or replace function nuvi.sha(p text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(coalesce(p,''), 'sha256'), 'hex')
$$;

create or replace function nuvi.cfg(p_chave text) returns jsonb
language sql stable set search_path = '' as $$
  select valor from nuvi.config where chave = p_chave
$$;

create or replace function nuvi.guardar(p_chave text, p_valor jsonb) returns void
language sql set search_path = '' as $$
  insert into nuvi.config (chave, valor) values (p_chave, p_valor)
  on conflict (chave) do update set valor = excluded.valor
$$;

create or replace function nuvi.origem() returns text
language plpgsql stable set search_path = '' as $$
declare h json;
begin
  h := nullif(current_setting('request.headers', true), '')::json;
  return coalesce(h->>'cf-connecting-ip', trim(split_part(h->>'x-forwarded-for', ',', 1)), 'sem-ip');
exception when others then
  return 'sem-ip';
end $$;

-- true = ainda cabe. Limite por origem (IP) e, só quando informado, um teto geral.
-- Cuidado com teto geral em porta de entrada: ele deixa um estranho travar todo mundo.
create or replace function nuvi.pode_tentar(p_alvo text, p_por_origem int, p_geral int default null,
                                            p_janela interval default interval '15 minutes') returns boolean
language plpgsql set search_path = '' as $$
declare v_origem text := nuvi.origem();
begin
  delete from nuvi.tentativas where criado_em < now() - interval '1 day';
  if (select count(*) from nuvi.tentativas
        where alvo = p_alvo and origem = v_origem and criado_em > now() - p_janela) >= p_por_origem then
    return false;
  end if;
  return p_geral is null or (select count(*) from nuvi.tentativas
        where alvo = p_alvo and criado_em > now() - p_janela) < p_geral;
end $$;

create or replace function nuvi.anotar_tentativa(p_alvo text) returns void
language sql set search_path = '' as $$
  insert into nuvi.tentativas (origem, alvo) values (nuvi.origem(), p_alvo)
$$;

create or replace function nuvi.pessoa_do_token(p_token text) returns uuid
language sql stable set search_path = '' as $$
  select id from nuvi.pessoas where token_hash = nuvi.sha(p_token)
$$;

create or replace function nuvi.eh_admin(p_token text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from nuvi.admin_sessoes
                  where token_hash = nuvi.sha(p_token) and expira_em > now())
$$;

create or replace function nuvi.definir_palavras(p_acesso text, p_admin text) returns text
language plpgsql set search_path = '' as $$
begin
  if length(trim(p_acesso)) < 4 then raise exception 'A palavra de acesso precisa de pelo menos 4 letras'; end if;
  if length(p_admin) < 12 then raise exception 'A palavra do administrador precisa de pelo menos 12 caracteres'; end if;
  if lower(trim(p_acesso)) = lower(trim(p_admin)) then raise exception 'As duas palavras precisam ser diferentes'; end if;
  perform nuvi.guardar('hash_acesso', to_jsonb(extensions.crypt(lower(trim(p_acesso)), extensions.gen_salt('bf', 10))));
  perform nuvi.guardar('hash_admin',  to_jsonb(extensions.crypt(lower(trim(p_admin)), extensions.gen_salt('bf', 10))));
  delete from nuvi.admin_sessoes;
  return 'Palavras-chave salvas.';
end $$;

-- ---------- medalhas e comunidade (privadas) ----------

create or replace function nuvi.hoje() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

create or replace function nuvi.num(p jsonb, p_chave text) returns int
language sql immutable set search_path = '' as $$
  select coalesce((p->>p_chave)::int, 0)
$$;

-- A primeira semana do céu: começa quando o painel aperta o botão (antes disso, vazio).
create or replace function nuvi.semana_inicio() returns date
language sql stable set search_path = '' as $$
  select (nuvi.cfg('semana_inicio') #>> '{}')::date
$$;

create or replace function nuvi.semana_ativa() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(nuvi.hoje() >= nuvi.semana_inicio() and nuvi.hoje() < nuvi.semana_inicio() + 7, false)
$$;


-- Os 10 chefões, do mais fácil ao mais difícil (nomes, jeitos e falas em docs/assets/conquistas.js).
-- Para vencer: já ter feito essa sequência de dias seguidos e ter todas essas medalhas.
-- Só medalhas que qualquer pessoa ganha com hábitos; nada de dívida, aperto ou Premium.
create or replace function nuvi.chefes()
returns table (numero int, apelido text, sequencia int, medalhas text[], premio text)
language sql immutable set search_path = '' as $$
  select * from (values
    (1, 'Pinguinho', 1, array['primeiro_ceu'], 'enfeite:chapeu'),
    (2, 'Neblinosa', 2, array['primeiro_ceu', 'registro_1'], 'efeito:brilhinhos'),
    (3, 'Ventania', 3, array['seq_3', 'conta_1'], 'brilho:menta'),
    (4, 'Trovoada Jr.', 4, array['registro_1', 'guarda_chuva', 'sem_gasto_3'], 'enfeite:fones'),
    (5, 'Granizo', 7, array['seq_7', 'pingo_5', 'pensou_3'], 'efeito:coracoes'),
    (6, 'Arco Sombrio', 10, array['dias_10', 'conta_1', 'copia', 'meta_cheia'], 'brilho:ouro'),
    (7, 'Monção', 14, array['registro_30', 'conta_10'], 'enfeite:cartola'),
    (8, 'Ciclone', 21, array['seq_7', 'registro_30', 'pingo_5', 'sem_gasto_3', 'pensou_3'], 'efeito:estrelas'),
    (9, 'Tempestade Rainha', 30, array['seq_30', 'registro_100', 'meta_cheia'], 'brilho:neon'),
    (10, 'O Grande Nimbo', 45, array['seq_30', 'dias_50', 'registro_100', 'conta_10', 'meta_cheia', 'copia'], 'efeito:aurora')
  ) as c(numero, apelido, sequencia, medalhas, premio)
$$;

-- O que ainda falta para vencer um chefão (sequência 0 e lista vazia = pode vencer)
create or replace function nuvi.falta_chefe(p_pessoa uuid, p_chefe int) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'sequencia', greatest(0, c.sequencia - coalesce((select melhor_sequencia from nuvi.habitos where pessoa = p_pessoa), 0)),
    'medalhas', coalesce((select jsonb_agg(m order by m) from unnest(c.medalhas) m
                           where not exists (select 1 from nuvi.medalhas x where x.pessoa = p_pessoa and x.medalha = m)), '[]'::jsonb))
  from nuvi.chefes() c where c.numero = p_chefe
$$;

-- Conta um hábito, no máximo p_teto vezes por dia (assim ninguém sobe no ranking apertando botão).
create or replace function nuvi.contar(p_pessoa uuid, p_nome text, p_teto int) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_hoje text := nuvi.hoje()::text;
  h jsonb;
  ja int;
begin
  insert into nuvi.habitos (pessoa) values (p_pessoa) on conflict do nothing;
  select hoje into h from nuvi.habitos where pessoa = p_pessoa for update;
  if coalesce(h->>'dia', '') <> v_hoje then h := jsonb_build_object('dia', v_hoje); end if;
  ja := nuvi.num(h, p_nome);
  if ja >= p_teto then return false; end if;
  update nuvi.habitos
     set hoje = h || jsonb_build_object(p_nome, ja + 1),
         contagens = contagens || jsonb_build_object(p_nome, nuvi.num(contagens, p_nome) + 1)
   where pessoa = p_pessoa;
  return true;
end $$;

-- Abriu o app hoje: conta o dia e a sequência de dias seguidos
create or replace function nuvi.visitar(p_pessoa uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_hoje date := nuvi.hoje();
  u date;
  seq int;
begin
  insert into nuvi.habitos (pessoa) values (p_pessoa) on conflict do nothing;
  select ultimo_dia, sequencia into u, seq from nuvi.habitos where pessoa = p_pessoa for update;
  if u = v_hoje then return; end if;
  seq := case when u = v_hoje - 1 then seq + 1 else 1 end;
  update nuvi.habitos
     set dias = dias + 1, sequencia = seq, melhor_sequencia = greatest(melhor_sequencia, seq), ultimo_dia = v_hoje
   where pessoa = p_pessoa;
end $$;

-- Regras das medalhas. O site tem o mesmo catálogo (nomes e dicas) em docs/assets/conquistas.js.
create or replace function nuvi.premiar(p_pessoa uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
  h nuvi.habitos;
  c jsonb;
  novas jsonb := '[]'::jsonb;
  m text;
  n int;
begin
  select * into h from nuvi.habitos where pessoa = p_pessoa;
  if h.pessoa is null then return novas; end if;
  c := h.contagens;
  for m in
    select x.id from (values
      ('primeiro_ceu', nuvi.num(c, 'configurou') >= 1),
      ('seq_3', h.melhor_sequencia >= 3),
      ('seq_7', h.melhor_sequencia >= 7),
      ('seq_30', h.melhor_sequencia >= 30),
      ('dias_10', h.dias >= 10),
      ('dias_50', h.dias >= 50),
      ('registro_1', nuvi.num(c, 'registro') >= 1),
      ('registro_30', nuvi.num(c, 'registro') >= 30),
      ('registro_100', nuvi.num(c, 'registro') >= 100),
      ('sem_gasto_3', nuvi.num(c, 'sem_gasto_dia') >= 3),
      ('conta_1', nuvi.num(c, 'conta_em_dia') >= 1),
      ('conta_10', nuvi.num(c, 'conta_em_dia') >= 10),
      ('guarda_chuva', nuvi.num(c, 'meta_nova') >= 1),
      ('pingo_5', nuvi.num(c, 'guardou_dia') >= 5),
      ('meta_cheia', nuvi.num(c, 'meta_atingida') >= 1),
      ('pensou_3', nuvi.num(c, 'posso_comprar_dia') >= 3),
      ('copia', nuvi.num(c, 'backup') >= 1)
    ) as x(id, ganhou) where x.ganhou
  loop
    insert into nuvi.medalhas (pessoa, medalha, ganha_em) values (p_pessoa, m, nuvi.hoje()) on conflict do nothing;
    get diagnostics n = row_count;
    if n > 0 then novas := novas || to_jsonb(m); end if;
  end loop;
  return novas;
end $$;

-- Cada ação do app vira, no máximo, um pouco de hábito por dia
create or replace function nuvi.registrar(p_pessoa uuid, p_nome text) returns jsonb
language plpgsql set search_path = '' as $$
begin
  case p_nome
    when 'gasto_novo', 'saldo_conferido' then perform nuvi.contar(p_pessoa, 'registro', 5);
    when 'sem_gasto' then perform nuvi.contar(p_pessoa, 'registro', 5); perform nuvi.contar(p_pessoa, 'sem_gasto_dia', 1);
    when 'conta_em_dia' then perform nuvi.contar(p_pessoa, 'conta_em_dia', 10);
    when 'meta_nova' then perform nuvi.contar(p_pessoa, 'meta_nova', 3);
    when 'guardou' then perform nuvi.contar(p_pessoa, 'guardou_dia', 1);
    when 'meta_atingida' then perform nuvi.contar(p_pessoa, 'meta_atingida', 3);
    when 'posso_comprar' then perform nuvi.contar(p_pessoa, 'posso_comprar_dia', 1);
    when 'backup' then perform nuvi.contar(p_pessoa, 'backup', 1);
    when 'configurou' then perform nuvi.contar(p_pessoa, 'configurou', 1);
    else return '[]'::jsonb;
  end case;
  return nuvi.premiar(p_pessoa);
end $$;

create or replace function nuvi.conquistas(p_pessoa uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'dias', coalesce(h.dias, 0),
    'sequencia', case when h.ultimo_dia >= nuvi.hoje() - 1 then h.sequencia else 0 end,
    'melhor_sequencia', coalesce(h.melhor_sequencia, 0),
    'contagens', coalesce(h.contagens, '{}'::jsonb),
    'fundador', (select f.numero from nuvi.fundadores f where f.pessoa = p_pessoa),
    'vitorias', coalesce((select jsonb_agg(v.chefe order by v.chefe) from nuvi.vitorias v where v.pessoa = p_pessoa), '[]'::jsonb),
    'semana', jsonb_build_object('ativa', nuvi.semana_ativa(), 'fim', nuvi.semana_inicio() + 6),
    'medalhas', coalesce((select jsonb_agg(jsonb_build_object('id', m.medalha, 'em', m.ganha_em) order by m.ganha_em, m.medalha)
                            from nuvi.medalhas m where m.pessoa = p_pessoa), '[]'::jsonb))
  from (select 1) um left join nuvi.habitos h on h.pessoa = p_pessoa
$$;

-- Apelido do Nuvi: igual para o banco sem maiúsculas, acentos ou espaços repetidos
create or replace function nuvi.chave_apelido(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(trim(coalesce(p, ''))), 'áàâãäåéèêëíìîïóòôõöúùûüçñý', 'aaaaaaeeeeiiiiooooouuuucny'), '\s+', ' ', 'g')
$$;

-- null = o apelido serve; senão, o motivo
create or replace function nuvi.apelido_problema(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  a text := regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g');
  k text;
  junto text;
  leet text;
begin
  if length(a) < 3 or length(a) > 20 then return 'tamanho'; end if;
  if a !~ '^[A-Za-zÀ-ÖØ-öø-ÿ0-9 ._-]+$' then return 'caracteres'; end if;
  if length(regexp_replace(a, '[^A-Za-zÀ-ÖØ-öø-ÿ]', '', 'g')) < 2 then return 'letras'; end if;
  k := nuvi.chave_apelido(a);
  junto := regexp_replace(k, '[ ._-]', '', 'g');
  if junto ~ '[0-9]{4}' then return 'numero'; end if;            -- parece telefone ou documento
  if k ~ '(www|http|\.(com|br|net|org|io|app|me|link|ly|gg|tv|xyz)([^a-z]|$))' or junto ~ '(www|http|dotcom|wame|tme)' then return 'link'; end if;
  leet := translate(junto, '0134578', 'oieastb');
  if leet ~ '(porra|caralh|buceta|boceta|xoxota|xereca|piroca|merda|bosta|foder|fodase|fodid|arrombad|vagabund|cuzao|otario|babaca|retardad|viado|bicha|sapatao|traveco|macaco|crioulo|nazi|hitler|estupr|pedofil|cacete|punheta|siririca|putinha|putaria|prostitut|desgracad|filhodaput|fdp|vtnc|pqp|vsf|krl|kct)'
     or k ~ '(^| )(puta|puto|cu|pau|rola|crl|tnc|pinto|bct)( |$)' then
    return 'proibido';
  end if;
  if junto ~ '(admin|moderador|suporte|oficial|mateus|equipenuvi)' or junto = 'nuvi' then return 'reservado'; end if;
  return null;
end $$;

-- Aparência: só vale o que a pessoa já desbloqueou (as mesmas regras de docs/assets/conquistas.js)
create or replace function nuvi.visual_limpo(p_pessoa uuid, v jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  meds text[] := array(select medalha from nuvi.medalhas where pessoa = p_pessoa);
  premium boolean := coalesce((select premium_ate > now() from nuvi.pessoas where id = p_pessoa), false);
  e text := coalesce(v->>'enfeite', '');
  b text := coalesce(v->>'brilho', 'classico');
  m text := coalesce(v->>'medalha', '');
  f text := coalesce(v->>'efeito', '');
  premios text[] := array(select c.premio from nuvi.chefes() c join nuvi.vitorias w on w.chefe = c.numero and w.pessoa = p_pessoa);
begin
  if not (e = '' or (e = 'laco') or (e = 'flor' and 'registro_1' = any(meds)) or (e = 'estrela' and 'seq_7' = any(meds))
          or (e = 'coroa' and 'seq_30' = any(meds)) or (e = 'aureola' and 'dias_50' = any(meds)) or (e = 'arcoiris' and 'meta_cheia' = any(meds))
          or ('enfeite:' || e) = any(premios)) then
    e := '';
  end if;
  if not (b = 'classico' or (b = 'aurora' and 'seq_3' = any(meds)) or (b = 'lua' and 'dias_10' = any(meds))
          or (b = 'sol' and 'registro_30' = any(meds)) or (b = 'galaxia' and premium) or ('brilho:' || b) = any(premios)) then
    b := 'classico';
  end if;
  if f <> '' and not (('efeito:' || f) = any(premios)) then f := ''; end if;
  if m <> '' and not (m = any(meds)) then m := ''; end if;
  return jsonb_build_object('enfeite', e, 'brilho', b, 'medalha', m, 'efeito', f);
end $$;

create or replace function nuvi.perfil_de(p_pessoa uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('apelido', p.apelido, 'visual', nuvi.visual_limpo(p_pessoa, p.visual), 'oculto', p.oculto)
    from nuvi.perfis p where p.pessoa = p_pessoa
$$;



-- ---------- funções que o site chama ----------

create or replace function public.nuvi_funil(p_visitante uuid, p_passo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_visitante is null or coalesce(p_passo, '') not in ('visitou','comecou','terminou','aprovado','whatsapp')
     or not nuvi.pode_tentar('funil', 300, 6000, interval '1 hour') then
    return jsonb_build_object('ok', false);
  end if;
  perform nuvi.anotar_tentativa('funil');
  insert into nuvi.funil (visitante, passo) values (p_visitante, p_passo) on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nuvi_pedido(p_visitante uuid, p_respostas jsonb, p_aprovado boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_visitante is null or p_respostas is null or jsonb_typeof(p_respostas) <> 'object'
     or length(p_respostas::text) > 600
     or not nuvi.pode_tentar('pedido', 40, 600, interval '1 hour') then
    return jsonb_build_object('ok', false);
  end if;
  perform nuvi.anotar_tentativa('pedido');
  insert into nuvi.pedidos (visitante, respostas, aprovado)
  values (p_visitante, p_respostas, coalesce(p_aprovado, false))
  on conflict (visitante) do update
    set respostas = excluded.respostas, aprovado = excluded.aprovado, criado_em = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nuvi_entrar(p_palavra text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
  v_palavra text := trim(coalesce(p_palavra, ''));
  v_origem text := 'palavra';
  v_token text;
  v_id uuid;
  v_codigo text;
begin
  -- convite individual (uso único). Vem antes de qualquer limite: quem tem um convite
  -- válido entra mesmo que outra pessoa esteja errando a palavra sem parar.
  select hash into v_codigo from nuvi.codigos
   where hash = nuvi.sha(upper(v_palavra)) and tipo = 'convite' and usado_em is null
   for update;

  if v_codigo is not null then
    v_origem := 'convite';
  else
    -- palavra-chave compartilhada: limite de erros e de entradas por origem
    if not nuvi.pode_tentar('acesso', 10, 3000)
       or not nuvi.pode_tentar('entrada_palavra', 60, null, interval '1 hour') then
      return jsonb_build_object('ok', false, 'motivo', 'espera');
    end if;
    v_hash := nuvi.cfg('hash_acesso') #>> '{}';
    if v_hash is null or length(v_palavra) = 0 or length(v_palavra) > 60
       or extensions.crypt(lower(v_palavra), v_hash) <> v_hash then
      perform nuvi.anotar_tentativa('acesso');
      return jsonb_build_object('ok', false, 'motivo', 'errada');
    end if;
    perform nuvi.anotar_tentativa('entrada_palavra');
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into nuvi.pessoas (token_hash, origem) values (nuvi.sha(v_token), v_origem) returning id into v_id;
  if v_codigo is not null then
    update nuvi.codigos set usado_em = now() where hash = v_codigo;
  end if;
  insert into nuvi.eventos (pessoa, nome) values (v_id, 'entrou');
  return jsonb_build_object('ok', true, 'token', v_token);
end $$;

create or replace function public.nuvi_sessao(p_token text, p_abriu boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nuvi.pessoa_do_token(p_token);
  v_novas jsonb := '[]'::jsonb;
begin
  if v_id is null then
    return jsonb_build_object('ok', false);
  end if;
  update nuvi.pessoas set vista_em = now() where id = v_id;
  if p_abriu and (select count(*) from nuvi.eventos
                   where pessoa = v_id and criado_em > now() - interval '1 day') < 600 then
    insert into nuvi.eventos (pessoa, nome) values (v_id, 'abriu');
  end if;
  if p_abriu then
    perform nuvi.visitar(v_id);
    v_novas := nuvi.premiar(v_id);
  end if;
  return jsonb_build_object(
    'ok', true,
    'codigo', (select codigo from nuvi.pessoas where id = v_id),
    'conquistas', nuvi.conquistas(v_id),
    'novas', v_novas,
    'perfil', nuvi.perfil_de(v_id),
    'premium', (select coalesce(premium_ate > now(), false) from nuvi.pessoas where id = v_id),
    'premium_ate', (select premium_ate from nuvi.pessoas where id = v_id),
    'premium_liberado', nuvi.cfg('premium_liberado'),
    'preco', nuvi.cfg('preco'),
    'recado', nuvi.cfg('recado'),
    'link_grupo', nuvi.cfg('link_grupo')
  );
end $$;

create or replace function public.nuvi_evento(p_token text, p_nome text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nuvi.pessoa_do_token(p_token);
begin
  -- só nomes curtos de ação; os nomes que o próprio banco escreve não podem vir de fora
  if v_id is null or coalesce(p_nome, '') !~ '^[a-z][a-z_]{1,39}$'
     or p_nome in ('entrou','abriu','virou_premium','constructor','prototype') then
    return jsonb_build_object('ok', false);
  end if;
  if (select count(*) from nuvi.eventos where pessoa = v_id and criado_em > now() - interval '1 day') >= 600 then
    return jsonb_build_object('ok', false);
  end if;
  insert into nuvi.eventos (pessoa, nome) values (v_id, p_nome);
  return jsonb_build_object('ok', true, 'novas', nuvi.registrar(v_id, p_nome));
end $$;

create or replace function public.nuvi_erro(p_token text, p_mensagem text, p_pagina text, p_aparelho text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_mensagem, '') = '' or not nuvi.pode_tentar('erro', 30, 200, interval '1 hour') then
    return jsonb_build_object('ok', false);
  end if;
  perform nuvi.anotar_tentativa('erro');
  insert into nuvi.erros (pessoa, mensagem, pagina, aparelho)
  values (nuvi.pessoa_do_token(p_token), left(p_mensagem, 300), left(p_pagina, 60), left(p_aparelho, 120));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nuvi_opiniao(p_token text, p_texto text, p_nota int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nuvi.pessoa_do_token(p_token);
begin
  if v_id is null or length(trim(coalesce(p_texto, ''))) < 2 or
     (select count(*) from nuvi.opinioes where pessoa = v_id and criado_em > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false);
  end if;
  insert into nuvi.opinioes (pessoa, texto, nota)
  values (v_id, left(trim(p_texto), 600), case when p_nota between 1 and 3 then p_nota end);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nuvi_resgatar(p_token text, p_codigo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nuvi.pessoa_do_token(p_token);
  v_codigo text;
  v_ate timestamptz;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'sessao'); end if;
  if not nuvi.pode_tentar('premium', 8) then
    return jsonb_build_object('ok', false, 'motivo', 'espera');
  end if;
  select hash into v_codigo from nuvi.codigos
   where hash = nuvi.sha(upper(trim(coalesce(p_codigo, '')))) and tipo = 'premium' and usado_em is null
   for update;
  if v_codigo is null then
    perform nuvi.anotar_tentativa('premium');
    return jsonb_build_object('ok', false, 'motivo', 'errada');
  end if;
  update nuvi.codigos set usado_em = now() where hash = v_codigo;
  -- cada código vale um mês; renovando antes de vencer, soma ao tempo que ainda resta
  update nuvi.pessoas set premium_ate = greatest(coalesce(premium_ate, now()), now()) + interval '1 month'
   where id = v_id returning premium_ate into v_ate;
  insert into nuvi.eventos (pessoa, nome) values (v_id, 'virou_premium');
  return jsonb_build_object('ok', true, 'premium_ate', v_ate);
end $$;

-- LGPD: a pessoa apaga o próprio registro de uso. Se respondeu o questionário neste mesmo
-- navegador, o site manda o identificador de visitante para apagar essas respostas também.
create or replace function public.nuvi_apagar(p_token text, p_visitante uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nuvi.pessoa_do_token(p_token);
begin
  if v_id is null then return jsonb_build_object('ok', false); end if;
  insert into nuvi.apelidos_barrados (chave)
    select apelido_chave from nuvi.perfis where pessoa = v_id and oculto on conflict do nothing;
  delete from nuvi.erros where pessoa = v_id;
  delete from nuvi.pessoas where id = v_id;   -- eventos, opiniões, hábitos, medalhas e perfil caem junto
  if p_visitante is not null then
    delete from nuvi.funil where visitante = p_visitante;
    delete from nuvi.pedidos where visitante = p_visitante;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- comunidade: o Nuvi de cada um (opcional) ----------

-- Dar nome ao Nuvi é entrar na comunidade. O apelido é público; o nome da pessoa nunca vem para cá.
create or replace function public.nuvi_perfil_salvar(p_token text, p_apelido text, p_visual jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nuvi.pessoa_do_token(p_token);
  v_apelido text := regexp_replace(trim(coalesce(p_apelido, '')), '\s+', ' ', 'g');
  v_chave text;
  v_atual nuvi.perfis;
  v_problema text;
  v_numero int;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'sessao'); end if;
  select * into v_atual from nuvi.perfis where pessoa = v_id for update;
  if v_atual.pessoa is not null and v_atual.alterado_dia = nuvi.hoje() and v_atual.alteracoes >= 10 then
    return jsonb_build_object('ok', false, 'motivo', 'espera');
  end if;
  v_problema := nuvi.apelido_problema(v_apelido);
  if v_problema is not null then return jsonb_build_object('ok', false, 'motivo', v_problema); end if;
  v_chave := nuvi.chave_apelido(v_apelido);
  if v_chave is distinct from v_atual.apelido_chave and exists (select 1 from nuvi.apelidos_barrados where chave = v_chave) then
    return jsonb_build_object('ok', false, 'motivo', 'proibido');
  end if;
  if exists (select 1 from nuvi.perfis where apelido_chave = v_chave and pessoa <> v_id)
     or exists (select 1 from nuvi.chefes() c where nuvi.chave_apelido(c.apelido) = v_chave) then
    return jsonb_build_object('ok', false, 'motivo', 'em_uso');
  end if;
  -- quem foi escondido pela moderação não libera o nome antigo trocando de nome
  if v_atual.oculto and v_atual.apelido_chave <> v_chave then
    insert into nuvi.apelidos_barrados (chave) values (v_atual.apelido_chave) on conflict do nothing;
  end if;
  begin
    insert into nuvi.perfis (pessoa, apelido, apelido_chave, visual, oculto, alteracoes, alterado_dia)
    values (v_id, v_apelido, v_chave, nuvi.visual_limpo(v_id, coalesce(p_visual, '{}'::jsonb)),
            (select moderada from nuvi.pessoas where id = v_id), 1, nuvi.hoje())
    on conflict (pessoa) do update set
      apelido = excluded.apelido, apelido_chave = excluded.apelido_chave, visual = excluded.visual,
      alteracoes = case when nuvi.perfis.alterado_dia = nuvi.hoje() then nuvi.perfis.alteracoes + 1 else 1 end,
      alterado_dia = nuvi.hoje();
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'motivo', 'em_uso');
  end;
  -- Só depois de o perfil estar gravado, para um nome disputado nunca gastar um número.
  -- Fundador: quem dá nome ao Nuvi (cria o perfil) durante a primeira semana ganha o próximo número.
  -- O contador fica numa linha só, travada pelo update: dois pedidos ao mesmo tempo nunca pegam o mesmo número.
  if v_atual.pessoa is null and nuvi.semana_ativa() and not exists (select 1 from nuvi.fundadores where pessoa = v_id) then
    update nuvi.config set valor = to_jsonb((valor #>> '{}')::int + 1) where chave = 'fundadores' returning (valor #>> '{}')::int into v_numero;
    insert into nuvi.fundadores (numero, pessoa) values (v_numero, v_id);
    insert into nuvi.medalhas (pessoa, medalha, ganha_em) values (v_id, 'fundador', nuvi.hoje()) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'perfil', nuvi.perfil_de(v_id));
end $$;

-- Sair da comunidade: o perfil some na hora e o nome fica livre (a não ser que a moderação tenha barrado)
create or replace function public.nuvi_perfil_sair(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nuvi.pessoa_do_token(p_token);
begin
  if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'sessao'); end if;
  insert into nuvi.apelidos_barrados (chave)
    select apelido_chave from nuvi.perfis where pessoa = v_id and oculto on conflict do nothing;
  delete from nuvi.perfis where pessoa = v_id;
  return jsonb_build_object('ok', true);
end $$;

-- O céu da comunidade: só quem tem um Nuvi com nome vê; só aparece quem entrou e não foi escondido.
-- Cada item traz só o apelido, a aparência, as medalhas e a posição. Nada de ids, datas, dias ou valores.
create or replace function public.nuvi_ceu(p_token text, p_pagina int default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nuvi.pessoa_do_token(p_token);
  v_pag int := greatest(1, least(coalesce(p_pagina, 1), 200));
  v_por constant int := 24;
  r jsonb;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'sessao'); end if;
  if not exists (select 1 from nuvi.perfis where pessoa = v_id) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_perfil');
  end if;
  if not nuvi.pode_tentar('ceu', 300, null, interval '15 minutes') then
    return jsonb_build_object('ok', false, 'motivo', 'espera');
  end if;
  perform nuvi.anotar_tentativa('ceu');
  -- Só pessoas de verdade, que deram nome ao Nuvi e não foram escondidas.
  -- Cada item: apelido, aparência, medalhas, sequência de dias seguidos e número de Fundador (se tiver).
  with visiveis as (
    select p.pessoa, p.apelido, p.id_publico, nuvi.visual_limpo(p.pessoa, p.visual) as visual,
           coalesce((select jsonb_agg(m.medalha order by m.medalha) from nuvi.medalhas m where m.pessoa = p.pessoa), '[]'::jsonb) as medalhas,
           coalesce((select case when h.ultimo_dia >= nuvi.hoje() - 1 then h.sequencia else 0 end from nuvi.habitos h where h.pessoa = p.pessoa), 0) as sequencia,
           (select f.numero from nuvi.fundadores f where f.pessoa = p.pessoa) as fundador
      from nuvi.perfis p where not p.oculto
  ),
  ordem as (
    select v.*, jsonb_array_length(v.medalhas) as n,
           row_number() over (order by jsonb_array_length(v.medalhas) desc, v.sequencia desc, v.id_publico) as pos
      from visiveis v
  )
  select jsonb_build_object(
    'ok', true,
    'total', (select count(*) from ordem),
    'pagina', v_pag,
    'por_pagina', v_por,
    'minha_posicao', (select pos from ordem where pessoa = v_id),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('apelido', o.apelido, 'visual', o.visual, 'medalhas', o.medalhas, 'sequencia', o.sequencia,
                                                            'fundador', o.fundador, 'n', o.n, 'pos', o.pos, 'eu', o.pessoa = v_id) order by o.pos)
                         from ordem o where o.pos > (v_pag - 1) * v_por and o.pos <= v_pag * v_por), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- Vencer um chefão: o servidor confere a sequência e as medalhas e guarda a vitória (e o prêmio).
create or replace function public.nuvi_chefe_vencer(p_token text, p_chefe int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nuvi.pessoa_do_token(p_token);
  v_falta jsonb;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'sessao'); end if;
  if not exists (select 1 from nuvi.chefes() c where c.numero = p_chefe) then return jsonb_build_object('ok', false, 'motivo', 'chefe'); end if;
  if p_chefe > 1 and not exists (select 1 from nuvi.vitorias where pessoa = v_id and chefe = p_chefe - 1) then
    return jsonb_build_object('ok', false, 'motivo', 'trancado');
  end if;
  v_falta := nuvi.falta_chefe(v_id, p_chefe);
  if (v_falta->>'sequencia')::int > 0 or jsonb_array_length(v_falta->'medalhas') > 0 then
    return jsonb_build_object('ok', false, 'motivo', 'falta', 'falta', v_falta);
  end if;
  insert into nuvi.vitorias (pessoa, chefe, em) values (v_id, p_chefe, nuvi.hoje()) on conflict do nothing;
  return jsonb_build_object('ok', true, 'premio', (select c.premio from nuvi.chefes() c where c.numero = p_chefe), 'conquistas', nuvi.conquistas(v_id));
end $$;


-- ---------- administrador ----------

create or replace function public.nuvi_admin_entrar(p_palavra text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text := nuvi.cfg('hash_admin') #>> '{}';
  v_token text;
begin
  if not nuvi.pode_tentar('admin', 5) then
    return jsonb_build_object('ok', false, 'motivo', 'espera');
  end if;
  if v_hash is null or length(coalesce(p_palavra, '')) > 120
     or extensions.crypt(lower(trim(coalesce(p_palavra, ''))), v_hash) <> v_hash then
    perform nuvi.anotar_tentativa('admin');
    return jsonb_build_object('ok', false, 'motivo', 'errada');
  end if;
  delete from nuvi.admin_sessoes where expira_em < now();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into nuvi.admin_sessoes values (nuvi.sha(v_token), now() + interval '12 hours');
  return jsonb_build_object('ok', true, 'token', v_token);
end $$;

create or replace function public.nuvi_admin_sair(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from nuvi.admin_sessoes where token_hash = nuvi.sha(p_token);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nuvi_admin_resumo(p_token text, p_dias int default 14) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_tz constant text := 'America/Sao_Paulo';
  v_dias int := greatest(1, least(coalesce(p_dias, 14), 90));
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ini date;
  v_desde timestamptz;   -- meia-noite (de Brasília) do primeiro dia do período
  r jsonb;
begin
  if not nuvi.eh_admin(p_token) then
    return jsonb_build_object('ok', false, 'motivo', 'sessao');
  end if;
  v_ini := v_hoje - (v_dias - 1);
  v_desde := v_ini::timestamp at time zone v_tz;

  -- guarda só cerca de 4 meses de registros de uso
  delete from nuvi.eventos where criado_em < now() - interval '120 days';
  delete from nuvi.funil   where criado_em < now() - interval '120 days';
  delete from nuvi.pedidos where criado_em < now() - interval '120 days';
  delete from nuvi.erros   where criado_em < now() - interval '120 days';

  -- Atenção ao desempenho: o Supabase corta consultas demoradas da chave pública.
  -- Por isso só lemos o período pedido (mais 8 dias para o retorno) e agrupamos uma vez.
  with ev as (
    select pessoa, nome, (criado_em at time zone v_tz)::date as dia
      from nuvi.eventos
     where criado_em >= v_desde - interval '8 days'
  ),
  dia_pessoa as (
    select distinct pessoa, dia from ev
  ),
  nascimento as (
    select id, (criada_em at time zone v_tz)::date as dia from nuvi.pessoas
  ),
  serie as (
    select g::date as dia from generate_series(v_ini, v_hoje, interval '1 day') g
  ),
  ev_dia as (
    select dia,
      count(distinct pessoa) as pessoas,
      count(*) filter (where nome = 'abriu') as acessos,
      count(*) filter (where nome not in ('abriu','entrou') and nome !~ '^viu_') as acoes  -- trocar de aba não conta
    from ev group by dia
  ),
  novas_dia as (
    select dia, count(*) as novas from nascimento group by dia
  ),
  por_dia as (
    select s.dia,
      coalesce(e.pessoas, 0) as pessoas, coalesce(e.acessos, 0) as acessos,
      coalesce(e.acoes, 0) as acoes, coalesce(n.novas, 0) as novas
    from serie s
    left join ev_dia e on e.dia = s.dia
    left join novas_dia n on n.dia = s.dia
  ),
  ret as (
    -- quantos voltaram N dias depois de entrar (turmas recentes que já tiveram a chance)
    select d.n_dias, count(*) as base, count(x.pessoa) as voltou
      from nascimento n
      cross join (values (1), (7)) as d(n_dias)
      left join dia_pessoa x on x.pessoa = n.id and x.dia = n.dia + d.n_dias
     where n.dia >= v_ini - 7 and n.dia + d.n_dias < v_hoje
     group by d.n_dias
  )
  select jsonb_build_object(
    'ok', true,
    'total_pessoas', (select count(*) from nuvi.pessoas),
    'premium_total', (select count(*) from nuvi.pessoas where premium_ate > now()),
    'premium_vencendo', (select count(*) from nuvi.pessoas
                          where premium_ate > now() and premium_ate <= now() + interval '7 days'),
    'premium_vencidos', (select count(*) from nuvi.pessoas where premium_ate <= now()),
    'ativas_7d', (select count(distinct pessoa) from ev where dia > v_hoje - 7),
    'hoje', (select jsonb_build_object('acessos', acessos, 'pessoas', pessoas, 'novas', novas, 'acoes', acoes)
               from por_dia where dia = v_hoje),
    'retorno', jsonb_build_object(
        'd1', (select jsonb_build_object('base', base, 'voltou', voltou) from ret where n_dias = 1),
        'd7', (select jsonb_build_object('base', base, 'voltou', voltou) from ret where n_dias = 7)),
    'por_dia', (select jsonb_agg(to_jsonb(p) order by p.dia) from por_dia p),
    'recursos', coalesce((select jsonb_agg(to_jsonb(x) order by x.usos desc) from (
        select nome, count(*) as usos, count(distinct pessoa) as pessoas
          from ev where dia >= v_ini and nome not in ('abriu','entrou') group by nome) x), '[]'::jsonb),
    'funil', jsonb_build_object(
        'visitou',  (select count(*) from nuvi.funil where passo = 'visitou' and criado_em >= v_desde),
        'comecou',  (select count(*) from nuvi.funil where passo = 'comecou' and criado_em >= v_desde),
        'terminou', (select count(*) from nuvi.funil where passo = 'terminou' and criado_em >= v_desde),
        'aprovado', (select count(*) from nuvi.funil where passo = 'aprovado' and criado_em >= v_desde),
        'whatsapp', (select count(*) from nuvi.funil where passo = 'whatsapp' and criado_em >= v_desde),
        'entrou',   (select count(*) from nascimento where dia >= v_ini),
        'configurou', (select count(distinct ev.pessoa) from ev join nascimento n on n.id = ev.pessoa
                        where ev.nome = 'configurou' and n.dia >= v_ini)),
    'respostas', coalesce((select jsonb_object_agg(pergunta, opcoes) from (
        select pergunta, jsonb_object_agg(opcao, n) as opcoes from (
          select e.key as pergunta, e.value as opcao, count(*) as n
            from nuvi.pedidos p cross join lateral jsonb_each_text(p.respostas) e
           where p.criado_em >= v_desde
           group by e.key, e.value) a
        group by pergunta) b), '{}'::jsonb),
    'erros', coalesce((select jsonb_agg(to_jsonb(x) order by x.ultima desc) from (
        select mensagem, pagina, count(*) as vezes, count(distinct pessoa) as pessoas, max(criado_em) as ultima
          from nuvi.erros where criado_em >= v_desde
         group by mensagem, pagina order by max(criado_em) desc limit 30) x), '[]'::jsonb),
    'opinioes', coalesce((select jsonb_agg(to_jsonb(x) order by x.quando desc) from (
        select texto, nota, criado_em as quando from nuvi.opinioes order by criado_em desc limit 40) x), '[]'::jsonb),
    'ajustes', jsonb_build_object(
        'semana_inicio', nuvi.semana_inicio(),
        'semana_fim', nuvi.semana_inicio() + 6,
        'premium_liberado', nuvi.cfg('premium_liberado'),
        'preco', nuvi.cfg('preco'),
        'recado', nuvi.cfg('recado'),
        'link_grupo', nuvi.cfg('link_grupo')),
    'comunidade', jsonb_build_object(
        'perfis', (select count(*) from nuvi.perfis),
        'visiveis', (select count(*) from nuvi.perfis where not oculto),
        'ocultos', (select count(*) from nuvi.perfis where oculto),
        'barrados', (select count(*) from nuvi.apelidos_barrados),
        'com_medalha', (select count(distinct pessoa) from nuvi.medalhas),
        'fundadores', (select count(*) from nuvi.fundadores),
        'chefes', coalesce((select jsonb_object_agg(chefe, n) from (select chefe, count(*) as n from nuvi.vitorias group by chefe) v), '{}'::jsonb),
        'medalhas', coalesce((select jsonb_object_agg(medalha, n) from (
            select medalha, count(*) as n from nuvi.medalhas group by medalha) m), '{}'::jsonb)),
    'codigos', jsonb_build_object(
        'convites_livres', (select count(*) from nuvi.codigos where tipo = 'convite' and usado_em is null),
        'convites_usados', (select count(*) from nuvi.codigos where tipo = 'convite' and usado_em is not null),
        'premium_livres',  (select count(*) from nuvi.codigos where tipo = 'premium' and usado_em is null),
        'premium_usados',  (select count(*) from nuvi.codigos where tipo = 'premium' and usado_em is not null))
  ) into r;
  return r;
end $$;

create or replace function public.nuvi_admin_ajustar(p_token text, p_ajustes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k text;
  v jsonb;
  nova text;
begin
  if not nuvi.eh_admin(p_token) then
    return jsonb_build_object('ok', false, 'motivo', 'sessao');
  end if;
  if p_ajustes is null or jsonb_typeof(p_ajustes) <> 'object' then
    return jsonb_build_object('ok', false, 'motivo', 'formato');
  end if;

  -- primeiro confere tudo; só depois grava (nada fica salvo pela metade)
  if p_ajustes ? 'palavra_acesso' then
    nova := lower(trim(coalesce(p_ajustes->>'palavra_acesso', '')));
    if length(nova) < 4 or length(nova) > 60 then
      return jsonb_build_object('ok', false, 'motivo', 'palavra_curta');
    end if;
  end if;
  for k, v in select * from jsonb_each(p_ajustes) loop
    if k in ('preco','recado','link_grupo') then
      if jsonb_typeof(v) <> 'string' or length(v #>> '{}') > 300 then
        return jsonb_build_object('ok', false, 'motivo', 'formato');
      end if;
      if k = 'link_grupo' and (v #>> '{}') <> '' and (v #>> '{}') !~* '^https://' then
        return jsonb_build_object('ok', false, 'motivo', 'link');
      end if;
      if k = 'preco' and (v #>> '{}') !~ '^[0-9]{1,4}(,[0-9]{2})?$' then
        return jsonb_build_object('ok', false, 'motivo', 'preco');
      end if;
    elsif k in ('premium_liberado', 'comecar_semana') and jsonb_typeof(v) <> 'boolean' then
      return jsonb_build_object('ok', false, 'motivo', 'formato');
    end if;
  end loop;

  if nova is not null then
    perform nuvi.guardar('hash_acesso', to_jsonb(extensions.crypt(nova, extensions.gen_salt('bf', 10))));
  end if;
  for k, v in select * from jsonb_each(p_ajustes) loop
    if k in ('premium_liberado','preco','recado','link_grupo') then
      perform nuvi.guardar(k, v);
    end if;
  end loop;
  -- a primeira semana do céu só começa uma vez
  if p_ajustes->'comecar_semana' = 'true'::jsonb and nuvi.semana_inicio() is null then
    perform nuvi.guardar('semana_inicio', to_jsonb(nuvi.hoje()::text));
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nuvi_admin_codigos(p_token text, p_tipo text, p_quantos int, p_nota text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  letras constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  saida text[] := '{}';
  codigo text;
  bytes bytea;
  i int;
  j int;
begin
  if not nuvi.eh_admin(p_token) then
    return jsonb_build_object('ok', false, 'motivo', 'sessao');
  end if;
  if coalesce(p_tipo, '') not in ('premium','convite') then
    return jsonb_build_object('ok', false, 'motivo', 'tipo');
  end if;
  for i in 1..greatest(1, least(coalesce(p_quantos, 1), 50)) loop
    bytes := extensions.gen_random_bytes(8);
    codigo := 'NUVI-';
    for j in 0..7 loop
      codigo := codigo || substr(letras, 1 + (get_byte(bytes, j) % length(letras)), 1);
      if j = 3 then codigo := codigo || '-'; end if;
    end loop;
    insert into nuvi.codigos (hash, tipo, nota) values (nuvi.sha(codigo), p_tipo, left(p_nota, 80));
    saida := saida || codigo;
  end loop;
  return jsonb_build_object('ok', true, 'codigos', to_jsonb(saida));
end $$;

-- Lista de todos os Nuvis cadastrados, para o painel: código, nome do Nuvi (se tiver), medalhas, entrada,
-- último acesso e Premium. Nunca nomes de pessoas nem valores (o banco nem os tem).
create or replace function public.nuvi_admin_nuvis(p_token text, p_pagina int default 1, p_busca text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c_por constant int := 30;
  v_pag int := greatest(1, least(coalesce(p_pagina, 1), 1000));
  v_nome text := nuvi.chave_apelido(left(coalesce(p_busca, ''), 40));
  v_cod text := upper(regexp_replace(left(coalesce(p_busca, ''), 40), '[^A-Za-z0-9]', '', 'g'));
  r jsonb;
begin
  if not nuvi.eh_admin(p_token) then return jsonb_build_object('ok', false, 'motivo', 'sessao'); end if;
  with achados as (
    select n.id, n.codigo, n.criada_em, n.vista_em, n.premium_ate, n.meses_painel, p.id_publico, p.apelido, p.oculto, p.visual
      from nuvi.pessoas n left join nuvi.perfis p on p.pessoa = n.id
     where v_nome = ''
        or p.apelido_chave like '%' || v_nome || '%'
        -- só procura por código com 4 letras ou mais, para um nome curto não trazer códigos por acaso
        or (length(v_cod) >= 4 and replace(n.codigo, '-', '') like '%' || v_cod || '%')
  )
  select jsonb_build_object('ok', true, 'pagina', v_pag, 'por_pagina', c_por,
    'total', (select count(*) from achados),
    'itens', coalesce((select jsonb_agg(to_jsonb(x) - 'ordem' order by x.ordem) from (
        select a.codigo, a.id_publico as id, a.apelido, coalesce(a.oculto, false) as oculto,
               case when a.apelido is null then '{}'::jsonb else nuvi.visual_limpo(a.id, a.visual) end as visual,
               (select count(*) from nuvi.medalhas m where m.pessoa = a.id) as medalhas,
               (select f.numero from nuvi.fundadores f where f.pessoa = a.id) as fundador,
               a.criada_em as entrou, a.vista_em as visto, a.premium_ate,
               coalesce(a.premium_ate > now(), false) as premium, a.meses_painel,
               row_number() over (order by a.criada_em desc, a.codigo) as ordem
          from achados a
         order by a.criada_em desc, a.codigo
         offset (v_pag - 1) * c_por limit c_por) x), '[]'::jsonb))
    into r;
  return r;
end $$;

-- Presente (ou pagamento confirmado): soma 1 mês de Premium direto no Nuvi, sem código.
create or replace function public.nuvi_admin_presentear(p_token text, p_codigo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_ate timestamptz;
begin
  if not nuvi.eh_admin(p_token) then return jsonb_build_object('ok', false, 'motivo', 'sessao'); end if;
  update nuvi.pessoas
     set premium_ate = greatest(coalesce(premium_ate, now()), now()) + interval '1 month',
         meses_painel = meses_painel + 1
   where codigo = upper(trim(coalesce(p_codigo, '')))
   returning premium_ate into v_ate;
  if v_ate is null then return jsonb_build_object('ok', false, 'motivo', 'nuvi'); end if;
  return jsonb_build_object('ok', true, 'premium_ate', v_ate);
end $$;

-- Moderação da comunidade: o painel pode esconder, mostrar de novo ou remover um perfil público.
create or replace function public.nuvi_admin_moderar(p_token text, p_perfil uuid, p_acao text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v nuvi.perfis;
begin
  if not nuvi.eh_admin(p_token) then return jsonb_build_object('ok', false, 'motivo', 'sessao'); end if;
  select * into v from nuvi.perfis where id_publico = p_perfil for update;
  if v.pessoa is null then return jsonb_build_object('ok', false, 'motivo', 'perfil'); end if;
  if p_acao = 'ocultar' then
    update nuvi.perfis set oculto = true where pessoa = v.pessoa;
    update nuvi.pessoas set moderada = true where id = v.pessoa;
    insert into nuvi.apelidos_barrados (chave) values (v.apelido_chave) on conflict do nothing;
  elsif p_acao = 'reexibir' then
    update nuvi.perfis set oculto = false where pessoa = v.pessoa;
    update nuvi.pessoas set moderada = false where id = v.pessoa;
    delete from nuvi.apelidos_barrados where chave = v.apelido_chave;
  elsif p_acao = 'remover' then
    insert into nuvi.apelidos_barrados (chave) values (v.apelido_chave) on conflict do nothing;
    delete from nuvi.perfis where pessoa = v.pessoa;
  else
    return jsonb_build_object('ok', false, 'motivo', 'acao');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- permissões ----------
-- Somente as funções public.nuvi_* podem ser chamadas pela chave pública do site.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, n.nspname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'public' and p.proname like 'nuvi\_%') or n.nspname = 'nuvi'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    end if;
  end loop;
end $$;

-- ---------- ÚLTIMO PASSO (rode separado, trocando as palavras) ----------
-- select nuvi.definir_palavras('palavra-das-pessoas', 'uma frase longa so sua para o painel');
