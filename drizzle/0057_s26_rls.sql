-- S26 per-school web addresses.
--
-- platform_old_addresses is central platform data (written by the console, read when a request
-- arrives at an old address): RLS on, no policy, no grant, so the school app's role
-- (edupilot_app) can never read it.
ALTER TABLE "platform_old_addresses" ENABLE ROW LEVEL SECURITY;
