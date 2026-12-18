import {mkdir} from "node:fs/promises"; await mkdir("worker",{recursive:true});
import {readFile,writeFile} from 'node:fs/promises';
const sheet=await readFile(new URL('../src/examples.webp',import.meta.url));
const page=(await readFile(new URL('../src/index.html',import.meta.url),'utf8')).replace('__EXAMPLES__',sheet.toString('base64'));
const handler=await readFile(new URL('../src/handler.js',import.meta.url),'utf8');
await writeFile(new URL('../worker/index.js',import.meta.url),'const PAGE = '+JSON.stringify(page)+';\n'+handler);
