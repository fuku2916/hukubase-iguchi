-- =========================================================
-- HUKU BASE 用の表（テーブル）を Supabase に作る SQL
-- 使い方: Supabase の画面 → SQL Editor → これを貼りつけて Run
-- =========================================================

-- 1) アプリ一覧の表
create table if not exists public.hukubase_apps (
  id          bigint generated always as identity primary key,
  name        text    not null,              -- アプリの名前
  url         text    not null,              -- アプリのアドレス
  icon        text    default '📱',          -- 絵文字のアイコン
  description text    default '',            -- ひとこと説明
  sort_order  int     default 0,             -- 並び順（小さいほど上）
  visible     boolean default true,          -- true=表示 / false=非表示
  created_at  timestamptz default now()
);

-- 2) 安全のための設定（RLS）
--    だれでも「表示中のアプリ」を読むことだけはできる。
--    追加・変更・削除は、Supabase の管理画面（Table Editor）からだけ行う。
alter table public.hukubase_apps enable row level security;

drop policy if exists "read visible apps" on public.hukubase_apps;
create policy "read visible apps"
  on public.hukubase_apps for select
  to anon, authenticated
  using (visible = true);

-- 3) 最初のアプリ（例）。URL はあとで Table Editor から書きかえてください。
insert into public.hukubase_apps (name, url, icon, description, sort_order) values
  ('掲示板',       'https://example.com/', '📋', 'お知らせ・連絡',   1),
  ('シフト管理',   'https://example.com/', '📅', '勤務表の確認',     2),
  ('タイムカード', 'https://example.com/', '⏰', '出勤・退勤の記録', 3),
  ('お薬検索',     'https://fuku2916.github.io/fukumimi-okusuri/', '💊', '薬の情報を調べる', 4);
