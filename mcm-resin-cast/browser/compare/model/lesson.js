/* Compare model: the guided steps that lead into the comparison. Each one names the structures,
   the outcome and the pocket it shows; counts come from data/states/fates.json. */

const LESSON = [
  { label: 'One pocket, three times', pair: 'all three', outcome: 'same', pocket: 'M7-007',
    title: 'The same pocket, found in three structures',
    text: () => 'Each panel shows one structure of MCM. The first two are the inactive pair, without and with the enzyme DDK bound. The third is the active ring. Pocket M7-007 is found in all three. Of the 55 amino acids that line it in any of them, 40 line it in all three. That shared lining is what makes it the same pocket, even though its shape differs.' },
  { label: 'A merge', pair: 'all three', outcome: 'odd 2', pocket: 'M2-002',
    title: 'Two pockets become one in the active ring',
    text: () => 'M2-002 and M2-008 are separate in both inactive structures. In the active ring, the resin between them no longer narrows enough to divide, so they form one pocket. The colors mark which amino acids line each part. The active ring is the only one that differs, which is the pattern a change caused by activation would leave.' },
  { label: 'The same without activation', pair: 'all three', outcome: 'odd 0', pocket: 'M6-003',
    title: 'Inactive structures stand apart too',
    text: counts => `Here the structure that stands apart is 5BK4, an inactive one. The other inactive structure matches the active ring, so activation cannot explain the difference. Such places are common: 5BK4 stands apart in ${counts.apart[0]} and 7P5Z in ${counts.apart[1]}, compared with ${counts.apart[2]} for the active ring. A merge seen only in the active ring is therefore a lead to follow. It does not prove what activation does.` },
  { label: 'A pocket that closes', pair: 'all three', outcome: 'absent', pocket: 'M7-024',
    title: 'One pocket closes in the active ring',
    text: () => 'M7-024 is a small pocket of 5BK4. In 7P5Z its space is part of a larger pocket, M7-002. In the active ring the walls sit closer together, so protein takes up 99% of its space. The pale shape marks where it would be. Pockets under 100 Å³ are left out of the map, but that limit is not what removed this one.' },
  { label: 'All of them', pair: 'all three', outcome: 'odd 2', pocket: null,
    title: '', text: () => '' }
];

export { LESSON };
