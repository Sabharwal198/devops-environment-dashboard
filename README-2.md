# Pulse Environment Dashboard — DevOps CI/CD Summary

End-to-end multi-environment CI/CD documentation for **Pulse** (React 18 + Vite 8 + Express 4, zero source code modified, no Docker/Kubernetes).

---

## 1. Architecture & Request Flow

```text
dev ──(PR)──► qa ──(PR)──► prod (default branch, manual approval)

Browser ──HTTP :80──► Nginx (/etc/nginx/sites-available/pulse)
                          ↓  proxy_pass http://127.0.0.1:3000
                     Express (server.js via pulse.service)
                          ├── GET /health → JSON { status: "healthy", environment: "PROD" }
                          └── /*          → static build from dist/

Logs (/var/log/nginx/* + /var/log/pulse/*) → CloudWatch Agent → CloudWatch Logs
CloudWatch Logs (ERROR filter) + Native EC2 Metrics → Alarms → SNS → Gmail
```

- **DEV & QA:** GitHub-hosted runners (`ubuntu-latest`).
- **PROD:** Single Ubuntu 24.04 EC2 instance (`pulse-prod-ec2`, `i-002b0b7a9d26fc643`, `ip-172-31-38-46`) hosting Nginx, Express (`pulse.service`), CloudWatch Agent, and the **`self-hosted` runner**.

---

## 2. Git Branches, Environments & Workflows

- **Branches:** `dev`, `qa`, `prod` (`prod` is the default branch — change PR base dropdown to **`qa`** when opening `dev` → `qa` PRs).
- **GitHub Environments (`Settings → Environments`):**
  - `dev` (`dev` branch only): `APP_ENV=DEV`, `PORT=3000`
  - `qa` (`qa` branch only): `APP_ENV=QA`, `PORT=3000`
  - `prod` (`prod` branch only): `APP_ENV=PROD`, `PORT=3000`, **Required reviewers** enabled
- **Branch Protection:** `qa` and `prod` require Pull Requests before merging (`prod` blocks force pushes).

| Workflow | Trigger | Runner | Action |
|---|---|---|---|
| [`dev.yml`](.github/workflows/dev.yml) | Push to `dev` | `ubuntu-latest` | `npm ci` → `build` (`DEV`) → `/health` test → upload `pulse-dev-build` |
| [`qa.yml`](.github/workflows/qa.yml) | Push to `qa` | `ubuntu-latest` | `npm ci` → `build` (`QA`) → `/health` test → upload `pulse-qa-build` |
| [`prod.yml`](.github/workflows/prod.yml) | `workflow_dispatch` | `self-hosted` **only** | Manual approval → `npm ci` → `build` (`PROD`) → deploy `/var/www/pulse/releases/r<N>` → symlink `current` → `systemctl restart pulse` → `curl -f http://127.0.0.1/health` → upload `pulse-prod-build` |

---

## 3. AWS Setup (PROD EC2)

- **IAM Role (`pulse-ec2-role`):** `CloudWatchAgentServerPolicy` + `AmazonSSMManagedInstanceCore`.
  - Attach via launch wizard (*Advanced details → IAM instance profile*) or on a running EC2 (*Actions → Security → Modify IAM role*).
- **Security Group (`pulse-web-sg`):** Inbound **`22`** (`My IP`), **`80`** (`0.0.0.0/0`), **`443`** (`0.0.0.0/0` — TLS requires domain + cert later). **Port `3000` stays closed.**
- **Monitoring:** Detailed CloudWatch monitoring **Disabled** (free 5-min basic EC2 metrics used).
- **Verified Specs:** `1.9Gi` RAM (`free -h` → swap skipped), `6.7G` disk (`4.2G` free via `df -h`).

---

## 4. EC2 User Data Script (Nginx + CloudWatch Agent)

Pasted under **Launch instance → Advanced details → User data** with `pulse-ec2-role` attached *(change `ENV_NAME` to `dev`, `qa`, or `prod`)*:

```bash
#!/bin/bash
set -euo pipefail

ENV_NAME="prod"
export DEBIAN_FRONTEND=noninteractive

# 1. Install and start Nginx (keeps default welcome page)
apt-get update -y
apt-get install -y nginx curl
systemctl enable --now nginx

# 2. Create empty app log files
mkdir -p /var/log/pulse
touch /var/log/pulse/app.log /var/log/pulse/error.log
chmod 644 /var/log/pulse/app.log /var/log/pulse/error.log

# 3. Install CloudWatch Agent
curl -fsSL -o /tmp/amazon-cloudwatch-agent.deb \
  https://amazoncloudwatch-agent.s3.amazonaws.com/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb
dpkg -i -E /tmp/amazon-cloudwatch-agent.deb
rm -f /tmp/amazon-cloudwatch-agent.deb

# 4. Configure log collection (14-day retention)
cat > /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json << EOF
{
  "logs": {
    "logs_collected": {
      "files": {
        "collect_list": [
          { "file_path": "/var/log/nginx/access.log", "log_group_name": "/devops/${ENV_NAME}/nginx-access", "log_stream_name": "{instance_id}", "retention_in_days": 14 },
          { "file_path": "/var/log/nginx/error.log",  "log_group_name": "/devops/${ENV_NAME}/nginx-error",  "log_stream_name": "{instance_id}", "retention_in_days": 14 },
          { "file_path": "/var/log/pulse/app.log",    "log_group_name": "/devops/${ENV_NAME}/application",  "log_stream_name": "{instance_id}-app", "retention_in_days": 14 },
          { "file_path": "/var/log/pulse/error.log",  "log_group_name": "/devops/${ENV_NAME}/application",  "log_stream_name": "{instance_id}-error", "retention_in_days": 14 }
        ]
      }
    }
  }
}
EOF

# 5. Start and enable CloudWatch Agent
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config -m ec2 -s \
  -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json
```

---

## 5. Key EC2 Commands & Why They Were Run

### A. Initial Verification
| Command | Purpose |
|---|---|
| `sudo systemctl status nginx --no-pager` | Verify Nginx is `active (running)` and `enabled` |
| `curl -I http://127.0.0.1` | Verify Nginx responds `200 OK` locally |
| `sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status` | Verify CloudWatch Agent is `running` and `configured` |
| `sudo tail -n 35 /var/log/cloud-init-output.log` | Check User Data execution log |
| `df -h` / `free -h` | Check disk (`4.2G` free) and RAM (`1.9Gi` — skipped swap) |

### B. Node.js 22 LTS & GitHub `self-hosted` Runner Service
| Command | Purpose |
|---|---|
| `curl -fsSL https://deb.nodesource.com/setup_22.x \| sudo -E bash - && sudo apt-get install -y nodejs` | Install Node.js 22 LTS (required for Vite 8) |
| `node -v` / `which node` | Confirm version and exact path (`/usr/bin/node`) |
| `sudo ./svc.sh install` | Auto-creates runner `systemd` unit (`actions.runner.*.service`, runs as `ubuntu`, enabled on boot) |
| `sudo ./svc.sh start` | Runs GitHub runner in background (persists after SSH closes, unlike `./run.sh`) |
| `sudo ./svc.sh status` | Confirm `active (running)` and `Listening for Jobs` |

*(The GitHub runner service is separate from `pulse.service`: the runner executes `prod.yml`; `pulse.service` runs your Express app.)*

### C. App Directories & Runtime Env (`/etc/pulse/pulse.env`)
```bash
sudo mkdir -p /var/www/pulse/releases /etc/pulse /var/log/pulse
sudo chown -R ubuntu:ubuntu /var/www/pulse /var/log/pulse
sudo touch /var/log/pulse/app.log /var/log/pulse/error.log
sudo chmod 644 /var/log/pulse/app.log /var/log/pulse/error.log
sudo nano /etc/pulse/pulse.env   # APP_ENV=PROD and PORT=3000
```
- **Why:** `releases/` enables rollback; `ubuntu` ownership avoids root deploys; `644` lets CloudWatch Agent read logs; `pulse.env` keeps config outside code.

### D. Application Service (`/etc/systemd/system/pulse.service`)
```ini
[Unit]
Description=Pulse Environment Dashboard (PROD)
After=network.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/var/www/pulse/current
EnvironmentFile=/etc/pulse/pulse.env
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=5
StandardOutput=append:/var/log/pulse/app.log
StandardError=append:/var/log/pulse/error.log

[Install]
WantedBy=multi-user.target
```
```bash
sudo systemctl daemon-reload   # reload systemd unit files
sudo systemctl enable pulse    # auto-start Express on EC2 reboot
sudo systemctl is-enabled pulse
```

### E. Nginx Reverse Proxy (`/etc/nginx/sites-available/pulse`)
```nginx
server {
    listen 80 default_server;
    server_name _;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
```bash
sudo rm -f /etc/nginx/sites-enabled/default                                    # remove default site
sudo ls -l /etc/nginx/sites-enabled/                                           # confirm empty
sudo ln -sf /etc/nginx/sites-available/pulse /etc/nginx/sites-enabled/pulse    # enable pulse site
sudo nginx -t                                                                  # validate syntax
sudo systemctl reload nginx                                                    # zero-downtime reload
curl -i http://127.0.0.1/health                                                # verify proxy → Express
```
- **`server_name _;`:** Catch-all for EC2 public IP (doesn't break if IP changes; `0.0.0.0/0` is only for Security Groups).
- **Logs:** Inherits `/var/log/nginx/access.log` and `error.log` automatically for CloudWatch Agent.

### F. Least-Privilege `sudoers` Rule
```bash
echo 'ubuntu ALL=(root) NOPASSWD: /usr/bin/systemctl restart pulse' | sudo tee /etc/sudoers.d/pulse-runner > /dev/null
sudo chmod 440 /etc/sudoers.d/pulse-runner
sudo visudo -cf /etc/sudoers.d/pulse-runner   # expected: parsed OK
```
- **Why:** Allows the `ubuntu` runner to restart **only** `pulse.service` without a password (never grant `NOPASSWD: ALL`).

---

## 6. Rollback Procedure

```bash
ls -lt /var/www/pulse/releases                                   # list releases (r1, r2, ...)
readlink -f /var/www/pulse/current                               # check active release
ln -sfn /var/www/pulse/releases/r1 /var/www/pulse/current        # switch to previous release
sudo /usr/bin/systemctl restart pulse
curl -i http://127.0.0.1/health
```

---

## 7. CloudWatch Logs, Alarms & SNS Alerts

- **Verified Log Groups (`i-002b0b7a9d26fc643`, 14-day retention):**
  - `/devops/prod/nginx-access` (`i-002b0b7a9d26fc643`)
  - `/devops/prod/nginx-error` (`i-002b0b7a9d26fc643`)
  - `/devops/prod/application` (`i-002b0b7a9d26fc643-app`, `i-002b0b7a9d26fc643-error`)
- **SNS Topic:** `pulse-prod-alerts` (Standard) with Email subscription **confirmed** in Gmail.
- **Alarms → `pulse-prod-alerts`:**
  - `pulse-prod-app-errors`: Metric filter `ERROR` on `/devops/prod/application` (`PulseApp/PROD` / `PulseAppErrors >= 1`, `5 min`).
  - `pulse-prod-high-cpu`: Native EC2 `CPUUtilization > 80` (`5 min`).
  - `pulse-prod-status-check`: Native EC2 `StatusCheckFailed >= 1` (`5 min`).
- **Alert Test (~2–7 min delivery):**
  ```bash
  echo "ERROR: CloudWatch SNS alert test" >> /var/log/pulse/error.log
  ```

---

## 8. Key Issues Encountered & Fixes

| Issue | Root Cause | Fix |
|---|---|---|
| `git push origin dev` rejected (`without workflow scope`) | PAT lacked `workflow` permission | Enabled `workflow` scope on PAT and re-pushed |
| Nginx page unreachable in browser (`curl 127.0.0.1` worked) | Security Group missing port `80` or browser forced `https://` | Allowed TCP `80` (`0.0.0.0/0`) and used explicit `http://` |
| **1st `PROD CI/CD Pipeline` failed at `Health check` (`curl 22: 404`)** | `/etc/nginx/sites-enabled/` was `total 0` (missing `pulse` symlink), while Express on `:3000` was already healthy (`200 OK`) | Ran `sudo ln -sf /etc/nginx/sites-available/pulse /etc/nginx/sites-enabled/pulse`, `sudo nginx -t`, `sudo systemctl reload nginx`; 2nd run passed green with zero code/YAML changes |
| `CWAgent` `Retried 0 time` warning & missing `.json` file | Normal on first stream creation and after `fetch-config` compiles config into `.d/` / `.toml` | Verified `status: running` and all 4 log streams piping cleanly |

---

## 9. Status

- ✅ `dev.yml` & `qa.yml` (`ubuntu-latest`) green; `prod.yml` (`self-hosted` + manual approval) green
- ✅ Live Pulse `PROD` dashboard at `http://<PROD-PUBLIC-IP>` and `/health` returning `200 OK`
- ✅ CloudWatch Agent verified active and piping all 4 log files
- ⏳ **Optional next:** Confirm SNS Gmail alert receipt, add Memory/Disk metrics to CloudWatch Agent, test rollback (`r1` ↔ `r2`), deploy `dev`/`qa` EC2s, enable HTTPS with a domain + Certbot.
