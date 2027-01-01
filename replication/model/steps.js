/* Replication lesson model: the steps, in order. The biology and its references
   come from the captions of the full model (replication/full/index.html);
   change them together. guided/controller/guided-controller.js explains the
   format. */

import { buildChromosomeFigure } from '../controller/chromosome-controller.js';

const ref = (text, href) => ({ text, href });
const PAIR = '#actor-mcm1, #actor-mcm1-b, #actor-hept, #actor-hept-b, #actor-occm, #actor-occm-b, #actor-mcm-2, #actor-mcm-2-b, #actor-dh, #actor-dh-b';

const PARTS = {
  orc: { label: 'ORC', sel: '#actor-orc, #actor-search', text: 'ORC is the origin recognition complex: six proteins, numbered 1 to 6. It finds the origin and stays there as a loading platform.' },
  mcm: { label: 'MCM ring', sel: PAIR, text: 'Each ring is six proteins, Mcm2 to Mcm7. You see it from the side, so some numbers sit behind the others. It is the motor that will unzip the DNA.' },
  sld3: { label: 'Sld3-Sld7', sel: '#actor-sld3, #actor-sld3-b', text: 'Sld3 and Sld7 clamp around the pair of rings. They can only close once the brake is out of the way.' },
  cdc45: { label: 'Cdc45', sel: '#actor-cdc45l, #actor-cdc45r, #actor-cmg-l, #actor-cmg-r, #actor-cmg-l-b, #actor-cmg-r-b', text: 'Cdc45 is one of the two parts a ring needs to become a working motor. One goes to each ring.' }
};

const STEPS = [
  {
    label: 'The site',
    headline: 'Copying starts at marked sites called origins',
    text: ['A cell copies its DNA from many starting points at once. In baker’s yeast each one is marked by a short sequence, the ARS. The genome has over 12,000 stretches that look like the core of that sequence, and about 400 of them are used.'],
    scenes: [{ value: 'one', label: 'Search', clips: [{ key: 'step01', view: [[0, 170], [1, 0], [2, 80], [3, 170]], says: [
      [0, 'An origin (purple) in a gap between nucleosomes, the spools that DNA is wound on.'],
      [1, 'ORC, a ring of six proteins, binds the DNA and moves along it in search of the sequence.'],
      [4, 'At the origin it locks on.'],
      [5, 'ORC bends the DNA and lets it relax again. It holds its place, but it cannot load anything yet.']] }] }],
    parts: [PARTS.orc],
    sources: [
      ref('Bell & Stillman (1992), the discovery of ORC', 'https://doi.org/10.1038/357128a0'),
      ref('Nieduszynski et al. (2006), which matching sequences are origins', 'https://genesdev.cshlp.org/content/20/14/1874.short')]
  },
  {
    label: 'Loading',
    headline: 'Two ring-shaped motors are loaded before copying is allowed',
    text: ['The motor that unzips DNA is a ring called MCM. The cell puts a pair of them on each origin well before it needs them, in the part of the cell cycle when copying is switched off.'],
    scenes: [{ value: 'one', label: 'Loading', clips: [
      { key: 'step02', view: [[0, 170], [1, 120], [4, 170]], says: [
        [0, 'ORC waits at the origin with a gap in its ring.'],
        [1, 'Cdc6 arrives and fills the gap. The DNA is now held inside a closed ring.']] },
      { key: 'step03', view: [[0, 190], [1, 270], [2, 250], [3, 230]], says: [
        [0, 'The platform is ready for the first motor.'],
        [1, 'Cdt1 brings in an MCM ring. The ring is open on one side, so the DNA can slip in.'],
        [4, 'The ring docks against ORC with the DNA inside.'],
        [6, 'Cdc6 leaves first, then Cdt1, and the ring closes around the DNA.']] },
      { key: 'step04', view: [[0, 190], [1, 130], [3, 190]], says: [[0, 'A second Cdc6 takes the empty place, which makes room for a second motor.']] },
      { key: 'step05', view: [[0, 220], [1, 340], [2, 320], [3, 270], [4, 240]], says: [
        [0, 'The platform is ready again.'],
        [1, 'A second ring comes in facing the first.'],
        [4, 'The two rings meet head to head.'],
        [7, 'Cdc6 and Cdt1 leave. ORC stays on the DNA but has finished its job here.'],
        [10, 'The pair is loaded and idle. The yellow piece of Mcm4, marked NSD, is a brake that keeps it that way.']] }] }],
    parts: [PARTS.orc, { label: 'Cdc6', sel: '#fx-cdc6, #actor-cdc6in, #actor-cdc6out, #actor-cdc6out2, #actor-orc', text: 'Cdc6 (the teal triangle) completes the ORC ring. It is used once for each motor that is loaded.' }, PARTS.mcm],
    sources: [
      ref('Remus et al. (2009), the rings load as a pair', 'https://www.cell.com/fulltext/S0092-8674(09)01303-8'),
      ref('Ticau et al. (2015), watching single rings load', 'https://www.cell.com/cell/fulltext/S0092-8674(15)00265-2')]
  },
  {
    label: 'The switch',
    headline: 'One kinase, DDK, releases the brake on the motors',
    text: ['A kinase is an enzyme that attaches phosphate groups to other proteins. DDK is the one that turns a loaded origin into one that can start. Try the same origin with DDK and without it.'],
    sceneLabel: 'DDK',
    scenes: [
      { value: 'on', label: 'With DDK', clips: [{ key: 'step06', view: [[0, 250], [1, 310], [2, 280], [3, 260]], says: [
        [0, 'The loaded pair, with the yellow brake seated across the seam between the rings.'],
        [1, 'DDK arrives. It needs both rings to hold on to, so it acts only on a complete pair.'],
        [3, 'It docks and pushes the brake off its seat.'],
        [4, 'It adds phosphates (gold stars) to both rings. The brake stays off after DDK leaves.']] }] },
      { value: 'off', label: 'Without DDK', clips: [{ key: 'offDDK', view: [[0, 170], [1, 200], [2, 230], [3, 250]], says: [
        [0, 'The next helper, the Sld3-Sld7 clamp, comes in as usual.'],
        [2, 'The brake is still on its seat, in the place the clamp needs.'],
        [3, 'The clamp cannot close. This origin will not start.']] }] }
    ],
    parts: [{ ...PARTS.mcm, text: 'The pair of MCM rings. The brake belongs to Mcm4 in one ring and lies across to the other.' },
      { label: 'DDK', sel: '#actor-ddk', text: 'DDK is two proteins, Cdc7 and Dbf4. Cdc7 attaches the phosphates and Dbf4 finds the target. It appears in the “With DDK” drawing.' },
      PARTS.sld3],
    notes: ['If the brake is deleted from Mcm4, yeast can copy its DNA with no DDK at all. That experiment is how the brake was identified.'],
    sources: [
      ref('Sheu & Stillman (2010), DDK relieves an inhibitory part of Mcm4', 'https://doi.org/10.1038/nature08647'),
      ref('Deegan et al. (2016), Sld3 reads the marks DDK leaves', 'https://link.springer.com/article/10.15252/embj.201593552')]
  },
  {
    label: 'Assembly',
    headline: 'Helper proteins turn the loaded pair into two working motors',
    text: ['An MCM ring is only part of a motor. Each one needs Cdc45 and a set of four proteins called GINS before it can unzip DNA. Several helpers bring those parts in and then leave.'],
    scenes: [{ value: 'one', label: 'Assembly', clips: [
      { key: 'step07', view: [[0, 250], [1, 80], [2, 150], [3, 210], [4, 240], [6, 270]], says: [
        [0, 'The brake is off and the phosphates are in place.'],
        [1, 'The Sld3-Sld7 clamp comes up from below and closes around the pair.'],
        [6, 'It brings Cdc45, one for each ring.']] },
      { key: 'step08', view: [[0, 250], [1, 200], [4, 270], [5, 290]], says: [
        [0, 'A second kinase now acts: S-CDK, which is active only once the cell commits to copying.'],
        [1, 'S-CDK marks a helper called Sld2.'],
        [4, 'It also marks the free end of Sld3.'],
        [6, 'Both marks are landing sites for the next helper.']] },
      { key: 'step09', view: [[0, 200], [4, 330], [5, 300], [6, 270]], says: [
        [0, 'Sld2 is ready, and so is the clamp.'],
        [2, 'Dpb11 holds on to Sld2 and carries two parts with it: GINS and a DNA polymerase, Pol ε.'],
        [4, 'Dpb11 docks on the mark on Sld3 and delivers GINS to the rings. A second set arrives from below.'],
        [6, 'Each ring now has Cdc45 and GINS. This is the complete motor, called CMG. The helpers let go.']] },
      { key: 'step10', view: [[0, 270]], says: [
        [0, 'Two complete motors sit face to face, still around double-stranded DNA.'],
        [1, 'Mcm10 binds and starts them.'],
        [3, 'The DNA between them comes apart (orange).'],
        [6, 'The motors have moved past each other, each around a single strand. Mcm10 leaves.']] }] }],
    parts: [PARTS.sld3, PARTS.cdc45,
      { label: 'GINS and Pol ε', sel: '#actor-ginsfree, #actor-ginsfree2, #actor-polefree, #actor-polefree2, #actor-cmg-l, #actor-cmg-r, #actor-cmg-l-b, #actor-cmg-r-b', text: 'GINS closes the gap in the ring’s side and holds Cdc45 in place. Pol ε is the polymerase that will copy one of the two strands.' }],
    sources: [
      ref('Yeeles et al. (2015), rebuilding the start of copying from purified proteins', 'https://doi.org/10.1038/nature14285'),
      ref('Douglas et al. (2018), how the pair becomes two motors', 'https://www.nature.com/articles/nature25787')]
  },
  {
    label: 'Two forks',
    headline: 'The two motors leave in opposite directions',
    text: ['Each motor unzips the DNA ahead of it, and polymerases copy both strands behind it. The place where the strands come apart is called a fork. One origin makes two.'],
    sceneLabel: 'Follow',
    scenes: [
      { value: 'right', label: 'The right fork', clips: [{ key: 'step11', follow: { sel: '#actor-cmg-r', at: 0.62 }, says: [
        [0, 'The two motors have just parted at the origin.'],
        [1, 'The copying machinery joins each one: Pol ε for one strand, Pol α for the other.'],
        [2, 'New DNA (blue) appears behind the motor. One strand is made in a single run.'],
        [5, 'The other strand is made in short pieces, each from its own RNA primer (yellow), because DNA can only be built in one direction.'],
        [8, 'The fork keeps going until it meets one from the next origin, or reaches the end of the chromosome.']] }] },
      { value: 'left', label: 'The left fork', clips: [{ key: 'step11', follow: { sel: '#actor-cmg-l', at: 0.38 }, says: [
        [0, 'The two motors have just parted at the origin.'],
        [1, 'The left fork carries the same machinery as the right one, reversed.'],
        [2, 'New DNA (blue) appears behind the motor. One strand is made in a single run.'],
        [5, 'The strand made in pieces is now the other one, because this fork runs the opposite way.'],
        [8, 'ORC is still at the origin, where it started. The forks have left it behind.']] }] }
    ],
    parts: [
      { label: 'Motor (CMG)', sel: '#actor-cmg-l, #actor-cmg-r, #actor-cmg-l-b, #actor-cmg-r-b', text: 'The MCM ring with Cdc45 and GINS. It moves along one strand and pushes the other aside.' },
      { label: 'Pol ε', sel: '#actor-pole-l, #actor-pole-r', text: 'Pol ε rides on the motor and makes the strand that is copied in one run.' },
      { label: 'Pol α', sel: '#actor-pola-l, #actor-pola-r', text: 'Pol α lays down the primer that starts each short piece on the other strand.' },
      { label: 'RPA', sel: '#actor-rpa-l, #actor-rpa-r', text: 'RPA coats single-stranded DNA until it is copied.' }],
    notes: ['At the end of a chromosome the last of those short pieces cannot be finished. The Telomere Model begins there.'],
    sources: [
      ref('Pursell et al. (2007), Pol ε copies the leading strand', 'https://www.science.org/doi/abs/10.1126/science.1144067')]
  },
  {
    label: 'Chromosome',
    headline: 'Without DDK, chance decides where copying starts',
    text: ['A chromosome has many origins, and they share a limited supply of DDK and helper proteins. This is a simulation of a small chromosome with six origins. Time runs down the page. Each run is computed when you press the button.'],
    figure: buildChromosomeFigure,
    sources: [
      ref('Mantiero et al. (2011), the helper proteins are in short supply', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3243606/'),
      ref('Mattarocci et al. (2014), Rif1 counteracts DDK', 'https://www.cell.com/cell-reports/fulltext/S2211-1247(14)00188-0'),
      ref('Hardy et al. (1997), the mutation that bypasses DDK', 'https://doi.org/10.1073/pnas.94.7.3151'),
      ref('Hoang et al. (2007), origin use without DDK', 'https://www.tandfonline.com/doi/abs/10.1128/MCB.00997-07')]
  }
];

export { STEPS };
