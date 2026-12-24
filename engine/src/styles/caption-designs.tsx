import React from 'react';
import type {EditScene} from '../prepared-edit/schema.ts';
import {InkCaption} from './calligraphic-receipts/designs/kit';
import {MagazineCaption,MagazineScope,CREAM,NAVY} from './magazine-interview/designs/kit';
import {magazinePaper} from './magazine-interview/system/paper.ts';

type Props={text:string;scene?:EditScene;center:number};
export const CAPTION_DESIGNS:Record<'ink'|'magazine',React.FC<Props>>={
  ink:({text,scene})=><InkCaption text={text} y={scene?.layout==='split'?1000:1260} slip={scene?.layout!=='takeover'}/>,
  magazine:({text,scene})=>{
    const takeover=scene?.layout==='takeover';
    const cream=takeover && magazinePaper(scene)==='cream';
    return <MagazineScope data={{text}}><MagazineCaption text={text} y={scene?.layout==='split'?1096:1300} th={cream?CREAM:NAVY} shadow={!takeover} rule={scene?.layout!=='split'}/></MagazineScope>;
  },
};
