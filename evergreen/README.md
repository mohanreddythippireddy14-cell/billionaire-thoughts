# Pocket Proof · daily puzzle publisher

The automation runs in your **private Google Apps Script project**. This folder is the source release. The repository has no access to your YouTube account. No GitHub Actions, laptop, external media, paid hosting, API key, or AI subscription is required after activation.

## One-time setup

1. Sign in with the Google account that owns the intended puzzle channel. Open [a blank Apps Script project](https://script.google.com/home/projects/create), name it Pocket Proof and keep it private. Use the default Cloud project.
2. Under Project Settings, enable **Show appsscript.json manifest file in editor**. Return to Editor. Copy [appsscript.json](appsscript.json) over the manifest and [Code.gs](Code.gs) over the sample code. Save. No variables need editing. Do not deploy a web app. The manifest adds the YouTube Data service and requests upload, read-only YouTube, external requests and trigger permissions. With a custom Cloud project, also enable YouTube Data API v3 there.
3. Select **authorizeChannel** in the top function menu and press **Run**. Review permissions, choose the intended channel and grant access if you agree. Confirm the exact name and channel ID in Execution log. This step uploads nothing. If the channel is wrong, do not start. Switch to the right account or Brand Account and repeat. A managed account may need administrator approval. Never paste an OAuth token or password into chat or GitHub.
4. Optional host test: run **benchmark**. It encodes one video without uploading. A render must fit comfortably inside the six-minute host limit. If it fails, do not start scheduling until resolved.
5. **Public launch**: run **startPublic** once. This command creates one five-minute clock, immediately attempts one real private trial, and authorizes automatic public distribution of subsequent episodes. The trial stays private. No further confirmation is requested after the service verifies the processed trial and its ownership and visibility. Other choices are **startUnlisted** or **startPrivate** for the entire series. All three modes use real YouTube uploads. Choose one only.
6. Run **status** to see trial, pending, verified, quota and pause state. In Studio, verify the first upload is private and displays correctly. **stop** turns off the clock and retains the current attempt, videos and history. To disconnect completely, stop, revoke the project through [Google account permissions](https://myaccount.google.com/permissions) and remove your project when no longer needed. Reinstalling in the same project preserves state. Never install two copies for one channel.

Review the content and the title and description construction in puzzle() before activation. Edit TITLE_PREFIX, DESCRIPTION_PREFIX or the generator if needed. The intended audience is general, the category is Education, language is English, the kids flag is false, and subscriber notifications are off. Correct any mismatch first. Only upload material you are entitled to publish. Running a start function confirms authorization for this schedule and its content under [YouTube’s terms](https://www.youtube.com/t/terms) and [community guidelines](https://www.youtube.com/howyoutubeworks/policies/community-guidelines/).

## How the schedule works

- The clock checks every five minutes, seven days a week. It spreads new episodes across the day with a default target of 100 per 24 hours, around one every 14 to 15 minutes at full speed. Each invocation starts at most one new video. The initial private trial counts. Google can delay triggers.
- The [default videos.insert allowance](https://developers.google.com/youtube/data/determine_quota_cost?hl=en) is 100 requests per Pacific day per project. It includes failed initiations. API quota exhaustion pauses until Pacific midnight. A separate rolling 24-hour cap prevents a double batch across midnight.
- [YouTube’s channel limit](https://support.google.com/youtube/answer/10383400?hl=en) varies by channel and is shared with manual uploads. On uploadLimitExceeded the script pauses 24 hours and lowers its target to the number of accepted transfers it observed over the previous 24 hours, with a minimum of one. After a week of recovery it allows the target to rise by one per week toward the default. YouTube remains authoritative. No account or project rotation occurs.
- Runtime is estimated using hourly buckets, with an 85-minute threshold for the [consumer quota](https://developers.google.com/apps-script/guides/services/quotas) of 90 minutes of triggered execution per day. The estimate cannot see usage by other scripts, platform overhead or changes to quotas. Real throughput can be substantially lower. There is no paid fallback.
- High-volume posting has real tradeoffs. YouTube [prohibits automated mass-production of substantially similar content](https://support.google.com/youtube/answer/2801973?hl=en) and can [deny monetization](https://support.google.com/youtube/answer/1311392?hl=en). Technical upload capacity does not establish that a posting cadence is appropriate. API_ALLOWANCE can be reduced manually before activation. Watch the actual content and channel feedback. Stop if content becomes repetitive.
- The six problem families repeat in rotation. A second algorithm checks the answer. A rolling memory rejects matching signatures and boards too close to the latest 18 within a format. It recognizes rotations, reflections and equivalent shape equations. The signature store has 256 buckets of 80 entries, so this is recent-history protection, not lifetime uniqueness. All state stays in the private project.
- Graphics, lettering, music and a motion-JPEG/PCM AVI encoder are included. The 20-second files are generated in memory at 720 by 1280 and sent directly to YouTube. There is no media storage bill.
- Each upload session is saved before transferring media. Retries resume at the acknowledged byte range or check the existing video ID. An expired session or a video still unprocessed after 48 hours is quarantined. Owner mismatches, rejected uploads and unexpected visibility prevent new distribution. Network interruptions use backoff. Authorization failures may require a new Google consent. Never share project editor access or contents of script properties.

| Format | Main solution | Cross-check |
|---|---|---|
| Count solid squares | Inspect each possible square | Largest square ending at every cell |
| Right/down routes | Sum incoming path counts | Enumerate every path |
| Largest island | Traverse connected land | Union and count neighboring cells |
| Shape equations | Eliminate one variable | Search the permitted integer pairs and verify a unique solution |
| Maze distance | Breadth-first search | Relax edges from the finish |
| Fence length | Count exposed sides | Four sides per tile minus two per shared edge |

## Tests and limits

Run these optional local checks with Node 22 or newer in this folder. No package install is needed.

```bash
node preview.cjs 1 2 3 4 5 6
node check.cjs --media
```

The simulation tested 10,440 puzzle definitions and four 100-upload days with no lower channel or runtime constraint. A simulated channel limit after five videos caused a 24-hour pause and a reduced target. The test suite covers daylight saving, canceled and duplicated triggers, processing delays, interrupted transfers and mismatched accounts. Six encoded sample files were sent to simulated HTTP endpoints. No live Google authorization, hosted execution or YouTube acceptance is implied by these results.

[Clock trigger documentation](https://developers.google.com/apps-script/guides/triggers/installable) · [Apps Script services](https://developers.google.com/apps-script/guides/services/advanced) · [YouTube resumable uploads](https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol)
