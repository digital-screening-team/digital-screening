import fs from 'node:fs';
import path from 'node:path';
const root='experiments/atlas';
let html=fs.readFileSync(root+'/index.html','utf8');
for(const name of ['../../assets/tokens.css','../../mvp/mvp.css','atlas.css']){
 let css=fs.readFileSync(path.resolve(root,name),'utf8');
 css=css.replace(/url\('assets\/([^']+)'\)/g,(_,name)=>"url('data:font/ttf;base64,"+fs.readFileSync(root+'/assets/'+name).toString('base64')+"')");
 html=html.replace('<link rel="stylesheet" href="'+name+'">','<style>'+css+'</style>');
}
for(const name of ['../../mvp/vendor/ius-scoring.js','../../mvp/data.js','../../mvp/domain.js','../../mvp/app.js','atlas.js']){
 let js=fs.readFileSync(path.resolve(root,name),'utf8');
 if(name==='atlas.js')js=js.replace('assets/relief.svg','data:image/svg+xml;base64,'+fs.readFileSync(root+'/assets/relief.svg').toString('base64'));
 html=html.replace('<script src="'+name+'"></script>','<script>'+js+'</script>');
}
const output=path.resolve(process.argv[2]||'../output/digital-screening-atlas.html');
fs.writeFileSync(output,html);console.log(output);
