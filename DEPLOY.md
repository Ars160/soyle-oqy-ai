# Render deployment

The Express server serves both `dist/` and `/api` on the same HTTPS origin.
Database, authentication, images and recordings remain in Supabase.

1. Push the source to a private GitHub repository. Exclude `.env`,
   `.local-teacher.json`, `.qa`, `.netlify`, `node_modules` and `dist`.
2. In Render choose **New → Blueprint**, connect that repository and select
   `render.yaml`. The service explicitly uses the **Free** plan.
3. Enter these environment variables using the existing local `.env` values:

   | Variable | Purpose |
   | --- | --- |
   | `VITE_SUPABASE_URL` | Public build-time project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Public build-time Supabase key |
   | `SUPABASE_URL` | Same project URL for the server |
   | `SUPABASE_PUBLISHABLE_KEY` | Same public key for the server |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server-only provisioning/storage key |
   | `OPENAI_API_KEY` | Server-only AI key |

   Never put either secret key in a `VITE_` variable. Public Vite values must
   be set **before the build**. Rebuild after changing either public value.
   Render supplies `PORT`; do not copy the local `PORT=3001` setting.

4. Build: `npm ci --include=dev && npm run build`. Start: `npm start`.
   Health check: `/api/health`. `TRUST_PROXY_HOPS=1` is configured for Render.
5. In Supabase Authentication → URL Configuration, set Site URL to the final
   HTTPS address. Add that origin to redirect URLs if password recovery or
   email links are enabled. Keep the local URL if local testing continues.
6. Check `/api/health`, teacher login, student login, class creation, a picture
   task, recording/upload, AI analysis, teacher review and student results.
   Test microphone access over HTTPS on both phone and desktop.

The free service sleeps after 15 minutes without requests; waking may take
about a minute. Source: https://render.com/docs/free
AI API usage is billed separately by the API provider.

No database reset or seed script runs during deployment. Existing Supabase
accounts and data are retained. To roll back, redeploy the previous successful
version in Render. Schema changes require their own compatibility check.
