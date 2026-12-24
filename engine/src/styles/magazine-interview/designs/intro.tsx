import React from 'react';
import type {FamilyDesignProps} from '../../family-designs';
import {AR,NAVY,Page,Headline,Lines,Kicker,MagazineScope,useMagazine,useType} from './kit';
import {magazineCopy} from './copy';

const Drawing: React.FC<{d: {kicker: string; title: string; subtitle: string}; n?: string}> = ({d}) => {
  const {copy,font}=useMagazine();
  const {fit,planHeadline}=useType();
  // Marks on top of the first word, almost twice as large as the rest, stand higher in other fonts than in the page's own and would cover the small line above it.
  const room = font !== AR && /[أآؤئ\u064B-\u0652]/.test(d.title.trim().split(/\s+/)[0]) ? 0.21 : 0;
  const plan = planHeadline(d.title, {drop: true, max: 150, min: 64, lines: 4, maxHeight: Math.round(650 - 150 * 1.75 * room)});
  const top = 430 + Math.round(plan.dropSize * room);
  const subTop = top + plan.height + 70;
  const sub = fit(d.subtitle, {width: 800, size: 48, min: 34, lines: 2, weight: 400});
  return <Page th={NAVY} section={magazineCopy('opening',copy)} page="02">
    <Kicker th={NAVY} text={d.kicker} top={352} at={4}/>
    <Headline plan={plan} th={NAVY} top={top} at={10} marker markerAt={46}/>
    <Lines text={d.subtitle} top={subTop} width={800} size={sub.size} min={34} lines={2} weight={400} color={NAVY.dim} at={44}/>
  </Page>;
};

export const Intro:React.FC<FamilyDesignProps>=({scene})=>{
  if(scene.family!=='intro')return null;
  return <MagazineScope data={scene.data}><Drawing d={scene.data}/></MagazineScope>;
};
