create policy "Signed-in members can publish their presence"
  on realtime.messages for insert
  to authenticated
  with check (
    (select realtime.topic()) = 'admin-dashboard-presence'
    and extension = 'presence'
  );

create policy "Admins can read member presence"
  on realtime.messages for select
  to authenticated
  using (
    (select realtime.topic()) = 'admin-dashboard-presence'
    and extension = 'presence'
    and public.is_current_admin()
  );
