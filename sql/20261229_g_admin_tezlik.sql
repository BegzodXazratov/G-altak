-- Admin panel "server" xatosi: so'rovlar 3 s limitdan oshib uzilardi. O'yinchima-o'yinchi sanash o'rniga bir martalik guruhlash.
create or replace function public.g_admin_players(p_key text) returns jsonb
language plpgsql security definer set search_path to 'public' set statement_timeout to '15s' as $function$
begin
  if not g__key_ok(p_key) then raise exception 'forbidden'; end if;
  return (with bg as materialized (select game, count(*) n from g_rooms where status = 'done' and result ? 'winner' group by game)
  select jsonb_build_object(
    'now', now(),
    'players', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select p.tg_id, p.name, p.username, p.phone, p.created_at, p.seen_at, s.rating,
        coalesce(s.games, 0) as games, coalesce(s.wins, 0) as wins, coalesce(s.ai_wins, 0) as ai_wins,
        coalesce(l.renames, 0) as renames, l.old_names,
        a.game is not null as playing, a.game as pgame, a.vs as pvs
      from g_players p
      left join (select tg_id, max(rating) filter (where game = 'all') rating, sum(wins + losses + draws) filter (where game <> 'all') games,
          sum(wins) filter (where game <> 'all') wins, sum(ai_wins) filter (where game <> 'all') ai_wins from g_stats group by tg_id) s on s.tg_id = p.tg_id
      left join (select tg_id, count(*) renames, string_agg(distinct coalesce(old_name, ''), ' | ') old_names from g_name_log group by tg_id) l on l.tg_id = p.tg_id
      left join (select distinct on (u.tg) u.tg, u.game, u.vs from (
          select p1 tg, game, p2_name vs, updated_at from g_rooms where status = 'playing' and updated_at > now() - interval '3 minutes'
          union all select p2, game, p1_name, updated_at from g_rooms where status = 'playing' and updated_at > now() - interval '3 minutes' and p2 is distinct from p1) u
        order by u.tg, u.updated_at desc) a on a.tg = p.tg_id) x), '[]'),
    'live', coalesce((select jsonb_agg(x order by x.updated_at desc) from (
      select r.id, r.game, r.p1_name, r.p2_name, r.created_at, r.updated_at, r.version,
        jsonb_build_object('claimed', r.state->'claimed', 'score', r.state->'score', 'board', r.state->'board', 'turn', r.state->'turn', 'ends_at', r.state->'ends_at', 'hp', r.state->'hp', 'found', r.state->'found', 'guesses', r.state->'guesses') as s
      from g_rooms r where r.status = 'playing' and r.updated_at > now() - interval '3 minutes') x), '[]'),
    'waiting', (select count(*) from g_rooms where status = 'waiting' and updated_at > now() - interval '3 minutes'),
    'recent', coalesce((select jsonb_agg(x order by x.updated_at desc) from (
      select r.id, r.game, r.p1_name, r.p2_name, r.p1, r.p2,
        (select name from g_players where tg_id = r.p1) as p1_cur, (select username from g_players where tg_id = r.p1) as p1_u,
        (select name from g_players where tg_id = r.p2) as p2_cur, (select username from g_players where tg_id = r.p2) as p2_u,
        r.result->>'winner' as winner, r.updated_at, r.state->'resigned' is not null as resigned
      from g_rooms r where r.status = 'done' and r.result ? 'winner' order by r.updated_at desc limit 40) x), '[]'),
    'hourly', coalesce((select jsonb_agg(jsonb_build_object('h', h, 'reg', reg, 'games', gm) order by h) from (
      select h,
        (select count(*) from g_players where created_at >= h and created_at < h + interval '1 hour') reg,
        (select count(*) from g_rooms where status = 'done' and result ? 'winner' and updated_at >= h and updated_at < h + interval '1 hour') gm
      from generate_series(date_trunc('hour', now()) - interval '23 hours', date_trunc('hour', now()), interval '1 hour') h) t), '[]'),
    'invites_today', (select count(*) from g_invites where created_at > now() - interval '1 day'),
    'invites_accepted', (select count(*) from g_invites where created_at > now() - interval '1 day' and status = 'accepted'),
    'rooms_today', (select count(*) from g_rooms where created_at > now() - interval '1 day'),
    'games_today', (select count(*) from g_rooms where status = 'done' and result ? 'winner' and updated_at > now() - interval '1 day'),
    'games_done', (select coalesce(sum(n), 0) from bg),
    'by_game', (select coalesce(jsonb_object_agg(game, n), '{}') from bg)));
end $function$;

create or replace function public.g_admin_social(p_key text) returns jsonb
language plpgsql security definer set search_path to 'public' set statement_timeout to '15s' as $function$
begin
  if not g__key_ok(p_key) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'friends', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select f.a, f.b, pa.name a_name, pa.username a_user, pb.name b_name, pb.username b_user, f.created_at
      from g_friends f join g_players pa on pa.tg_id = f.a join g_players pb on pb.tg_id = f.b where f.status = 'accepted') x), '[]'),
    'pending', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select f.a, f.b, pa.name a_name, pb.name b_name, f.created_at
      from g_friends f join g_players pa on pa.tg_id = f.a join g_players pb on pb.tg_id = f.b where f.status = 'pending') x), '[]'),
    'chats', coalesce((select jsonb_agg(x order by x.last_at desc) from (
      select least(c.from_id, c.to_id) a, greatest(c.from_id, c.to_id) b, pa.name a_name, pb.name b_name, count(*) msgs,
        max(c.created_at) last_at, count(*) filter (where c.read_at is null) unread
      from g_chat c join g_players pa on pa.tg_id = least(c.from_id, c.to_id) join g_players pb on pb.tg_id = greatest(c.from_id, c.to_id)
      group by 1, 2, 3, 4) x), '[]'),
    'tried', coalesce((select jsonb_object_agg(tg_id, gl) from (
      select q.tg_id, jsonb_agg(distinct q.g) gl from (
        select p1 tg_id, game g from g_rooms where p2 is not null
        union select p2, game from g_rooms where p2 is not null
        union select tg_id, game from g_stats where game <> 'all' and ai_wins > 0) q
      join g_players p on p.tg_id = q.tg_id group by q.tg_id) z), '{}'),
    'fcount', coalesce((select jsonb_object_agg(id, n) from (
      select id, count(*) n from (select a id from g_friends where status = 'accepted' union all select b from g_friends where status = 'accepted') u group by id) y), '{}'),
    'msgs', coalesce((select jsonb_object_agg(from_id, n) from (select from_id, count(*) n from g_chat group by 1) m), '{}'),
    'invsent', coalesce((select jsonb_object_agg(from_id, n) from (select from_id, count(*) n from g_invites group by 1) i), '{}'),
    'reach', coalesce((select jsonb_object_agg(tg_id, jsonb_build_object('r', reach, 'at', reach_at)) from g_players where reach is not null), '{}'));
end $function$;
