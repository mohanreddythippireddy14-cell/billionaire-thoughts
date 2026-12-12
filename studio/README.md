# Trace Lab · Python in 20 seconds

This is a separate YouTube Shorts pilot for engineering students and early-career developers. It has no dependency on the quote pipelines, music folder, stock media, model keys or laptop uptime after setup. Keep the legacy jobs disabled.

**Status at handoff.** Local renders and simulated API calls only. No real channel has been connected, no new live workflow has run and no publication has been requested. See [the experiment](PLAN.md) before selecting a channel.

## Run a preview

Use Python 3.12, FFmpeg with libx264, ffprobe and DejaVu Sans plus DejaVu Sans Mono. On Ubuntu or WSL, install the system packages and run from the repository root.

```bash
sudo apt-get update
sudo apt-get install -y ffmpeg fonts-dejavu-core
python -m pip install -r studio/requirements.txt
python -m unittest -v studio.test_studio
python -m studio preview --episode 1
```

The MP4 and metadata land in out/. Use episode 0 for a separate technical trial. To rehearse the entire series with HTTP fixtures and no external network, run the following.

```bash
for episode in $(seq 0 18); do python -m studio preview --episode "$episode" || exit 1; done
python -m studio.rehearse
```

The rehearsal verifies the real files, simulates a lost response, repeats each date, checks encrypted state after each run and writes out/rehearsal.json. Its public and private labels describe **test fixtures only**. Simulation measurements cannot establish audience demand.

## Go live only after review

1. Choose a programming channel. A fresh channel is preferable to surprising an existing motivational audience. Nothing here changes branding, removes videos or posts to other networks. Review every lesson, the title and the description in [lessons.py](lessons.py). The intended audience is adult learners. Metadata uses Education, English, and not made for kids. Correct it first if your actual audience differs.
2. Place this branch on main when ready. Ensure the workflow is at `.github/workflows/trace-lab.yml`. Allow Actions to write repository contents for the encrypted ledger. Keep TRACE_MODE unset. Under Actions → Trace Lab, run **preview** to test the hosted renderer. The preview artifact is accessible to repository readers. Do not include confidential content.
3. Enable YouTube Data API v3 and YouTube Analytics API in your Google Cloud project. Create a Desktop OAuth client. Keep its downloaded client_secret.json only on your own machine at the checkout root. Use [Google's OAuth guidance](https://developers.google.com/identity/protocols/oauth2#expiration) when configuring consent. External Testing mode can expire these refresh tokens in seven days.
4. From a trusted workstation with Python 3.12 and GitHub CLI authenticated to the correct repository, run the commands below. Replace UC_CHANNEL_ID with the full channel ID from YouTube advanced settings. Sign in to the intended channel. The helper verifies the ID, sets TRACE_OAUTH and TRACE_KEY as Actions secrets and TRACE_CHANNEL as a variable. It leaves TRACE_MODE alone. Back up the generated key securely. No credentials belong in chat, source control or logs.

```bash
python -m pip install -r studio/requirements.txt google-auth-oauthlib
gh auth status
python -m studio.connect mohanreddythippireddy14-cell/billionaire-thoughts UC_CHANNEL_ID
```

5. **Private trial.** In Actions → Trace Lab → Run workflow, choose private. This transfers one real swap example to your authorized YouTube account. Check it in Studio on a phone and verify target, sound, text, visibility and processing. Re-running private checks or skips that same trial. A separate date in India is required for the first pilot post.
6. **Choose distribution.** Only after that review, set the repository variable TRACE_MODE to public for the audience trial, or unlisted for a restricted distribution cohort. Keep it unset to stop scheduled transfers. An unlisted pilot cannot be interpreted as public discovery data or switched midway. No automatic promotion of private videos takes place. Check [YouTube terms](https://www.youtube.com/t/terms), channel permissions, rights and upload settings before enabling either mode. The scheduled job runs on Monday, Wednesday and Friday at 19:13 India time, subject to runner delays. It never backfills missed dates.
7. Enable GitHub Actions failure notifications. On failure, clear TRACE_MODE and inspect the failing step. A skipped or disabled workflow cannot notify from inside that workflow. Check the Actions page weekly. GitHub can [disable schedules after inactivity](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows).

## Operational guarantees and limits

- The upload client refreshes on each run, rejects a mismatched channel and accepts raw OAuth JSON or its Base64 form. It uses only the documented Google endpoints. The existing legacy secrets are never read. API errors fail the job. A green preview or a SKIP is never a publication receipt.
- Only the main-branch job can enter live mode. The schedule is opt-in. Per-channel state is one encrypted file on main. Its version is checked on every write. There are three small commits per completed upload. Treat the ledger as production data. **Never replace it with the seed after starting.** Never merge an older copy over live state. The OAuth credentials are not in the ledger. Repository writers can change the workflow, so restrict write access and review all changes to main.
- Before transferring bytes, the job saves the resumable session. On interruption it queries that session or checks the existing ID. It verifies ownership, processed status and the requested privacy before marking completion. A partial upload resumes only with identical file bytes. Re-encoding across changed FFmpeg builds can differ. An expired session, mismatched hash, rejected upload or unexpected visibility requires manual reconciliation. There is deliberately no blind retry with a new insert.
- For recovery, disable scheduling, preserve the encrypted ledger, and compare the episode title, time and video ID in Studio with the last attempt. The owner can inspect the local up-to-date ledger offline with the command below. Keep the output private. Confirm whether a video exists before repairing a record. On temporary issues, restore access or fix visibility, then use the same mode. If the session is irrecoverable, an owner must reconcile the record before the queue can advance.
- No automatic deletes, arbitrary code from a model, scraped clips, financial claims, paid TTS or public reports of private channel metrics. The first version uses original instrumentals and on-screen explanations without spoken narration.
- The 18-lesson queue stops when exhausted. Clear TRACE_MODE after the last run. Add new reviewed examples with a stable unique function name, an independently specified answer, three accurate diagram beats and a useful takeaway before the TRIAL definition. Validate the new sequence and experiment design before extending it. Python functions are trusted repository code, never run user-submitted snippets.

```bash
python -c "from cryptography.fernet import Fernet; from pathlib import Path; import sys; print(Fernet(Path(sys.argv[1]).read_bytes().strip()).decrypt(Path('studio/ledger.enc').read_bytes().strip()).decode())" /path/to/recovery.key
```

## Modules

| File | Role |
|---|---|
| lessons.py | Executes reviewed examples and checks their expected output |
| film.py | Draws the frames, synthesizes music, encodes and decodes the result for QA |
| engine.py | Selects lessons, compares eligible results, persists checkpoints and stops duplicates |
| youtube.py | Refreshes credentials, checks channel identity, transfers, confirms and reads analytics |
| connect.py | One-time local Google consent and GitHub configuration |
| test_studio.py and rehearse.py | Offline HTTP integration tests and real-file rehearsal |
