# Pocket Proof

A private, single-owner Google Apps Script for an evergreen visual puzzle channel. The repository stores source. Google supplies the clock and JavaScript runtime. There is no recurring dependency on a laptop, GitHub Actions, a video model, paid images, a music catalog or a separate database.

**Handoff status** — locally tested with Node and six actual videos. Google hosting, authorization and YouTube processing are unverified. Public posting is off. The previous quote workflows and Trace Lab are separate experiments. Do not enable them for this channel.

## One-time activation

1. Sign in to the Google account that owns the intended puzzle channel. Open [a new Apps Script project](https://script.google.com/home/projects/create). Keep the project private and use its default cloud project. A separate puzzle channel avoids mixing coding and motivation subscribers.
2. Open Project Settings and show the appsscript.json manifest. Replace it with [appsscript.json](appsscript.json). Copy [Code.gs](Code.gs) into the editor, replacing the sample function. Save. No web deployment, Google Drive access, billing account, token file or manually stored password is needed. A managed Google account can restrict services.
3. Run **identify** and grant access. Check the exact channel name and ID in the execution log. Paste that full UC-prefixed ID into CHANNEL_ID. A mismatch blocks all transfers. Run **benchmark** once to test the actual host. It renders a movie without uploading. Confirm the render finishes comfortably below the six-minute execution ceiling.
4. Review the six formats and metadata in the generator. Set DISTRIBUTION to **public** to authorize the ongoing public series, **unlisted** for link-only visibility, or **private** for a private series. The default **off** makes installation refuse to start. The videos target general audiences, use Education, English and not-made-for-kids metadata, and do not request subscriber notifications. Edit the metadata in puzzle() and initiate() before opting in if those settings are wrong. Ensure that you have rights to the content and accept [YouTube’s terms](https://www.youtube.com/t/terms) and [community guidelines](https://www.youtube.com/howyoutubeworks/policies/community-guidelines/).
5. Save and run **install** once. This authorizes a real private test immediately and subsequent automated uploads in your selected mode. The first clip stays private. The series starts only after the API confirms that test is processed, private and under the expected account. The next eligible Wednesday or Sunday is the first distribution slot. No manual approval between episodes. The service checks processing and privacy. It cannot assess a viewer’s experience or guarantee Shorts classification.

Only install one copy for the channel. Running install again in the same project replaces its clock and preserves the history. Do not clear script properties, switch owners or duplicate the project once live. A new copy has no knowledge of prior uploads.

**Stop** by running stop(). It disables the clock without deleting videos or upload history. Set DISTRIBUTION to off as an additional switch. Run status() to see the next number, pending state and verified and quarantined counts. Revoke Google access in [account permissions](https://myaccount.google.com/permissions) if retiring it and delete the private project when no longer needed. Never share project editor access, the upload session, or authorization.

## What runs

- An hourly trigger ignores all but Wednesday and Sunday, 19:00–23:59 India time, except for pending work and the initial trial. It runs at most one new episode on an eligible date. Google chooses the minute. There is no backlog flood or requirement to run a keep-alive job.
- The generator cycles across six types. Each question is unique within its recorded history, subject to retaining storage. Grid keys collapse rotations and mirror images. Algebra keys ignore row order and relabeled shapes. Two algorithms must agree. Each candidate includes a worked solution and generated metadata.
- The renderer draws all graphics in memory. It uses an original bitmap alphabet, synthesizes a small score, and encodes 720 × 1280, 20-second motion JPEG with mono PCM into AVI. Four frames per second suit the stepped graphics. There are no API calls for rendering. MP4s in the preview pack are viewing copies. The deployed application sends the AVI directly.
- A script lock serializes executions. Script properties retain compact puzzle keys, counters and the single current transfer. The sender saves a resumable YouTube session before any media transfer, queries the acknowledged offset on retry and persists the video ID before verification. No long-lived OAuth token is stored by this code. The private trial consumes episode 1.
- The clock retries network interruptions and delayed processing without resending a confirmed upload. Expired sessions or processing still unresolved at 48 hours are counted separately, leaving the ambiguous puzzle out of circulation. Permanent channel or visibility mismatches and explicit rejections block subsequent distribution. Quota errors defer work. Check the Google failure email if an authorization or platform error persists. A scheduled script cannot repair revoked consent, platform changes or account restrictions by itself.

## Why two per week

The constraint is sustainable operation without an editor or ongoing generation bill. Historical questions about numbers, paths and shapes remain solvable with no news feeds or changing facts. The independent answer checks make them preferable to unreviewed advice. Each format returns once every three weeks. The pace limits repetition and preserves room between issues. Neither the pace nor the audience response has been validated on a live channel. Similar layouts may still be considered repetitive. There is no monetization guarantee.

| Format | Main solution | Cross-check |
|---|---|---|
| Count solid squares | Inspect each possible square | Largest square ending at every cell |
| Right/down routes | Sum incoming path counts | Enumerate every path |
| Largest island | Traverse connected land | Union and count neighboring cells |
| Shape equations | Eliminate one variable | Search the permitted integer pairs and verify a unique solution |
| Maze distance | Breadth-first search | Relax edges from the finish |
| Fence length | Count exposed sides | Four sides per tile minus two per shared edge |

## What was tested

Run Node 22 or newer from this folder. No npm install is required. These commands are for maintenance and do not run on a schedule.

```bash
node preview.cjs 1 2 3 4 5 6
node check.cjs --media
```

The local test evaluated 10,440 distinct problems, 1,740 in each family. It simulated 17,520 hourly ticks in a two-year window, including one initial private trial and 208 scheduled posts. Six AVI samples were transferred to local HTTP fixtures in 30 chunks with byte-for-byte comparisons. Other cases cover a lost acknowledgment, a partial upload, wrong destination or channel, rejected video, conflicting privacy, delayed processing, expired sessions, disabled state and failed storage. These checks simulate Google’s interfaces. They do not certify actual hosting, quotas, upload acceptance, distribution, retention or revenue.

## Cost boundaries

The design uses the [consumer Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas) and [ordinary YouTube API allocation](https://developers.google.com/youtube/v3/getting-started#quota). It has no paid provider, usage-based fallback, AI API key or recurring hosting purchase. Video data is discarded after transfer. The ledger grows by about 17 characters per unique puzzle besides fixed state and bucket overhead. Free limits are shared with other uses of the account and can change. There is a finite 500 KB script property budget. On this two-post weekly schedule, the local 10,440-puzzle simulation used under 180 KB for the key strings. It did not render that many videos or simulate a century of platform operation.

Relevant documentation covers [clock triggers](https://developers.google.com/apps-script/guides/triggers/installable), [advanced services](https://developers.google.com/apps-script/guides/services/advanced), [accepted containers](https://support.google.com/youtube/troubleshooter/2888402), [resumable upload](https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol) and [channel monetization](https://support.google.com/youtube/answer/1311392?hl=en).
