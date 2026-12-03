import {build} from 'esbuild';
import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';

await mkdir('docs',{recursive:true});
await build({entryPoints:['ui/story-motion.mjs'],outfile:'public/story-motion.js',bundle:true,
  format:'esm',minify:true,legalComments:'inline'});
const source = await readFile('public/index.html','utf8');
const html = source.replace('href="/style.css"','href="./style.css"')
  .replace('href="/story.css"','href="./story.css"')
  .replace('src="/story-loader.js"','src="./story-loader.js"')
  .replace('src="/app.js"','src="./app.js"')
  .replace('<title>','<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>')
  .replace('Loading extraction mode…','Offline build · Rules and classifier in your browser · Nothing is sent');
await Promise.all([
  writeFile('docs/index.html',html),
  writeFile('docs/.nojekyll',''),
  copyFile('public/style.css','docs/style.css'),
  ...['story.css','story-loader.js','story-motion.js','benchmark-results.js'].map(
    (file) => copyFile('public/' + file, 'docs/' + file)),
  copyFile('public/execution-evidence.json','docs/execution-evidence.json'),
  copyFile('node_modules/wink-naive-bayes-text-classifier/LICENSE','docs/WINK-LICENSE.txt'),
  copyFile('node_modules/wink-helpers/LICENSE','docs/WINK-HELPERS-LICENSE.txt'),
  build({entryPoints:['public/app.js'],outfile:'docs/app.js',bundle:true,format:'esm',minify:true,
    define:{TRACEHANDOFF_STATIC:'true'},legalComments:'linked'})
]);
