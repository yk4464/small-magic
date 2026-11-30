// Lists what is in a library of the Sonniss GDC bundles on their official mirror: each recording and its size.
//   node tools/sonniss-list.mjs <year> "<library folder>" [words to look for in the names, separated by |]
// With no library: the libraries of that year.
const [year, library, words] = process.argv.slice(2);
const url = `https://ftpmirror.your.org/pub/misc/sonniss${year}/individual/${library ? `${encodeURIComponent(library)}/` : ''}`;
const html = await (await fetch(url)).text();
const want = words ? new RegExp(words, 'i') : null;
let n = 0;
for (const m of html.matchAll(/<a href="([^"]+)" title="[^"]*">[^<]*<\/a><\/td><td class="size">([^<]*)</g)) {
  const name = decodeURIComponent(m[1]);
  if (name.startsWith('..') || (want && !want.test(name))) continue;
  console.log(`${m[2].padStart(10)}  ${name}`); n++;
}
console.log(`${n} shown, at ${url}`);
