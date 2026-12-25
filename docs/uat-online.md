# Online user testing (UAT)

A temporary public address for the laptop, for invited testers with invented data. This is not a public release: the blockers in `evaluation-summary.md` still apply.

## Once

1. `cd frontend`, `npm run build`
2. `cd backend`, `venv\Scripts\python -m pip install -r requirements.txt`
3. `venv\Scripts\python uat.py setup`

Setup makes the database `cardioxplain_uat_db`, a MySQL account that can only read and write rows in that database, and one administrator. The passwords are random and are saved in `backend/.env.uat`. Git ignores that file. Never send it to anyone. Setup refuses to run a second time, so it cannot delete testers' results.

## Each session

1. Check MySQL80, the internet and the DeepSeek credit. Plug in the laptop and turn off sleep.
2. In `backend`: `venv\Scripts\python uat.py`. Leave the window open. For testers beside you, open http://localhost:8080. The next steps are not needed for them.
3. In a second window: `cloudflared tunnel --url http://localhost:8080`. It prints an `https://....trycloudflare.com` address.
4. Send that address privately, only to the testers of this session. It is different each time.
5. After the session press Ctrl+C in the tunnel window. The website is then offline.

## What protects it

| Risk | Protection |
|---|---|
| Real records | Separate database. Its MySQL account cannot open `cardioxplain_db`. |
| Passwords read on the way | HTTPS from the tester to Cloudflare, and an encrypted tunnel to the laptop. Cloudflare can technically read the traffic, so only invented data is allowed. |
| Password guessing | 5 wrong passwords for one account from one address in 15 minutes. |
| DeepSeek credit | 60 AI requests for one account in 15 minutes, and 500 AI calls for everyone in 24 hours. |
| Scripts from other websites | Content-Security-Policy and other security headers on every reply. |
| Other programs on the laptop | The tunnel opens only port 8080. |

Anyone who has the address can make an account, so close the tunnel when nobody is testing.
