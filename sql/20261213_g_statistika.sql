-- G'altak: kengaytirilgan statistika
-- 1) Yetishmagan ma'lumotlarni kunlik yozib borish (kirishlar, kompyuter/yolg'iz o'yinlar, retro, bo'limlar)
-- 2) Admin uchun g_admin_stats: kunlik ko'rsatkichlar (Toshkent vaqti bilan)
-- Yozib borish hech qachon o'yinni buzmaydi: har bir yozuv o'z xatosini yutadi.

create table if not exists g_track_users (
  day date not null, k text not null, tg_id text not null,
  primary key (day, k, tg_id)
);
create table if not exists g_track_counts (
  day date not null, k text not null, n integer not null default 0,
  primary key (day, k)
);
alter table g_track_users enable row level security;
alter table g_track_counts enable row level security;

create or replace function g__today() returns date language sql stable
as $$ select (now() at time zone 'Asia/Tashkent')::date $$;

-- p_count: hodisani sanash (boshlanishlar, ochilishlar); unikal foydalanuvchi har doim yoziladi
create or replace function g__track(p_tg text, p_k text, p_count boolean default true)
returns void language plpgsql security definer set search_path to 'public'
as $$
begin
  if p_tg is null or p_k is null then return; end if;
  insert into g_track_users(day, k, tg_id) values (g__today(), p_k, p_tg) on conflict do nothing;
  if p_count then
    insert into g_track_counts(day, k, n) values (g__today(), p_k, 1)
    on conflict (day, k) do update set n = g_track_counts.n + 1;
  end if;
exception when others then null;
end $$;

-- Kirishlar va o'yin boshlanishlari (ping har 6 soniyada g_players'ni yangilaydi)
create or replace function g__trk_players() returns trigger language plpgsql security definer set search_path to 'public'
as $$
begin
  begin
    if tg_op = 'INSERT' then
      perform g__track(new.tg_id, 'visit', true);
    else
      -- yangi kirish: 5 daqiqadan ko'p tanaffus yoki yangi kun
      if new.seen_at is distinct from old.seen_at and (old.seen_at is null
          or new.seen_at - old.seen_at > interval '5 minutes'
          or (old.seen_at at time zone 'Asia/Tashkent')::date <> (new.seen_at at time zone 'Asia/Tashkent')::date) then
        perform g__track(new.tg_id, 'visit', true);
      end if;
      -- o'yin boshlandi: activity "o'yin:rejim" ga o'zgardi (onlayn, kompyuter, bitta telefon, yolg'iz)
      if new.activity is not null and new.activity is distinct from old.activity then
        perform g__track(new.tg_id, 'play:' || new.activity, true);
      end if;
    end if;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists g_trk_players on g_players;
create trigger g_trk_players after insert or update of seen_at, activity on g_players
  for each row execute function g__trk_players();

-- Retro o'yinlar: har bir o'yin
create or replace function g__trk_retro() returns trigger language plpgsql security definer set search_path to 'public'
as $$
begin
  begin
    if tg_op = 'INSERT' or new.plays > old.plays then perform g__track(new.tg_id, 'retro:' || new.game, true); end if;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists g_trk_retro on g_retro_scores;
create trigger g_trk_retro after insert or update of plays on g_retro_scores
  for each row execute function g__trk_retro();

-- Kompyuterni yutishlar
create or replace function g__trk_aiwin() returns trigger language plpgsql security definer set search_path to 'public'
as $$
begin
  begin
    if new.ai_wins > coalesce(old.ai_wins, 0) then perform g__track(new.tg_id, 'aiwin:' || new.game, true); end if;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists g_trk_aiwin on g_stats;
create trigger g_trk_aiwin after update of ai_wins on g_stats
  for each row execute function g__trk_aiwin();

-- Pastki menyu bo'limlari (ilova bo'lim almashganda bir marta yuboradi)
create or replace function g_track_tab(p_key text, p_id text, p_tab text)
returns void language plpgsql security definer set search_path to 'public'
as $$
begin
  if not g__key_ok(p_key) then raise exception 'forbidden'; end if;
  if p_tab in ('home', 'iq', 'retro', 'friends', 'room', 'chats', 'profile') then
    perform g__track(p_id, 'tab:' || p_tab, true);
  end if;
end $$;

-- Bugun allaqachon kirganlarni yozib qo'yish (kuzatuv boshlangan kun to'liq bo'lsin)
insert into g_track_users(day, k, tg_id)
  select g__today(), 'visit', tg_id from g_players
  where (seen_at at time zone 'Asia/Tashkent')::date = g__today()
on conflict do nothing;

-- ---------- Admin: kunlik statistika ----------
-- p_days: tanlangan davr (7/14/30). Seriya 2×p_days kun qaytadi: oldingi davr bilan solishtirish uchun.
create or replace function g_admin_stats(p_key text, p_days integer default 7)
returns jsonb language plpgsql stable security definer set search_path to 'public'
as $$
declare
  v_n int := greatest(1, least(coalesce(p_days, 7), 60));
  d_to date := g__today();
  d_from date := g__today() - (2 * v_n - 1);
  cur_from date := g__today() - (v_n - 1);
  t_from timestamptz := (d_from::timestamp at time zone 'Asia/Tashkent');
  c_from timestamptz := (cur_from::timestamp at time zone 'Asia/Tashkent');
begin
  if not g__key_ok(p_key) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'now', now(), 'today', d_to, 'days_n', v_n,
    'track_since', (select min(day) from g_track_counts),
    'days', (
      with dd as (select generate_series(d_from, d_to, interval '1 day')::date d),
      ev as ( -- har qanday yozilgan harakat: faol o'yinchi hisoblanadi
        select (created_at at time zone 'Asia/Tashkent')::date d, tg_id id from g_players where created_at >= t_from
        union all select (created_at at time zone 'Asia/Tashkent')::date, p1 from g_rooms where created_at >= t_from and p1 is not null
        union all select (created_at at time zone 'Asia/Tashkent')::date, p2 from g_rooms where created_at >= t_from and p2 is not null
        union all select (created_at at time zone 'Asia/Tashkent')::date, from_id from g_room_msgs where created_at >= t_from and from_id is not null
        union all select (created_at at time zone 'Asia/Tashkent')::date, from_id from g_chat where created_at >= t_from
        union all select (created_at at time zone 'Asia/Tashkent')::date, from_id from g_invites where created_at >= t_from
        union all select (created_at at time zone 'Asia/Tashkent')::date, tg_id::text from iq_sessions where created_at >= t_from
        union all select day, tg_id from g_track_users where day >= d_from and k = 'visit'
      ),
      act as (select d, count(distinct id) n from ev group by d),
      ret as ( -- qaytib kelganlar: shu kundan oldin ro'yxatdan o'tgan faollar
        select e.d, count(distinct e.id) n from ev e join g_players p on p.tg_id = e.id
        where (p.created_at at time zone 'Asia/Tashkent')::date < e.d group by e.d),
      reg as (select (created_at at time zone 'Asia/Tashkent')::date d, count(*) n from g_players where created_at >= t_from group by 1),
      gm as (select (updated_at at time zone 'Asia/Tashkent')::date d, count(*) n,
               count(distinct p1) + count(distinct p2) pl from g_rooms
             where status = 'done' and result ? 'winner' and updated_at >= t_from group by 1),
      canc as (select (created_at at time zone 'Asia/Tashkent')::date d, count(*) n from g_rooms
               where status = 'done' and p2 is null and created_at >= t_from group by 1),
      party as (select (created_at at time zone 'Asia/Tashkent')::date d, count(*) n from g_tk where status = 'done' and created_at >= t_from group by 1),
      trk as (select day d,
                sum(n) filter (where k = 'visit') visits,
                sum(n) filter (where k like 'play:%:online') s_online,
                sum(n) filter (where k like 'play:%:ai') s_ai,
                sum(n) filter (where k like 'play:%:local') s_local,
                sum(n) filter (where k like 'play:%:solo') s_solo,
                sum(n) filter (where k like 'retro:%') retro,
                sum(n) filter (where k like 'aiwin:%') aiwin
              from g_track_counts where day >= d_from group by day),
      iq as (select (created_at at time zone 'Asia/Tashkent')::date d, count(*) n, count(*) filter (where finished_at is not null) done,
               count(distinct tg_id) u from iq_sessions where created_at >= t_from group by 1),
      rm as (select (created_at at time zone 'Asia/Tashkent')::date d, count(*) n, count(distinct from_id) u from g_room_msgs
             where created_at >= t_from and from_id is not null group by 1),
      dm as (select (created_at at time zone 'Asia/Tashkent')::date d, count(*) n, count(distinct from_id) u from g_chat where created_at >= t_from group by 1),
      inv as (select (created_at at time zone 'Asia/Tashkent')::date d, count(*) n, count(*) filter (where status = 'accepted') ok from g_invites where created_at >= t_from group by 1),
      fr as (select (created_at at time zone 'Asia/Tashkent')::date d, count(*) n from g_friends where status = 'accepted' and created_at >= t_from group by 1),
      blk as (select (blocked_at at time zone 'Asia/Tashkent')::date d, count(*) n from g_players where blocked_at >= t_from group by 1),
      ib as (select (created_at at time zone 'Asia/Tashkent')::date d, count(*) n from g_inbox where created_at >= t_from group by 1)
      select coalesce(jsonb_agg(jsonb_build_object(
        'd', dd.d, 'reg', coalesce(reg.n, 0), 'act', coalesce(act.n, 0), 'ret', coalesce(ret.n, 0), 'visits', trk.visits,
        'gm', coalesce(gm.n, 0), 'canc', coalesce(canc.n, 0), 'party', coalesce(party.n, 0),
        's_online', trk.s_online, 's_ai', trk.s_ai, 's_local', trk.s_local, 's_solo', trk.s_solo, 'retro', trk.retro, 'aiwin', trk.aiwin,
        'iq', coalesce(iq.n, 0), 'iq_done', coalesce(iq.done, 0), 'iq_u', coalesce(iq.u, 0),
        'rm', coalesce(rm.n, 0), 'rm_u', coalesce(rm.u, 0), 'dm', coalesce(dm.n, 0), 'dm_u', coalesce(dm.u, 0),
        'inv', coalesce(inv.n, 0), 'inv_ok', coalesce(inv.ok, 0), 'fr', coalesce(fr.n, 0), 'blk', coalesce(blk.n, 0), 'inbox', coalesce(ib.n, 0)
      ) order by dd.d), '[]')
      from dd left join act on act.d = dd.d left join ret on ret.d = dd.d left join reg on reg.d = dd.d left join gm on gm.d = dd.d
        left join canc on canc.d = dd.d left join party on party.d = dd.d left join trk on trk.d = dd.d left join iq on iq.d = dd.d
        left join rm on rm.d = dd.d left join dm on dm.d = dd.d left join inv on inv.d = dd.d left join fr on fr.d = dd.d
        left join blk on blk.d = dd.d left join ib on ib.d = dd.d),
    -- o'yinlar bo'yicha: joriy va oldingi davr
    'games', (
      with r as (
        select game g, (updated_at >= c_from) cur, count(*) n,
          (select count(distinct x) from unnest(array_agg(p1) || array_agg(p2)) x) u
        from g_rooms where status = 'done' and result ? 'winner' and updated_at >= t_from group by 1, 2),
      s as (
        select split_part(k, ':', 2) g, (day >= cur_from) cur, split_part(k, ':', 3) m, sum(n) n
        from g_track_counts where day >= d_from and k like 'play:%' group by 1, 2, 3),
      su as (
        select split_part(k, ':', 2) g, (day >= cur_from) cur, count(distinct tg_id) u
        from g_track_users where day >= d_from and k like 'play:%' group by 1, 2)
      select coalesce(jsonb_agg(jsonb_build_object('g', g, 'cur', cur, 'n', n, 'u', u, 'm', m, 'k', kind)), '[]') from (
        select g, cur, n, u, null m, 'room' kind from r
        union all select g, cur, n, null, m, 'start' from s
        union all select g, cur, null, u, null, 'starters' from su) x),
    -- bo'limlar, retro o'yinlar va boshqa yozib borilgan kalitlar
    'keys', (
      with c as (
        select k, (day >= cur_from) cur, sum(n) n from g_track_counts
        where day >= d_from and (k like 'tab:%' or k like 'retro:%' or k like 'aiwin:%') group by 1, 2),
      u as (
        select k, (day >= cur_from) cur, count(distinct tg_id) u from g_track_users
        where day >= d_from and (k like 'tab:%' or k like 'retro:%' or k like 'aiwin:%') group by 1, 2)
      select coalesce(jsonb_agg(jsonb_build_object('k', c.k, 'cur', c.cur, 'n', c.n, 'u', u.u)), '[]')
      from c left join u on u.k = c.k and u.cur = c.cur),
    'party_games', (
      select coalesce(jsonb_agg(jsonb_build_object('g', game, 'cur', cur, 'n', n)), '[]') from (
        select coalesce(game, 'tank') game, (created_at >= c_from) cur, count(*) n from g_tk
        where status = 'done' and created_at >= t_from group by 1, 2) x),
    -- joriy davrdagi eng faollar
    'top_players', (
      select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'n', x.n) order by x.n desc), '[]') from (
        select id, count(*) n from (
          select p1 id from g_rooms where status = 'done' and result ? 'winner' and updated_at >= c_from
          union all select p2 from g_rooms where status = 'done' and result ? 'winner' and updated_at >= c_from) y
        where id is not null group by id order by count(*) desc limit 10) x join g_players p on p.tg_id = x.id),
    'top_chat', (
      select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'n', x.n) order by x.n desc), '[]') from (
        select from_id, count(*) n from (
          select from_id from g_room_msgs where created_at >= c_from
          union all select from_id from g_chat where created_at >= c_from) z
        where from_id is not null group by from_id order by count(*) desc limit 10) x join g_players p on p.tg_id = x.from_id),
    'hours', ( -- joriy davrda soat bo'yicha o'yinlar (Toshkent vaqti)
      select coalesce(jsonb_agg(jsonb_build_object('h', h, 'n', n) order by h), '[]') from (
        select extract(hour from updated_at at time zone 'Asia/Tashkent')::int h, count(*) n from g_rooms
        where status = 'done' and result ? 'winner' and updated_at >= c_from group by 1) x),
    'totals', jsonb_build_object(
      'players', (select count(*) from g_players),
      'reach_blocked', (select count(*) from g_players where reach = 'blocked'),
      'reach_ok', (select count(*) from g_players where reach = 'ok'))
  );
end $$;
