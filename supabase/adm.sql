-- Executar uma vez no SQL Editor do projeto SSMT. Transação atômica.
begin;
create schema ssmt_interno;
revoke all on schema ssmt_interno from public, anon, authenticated;
create table ssmt_interno.dono (
 unico boolean primary key default true check(unico),
 id uuid not null unique references auth.users(id) on delete restrict
);
do $$
declare titular uuid;
begin
 select id into strict titular from auth.users
 where id = 'COLE_AQUI_O_UUID_DO_ADMIN'::uuid
 and email_confirmed_at is not null and deleted_at is null;
 insert into ssmt_interno.dono(id) values(titular);
end $$;

create table ssmt_interno.equipe(
 id uuid primary key references auth.users(id) on delete cascade,
 ativo boolean not null
);
revoke all on all tables in schema ssmt_interno from public, anon, authenticated;

create function public.ssmt_base() returns uuid
language sql stable security definer set search_path = '' as $$
 select d.id from ssmt_interno.dono d
 where d.id = auth.uid() or exists (
 select 1 from ssmt_interno.equipe e where e.id = auth.uid() and e.ativo)
$$;

create function public.ssmt_equipe() returns table(uid uuid, login text, ativo boolean, confirmado boolean)
language plpgsql security definer set search_path = '' as $$
begin
 if not exists(select 1 from ssmt_interno.dono where id=auth.uid()) then
  raise exception 'Acesso restrito' using errcode='42501';
 end if;
 return query select u.id,u.email::text,e.ativo,u.email_confirmed_at is not null
 from auth.users u left join ssmt_interno.equipe e on e.id=u.id
 where u.id<>auth.uid() and u.deleted_at is null and u.email is not null
 order by lower(u.email);
end $$;

create function public.ssmt_acesso(alvo uuid, liberar boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if not exists(select 1 from ssmt_interno.dono where id=auth.uid()) or alvo=auth.uid() then
  raise exception 'Operação não autorizada' using errcode='42501';
 end if;
 if not exists(select 1 from auth.users where id=alvo and deleted_at is null
 and email is not null and (not liberar or email_confirmed_at is not null)) then
  raise exception 'Conta inexistente ou e-mail não confirmado';
 end if;
 insert into ssmt_interno.equipe(id,ativo) values(alvo,liberar)
 on conflict (id) do update set ativo=excluded.ativo;
end $$;

revoke all on function public.ssmt_base(), public.ssmt_equipe(), public.ssmt_acesso(uuid,boolean) from public,anon;
grant execute on function public.ssmt_base(), public.ssmt_equipe(), public.ssmt_acesso(uuid,boolean) to authenticated;

-- A regra restritiva também limita políticas permissivas preexistentes.
do $$
declare tabela text;
begin
 foreach tabela in array array['revisoes','meses_fechados','condutores'] loop
  execute format('alter table public.%I enable row level security',tabela);
  execute format('revoke all on public.%I from anon, public',tabela);
  execute format('revoke truncate, references, trigger on public.%I from authenticated',tabela);
  execute format('grant select, insert, update, delete on public.%I to authenticated',tabela);
  execute format('create policy ssmt_limite on public.%I as restrictive for all to authenticated
   using (user_id = (select public.ssmt_base())) with check (user_id = (select public.ssmt_base()))',tabela);
  execute format('create policy ssmt_edicao on public.%I for all to authenticated
   using (user_id = (select public.ssmt_base())) with check (user_id = (select public.ssmt_base()))',tabela);
 end loop;
end $$;
commit;
