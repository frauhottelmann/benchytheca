import benchytheca from '../../../LICENSE?raw';
import kit from '../../../node_modules/@sveltejs/kit/LICENSE?raw';
import exception from '../../../node_modules/occt-wasm/OCCT_LGPL_EXCEPTION.txt?raw';
import lgpl from '../../../node_modules/occt-wasm/LICENSE_LGPL_21.txt?raw';
import occtWasm from '../../../node_modules/occt-wasm/LICENSE-MIT?raw';
import rapidJson from '../../../node_modules/occt-wasm/LICENSE_RAPIDJSON.txt?raw';
import source from '../../../node_modules/occt-wasm/SOURCE.txt?raw';
import svelte from '../../../node_modules/svelte/LICENSE.md?raw';
import three from '../../../node_modules/three/LICENSE?raw';
import type { RequestHandler } from './$types';

const NOTICE = `Benchytheca shows STEP files with facilities provided by the Open CASCADE Technology software,
which is covered by the GNU Lesser General Public License version 2.1 with an exception.
The library is a separate WebAssembly file. Its source and how to build and replace it are
described below.`;

const sections = {
	Benchytheca: benchytheca,
	'Open CASCADE Technology: notice': NOTICE,
	'Open CASCADE Technology: source': source,
	'Open CASCADE Technology: exception': exception,
	'Open CASCADE Technology: GNU LGPL 2.1': lgpl,
	'occt-wasm': occtWasm,
	RapidJSON: rapidJson,
	'three.js': three,
	Svelte: svelte,
	SvelteKit: kit
};

const text = Object.entries(sections)
	.map(([title, content]) => `${title}\n${'='.repeat(title.length)}\n\n${content.trim()}\n`)
	.join('\n\n');

/** Licenses of the app and of the parts that it sends to the browser */
export const GET: RequestHandler = () =>
	new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
