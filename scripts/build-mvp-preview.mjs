import fs from 'node:fs';
import path from 'node:path';
let html=fs.readFileSync('mvp/index.html','utf8');
for(const src of ['../assets/tokens.css','mvp.css'])html=html.replace(`<link rel="stylesheet" href="${src}">`,`<style>${fs.readFileSync(path.join('mvp',src),'utf8')}</style>`);
for(const src of ['vendor/ius-scoring.js','data.js','domain.js','app.js'])html=html.replace(`<script src="${src}"></script>`,`<script>${fs.readFileSync(path.join('mvp',src),'utf8')}</script>`);
html=html.replaceAll('href="../index.html"','href="https://digital-screening-team.github.io/digital-screening/"');
const output=path.resolve(process.argv[2]||'mvp-preview.html');fs.writeFileSync(output,html);console.log(output);
