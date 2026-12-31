/* Browser model: the guided steps. Each one names a pocket by its persistent ID, the
   structure to show it from, and a partner where it has one. A step on a feature that spans
   several subunits shows many pockets at once, so it names the feature and no pocket. */

const GUIDE = [
  { label: 'A pocket', entry: '5BK4', id: 'M3-001', partner: null,
    title: 'A pocket is the space inside a hollow',
    text: 'The colored shape is the resin that filled one hollow of the ring, so a dent on its inner side matches a bulge on the protein. This pocket, M3-001, is the largest of the inactive double hexamer (5BK4). Its volume is 23,071 Å³, enough space for some 770 water molecules. The left picture shows the pocket on the whole ring. The right picture shows it alone, from the same angle.' },
  { label: 'Where it ends', entry: '5BK4', id: 'M2-010', partner: null,
    title: 'The resin ends where the ball stops',
    text: 'A hollow is open on one side, so the cast needs a rule for where to stop. This one ends where the rolling ball from step 8 stops. The stopping point forms the outer face of the pocket, drawn pale because it does not carry the shape of the protein. It makes up a fifth of the surface of this pocket, M2-010. Neighboring pockets are divided where the resin between them narrows.' },
  { label: 'A partner in a pocket', entry: '3JC5', id: 'M2-005', partner: 'Cdc45',
    title: 'Cdc45 reaches into a pocket of the active single hexamer',
    text: 'The active single hexamer (3JC5) is one ring of the double hexamer after the two separate, with the partner proteins Cdc45 and GINS attached. Cdc45 was solved in place on this ring, so it is drawn where that structure puts it. Of its atoms, 121 fall inside pocket M2-005, equal to about fifteen amino acids. They come within 4 Å of 53% of the amino acids lining the pocket, most of which belong to Mcm5. No other partner shown here places as many atoms in a single pocket. The map shows that Cdc45 sits in this pocket, but it does not measure which contacts hold Cdc45 on the ring.' },
  { label: 'All of them', entry: '5BK4', id: 'M2-001', partner: null,
    title: 'Browse the pockets',
    text: 'Choose a structure above, then a subunit, then a pocket from the list or the left picture.' }
];

const FEATURE_GUIDE = [
  { label: 'The gap', entry: '5BK4', feature: 'gap',
    title: 'One gap between the two rings, seven pockets',
    text: 'In the inactive double hexamer (5BK4), the two rings lean apart on one side, which leaves a gap between them. The left picture shows that gap as one shape. The resin inside it narrows in several places, so the cast divides it into the seven pockets in the right picture. Each name under that picture hides its pocket, which shows where the pieces meet. The buttons below open any of the seven alone.' },
  { label: 'The side channel', entry: '5BK4', feature: 'channel',
    title: 'One side channel around the ring, fifteen pockets',
    text: 'Each ring has two tiers. Papers use the name side channel for the openings between them, whereas the cast measures the whole space that runs around the ring there. The left picture shows the channel on both rings of the inactive double hexamer (5BK4). The right picture shows the fifteen pockets that hold it on ring 1, which all six subunits help to line. The largest share, 18%, lies in M3-001, the pocket that opened part 2. That pocket also reaches past the channel, so its shape on the right is larger than its share.' },
  { label: 'On the active ring', entry: '3JC5', feature: 'channel',
    title: 'The active single hexamer keeps its side channel',
    text: 'The active single hexamer (3JC5) is one ring, so it has one side channel, which passes all the way around. The channel holds 30,995 Å³, compared with 31,539 Å³ on ring 1 of the inactive double hexamer. The ring has a different shape here, so its space narrows in different places. The cast divides this channel into seventeen pockets.' },
  { label: 'Both features', entry: '5BK4', feature: 'gap',
    title: 'Browse both features',
    text: 'Choose a feature from the list, then a structure above it, then one of the pockets.' }
];

export { GUIDE, FEATURE_GUIDE };
