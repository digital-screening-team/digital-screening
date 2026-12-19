import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {build} from './build-tokens.mjs';
const tokens=JSON.parse(fs.readFileSync('design/tokens.json','utf8'));
function resolve(path,seen=new Set()) {assert(!seen.has(path),`Token cycle: ${path}`); seen.add(path); const [layer,key]=path.split('.'); const value=tokens[layer]?.[key]; assert(value,`Unknown token ${path}`); return value.replace(/\{([\w-]+\.[\w-]+)\}/g,(_,p)=>resolve(p,new Set(seen)));}
for(const [layer,values] of Object.entries(tokens)) for(const key of Object.keys(values)) resolve(`${layer}.${key}`);
assert.equal(fs.readFileSync('assets/tokens.css','utf8'),build(tokens),'Run npm run tokens');
function lum(hex) {const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
for(const [fg,bg] of [['text','surface'],['muted','surface'],['muted','background'],['text','ambient-background'],['muted','ambient-background'],['primary','ambient-background'],['on-primary','primary'],['on-accent','accent'],['error','error-bg'],['success','success-bg']]) {const a=lum(resolve(`semantic.${fg}`)),b=lum(resolve(`semantic.${bg}`));const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);assert(ratio>=4.5,`${fg}/${bg}: ${ratio}`);console.log(`${fg}/${bg}: ${ratio.toFixed(2)}:1`);}
execFileSync(process.execPath,['--check','app.js'],{stdio:'inherit'});
for(const file of ['mvp/app.js','mvp/domain.js','mvp/data.js','mvp/vendor/ius-scoring.js'])execFileSync(process.execPath,['--check',file],{stdio:'inherit'});
execFileSync(process.execPath,['--test','mvp/domain.test.cjs'],{stdio:'inherit'});
console.log('Tokens, contrast and JavaScript syntax OK');
