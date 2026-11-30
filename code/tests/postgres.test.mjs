import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const student = '10000000-0000-4000-8000-000000000001';
const other = '10000000-0000-4000-8000-000000000002';
const reviewer = '10000000-0000-4000-8000-000000000003';
const admin = '10000000-0000-4000-8000-000000000004';

test('PostgreSQL migrations enforce the campus booking workflow', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    `);
    for (const migration of ['001_campus_reserve.sql', '002_demo_inventory.sql', '003_block_coordinators.sql']) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${migration}`, import.meta.url), 'utf8'));
    }
    for (const [index, id] of [student, other, reviewer, admin].entries()) {
      await db.query('insert into auth.users values($1,$2,$3,now())', [id, `user${index}@example.test`, { name: `User ${index}`, role: 'admin', requested_location_ids: id === reviewer ? ['C Block', 'not-a-block', 'C Block'] : [] }]);
    }
    await db.query("update campus_profiles set role='admin' where id=$1", [admin]);
    const callAs = (id, sql, values = []) => db.transaction(async tx => {
      await tx.exec(id ? 'set local role authenticated' : 'set local role anon');
      if (id) await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [id]);
      return (await tx.query(`select ${sql} as result`, values)).rows[0].result;
    });
    const profile = id => callAs(id, 'campus_bootstrap()');
    const setProfile = (actor, id, role, active = true) => callAs(actor, 'campus_set_profile($1,$2,null,$3)', [id, role, active]);
    await assert.rejects(profile(null), /permission denied/);
    await assert.rejects(callAs(student, '(select count(*) from campus_bookings)'), /permission denied/);
    const initial = await profile(student);
    assert.equal(initial.user.role, 'student');
    assert.deepEqual(initial.profiles, []);
    await assert.rejects(setProfile(student, student, 'admin'), /Administrator access/);
    await assert.rejects(callAs(student, "campus_save_record('location','{}')"), /Administrator access/);
    const publicBlocks = await callAs(null, 'campus_signup_locations()');
    assert.ok(publicBlocks.some(block => block.id === 'C Block'));
    assert.ok(publicBlocks.every(block => Object.keys(block).sort().join() === 'id,name'));
    const candidate = await profile(reviewer);
    assert.equal(candidate.user.role, 'student');
    assert.deepEqual(candidate.user.requestedLocationIds, ['C Block']);
    assert.deepEqual(candidate.user.coordinatorLocationIds, []);
    const assign = (actor, blocks) => callAs(actor, 'campus_save_account($1,$2,null,true,$3)', [reviewer, 'incharge', blocks]);
    await assert.rejects(assign(reviewer, ['C Block']), /Administrator access/);
    await assert.rejects(assign(admin, ['not-a-block']), /valid blocks/);
    await assert.rejects(assign(admin, []), /at least one block/);
    await db.query('update auth.users set email_confirmed_at=null where id=$1', [reviewer]);
    await assert.rejects(assign(admin, ['C Block']), /confirm their email/);
    await db.query('update auth.users set email_confirmed_at=now() where id=$1', [reviewer]);
    await assign(admin, ['C Block']);
    assert.equal((await profile(reviewer)).user.role, 'incharge');
    await setProfile(admin, other, 'student', false);
    await assert.rejects(profile(other), /active account/);
    await setProfile(admin, other, 'student');

    const room = initial.rooms.find(r => r.status === 'Available' && r.capacity >= 2 && r.locationId === 'C Block');
    const unavailable = initial.rooms.find(r => r.status === 'Unavailable');
    const [{ tomorrow }] = (await db.query("select ((now() at time zone 'Asia/Kolkata')::date + 1)::text as tomorrow")).rows;
    const payload = {
      roomId: room.id, locationId: room.locationId, societyId: initial.societies[0].id,
      date: tomorrow, startTime: '10:00', endTime: '11:00',
      activityType: 'Society Preparation', permissionType: 'Morning Permission',
      participantCount: 2, purpose: 'Private rehearsal', details: { purpose: 'Private rehearsal' },
      submittedBy: admin, submittedByName: 'Administrator', status: 'Approved',
    };
    const submit = (actor, fields = {}) => callAs(actor, 'campus_submit_booking($1)', [{ ...payload, ...fields }]);
    const decide = (actor, booking, status, reason = '') =>
      callAs(actor, 'campus_decide_booking($1,$2,$3)', [booking.id, status, reason]);
    await assert.rejects(submit(student, { date: '2000-01-01' }), /future booking/);
    await assert.rejects(submit(student, { endTime: '10:00' }), /valid date and time/);
    await assert.rejects(submit(student, { locationId: null }), /selected location/);
    await assert.rejects(submit(student, { startTime: '07:30' }), /between 08:00 and 22:00/);
    await assert.rejects(submit(student, { participantCount: room.capacity + 1 }), /room capacity/);
    await assert.rejects(submit(student, { startTime: '20:00', endTime: '21:00' }), /Night Permission/);
    await assert.rejects(submit(student, { roomId: unavailable.id, locationId: unavailable.locationId }), /room is unavailable/);

    const otherRoom = initial.rooms.find(r => r.status === 'Available' && r.capacity >= 2 && r.locationId !== 'C Block');
    const outside = await submit(student, { roomId: otherRoom.id, locationId: otherRoom.locationId });
    await assert.rejects(decide(reviewer, outside, 'Approved'), /assigned to this block/);
    const scoped = await profile(reviewer);
    assert.deepEqual(scoped.user.coordinatorLocationIds, ['C Block']);
    assert.equal(scoped.bookings.find(item => item.id === outside.id).purpose, undefined);
    assert.deepEqual(scoped.notifications, []);
    const booking = await submit(student);
    assert.equal(booking.submittedBy, student);
    assert.equal(booking.submittedByName, 'User 0');
    assert.equal(booking.status, 'Pending');
    await assert.rejects(submit(other), /overlapping time/);
    const adjacent = await submit(other, { startTime: '11:00', endTime: '12:00' });
    const separateSession = await profile(other);
    const redacted = separateSession.bookings.find(b => b.id === booking.id);
    for (const key of ['purpose','societyId','submittedByName']) assert.equal(redacted[key], undefined);
    assert.equal(redacted.societyName, 'Reserved');
    assert.deepEqual(separateSession.notifications, []);

    const reviewUpdate = (await profile(reviewer)).notifications.find(n => n.bookingId === booking.id);
    assert.ok(reviewUpdate);
    await callAs(other, 'campus_mark_read($1)', [reviewUpdate.id]);
    assert.equal((await profile(reviewer)).notifications.find(n => n.id === reviewUpdate.id).read, false);
    await callAs(reviewer, 'campus_mark_read($1)', [reviewUpdate.id]);
    assert.equal((await profile(reviewer)).notifications.find(n => n.id === reviewUpdate.id).read, true);
    await assert.rejects(decide(student, booking, 'Approved'), /assigned to this block/);
    await assert.rejects(decide(other, booking, 'Cancelled'), /own bookings/);
    await assert.rejects(decide(reviewer, booking, 'Rejected'), /rejection reason/);
    await decide(reviewer, booking, 'Rejected', 'Maintenance work');
    const outcome = await profile(student);
    assert.equal(outcome.bookings.find(b => b.id === booking.id).rejectionReason, 'Maintenance work');
    assert.ok(outcome.notifications.some(n => n.bookingId === booking.id));
    await assert.rejects(decide(student, booking, 'Cancelled'), /no longer be cancelled/);
    const replacement = await submit(other);
    await decide(reviewer, replacement, 'Approved');
    assert.equal((await profile(other)).bookings.find(b => b.id === replacement.id).status, 'Approved');
    await assert.rejects(submit(student), /overlapping time/);
    await decide(other, replacement, 'Cancelled');
    assert.equal((await submit(student)).status, 'Pending');
    assert.equal(adjacent.status, 'Pending');
    await assign(admin, [otherRoom.locationId]);
    const reassigned = await profile(reviewer);
    assert.ok(reassigned.notifications.every(notification => notification.bookingId === outside.id));
    assert.equal(reassigned.bookings.find(item => item.id === adjacent.id).purpose, undefined);
    await assert.rejects(decide(reviewer, adjacent, 'Rejected', 'Out of scope'), /assigned to this block/);
    assert.equal((await decide(reviewer, outside, 'Approved')).status, 'Approved');
  } finally {
    await db.close();
  }
});
