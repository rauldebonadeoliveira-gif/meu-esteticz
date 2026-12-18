-- ============================================================================
-- estetiz: banco de dados completo (Supabase / Postgres)
-- ----------------------------------------------------------------------------
-- Como usar: abra o SQL Editor do SEU projeto Supabase, cole este arquivo
-- inteiro e clique em Run. Ele cria tudo que o sistema precisa: tabelas,
-- regras de segurança (RLS), funções do agendamento online, a pasta de fotos
-- (bucket estetiz-fotos) e o aviso em tempo real entre aparelhos.
--
-- Pode rodar de novo sem medo. Nada é apagado e o que já existe é mantido.
--
-- Toda conta criada em Authentication > Users ganha a própria clínica,
-- automaticamente. No primeiro login a clínica abre com a demonstração
-- (clientes inventadas) e o botão "Começar do zero" limpa tudo.
--
-- As tabelas têm o prefixo est_ pra não esbarrar em outros sistemas que
-- usem o mesmo banco.
-- ============================================================================

-- ---------- 1. tabelas principais ----------

create table if not exists public.est_clinicas (
  id uuid primary key default gen_random_uuid(),
  nome text not null default 'Minha clínica',
  semeada boolean not null default false,   -- a demonstração já entrou nesta clínica?
  criado_em timestamptz not null default now(),
  slug text,                                 -- endereço do link de agendamento (/a/nome-da-clinica)
  -- o liga e desliga do link fica aqui, e não no cadastro da clínica, porque o cadastro é regravado inteiro por
  -- qualquer aparelho: um notebook que ficou dias sem internet não pode religar o link sozinho.
  link_ligado boolean not null default false,
  constraint est_clinicas_slug_formato
    check (slug is null or (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40))
);
create unique index if not exists est_clinicas_slug_unico on public.est_clinicas (slug) where slug is not null;

create table if not exists public.est_membros (
  clinica_id uuid not null references public.est_clinicas on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  papel text not null default 'dono',
  criado_em timestamptz not null default now(),
  primary key (clinica_id, user_id)
);
create index if not exists est_membros_user on public.est_membros (user_id);

-- tudo o que o sistema guarda: uma linha por cliente, lead, horário, lançamento
create table if not exists public.est_itens (
  clinica_id uuid not null references public.est_clinicas on delete cascade,
  colecao text not null,
  id text not null,
  dados jsonb not null default '{}',
  apagado boolean not null default false,   -- nada é apagado de vez
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid,
  primary key (clinica_id, colecao, id),
  constraint est_itens_colecao check (colecao in ('clinica','profissionais','salas','servicos','etapas','modelos','clientes','leads','mensagens','agendamentos','espera','orcamentos','pacotes','lancamentos','prontuario','anamneses','documentos','fotos')),
  constraint est_itens_id check (char_length(id) between 1 and 80),
  constraint est_itens_tamanho check (pg_column_size(dados) < 600000)
);
create index if not exists est_itens_sinc on public.est_itens (clinica_id, atualizado_em);

alter table public.est_clinicas enable row level security;
alter table public.est_membros enable row level security;
alter table public.est_itens enable row level security;

-- ---------- 2. regras de acesso (RLS): cada conta só vê e mexe na clínica dela ----------

-- as funções das regras ficam fora da API
create schema if not exists est_privado;
revoke all on schema est_privado from public;
grant usage on schema est_privado to authenticated, service_role;

create or replace function est_privado.est_e_membro(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.est_membros m where m.clinica_id = c and m.user_id = (select auth.uid()));
$$;
create or replace function est_privado.est_e_membro_txt(c text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.est_membros m where m.clinica_id::text = c and m.user_id = (select auth.uid()));
$$;
revoke all on function est_privado.est_e_membro(uuid), est_privado.est_e_membro_txt(text) from public;
grant execute on function est_privado.est_e_membro(uuid), est_privado.est_e_membro_txt(text) to authenticated, service_role;

drop policy if exists est_clinicas_ver on public.est_clinicas;
create policy est_clinicas_ver on public.est_clinicas for select to authenticated using (est_privado.est_e_membro(id));
drop policy if exists est_clinicas_mudar on public.est_clinicas;
create policy est_clinicas_mudar on public.est_clinicas for update to authenticated using (est_privado.est_e_membro(id)) with check (est_privado.est_e_membro(id));
drop policy if exists est_membros_ver on public.est_membros;
create policy est_membros_ver on public.est_membros for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists est_itens_ver on public.est_itens;
create policy est_itens_ver on public.est_itens for select to authenticated using (est_privado.est_e_membro(clinica_id));
drop policy if exists est_itens_criar on public.est_itens;
create policy est_itens_criar on public.est_itens for insert to authenticated with check (est_privado.est_e_membro(clinica_id));
drop policy if exists est_itens_mudar on public.est_itens;
create policy est_itens_mudar on public.est_itens for update to authenticated using (est_privado.est_e_membro(clinica_id)) with check (est_privado.est_e_membro(clinica_id));

-- A conta da clínica não altera a linha dela à vontade: só marca "semeada" (a demonstração já entrou).
-- O endereço do link muda só pela função est_definir_endereco e o liga e desliga só pela est_ligar_link.
revoke update on public.est_clinicas from anon, authenticated;
grant update (semeada) on public.est_clinicas to authenticated;

-- carimbo de quando e quem mexeu por último
create or replace function public.est_carimbo() returns trigger language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := clock_timestamp();
  new.atualizado_por := auth.uid();
  return new;
end $$;
revoke all on function public.est_carimbo() from public, anon, authenticated;
drop trigger if exists est_itens_carimbo on public.est_itens;
create trigger est_itens_carimbo before insert or update on public.est_itens for each row execute function public.est_carimbo();

-- ============================================================================
-- 3. agendamento online pela cliente
-- ----------------------------------------------------------------------------
-- A cliente abre o link da clínica sem login, vê os horários livres e pede um horário. O pedido segura a vaga na
-- agenda e a recepção aceita ou recusa no CRM. Sem WhatsApp automático e sem pagamento.
--
-- Quem não entrou só enxerga e só faz o que as 5 funções est_pub_* deixam. Elas rodam com permissão de dono do banco
-- (security definer), então cada uma:
--   confere o tamanho de tudo o que recebe antes de qualquer outra coisa;
--   nunca devolve dado de cliente nem diz se um telefone já é de alguém;
--   não cria cliente nem lead: nome e telefone ficam no pedido, e quem liga o pedido a uma ficha é a recepção.
-- ============================================================================

create table if not exists est_privado.est_enderecos_antigos (
  slug text primary key,
  clinica_id uuid not null references public.est_clinicas on delete cascade,
  trocado_em timestamptz not null default now()
);

-- ---------- 2. registro de cada pedido feito pelo link ----------
-- O código que a cliente recebe fica guardado só como hash, junto com o hash do telefone que ela informou.
create table if not exists public.est_reservas_online (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.est_clinicas on delete cascade,
  agendamento_id text not null,
  codigo_hash text not null unique,
  fone_hash text not null,
  criado_em timestamptz not null default now(),
  cancelado_em timestamptz
);
create index if not exists est_reservas_online_clinica on public.est_reservas_online (clinica_id, criado_em desc);
alter table public.est_reservas_online enable row level security;
revoke all on public.est_reservas_online from anon, authenticated;

-- ---------- 3. contador de tentativas (trava de abuso) ----------
-- Uma linha por origem e por hora. A origem entra como hash e a linha é apagada depois de 2 dias.
create unlogged table if not exists est_privado.est_cota (
  chave text not null,
  janela timestamptz not null,
  n int not null default 0,
  primary key (chave, janela)
);

-- ---------- 4. achar rápido os agendamentos de um dia ----------
create index if not exists est_itens_agenda_dia on public.est_itens (clinica_id, (dados->>'inicio')) where colecao = 'agendamentos' and not apagado;

-- ---------- ajudantes (esquema est_privado, fora da API) ----------

-- número inteiro que veio como texto dentro do JSON; qualquer coisa estranha vira o padrão
create or replace function est_privado.est_int(t text, padrao int) returns int language sql immutable set search_path = '' as $$
  select case when t ~ '^[0-9]{1,6}$' then t::int else padrao end;
$$;

-- 'HH:MM' em minutos desde a meia-noite (null se não for hora)
create or replace function est_privado.est_min(t text) returns int language sql immutable set search_path = '' as $$
  select case when t ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then substr(t, 1, 2)::int * 60 + substr(t, 4, 2)::int end;
$$;

create or replace function est_privado.est_hhmm(m int) returns text language sql immutable set search_path = '' as $$
  select lpad((m / 60)::text, 2, '0') || ':' || lpad((m % 60)::text, 2, '0');
$$;

-- telefone só com dígitos, sem zero à esquerda e sem o 55 do país
create or replace function est_privado.est_fone(t text) returns text language sql immutable set search_path = '' as $$
  select case when d ~ '^55[1-9][0-9]{9,10}$' then substr(d, 3) else d end
  from (select regexp_replace(regexp_replace(left(coalesce(t, ''), 60), '[^0-9]', '', 'g'), '^0+', '') as d) x;
$$;

-- telefone do jeito que o sistema mostra: (11) 99999-0000
create or replace function est_privado.est_fone_bonito(d text) returns text language sql immutable set search_path = '' as $$
  select case when char_length(d) = 11 then '(' || substr(d, 1, 2) || ') ' || substr(d, 3, 5) || '-' || substr(d, 8)
              when char_length(d) = 10 then '(' || substr(d, 1, 2) || ') ' || substr(d, 3, 4) || '-' || substr(d, 7)
              else d end;
$$;

-- hora de parede da clínica agora
create or replace function est_privado.est_agora(fuso text) returns timestamp language plpgsql stable set search_path = '' as $$
begin
  return (now() at time zone fuso);
exception when others then
  return (now() at time zone 'America/Sao_Paulo');
end $$;

-- cadastro da clínica (o item clinica/clinica)
create or replace function est_privado.est_cfg(c uuid) returns jsonb language sql stable set search_path = '' as $$
  select i.dados from public.est_itens i where i.clinica_id = c and i.colecao = 'clinica' and i.id = 'clinica' and not i.apagado;
$$;

-- regras do link com os padrões preenchidos e dentro de limites sãos.
-- Padrão conservador: 1 dia de antecedência, cancelar até 1 dia antes, preço escondido.
create or replace function est_privado.est_online(clinica jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'antecedenciaMin', least(greatest(est_privado.est_int(o->>'antecedenciaMin', 1440), 0), 20160),
    'janelaDias', least(greatest(est_privado.est_int(o->>'janelaDias', 30), 1), 180),
    'passo', case when est_privado.est_int(o->>'passo', 30) in (10, 15, 20, 30, 60) then est_privado.est_int(o->>'passo', 30) else 30 end,
    'folga', least(greatest(est_privado.est_int(o->>'folga', 0), 0), 120),
    'mostrarPreco', coalesce(o->>'mostrarPreco', '') = 'true',
    'cancelaAteHoras', least(greatest(est_privado.est_int(o->>'cancelaAteHoras', 24), 0), 720),
    'maxPendentes', least(greatest(est_privado.est_int(o->>'maxPendentes', 20), 1), 200),
    'aviso', left(coalesce(o->>'aviso', ''), 600),
    'abreFeriados', case when jsonb_typeof(o->'abreFeriados') = 'array' then o->'abreFeriados' else '[]'::jsonb end,
    'fuso', coalesce(nullif(left(clinica->>'fuso', 60), ''), 'America/Sao_Paulo')
  ) from (select case when jsonb_typeof(clinica->'online') = 'object' then clinica->'online' else '{}'::jsonb end as o) x;
$$;

-- feriado nacional, ou ponto facultativo em que quase toda clínica fecha. null = dia comum.
-- O link não oferece horário nesses dias, a não ser que a clínica marque que abre (online.abreFeriados).
-- A mesma lista está em js/dados.js (A.feriado), pra tela de configuração mostrar os próximos.
create or replace function est_privado.est_feriado(dia date) returns text language plpgsql immutable set search_path = '' as $$
declare
  y int := extract(year from dia)::int;
  a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; pascoa date;
begin
  case to_char(dia, 'MM-DD')
    when '01-01' then return 'Confraternização Universal';
    when '04-21' then return 'Tiradentes';
    when '05-01' then return 'Dia do Trabalho';
    when '09-07' then return 'Independência do Brasil';
    when '10-12' then return 'Nossa Senhora Aparecida';
    when '11-02' then return 'Finados';
    when '11-15' then return 'Proclamação da República';
    when '11-20' then return 'Consciência Negra';
    when '12-25' then return 'Natal';
    else null;
  end case;
  -- Páscoa (cálculo de Meeus) e os dias que andam com ela
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  pascoa := make_date(y, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
  if dia = pascoa - 2 then return 'Sexta-feira Santa'; end if;
  if dia = pascoa - 48 or dia = pascoa - 47 then return 'Carnaval'; end if;
  if dia = pascoa + 60 then return 'Corpus Christi'; end if;
  return null;
end $$;

-- horário de trabalho de um profissional num dia, em minutos [abre, fecha]. null = não atende nesse dia.
-- Vale o expediente próprio do profissional; sem ele, o da clínica. Sem nenhum salvo, o link não oferece horário:
-- a clínica tem que ter conferido os dias e horários pelo menos uma vez.
create or replace function est_privado.est_janela(clinica jsonb, prof jsonb, dia date) returns int[] language plpgsql immutable set search_path = '' as $$
declare
  e jsonb; par jsonb; a int; f int;
  dow text := extract(dow from dia)::int::text;
begin
  e := case when jsonb_typeof(prof->'expediente') = 'object' then prof->'expediente'
            when jsonb_typeof(clinica->'expediente') = 'object' then clinica->'expediente' end;
  if e is null then return null; end if;
  par := e->dow;
  if par is null or jsonb_typeof(par) <> 'array' then return null; end if;
  a := est_privado.est_min(par->>0); f := est_privado.est_min(par->>1);
  if a is null or f is null or f <= a then return null; end if;
  return array[a, f];
end $$;

-- de onde veio a chamada, pra contar tentativas. Só confia no cabeçalho que a borda da rede escreve
-- (cf-connecting-ip); o x-forwarded-for quem escreve é o próprio visitante. IPv6 conta pela rede (/64), não pelo aparelho.
create or replace function est_privado.est_origem_rede() returns text language plpgsql stable set search_path = '' as $$
declare cab jsonb; t text; ip inet;
begin
  begin
    cab := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    cab := null;
  end;
  t := btrim(left(coalesce(cab->>'cf-connecting-ip', ''), 80));
  if t = '' then return 'sem-ip'; end if;
  begin
    ip := t::inet;
  exception when others then
    return 'sem-ip';
  end;
  if family(ip) = 6 then return host(network(set_masklen(ip, 64))); end if;
  return host(ip);
end $$;

-- soma uma tentativa na hora atual e devolve quantas já foram. É uma instrução só, então dois pedidos
-- ao mesmo tempo nunca contam como um. De vez em quando apaga o que tem mais de 2 dias.
create or replace function est_privado.est_conta(p_chave text) returns int language plpgsql volatile set search_path = '' as $$
declare v int;
begin
  insert into est_privado.est_cota as k (chave, janela, n)
  values (encode(sha256(convert_to(p_chave, 'utf8')), 'hex'), date_trunc('hour', now()), 1)
  on conflict (chave, janela) do update set n = k.n + 1
  returning k.n into v;
  if v = 1 and random() < 0.05 then
    delete from est_privado.est_cota z where z.janela < now() - interval '2 days';
  end if;
  return v;
end $$;

-- data que veio como texto dentro do JSON ('YYYY-MM-DD...'); se não for data de verdade, devolve null em vez de quebrar
create or replace function est_privado.est_dia(t text) returns date language plpgsql immutable set search_path = '' as $$
begin
  if t is null or left(t, 10) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null; end if;
  return left(t, 10)::date;
exception when others then
  return null;
end $$;

-- horários livres de um serviço num dia: uma linha por (hora, profissional que pode atender).
-- É a única regra de horário livre do sistema: a lista que a cliente vê e a conferência na hora de gravar saem daqui.
-- Quem pode atender: profissional que aparece no link e está marcado em "quem faz" do serviço. Serviço sem ninguém
-- marcado só vale quando a clínica tem um profissional só (com dois ou mais, o link nunca escolhe por conta própria).
create or replace function est_privado.est_livres(c uuid, clinica jsonb, servico jsonb, p_prof text, dia date)
returns table (hora int, prof_id text, carga int, ordem int) language plpgsql stable set search_path = '' as $$
declare
  o jsonb := est_privado.est_online(clinica);
  passo int := (o->>'passo')::int;
  folga int := (o->>'folga')::int;
  dur int := est_privado.est_int(servico->>'duracao', 0);
  agora timestamp := est_privado.est_agora(o->>'fuso');
  minimo timestamp := agora + make_interval(mins => (o->>'antecedenciaMin')::int);
  quem jsonb := case when jsonb_typeof(servico->'profs') = 'array' then servico->'profs' else '[]'::jsonb end;
  no_link int;
begin
  if dur < 5 or dur > 720 then return; end if;
  if dia < agora::date or dia > agora::date + (o->>'janelaDias')::int then return; end if;
  if est_privado.est_feriado(dia) is not null and not (o->'abreFeriados' ? dia::text) then return; end if;
  select count(*) into no_link from public.est_itens p
  where p.clinica_id = c and p.colecao = 'profissionais' and not p.apagado and coalesce(p.dados->>'online', 'true') <> 'false';

  return query
  with ocupado as (
    -- tudo o que toca este dia, em minutos contados da meia-noite dele. Bloqueio pode ter começado dias antes
    -- (férias num item só) ou valer o dia inteiro, então a busca olha 60 dias pra trás.
    select coalesce(i.dados->>'profId', '') as prof, coalesce(i.dados->>'tipo', '') as tipo,
           case when i.dados->>'diaInteiro' = 'true' then b.d * 1440 else b.d * 1440 + b.m end as ini,
           case when i.dados->>'diaInteiro' = 'true' then b.d * 1440 + 1440 else b.d * 1440 + b.m + est_privado.est_int(i.dados->>'duracao', 30) end as fim
    from public.est_itens i
    cross join lateral (select (est_privado.est_dia(i.dados->>'inicio') - dia) as d, est_privado.est_min(substr(i.dados->>'inicio', 12, 5)) as m) b
    where i.clinica_id = c and i.colecao = 'agendamentos' and not i.apagado
      and i.dados->>'inicio' >= (dia - 60)::text and i.dados->>'inicio' < (dia + 1)::text
      and coalesce(i.dados->>'status', '') not in ('cancelado', 'faltou')
      and b.d is not null and b.m is not null
  ),
  profs as (
    select p.id, est_privado.est_int(p.dados->>'_o', 0) as ord, est_privado.est_janela(clinica, p.dados, dia) as j,
           case when p.dados ? 'almoco' then p.dados->'almoco' else clinica->'almoco' end as al
    from public.est_itens p
    where p.clinica_id = c and p.colecao = 'profissionais' and not p.apagado
      and coalesce(p.dados->>'online', 'true') <> 'false'
      and (p_prof = '' or p.id = p_prof)
      and (quem ? p.id or (jsonb_array_length(quem) = 0 and no_link = 1))
  ),
  cand as (
    select p.id, p.ord, t.h
    from profs p
    cross join lateral (select est_privado.est_min(p.al->>0) as ai, est_privado.est_min(p.al->>1) as af) l
    cross join lateral (
      -- a grade de passo em passo, mais o horário colado no fim de cada atendimento (pra não sobrar buraco)
      select g as h from generate_series(p.j[1], p.j[2] - dur, passo) as g
      union
      select x.fim + folga from ocupado x where x.prof = p.id and x.tipo = 'atendimento'
    ) t
    where p.j is not null and t.h >= p.j[1] and t.h + dur <= p.j[2]
      and (dia::timestamp + make_interval(mins => t.h)) >= minimo
      -- o almoço só vale quando cai no meio do expediente daquele dia
      and not (jsonb_typeof(p.al) = 'array' and l.ai is not null and l.af is not null and l.ai > p.j[1] and l.af < p.j[2]
               and t.h < l.af and t.h + dur > l.ai)
      -- a folga só vale em volta de atendimento; bloqueio (reunião, férias) não precisa de tempo de preparo
      and not exists (
        select 1 from ocupado x
        where (x.prof = p.id or (x.tipo = 'bloqueio' and x.prof = ''))
          and t.h < x.fim + (case when x.tipo = 'atendimento' then folga else 0 end)
          and t.h + dur + (case when x.tipo = 'atendimento' then folga else 0 end) > x.ini)
  )
  select k.h, k.id, (select count(*)::int from ocupado x where x.prof = k.id and x.tipo = 'atendimento' and x.ini >= 0), k.ord
  from cand k;
end $$;

-- clínica e regras a partir do endereço do link. Endereço antigo continua valendo pra mesma clínica.
-- c vazio = o endereço não existe. aberto = o link está ligado.
create or replace function est_privado.est_abrir(p_slug text, out c uuid, out clinica jsonb, out o jsonb, out aberto boolean) language plpgsql stable set search_path = '' as $$
declare s text := lower(btrim(left(coalesce(p_slug, ''), 60))); lig boolean;
begin
  aberto := false;
  if s !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then return; end if;
  select k.id, k.link_ligado into c, lig from public.est_clinicas k where k.slug = s;
  if c is null then
    select k.id, k.link_ligado into c, lig
    from est_privado.est_enderecos_antigos x join public.est_clinicas k on k.id = x.clinica_id where x.slug = s;
  end if;
  if c is null then return; end if;
  clinica := est_privado.est_cfg(c);
  -- conta sem cadastro, ou ainda com as clientes inventadas da demonstração: é como se o endereço não existisse
  if clinica is null or coalesce(clinica->>'demo', '') = 'true' then c := null; clinica := null; return; end if;
  o := est_privado.est_online(clinica);
  aberto := coalesce(lig, false);
end $$;

-- serviços que aparecem no link, cada um com quem pode fazer. link = 'todos' (qualquer pessoa) ou 'clientes' (pra quem já veio).
create or replace function est_privado.est_servicos(c uuid) returns table (id text, dados jsonb, profs jsonb) language sql stable set search_path = '' as $$
  with p as (
    select i.id, est_privado.est_int(i.dados->>'_o', 0) as ord from public.est_itens i
    where i.clinica_id = c and i.colecao = 'profissionais' and not i.apagado and coalesce(i.dados->>'online', 'true') <> 'false'
  )
  select s.id, s.dados, q.ids
  from public.est_itens s
  cross join lateral (
    select jsonb_agg(p.id order by p.ord, p.id) as ids from p
    where (jsonb_typeof(s.dados->'profs') = 'array' and s.dados->'profs' ? p.id)
       or ((jsonb_typeof(s.dados->'profs') is distinct from 'array' or jsonb_array_length(s.dados->'profs') = 0) and (select count(*) from p) = 1)
  ) q
  where s.clinica_id = c and s.colecao = 'servicos' and not s.apagado and s.dados->>'link' in ('todos', 'clientes')
    and est_privado.est_int(s.dados->>'duracao', 0) between 5 and 720 and q.ids is not null;
$$;

-- ---------- o que a página pública chama (esquema public, sem login) ----------

-- 1. dados da clínica pra montar a página: serviços e profissionais que aparecem no link.
-- Só devolve o que a própria clínica escolheu divulgar. Nada de cliente, nada de agenda.
-- null = esse endereço não existe. {ligado:false} = existe, mas a clínica não está marcando pelo link agora.
create or replace function public.est_pub_clinica(p_slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a record; mostra boolean; contato jsonb;
begin
  if octet_length(coalesce(p_slug, '')) > 60 then return null; end if;
  a := est_privado.est_abrir(p_slug);
  if a.c is null then return null; end if;
  contato := jsonb_build_object(
    'nome', left(coalesce(a.clinica->>'nome', ''), 120),
    'telefone', left(coalesce(a.clinica->>'telefone', ''), 40),
    'whatsapp', est_privado.est_fone(a.clinica->>'whatsapp'));
  -- link desligado: a página ainda mostra de quem é e como falar com a clínica, e mais nada
  if not a.aberto then return contato || jsonb_build_object('ligado', false); end if;
  mostra := (a.o->>'mostrarPreco')::boolean;
  return contato || jsonb_build_object(
    'ligado', true,
    'endereco', left(coalesce(a.clinica->>'endereco', ''), 200),
    'aviso', a.o->>'aviso',
    'fuso', a.o->>'fuso',
    'janelaDias', (a.o->>'janelaDias')::int,
    'cancelaAteHoras', (a.o->>'cancelaAteHoras')::int,
    'hoje', est_privado.est_agora(a.o->>'fuso')::date::text,
    -- só aparece profissional que faz algum serviço do link
    'profissionais', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nome', left(coalesce(p.dados->>'nome', ''), 80), 'area', left(coalesce(p.dados->>'area', ''), 80))
                       order by est_privado.est_int(p.dados->>'_o', 0), p.id)
      from public.est_itens p
      where p.clinica_id = a.c and p.colecao = 'profissionais' and not p.apagado
        and exists (select 1 from est_privado.est_servicos(a.c) s where s.profs ? p.id)), '[]'::jsonb),
    'servicos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'nome', left(coalesce(s.dados->>'nome', ''), 100), 'duracao', est_privado.est_int(s.dados->>'duracao', 30),
               'preco', case when mostra and jsonb_typeof(s.dados->'preco') = 'number' and (s.dados->>'preco')::numeric > 0 then s.dados->'preco' end,
               'descricao', left(coalesce(s.dados->>'descricao', ''), 300), 'soClientes', s.dados->>'link' = 'clientes', 'profs', s.profs)
             order by est_privado.est_int(s.dados->>'_o', 0), s.id)
      from est_privado.est_servicos(a.c) s), '[]'::jsonb)
  );
end $$;

-- 2. horários livres de um serviço a partir de um dia, por até 14 dias. p_prof vazio = qualquer profissional.
create or replace function public.est_pub_horarios(p_slug text, p_servico text, p_prof text, p_dia date, p_dias int default 7)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  a record; servico jsonb; hoje date; ini date; fim date; d date; horas jsonb; saida jsonb := '[]'::jsonb;
  n int := least(greatest(coalesce(p_dias, 7), 1), 14);
begin
  -- data infinita ou texto gigante não passam daqui
  if octet_length(coalesce(p_slug, '')) > 60 or octet_length(coalesce(p_servico, '')) > 100 or octet_length(coalesce(p_prof, '')) > 100
     or p_dia is null or not isfinite(p_dia) then return null; end if;
  a := est_privado.est_abrir(p_slug);
  if a.c is null or not a.aberto then return null; end if;
  select s.dados || jsonb_build_object('profs', s.profs) into servico from est_privado.est_servicos(a.c) s where s.id = coalesce(p_servico, '');
  if servico is null then return jsonb_build_object('dias', saida); end if;
  hoje := est_privado.est_agora(a.o->>'fuso')::date;
  ini := greatest(p_dia, hoje);
  fim := least(ini + (n - 1), hoje + (a.o->>'janelaDias')::int);
  d := ini;
  while d <= fim loop
    select coalesce(jsonb_agg(est_privado.est_hhmm(x.h) order by x.h), '[]'::jsonb) into horas
    from (select distinct l.hora as h from est_privado.est_livres(a.c, a.clinica, servico, coalesce(p_prof, ''), d) l) x;
    saida := saida || jsonb_build_object('dia', d::text, 'horas', horas, 'feriado', est_privado.est_feriado(d));
    d := d + 1;
  end loop;
  return jsonb_build_object('dias', saida);
end $$;

-- 3. gravar o pedido de horário. Devolve {ok:true, codigo, ...} ou {ok:false, motivo}.
-- motivo: fechado (link desligado), invalido (dado mal preenchido), limite (qualquer trava de abuso, sem dizer qual),
-- ocupado (não está mais livre), repetido (ela mesma já tem pedido nesse horário), tente (muita gente ao mesmo tempo, é só repetir).
-- p_codigo: a página cria o código antes de enviar. Se a resposta se perder e ela enviar de novo, volta o mesmo pedido.
-- O pedido entra na agenda sem ficha (clienteId vazio), com o nome e o telefone que a pessoa escreveu.
-- p_prova fica reservado pra um desafio contra robô numa próxima etapa.
-- pedido já gravado com este código nesta clínica (a página repetiu o envio): devolve a mesma resposta de antes
create or replace function est_privado.est_ja_pedido(c uuid, codigo text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('ok', true, 'codigo', codigo, 'repetido', true, 'inicio', i.dados->>'inicio', 'duracao', est_privado.est_int(i.dados->>'duracao', 30),
    'servico', left(coalesce((select s.dados->>'nome' from public.est_itens s where s.clinica_id = c and s.colecao = 'servicos' and s.id = i.dados->>'servicoId'), ''), 100),
    'profissional', left(coalesce((select p.dados->>'nome' from public.est_itens p where p.clinica_id = c and p.colecao = 'profissionais' and p.id = i.dados->>'profId'), ''), 80))
  from public.est_reservas_online r
  join public.est_itens i on i.clinica_id = r.clinica_id and i.colecao = 'agendamentos' and i.id = r.agendamento_id and not i.apagado
  where r.clinica_id = c and r.codigo_hash = encode(sha256(convert_to(codigo, 'utf8')), 'hex');
$$;

create or replace function public.est_pub_agendar(p_slug text, p_servico text, p_prof text, p_inicio text, p_nome text, p_telefone text,
  p_obs text default '', p_armadilha text default '', p_origem text default '', p_codigo text default '', p_prova text default '')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  a record; servico jsonb; nome text; fone text; obs text; canal text; dia date; v_hora int; dur int;
  agora_txt text; rede text; n int; livre record; prof_nome text; ag_id text; codigo text; ja jsonb;
  letra constant text := 'A-Za-zÀ-ÖØ-öø-ÿ';
begin
  -- tamanho de tudo, antes de qualquer outra conta
  if octet_length(coalesce(p_slug, '')) > 60 or octet_length(coalesce(p_servico, '')) > 100 or octet_length(coalesce(p_prof, '')) > 100
     or octet_length(coalesce(p_inicio, '')) > 20 or octet_length(coalesce(p_nome, '')) > 400 or octet_length(coalesce(p_telefone, '')) > 40
     or octet_length(coalesce(p_obs, '')) > 1200 or octet_length(coalesce(p_armadilha, '')) > 400 or octet_length(coalesce(p_origem, '')) > 40
     or octet_length(coalesce(p_codigo, '')) > 40 or octet_length(coalesce(p_prova, '')) > 4000 then
    return jsonb_build_object('ok', false, 'motivo', 'invalido');
  end if;
  a := est_privado.est_abrir(p_slug);
  if a.c is null or not a.aberto then return jsonb_build_object('ok', false, 'motivo', 'fechado'); end if;
  codigo := lower(coalesce(p_codigo, ''));
  if codigo <> '' and codigo !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'motivo', 'invalido'); end if;
  -- campo escondido que só robô preenche: finge que deu certo e não grava nada
  if coalesce(p_armadilha, '') <> '' then
    return jsonb_build_object('ok', true, 'codigo', coalesce(nullif(codigo, ''), replace(gen_random_uuid()::text, '-', '')), 'inicio', left(p_inicio, 16));
  end if;

  -- toda tentativa conta, dê certo ou não
  rede := est_privado.est_origem_rede();
  n := est_privado.est_conta('ip:' || rede || ':' || a.c::text);
  if n > (case when rede = 'sem-ip' then 30 else 10 end) then return jsonb_build_object('ok', false, 'motivo', 'limite'); end if;

  -- o mesmo pedido de novo (a resposta se perdeu no caminho e a página repetiu): devolve o que já está gravado
  if codigo <> '' then
    ja := est_privado.est_ja_pedido(a.c, codigo);
    if ja is not null then return ja; end if;
  end if;

  -- nome: só letra, espaço, apóstrofo, hífen e ponto. Assim ele não carrega link nem texto escondido pra dentro da agenda.
  nome := btrim(regexp_replace(translate(coalesce(p_nome, ''), U&'\00A0\2007\2009\202F\3000', '     '), '[[:space:]]+', ' ', 'g'));
  fone := est_privado.est_fone(p_telefone);
  obs := left(btrim(regexp_replace(regexp_replace(coalesce(p_obs, ''), '[[:cntrl:]]', ' ', 'g'), '[[:space:]]+', ' ', 'g')), 200);
  canal := case when p_origem in ('instagram', 'google', 'anuncio', 'whatsapp', 'indicacao', 'site') then p_origem else '' end;
  if char_length(nome) not between 2 and 80 or nome !~ ('^[' || letra || '][' || letra || ''' .-]*$') or nome !~ ('[' || letra || '].*[' || letra || ']')
     or fone !~ '^[1-9][0-9]{9,10}$' or coalesce(p_inicio, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' then
    return jsonb_build_object('ok', false, 'motivo', 'invalido');
  end if;
  dia := est_privado.est_dia(p_inicio);
  v_hora := est_privado.est_min(substr(p_inicio, 12, 5));
  select s.dados || jsonb_build_object('profs', s.profs) into servico from est_privado.est_servicos(a.c) s where s.id = coalesce(p_servico, '');
  if dia is null or v_hora is null or servico is null then return jsonb_build_object('ok', false, 'motivo', 'invalido'); end if;
  dur := est_privado.est_int(servico->>'duracao', 30);

  -- primeira conferência, sem trava: pedido pra horário que não existe morre aqui
  if not exists (select 1 from est_privado.est_livres(a.c, a.clinica, servico, coalesce(p_prof, ''), dia) l where l.hora = v_hora) then
    return jsonb_build_object('ok', false, 'motivo', 'ocupado');
  end if;

  -- travas por telefone e por clínica. Vêm depois do horário e respondem igual, pra não revelar nada sobre ninguém.
  agora_txt := to_char(est_privado.est_agora(a.o->>'fuso'), 'YYYY-MM-DD"T"HH24:MI');
  if (select count(*) from public.est_itens g
      where g.clinica_id = a.c and g.colecao = 'agendamentos' and not g.apagado and g.dados->>'origem' = 'online'
        and g.dados->>'inicio' >= agora_txt and coalesce(g.dados->>'status', '') in ('aconfirmar', 'confirmado')
        and est_privado.est_fone(g.dados->>'telefoneInformado') = fone) >= 3
     or (select count(*) from public.est_itens g
      where g.clinica_id = a.c and g.colecao = 'agendamentos' and not g.apagado and g.dados->>'origem' = 'online'
        and g.dados->>'inicio' >= agora_txt and g.dados->>'status' = 'aconfirmar' and coalesce(g.dados->>'clienteId', '') = '') >= (a.o->>'maxPendentes')::int then
    return jsonb_build_object('ok', false, 'motivo', 'limite');
  end if;

  -- um pedido por vez em cada dia da clínica, pra duas pessoas não levarem o mesmo horário.
  -- Quem esperar mais de 2 segundos recebe "tente" e repete.
  begin
    perform set_config('lock_timeout', '2000', true);
    perform pg_advisory_xact_lock(hashtextextended('estetiz:' || a.c::text || ':' || dia::text, 0));
  exception when lock_not_available then
    return jsonb_build_object('ok', false, 'motivo', 'tente');
  end;
  -- dois toques no botão: o segundo chega aqui depois do primeiro já ter gravado
  if codigo <> '' then
    ja := est_privado.est_ja_pedido(a.c, codigo);
    if ja is not null then return ja; end if;
  end if;
  -- a mesma pessoa não pede dois horários em cima um do outro (é o que acontecia quando a resposta se perdia e ela tentava de novo)
  if exists (select 1 from public.est_itens g
      where g.clinica_id = a.c and g.colecao = 'agendamentos' and not g.apagado and g.dados->>'origem' = 'online'
        and coalesce(g.dados->>'status', '') in ('aconfirmar', 'confirmado') and left(g.dados->>'inicio', 10) = dia::text
        and est_privado.est_fone(g.dados->>'telefoneInformado') = fone
        and est_privado.est_min(substr(g.dados->>'inicio', 12, 5)) < v_hora + dur
        and est_privado.est_min(substr(g.dados->>'inicio', 12, 5)) + est_privado.est_int(g.dados->>'duracao', 30) > v_hora) then
    return jsonb_build_object('ok', false, 'motivo', 'repetido');
  end if;
  -- "tanto faz" fica com quem tem menos atendimento no dia
  select l.prof_id into livre
  from est_privado.est_livres(a.c, a.clinica, servico, coalesce(p_prof, ''), dia) l
  where l.hora = v_hora order by l.carga, l.ordem, l.prof_id limit 1;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'ocupado'); end if;
  select left(coalesce(p.dados->>'nome', ''), 80) into prof_nome from public.est_itens p
  where p.clinica_id = a.c and p.colecao = 'profissionais' and p.id = livre.prof_id;

  ag_id := 'on' || left(replace(gen_random_uuid()::text, '-', ''), 14);
  insert into public.est_itens (clinica_id, colecao, id, dados) values (a.c, 'agendamentos', ag_id, jsonb_build_object(
    'id', ag_id, 'tipo', 'atendimento', 'status', 'aconfirmar', 'clienteId', '', 'servicoId', p_servico, 'profId', livre.prof_id, 'salaId', '',
    'inicio', p_inicio, 'duracao', dur, 'obs', obs, 'pacoteId', '', 'origem', 'online', 'criadoEm', agora_txt,
    'nomeInformado', nome, 'telefoneInformado', est_privado.est_fone_bonito(fone), 'canal', canal, 'aceite', 'v1'));

  -- código de 32 letras e números: vem da página (pra ela poder repetir o pedido sem duplicar) ou nasce aqui. Só o hash fica no banco.
  if codigo = '' then codigo := replace(gen_random_uuid()::text, '-', ''); end if;
  insert into public.est_reservas_online (clinica_id, agendamento_id, codigo_hash, fone_hash)
  values (a.c, ag_id, encode(sha256(convert_to(codigo, 'utf8')), 'hex'), encode(sha256(convert_to(fone, 'utf8')), 'hex'));
  if random() < 0.02 then delete from public.est_reservas_online r where r.criado_em < now() - interval '240 days'; end if;
  return jsonb_build_object('ok', true, 'codigo', codigo, 'inicio', p_inicio, 'duracao', dur,
    'servico', left(coalesce(servico->>'nome', ''), 100), 'profissional', prof_nome);
exception when unique_violation then
  -- código que já existe em outra clínica: não diz nada além de inválido
  return jsonb_build_object('ok', false, 'motivo', 'invalido');
end $$;

-- pedido a partir do código. Só vale enquanto o agendamento for o mesmo que a pessoa pediu: veio do link, não foi
-- apagado, continua com o telefone dela e não passou há mais de 30 dias. Se a recepção reaproveitar o horário pra
-- outra cliente, o código antigo deixa de enxergar e de cancelar.
create or replace function est_privado.est_reserva(p_codigo text, out c uuid, out ag jsonb, out reserva_id uuid, out ag_id text) language plpgsql stable set search_path = '' as $$
declare fh text;
begin
  if octet_length(coalesce(p_codigo, '')) <> 32 or p_codigo !~ '^[0-9a-f]{32}$' then return; end if;
  select r.id, r.clinica_id, r.agendamento_id, r.fone_hash, i.dados into reserva_id, c, ag_id, fh, ag
  from public.est_reservas_online r
  left join public.est_itens i on i.clinica_id = r.clinica_id and i.colecao = 'agendamentos' and i.id = r.agendamento_id and not i.apagado
  where r.codigo_hash = encode(sha256(convert_to(p_codigo, 'utf8')), 'hex');
  if ag is not null and (
       ag->>'origem' is distinct from 'online'
       or encode(sha256(convert_to(est_privado.est_fone(ag->>'telefoneInformado'), 'utf8')), 'hex') <> fh
       or left(coalesce(ag->>'inicio', ''), 10) < to_char(now() - interval '31 days', 'YYYY-MM-DD')) then
    ag := null;
  end if;
end $$;

-- 4. "meu horário": o que a pessoa vê quando volta ao link com o código dela
create or replace function public.est_pub_reserva(p_codigo text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r record; clinica jsonb; o jsonb; agora timestamp; ini timestamp; st text; base jsonb;
begin
  r := est_privado.est_reserva(p_codigo);
  if r.c is null then return null; end if;
  clinica := coalesce(est_privado.est_cfg(r.c), '{}'::jsonb);
  o := est_privado.est_online(clinica);
  base := jsonb_build_object(
    'slug', (select k.slug from public.est_clinicas k where k.id = r.c),
    'cancelaAteHoras', (o->>'cancelaAteHoras')::int,
    'aviso', o->>'aviso',
    'fuso', o->>'fuso',
    'clinica', jsonb_build_object('nome', left(coalesce(clinica->>'nome', ''), 120), 'telefone', left(coalesce(clinica->>'telefone', ''), 40),
      'whatsapp', est_privado.est_fone(clinica->>'whatsapp'), 'endereco', left(coalesce(clinica->>'endereco', ''), 200)));
  -- a clínica apagou o horário ou passou pra outra pessoa: a dona do código só fica sabendo que ele não vale mais
  if r.ag is null then return base || jsonb_build_object('status', 'removido', 'podeCancelar', false, 'aceito', false, 'passou', false); end if;
  agora := est_privado.est_agora(o->>'fuso');
  st := coalesce(r.ag->>'status', '');
  begin
    ini := replace(r.ag->>'inicio', 'T', ' ')::timestamp;
  exception when others then
    ini := null;
  end;
  return base || jsonb_build_object(
    'status', st, 'inicio', r.ag->>'inicio', 'duracao', est_privado.est_int(r.ag->>'duracao', 30),
    'servico', left(coalesce((select s.dados->>'nome' from public.est_itens s where s.clinica_id = r.c and s.colecao = 'servicos' and s.id = r.ag->>'servicoId'), ''), 100),
    'profissional', left(coalesce((select p.dados->>'nome' from public.est_itens p where p.clinica_id = r.c and p.colecao = 'profissionais' and p.id = r.ag->>'profId'), ''), 80),
    'aceito', st <> 'aconfirmar',
    'canceladoPor', case when st <> 'cancelado' then '' when r.ag->>'canceladoPor' = 'cliente' then 'cliente' else 'clinica' end,
    'passou', ini is not null and ini < agora,
    'podeCancelar', st in ('aconfirmar', 'confirmado') and ini is not null and ini >= agora + make_interval(hours => (o->>'cancelaAteHoras')::int));
end $$;

-- 5. a pessoa cancela o próprio horário, até o prazo que a clínica definiu
create or replace function public.est_pub_cancelar(p_codigo text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r record; o jsonb; agora timestamp; ini timestamp; st text;
begin
  r := est_privado.est_reserva(p_codigo);
  if r.c is null or r.ag is null then return jsonb_build_object('ok', false, 'motivo', 'nao_achei'); end if;
  if est_privado.est_conta('cancela:' || est_privado.est_origem_rede() || ':' || r.c::text) > 20 then return jsonb_build_object('ok', false, 'motivo', 'limite'); end if;
  o := est_privado.est_online(coalesce(est_privado.est_cfg(r.c), '{}'::jsonb));
  agora := est_privado.est_agora(o->>'fuso');
  st := coalesce(r.ag->>'status', '');
  if st = 'cancelado' then return jsonb_build_object('ok', true); end if;
  begin
    ini := replace(r.ag->>'inicio', 'T', ' ')::timestamp;
  exception when others then
    ini := null;
  end;
  if st not in ('aconfirmar', 'confirmado') or ini is null or ini < agora + make_interval(hours => (o->>'cancelaAteHoras')::int) then
    return jsonb_build_object('ok', false, 'motivo', 'tarde');
  end if;
  update public.est_itens i
  set dados = i.dados || jsonb_build_object('status', 'cancelado', 'canceladoPor', 'cliente', 'canceladoEm', to_char(agora, 'YYYY-MM-DD"T"HH24:MI'))
  where i.clinica_id = r.c and i.colecao = 'agendamentos' and i.id = r.ag_id and not i.apagado;
  update public.est_reservas_online x set cancelado_em = now() where x.id = r.reserva_id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- endereço do link: só a conta da clínica muda, e só por aqui ----------
-- O endereço antigo fica guardado e continua abrindo a mesma clínica, então um link já divulgado nunca passa pra outra.
create or replace function public.est_definir_endereco(p_clinica uuid, p_slug text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s text := lower(btrim(left(coalesce(p_slug, ''), 60))); atual text;
begin
  if p_clinica is null or (select auth.uid()) is null or not est_privado.est_e_membro(p_clinica) then
    return jsonb_build_object('ok', false, 'motivo', 'proibido');
  end if;
  if s !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(s) not between 3 and 40 then return jsonb_build_object('ok', false, 'motivo', 'formato'); end if;
  if s = any (array['admin', 'api', 'app', 'www', 'suporte', 'ajuda', 'estetiz', 'agendar', 'agenda', 'login', 'entrar', 'conta', 'teste', 'demo', 'painel', 'site', 'contato', 'vendas', 'pagamento', 'oficial']) then
    return jsonb_build_object('ok', false, 'motivo', 'reservado');
  end if;
  select k.slug into atual from public.est_clinicas k where k.id = p_clinica for update;
  if atual = s then return jsonb_build_object('ok', true, 'endereco', s); end if;
  if est_privado.est_conta('endereco:' || p_clinica::text) > 5 then return jsonb_build_object('ok', false, 'motivo', 'limite'); end if;
  if exists (select 1 from public.est_clinicas k where k.slug = s and k.id <> p_clinica)
     or exists (select 1 from est_privado.est_enderecos_antigos x where x.slug = s and x.clinica_id <> p_clinica) then
    return jsonb_build_object('ok', false, 'motivo', 'ocupado');
  end if;
  if atual is not null then
    insert into est_privado.est_enderecos_antigos (slug, clinica_id) values (atual, p_clinica) on conflict (slug) do update set trocado_em = now();
  end if;
  delete from est_privado.est_enderecos_antigos x where x.slug = s and x.clinica_id = p_clinica;
  update public.est_clinicas k set slug = s where k.id = p_clinica;
  return jsonb_build_object('ok', true, 'endereco', s);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'motivo', 'ocupado');
end $$;

-- liga e desliga o link. Só liga com endereço escolhido e sem a demonstração dentro da conta.
create or replace function public.est_ligar_link(p_clinica uuid, p_ligado boolean) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare clinica jsonb; s text; lig boolean := coalesce(p_ligado, false);
begin
  if p_clinica is null or (select auth.uid()) is null or not est_privado.est_e_membro(p_clinica) then
    return jsonb_build_object('ok', false, 'motivo', 'proibido');
  end if;
  if lig then
    select k.slug into s from public.est_clinicas k where k.id = p_clinica;
    if s is null then return jsonb_build_object('ok', false, 'motivo', 'sem_endereco'); end if;
    clinica := est_privado.est_cfg(p_clinica);
    if clinica is null or coalesce(clinica->>'demo', '') = 'true' then return jsonb_build_object('ok', false, 'motivo', 'demonstracao'); end if;
    if jsonb_typeof(clinica->'expediente') is distinct from 'object' then return jsonb_build_object('ok', false, 'motivo', 'sem_horario'); end if;
  end if;
  update public.est_clinicas k set link_ligado = lig where k.id = p_clinica;
  return jsonb_build_object('ok', true, 'ligado', lig);
end $$;

-- ---------- o cancelamento da cliente não se perde ----------
-- O CRM grava o item inteiro. Um aparelho que ficou sem internet pode subir uma versão antiga do agendamento,
-- de antes de a cliente cancelar. Essa versão não tem o campo canceladoPor, então o banco mantém o cancelamento.
-- Pra reabrir de propósito, o CRM grava canceladoPor com outro valor.
create or replace function public.est_guarda_cancelamento() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.colecao = 'agendamentos' and old.dados->>'canceladoPor' = 'cliente' and not (new.dados ? 'canceladoPor') then
    new.dados := new.dados || jsonb_build_object('status', 'cancelado', 'canceladoPor', 'cliente', 'canceladoEm', old.dados->'canceladoEm');
  end if;
  return new;
end $$;
revoke all on function public.est_guarda_cancelamento() from public, anon, authenticated;
drop trigger if exists est_itens_guarda_cancelamento on public.est_itens;
create trigger est_itens_guarda_cancelamento before update on public.est_itens for each row execute function public.est_guarda_cancelamento();

-- ---------- quem pode chamar o quê ----------
-- os ajudantes só rodam por dentro das funções acima
revoke all on function est_privado.est_int(text, int), est_privado.est_min(text), est_privado.est_hhmm(int), est_privado.est_fone(text),
  est_privado.est_fone_bonito(text), est_privado.est_agora(text), est_privado.est_cfg(uuid), est_privado.est_online(jsonb), est_privado.est_feriado(date),
  est_privado.est_janela(jsonb, jsonb, date), est_privado.est_origem_rede(), est_privado.est_conta(text),
  est_privado.est_livres(uuid, jsonb, jsonb, text, date), est_privado.est_dia(text), est_privado.est_ja_pedido(uuid, text), est_privado.est_abrir(text), est_privado.est_servicos(uuid), est_privado.est_reserva(text) from public;
revoke all on est_privado.est_cota, est_privado.est_enderecos_antigos from public, anon, authenticated;
-- as 5 da página pública: qualquer pessoa, com ou sem login
revoke all on function public.est_pub_clinica(text), public.est_pub_horarios(text, text, text, date, int),
  public.est_pub_agendar(text, text, text, text, text, text, text, text, text, text, text), public.est_pub_reserva(text), public.est_pub_cancelar(text) from public;
grant execute on function public.est_pub_clinica(text), public.est_pub_horarios(text, text, text, date, int),
  public.est_pub_agendar(text, text, text, text, text, text, text, text, text, text, text), public.est_pub_reserva(text), public.est_pub_cancelar(text)
  to anon, authenticated, service_role;
-- endereço e liga e desliga do link: só quem está logado (cada função confere se a conta é da clínica)
revoke all on function public.est_definir_endereco(uuid, text), public.est_ligar_link(uuid, boolean) from public, anon;
grant execute on function public.est_definir_endereco(uuid, text), public.est_ligar_link(uuid, boolean) to authenticated, service_role;

-- ============================================================================
-- 4. fotos das clientes (pasta fechada no Storage)
--    Cada clínica só enxerga a própria pasta: <id da clínica>/<foto>.jpg
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('estetiz-fotos', 'estetiz-fotos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists est_fotos_ver on storage.objects;
create policy est_fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'estetiz-fotos' and est_privado.est_e_membro_txt((storage.foldername(name))[1]));
drop policy if exists est_fotos_criar on storage.objects;
create policy est_fotos_criar on storage.objects for insert to authenticated
  with check (bucket_id = 'estetiz-fotos' and est_privado.est_e_membro_txt((storage.foldername(name))[1]));
drop policy if exists est_fotos_mudar on storage.objects;
create policy est_fotos_mudar on storage.objects for update to authenticated
  using (bucket_id = 'estetiz-fotos' and est_privado.est_e_membro_txt((storage.foldername(name))[1]))
  with check (bucket_id = 'estetiz-fotos' and est_privado.est_e_membro_txt((storage.foldername(name))[1]));
drop policy if exists est_fotos_apagar on storage.objects;
create policy est_fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'estetiz-fotos' and est_privado.est_e_membro_txt((storage.foldername(name))[1]));

-- ============================================================================
-- 5. tempo real: o que um aparelho grava aparece nos outros em cerca de 1 segundo
-- ============================================================================

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'est_itens') then
    alter publication supabase_realtime add table public.est_itens;
  end if;
end $$;

-- ============================================================================
-- 6. conta nova ganha a própria clínica
--    Toda conta criada em Authentication > Users vira dona de uma clínica vazia.
--    No primeiro login entra a demonstração, e o botão "Começar do zero" limpa.
-- ============================================================================

create or replace function est_privado.est_nova_conta() returns trigger language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if exists (select 1 from public.est_membros m where m.user_id = new.id) then return new; end if;
  insert into public.est_clinicas (nome) values ('Minha clínica') returning id into c;
  insert into public.est_membros (clinica_id, user_id, papel) values (c, new.id, 'dono');
  return new;
end $$;
revoke all on function est_privado.est_nova_conta() from public, anon, authenticated;
drop trigger if exists est_nova_conta on auth.users;
create trigger est_nova_conta after insert on auth.users for each row execute function est_privado.est_nova_conta();

-- quem já tinha conta antes de rodar este arquivo também ganha a clínica
do $$
declare u record; c uuid;
begin
  for u in select x.id from auth.users x where not exists (select 1 from public.est_membros m where m.user_id = x.id) loop
    insert into public.est_clinicas (nome) values ('Minha clínica') returning id into c;
    insert into public.est_membros (clinica_id, user_id, papel) values (c, u.id, 'dono');
  end loop;
end $$;

notify pgrst, 'reload schema';

-- ============================================================================
-- FIM. Agora volte pro README e siga para o passo de configurar o login.
-- ============================================================================
