# Student Information System for Moodle

A web app that brings student records and Moodle grades into one place, with one view for administrators and teachers and another for students.

**React · Tailwind CSS · Laravel 12 · PHP 8.2 · Moodle web services**

Built for Dr. Nega Education Center, which runs its courses on Moodle. In October 2026 it covered 137 courses and 674 enrolled students.

![Administrator dashboard with totals for courses and students, and students per grade level](docs/images/dashboard.png)

## The problem

Grades live inside Moodle, course by course. Staff had to open many pages to see how one student was doing, and students had no single place to check their results.

## What it does

**Administrators and teachers**
- Add and manage student records, and link them to Moodle accounts by email
- Browse courses by category and see the students enrolled in each one
- View overview figures and any student's grade report

**Students**
- See their own courses and detailed grades, and nobody else's

**Everyone**
- Signs in with their existing Moodle account, so there is no extra password
- Can export grade reports as CSV files

## How it works

```mermaid
flowchart LR
    A[React app] -->|Bearer token| B[Laravel API]
    B -->|Web service calls| C[Moodle]
    B --> D[(Database and cache)]
```

| Topic | Approach |
|---|---|
| Sign-in | Moodle checks the password. The API then issues its own token, which expires when idle |
| Access control | Middleware checks the token, the school site and the user's role on each protected request |
| Several Moodle sites | Each site has its own address and token, chosen at sign-in |
| Speed | Moodle requests are pooled, and results are cached to avoid repeat calls |
| Protection | Rate limits on sign-in and API requests. Moodle tokens stay on the server |

## Project structure

- `sis-front`: React app built with Vite and Tailwind CSS
- `sis-api`: Laravel API that handles sign-in, student records and all calls to Moodle

## Run it locally

You need PHP 8.2 or later, Composer, Node.js 18 or later, and a Moodle site with web services turned on.

**API**

```bash
cd sis-api
composer install
```

Create a `.env` file with your Laravel database settings, plus:

```ini
MOODLE_ECAMEL_URL=https://your-moodle-site.example
MOODLE_ECAMEL_TOKEN=your-web-service-token
MOODLE_ECAMEL_LOGIN_SERVICE=your-service-shortname
```

```bash
php artisan key:generate
php artisan migrate
php artisan serve
```

**Front end**

```bash
cd sis-front
npm install
npm run dev
```

Set `VITE_API_BASE_URL` to the address of your API, then open http://localhost:5173.

## Live version

[sisdemo-kappa.vercel.app](https://sisdemo-kappa.vercel.app) needs an account at the school, because it shows real student data.

## Author

Rhodas Demissew Tadesse · [Portfolio](https://rhodasdemissew.netlify.app/)
