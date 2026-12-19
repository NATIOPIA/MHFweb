# MHF Project Manager

## Requirements

- Node.js 20.19 or newer
- npm
- A Supabase project for authentication, database, and image storage

## Run locally

From this folder, install dependencies:

```powershell
npm install
```

Copy the environment template, then edit `.env.local` with the project URL and publishable key from your Supabase project. Put the publishable key in `VITE_SUPABASE_ANON_KEY` (legacy anon keys also work):

```powershell
Copy-Item .env.example .env.local
```

In the Supabase SQL Editor, run `schema.sql`. Create an administrator account under Supabase Authentication > Users, then copy that user's UUID and register it in the SQL Editor:

```sql
insert into public.project_admins (user_id)
values ('<AUTH_USER_UUID>');
```

Replace `<AUTH_USER_UUID>` with the user's UUID from the Auth users list. This registration is required for admin access. Start the website:

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). If Supabase is not configured yet, the page displays the setup steps instead of failing to load.

The public project form guides visitors through four steps: project details, location, at least one photo, and review. No account is required to submit; submissions are immediately added to the public projects table, with no approval queue.

Admins can select **Download** on a project card to download that project's details and images as a ZIP, or **Download all projects** for a complete archive. Every project image is visible in the card gallery; select a thumbnail to open the full-size viewer.

To create a production build, run `npm run build`.

## Continuous integration and deployment

### CI with GitHub Actions

The workflow in `.github/workflows/ci.yml` runs `npm ci` and `npm run build` on every pull request and push. Require the **CI / build** check in your GitHub production-branch protection rules to prevent merging changes that do not build.

### CD with Vercel

1. Push this project to GitHub and import its repository in Vercel. Select this project's folder as the **Root Directory** if it is inside a larger repository.
2. Set the production branch (usually `main`). Vercel will create preview deployments for pull requests and production deployments for pushes to that branch.
3. Use the Vite defaults: build command `npm run build` and output directory `dist`.
4. In the Vercel project's **Settings > Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` using values from your Supabase project. Apply them to Production and Preview as appropriate, then redeploy. Use the publishable key (or legacy anon key), never a `service_role` or secret key.
5. Make sure `schema.sql` has been run and an administrator has been registered as described above.
6. In Supabase **Authentication > URL Configuration**, set the Site URL to your Vercel production URL.

The included `vercel.json` sends `/admin` requests to the app entry point so the admin page also works when opened directly. Vercel handles deployment after you connect the GitHub repository; no Vercel token is needed in GitHub Actions for this integration-based setup.
