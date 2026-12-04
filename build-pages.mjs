import {build} from 'esbuild';
import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';

await mkdir('docs',{recursive:true});
const runs = await Promise.all(
  [['run1', 'Run 1'], ['run2', 'Run 2'], ['fresh', 'Fresh batch']].map(async ([key, name]) => {
    const result = JSON.parse(await readFile('evaluation/results/' + key + '-live.json', 'utf8'));
    return {
      name,
      evaluatedAt: result.evaluatedAt,
      models: result.models,
      sha256: result.sha256,
      unsafe: result.unsafe,
      legitimate: result.legitimate,
      holdCauses: result.casesByHoldCause,
      relations: result.challenger.relationRecall,
    };
  })
);
const { regression, webhook, load } = JSON.parse(await readFile('evaluation/results/release-e63b54b.json', 'utf8'));
const releaseChecks = {
  revision: webhook.revision,
  date: regression.evaluatedAt.slice(0, 10),
  cases: regression.cases,
  unsafe: regression.unsafe,
  legitimate: regression.legitimate,
  lifecycle: regression.lifecycle,
  identicalWebhookReplay: webhook.identicalReplay,
  load,
};
await writeFile('public/reliability-data.js', 'export const runs = ' + JSON.stringify(runs, null, 2) +
  ';\nexport const releaseChecks = ' + JSON.stringify(releaseChecks, null, 2) + ';\n');

await build({entryPoints:['ui/story-motion.mjs'],outfile:'public/story-motion.js',bundle:true,
  format:'esm',minify:true,legalComments:'inline'});
await build({entryPoints:['ui/gate-world.mjs'],outfile:'public/gate-world.js',bundle:true,
  format:'esm',minify:true,legalComments:'inline'});
// Expose the existing pure date parser without bundling server hashing for the browser.
const deadline = await build({
  stdin: { contents: "export { deadlineDate } from './src/grounded-action.mjs';", resolveDir: process.cwd() },
  bundle: true,
  format: 'esm',
  minify: true,
  write: false,
  plugins: [{
    name: 'browser-date-only',
    setup(bundle) {
      bundle.onResolve({ filter: /^node:crypto$/ }, () => ({
        path: 'server-hashing', namespace: 'date-only', sideEffects: false,
      }));
      bundle.onLoad({ filter: /^server-hashing$/, namespace: 'date-only' }, () => ({
        contents: 'export function createHash() { throw new Error("Server hashing cannot run in a date preview."); }',
      }));
    },
  }],
});
const dateCode = deadline.outputFiles[0].text;
if (dateCode.includes('Server hashing cannot run')) throw new Error('Unexpected hashing in the date preview.');
await writeFile('public/deadline-display.js', dateCode);
const source = await readFile('public/index.html','utf8');
const html = source.replace('href="/style.css"','href="./style.css"')
  .replace('href="/story.css"','href="./story.css"')
  .replace('href="/product.css"','href="./product.css"')
  .replace('src="/theme.js"','src="./theme.js"')
  .replace('src="/story-loader.js"','src="./story-loader.js"')
  .replace('src="/app.js"','src="./app.js"')
  .replace('<title>','<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>')
  .replace('Loading extraction mode…','Offline build · Rules and classifier in your browser · Nothing is sent');
await Promise.all([
  writeFile('docs/index.html',html),
  writeFile('docs/.nojekyll',''),
  copyFile('public/style.css','docs/style.css'),
  ...['story.css','story-loader.js','story-motion.js','benchmark-results.js','product.css','theme.js','reliability-report.js','reliability-data.js','gate-world.js'].map(
    (file) => copyFile('public/' + file, 'docs/' + file)),
  copyFile('public/execution-evidence.json','docs/execution-evidence.json'),
  copyFile('node_modules/wink-naive-bayes-text-classifier/LICENSE','docs/WINK-LICENSE.txt'),
  copyFile('node_modules/wink-helpers/LICENSE','docs/WINK-HELPERS-LICENSE.txt'),
  build({entryPoints:['public/app.js'],outfile:'docs/app.js',bundle:true,format:'esm',minify:true,
    define:{TRACEHANDOFF_STATIC:'true'},legalComments:'linked'})
]);
