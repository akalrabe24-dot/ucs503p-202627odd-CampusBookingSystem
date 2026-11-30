import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:4181';
const app = origin + '/ucs503p-202627odd-CampusBookingSystem/';
const endpoint = 'https://campus-test.example';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '4181', '--strictPort'], {
  env: { ...process.env, VITE_SUPABASE_URL: endpoint, VITE_SUPABASE_ANON_KEY: 'test-public-key' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  for (let attempt = 0; ; attempt++) {
    if (attempt === 80 || vite.exitCode !== null) throw new Error('Vite did not start');
    if ((await fetch(app).catch(() => null))?.ok) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {});
  for (const [role, viewport] of [['student', {width: 1280, height: 800}], ['incharge', {width: 390, height: 844}], ['admin', {width: 1280, height: 800}]]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let refreshed = 0;
    let decision;
    await page.route(endpoint + '/**', async route => {
      const path = new URL(route.request().url());
      const json = route.request().postDataJSON();
      const reply = (status, data) => route.fulfill({ status, json: data, headers: { 'Access-Control-Allow-Origin': '*' } });
      if (path.pathname.endsWith('/token')) {
        if (path.searchParams.get('grant_type') === 'refresh_token') refreshed++;
        else if (json.password !== 'valid-fixture-password') return reply(400, { msg: 'Invalid login credentials' });
        return reply(200, { access_token: 'mock-token', refresh_token: 'mock-refresh', expires_at: Math.ceil(Date.now() / 1000) + (refreshed ? 3600 : 15) });
      }
      if (path.pathname.endsWith('/campus_decide_booking')) {
        decision = json;
        return reply(200, { id: 'assigned-booking', status: 'Approved' });
      }
      if (path.pathname.endsWith('/logout')) return reply(200, {});
      if (path.pathname.endsWith('/campus_bootstrap')) {
        assert.equal(route.request().headers().authorization, 'Bearer mock-token');
        return reply(200, {
          user: { id: role, name: 'Campus Fixture', email: role + '@example.test', role, coordinatorLocationIds: role === 'incharge' ? ['LT'] : [] },
          locations: [{ id: 'LT', name: 'Lecture Theatres', category: 'Lecture Complex', description: '', totalRooms: 1 }],
          rooms: [{ id: 'LT-101', name: 'Lecture Room', locationId: 'LT', capacity: 30, type: 'Classroom', facilities: [], status: 'Available' }],
          societies: [{ id: 'soc-ieee', name: 'IEEE', code: 'IEEE', category: 'Technical', memberCount: 5 }],
          bookings: role === 'incharge' ? [
            { id: 'assigned-booking', locationId: 'LT', roomId: 'LT-101', roomName: 'Lecture Room', societyName: 'Assigned fixture', submittedByName: 'Fixture Student', date: '2026-12-15', startTime: '14:00', endTime: '15:00', activityType: 'Workshop / Session', permissionType: 'Morning Permission', status: decision ? 'Approved' : 'Pending', participantCount: 10 },
            { id: 'outside-booking', roomId: 'C-101', societyName: 'Reserved', date: '2026-12-15', startTime: '14:00', endTime: '15:00', status: 'Pending', submittedBy: '' },
          ] : [], notifications: [], profiles: [],
        });
      }
      return reply(404, { message: 'Unexpected test endpoint' });
    });
    await page.goto(app + '#/admin/dashboard');
    await page.waitForURL('**/#/login');
    await page.getByRole('link', { name: 'Project documentation' }).click();
    await page.waitForURL('**/#/documentation');
    await page.getByRole('heading', { name: 'Campus Reserve.' }).waitFor();
    await page.getByRole('link', { name: 'Explore documentation' }).click();
    await page.waitForURL('**/#/documentation#documentation');
    await page.getByRole('heading', { name: 'Project documentation', exact: true }).waitFor();
    await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Team' }).click();
    await page.getByRole('heading', { name: 'Project team' }).waitFor();
    assert.match(await page.getByRole('link', { name: 'Read report' }).getAttribute('href'), /Campus_Booking_System_Final\.pdf$/);
    assert.match(await page.getByRole('link', { name: 'Browse diagrams' }).getAttribute('href'), /Diagrams_CampusBookingSystem$/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await page.reload();
    await page.getByRole('heading', { name: 'Campus Reserve.' }).waitFor();
    await page.getByRole('link', { name: 'Open booking portal' }).click();
    await page.waitForURL('**/#/login');
    await page.getByLabel('Email').fill(role + '@example.test');
    await page.getByLabel('Password').fill('wrong-fixture-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Invalid login credentials' }).waitFor();
    await page.getByLabel('Password').fill('valid-fixture-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(`**/#/${role}/dashboard`);
    assert.equal(refreshed, 1);
    if (role === 'student') {
      await page.goto(app + '#/incharge/pending');
      await page.waitForURL('**/#/student/dashboard');
      await page.goto(app + '#/admin/accounts');
      await page.waitForURL('**/#/student/dashboard');
      await page.goto(app + '#/availability?location=LT');
      await page.getByRole('heading', { name: 'Lecture Room' }).waitFor();
      await page.getByRole('link', {name: 'Book this room'}).click();
      await page.getByRole('heading', {name: 'What brings you together?'}).waitFor();
      assert.match(page.url(), /room=LT-101/);
    }
    if (role === 'admin') {
      await page.goto(app + '#/admin/accounts');
      await page.getByRole('heading', { name: 'Accounts' }).waitFor();
      await page.goto(app + '#/admin/locations');
      await page.getByRole('heading', { name: 'Locations' }).waitFor();
    }
    await page.goto(app + '#/availability');
    await page.getByRole('heading', { name: 'Lecture Room' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Lecture Room' }).waitFor();
    if (role === 'incharge') {
      await page.getByRole('button', { name: 'Toggle navigation' }).click();
      await page.getByRole('link', { name: /Pending requests/ }).click();
      await page.getByRole('heading', { name: 'Ready for review.' }).waitFor();
      assert.equal(await page.getByRole('row').filter({ hasText: 'Reserved' }).count(), 0);
      await page.getByRole('row').filter({ hasText: 'Assigned fixture' }).getByRole('button', { name: 'Approve' }).click();
      await page.getByRole('row').filter({ hasText: 'Assigned fixture' }).waitFor({ state: 'hidden' });
      assert.equal(decision?.booking_id, 'assigned-booking');
      assert.equal(decision?.new_status, 'Approved');
    }
    await page.getByRole('button', { name: /Campus Fixture/ }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('**/#/login');
    await page.goto(app + '#/availability');
    await page.waitForURL('**/#/login');
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`Passed ${role} browser flow at ${viewport.width}×${viewport.height} (mocked Supabase)`);
  }
} finally {
  await browser?.close();
  if (vite.exitCode === null) {
    const exited = once(vite, 'exit');
    vite.kill();
    await exited;
  }
}
