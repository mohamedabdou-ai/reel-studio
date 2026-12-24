// One card's picture: the real scene component, drawn from the very scene its click would insert.
import React, { createContext, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { useClock } from "../../core/motion";
import { CanvasFill, SafeRoot } from "../../core/safe";
import { useBrandTheme } from "../../creative-kit/brand-theme";
import { ChapterThemeProvider, TypographyProvider } from "../../creative-kit/chapter-theme";
import { DigitsProvider } from "../../creative-kit/digits";
import { CreativeFonts, getSceneGeometry } from "../../creative-kit/primitives";
import { FILM, PAPER_LOOK, SUNBURST, sunburstRotation, sunburstTones } from "../../looks/effects.ts";
import { LookLayer } from "../../looks/layer";
import { footageGeometryFor } from "../../prepared-edit/footage.ts";
import { SceneLayer } from "../../prepared-edit/PreparedEdit";
import type { EditScene } from "../../prepared-edit/schema.ts";
import { cameraAtFrame } from "../../prepared-edit/timeline.ts";
import { PreparedPlateProvider } from "../../screen-recording/ScreenRecordingScene";
import { familyDesign } from "../../styles/family-designs";
import type { StyleId } from "../../styles/registry.ts";
import { aliasFontOverride } from "../../styles/style-compat.ts";
import { cropTop, restFrame, type Look, type Shot } from "../library/shot.ts";
import type { Play } from "../library/tour.ts";
import { BarePage } from "../shell/BarePage";

type Props = { shot: Shot; look: Look; still: string | null };
const FILL: React.CSSProperties = { position: "absolute", inset: 0 };

// The film and paper looks and the sunburst backdrop draw with WebGL, and a page keeps sixteen of those canvases: with a wall of cards the main
// preview would lose its own. A card draws a flat twin of each from the same constants; the browser check compares the two.
const luma = (hex: string): number => { const m = /^#(..)(..)(..)/.exec(hex); return m ? (parseInt(m[1], 16) * 0.3 + parseInt(m[2], 16) * 0.59 + parseInt(m[3], 16) * 0.11) / 255 : 0; };
const FlatSunburst: React.FC<{ accent: string; ground: string }> = ({ accent, ground }) => {
  const { t } = useClock(), [strong, soft] = sunburstTones(accent, ground), ray = 360 / SUNBURST.rays;
  return <div style={{ ...FILL, mixBlendMode: luma(ground) < 0.5 ? "lighten" : "darken",
    background: `repeating-conic-gradient(from ${sunburstRotation(t)}deg at 50% 50%, ${strong} 0 ${ray - 0.12}deg, ${soft} ${ray}deg ${2 * ray - 0.12}deg, ${strong} ${2 * ray}deg)` }} />;
};
const FlatLook: React.FC<{ look: Look["look"]; children?: React.ReactNode }> = ({ look, children }) => {
  if (look?.kind === "film") return <div style={{ ...FILL, isolation: "isolate" }}>{children}
    <div style={{ ...FILL, mixBlendMode: FILM.blend, background: `radial-gradient(ellipse 71% 71% at 50% 50%, ${FILM.base} ${100 * FILM.vignette.radius}%, #4d4d4d 145%)` }} /></div>;
  if (look?.kind === "paper") return <div style={{ ...FILL, isolation: "isolate" }}>{children}
    <div style={{ ...FILL, mixBlendMode: PAPER_LOOK.blend, opacity: PAPER_LOOK.opacity, background: PAPER_LOOK.sheet }} /></div>;
  return <LookLayer look={look}>{children}</LookLayer>;
};

/** A style with its own page for the writing moves draws no backdrop, so its cards have none either. */
const onSunburst = (scene: EditScene, style: StyleId): boolean => scene.family === "arabic-type" && scene.data.backdrop === "sunburst" && !familyDesign(style, scene.family);
/** Where the creator's picture stands behind this scene, moved by the video's own camera at the resting frame. */
function useWindow({ shot: { scene }, look }: Props) {
  const { canvasHeight } = getSceneGeometry(look.style, "split"), aspect = look.plate.height / look.plate.width;
  const camera = cameraAtFrame(look.camera, scene.fromFrame + restFrame(scene, look.fps));
  const geometry = footageGeometryFor({ scenes: [], camera: [], footage: look.footage }, scene.layout, camera, { aspect, canvasHeight });
  return { geometry, aspect, seam: look.footage?.split.windowTop ?? canvasHeight };
}

/** The scene layer alone, with everything the video would hand it. */
const Layer: React.FC<Props> = (props) => {
  const { shot: { scene, section, head, words }, look } = props, { geometry, aspect, seam } = useWindow(props);
  const layer = <SceneLayer scene={scene} sectionIndex={section} style={look.style} geometry={geometry} aspect={aspect} seam={seam} headBox={head} words={words} />;
  return scene.chapter ? <ChapterThemeProvider chapter={scene.chapter}>{layer}</ChapterThemeProvider> : layer;
};
/** The providers of PreparedEdit, in its order. */
const Stage: React.FC<{ look: Look; children?: React.ReactNode }> = ({ look, children }) => (
  <SafeRoot><ChapterThemeProvider chapter={look.brand ?? null}><TypographyProvider fontFamily={look.fontFamily ?? aliasFontOverride(look.style, look.styleAlias) ?? null}>
    <DigitsProvider digits={look.digits ?? null}><PreparedPlateProvider plate={look.plate}><CreativeFonts>{children}</CreativeFonts></PreparedPlateProvider></DigitsProvider>
  </TypographyProvider></ChapterThemeProvider></SafeRoot>
);

export const CardScene: React.FC<Props> = (props) => {
  const { shot, look, still } = props, { scene } = shot, { geometry: geo, aspect } = useWindow(props);
  const theme = useBrandTheme(look.style, look.brand ?? null), pip = shot.window ? look.footage?.pip : undefined, rays = onSunburst(scene, look.style);
  const flat = useMemo<Props>(() => (rays ? { ...props, shot: { ...shot, scene: { ...scene, data: { ...scene.data, backdrop: "plain" } } as EditScene } } : props), [shot, look, still]);
  return (
    <BarePage><Stage look={look}><FlatLook look={look.look}>
      <CanvasFill background={theme.background} />
      {scene.layout === "takeover" ? null : <div style={{ position: "absolute", left: 0, top: geo.windowTop, width: 1080, height: geo.windowHeight, overflow: "hidden", background: "#26333d" }}>
        {still ? <img src={still} alt="" style={{ position: "absolute", left: geo.videoLeft, top: geo.videoTop, width: geo.videoWidth, height: geo.videoWidth * aspect }} /> : null}</div>}
      <div data-card-scene=""><Layer {...flat} /></div>
      {rays ? <FlatSunburst accent={theme.accent} ground={theme.background} /> : null}
      {pip ? <div style={{ position: "absolute", left: pip.x, top: pip.y, width: pip.width, height: pip.height, borderRadius: pip.radius, overflow: "hidden", background: "#26333d" }}>
        {still ? <img src={still} alt="" style={{ position: "absolute", left: pip.plate.left, top: pip.plate.top, width: pip.plate.width, height: pip.plate.height }} /> : null}</div> : null}
    </FlatLook></Stage></BarePage>
  );
};

/** A drawing that fails takes only its own card down, and the wall sets that card aside. */
const Fail = createContext<() => void>(() => {});
class Guard extends React.Component<{ children?: React.ReactNode }, { failed: boolean }> {
  static contextType = Fail;
  declare context: React.ContextType<typeof Fail>;
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.context(); }
  render() { return this.state.failed ? <div data-card-failed="" style={FILL} /> : this.props.children; }
}
const Drawing: React.FC<Props> = (props) => <Guard><CardScene {...props} /></Guard>;

/** One player for the card's whole life: it rests on the settled frame, tours once from the start to that frame, loops while pointed at, and freezes where it stands while the creator types. */
export const Picture = memo(function Picture({ shot, look, still, play, onEnd, onFail }: Props & { play: Play; onEnd: () => void; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null), player = useRef<PlayerRef>(null), [width, setWidth] = useState(0);
  const { scene } = shot, rest = restFrame(scene, look.fps), props = useMemo<Props>(() => ({ shot, look, still }), [shot, look, still]);
  useLayoutEffect(() => {
    const el = box.current!, read = () => setWidth(el.clientWidth), watch = new ResizeObserver(read);
    watch.observe(el); read();
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const p = player.current;
    if (!p) return;
    if (play === "frozen") { p.pause(); return; }
    if (play === "rest") { p.pause(); if (p.getCurrentFrame() !== rest) p.seekTo(rest); return; }
    p.seekTo(0); p.play();
    if (play === "loop") return;
    const at = (event: { detail: { frame: number } }) => { if (event.detail.frame >= rest) { p.pause(); onEnd(); } };
    p.addEventListener("frameupdate", at);
    return () => p.removeEventListener("frameupdate", at);
  }, [play, width > 0, shot]);
  return (
    <div ref={box} dir="ltr" className="lb-picture"><div style={{ position: "absolute", left: 0, top: -width * cropTop(look.style, scene) }}>
      {width ? <Fail.Provider value={onFail}><Player key={scene.durationInFrames} ref={player} component={Drawing} inputProps={props} durationInFrames={scene.durationInFrames} fps={look.fps} compositionWidth={1080} compositionHeight={1920}
        style={{ width, height: Math.round((width * 16) / 9) }} initialFrame={rest} loop={play === "loop"} initiallyMuted controls={false} numberOfSharedAudioTags={0} preferredEffectBackend="webgl2" acknowledgeRemotionLicense /></Fail.Provider> : null}
    </div></div>
  );
});
