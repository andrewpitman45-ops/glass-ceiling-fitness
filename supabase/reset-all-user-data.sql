-- Run in the Supabase SQL Editor to remove saved application data for all users
-- while preserving their authentication accounts.
begin;
delete from public.member_profiles;
commit;
