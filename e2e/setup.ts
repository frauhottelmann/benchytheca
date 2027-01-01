import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { modelsDir } from './helpers.ts';

/** The tests clean up, but the app takes an empty model folder for a drive that is not mounted. */
export default () => mkdir(join(modelsDir, 'Bleibt'), { recursive: true });
