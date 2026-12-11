-- Ejecuta esto UNA vez en Supabase → SQL Editor, después de la migración 005.
-- 1) Le dice a Supabase a qué dirección de tu app debe avisar cada minuto.
insert into private.app_config (key, value)
values ('dispatch_url', 'https://campus-sigma-silk.vercel.app/api/push/dispatch')
on conflict (key) do update set value = excluded.value;

-- 2) Muestra el secreto que debes copiar en Vercel como CRON_SECRET.
select value as cron_secret from private.app_config where key = 'dispatch_secret';
