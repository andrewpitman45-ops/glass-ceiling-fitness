begin;

drop trigger if exists limit_friendship_requests on public.friendships;
drop trigger if exists limit_friend_photo_posts on public.friend_posts;
drop trigger if exists limit_friend_photo_uploads on storage.objects;

drop policy if exists friend_photo_upload on storage.objects;
drop policy if exists friend_photo_download on storage.objects;
drop policy if exists friend_photo_delete on storage.objects;

drop policy if exists friendship_read on public.friendships;
drop policy if exists friendship_request on public.friendships;
drop policy if exists friendship_accept on public.friendships;
drop policy if exists friendship_remove on public.friendships;
drop policy if exists photo_read on public.friend_posts;
drop policy if exists photo_post on public.friend_posts;
drop policy if exists photo_remove on public.friend_posts;

drop table if exists public.friend_posts cascade;
drop table if exists public.friendships cascade;
drop table if exists public.member_directory cascade;

delete from storage.objects where bucket_id = 'friend-photos';
delete from storage.buckets where id = 'friend-photos';

drop function if exists public.enforce_member_action_rate_limit();

commit;
