# 3D Cricket Bowling Replay

Turn two phone recordings of the same cricket delivery into an interactive 3D replay. Scrub the ball’s flight, see where it pitched, and click any reconstructed point to inspect the matching camera frames.

## Problem statement

Practice footage shows a delivery from one angle at a time. A bowler or coach who wants to compare line and length needs to locate the bounce on the pitch and understand how reliable that measurement is. Two fixed cameras provide different views of the ball, but their recordings can start at different times, the ball can blur, and the bowler can block one view.

Build a browser app that aligns two uploaded clips, reconstructs the ball’s path in pitch coordinates, and generates a pitch map for a practice session. When both views support a point, show the source frames. Mark interpolated segments as estimated, leave larger gaps visible, and let the user correct a ball observation from either camera and rerun the reconstruction.

## What makes this project distinctive

Phone-based cricket tools such as Fulltrack AI and Zoota already offer ball tracking, 3D trajectories, and pitch maps. This project focuses on a replay a coach can inspect and correct. Each measured point links back to the observations used to reconstruct it. An overlay projects the reconstructed point back onto both camera frames so a reviewer can spot a mismatch. Corrections produce a new replay revision with an updated pitch map. [Fulltrack AI](https://www.fulltrack.ai/) · [Zoota](https://zoota.co/how-it-works)

## User workflow

1. Set up two phones on tripods with overlapping views of a practice pitch. Capture a calibration board and measured pitch reference points, then use a visible cue in both recordings to align the clips.
2. Create a session and upload two clips of one delivery. Confirm the cue in both views and mark the ball in several matched frames for the first prototype.
3. Process the delivery and open the result. Two synchronized video panes, an orbitable 3D pitch, and a shared timeline show the same moment.
4. Click the bounce on the pitch map to inspect its source frames. Correct a misplaced observation if needed and compare the updated result.
5. Repeat for six deliveries to compare **line** (lateral position relative to the stumps) and **length** (distance along the pitch from the batting-end stumps to the bounce).

## Stack and architecture

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React, TypeScript, Vite, Three.js | Upload clips, mark the ball, scrub both videos, orbit the 3D pitch, and review the pitch map. |
| API | Django and Django REST Framework | Manage sessions, uploads, processing status, manual observations, and replay revisions. |
| Video processing | FFmpeg and ffprobe | Decode source frames and read their presentation timestamps. Align the clips using those timestamps and the recorded cue. |
| Reconstruction | Python, OpenCV, NumPy | Calibrate the cameras, correct lens distortion, triangulate matching observations, and estimate where the ball pitches. |
| Local prototype | SQLite, local video files, Django management command | Save session metadata and run the first delivery through the pipeline on a laptop. |
| Multi-user deployment | PostgreSQL, object storage, separate job worker | Persist media and replay artifacts, retry failed jobs, and process uploads outside web requests. |

See [the Mermaid architecture source](cricket-replay.mmd) for the upload, processing, and correction flows.

## Implementation milestones

1. **Prove the geometry.** Use two fixed phones and a tennis ball in a practice net. Calibrate each camera and map it to a shared pitch coordinate system. Manually label matched frames around one bounce. Triangulate those observations and draw the path and bounce marker in Three.js.
2. **Make the replay usable.** Add a Django upload flow, a processing status view, synchronized video controls, and a frame-level annotation editor. Preserve the previous replay while a correction is processing. Record failures such as a missing sync cue or too few matched observations and show the user which input needs attention.
3. **Automate tracking.** Start with color and motion cues on a bright practice ball. Check for implausible jumps and large reprojection errors. Preserve short estimated gaps explicitly and leave longer gaps open. Evaluate a trained detector if the baseline struggles with the footage.
4. **Support practice sessions.** Group six or more deliveries, overlay their bounce locations, and compare line and length. Add a separate processing worker, bounded retries for transient failures, and shareable replay links.

## How to validate it

| Test | What to verify |
|---|---|
| Staggered recordings | Both views align on the same visible cue and remain aligned around the bounce. |
| Camera geometry | A known point on the pitch reconstructs at the expected location and reprojects close to its overlay in both views. |
| Bounce accuracy | Compare estimated bounce points with independently annotated landings on a measured practice surface. Report median and worst-case error for the test set. |
| Occlusion | Block one camera’s view briefly. Check that the result labels any interpolated segment and links measured points to both source frames. |
| Manual correction | Fix an observation and verify the new replay revision updates the trajectory and bounce marker while the prior revision remains available. |

For the first benchmark, report the number of deliveries, filming conditions, bounce-location error, the share of frames reconstructed from both views, and processing time per delivery. Use separate deliveries to evaluate any detector you tune or train.

## Portfolio demo

Show two original phone recordings next to a rotatable 3D replay. Freeze the ball at the bounce, click the marker to open both source frames, and correct one detection live. Finish with a six-ball pitch map and measured bounce error.

**LinkedIn opener** — “I filmed an over with two phones and turned it into a 3D bowling replay. Every measured point links back to the frames used to reconstruct it.”

**Résumé bullet template** — “Built a full-stack cricket replay app with Django, OpenCV, and Three.js that reconstructed ball trajectories from synchronized phone footage. Measured [X] cm median bounce-location error across [N] test deliveries.”
