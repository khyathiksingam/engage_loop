import {mkdir} from "node:fs/promises";
import {readFile,writeFile} from 'node:fs/promises';
await mkdir(new URL('../worker/',import.meta.url),{recursive:true});
await mkdir(new URL('../public/',import.meta.url),{recursive:true});
const sheet=await readFile(new URL('../src/examples.webp',import.meta.url));
const page=(await readFile(new URL('../src/index.html',import.meta.url),'utf8')).replace('__EXAMPLES__',sheet.toString('base64'));
const handler=await readFile(new URL('../src/handler.js',import.meta.url),'utf8');
await writeFile(new URL('../worker/index.js',import.meta.url),'const PAGE = '+JSON.stringify(page)+';\n'+handler);
await writeFile(new URL('../public/index.html',import.meta.url),page);
