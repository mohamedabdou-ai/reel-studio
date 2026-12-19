import {existsSync} from 'node:fs';
import path from 'node:path';

export const npmCliBeside=(node)=>path.join(path.dirname(node),'node_modules','npm','bin','npm-cli.js');

// Some Node copies (for example one bundled inside another app) ship without npm, so the first Node that has it is used.
// Returns null when none does.
export const resolveNpmCommand=(args=[],{nodes=[process.execPath],exists=existsSync}={})=>{
  const command=nodes.find((node)=>exists(npmCliBeside(node)));
  return command?{command,args:[npmCliBeside(command),...args]}:null;
};
