import fs from 'node:fs';
const t=JSON.parse(fs.readFileSync('design/tokens.json','utf8')).primitive;
const shape=(radius,dy=0)=>Array.from({length:121},(_,i)=>{
 const a=i/120*Math.PI*2;
 const r=radius*(1+.11*Math.cos(a*3+.4)+.065*Math.sin(a*5-1)+.035*Math.cos(a*7));
 return (i?'L':'M')+(385+Math.cos(a)*r).toFixed(2)+' '+(324+dy+Math.sin(a)*r*.83).toFixed(2);
}).join(' ')+'Z';
let layers='';
for(let n=0;n<18;n++){
 const radius=284-n*11.9,dy=30-n*3.1;
 layers+='<path d="'+shape(radius,dy)+'" fill="'+t['atlas-relief-'+n]+'" stroke="'+t.white+'" stroke-opacity=".22" stroke-width=".8" filter="url(#edge)"/>';
}
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 640" fill="none"><defs><filter id="shadow" x="-50%" y="-70%" width="200%" height="260%"><feGaussianBlur stdDeviation="20"/></filter><filter id="edge" x="-15%" y="-15%" width="135%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="'+t.ink+'" flood-opacity=".2"/></filter><radialGradient id="pin"><stop stop-color="'+t.white+'"/><stop offset=".32" stop-color="'+t['atlas-yellow']+'"/><stop offset="1" stop-color="'+t.yellow+'"/></radialGradient></defs><ellipse cx="400" cy="516" rx="242" ry="48" fill="'+t.purple+'" opacity=".2" filter="url(#shadow)"/><g transform="rotate(-16 385 324)">'+layers+'<path d="M170 472C203 403 314 443 301 367C289 302 415 326 404 251" stroke="'+t.white+'" stroke-width="2.2" stroke-dasharray="3 7" opacity=".8"/><ellipse cx="404" cy="253" rx="25" ry="12" fill="'+t.ink+'" opacity=".25"/><circle cx="404" cy="235" r="20" fill="url(#pin)" stroke="'+t.white+'" stroke-width="2"/><circle cx="404" cy="235" r="5" fill="'+t.ink+'"/><path d="M121 324H143M132 313V335M624 292H646M635 281V303" stroke="'+t.purple+'" opacity=".3"/></g></svg>';
fs.writeFileSync('experiments/atlas/assets/relief.svg',svg);
console.log('Atlas relief built from design/tokens.json');
