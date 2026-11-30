# Campus Reserve

Campus Reserve is a React/Vite portal backed by Supabase Auth and PostgreSQL. The proposal specified an Express server. Supabase now issues JWTs and exposes the PostgreSQL RPCs that validate and save bookings, so the portal requires one backend.

## Set up a Supabase project

1. Create a Supabase project with email/password Auth enabled. Set the Auth Site URL to the deployed portal base URL and allow the local development URL when testing account confirmation.
2. Run `supabase/migrations/001_campus_reserve.sql` then `002_demo_inventory.sql`, and then `003_block_coordinators.sql` using the SQL Editor or a linked Supabase CLI. The second migration seeds prototype locations, rooms and societies for demonstration. Verify the inventory before using it for actual campus bookings.
3. Register and verify the first administrator's account through the portal or Supabase Auth. In Supabase Authentication, copy that verified user's UUID. Run the following once in the SQL Editor, substituting the verified UUID, and confirm that exactly one row is returned.

   ```sql
   update public.campus_profiles
   set role = 'admin'
   where id = 'YOUR-VERIFIED-USER-UUID'::uuid and active
   returning id, email, role;
   ```

4. The coordinator creates a standard account and confirms their email. In **Admin → Accounts**, assign the **Room coordinator** role and one or more blocks. This is a one-time setup. The coordinator signs in and approves or rejects requests for assigned blocks from **Pending Requests**. Existing in-charge accounts need explicit block assignments after upgrading.
5. Copy `.env.example` to `.env.local`. Enter the project URL and public publishable key (or legacy anon key). Keep privileged keys out of Vite configuration.
6. From `code/`, run `npm ci` and `npm run dev`.

Booking hours are 08:00–22:00 IST. Requests ending after 20:00 require Night Permission. These are project rules pending campus confirmation. Pending and approved requests block overlapping slots. The applicant or an administrator can cancel before the start time. The portal refreshes signed-in data every 15 seconds and after a write.

## Tests

Run from `code/`:

- `npm run build` checks TypeScript and builds the production bundle.
- `npm run test:unit` covers the REST client's credential rejection, refresh, expiry and logout using mocked HTTP responses.
- `npm run test:db` executes both migrations and the booking workflow in embedded PostgreSQL. It uses a minimal stand-in for Supabase Auth's database identity.
- `npx playwright install chromium` followed by `npm run test:smoke` checks the desktop and mobile portal in Chromium with mocked Supabase HTTP responses. On Windows, setting `PLAYWRIGHT_CHANNEL=msedge` uses an installed Edge.

A separate test on native PostgreSQL with two independent connections verified that simultaneous overlapping requests produce exactly one booking. Hosted Supabase authentication and the published site still require a live project and deployment to verify.

## GitHub Pages

In GitHub Actions repository variables, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the matching public configuration. The existing Pages workflow builds and publishes from `master`. The portal uses hash routes so opening or reloading a link such as `/ucs503p-202627odd-CampusBookingSystem/#/availability` loads the same application entry point.
