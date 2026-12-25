# Lyric Studio team beta

The static editor runs with npm run dev. Use the same browser and origin to keep access to imported fonts and presets. Prior unowned custom fonts must be imported again after login. Original resolution is a separate export setting from Free canvas, which preserves the source aspect ratio and framing. Default export stays at 1440p / 60 fps.

## Test access

1. The original verified account manages invites. On the live website open Account, enter the teammate’s email and select Create link. Copy the single-use URL and send it privately to that verified address. Supabase creates a pending account, without sending email. The recipient opens the link in a signed-out browser and sets a password. Anyone who receives the URL can claim the invitation, so never publish links or send them to a group. Existing members use Sign in. Guests can go directly to /#editor.
2. For self-signup set [SMTP](https://supabase.com/dashboard/project/jzskkyxhcdubiodlxmwb/auth/smtp) and [URL configuration](https://supabase.com/dashboard/project/jzskkyxhcdubiodlxmwb/auth/url-configuration) for your HTTPS deployment and local preview. The default mailer is limited to organization members. Signups are not invite-only. Restrict distribution or disable new registrations for a closed beta.
3. Create a dedicated free-tier [Groq key](https://console.groq.com/keys) and store it as GROQ_API_KEY in [Edge Function Secrets](https://supabase.com/dashboard/project/jzskkyxhcdubiodlxmwb/functions/secrets). Never put it in dist, client environment variables or chat. Check actual limits in the provider console.
4. Test with a consented short clip. Verify login, repeated font imports, sign-out, cross-account separation, draft text, timestamps, SRT/TXT downloads and video export. The draft replaces existing cues and resets timing offset. Audio conversion accepts browser-decodable files up to 200 MB and 5 minutes. For larger videos use a separate audio file.

## Server

The existing Mumbai project already has setup.sql, team.sql, and the studio and team functions. For a new instance, run team.sql only after the owner is the only registered account and verified. Deploy the team function using the same JWT configuration as studio and update the production origin in both the team function and dist/studio.js. Do not rerun setup.sql there. For a fresh instance use the SQL once, deploy supabase/functions/studio/index.ts with platform JWT verification disabled only because the handler validates the bearer via Auth getUser and checks the active database session itself, then replace the public URL/key in dist/studio.js. checks.sql runs in a rollback transaction on an empty test project. Supabase JS is pinned in package-lock.json. Copy the UMD build and license to dist/vendor after upgrading.

Only the service role can call the usage procedure. It enforces five attempts per user per rolling day and five per hour / twenty per rolling day globally. Failed requests consume safety limits but expire from account usage after five minutes. The ledger stores account ID, job ID, time, completion and font hashes, never transcript text or audio. The limits are conservative defaults for a dedicated free provider account.

## Before billing

No payment provider, checkout, debt or deferred fees exist. Beta usage is test data. Keep it separate from any future free allocation. The SQL beta constant currently waives the proposed ₹30 after two transcripts and ₹20 per distinct font. Switching it off blocks new font authorizations and excess transcripts. It does not enable payments. Update UI copy and add verified server-side payment events and entitlements before commercial launch. Local font drawing can be modified by the browser owner. Charge only for a server-controlled benefit such as hosted font sync or server rendering if enforcement matters.
