# SÖYLE & OQY AI

**An AI-assisted Kazakh-language reading and speaking platform for primary school students and teachers.**

SÖYLE & OQY AI helps students practice reading aloud, describe pictures, expand their vocabulary, and track their learning progress. Teachers can manage classrooms, create learning activities, review audio recordings, provide feedback, and monitor individual and class performance.

The application combines speech-to-text technology with teacher-led assessment. AI provides assistance rather than replacing the teacher's professional judgment.

## Features

### Student Workspace

- **Reading practice:** read Kazakh texts aloud, record audio, and compare the transcript with the original text.
- **Picture-based speaking:** describe illustrations and practice expressing ideas in complete sentences.
- **One-minute reading:** a three-second countdown followed by a 60-second recording, with reading-speed and text-accuracy metrics.
- **Learning history:** view submitted work, reading results, and teacher feedback.
- **Personal vocabulary:** practice words using flashcards, track mastery, and create texts using selected words.
- **Achievements and class leaderboard:** earn points and progress through levels based on teacher-approved learning rewards.

### Teacher Workspace

- **Classroom management:** create classes, provision student accounts, update account details, assign students, archive records, and permanently delete confirmed records.
- **Task library and builder:** browse reading texts and picture-based activities by type and grade, create custom tasks, upload illustrations, and assign activities to classes or individual students.
- **Submission review:** listen to student recordings, correct transcripts, apply task-specific assessment rubrics, and provide feedback.
- **AI-assisted assessment:** request draft scores, feedback, and vocabulary suggestions. Teachers edit and approve recommendations before saving.
- **Progress analytics:** explore school-year, class, and student statistics, monthly reading measurements, grade overrides, vocabulary development, and learning history.
- **Reporting:** export monitoring data as CSV and print reports or save them as PDF through the browser.
- **Learning rewards:** review point proposals and approve or adjust rewards before they affect the class leaderboard.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | Vanilla JavaScript (ES modules), HTML5, CSS, Vite 7 |
| Backend | Node.js, Express 5 |
| Database | PostgreSQL (Supabase) |
| Authentication | Supabase Auth |
| File storage | Supabase Storage (private audio and learning-asset buckets) |
| AI | OpenAI API — `gpt-4o-transcribe` for Kazakh speech transcription; `gpt-5.4-mini` by default for review suggestions |
| Testing | Node.js test runner, PGlite |
| Deployment | Render |

## Architecture

```mermaid
flowchart LR
    U["Student / Teacher"] --> W["Web app<br/>JavaScript + Vite"]
    W --> S["Supabase<br/>Auth, PostgreSQL, Storage"]
    W --> A["Node.js / Express API"]
    A --> S
    A --> O["OpenAI API<br/>Transcription & review suggestions"]
```

The browser uses Supabase for authenticated access to learning data and files under Row Level Security (RLS). The Express API handles privileged account-management operations, authorization checks, and AI requests. In production, the same Express server serves the compiled frontend and API.

## Getting Started

### 1. Prerequisites

- Node.js 20.19+ or 22.12+ (Node.js 22 recommended)
- npm and Git
- A Supabase project
- An OpenAI API key (optional for manual-transcription workflows)
- A browser with microphone access

### 2. Clone the Repository and Install Dependencies

```bash
git clone https://github.com/Ars160/soyle-oqy-ai.git
cd soyle-oqy-ai
npm ci
```

Create a local environment file:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

### 3. Configure Environment Variables

Use the project URL and publishable key from your Supabase project settings. Configure the server-only service-role key for administrative operations.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_KEY

SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_KEY

OPENAI_API_KEY=
OPENAI_REVIEW_MODEL=gpt-5.4-mini
PORT=3001
TRUST_PROXY_HOPS=
```

- The `VITE_` variables are public, build-time configuration.
- `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` must remain server-side. Never commit them or expose them through `VITE_` variables.
- Leave `OPENAI_API_KEY` empty to use manual transcription and teacher assessment without AI.
- Leave `TRUST_PROXY_HOPS` unset for direct local access.

See [`.env.example`](.env.example) for the complete template.

### 4. Initialize the Database

In the Supabase SQL Editor, apply all files from [`supabase/migrations/`](supabase/migrations/) once, in numerical order:

| Migration | Purpose |
| --- | --- |
| `001_initial.sql` | Core schema, RLS policies, and private audio storage |
| `002_tasks.sql` | Initial reading texts and picture-description tasks |
| `003_server_permissions.sql` | Server-side permissions |
| `004_complete_features.sql` | Exercises, achievements, monitoring, custom assets, and legacy records |
| `005_original_reading_library.sql` | Additional reading library |
| `006_student_learning.sql` | Vocabulary mastery, learning rewards, and class levels |
| `007_teacher_workspace.sql` | Archiving and individual task assignments |
| `008_assessment_basis.sql` | Separate reading-measurement bases |
| `009_entity_deletion.sql` | Confirmed full deletion support |
| `010_teacher_monthly_grades.sql` | Teacher-controlled monthly grade overrides |

For an existing database, apply only migrations that have not already been executed. Do not rerun the initial schema or reset an existing production database.

In **Supabase Authentication → URL Configuration**, set the Site URL to `http://localhost:5173` for local development. Disable public sign-up; accounts are provisioned by the application rather than through self-registration.

### 5. Create the First Teacher Account

The application includes a script that provisions a Supabase Auth user and a teacher profile. Use a unique email and a strong password of at least 10 characters.

**Windows PowerShell:**

```powershell
$env:TEACHER_PASSWORD = Read-Host "Enter teacher password"
npm run setup:teacher -- --email teacher@example.com --name "Teacher"
Remove-Item Env:TEACHER_PASSWORD
```

**Bash:**

```bash
read -rs -p "Enter teacher password: " TEACHER_PASSWORD
export TEACHER_PASSWORD
echo
npm run setup:teacher -- --email teacher@example.com --name "Teacher"
unset TEACHER_PASSWORD
```

Teachers sign in using their email and password, then create classes and student accounts. Student usernames start with `s`, contain 4–31 lowercase letters, digits, underscores, or hyphens, and do not require a real email address. Managed student passwords must contain 8–128 characters; use strong, unique passwords.

### 6. Start the Development Server

```bash
npm run dev
```

| Service | URL |
| --- | --- |
| Web application | http://localhost:5173 |
| API health check | http://localhost:3001/api/health |

Microphone recording requires localhost or HTTPS. For mobile testing, use a secure HTTPS origin. Restart the development server after changing environment variables.

## Project Structure

```text
soyle-oqy-ai/
├── assets/images/         # Source illustrations
├── public/assets/images/  # Public image assets
├── src/
│   ├── data/             # Reading texts, cards, and reading library
│   ├── pages/            # Student and teacher views
│   ├── services/         # Authentication, analysis, recording, data access
│   ├── styles/           # Application styles
│   └── main.js           # Frontend entry point
├── server/
│   ├── app.js            # Express API and middleware
│   ├── index.js          # Server entry point
│   ├── management.js     # Account and classroom management
│   ├── entity-deletion.js
│   └── review-suggestion.js
├── scripts/              # Teacher provisioning, migration and QA utilities
├── supabase/migrations/  # Database schema and incremental updates
├── tests/                # Automated tests
├── .env.example          # Environment configuration template
├── DEPLOY.md             # Deployment instructions
├── render.yaml           # Render Blueprint configuration
├── package.json
└── vite.config.js
```

## AI and Assessment Workflow

1. The student selects an activity and records their response.
2. The authenticated `/api/transcribe` endpoint transcribes the audio in Kazakh when AI is configured. Manual transcription is also supported.
3. Reading metrics are calculated by comparing recognized or manually entered words against the reference text. These metrics include correct words, errors, text accuracy, and words per minute.
4. The student submits their recording and transcript for teacher review.
5. The teacher can request a structured AI review draft based on the corrected text, task criteria, and an available illustration. Vocabulary suggestions are included in the same request.
6. The teacher edits and saves the final review. AI suggestions do not automatically save grades, feedback, vocabulary, or leaderboard points.

**Assessment limitations:** Transcript comparison does not independently measure pronunciation, intonation, comprehension, or reading fluency. Teachers assess criteria that require human judgment. The project's rubrics are formative assessment tools, not an official national grading scale.

## Data, Privacy, and Security

- Supabase RLS is designed to restrict students to their own learning records and teachers to the classrooms they manage.
- Privileged operations are handled by the server with ownership and role checks.
- Audio is stored in a private `audio` bucket and played using short-lived signed URLs (five minutes). Private classroom assets are stored in `learning-assets`.
- AI transcription sends the audio to OpenAI. AI review sends the task context, student transcript, and available task image; it does not send the audio or account credentials. Personal details mentioned in transcripts can still be included in the AI request.
- AI requests are rate-limited per authenticated user, with a 10 MB audio upload limit. The MVP uses in-memory rate limits rather than a distributed rate-limit store.
- Only teacher-approved rewards affect the leaderboard; individual recordings and responses are not exposed through rankings.
- Archiving hides records from active lists without deleting them. Confirmed permanent deletion removes associated student data and accounts. Database, Auth, and Storage operations are not a single cross-service transaction; partial failures must be reviewed before retrying.

For school deployment, review consent, data retention, and applicable privacy requirements before using real student recordings or sending student content to AI services.

### Reading Metrics and Legacy Data

Monthly monitoring distinguishes between verified full-minute measurements (`correct_60s`) and imported historical figures with an unknown measurement basis (`legacy`). The two are not averaged together. Missing values are not treated as zero.

The latest teacher-reviewed complete 60-second reading can populate its month's result; manually entered measurements take priority. Teachers can override suggested monthly grades (2–5).

Legacy records from the previous prototype are imported explicitly and labeled by provenance. Imported example measurements are not presented as verified audio-based results. Legacy JSON exports are not full audio backups.

## Testing and Quality Assurance

```bash
npm test
npm run build
```

The automated suite covers reading analysis, API behavior, database rules, learning rewards, assessment, analytics, student and teacher views, session startup, and entity deletion.

For an end-to-end acceptance check using a dedicated Supabase test project:

1. Create a teacher, a class, and two student accounts.
2. Submit recordings from separate student sessions, with and without AI enabled.
3. Review a submission, save feedback and vocabulary, and confirm the student's updated results.
4. Verify approved rewards, monthly measurements, and CSV export.
5. Check cross-account isolation and private audio access.
6. Verify the deletion and archive workflows using disposable test records only.

The scripts in [`scripts/`](scripts/) include additional QA utilities. Review their requirements before running them. Some require a service-role key, a dedicated test environment, or external AI access. Never run reset, deletion, or legacy-import scripts against a production database without reviewing their scope and backing up relevant data.

## Production Deployment

Build and serve the application locally:

```bash
npm run build
npm start
```

The server serves `dist/` and the API from the same origin, using `PORT` (3001 by default).

The included [`render.yaml`](render.yaml) supports deployment as a Render web service:

| Setting | Value |
| --- | --- |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Health check | `/api/health` |
| Node.js | 22 |

Set the public Supabase variables before the build and provide the server-only variables securely in the hosting environment. Use the port assigned by Render, update the Supabase Auth Site URL to the production HTTPS origin, and verify authentication, storage, recording, and AI workflows after deployment.

See [DEPLOY.md](DEPLOY.md) for the complete deployment guide.

---

SÖYLE & OQY AI is an educational MVP designed to support Kazakh-language learning through interactive practice, meaningful feedback, and teacher-supervised AI.
