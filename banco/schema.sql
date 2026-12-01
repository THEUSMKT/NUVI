-- Nuvi · banco de dados (Supabase / Postgres)
-- Rode este arquivo UMA vez no SQL Editor de um projeto NOVO.
-- Depois rode a linha indicada no final para criar as duas palavras-chave.
--
-- Princípios:
--   * Nenhum valor financeiro das pessoas é enviado para cá. Só contagens de uso.
--   * As tabelas ficam no schema privado "nuvi". O site só enxerga as funções public.nuvi_*.
--   * Palavras-chave são guardadas com hash (bcrypt). Tokens e códigos, com SHA-256.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists nuvi;
revoke all on schema nuvi from public, anon, authenticated;

create table if not exists nuvi.config (
  chave text primary key,
  valor jsonb not null
);

create table if not exists nuvi.pessoas (
  id uuid primary key default gen_random_uuid(),
  token_hash text unique not null,
  criada_em timestamptz not null default now(),
  vista_em timestamptz not null default now(),
  premium_ate timestamptz,           -- Premium é mensal: vale até esta data (vazio = nunca foi)
  origem text not null default 'palavra'
);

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

insert into nuvi.config (chave, valor) values
  ('premium_liberado', 'false'::jsonb),
  ('preco', '"14,99"'::jsonb),
  ('recado', '""'::jsonb),
  ('link_grupo', '""'::jsonb)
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
  perform nuvi.guardar('hash_admin',  to_jsonb(extensions.crypt(p_admin, extensions.gen_salt('bf', 10))));
  delete from nuvi.admin_sessoes;
  return 'Palavras-chave salvas.';
end $$;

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
declare v_id uuid := nuvi.pessoa_do_token(p_token);
begin
  if v_id is null then
    return jsonb_build_object('ok', false);
  end if;
  update nuvi.pessoas set vista_em = now() where id = v_id;
  if p_abriu and (select count(*) from nuvi.eventos
                   where pessoa = v_id and criado_em > now() - interval '1 day') < 600 then
    insert into nuvi.eventos (pessoa, nome) values (v_id, 'abriu');
  end if;
  return jsonb_build_object(
    'ok', true,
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
  return jsonb_build_object('ok', true);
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
  delete from nuvi.erros where pessoa = v_id;
  delete from nuvi.pessoas where id = v_id;   -- eventos e opiniões caem junto
  if p_visitante is not null then
    delete from nuvi.funil where visitante = p_visitante;
    delete from nuvi.pedidos where visitante = p_visitante;
  end if;
  return jsonb_build_object('ok', true);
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
     or extensions.crypt(coalesce(p_palavra, ''), v_hash) <> v_hash then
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
        'premium_liberado', nuvi.cfg('premium_liberado'),
        'preco', nuvi.cfg('preco'),
        'recado', nuvi.cfg('recado'),
        'link_grupo', nuvi.cfg('link_grupo')),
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
    elsif k = 'premium_liberado' and jsonb_typeof(v) <> 'boolean' then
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
