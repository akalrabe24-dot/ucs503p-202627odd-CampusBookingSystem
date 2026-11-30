begin;
create schema if not exists campus_private;
revoke all on schema campus_private from public;

create table public.campus_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 name text not null, email text not null,
 role text not null default 'student' check (role in ('student','incharge','admin')),
 society_id text, active boolean not null default true
);
create table public.campus_locations (id text primary key, data jsonb not null);
create table public.campus_rooms (
 id text primary key, location_id text not null references public.campus_locations(id),
 capacity integer not null check(capacity > 0), available boolean not null default true, data jsonb not null
);
create table public.campus_societies (id text primary key, data jsonb not null);
alter table public.campus_profiles add constraint profile_society foreign key(society_id) references public.campus_societies(id);
create table public.campus_bookings (
 id uuid primary key default gen_random_uuid(),
 room_id text not null references public.campus_rooms(id),
 society_id text not null references public.campus_societies(id),
 applicant_id uuid not null references public.campus_profiles(id),
 booking_date date not null, start_time time not null, end_time time not null,
 status text not null default 'Pending' check(status in ('Pending','Approved','Rejected','Cancelled')),
 data jsonb not null, created_at timestamptz not null default now(),
 check(start_time < end_time)
);
create index campus_booking_schedule on public.campus_bookings(room_id,booking_date) where status in ('Pending','Approved');
create table public.campus_notifications (
 id uuid primary key default gen_random_uuid(), recipient_id uuid not null references public.campus_profiles(id),
 data jsonb not null, read boolean not null default false, created_at timestamptz not null default now()
);
create index campus_notification_recipient on public.campus_notifications(recipient_id,created_at desc);
create table public.campus_audit (
 id bigint generated always as identity primary key,
 actor_id uuid references public.campus_profiles(id), action text not null,
 record_id text not null, detail jsonb not null, created_at timestamptz not null default now()
);

-- Direct table writes are denied. All business operations pass through the RPCs below.
alter table public.campus_profiles enable row level security;
alter table public.campus_locations enable row level security;
alter table public.campus_rooms enable row level security;
alter table public.campus_societies enable row level security;
alter table public.campus_bookings enable row level security;
alter table public.campus_notifications enable row level security;
alter table public.campus_audit enable row level security;
revoke all on public.campus_profiles,public.campus_locations,public.campus_rooms,public.campus_societies,public.campus_bookings,public.campus_notifications,public.campus_audit from anon,authenticated;

create function campus_private.new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.campus_profiles(id,name,email)
 values(new.id,coalesce(nullif(left(new.raw_user_meta_data->>'name',120),''),split_part(new.email,'@',1)),coalesce(new.email,''));
 return new;
end $$;
create trigger campus_profile_created after insert on auth.users for each row execute function campus_private.new_user();
-- Include pre-existing Auth users; never trust role values in user-editable metadata.
insert into public.campus_profiles(id,name,email)
select id,coalesce(nullif(left(raw_user_meta_data->>'name',120),''),split_part(email,'@',1)),coalesce(email,'') from auth.users on conflict do nothing;

create function campus_private.actor() returns public.campus_profiles language plpgsql stable security definer set search_path='' as $$
declare p public.campus_profiles;
begin
 select * into p from public.campus_profiles where id=auth.uid() and active;
 if p.id is null then raise exception 'Please sign in with an active account.' using errcode='42501'; end if;
 return p;
end $$;

create function public.campus_bootstrap() returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.campus_profiles; result jsonb;
begin
 p:=campus_private.actor();
 select jsonb_build_object(
 'user', jsonb_build_object('id',p.id,'name',p.name,'email',p.email,'role',p.role,'societyId',p.society_id,'societyName',(select data->>'name' from public.campus_societies where id=p.society_id)),
 'locations',coalesce((select jsonb_agg(data || jsonb_build_object('totalRooms', (select count(*) from public.campus_rooms where location_id = l.id)) order by id) from public.campus_locations l),'[]'::jsonb),
 'rooms',coalesce((select jsonb_agg(data order by id) from public.campus_rooms),'[]'::jsonb),
 'societies',coalesce((select jsonb_agg(data order by id) from public.campus_societies),'[]'::jsonb),
 'bookings',coalesce((select jsonb_agg(case when p.role in ('admin','incharge') or applicant_id=p.id or society_id=p.society_id then data
 else jsonb_build_object('id',id,'roomId',room_id,'societyName','Reserved','date',booking_date,'startTime',to_char(start_time,'HH24:MI'),'endTime',to_char(end_time,'HH24:MI'),'status',status,'details','{}'::jsonb,'submittedBy','') end order by created_at desc) from public.campus_bookings where p.role in ('admin','incharge') or applicant_id=p.id or society_id=p.society_id or status in ('Pending','Approved')),'[]'::jsonb),
 'notifications',coalesce((select jsonb_agg(data || jsonb_build_object('id',id,'read',read,'timestamp',to_char(created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')) order by created_at desc) from public.campus_notifications where recipient_id=p.id),'[]'::jsonb),
 'profiles',case when p.role='admin' then coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'email',email,'role',role,'societyId',society_id,'active',active) order by name) from public.campus_profiles),'[]'::jsonb) else '[]'::jsonb end
 ) into result;
 return result;
end $$;

create function public.campus_submit_booking(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.campus_profiles; r public.campus_rooms; s public.campus_societies;
 d date; t1 time; t2 time; participants integer; bid uuid; b jsonb; activity text; permission text;
begin
 p:=campus_private.actor();
 if p.role<>'student' then raise exception 'Only student accounts can submit booking requests.'; end if;
 if octet_length(payload::text)>32000 then raise exception 'Booking details are too long.'; end if;
 d:=(payload->>'date')::date; t1:=(payload->>'startTime')::time; t2:=(payload->>'endTime')::time;
 if d is null or t1 is null or t2 is null or t1>=t2 then raise exception 'Choose a valid date and time interval.'; end if;
 if d<(now() at time zone 'Asia/Kolkata')::date or (d=(now() at time zone 'Asia/Kolkata')::date and t1<=(now() at time zone 'Asia/Kolkata')::time) then raise exception 'Choose a future booking time.'; end if;
 if extract(second from t1)<>0 or extract(second from t2)<>0 then raise exception 'Use whole-minute times.'; end if;
 if t1<'08:00'::time or t2>'22:00'::time then raise exception 'Bookings must be between 08:00 and 22:00 IST.'; end if;
 permission:=payload->>'permissionType'; activity:=payload->>'activityType';
 if permission is null or permission not in ('Morning Permission','Night Permission') then raise exception 'Select a permission category.'; end if;
 if t2>'20:00'::time and permission<>'Night Permission' then raise exception 'Bookings after 20:00 require Night Permission.'; end if;
 if activity is null or activity not in ('Society Preparation','Workshop / Session','Event') then raise exception 'Select an activity category.'; end if;
 if nullif(btrim(payload->>'purpose'),'') is null or length(payload->>'purpose')>4000 then raise exception 'Enter a purpose of up to 4000 characters.'; end if;
 if activity='Society Preparation' and nullif(btrim(payload#>>'{details,purpose}'),'') is null then raise exception 'Enter the preparation purpose.'; end if;
 if activity='Workshop / Session' and (nullif(btrim(payload#>>'{details,workshopName}'),'') is null or nullif(btrim(payload#>>'{details,speaker}'),'') is null or nullif(btrim(payload#>>'{details,purpose}'),'') is null) then raise exception 'Enter workshop name, speaker and purpose.'; end if;
 if activity='Event' and (nullif(btrim(payload#>>'{details,eventName}'),'') is null or nullif(btrim(payload#>>'{details,coordinator}'),'') is null or nullif(btrim(payload#>>'{details,setupRequirements}'),'') is null) then raise exception 'Enter event name, coordinator and setup requirements.'; end if;
 select * into s from public.campus_societies where id=payload->>'societyId';
 if s.id is null then raise exception 'Select an existing society.'; end if;
 -- Row lock serializes booking submission, room maintenance and approval for this room.
 select * into r from public.campus_rooms where id=payload->>'roomId' for update;
 if r.id is null or not r.available then raise exception 'This room is unavailable.'; end if;
 if r.location_id is distinct from payload->>'locationId' then raise exception 'The room does not belong to the selected location.'; end if;
 participants:=(payload->>'participantCount')::integer;
 if participants is null or participants<1 or participants>r.capacity then raise exception 'Participant count must be between 1 and room capacity (%).',r.capacity; end if;
 if exists(select 1 from public.campus_bookings where room_id=r.id and booking_date=d and status in ('Pending','Approved') and start_time<t2 and end_time>t1) then raise exception 'This room is already reserved for an overlapping time.' using errcode='23P01'; end if;
 bid:=gen_random_uuid();
 b:=jsonb_build_object('roomId',r.id,'societyId',s.id,'activityType',activity,'permissionType',permission,'participantCount',participants,'purpose',payload->>'purpose','details',payload->'details');
 b:=b || jsonb_build_object('id',bid,'roomName',r.data->>'name','locationId',r.location_id,'locationName',(select data->>'name' from public.campus_locations where id=r.location_id),'societyName',s.data->>'name','submittedBy',p.id,'submittedByName',p.name,'submittedAt',now(),'status','Pending','date',d,'startTime',to_char(t1,'HH24:MI'),'endTime',to_char(t2,'HH24:MI'));
 insert into public.campus_bookings(id,room_id,society_id,applicant_id,booking_date,start_time,end_time,data) values(bid,r.id,s.id,p.id,d,t1,t2,b);
 insert into public.campus_notifications(recipient_id,data) select id,jsonb_build_object('title','New Booking Awaiting Approval','message',p.name||' requested '||(r.data->>'name')||' on '||d,'type','info','bookingId',bid) from public.campus_profiles where role='incharge' and active;
 insert into public.campus_audit(actor_id,action,record_id,detail) values(p.id,'booking.created',bid::text,jsonb_build_object('status','Pending'));
 return b;
end $$;

create function public.campus_decide_booking(booking_id uuid,new_status text,reason text default '') returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.campus_profiles; b public.campus_bookings; rid text; result jsonb; old_status text;
begin
 p:=campus_private.actor();
 select room_id into rid from public.campus_bookings where id=booking_id;
 if rid is null then raise exception 'Booking not found.'; end if;
 perform 1 from public.campus_rooms where id=rid for update;
 select * into b from public.campus_bookings where id=booking_id for update;
 old_status:=b.status;
 if new_status='Cancelled' then
   if p.id<>b.applicant_id and p.role<>'admin' then raise exception 'You can cancel only your own bookings.' using errcode='42501'; end if;
   if b.status not in ('Pending','Approved') then raise exception 'This booking can no longer be cancelled.'; end if;
   if b.booking_date+b.start_time<=now() at time zone 'Asia/Kolkata' then raise exception 'A booking that has started cannot be cancelled.'; end if;
 elsif new_status in ('Approved','Rejected') then
   if p.role<>'incharge' then raise exception 'Only a permission in-charge can review requests.' using errcode='42501'; end if;
   if b.status<>'Pending' then raise exception 'This request has already been reviewed.'; end if;
   if b.booking_date+b.start_time<=now() at time zone 'Asia/Kolkata' then raise exception 'An expired request cannot be reviewed.'; end if;
   if new_status='Rejected' and nullif(btrim(reason),'') is null then raise exception 'Enter a rejection reason.'; end if;
   if new_status='Approved' and not (select available from public.campus_rooms where id=rid) then raise exception 'This room is unavailable.'; end if;
 else raise exception 'Invalid booking status transition.';
 end if;
 if length(reason)>2000 then raise exception 'Decision comments must be at most 2000 characters.'; end if;
 result:=b.data || jsonb_build_object('status',new_status);
 if new_status in ('Approved','Rejected') then result:=result||jsonb_build_object('reviewedBy',p.id,'reviewedByName',p.name,'reviewedAt',now()); end if;
 if new_status='Rejected' then result:=result||jsonb_build_object('rejectionReason',reason); end if;
 if new_status='Approved' then result:=result||jsonb_build_object('approvalRemarks',reason); end if;
 update public.campus_bookings set status=new_status,data=result where id=booking_id;
 insert into public.campus_notifications(recipient_id,data) values(b.applicant_id,jsonb_build_object('title','Booking '||new_status,'message',(b.data->>'roomName')||' on '||b.booking_date||': '||new_status||case when reason<>'' then ' — '||reason else '' end,'type',case when new_status='Approved' then 'success' when new_status='Rejected' then 'error' else 'warning' end,'bookingId',booking_id));
 insert into public.campus_audit(actor_id,action,record_id,detail) values(p.id,'booking.'||lower(new_status),booking_id::text,jsonb_build_object('from',old_status,'to',new_status,'reason',reason));
 return result;
end $$;

create function public.campus_save_record(kind text,payload jsonb) returns void language plpgsql security definer set search_path='' as $$
declare p public.campus_profiles; rid text; n integer;
begin
 p:=campus_private.actor();
 if p.role<>'admin' then raise exception 'Administrator access required.' using errcode='42501'; end if;
 rid:=payload->>'id';
 if rid is null or length(rid)>120 or nullif(btrim(payload->>'name'),'') is null or length(payload->>'name')>160 or octet_length(payload::text)>16000 then raise exception 'Provide a valid record ID and name.'; end if;
 if kind='room' then
  n:=(payload->>'capacity')::integer;
  if n is null or n<1 or n>100000 then raise exception 'Enter a valid capacity.'; end if;
  if payload->>'status' is null or payload->>'status' not in ('Available','Unavailable') then raise exception 'Choose Available or Unavailable.'; end if;
  insert into public.campus_rooms(id,location_id,capacity,available,data) values(rid,payload->>'locationId',n,payload->>'status'='Available',payload)
  on conflict(id) do update set location_id=excluded.location_id,capacity=excluded.capacity,available=excluded.available,data=excluded.data;
 elsif kind='society' then
  insert into public.campus_societies values(rid,payload) on conflict(id) do update set data=excluded.data;
 elsif kind='location' then
  insert into public.campus_locations values(rid,payload) on conflict(id) do update set data=excluded.data;
 else raise exception 'Unknown record type.'; end if;
 insert into public.campus_audit(actor_id,action,record_id,detail) values(p.id,kind||'.saved',rid,payload);
end $$;

create function public.campus_set_profile(user_id uuid,new_role text,society_id text default null,is_active boolean default true) returns void language plpgsql security definer set search_path='' as $$
declare p public.campus_profiles;
begin
 p:=campus_private.actor();
 if p.role<>'admin' then raise exception 'Administrator access required.' using errcode='42501'; end if;
 if new_role is null or new_role not in ('student','incharge','admin') then raise exception 'Invalid role.'; end if;
 if user_id=p.id and (new_role<>'admin' or not is_active) then raise exception 'You cannot remove your own administrator access.'; end if;
 update public.campus_profiles set role=new_role,society_id=campus_set_profile.society_id,active=is_active where id=user_id;
 if not found then raise exception 'User not found.'; end if;
 insert into public.campus_audit(actor_id,action,record_id,detail) values(p.id,'profile.updated',user_id::text,jsonb_build_object('role',new_role,'societyId',society_id,'active',is_active));
end $$;

create function public.campus_mark_read(notification_id uuid default null) returns void language plpgsql security definer set search_path='' as $$
declare p public.campus_profiles;
begin
 p:=campus_private.actor();
 update public.campus_notifications set read=true where recipient_id=p.id and (notification_id is null or id=notification_id);
end $$;

revoke all on function public.campus_bootstrap(),public.campus_submit_booking(jsonb),public.campus_decide_booking(uuid,text,text),public.campus_save_record(text,jsonb),public.campus_set_profile(uuid,text,text,boolean),public.campus_mark_read(uuid) from public,anon;
grant execute on function public.campus_bootstrap(),public.campus_submit_booking(jsonb),public.campus_decide_booking(uuid,text,text),public.campus_save_record(text,jsonb),public.campus_set_profile(uuid,text,text,boolean),public.campus_mark_read(uuid) to authenticated;
revoke all on all functions in schema campus_private from public,anon,authenticated;
commit;
