# Rashmi Group — COI Portal for Vercel

A standalone Next.js application with MongoDB storage, HR and employee accounts, saved drafts, immutable submissions, HR conflict reviews and printable declarations. The logo has a centred, consistent desktop/mobile brand area. This is the Vercel edition; it does not use Cloudflare D1, PostgreSQL or ChatGPT authentication.

## 1. Create your database

Create a MongoDB database (for example [MongoDB Atlas](https://www.mongodb.com/atlas), or your own MongoDB server). Copy its connection URI, including the database name in the path (for example `/rashmi_coi`). The database is external to Vercel's application filesystem, so records survive deployments. No live database credentials are bundled in this package.

Official references:
- https://www.mongodb.com/docs/atlas/getting-started/
- https://vercel.com/docs/environment-variables
- https://www.mongodb.com/docs/drivers/node/current/

## 2. Install and configure

Use Node.js 22 or later. Extract the ZIP, then from the project directory:

```bash
npm ci
cp .env.example .env.local
```

Windows: copy `.env.example` to `.env.local` using your editor or File Explorer.

Edit `.env.local`:

```dotenv
DATABASE_URL=your_mongodb_connection_uri
APP_URL=http://localhost:3000
```

Use a dedicated database for this application. Keep credentials in `.env.local` locally and Vercel environment variables in production. Never use a `NEXT_PUBLIC_` prefix for database or authentication secrets.

Local example with Docker:

```bash
docker run -d --name rashmi-mongo -p 27017:27017 mongo:7
# DATABASE_URL=mongodb://127.0.0.1:27017/rashmi_coi
```

## 3. Initialise indexes

```bash
npm run db:migrate
```

This creates unique/index constraints on `users`, `sessions`, `login_attempts`, `declarations`, and migration tracking. The migration is versioned, safe to run again, and does not clear existing documents. Use `MIGRATION_DATABASE_URL` if you need a separate admin URI for migrations. Run migrations as an explicit release step, not on every page request.

## 4. Create the HR account

Temporarily add these entries to your **local** `.env.local`:

```dotenv
NEW_USER_EMAIL=Hr@rashmigroup.com
NEW_USER_NAME=Rashmi HR
NEW_USER_ROLE=hr
NEW_USER_PASSWORD=enter_your_chosen_password_here
```

Set the password you want to use, then run:

```bash
npm run user:create
```

The script stores a salted scrypt hash and never prints the password. Remove the `NEW_USER_*` entries after creation. Existing accounts are not overwritten. No email mailbox is created.

For each employee, repeat with their email, name, individual password and `NEW_USER_ROLE=employee`. There is no public self-registration or password-reset email service. Provision accounts through this administrator script.

## 5. Run and check locally

```bash
npm run dev
```

Open http://localhost:3000/hr and sign in. HR is taken to **HR review**, where all declarations are visible. Employees see only their own records. The main employee dashboard is at `/`.

```bash
npm test
npm run typecheck
npm run build
```

Tests exercise password verification and MongoDB persistence using an in-memory MongoDB server. They do not connect to your hosted database. Run a test submission on your provisioned database before staff rollout.

## 6. Deploy to Vercel

1. Push the project to a new private Git repository, excluding `.env.local` and `node_modules`.
2. In Vercel, import the repository. Framework: **Next.js**. Root: this project folder. Build: **npm run build**. Leave the output-directory override unset.
3. Set `DATABASE_URL` for the intended Vercel environment (Atlas connection string with the database name). Use a separate database for Preview deployments to avoid test submissions in production.
4. Set `APP_URL` to the exact origin users will visit, e.g. `https://your-project.vercel.app` or your custom domain. It protects write requests from cross-origin abuse.
5. Initialise indexes and the HR account using steps 3–4 against the production connection URI.
6. Deploy. If your final URL changes after the initial deployment, update `APP_URL` and redeploy before logging in.
7. Visit `https://your-domain/hr`. Confirm HR login, create an employee account, submit a test declaration, review it as HR, and check that it remains after a redeploy.

The two required production environment variables are `DATABASE_URL` and `APP_URL`. User setup variables are local provisioning inputs and do not belong in the deployed application.

## Storage and access

| Collection | Stores |
| --- | --- |
| users | Account IDs, email, name, salted password hashes, HR/employee roles |
| declarations | Employee details, relatives, assessment, undertaking, status and HR review |
| sessions | Hashed session tokens with an 8-hour expiry |
| login_attempts | Temporary account-based login throttling |

All declarations are server-side database documents. Employee records are filtered by authenticated user ID. Only HR can list everyone's records or record reviews. The browser cookie is HttpOnly, SameSite=Strict and Secure in production. Logout revokes the database session. Direct API requests are authenticated; role checks are server-side.

## Operations

Configure backups/point-in-time recovery in MongoDB Atlas (or your MongoDB host). To revoke an account, set `users.active` to `false` and delete its sessions; session checks also verify the active flag.

Manager acknowledgement remains on the printable form. No email notifications, file uploads or digital-signature provider are included. The original COI document is available under Guidelines.
