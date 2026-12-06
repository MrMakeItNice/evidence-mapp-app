import fs from 'node:fs';
const dir='supabase/functions/evidence-atlas';
const read=p=>fs.readFileSync(p,'utf8').replace(/<script src="\.\/assistant\.js(?:\?[^"\s]*)?" defer><\/script>/g,()=>'<script>'+fs.readFileSync('assistant.js','utf8')+'</script>');
const frontend=read('workspace.html');
const publicPage=read('discover.html').replaceAll('./index.html?workspace=1','?workspace=1').replaceAll('./discover.html','#');
const privacyPage=read('privacy.html').replace('href="./"', 'href="https://mrmakeitnice.github.io/evidence-mapp-app/"');
fs.writeFileSync(dir+'/pages.ts','export const OWNER_HTML='+JSON.stringify(frontend)+';\nexport const PUBLIC_HTML='+JSON.stringify(publicPage)+';\nexport const PRIVACY_HTML='+JSON.stringify(privacyPage)+';\n');
console.log('Prepared Edge Function pages from current source.');
fs.writeFileSync(dir+'/healing.ts','export const HEALING_HTML='+JSON.stringify(read('healing.html'))+';\n');

