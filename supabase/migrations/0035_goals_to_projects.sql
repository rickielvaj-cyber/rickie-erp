-- Fitur Goals dihapus dari situs (diperlakukan sebagai proyek). Migrasi ini memindahkan DATA goal yang ada menjadi proyek, tanpa menghapus apa pun:
-- tabel `goals` dan `goal_items` serta kolom `todos.goal_id` TETAP ADA sebagai arsip (masih ikut Export), tidak ada DROP dan tidak ada DELETE.
--
-- Pemetaan:
--   goal            -> proyek (klien "Personal", status 'done' bila goal selesai, selain itu 'active'; deskripsi goal jadi catatan proyek)
--   grup item goal  -> fase proyek (urutan sesuai posisi item; status Done / In progress / Not started dari item yang tercentang)
--   item goal       -> daftar centang di catatan fasenya ("[x] ..." selesai, "[ ] ..." belum). Sengaja BUKAN to-do: to-do tanpa tanggal
--                      akan membanjiri daftar Hari ini.
--   to-do tertaut   -> dipindah ke proyek hasil konversi (hanya bila to-do itu belum punya proyek)
--
-- Penanda: catatan proyek hasil konversi diakhiri "(Converted from goal <id>)", dipakai agar tiap bagian aman diulang (tidak menggandakan).
-- Diterapkan per bagian (1 sampai 4); proyek baru tidak ikut indeks pencarian sampai "Reindex Search" dijalankan di Settings.

-- 1. Klien "Personal" (proyek wajib punya klien), hanya untuk pengguna yang punya goal.
insert into public.clients (user_id, canonical_name, kind, verified_in_sheet, active)
select distinct g.user_id, 'Personal', 'client', false, true
from public.goals g
where not exists (
  select 1 from public.clients c where c.user_id = g.user_id and c.canonical_name = 'Personal'
);

-- 2. Satu proyek per goal.
insert into public.projects (user_id, client_id, name, status, note, created_at)
select
  g.user_id,
  c.id,
  g.title,
  case when g.status = 'done' then 'done' else 'active' end,
  coalesce(nullif(btrim(g.description), ''), '') || case when nullif(btrim(g.description), '') is null then '' else E'\n\n' end
    || '(Converted from goal ' || g.id || ')',
  g.created_at
from public.goals g
join public.clients c on c.user_id = g.user_id and c.canonical_name = 'Personal'
where not exists (
  select 1 from public.projects p where p.user_id = g.user_id and p.note like '%(Converted from goal ' || g.id || ')'
);

-- 3. Satu fase per grup item (item tanpa grup masuk fase "Checklist"); catatan fase = daftar centang.
insert into public.project_phases (user_id, project_id, name, position, status, note)
select
  p.user_id,
  p.id,
  grp.name,
  row_number() over (partition by p.id order by grp.first_pos, grp.name)::int,
  case
    when grp.total = grp.done then 'done'
    when grp.done > 0 then 'in_progress'
    else 'not_started'
  end,
  grp.checklist
from (
  select
    i.goal_id,
    coalesce(nullif(btrim(i.group_name), ''), 'Checklist') as name,
    min(i.position) as first_pos,
    count(*) as total,
    count(*) filter (where i.is_done) as done,
    string_agg(
      (case when i.is_done then '[x] ' else '[ ] ' end) || i.title || case when nullif(btrim(i.note), '') is null then '' else ' — ' || btrim(i.note) end,
      E'\n' order by i.position, i.id
    ) as checklist
  from public.goal_items i
  group by i.goal_id, coalesce(nullif(btrim(i.group_name), ''), 'Checklist')
) grp
join public.goals g on g.id = grp.goal_id
join public.projects p on p.user_id = g.user_id and p.note like '%(Converted from goal ' || g.id || ')'
where not exists (
  select 1 from public.project_phases ph where ph.project_id = p.id and ph.name = grp.name
);

-- 4. To-do yang tertaut ke goal ikut ke proyek hasil konversi (tanpa menimpa to-do yang sudah punya proyek).
update public.todos t
set project_id = p.id
from public.goals g
join public.projects p on p.user_id = g.user_id and p.note like '%(Converted from goal ' || g.id || ')'
where t.goal_id = g.id and t.project_id is null;
