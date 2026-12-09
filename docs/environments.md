# Environments

One Vercel project: the one that already serves `admin.dose-care.com`. The production branch stays `main`. Merging to `dev` deploys the dev host.

| | Git | Vercel | Host | Supabase |
| --- | --- | --- | --- | --- |
| **Dev** | `dev` | Preview, domain pinned to the `dev` branch | `https://admin.dev.dose-care.com` | Dose-Care-Dev `ikqztmmyltuuacjnqmie` |
| **A feature branch** | anything else | Preview (unassigned branches) | the PR's `*.vercel.app` URL | Dose-Care-Dev `ikqztmmyltuuacjnqmie` |
| **Laptop** | any | Development, CLI only | `http://localhost:3000` | Dose-Care-Dev `ikqztmmyltuuacjnqmie` |
| **Prod** | `main` | Production | `https://admin.dose-care.com` | URL and publishable key are Dose-Care-Prod. The service-role key and the running build are still Dev until the cutover below. |

`admin.dose-care.com` keeps its current Dev keys until phase 3. Do not change those Production variables while setting up the dev host.

## What a merge does

```text
feature branch → pull request into dev → merge to dev → admin.dev.dose-care.com
```

A named environment is a Vercel Pro feature, so `dev` stays a Preview branch. A merge to `dev` builds with the Preview variables and is served on `admin.dev.dose-care.com` once that domain is pinned to the branch. Every other non-production branch uses those same Preview variables, so a feature branch uses Dose-Care-Dev too.

## Rules

1. Put the Dev Supabase keys and `ADMIN_SESSION_SECRET` on **Preview**. Leave Production as it is for now.
2. Copy the keys from Dose-Care-Dev. A key from the other project does not work with this URL.
3. `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are baked in at build time. After changing them, redeploy the `dev` deployment with the build cache off.
4. `.env.local` points at Dev. The service-role key is server-only.
5. Operators sign in against `public.admin_users` on Dose-Care-Dev. `ADMIN_SESSION_SECRET` seals that cookie.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ikqztmmyltuuacjnqmie.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Dose-Care-Dev → Project Settings → API keys → anon / publishable |
| `SUPABASE_SERVICE_ROLE_KEY` | Dose-Care-Dev → service_role / secret. Mark Sensitive. |
| `ADMIN_SESSION_SECRET` | A long random string for the operator cookie. Dev and Prod use different values. |

Use the same kind of key the live site already uses.

## Set up the dev host

Do this on the existing project.

1. Settings → Environment Variables. Add the four variables for **Preview**. Do not edit the Production values. Do not create a custom environment.
2. In `dose-care-admin`, leave the uncommitted payment-page edits uncommitted. They are not part of this deploy.

```bash
git checkout main
git checkout -b dev
git push -u origin dev
```

3. Settings → Domains → Add `admin.dev.dose-care.com` and accept the DNS record. Vercel first attaches a new domain to `main`. Open the domain, choose **Preview**, and set Git Branch to `dev`. `admin.dose-care.com` stays on Production.
4. If the `dev` deployment was built before the variables or the domain, Redeploy it with the build cache off.
5. [Dose-Care-Dev → Authentication → URL Configuration](https://supabase.com/dashboard/project/ikqztmmyltuuacjnqmie/auth/url-configuration): Site URL `https://admin.dev.dose-care.com`. Redirect URLs `https://admin.dev.dose-care.com/**` and `http://localhost:3000/**`.

Sign in with the operator seeded in `admin_users` on Dose-Care-Dev.

Done when `https://admin.dev.dose-care.com/admin` shows the same users as `admin.dose-care.com`, view source on the dev host contains `ikqztmmyltuuacjnqmie`, and `admin.dose-care.com` still loads.

After this, every merge to `dev` updates `admin.dev.dose-care.com`.

## Later

Schema on Prod, then pointing `admin.dose-care.com` at Dose-Care-Prod, stays a separate cutover. Do it after the dev host is up. Prod is Dose-Care-Prod `zonvummielhetzcyootb`.
