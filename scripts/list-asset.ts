/** Lists a picture or sound in assets.json: npm run asset -- public/sea.png "My own photo" "All rights reserved" */
import { listAsset } from './lib/assets.ts';

const [path, origin, license] = process.argv.slice(2);
if (path && origin && license) {
  listAsset(path, origin, license);
  console.log(`${path} is listed`);
} else {
  console.error('Give the file, where it comes from and its licence, each in quotes');
  process.exitCode = 1;
}
