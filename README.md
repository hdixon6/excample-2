# Containerisation with Docker — Deep Dive

A hands-on exploration of Docker for Level 7 Software Engineering apprentices, building on the containerisation fundamentals from Topic 5.

# Learning Outcomes

By the end of this session, you will have built, optimised, and orchestrated a multi-container application using Docker. Not a single container running in isolation — a real application stack with networking, persistent storage, and a CI pipeline that validates the whole thing automatically.

Along the way, you will encounter the problems that drive real-world Docker practices: why images bloat, why containers shouldn't run as root, why data disappears, and why "it works on my machine" still haunts teams that containerise badly.

---

## Prerequisites

- A **GitHub account** (free tier is fine — you get 60 hours/month of Codespaces)
- Completed the Topic 5 containerisation exercises (or equivalent Docker basics)

That's it. No local installation required. This repository includes a **devcontainer** configuration that provides Docker, Docker Compose, Node.js, and everything else you need — all running in the cloud via GitHub Codespaces.

> 💻 **What about Docker Desktop?** If you prefer to work locally and already have Docker Desktop installed, that works too. Skip the Codespaces setup below, clone the repo, and pick up from "Verify your setup."

### Open in GitHub Codespaces

1. Navigate to this repository on GitHub
2. Click the green **Code** button → **Codespaces** tab → **Create codespace on main**
3. Wait for the environment to build (this takes a minute or two the first time — it's setting up Docker-in-Docker inside your Codespace)
4. Once VS Code opens in your browser, open the **Terminal** (`` Ctrl+` `` or **Terminal → New Terminal**)

### Verify your setup

In the terminal, run:

```bash
docker --version
docker compose version
```

You should see version numbers for both. If you're in a Codespace, these are provided by the Docker-in-Docker feature configured in `.devcontainer/devcontainer.json`.

---

## What you're building

**DevOps Bookmarks** — a simple web application for saving and tagging useful links. It has two components:

| Component | Technology | Role |
| --- | --- | --- |
| **API & Frontend** | Node.js + Express | Serves the web interface and handles bookmark CRUD operations |
| **Data Store** | Redis | Stores bookmarks persistently using append-only file (AOF) |

This is deliberately simple as an application, but architecturally meaningful: two containers that need to discover each other over a network, with data that must survive container restarts. These are the exact problems you'll solve.

---

## Part 1: From Dockerfile to Running Container (20 minutes)

### The problem

In Topic 5, you built and ran a single container. That's useful, but most real applications aren't a single process — they depend on databases, caches, message queues, and other services. Before we orchestrate multiple containers, let's make sure we understand what's happening inside one.

### Step 1.1: Get oriented

If you opened this repo in **Codespaces**, you're already inside the project directory. Run:

```bash
ls -la
```

You should see the `app/` directory, `docker-compose.yml`, this `README.md`, and the `.devcontainer/` folder that configured your environment.

> **Working locally?** Clone the repo first: `git clone https://github.com/bpp-sot/l7se-devops-docker-deep-dive.git && cd l7se-devops-docker-deep-dive`
>
> **Using the template?** If your tutor has set this up as a GitHub template, click **Use this template** on GitHub instead, then open *your* copy in Codespaces.

### Step 1.2: Examine the application

Before touching Docker, understand what you're containerising. Open `app/server.js` in your editor and read through it. Pay attention to:

- What **environment variables** does it expect? (`REDIS_HOST`, `REDIS_PORT`, `PORT`, `NODE_ENV`)
- What happens if Redis isn't available?
- What does the `/api/health` endpoint return?

> 💡 **Key insight:** The application is written to be *configurable via environment variables*. This is [Factor III of the Twelve-Factor App](https://12factor.net/config) methodology — and it's what makes the same image deployable across development, staging, and production without rebuilding.

### Step 1.3: Read the Dockerfile

Open `app/Dockerfile`. You'll see it's deliberately basic:

```dockerfile
FROM node:20
WORKDIR /app
COPY . .
RUN npm install
EXPOSE 3000
CMD ["npm", "start"]
```

This works, but it has at least five problems. Don't fix them yet — we'll address each one systematically in Part 3.

### Step 1.4: Build the image

```bash
cd app
docker build -t bookmarks:v1 .
```

Watch the output carefully. Each line corresponds to a **layer** in the image. Docker caches these layers, which matters enormously for build speed.

### Step 1.5: Check the image size

```bash
docker images bookmarks
```

Note the size. Write it down — you'll compare it later.

### Step 1.6: Try to run the container

```bash
docker run --rm -p 3000:3000 bookmarks:v1
```

**What happens?** The application tries to connect to Redis on `localhost` — but there's no Redis inside this container. You should see a connection error, and the container exits.

> 🔑 **This is the point.** A single container running in isolation can't reach services it depends on. This is the problem that Docker networking and Docker Compose solve.

Press `Ctrl+C` if it hasn't already exited, then return to the repo root:

```bash
cd ..
```

---

## Part 2: Orchestrating with Docker Compose (20 minutes)

### The problem

You need two containers — the application and Redis — and they need to talk to each other. You could start them manually with `docker run` commands, passing network flags and environment variables by hand. But that's imperative, error-prone, and impossible to version control. What you want is a *declarative* description of the entire stack.

### Step 2.1: Read the Compose file

Open `docker-compose.yml` in your editor. Before running anything, answer these questions:

1. How many **services** are defined?
2. How does the `app` service know where to find Redis? (Look at the `REDIS_HOST` environment variable.)
3. What does `depends_on` actually guarantee? (Hint: it's less than you might think.)
4. What is `redis-data` and why does it matter?
5. What does `--appendonly yes` do for Redis?

### Step 2.2: Start the stack

```bash
docker compose up
```

Watch the logs. You should see:

1. Docker building the `app` image (if not already cached)
2. Redis starting and reporting it's ready
3. The application connecting to Redis successfully
4. A message saying the API is running on port 3000

### Step 2.3: Use the application

Open the application in your browser:

- **In Codespaces:** When the container starts listening on port 3000, VS Code should show a notification offering to open the forwarded port. Click **Open in Browser**. If you miss the notification, go to the **Ports** tab in the bottom panel, find port 3000, and click the globe icon.
- **Locally:** Open [http://localhost:3000](http://localhost:3000)

Try:

1. Adding a few bookmarks (use real URLs you find useful — Docker docs, Stack Overflow, etc.)
2. Checking the **Container Health** panel at the bottom — note the container hostname
3. Clicking the health endpoint directly: append `/api/health` to the URL in your browser

### Step 2.4: Explore the running containers

Open a **new terminal** (keep the stack running) and run:

```bash
docker compose ps
```

This shows both running containers. Now inspect the network:

```bash
docker network ls
```

Find the network created by Compose (it will be named something like `l7se-devops-docker-deep-dive_bookmarks-net`). Inspect it:

```bash
docker network inspect <network-name>
```

You'll see both containers listed with their IP addresses. This is Docker's **bridge networking** — containers on the same network can reach each other by service name (that's why `REDIS_HOST=redis` works).

### Step 2.5: Test data persistence

This is a crucial test. With the application still running and bookmarks saved:

1. Stop the stack: press `Ctrl+C` in the terminal running `docker compose up`
2. Restart it: `docker compose up`
3. Open the application in your browser (same method as Step 2.3) — **are your bookmarks still there?**

They should be. The `redis-data` volume persists data outside the container's filesystem. Now try this:

```bash
docker compose down -v
docker compose up
```

The `-v` flag removes volumes. **Your bookmarks are gone.** This is the distinction between stopping containers (data persists in volumes) and removing volumes (data is destroyed).

> 🔑 **Storage persistence** is one of the key drawbacks listed on your slides. Containers are ephemeral by design — persistent data requires explicit volume management, and forgetting this in production is a common and costly mistake.

Stop the stack with `Ctrl+C` when you're ready to continue.

---

## Part 3: Optimising the Dockerfile (25 minutes)

### The problem

The starter Dockerfile works, but it produces a large, insecure, slow-to-build image. In a CI/CD pipeline where images are built on every push, these problems compound. Let's fix them one at a time.

### Exercise 3.1: Use a slim base image

**Problem:** `node:20` is based on Debian and includes a full operating system — compilers, system libraries, man pages. Your application needs none of these.

**Task:** Change the `FROM` instruction to use `node:20-alpine`. Alpine Linux is a minimal distribution purpose-built for containers.

```dockerfile
FROM node:20-alpine
```

Rebuild and compare:

```bash
cd app
docker build -t bookmarks:v2 .
docker images bookmarks
```

> 📏 **Record the size difference.** You should see a dramatic reduction. Why does image size matter? Think about: pull times in CI, network bandwidth, attack surface, and storage costs at scale.

### Exercise 3.2: Optimise layer caching

**Problem:** The current Dockerfile copies *everything* before running `npm install`. This means any change to any file — even editing a comment in `server.js` — invalidates the `npm install` cache and forces a full reinstall.

**Task:** Copy the dependency files first, install, then copy the rest:

```dockerfile
FROM node:20-alpine
WORKDIR /app

# Dependencies change less often — cache this layer
COPY package*.json ./
RUN npm ci --omit=dev

# Application code changes more often — only this layer rebuilds
COPY . .

EXPOSE 3000
CMD ["npm", "start"]
```

Note two changes here:
- `npm ci` instead of `npm install` — it's faster, stricter, and designed for automated environments
- `--omit=dev` skips devDependencies (Jest, etc.) since we don't need them at runtime

Rebuild twice to see caching in action:

```bash
docker build -t bookmarks:v3 .
```

Now make a small change to `server.js` (add a comment) and rebuild:

```bash
docker build -t bookmarks:v3 .
```

Watch the output — the `npm ci` layer should say `CACHED`. Only the `COPY . .` layer onwards rebuilds.

### Exercise 3.3: Run as a non-root user

**Problem:** By default, the process inside the container runs as `root`. If an attacker exploits a vulnerability in your application, they have root access inside the container — and potentially a path to the host.

**Task:** Add a non-root user and switch to it:

```dockerfile
FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# Create a non-root user
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

EXPOSE 3000
CMD ["node", "server.js"]
```

> ⚠️ Notice the `CMD` changed from `["npm", "start"]` to `["node", "server.js"]`. Using `node` directly is preferred in containers because `npm` spawns a child process that doesn't forward signals properly — meaning `docker stop` can't gracefully shut down your application.

Rebuild:

```bash
docker build -t bookmarks:v4 .
```

Verify it's running as a non-root user:

```bash
docker run --rm bookmarks:v4 whoami
```

You should see `appuser`, not `root`.

### Exercise 3.4: Multi-stage build

**Problem:** Even with Alpine, the image includes npm and the full Node.js toolchain. In production, you only need the Node.js runtime, your code, and your dependencies.

**Task:** Use a multi-stage build to separate the *build* environment from the *runtime* environment:

```dockerfile
# ---------- Stage 1: Install dependencies ----------
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

# ---------- Stage 2: Production image ----------
FROM node:20-alpine AS production
WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
COPY --from=deps /app/node_modules ./node_modules
COPY server.js ./
COPY public/ ./public/
USER appuser
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "server.js"]
```

Notice in Stage 2 we `COPY` only the specific files we need, not everything. This means test files, the README, and other non-essential files never enter the production image.

Rebuild and compare:

```bash
docker build -t bookmarks:v5 .
docker images bookmarks
```

> ✅ **Check your progress.** Compare `bookmarks:v1` to `bookmarks:v5`. You should see a significant reduction in image size. Each optimisation also improved security, build speed, or both.

Return to the repo root:

```bash
cd ..
```

### Exercise 3.5: Verify the optimised image still works

```bash
docker compose up --build
```

Open the application in your browser and confirm everything still works. The optimised image should be functionally identical — smaller, faster, and more secure, but the same application.

Stop with `Ctrl+C`.

---

## Part 4: Understanding Docker Architecture in Practice (15 minutes)

The slides introduced Docker's architecture — the Client, Daemon, and Registry. Let's see these components in action.

### Exercise 4.1: Tracing a `docker build` command

When you run `docker build -t bookmarks:v5 .`, this is what actually happens:

1. The **Docker Client** (your terminal) sends the build context (all files not excluded by `.dockerignore`) to the **Docker Daemon**
2. The **Daemon** reads the Dockerfile and executes each instruction as a layer
3. Each `FROM` instruction may trigger a **pull** from a **Registry** (Docker Hub by default)
4. The final image is stored locally by the Daemon

Verify this by listing your local images:

```bash
docker images
```

You'll see the `bookmarks` images you built *and* the `node:20-alpine` and `redis:7-alpine` base images that were pulled from Docker Hub.

### Exercise 4.2: Inspect an image's layers

```bash
docker history bookmarks:v5
```

Each row is a layer. Notice:

- The base image layers (from `node:20-alpine`) are shared across all images that use the same base
- Your application layers are on top
- Layers created by `COPY` and `RUN` show their sizes

> 💡 **Layer sharing** is a key efficiency feature. If you have ten microservices all based on `node:20-alpine`, that base is stored once on disk and in the registry. Only the application-specific layers differ.

### Exercise 4.3: Inspect the running application

Start the stack again:

```bash
docker compose up -d
```

The `-d` flag runs in **detached** mode (background). Now explore:

```bash
# View logs
docker compose logs app
docker compose logs redis

# Execute a command inside the running app container
docker compose exec app sh

# Inside the container, try:
ls -la
cat /etc/os-release    # Alpine Linux
whoami                  # appuser (non-root!)
wget -qO- http://redis:6379  # Can reach Redis by service name
exit
```

The `exec` command demonstrates that containers are running Linux processes with their own filesystem, network, and user space — but sharing the host kernel.

```bash
docker compose down
```

---

## Part 5: Intentional Breakage — Learning from Failure (15 minutes)

Understanding *why* things fail is as valuable as knowing how to make them work. Each exercise below deliberately introduces a problem. Your job is to observe the failure, diagnose it, and fix it.

### Exercise 5.1: Break the network

Edit `docker-compose.yml` and change the `REDIS_HOST` environment variable for the `app` service from `redis` to `wrong-host`:

```yaml
    environment:
      - REDIS_HOST=wrong-host
```

Start the stack:

```bash
docker compose up
```

**Observe:** The application starts but can't connect to Redis. The health endpoint reports `unhealthy`. The front end shows "Failed to load bookmarks."

**Diagnose:** Docker's DNS resolves service names to container IPs on the same network. `wrong-host` doesn't match any service name, so DNS resolution fails.

**Fix:** Restore `REDIS_HOST=redis` and restart.

> 🔑 **Networking challenges** are a real drawback of containerisation. Service discovery, DNS configuration, and network policies all add complexity that doesn't exist when services run on the same machine.

### Exercise 5.2: Break persistence

1. Start the stack: `docker compose up -d`
2. Add some bookmarks via the browser
3. Remove ONLY the Redis container: `docker compose rm -sf redis`
4. Restart it: `docker compose up -d redis`
5. Check — are your bookmarks still there?

**Why?** The `redis-data` volume wasn't removed (you'd need `docker compose down -v` or `docker volume rm` for that). The new Redis container mounts the same volume and reads the AOF file.

Now try:

```bash
docker compose down -v
docker compose up -d
```

**Bookmarks are gone.** The `-v` flag removed the volume.

### Exercise 5.3: Break the build cache

Make a trivial change to `package.json` — for example, change the version from `"1.0.0"` to `"1.0.1"`.

Rebuild:

```bash
cd app
docker build -t bookmarks:cache-test .
cd ..
```

**Observe:** The `npm ci` layer rebuilds from scratch, even though no actual dependencies changed. This is because you modified `package.json`, which invalidated the `COPY package*.json ./` layer, which cascaded to every subsequent layer.

> 🔑 **Layer ordering matters.** Put things that change frequently (application code) after things that change rarely (dependencies). This is why we separated the `COPY` instructions in Exercise 3.2.

### Exercise 5.4: Run as root and observe the risk

Temporarily modify your Dockerfile to remove the `USER` instruction and rebuild:

```bash
cd app
# (edit the Dockerfile to comment out USER appuser)
docker build -t bookmarks:root-test .
docker run --rm bookmarks:root-test whoami
```

You'll see `root`. Now imagine this container has a remote code execution vulnerability — the attacker has root privileges inside the container. While Docker provides isolation from the host, running as root still increases the blast radius significantly.

Restore the `USER appuser` line.

```bash
cd ..
```

---

## Part 6: The CI Pipeline (10 minutes)

### The problem

You've been building and testing locally. But "it works on my machine" is exactly the problem containerisation was supposed to solve. The CI pipeline ensures that the image builds, the stack starts, and the health check passes — on every push, on a clean machine.

### Step 6.1: Examine the workflow

Open `.github/workflows/ci.yml` and trace through the jobs:

1. **test** — installs dependencies and runs Jest in isolation (no Docker needed)
2. **build-and-integration** — builds the Docker image, starts the full Compose stack, waits for health, runs API checks, and tears down

### Step 6.2: Push and watch

If you're working from your own copy of this repo:

1. Commit your Dockerfile changes: `git add -A && git commit -m "Optimise Dockerfile"`
2. Push to GitHub: `git push`
3. Go to your repo on GitHub → **Actions** tab
4. Watch the pipeline run

If you're working from the template repo directly, the pipeline runs on the `main` branch automatically.

### Step 6.3: Break the pipeline

Try introducing a failing test or a Dockerfile syntax error, commit, and push. Watch the pipeline fail. This is the fast feedback loop — broken code never reaches production because the pipeline catches it first.

---

## Part 7: Reflection and Assessment Connection (10 minutes)

### Connecting to your summative assessment

Your assessment requires you to create a web application deployed through a CI/CD pipeline. The work you've done today directly supports this:

| Assessment Requirement | What you've practised |
|---|---|
| Create a small web application | The DevOps Bookmarks app (or your own) |
| Deploy through a CI/CD pipeline | The GitHub Actions workflow that builds, tests, and validates |
| Containerisation (LO3) | Dockerfile authoring, optimisation, multi-stage builds |
| Infrastructure as Code | Docker Compose as declarative infrastructure |
| Critical discussion | Benefits vs drawbacks you've experienced first-hand |

### Reflection questions

Consider these for your assessment write-up:

1. **Optimisation trade-offs:** You reduced image size significantly. What are the trade-offs of using Alpine-based images? (Hint: think about debugging, compatibility with native modules, and the musl vs glibc distinction.)

2. **Security layers:** Running as non-root is one security measure. What other container security practices would you implement in a production environment? Consider image scanning, read-only filesystems, resource limits, and network policies.

3. **Persistence architecture:** Redis with AOF is one approach to data persistence. How would you handle persistent storage for a production database in containers? What are the arguments for and against running databases in containers?

4. **Compose vs Kubernetes:** Docker Compose works well for development and single-host deployment. At what point would you need to move to Kubernetes, and what problems does it solve that Compose cannot?

5. **Networking in practice:** You saw that service discovery works by name within a Docker network. How does this compare to service discovery in a Kubernetes cluster? What additional networking challenges arise at scale?

---

## Quick Reference

### Essential Docker commands

```bash
docker build -t name:tag .          # Build an image
docker run --rm -p 3000:3000 name   # Run a container
docker images                        # List images
docker ps                            # List running containers
docker ps -a                         # List all containers
docker logs <container>              # View container logs
docker exec -it <container> sh       # Shell into a container
docker history <image>               # View image layers
docker system prune                  # Clean up unused resources
```

### Essential Docker Compose commands

```bash
docker compose up                    # Start all services (foreground)
docker compose up -d                 # Start all services (detached)
docker compose up --build            # Rebuild images and start
docker compose down                  # Stop and remove containers
docker compose down -v               # Stop, remove containers AND volumes
docker compose ps                    # List running services
docker compose logs <service>        # View service logs
docker compose exec <service> sh     # Shell into a service
```

---

## Solutions

If you get stuck, reference solutions for the optimised Dockerfile and production Compose override are in the `exercises/solutions/` directory.

---

## Further Reading

- Docker Documentation: [Dockerfile best practices](https://docs.docker.com/develop/develop-images/dockerfile_best-practices/)
- Docker Documentation: [Docker Compose overview](https://docs.docker.com/compose/)
- The Twelve-Factor App: [12factor.net](https://12factor.net/)
- OWASP: [Docker Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html)
- Sysdig: [Dockerfile best practices](https://sysdig.com/blog/dockerfile-best-practices/)

---

*Created for BPP University — Level 7 Software Engineering DevOps Module, Topic 6: Containerisation with Docker*
