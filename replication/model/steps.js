/* Replication lesson model: the steps, in order. The biology and its references
   come from the captions of the full model (replication/full/index.html), and
   for the whole chromosome from chapters 1 to 3 of the defense lecture; change
   them together. guided/controller/guided-controller.js explains the
   format. */

import { buildChromosomeFigure } from '../controller/chromosome-controller.js';

const ref = (text, href) => ({ text, href });
const PAIR = '#actor-mcm1, #actor-mcm1-b, #actor-hept, #actor-hept-b, #actor-occm, #actor-occm-b, #actor-mcm-2, #actor-mcm-2-b, #actor-dh, #actor-dh-b';

const CHROMOSOME = [0, 30, 880, 230];   // the window that holds the whole chromosome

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
    scenes: [{ value: 'one', label: 'Search', clips: [{ key: 'step01', view: [[0, 170], [1, 33], [2, 80], [3, 170]], says: [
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
      { key: 'step03', view: [[0, 190], [1, 250], [3, 220], [6, 180], [7, 180, -33], [8, 210]], says: [
        [0, 'The platform is ready for the first motor.'],
        [1, 'Cdt1 brings in an MCM ring. The ring is open on one side, so the DNA can slip in.'],
        [4, 'The ring docks against ORC with the DNA inside.'],
        [6, 'Cdc6 leaves first, then Cdt1, and the ring closes around the DNA.']] },
      { key: 'step04', view: [[0, 190], [1, 130], [3, 190]], says: [[0, 'A second Cdc6 takes the empty place, which makes room for a second motor.']] },
      { key: 'step05', view: [[0, 210], [1, 317], [2, 290], [3, 250], [4, 230], [8, 180, -33], [9, 230]], says: [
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
    text: ['A kinase is an enzyme that attaches phosphate groups to other proteins. DDK is the one that turns a loaded origin into one that can start. Try the same origin with DDK, without it, and with Rif1 working against it.'],
    sceneLabel: 'DDK',
    scenes: [
      { value: 'on', label: 'With DDK', clips: [{ key: 'step06', view: [[0, 250], [1, 290], [2, 260], [3, 250]], says: [
        [0, 'The loaded pair, with the yellow brake seated across the seam between the rings.'],
        [1, 'DDK arrives. It needs both rings to hold on to, so it acts only on a complete pair.'],
        [3, 'It docks and pushes the brake off its seat.'],
        [4, 'It adds phosphates (gold stars) to both rings. The brake stays off after DDK leaves.']] }] },
      { value: 'off', label: 'Without DDK', clips: [{ key: 'offDDK', view: [[0, 160], [1, 225], [2, 240]], says: [
        [0, 'The next helper, the Sld3-Sld7 clamp, comes in as usual.'],
        [2, 'The brake is still on its seat, in the place the clamp needs.'],
        [3, 'The clamp cannot close. This origin will not start.']] }] },
      { value: 'rif1', label: 'DDK against Rif1', clips: [{ key: 'regRIF1', view: [[0, 250]], says: [
        [0, 'DDK adds phosphates, and Rif1 brings in an enzyme, PP1, that takes them off again. An origin can start only while DDK is ahead.']] }] }
    ],
    parts: [{ ...PARTS.mcm, text: 'The pair of MCM rings. The brake belongs to Mcm4 in one ring and lies across to the other.' },
      { label: 'DDK', sel: '#actor-ddk, .kin', text: 'DDK is two proteins, Cdc7 and Dbf4. Cdc7 attaches the phosphates and Dbf4 finds the target.' },
      { label: 'Rif1-PP1', sel: '.rif1pp1', text: 'Rif1 holds on to PP1, an enzyme that takes phosphates off. It appears in the “DDK against Rif1” drawing.' },
      PARTS.sld3],
    notes: ['If the brake is deleted from Mcm4, yeast can copy its DNA with no DDK at all. That experiment is how the brake was identified.'],
    sources: [
      ref('Hiraga et al. (2014), Rif1 and PP1 reverse the work of DDK', 'https://genesdev.cshlp.org/content/28/4/372'),
      ref('Sheu & Stillman (2010), DDK relieves an inhibitory part of Mcm4', 'https://doi.org/10.1038/nature08647'),
      ref('Deegan et al. (2016), Sld3 reads the marks DDK leaves', 'https://link.springer.com/article/10.15252/embj.201593552')]
  },
  {
    label: 'Assembly',
    headline: 'Helper proteins turn the loaded pair into two working motors',
    text: ['An MCM ring is only part of a motor. Each one needs Cdc45 and a set of four proteins called GINS before it can unzip DNA. Several helpers bring those parts in and then leave.'],
    scenes: [{ value: 'one', label: 'Assembly', clips: [
      { key: 'step07', view: [[0, 250], [1, 88, 72], [2, 160], [3, 200], [4, 240], [6, 250, 14], [7, 250]], says: [
        [0, 'The brake is off and the phosphates are in place.'],
        [1, 'The Sld3-Sld7 clamp comes up from below and closes around the pair.'],
        [6, 'It brings Cdc45, one for each ring.']] },
      { key: 'step08', view: [[0, 250], [1, 190], [4, 250], [5, 270]], says: [
        [0, 'A second kinase now acts: S-CDK, which is active only once the cell commits to copying.'],
        [1, 'S-CDK marks a helper called Sld2.'],
        [4, 'It also marks the free end of Sld3.'],
        [6, 'Both marks are landing sites for the next helper.']] },
      { key: 'step09', view: [[0, 200], [1, 185, -56], [2, 190], [3, 175, 4], [4, 282], [6, 247]], says: [
        [0, 'Sld2 is ready, and so is the clamp.'],
        [2, 'Dpb11 holds on to Sld2 and carries two parts with it: GINS and a DNA polymerase, Pol ε.'],
        [4, 'Dpb11 docks on the mark on Sld3 and delivers GINS to the rings. A second set arrives from below.'],
        [6, 'Each ring now has Cdc45 and GINS. This is the complete motor, called CMG. The helpers let go.']] },
      { key: 'step10', view: [[0, 240], [6, 257]], says: [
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
      { value: 'right', label: 'The right fork', clips: [{ key: 'step11', range: [0, 8], follow: { sel: '#actor-cmg-r', at: 0.62 }, says: [
        [0, 'The two motors have just parted at the origin.'],
        [1, 'The copying machinery joins each one: Pol ε for one strand, Pol α for the other.'],
        [2, 'New DNA (blue) appears behind the motor. One strand is made in a single run.'],
        [5, 'The other strand is made in short pieces, each from its own RNA primer (yellow), because DNA can only be built in one direction.'],
        [8, 'The fork keeps going until it meets one from the next origin, or reaches the end of the chromosome.']] }] },
      { value: 'left', label: 'The left fork', clips: [{ key: 'step11', range: [0, 8], follow: { sel: '#actor-cmg-l', at: 0.38 }, says: [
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
    label: 'Six origins',
    headline: 'The origins on a chromosome share a few proteins',
    text: ['So far you have followed one origin. A chromosome has many, and they do not all start at once. This small model chromosome has six.'],
    scenes: [{ value: 'one', label: 'Map', clips: [
      { key: 'chrLIVE', range: [0, 2], show: [], whole: CHROMOSOME, mark: [[0, ['L1', 'R1', 'CEN']], [1, ['L2', 'R2']], [2, ['L3', 'R3', 'TEL-L', 'TEL-R']]],
        view: [[0, { wide: CHROMOSOME, narrow: [300, 65, 280, 202.6] }], [1, { wide: CHROMOSOME, narrow: [76, 65, 280, 202.6] }], [2, { wide: CHROMOSOME, narrow: [18, 65, 280, 202.6] }]], says: [
          [0, 'L1 and R1 sit on either side of the centromere (CEN), the point where the chromosome is pulled apart when the cell divides.'],
          [1, 'L2 and R2 are further out, one on each arm.'],
          [2, 'L3 and R3 are close to the telomeres (TEL), the two ends of the chromosome.']] },
      { key: 'pools', whole: [13, 24, 880, 230], view: [[0, { wide: [13, 24, 880, 230], narrow: [-60, 20, 340, 246] }], [1, { wide: [13, 24, 880, 230], narrow: [270, 20, 340, 246] }], [2, { wide: [13, 24, 880, 230], narrow: [600, 20, 340, 246] }]], says: [
        [0, 'All six draw on the same small supplies. The first is DDK, which adds the marks an origin needs.'],
        [1, 'The second is Rif1, which takes marks off. Some of it is held at the telomeres.'],
        [2, 'The third is the set of helper proteins that build the motors. There are fewer sets than origins, so origins have to take turns.']] }] }],
    notes: ['When yeast is given more of these proteins, origins that normally start late start early.', 'The number of copies drawn is a choice made for this model. A yeast cell has 16 chromosomes and several hundred origins.'],
    sources: [
      ref('Mantiero et al. (2011), the helper proteins are in short supply', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3243606/'),
      ref('Hafner et al. (2018), telomeres hold Rif1 away from other origins', 'https://doi.org/10.1016/j.celrep.2018.03.113')]
  },
  {
    label: 'DDK’s share',
    headline: 'DDK goes where it is recruited',
    text: ['Each tube is a meter. It fills as DDK adds marks to the origin below it, and at the dashed line the origin has enough to start. Choose a pair of origins and watch the same few minutes.'],
    sceneLabel: 'Origins',
    scenes: [
      { value: 'center', label: 'L1 and R1', clips: [{ key: 'chrLIVE', range: [0, 6], show: ['meters', 'recruit', 'ddk'], whole: CHROMOSOME, mark: [[0, ['L1', 'R1']]],
        view: [[0, { wide: [192, 85, 497, 129.9], narrow: [320, 62, 240, 173.6] }]], says: [
          [0, 'Both meters start empty.'],
          [1, 'The centromere carries a group of proteins called the Ctf19 complex. It brings the largest share of DDK to L1 and R1.'],
          [5, 'With the most DDK, these two meters fill first.']] }] },
      { value: 'arms', label: 'L2 and R2', clips: [{ key: 'chrLIVE', range: [0, 6], show: ['meters', 'recruit', 'ddk'], whole: CHROMOSOME, mark: [[0, ['L2', 'R2']]],
        view: [[0, { wide: CHROMOSOME, narrow: [18, 62, 280, 202.6] }]], says: [
          [0, 'L2 and R2 start empty too.'],
          [1, 'Two proteins, Fkh1 and Fkh2, bring DDK here, but a smaller share.'],
          [5, 'By the time L1 and R1 are ready, these two are about a third full.']] }] },
      { value: 'ends', label: 'L3 and R3', clips: [{ key: 'chrLIVE', range: [0, 6], show: ['meters', 'recruit', 'ddk', 'rif'], whole: CHROMOSOME, mark: [[0, ['L3', 'R3', 'TEL-L', 'TEL-R']]],
        view: [[0, { wide: CHROMOSOME, narrow: [18, 62, 240, 173.6] }]], says: [
          [0, 'L3 and R3 sit near the ends.'],
          [1, 'Nothing brings extra DDK here, and Rif1 (purple), held at the telomere, keeps taking marks off.'],
          [5, 'These two meters fill last.']] }] }
    ],
    parts: [
      { label: 'DDK', sel: '[id^="actor-ddk-"]', text: 'Each spiked circle is one copy of DDK. The model has ten.' },
      { label: 'Rif1', sel: '[id^="actor-rif-"], [id^="fx-rif1-"]', text: 'Each purple circle is one copy of Rif1 with its partner PP1. It appears in the “L3 and R3” drawing.' }],
    sources: [
      ref('Natsume et al. (2013), the centromere recruits DDK', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3679449'),
      ref('Fang et al. (2017), Fkh1 and Fkh2 recruit DDK', 'https://genesdev.cshlp.org/content/31/23-24/2405'),
      ref('Mattarocci et al. (2014), Rif1 counteracts DDK', 'https://www.cell.com/cell-reports/fulltext/S2211-1247(14)00188-0')]
  },
  {
    label: 'The order',
    headline: 'Origins start in order, from the centromere outward',
    text: ['Copying begins when the first meters reach the line. Each origin that starts sends out two forks, and the copied stretch (blue) grows between them.'],
    scenes: [{ value: 'one', label: 'Copying', clips: [{ key: 'chrLIVE', range: [6, 40], show: ['meters', 'forks'], whole: CHROMOSOME,
      mark: [[6, ['L1', 'R1']], [14, ['L2', 'R2']], [22, ['R3']], [27, ['L3']], [33, []]],
      view: [[6, { wide: [192, 85, 497, 129.9], narrow: [300, 65, 280, 202.6] }], [12, { wide: CHROMOSOME, narrow: [76, 65, 280, 202.6] }], [20, { wide: CHROMOSOME, narrow: [585, 65, 280, 202.6] }],
        [27, { wide: CHROMOSOME, narrow: [18, 65, 280, 202.6] }], [34, { wide: CHROMOSOME, narrow: [300, 65, 280, 202.6] }]], says: [
        [6, 'The meters at L1 and R1 are about to reach the line.'],
        [7, 'L1 and R1 start first. Forks leave in both directions.'],
        [12, 'DDK that has finished there moves to the origins still waiting, so their meters fill faster.'],
        [15, 'About 10 minutes in, L2 and R2 start.'],
        [20, 'R3 is almost ready, but a fork from R2 is already on its way.'],
        [26, 'The fork gets there first and copies R3, motors and all. R3 cannot start now, and it does not need to.'],
        [27, 'L3, at the other end, reached its line just in time. It starts late, at about 24 minutes.'],
        [34, 'The last gaps close where forks meet.'],
        [40, 'The whole chromosome is copied, by five origins out of six.']] }] }],
    notes: ['Motors are loaded only before copying begins, so an origin that has been copied cannot start until the next cell cycle. That is how the cell avoids copying any stretch twice.',
      'The minutes are the model’s own. The order follows published experiments.'],
    sources: [
      ref('Natsume et al. (2013), early copying beside centromeres', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3679449'),
      ref('Hiraga et al. (2014), Rif1 and the timing of copying', 'https://genesdev.cshlp.org/content/28/4/372')]
  },
  {
    label: 'Try it',
    headline: 'Change the cell, and the order changes',
    text: ['This graph is the same chromosome, with time running down the page. Start with the normal cell, which you have just watched, then take a protein away. Each run is computed when you press the button.'],
    figure: buildChromosomeFigure,
    sources: [
      ref('Mantiero et al. (2011), the helper proteins are in short supply', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3243606/'),
      ref('Mattarocci et al. (2014), Rif1 counteracts DDK', 'https://www.cell.com/cell-reports/fulltext/S2211-1247(14)00188-0'),
      ref('Hardy et al. (1997), the mutation that bypasses DDK', 'https://doi.org/10.1073/pnas.94.7.3151'),
      ref('Hoang et al. (2007), origin use without DDK', 'https://www.tandfonline.com/doi/abs/10.1128/MCB.00997-07')]
  }
];

export { STEPS };
