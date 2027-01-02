import { strToU8, zipSync } from 'fflate';

import { openSpreadsheet } from './unzip';

test('opens a spreadsheet, and nothing else', () => {
  const workbook = '<workbook><sheets><sheet name="A" r:id="rId1"/></sheets></workbook>';
  expect(openSpreadsheet(zipSync({ 'xl/workbook.xml': strToU8(workbook) }))).toEqual([
    { name: 'A', table: [] },
  ]);
  expect(openSpreadsheet(strToU8('not a zip'))).toBeNull();
  expect(openSpreadsheet(zipSync({ 'a.txt': strToU8('a') }))).toBeNull();
  expect(openSpreadsheet(zipSync({ 'xl/workbook.xml': new Uint8Array(31_000_000) }))).toBeNull();
});
