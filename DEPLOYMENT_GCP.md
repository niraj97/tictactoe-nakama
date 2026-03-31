# Deploying Tic-Tac-Toe Nakama on Google Cloud Platform (GCP)

This guide provides a robust, production-ready path for deploying your multiplayer Tic-Tac-Toe game onto Google Cloud Platform. 

Given Nakama's requirement for a persistent WebSocket connection and a PostgreSQL database, the most straightforward and cost-effective approach on GCP is to use a **Google Compute Engine (GCE)** Virtual Machine with Docker Compose for the backend, and **Firebase Hosting** (or Cloud Storage) for the React frontend.

---

## Architecture Overview

1. **Backend**: Google Compute Engine (e2-medium) running Nakama + PostgreSQL via Docker Compose. Protected by Cloud SSL/Nginx.
2. **Frontend**: The React SPA hosted on Firebase Hosting (or served directly from the VM).
3. **Domain & DNS**: Google Cloud DNS routing `api.yourdomain.com` to the VM, and `yourdomain.com` to the frontend.

---

## Phase 1: Provisioning the Backend VM (Compute Engine)

1. Go to your [Google Cloud Console](https://console.cloud.google.com/).
2. Navigate to **Compute Engine > VM Instances**.
3. Click **Create Instance**.
4. **Configuration**:
   - **Name**: `nakama-server`
   - **Region**: Choose the region closest to your target players (e.g., `us-central1`).
   - **Machine Configuration**: Choose `e2-medium` (2 vCPU, 4GB memory). Nakama is highly efficient, but compiling goja scripts and running PostgreSQL needs slightly more than a micro instance.
   - **Boot Disk**: Switch to **Ubuntu 22.04 LTS**. Change disk size to at least `20 GB` (Standard persistent disk).
   - **Firewall**: Check **Allow HTTP traffic** and **Allow HTTPS traffic**.
5. Click **Create**.

---

## Phase 2: Installing Dependencies on the VM

Once the VM is running, click the **SSH** button next to the instance in the GCP Console.

### 1. Install Docker & Docker Compose
Run the following commands in the SSH terminal:
```bash
# Update packages
sudo apt-get update && sudo apt-get upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Add your user to the docker group
sudo usermod -aG docker $USER
```
*(You may need to log out and back in, or run `newgrp docker` to apply the permissions).*

### 2. Clone the Repository
```bash
git clone https://github.com/YOUR_USERNAME/tictactoe-nakama.git
cd tictactoe-nakama
```

---

## Phase 3: Securing and Starting the Backend

Before starting the server, you **must** secure the default passwords and keys.

1. Open your `docker-compose.yml` file using a text editor (e.g., `nano docker-compose.yml`).
2. Make the following essential security changes:
   - Under `postgres` environment variables, change `POSTGRES_PASSWORD=localdb` to a strong, random password.
   - Under `nakama` command arguments:
     - Change `--database.address` to match the new Postgres password (`postgres:YOUR_NEW_PASSWORD@postgres:5432/nakama`).
     - Change `--socket.server_key "defaultkey"` to a secure random 32-character string. **(Save this string, you will need it for the frontend!)**
     - Change `--console.password "password"` to a strong admin password.
3. Start the stack:
```bash
docker-compose up -d
```
Check the logs to ensure everything booted properly:
```bash
docker-compose logs -f nakama
```
You should see `"server started"`.

---

## Phase 4: Setting up a Reverse Proxy (Nginx + SSL)

Modern web browsers strict block `ws://` connections if your frontend is served over HTTPS. You must use `wss://` (Secure WebSockets). We will put Nginx in front of Nakama to handle SSL decryption securely.

### 1. Point Your Domain
In your DNS provider (e.g., Google Domains, Cloudflare), create an `A` Record pointing `api.yourdomain.com` to your Compute Engine VM's **External IP Address**.

### 2. Install Nginx and Certbot
Back in your VM's SSH terminal:
```bash
sudo apt install nginx certbot python3-certbot-nginx -y
```

### 3. Configure Nginx for Nakama
Create a new Nginx configuration file:
```bash
sudo nano /etc/nginx/sites-available/nakama
```
Paste the following block (replace `api.yourdomain.com` with your actual domain):
```nginx
server {
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://localhost:7350;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```
Enable the site and restart Nginx:
```bash
sudo ln -s /etc/nginx/sites-available/nakama /etc/nginx/sites-enabled/
sudo systemctl restart nginx
```

### 4. Enable Let's Encrypt SSL
Grab a free, auto-renewing SSL certificate:
```bash
sudo certbot --nginx -d api.yourdomain.com
```
When prompted, allow Certbot to automatically redirect HTTP to HTTPS.

Your backend is now fully secured and running at `wss://api.yourdomain.com/ws`!

---

## Phase 5: Deploying the React Frontend

The most optimized way to deploy a React SPA on Google Cloud is via **Firebase Hosting**. It provides a blazing-fast global CDN and free SSL out of the box.

### 1. Build the Frontend Locally
On your **local development machine** (not the VM), open the `frontend/.env` file and configure it for production:

```env
# Change these values to point to your new GCP infrastructure
VITE_NAKAMA_HOST=api.yourdomain.com
VITE_NAKAMA_PORT=443
VITE_SERVER_KEY=YOUR_SECURE_SERVER_KEY_FROM_STEP_3
VITE_USE_SSL=true
```

Compile the application:
```bash
cd frontend
npm run build
```
This generates an optimized `dist/` production folder.

### 2. Deploy to Firebase Hosting
If you don't have the Firebase CLI installed, install it:
```bash
npm install -g firebase-tools
```

Login to Firebase and initialize the project:
```bash
firebase login
firebase init hosting
```
During initialization:
- Select "Create a new project" (or choose an existing GCP project).
- When asked "What do you want to use as your public directory?", type: `dist`
- When asked "Configure as a single-page app (rewrite all urls to /index.html)?", type: `Yes`
- When asked "Set up automatic builds and deploys with GitHub?", type: `No`

Finally, deploy the site:
```bash
firebase deploy --only hosting
```

Your React frontend is now live globally on the provided `.web.app` URL (or you can connect a custom domain inside the Firebase Console).

---

## Alternate: Pure Google Kubernetes Engine (GKE)

If you expect massive player volumes (millions of users) and want self-healing horizontally scaled infrastructure:
1. Swap PostgreSQL for **Cloud SQL** (PostgreSQL 14).
2. Create a GKE Autopilot cluster.
3. Deploy Nakama using the official [Heroic Labs Helm Chart](https://heroiclabs.com/docs/nakama/getting-started/docker-compose/).
4. Configure an Ingress controller to terminate TLS and forward WebSocket traffic to the pods. 
*Note: GKE is significantly more expensive and complex than a single Compute Engine instance and is generally unnecessary unless scaling past 50,000 concurrent users.*
