import fs from 'node:fs';
export function build(tokens) {
  return '/* Generated from design/tokens.json. Do not edit. */\n:root {\n' + Object.entries(tokens).map(([layer, values]) => `  /* ${layer} */\n` + Object.entries(values).map(([key,value]) => `  --${layer}-${key}: ${value.replace(/\{([\w-]+)\.([\w-]+)\}/g, 'var(--$1-$2)')};`).join('\n')).join('\n') + '\n}\n';
}
if (process.argv[1]?.endsWith('build-tokens.mjs')) fs.writeFileSync('assets/tokens.css', build(JSON.parse(fs.readFileSync('design/tokens.json','utf8'))));
