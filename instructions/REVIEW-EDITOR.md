# Review Editor

A local editor that opens **as soon as the first draft and its footage are ready**, before proposed cuts and the first full rendered preview. Keep it open while the assistant works: completed changes appear in the preview and timeline without reloading the page. You can also fix captions, scenes, cuts, sounds and camera by hand, and change this video's font, caption grouping and shape, and digits; Export runs the same delivery pipeline.

## Open it

```bash
node scripts/review-editor.mjs Projects/<slug>/edit.json
```

It prints one URL with a per-run token (`http://127.0.0.1:4177/?token=...`). Open it in the browser pane. `--port n` picks another port (the default falls back to a free one), `--open` also opens the default browser. Ctrl-C stops it; nothing is written until you press Save or Export.

## Follow the assistant's work

Automatic following is on when the editor opens. The banner shows the most recent completed change (cuts, captions, scenes, motion, sound or style). Use **وقف المتابعة** to pause and **كمّل المتابعة** to resume. The assistant keeps this server running, updates the same project in small approved batches, and never invents activity or progress to make the session look busy.

A focused input, unsaved manual changes or an unanswered draft holds incoming changes. They stay visible until you finish them. The sentence box of the scene library is the one field that does not: typing there changes nothing in the video. A stale Save cannot replace a newer assistant edit. **اعرض التحديث الجديد** lets you choose the new version; if you have local edits, it first preserves a browser draft and asks for confirmation. The draft can be restored or dismissed, including after a reload. If draft storage fails, your current edits remain on screen.

Caption and scene changes show immediately after a complete snapshot is saved. After a cut changes, the assistant runs `node scripts/editor.mjs prepare Projects/<slug>/edit.json`; the previous cut remains clearly labelled until the new footage is ready, then the preview catches up automatically. A disconnected server or invalid partial write leaves the last playable version on screen. The editor follows actual saved changes, not every keystroke in the assistant's terminal.

Works on projects that go through the reusable editor (`Projects/<slug>/edit.json`, rendered by `PreparedEdit`). Hand-built compositions with their own React code have no manifest and cannot be edited here.

## What you can change

| Panel | You can |
|---|---|
| **ملخص** | See project, style, duration, counts and the list of problems |
| **مكتبة المشاهد** | Write one sentence and watch it move inside every ready scene of the project's style, drawn by the same code as the final video. Each line under the sentence is a point; `label: detail` splits at the colon. A click replaces the scene that is selected or under the playhead, at the same place and length, or fills the gap the playhead is in. Each click is one undo step, and **أعد المشهد السابق** brings the old scene back exactly. Shapes that cannot take these words wait in one folded line that says what they need: a number, two points, a shorter sentence, more seconds. A shape that still lacks a line, such as the source of a number, says «ينقصه سطر», and the final export refuses the video until that line is written. Neighbouring scenes, captions, cuts and sounds stay; a transition leaves only when the new shape cannot take it, and the tab says so |
| **الكابشن** | Search phrases, edit the text of a word, move a word's start/end by frames or ms, split, merge, delete, colour/weight/pulse/stretch emphasis, shift all captions, mark the captions reviewed or draft. `stretch` uses joined Arabic kashida, moves the neighbouring words aside as it grows (the line never rewraps) and is disabled with `pop` in static-caption styles. Clicking a phrase jumps the preview to it |
| **المشاهد** | Change a scene's timing and layout/motion, and edit its own text fields (a form generated from the scene's schema: length limits are enforced as you type; a value the schema rejects is never applied). **بدّل شكل المشهد** opens that scene in **مكتبة المشاهد**. **مشهد جديد** adds a ready template at the playhead: its text fields say what to write («اكتب العنوان») and its number fields show the sample figure 987654. Replace both with the real words and figures; delivery refuses a video that still shows the sample figure or a template's placeholder words, and a comment-and-follow scene whose prompt never shows the comment keyword (write `{keyword}` where it should appear). **B-roll**: when the project has clips registered with `scripts/clips.mjs add`, the panel adds a full-screen B-roll scene at the playhead, and every clip object in a scene form offers a list of those clips instead of file fields |
| **القص** | Trim or split a cut and delete a segment. Later scenes, sounds, camera keys and transitions move by the same number of frames (captions stay on their source moment); anything that would fall inside a removed range is listed before you confirm |
| **المؤثرات** | Add, move and delete sound effects (recipe and gain), camera keys and transitions at the playhead |
| **المظهر** | Change this video's font, caption word grouping, caption shape, caption skin and digits (`1 2 3`, `١ ٢ ٣`, or «كما هو» to leave every number as written). A skin overrides the basic shape; resetting it removes the override. The same tab sets a whole-video look: none, riso (two inks, which can be changed) or blueprint; captions stay above it, and a caption with no backing of its own, a skin included, gets a plain chip in the look's colours. These choices apply to this video only, never change the saved preferences, show in the preview at once and can be undone. The style itself is shown here but changed by asking the assistant |

The timeline along the bottom has lanes for cuts, scenes, captions, sounds, camera and transitions; click to seek, drag scene blocks and markers, wheel to zoom. Toolbar: undo / redo, History, Notes (problems), Guides (Instagram safe zones), Save, Export.

### The scene library

- The creator chooses there. Do not pick a shape for them; when they describe a scene in chat, author it in the edit as usual.
- Six styles have a full set of their own: `section-deck`, `kinetic-paper`, `liquid-glass`, `calligraphic-receipts`, `paper-collage` and `magazine-interview`. In `grid-glide`, `documentary` and `layered-speaker` most shapes are the general ones, behind **أشكال عامة**.
- A scene that is the whole video (`one-shot`, `cartoon`) cannot be replaced there. A scene written for this project can, and going back to it is exact.
- Sound effects keep their places. When a replaced scene had some inside it, the tab says «راجع المؤثرات داخله»: check that they still meet the new motion.
- Ending cards appear only where the creator profile asks for an ending, and use its keyword and account.

## Save, History, backups

- **Save** validates the whole manifest with the same schema the pipeline uses, then writes atomically. A manifest you did not change is saved byte-for-byte identical (no noisy diffs).
- Every save that changes the file first copies the previous version to `Projects/<slug>/edit-history/<time>~<label>.json` (newest 30 kept). **History** lists them; restoring one is an undoable edit.
- Unsaved edits survive a reload as a local draft, and the tab warns before closing with unsaved changes.

## Export

Press **تصدير** and choose:

- **معاينة سريعة**: `scripts/editor.mjs render` on the saved manifest, proxy quality, no delivery gates. For checking.
- **تصدير نهائي**: `scripts/editor.mjs render --deliver --motion-plan <Projects/<slug>/motion-plan.json> --png --crf n`. Every existing gate still runs (safe zone, Instagram encode contract, head keep-out, plates, motion); `FAIL` and `NEEDS-REVIEW` are shown as the pipeline printed them.

Before either, the editor checks disk and RAM (`scripts/lib/disk-report.mjs` `renderBudget`) and refuses to start a render that would not fit. One export runs at a time; Cancel stops only the process the editor started. Outputs go to `Projects/<slug>/renders/`.

## Safety of the local server

Binds to 127.0.0.1 only; every request needs the run's token; requests with a foreign Host or Origin are refused (DNS rebinding / other tabs); it serves only its own app and `engine/public` (GET); it writes only inside `Projects/<slug>/`.

## Limits

- The preview plays the planned sound effects at their places and levels; the chip «مؤثرات المعاينة» turns them off and the mute button silences them. At most nine sounds play at the same moment (the chip counts the rest). The export mixes every sound again from the plan, so a crowded moment can end slightly quieter there.
- The first playback after opening the page shows the video about 0.44 s ahead of the captions and graphics (the Player buffers at first play); pause, scrub and frame-step are exact, and later plays are within a few frames. Judge caption timing on a paused frame.
- Drafts are kept per port in the browser: use the default port (4177) if you want a reload to bring unsaved edits back.
- A split inside continuous speech adds a tiny (12 ms) audio fade at the joint when the plate is re-prepared.
- Preview uses the proxy of the prepared plate; export uses the full-quality plate.
- Changing which source video is used, or re-running transcription, is not done here (ask the assistant, then reopen).
- Only one person/tab should edit a file at a time.
