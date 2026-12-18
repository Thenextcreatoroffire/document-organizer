-- Облако Document Organizer. Уже применено к проекту document-organizer.
-- Нужно, только если создаёшь новый проект: Supabase → SQL Editor → вставить и выполнить.

-- Карточки документов. Каждый видит только свои строки.
create table public.docs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  data jsonb,
  updated bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index docs_user_synced on public.docs (user_id, synced_at);

alter table public.docs enable row level security;
revoke all on public.docs from anon;
grant select, insert, update, delete on public.docs to authenticated;

create policy "docs: read own" on public.docs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "docs: add own" on public.docs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "docs: change own" on public.docs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "docs: remove own" on public.docs for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Более старая правка не затирает более новую; synced_at — серверное время для докачки изменений
create function public.docs_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated < old.updated then
    return old;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;
revoke execute on function public.docs_stamp() from public, anon, authenticated;

create trigger docs_stamp before insert or update on public.docs
  for each row execute function public.docs_stamp();

-- Закрытое хранилище файлов: путь начинается с id пользователя
insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 52428800);

create policy "files: read own" on storage.objects for select to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "files: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "files: change own" on storage.objects for update to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "files: remove own" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
