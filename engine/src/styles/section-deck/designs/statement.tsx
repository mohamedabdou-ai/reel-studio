import {useDesignData} from '../../../style-kit/digits';
// Fixed chapter-deck design; only scene data and theme tokens vary.
import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import type {FamilyDesignProps} from '../../family-designs';
import {W, X0, X1, CW, ramp, MaskLines, usePalette, useFit, sceneCopy} from './kit';

const TOP = 350, BIG = {width: CW - 44, size: 96, min: 64, lines: 3, weight: 900, lh: 1.2};
/** Under the face, above the caption, and clear of the buttons a phone draws on the right. */
const LOW = {right: 853, bottom: 1150}, SMALL = {width: LOW.right - X0 - 44, size: 72, min: 38, lines: 2, weight: 900, lh: 1.2};

export const Statement: React.FC<FamilyDesignProps> = ({scene, headBox}) => {
  const d = useDesignData(scene.data) as {kicker: string; title: string};
  const copy = sceneCopy(d);
  const P = usePalette(copy.ar), fit = useFit(copy.ar);
  const f = useCurrentFrame();
  if (scene.family !== 'statement') return null;
  const big = fit(d.title, {...BIG, warn: false}), low = !headBox || TOP + big.lines.length * big.box > headBox.y - 40;
  const kicker: React.CSSProperties = {position: 'absolute', fontFamily: P.font, fontWeight: 700, color: P.ink, opacity: ramp(f, 2, 12), direction: copy.dir, display: 'flex', alignItems: 'center'};
  if (low) {
    const small = fit(d.title, SMALL), top = LOW.bottom - small.lines.length * small.box, side = copy.ar ? W - LOW.right : X0;
    return <AbsoluteFill style={copy.ar ? undefined : {direction: copy.dir}}>
      <div style={{...kicker, top: top - 56, [copy.side]: side, height: 50, padding: '0 18px', gap: 12, fontSize: 28, whiteSpace: 'nowrap', background: P.grounds[0][0]}}><div style={{width: 32, height: 6, background: P.accent}}/>{d.kicker}</div>
      <MaskLines copy={copy} text={d.title} top={top} {...SMALL} right={side} at={6} stagger={6} color={P.accentInk} band={P.accent}/>
    </AbsoluteFill>;
  }
  return <AbsoluteFill style={copy.ar ? undefined : {direction:copy.dir}}>
    <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 38%)'}}/>
    <div style={{...kicker, top: 292, [copy.side]: W - X1, fontSize: 34, gap: 14}}><div style={{width: 48, height: 6, background: P.accent}}/>{d.kicker}</div>
    <MaskLines copy={copy} text={d.title} top={TOP} {...BIG} at={6} stagger={6} color={P.accentInk} band={P.accent}/>
  </AbsoluteFill>;
};
