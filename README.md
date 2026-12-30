# Backend SI Hardware

A RESTful API backend for managing computer hardware laboratories, inventory, and practical activities (Praktikum). Built with Node.js and Express.

## Tech Stack

* **Runtime:** Node.js (v22 LTS)
* **Framework:** Express.js
* **Database:** PostgreSQL
* **ORM:** Sequelize
* **Authentication:** JWT, Bcrypt & Google OAuth (unikom.ac.id)
* **Containerization:** Docker

## Prerequisites

Before you start, make sure you have these installed:
* [Node.js](https://nodejs.org/) (v22+ recommended)
* [PostgreSQL](https://www.postgresql.org/)
* [Docker](https://www.docker.com/) or [Podman](https://podman.io/) (Optional, if you want to containerize)

## Installation & Setup

1.  **Clone the repository**
    ```bash
    git clone <repository-url>
    cd backend-si-hardware
    ```

2.  **Install dependencies**
    ```bash
    npm install
    ```

3.  **Environment Configuration**
    Copy the example environment file and fill in your database credentials.
    ```bash
    cp .env.example .env
    ```
    *Open `.env` and configure your `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE_DEVELOPMENT`, etc.*

4.  **Database Migration & Seeding**
    Set up the database schema and insert default data (Roles, Admin User, etc.).
    ```bash
    npx sequelize-cli db:create
    npx sequelize-cli db:migrate
    npx sequelize-cli db:seed:all
    ```

## Running the App

**Standard Mode:**
Since there is no `start` script currently in `package.json`, run directly:
```bash
node src/app.js
```

## Docker
This also works with Podman (`podman build` / `podman run`); both Docker and Podman read `.dockerignore`. Secrets in `.env` and local `node_modules` are never copied into the image, and the app runs as the non-root `node` user.

1. **Prepare environment variables**
   This backend selects Sequelize settings via `NODE_ENV` (see `src/config/config.js`). With `-e NODE_ENV=production` (passed explicitly so it overrides `NODE_ENV=development` from `.env`), it uses `DB_DATABASE_PRODUCTION`. Make sure `DB_DATABASE_PRODUCTION` is set in `.env` (for example `DB_DATABASE_PRODUCTION=db_hardware`).

   Also check `DB_HOST`: inside a container, `localhost` / `127.0.0.1` refers to the container itself, not your machine.

2. **Build the image**
   ```bash
   docker build -t backend-si-hardware .
   ```
   With Podman, pass `--format docker` so `HEALTHCHECK` is preserved (Podman's default OCI format ignores it):
   ```bash
   podman build --format docker -t backend-si-hardware .
   ```

3. **Run the container**
   If PostgreSQL is running on your host machine:
   ```bash
   docker run -d --name backend-si-hardware \
     --init \
     -p 3000:3000 \
     --env-file .env \
     -e NODE_ENV=production \
     --add-host host.containers.internal:host-gateway \
     -e DB_HOST=host.containers.internal \
     -v si-hardware-uploads:/usr/src/app/public/uploads \
     backend-si-hardware
   ```
   `--init` runs a tiny init process as PID 1 so `docker stop` / `podman stop` SIGTERM is forwarded to Node (without it, Node as PID 1 ignores SIGTERM and gets SIGKILLed after the stop timeout).
   If PostgreSQL runs in another container on a shared network, use `--network <network-name>` and `-e DB_HOST=<postgres-hostname>` instead of `DB_HOST=host.containers.internal`.

   Uploaded files are stored in `public/uploads` inside the container and persisted via the `si-hardware-uploads` volume.

4. **Run database migrations (once per schema change)**
   ```bash
   docker exec backend-si-hardware sh -c "cd src && npx sequelize-cli db:migrate"
   ```

5. **Check logs and health status**
   ```bash
   docker logs -f backend-si-hardware
   docker inspect --format '{{.State.Health.Status}}' backend-si-hardware
   ```

## License
This project is licensed under the MIT License.