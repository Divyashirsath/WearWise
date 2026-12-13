import { inferGarment, describeGuess } from '../lib/garment-intel';
import { generateOutfits, summarizeWardrobe, colorHarmony, buildUserProfile } from '../lib/stylist';
import { applyLearnedSignals } from '../lib/style-dna';
import type { UserPreferences } from '../lib/preferences';
import { outfitKey } from '../lib/outfit-key';
import type { Category, ClothingView, Occasion } from '../lib/types';

let pass = 0;
let fail = 0;

function check(name: string, condition: boolean, detail = '') {
  if (condition) {
    pass += 1;
    console.log(`  PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}${detail ? ` -> ${detail}` : ''}`);
  }
}

let seq = 0;
function item(
  category: Category,
  color: string,
  occasions: Occasion[] = [],
  name?: string,
): ClothingView {
  seq += 1;
  return {
    id: `id-${seq}`,
    user_id: 'u1',
    name: name ?? `${category}-${seq}`,
    category,
    color,
    occasions,
    image_path: null,
    imageUrl: null,
    created_at: new Date(0).toISOString(),
  };
}

console.log('\n== dress archetype ==');
{
  const wardrobe = [item('dress', '#1E3A8A'), item('shoes', '#FFFFFF')];
  const r = generateOutfits(wardrobe, 'party');
  check('dress + shoes builds an outfit', r.outfits.length > 0);
  check('outfit uses the dress', r.outfits[0].items.some((i) => i.category === 'dress'));
  check(
    'outfit has no top or bottom',
    !r.outfits[0].items.some((i) => i.category === 'top' || i.category === 'bottom'),
  );
  check('no missing slots reported', r.missing.length === 0, JSON.stringify(r.missing));
}

console.log('\n== separates archetype ==');
{
  const wardrobe = [
    item('top', '#FFFFFF'),
    item('bottom', '#1E3A8A'),
    item('shoes', '#4B5563'),
  ];
  const r = generateOutfits(wardrobe, 'office');
  check('top+bottom+shoes builds an outfit', r.outfits.length > 0);
  const cats = new Set(r.outfits[0].items.map((i) => i.category));
  check('outfit has top, bottom and shoes', cats.has('top') && cats.has('bottom') && cats.has('shoes'));
}

console.log('\n== mixed wardrobe prefers neither ==');
{
  const wardrobe = [
    item('dress', '#111111'),
    item('top', '#FFFFFF'),
    item('bottom', '#9CA3AF'),
    item('shoes', '#111111'),
  ];
  const r = generateOutfits(wardrobe, 'casual');
  const withDress = r.outfits.filter((o) => o.items.some((i) => i.category === 'dress')).length;
  const withSeparates = r.outfits.filter(
    (o) => o.items.some((i) => i.category === 'top') && o.items.some((i) => i.category === 'bottom'),
  ).length;
  check('both archetypes are generated', withDress > 0 && withSeparates > 0, `dress=${withDress} sep=${withSeparates}`);
}

console.log('\n== missing slots ==');
{
  const noShoes = generateOutfits([item('top', '#FFF'.replace('FFF', 'FFFFFF')), item('bottom', '#1E3A8A')], 'office');
  check('top+bottom without shoes reports shoes', noShoes.missing.join() === 'shoes', JSON.stringify(noShoes.missing));

  const onlyShoes = generateOutfits([item('shoes', '#111111')], 'office');
  check('only shoes reports top and bottom', onlyShoes.missing.join() === 'top,bottom', JSON.stringify(onlyShoes.missing));

  const dressNoShoes = generateOutfits([item('dress', '#DB2777')], 'party');
  check('dress without shoes reports only shoes', dressNoShoes.missing.join() === 'shoes', JSON.stringify(dressNoShoes.missing));
}

console.log('\n== occasion filtering ==');
{
  const wardrobe = [
    item('top', '#FFFFFF', ['party'], 'party tee'),
    item('top', '#111111', ['office'], 'office shirt'),
    item('bottom', '#1E3A8A'),
    item('shoes', '#111111'),
  ];
  const office = generateOutfits(wardrobe, 'office');
  check(
    'office picks the office top',
    office.outfits[0].items.some((i) => i.name === 'office shirt'),
    office.outfits[0].items.map((i) => i.name).join(),
  );
  const party = generateOutfits(wardrobe, 'party');
  check(
    'party picks the party top',
    party.outfits[0].items.some((i) => i.name === 'party tee'),
    party.outfits[0].items.map((i) => i.name).join(),
  );
}

console.log('\n== colour harmony ==');
{
  const mono = colorHarmony(['#1E3A8A', '#3B82F6']);
  const clash = colorHarmony(['#1E3A8A', '#F59E0B']);
  const withNeutral = colorHarmony(['#1E3A8A', '#FFFFFF']);
  check('monochrome beats clashing', mono > clash, `${mono.toFixed(2)} vs ${clash.toFixed(2)}`);
  check('neutral pairs score high', withNeutral > clash, withNeutral.toFixed(2));
}

console.log('\n== freshness ==');
{
  const a = item('top', '#FFFFFF', [], 'tee');
  const b = item('bottom', '#1E3A8A', [], 'jeans');
  const c = item('shoes', '#111111', [], 'boots');
  const d = item('top', '#4B5563', [], 'other tee');
  const wardrobe = [a, b, c, d];
  const worn = outfitKey([a.id, b.id, c.id]);
  const r = generateOutfits(wardrobe, 'casual', [worn]);
  check(
    'worn combination is demoted',
    outfitKey(r.outfits[0].items.map((i) => i.id)) !== worn,
    r.outfits[0].items.map((i) => i.name).join(),
  );
}

console.log('\n== outerwear only where it helps ==');
{
  const wardrobe = [
    item('top', '#FFFFFF'),
    item('bottom', '#1E3A8A'),
    item('shoes', '#111111'),
    item('outerwear', '#111111', [], 'blazer'),
  ];
  const office = generateOutfits(wardrobe, 'office');
  check('office uses the blazer', office.outfits[0].items.some((i) => i.category === 'outerwear'));
  const sport = generateOutfits(wardrobe, 'sport');
  check('sport skips the blazer', !sport.outfits[0].items.some((i) => i.category === 'outerwear'));
}

console.log('\n== no duplicate outfits ==');
{
  const wardrobe = [
    item('top', '#FFFFFF'), item('top', '#111111'),
    item('bottom', '#1E3A8A'),
    item('shoes', '#111111'),
  ];
  const r = generateOutfits(wardrobe, 'casual');
  const keys = r.outfits.map((o) => o.key);
  check('outfits are unique', new Set(keys).size === keys.length, `${keys.length} outfits, ${new Set(keys).size} unique`);
}

console.log('\n== user feedback: disliked combinations are never suggested ==');
{
  const wardrobe = [item('top', '#FFFFFF'), item('bottom', '#1E3A8A'), item('shoes', '#111111')];
  const key = outfitKey(wardrobe.map((w) => w.id));
  const r = generateOutfits(wardrobe, 'casual', [], { dislikedOutfitKeys: [key] });
  check('disliked combination is suppressed', r.outfits.length === 0, r.outfits.map((o) => o.key).join());

  const wardrobe2 = [
    item('top', '#FFFFFF'),
    item('bottom', '#1E3A8A'),
    item('shoes', '#111111'),
  ];
  const liked = generateOutfits(wardrobe2, 'casual', [], { likedOutfitKeys: [outfitKey(wardrobe2.map((w) => w.id))] });
  check('liked combination is kept', liked.outfits.length > 0);

  const kept = generateOutfits(wardrobe2, 'casual', [], {});
  check('without feedback the outfit is suggested', kept.outfits.length > 0);
}

console.log('\n== wardrobe summary ==');
{
  const empty = summarizeWardrobe([]);
  check('empty wardrobe covers nothing', empty.readyFor.length === 0);
  check('empty wardrobe has no top colour', empty.topColour === null);

  const wardrobe = [
    item('top', '#1E3A8A'), item('top', '#1E3A8A'), item('top', '#111111'),
    item('bottom', '#1E3A8A'),
    item('shoes', '#111111'),
  ];
  const s = summarizeWardrobe(wardrobe);
  check('finds the most common colour', s.topColour?.hex === '#1E3A8A', String(s.topColour?.hex));
  check('reports coverage', s.readyFor.includes('casual') && s.readyFor.includes('office'));
  check('counts versatile items', s.versatile === wardrobe.length);
}

console.log('\n== garment intel ==');
{
  const cases: Array<[string, string | null, string | null]> = [
    ['navy hoodie', 'top', '#1E3A8A'],
    ['black leather boots', 'shoes', '#111111'],
    ['red midi dress', 'dress', '#DC2626'],
    ['khaki chinos', 'bottom', '#B45309'],
    ['white cotton t-shirt', 'top', '#FFFFFF'],
    ['grey wool scarf', 'accessory', '#9CA3AF'],
    ['navy raincoat', 'outerwear', '#1E3A8A'],
    ['green bomber jacket', 'outerwear', '#15803D'],
    ['beige wool coat', 'outerwear', '#F5F5DC'],
    ['denim jeans', 'bottom', '#3B82F6'],
    ['pink sundress', 'dress', '#DB2777'],
    ['charcoal suit trousers', 'bottom', '#4B5563'],
  ];

  for (const [name, expectedCategory, expectedColor] of cases) {
    const g = inferGarment(name);
    check(
      `"${name}" -> ${expectedCategory}/${expectedColor}`,
      g.category === expectedCategory && g.colorHex === expectedColor,
      `got ${g.category}/${g.colorHex}`,
    );
  }

  check('empty name yields no guess', inferGarment('').category === null);
  check('noise yields no guess', inferGarment('xyzzy').category === null);
  check('describe formats both parts', describeGuess(inferGarment('navy hoodie')) === 'Top · Navy');
}

console.log('\n== personal style profile ==');
{
  const wardrobe = [item('top', '#1E3A8A'), item('top', '#1E3A8A'), item('top', '#111111'), item('bottom', '#1E3A8A')];
  const profile = buildUserProfile(wardrobe, {});
  check('profile counts wardrobe size', profile.wardrobeSize === wardrobe.length);
  check('profile finds the top colour', profile.topColour === '#1E3A8A', String(profile.topColour));
  check('profile reads favourite colours from dna', profile.favouriteColours.length === 0);

  const dnaProfile = buildUserProfile(wardrobe, { styleDNA: { favouriteColours: ['#111111'], boldness: 'bold', formality: 'casual', pace: 'normal' } });
  check('profile carries favourite colours', dnaProfile.favouriteColours[0] === '#111111');
}

console.log('\n== learned feedback ==');
{
  const base: UserPreferences = { styleDNA: { favouriteColours: ['#111111'], boldness: 'balanced', formality: 'casual', pace: 'normal' } };
  const next = applyLearnedSignals(base, [{ key: 'k1', liked: true, colours: ['#1E3A8A'] }]);
  check('liked signal adds the key and colour', next.likedOutfitKeys?.[0] === 'k1' && (next.styleDNA?.favouriteColours.includes('#1E3A8A') ?? false));

  const next2 = applyLearnedSignals(base, [{ key: 'k2', liked: false, colours: [] }]);
  check('disliked signal records the key', next2.dislikedOutfitKeys?.[0] === 'k2');
  check('liked signal keeps disliked empty', (next.dislikedOutfitKeys ?? []).length === 0);
}

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail > 0) throw new Error(`${fail} check(s) failed`);
