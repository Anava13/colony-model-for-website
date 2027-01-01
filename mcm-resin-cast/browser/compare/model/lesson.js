/* Compare model: the guided steps that lead into the comparison. Each one names the structures,
   the outcome and the pocket it shows. The last entry is where the Explorer starts, and the lesson never shows it. Counts come from data/states/fates.json. */

const LESSON = [
  { label: 'One pocket, three times', pair: 'all three', outcome: 'same', pocket: 'M7-007',
    title: 'The same pocket, found in three structures',
    text: () => 'Each panel shows one structure of MCM. The inactive double hexamer (5BK4) and the DDK-bound double hexamer (7P5Z) are the form that waits on the DNA. The active single hexamer (3JC5) is the form that moves along it. Pocket M7-007 is found in all three. Of the 55 amino acids that line it in any of them, 40 line it in all three. That shared lining is what makes it the same pocket, even though its shape differs.' },
  { label: 'A merge', pair: 'all three', outcome: 'odd 2', pocket: 'M2-002',
    title: 'A merge is a change in geometry',
    text: () => 'M2-002 and M2-008 are separate in the inactive double hexamer (5BK4) and in the DDK-bound one (7P5Z). In the active single hexamer (3JC5), the passage between them no longer narrows enough to divide, so the cast counts one pocket. A split is the reverse: as MCM changes shape, a passage narrows and pinches one pocket into two. The cast catches these changes in geometry. They say nothing about what a pocket does. The colors mark which amino acids line each part.' },
  { label: 'Any structure can differ', pair: 'all three', outcome: 'odd 0', pocket: 'M6-003',
    title: 'Each structure differs somewhere',
    text: counts => `Here the inactive double hexamer (5BK4) is the one that differs, while the DDK-bound double hexamer (7P5Z) matches the active single hexamer (3JC5). Such places turn up in every structure: the inactive double hexamer differs alone in ${counts.apart[0]}, the DDK-bound one in ${counts.apart[1]} and the active single hexamer in ${counts.apart[2]}. The two double hexamers therefore differ from each other too, although both are the inactive form. Small shifts in shape are enough to divide a pocket or join two.` },
  { label: 'A pocket that closes', pair: 'all three', outcome: 'absent', pocket: 'M7-024',
    title: 'One pocket closes in the active single hexamer',
    text: () => 'M7-024 is a small pocket of the inactive double hexamer (5BK4). In the DDK-bound double hexamer (7P5Z) its space is part of a larger pocket, M7-002. In the active single hexamer (3JC5) the walls sit closer together, so protein takes up 99% of its space. The pale shape marks where it would be. Pockets under 100 Å³ are left out of the map, but that limit is not what removed this one.' },
  { label: 'All of them', pair: 'all three', outcome: 'odd 2', pocket: null,
    title: '', text: () => '' }
];

export { LESSON };
