import "./library.css";
import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { staticFile } from "remotion";
import { GROUPS, type Card, type Group } from "../library/cards.ts";
import { linesOf, numbersIn, parseContent, rangeOf, tapWord, trimWord, unclearIn, wordsOf } from "../library/content.ts";
import type { Director, Drawn } from "../library/director.ts";
import { viewOf } from "../library/hands.ts";
import { whyNot } from "../library/place.ts";
import type { Session, SessionState } from "../library/session.ts";
import { spotOf, stepTarget } from "../library/target.ts";
import { playOf, type Play } from "../library/tour.ts";
import { SECTIONS, mostlyShort, unlockLine, type Entry, type Section } from "../library/wall.ts";
import { registerPanel, type PanelProps } from "../panels.ts";
import { useEditor, useEditorStore, type EditorStore } from "../store.ts";
import type { ProjectResponse } from "../types.ts";
import { Picture } from "./_library-picture";
import { openLibrary, type Library } from "./_library-session";
import { useNotice } from "./kit";
import { LIBRARY_TEXT as T, amountLabel, clickLine, countText, leftLine, noShapes, targetLine } from "./library-text.ts";

/** What a card tells the tab. One object for the life of the tab, so no card is rendered again for it. */
type CardCalls = { watch: (key: string, box: Element) => () => void; point: Library["hands"]["point"]; ended: Director["ended"]; failed: Director["failed"]; use: (card: Card) => void };

/** Tells the director which cards are on screen or just outside it. */
function createWatch(director: Director): CardCalls["watch"] {
  const keys = new Map<Element, string>(), seen = new Set<string>();
  let observer: IntersectionObserver | null = null;
  return (key, box) => {
    observer ??= new IntersectionObserver((changes) => {
      for (const { target, isIntersecting } of changes) { const name = keys.get(target); if (name !== undefined) { if (isIntersecting) seen.add(name); else seen.delete(name); } }
      director.see(new Set(seen));
    }, { root: box.closest(".rv-panel-body"), rootMargin: "160px 0px" });
    keys.set(box, key); observer.observe(box);
    return () => { observer!.unobserve(box); keys.delete(box); if (seen.delete(key)) director.see(new Set(seen)); };
  };
}

const LibraryCard = memo(function LibraryCard({ entry, drawn, play, fps, hidden, calls }: { entry: Entry; drawn: Drawn | null; play: Play; fps: number; hidden: boolean; calls: CardCalls }) {
  const { card, placed, state, current, same } = entry, { key } = card, box = useRef<HTMLButtonElement>(null), usable = placed.ok && !same;
  useEffect(() => calls.watch(key, box.current!), [calls, key]);
  const onEnd = useCallback(() => calls.ended(key), [calls, key]), onFail = useCallback(() => calls.failed(key), [calls, key]);
  return (
    <button ref={box} type="button" className={`lb-card ${state}${current ? " current" : ""}`} data-card={key} hidden={hidden} aria-disabled={!usable}
      onClick={() => calls.use(card)}
      onPointerEnter={() => calls.point(key, "mouse", true)} onPointerLeave={() => calls.point(key, "mouse", false)}
      onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) calls.point(key, "keys", true); }} onBlur={() => calls.point(key, "keys", false)}>
      <span className="lb-frame">
        <span aria-hidden="true">{drawn ? <Picture shot={drawn.shot} look={drawn.look} still={drawn.still} play={play} onEnd={onEnd} onFail={onFail} /> : <span className="lb-picture" />}</span>
        {!placed.ok ? <span className="lb-ask">{whyNot(placed.why, fps)}</span> : usable ? <span className="lb-use" aria-hidden="true">{T.use}</span> : null}
      </span>
      <span className="lb-name">{card.name}{state === "gap" ? <em>{T.missing}</em> : null}{current ? <em className="ok">{T.inVideo}</em> : null}</span>
    </button>
  );
});

/** The sentence, what was understood from it, and a way to correct that. */
const Box: React.FC<{ session: Session; draft: SessionState["draft"]; field: React.RefObject<HTMLTextAreaElement | null> }> = ({ session, draft, field }) => {
  const { text, choice } = draft, content = useMemo(() => parseContent(text, choice), [text, choice]), { headline, keyword } = content, picked = rangeOf(headline, keyword);
  const numbers = useMemo(() => [...new Map(numbersIn(linesOf(text)[0] ?? "").map((n) => [n.raw, n])).values()], [text]), unclear = useMemo(() => unclearIn(text), [text]);
  const choose = (part: typeof choice) => session.write({ choice: { ...choice, ...part } });
  return (
    <>
      <textarea ref={field} className="lb-text" rows={Math.min(4, text.split("\n").length)} dir="auto" value={text} aria-label={T.box} placeholder={T.placeholder} data-follow="free"
        onChange={(event) => session.write({ text: event.target.value })} onBlur={(event) => { event.currentTarget.scrollTop = 0; }}
        onKeyDown={(event) => { if (event.key === "Escape") event.currentTarget.blur(); }} />
      {unclear.map(({ raw, as }) => (
        <p className="lb-unclear" key={raw}>{T.writeClearly} «<bdi>{raw}</bdi>» {T.clearly}{as.map((clear, i) => <React.Fragment key={clear}>{i ? ` ${T.or}` : ""} <button type="button" onClick={() => session.write({ text: text.replace(raw, clear) })}><bdi>{clear}</bdi></button></React.Fragment>)}</p>
      ))}
      {headline ? (
        <div className="lb-understood">
          <span>{T.word}</span>
          <span className="lb-words">{wordsOf(headline).map((word, i) => (trimWord(word)
            ? <button type="button" key={i} aria-pressed={picked !== null && i >= picked.from && i <= picked.to} onClick={() => choose({ keyword: tapWord(headline, keyword, i) })}>{trimWord(word)}</button> : null))}</span>
          {numbers.length ? <span className="lb-fact">{T.number}{numbers.map((n) => { const on = content.number?.raw === n.raw; return <button type="button" key={n.raw} aria-pressed={on} onClick={() => choose({ number: on ? "off" : n.raw })}><bdi>{amountLabel(n)}</bdi></button>; })}</span> : null}
          {content.points.length ? <span className="lb-fact"><b>{countText(content.points.length, "points")}</b></span> : null}
        </div>
      ) : null}
    </>
  );
};

/** One frame of the creator where the cards rest, for the shapes that show him. */
function usePresenter(director: Director, src: string | null, second: number): void {
  const video = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (!src) return;
    const el = document.createElement("video");
    el.muted = true; el.preload = "auto";
    el.onseeked = () => {
      const canvas = document.createElement("canvas"); canvas.width = 540; canvas.height = 960;
      canvas.getContext("2d", { willReadFrequently: true })!.drawImage(el, 0, 0, canvas.width, canvas.height);
      director.still(canvas.toDataURL("image/jpeg", 0.85));
    };
    el.src = staticFile(src); video.current = el;
    return () => { video.current = el.onseeked = null; el.removeAttribute("src"); el.load(); director.still(null); };
  }, [director, src]);
  // A seek asked for before the file is open is remembered by the browser.
  useEffect(() => { if (video.current) video.current.currentTime = second; }, [director, src, second]);
}

const SECTION_NAME: Record<Section, string> = { own: T.own, moves: T.moves, general: T.general };

export const LibraryView: React.FC<Library & { project: ProjectResponse; store: EditorStore }> = ({ project, store, session, director, hands }) => {
  const { target, draft, click } = useSyncExternalStore(session.subscribe, session.getState, session.getState), { wall, tour, general, waiting } = useSyncExternalStore(director.subscribe, director.getState, director.getState);
  const edit = useEditor((snapshot) => snapshot.manifest, store), { fps } = edit.source, { notice, show, clear } = useNotice(), [picked, setGroup] = useState<Group | "all">("all"), field = useRef<HTMLTextAreaElement>(null);
  const calls = useMemo<CardCalls>(() => ({
    watch: createWatch(director), point: hands.point, ended: director.ended, failed: director.failed,
    use: (card) => director.when(card.key, () => { const why = hands.use(card); if (why) show({ kind: "error", text: whyNot(why, store.getSnapshot().manifest.source.fps) }); else clear(); field.current?.blur(); }),
  }), [director, hands, store, show, clear]);
  useEffect(() => { director.project(project); }, [director, project]);

  const spot = target && spotOf(edit, target), group = picked === "ending" && !wall?.ending ? "all" : picked, blank = !draft.text.trim();
  usePresenter(director, edit.contentMode === "graphics" ? null : project.plate?.src ?? null, (viewOf(edit, target, wall?.entries) ?? 0) / fps);
  if (!target || !spot) return <p className="lb-none">{edit.scenes.length ? T.whole : T.full}</p>;

  const line = targetLine(edit, target)!, step = (by: 1 | -1) => { clear(); hands.step(by); };
  const goBack = () => { const left = hands.back(), text = left && leftLine(left); if (text) show({ kind: "note", text }); };
  const entries = wall?.entries ?? [], fits = ({ card }: Entry) => group === "all" || card.group === group;
  const card = (entry: Entry, hidden: boolean) => <LibraryCard key={entry.card.key} entry={entry} drawn={director.shown(entry.card.key)} play={playOf(tour, entry.card.key)} fps={fps} hidden={hidden || !fits(entry)} calls={calls} />;
  const section = (name: Section) => {
    const list = entries.filter((entry) => entry.section === name), asked = list.filter(fits), ready = asked.filter((entry) => entry.state !== "waiting").length, unlock = unlockLine(asked, fps), open = waiting === name;
    if (!list.length) return null;
    // One grid holds the usable cards, the folded line and the cards behind it, so a card that starts or stops waiting keeps its player.
    return (
      <section key={name} className="lb-section" hidden={!asked.length}>
        {name === "general" ? null : <h3>{SECTION_NAME[name]}{ready ? <small>{countText(ready, "ready")}</small> : null}</h3>}
        <div className="lb-grid">
          {list.filter((entry) => entry.state !== "waiting").map((entry) => card(entry, false))}
          {unlock ? <button type="button" key="fold" className="lb-fold" aria-expanded={open} onClick={() => director.waiting(open ? null : name)}><span>{unlock}</span><b>{open ? T.hide : T.show}</b></button> : null}
          {list.filter((entry) => entry.state === "waiting").map((entry) => card(entry, !open))}
        </div>
      </section>
    );
  };

  // A press on a button leaves the writing box open: it would fold, and what the finger is on would move away before the click.
  return (
    <div className="lb" dir="rtl" onMouseDown={(event) => { if ((event.target as Element).closest("button")) event.preventDefault(); }}>
      <header className="lb-top">
        <div className="lb-row">
          <Box session={session} draft={draft} field={field} />
          <div className="lb-target">
            <button type="button" aria-label={T.earlier} disabled={!stepTarget(edit, target, -1)} onClick={() => step(-1)}><ChevronRight size={18} /></button>
            <span><b>{line.title}</b><small><bdi dir="ltr">{line.time}</bdi></small></span>
            <button type="button" aria-label={T.later} disabled={!stepTarget(edit, target, 1)} onClick={() => step(1)}><ChevronLeft size={18} /></button>
          </div>
        </div>
        {line.note ? <p className="lb-note">{line.note}</p> : null}
        {!blank && mostlyShort(entries) ? <p className="lb-note">{T.short}</p> : null}
        <div className="lb-groups" role="group" aria-label={T.meanings}>
          {[["all", T.all] as const, ...GROUPS].map(([id, name]) => (id !== "ending" || wall?.ending
            ? <button type="button" key={id} aria-pressed={id === group} onClick={() => { setGroup(id); director.again(); }}>{name}</button> : null))}
        </div>
      </header>
      <div className={blank ? "lb-wall blank" : "lb-wall"} inert={blank}>
        {!wall ? <div className="lb-grid lb-soon">{Array.from({ length: 10 }, (_, i) => <span className="lb-picture" key={i} />)}</div> : null}
        {SECTIONS.filter((name) => name !== "general").map(section)}
        {wall && !entries.some((entry) => entry.section !== "general" && fits(entry)) ? <p className="lb-none">{noShapes(wall.general)}</p> : null}
        {wall?.general ? <button type="button" className="lb-general" aria-expanded={general} onClick={() => director.general(!general)}><span>{T.general}<small>{T.generalNote}</small></span><b>{general ? T.hide : T.show}</b></button> : null}
        {section("general")}
      </div>
      {click?.shown || notice ? (
        <div className={`lb-done${notice ? ` ${notice.kind}` : ""}`} role="status">
          <span>{notice ? notice.text : clickLine(edit, click!)}</span>
          {notice ? null : <button type="button" onClick={goBack}>{click!.original ? T.back : T.remove}</button>}
          <button type="button" className="lb-x" aria-label={T.close} onClick={notice ? clear : session.closeBar}><X size={16} /></button>
        </div>
      ) : null}
    </div>
  );
};

/** The tab reads the store itself, so the moving playhead does not render the wall. */
const LibraryPanel = memo(function LibraryPanel({ project }: PanelProps) {
  const store = useEditorStore(), [library, setLibrary] = useState<Library | null>(null);
  useLayoutEffect(() => { const opened = openLibrary(store); setLibrary(opened); return opened.close; }, [store]);
  return library ? <LibraryView project={project} store={store} {...library} /> : null;
}, (a, b) => a.project === b.project);

registerPanel({ id: "library", title: T.title, order: 5, timeline: "strip", Component: LibraryPanel });
