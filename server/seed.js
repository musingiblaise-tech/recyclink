/**
 * Reference data only.
 *
 * Categories, platform settings and the sourced transformation catalogue. No
 * accounts, no listings, no businesses: every account in SUKURA is created by
 * the person or organisation that owns it. The first administrator is created
 * at /setup, which is only offered while the user table is empty.
 *
 * The same data is applied on server boot (see server/index.js), so a database
 * created by simply starting the app is never left without categories. Running
 * `npm run reset` wipes the database first; `npm run reset:demo` adds the
 * opt-in sample catalogue on top.
 */
import { ensureReferenceData } from './lib/reference-data.js';

ensureReferenceData();
console.log('Reference data ready: categories, platform settings and transformation pathways.');
console.log('No accounts, listings or businesses were created.');
console.log('Open /setup to create the first administrator.');
