-- Horarios de consultorios: una sola fila. Solo la toca la función "horarios"
-- (service_role); sin políticas de RLS, nadie más puede leerla ni escribirla.
create table public.horarios_consultorios (
  id    smallint primary key default 1 check (id = 1),
  rev   integer not null default 0,
  act   timestamptz,
  por   text,
  datos jsonb,
  link  text
);
alter table public.horarios_consultorios enable row level security;
revoke all on public.horarios_consultorios from anon, authenticated;
grant select, insert, update on public.horarios_consultorios to service_role;
insert into public.horarios_consultorios (id) values (1);
