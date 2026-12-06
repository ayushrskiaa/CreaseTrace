# Cricket Replay

Reconstruct one cricket delivery from manually marked, synchronized camera frames. The browser keeps your video files local and sends only projection matrices and clicked coordinates to Django.

## Run locally

Use Python 3.11 or later and Node.js 22. From the project folder, open two PowerShell terminals.

Terminal 1

```powershell
docker compose up -d --wait db
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver
```

Terminal 2

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open the local URL Vite prints and choose **Reconstruct delivery**. The synthetic sample comes with 17 marked pairs. Select a timestamp to inspect both camera views and its corresponding 3D point. The white marker shows the selected measurement, and the orange marker shows the manually tagged bounce.

## Saved deliveries

Start Docker Desktop before running the Compose command. Django stores camera calibration, timed point pairs, the reconstructed trajectory, and the tagged bounce in PostgreSQL. After reconstruction, bookmark **Open saved replay** to revisit the 3D pitch. Video clips stay in the browser. Identical snapshots reuse one delivery ID. The named Docker volume keeps deliveries across restarts.

To use an existing PostgreSQL instance, skip the Compose command, set `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PGHOST`, and `PGPORT` in the backend terminal, then run the migration. The default credentials in Compose are for local development.

## Use your own footage

1. Record the same delivery from two fixed positions with a shared visible cue.
2. Choose **Your footage**, open both clips, and enter the position of the cue in each clip. The shared timeline starts at that cue.
3. Supply a calibration JSON file containing two 3×4 projection matrices in Camera A, Camera B order. Entries must be finite numbers. The matrices map pitch coordinates in metres into each clip’s pixel coordinates, with positive depth in front of each camera. Use coordinates for the same resolution, crop, and orientation shown in the UI. Use rectified clips if lens distortion is significant.
4. Use +Y for height and +Z from the bowling-end stumps toward the batting-end stumps. The current pitch view places the batting-end stumps at Z = 20.12 m. Mark corresponding positions at two or more timestamps and use **Mark bounce** on the bounce frame if you want line and length.

The first slice takes calibrated projection matrices as input. It uses manually aligned frame selections, manual detection and a manual bounce tag. The dashed line connects measured points for display. The project brief and architecture diagram describe the later calibration, tracking, and processing pipeline.

## Deploy the backend on Vercel

Import the repository using backend as the Vercel root directory. Django is detected through manage.py and replay.wsgi.application. Vercel collects admin assets using STATIC_ROOT.

Set DJANGO_SECRET_KEY to a random secret with at least 50 characters. Set DJANGO_DEBUG=0. Set DATABASE_URL to the hosted PostgreSQL connection URL, preserving its sslmode=require parameter. VERCEL_URL and VERCEL_PROJECT_PRODUCTION_URL are accepted automatically. For a custom domain, set DJANGO_PUBLIC_HOST to its hostname or set DJANGO_ALLOWED_HOSTS to comma-separated hostnames.

The backend Vercel project runs python manage.py migrate --noinput as its Build Command before deployment. Set this command in any replacement Vercel project. To create an admin login, run python manage.py createsuperuser from a trusted environment with the hosted database settings. Keep production credentials in environment variables.

The frontend Vercel project uses frontend as its root directory. Its vercel.json proxies API calls to the backend production alias. Update that destination if the backend alias changes.

The current demo API allows public creation and retrieval of deliveries. Saved replay links contain the delivery UUID.
