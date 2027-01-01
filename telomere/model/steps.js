/* Telomere lesson model: the steps, in order. The biology and its references
   come from the captions of the full model (telomere/full/index.html); change
   them together. guided/controller/guided-controller.js explains the format. */

const ref = (text, href) => ({ text, href });

const PARTS = {
  rap1: { label: 'Rap1', sel: '.rap1', text: 'Rap1 binds the double-stranded repeats, about one for every 18 base pairs. It carries Rif1 and Rif2, and the more of them there are, the longer the telomere.' },
  ku: { label: 'Ku', sel: '#actor-ku', text: 'Ku is a ring that sits where the double strand ends. It holds back the enzyme Exo1, which would otherwise chew the end away.' },
  rpa: { label: 'RPA', sel: '.rpa', text: 'RPA coats any single-stranded DNA in the cell. It does not read the sequence.' },
  cdc13: { label: 'Cdc13', sel: '#actor-cdc13', text: 'Cdc13 binds the single-stranded telomere sequence and no other. It is the landing site for telomerase.' }
};

const STEPS = [
  {
    label: 'Two ends',
    headline: 'Copying a chromosome leaves two different ends',
    text: ['A telomere is the repeated sequence that finishes a chromosome. In baker’s yeast it is a few hundred base pairs of DNA with a G-rich strand (gold) and a C-rich strand (blue). When the cell copies its DNA, one strand is made in a single run and the other in short pieces, so the two new ends do not match.'],
    sceneLabel: 'Which copy?',
    scenes: [
      { value: 'leading', label: 'Made in one run', clips: [{
        key: 'step01', view: [[0, 0], [2, 60], [3, 140], [4, 220], [5, 297], [6, 370], [7, 440], [8, 330]],
        says: [[0, 'The copying machinery arrives at the telomere, reading the blue strand.'],
               [1, 'It builds the gold strand without stopping. Rap1 binds each stretch as soon as it is double-stranded.'],
               [7, 'The machinery runs off the end of the chromosome.'],
               [8, 'Both strands stop at the same place. This end is blunt: there is no single-stranded tail.']] }] },
      { value: 'lagging', label: 'Made in pieces', clips: [{
        key: 'lag01', view: [[0, 0], [4, 50], [5, 110], [7, 230], [9, 330], [11, 108], [15, 475]],
        says: [[0, 'The other strand can only be copied backward, one short piece at a time.'],
               [1, 'Each piece starts from a short RNA primer, and a polymerase fills the gap back to the piece before.'],
               [9, 'The last primer lands at the tip of the chromosome.'],
               [11, 'Rad27 removes the primers, DNA fills the gaps, and Cdc9 seals the pieces together.'],
               [15, 'The last primer is removed too, and there is nothing beyond it to fill the gap from.'],
               [16, 'The gold strand sticks out as a single-stranded tail. This is the end-replication problem: the new strand is shorter than the one it copied.']] }] }
    ],
    parts: [PARTS.rap1, PARTS.ku],
    sources: [
      ref('Parenteau & Wellinger (2002), the two ends are processed differently', 'https://academic.oup.com/genetics/article-abstract/162/4/1583/6049997')]
  },
  {
    label: 'Trimming',
    headline: 'Trimming gives both ends the same single-stranded tail',
    text: ['Telomerase can only extend a single-stranded tail. The blunt end has none and the other end has a short one, so the cell cuts the blue strand back at both.'],
    sceneLabel: 'Which end?',
    scenes: [
      { value: 'blunt', label: 'Blunt end', clips: [
        { key: 'step02', view: [[0, 0]], says: [[0, 'Cutting waits for the right time in the cell cycle. The kinase Cdk1 switches on a helper called Sae2.']] },
        { key: 'step02', view: [[0, 330]], says: [[0, 'The MRX complex (Mre11, Rad50, Xrs2) sits on the blunt end. Sae2 prompts Mre11 to cut the blue strand a little way in.']] },
        { key: 'step03', view: [[0, 330], [3, 316]], says: [
          [0, 'The cut gives other enzymes a place to start.'],
          [1, 'Mre11 removes the piece between the cut and the tip.'],
          [3, 'Exo1 and Sgs1-Dna2 chew the blue strand in the other direction, into the chromosome. RPA coats the gold strand as it is exposed.']] },
        { key: 'step04', view: [[0, 320]], says: [[0, 'Cdc13 recognizes the telomere sequence and takes over from RPA next to Ku. Both ends now look like this.']] }] },
      { value: 'tailed', label: 'End with a tail', clips: [
        { key: 'lag03', view: [[0, 330], [3, 316]], says: [
          [0, 'This end already has a short tail, so nothing has to be cut first. MRX brings in the trimming enzymes.'],
          [2, 'MRX leaves. Exo1 and Sgs1-Dna2 chew back the blue strand, and RPA coats the gold strand as it is exposed.']] },
        { key: 'step04', view: [[0, 320]], says: [[0, 'Cdc13 recognizes the telomere sequence and takes over from RPA next to Ku. Both ends now look like this.']] }] }
    ],
    parts: [PARTS.ku, PARTS.rpa, PARTS.cdc13, { label: 'MRX', sel: '#actor-mrx', text: 'MRX is Mre11, Rad50 and Xrs2. At the blunt end it makes the first cut. At both ends it brings in the enzymes that do the rest.' }],
    sources: [
      ref('Wellinger et al. (1996), the tail appears late in S phase', 'https://www.cell.com/fulltext/S0092-8674(00)81120-4')]
  },
  {
    label: 'Length check',
    headline: 'Short telomeres are the ones chosen for lengthening',
    text: ['Most telomeres are left alone in a given cell division. The cell measures each one by how many Rap1 molecules it holds, because each Rap1 brings Rif2, and Rif2 blocks the signal that calls telomerase.'],
    sceneLabel: 'Telomere length',
    scenes: [
      { value: 'short', label: 'Short telomere', clips: [{ key: 'step05', view: [[0, 275]], says: [
        [0, 'Three Rap1 molecules carry little Rif2, so MRX stays at the end.'],
        [1, 'Two kinases act here. Cdk1 puts a phosphate (P) on Cdc13, and Tel1 joins MRX.'],
        [2, 'The marked Cdc13 can now recruit telomerase. The drawing shows the kinases one after the other; experiments have not established their order.']] }] },
      { value: 'long', label: 'Long telomere', clips: [{ key: 'offB', view: [[0, 385]], says: [
        [0, 'Five Rap1 molecules carry more Rif2. Rif2 takes the spot on Rad50 that Xrs2 needs, so Tel1 is not recruited. Cdc13 stays unmarked and telomerase is not called.']] }] }
    ],
    parts: [PARTS.rap1, PARTS.cdc13, { label: 'MRX', sel: '#actor-mrx', text: 'MRX is where the decision is made. Xrs2 recruits Tel1 when it can hold on to Rad50, and Rif2 competes for the same place.' }],
    sources: [
      ref('Teixeira et al. (2004), short telomeres are extended more often', 'https://doi.org/10.1016/S0092-8674(04)00334-4'),
      ref('Roisné-Hamelin et al. (2021), how Rif2 inhibits MRX', 'https://www.nature.com/articles/s41467-021-23035-w'),
      ref('Li et al. (2009), Cdk1 marks Cdc13', 'https://www.cell.com/fulltext/S0092-8674(08)01502-X')]
  },
  {
    label: 'Lengthening',
    headline: 'Telomerase adds about 40 nucleotides in one visit',
    text: ['Telomerase carries its own template, an RNA called TLC1. It copies that template onto the end of the gold strand over and over, which replaces sequence that copying and trimming took away.'],
    scenes: [{ value: 'one', label: 'One visit', clips: [{ key: 'step06', follow: { sel: '#actor-tel', at: 0.63 }, says: [
      [0, 'Telomerase docks at the tip. Its Est1 subunit holds on to Cdc13.'],
      [1, 'It copies its template onto the end of the gold strand: one new repeat.'],
      [2, 'It shifts forward and copies the same template again. RPA coats the repeat behind it.'],
      [3, 'The cycle repeats. Each new repeat becomes the landing place for the next.'],
      [5, 'Four blocks stand for the whole visit. In real cells the average is about 40 nucleotides, and the number varies from one telomere to the next.']] }] }],
    parts: [
      { label: 'Telomerase', sel: '#actor-tel', text: 'Telomerase is a protein and RNA machine. Est2 builds the DNA, TLC1 is the RNA template, and Est1 makes the contact with Cdc13.' },
      { ...PARTS.cdc13, text: 'Cdc13 binds DNA about 800 times more tightly than it binds Est1. It stays on the end while telomerase comes and goes.' },
      PARTS.rpa, PARTS.ku],
    sources: [
      ref('Singer & Gottschling (1994), the RNA template of yeast telomerase', 'https://www.science.org/doi/abs/10.1126/science.7545955'),
      ref('Teixeira et al. (2004), how much is added to each telomere', 'https://doi.org/10.1016/S0092-8674(04)00334-4')]
  },
  {
    label: 'Second strand',
    headline: 'Telomerase is removed, then the other strand is filled in',
    text: ['Telomerase only extends the gold strand. The blue strand still has to be copied to match, and the cell takes telomerase off before that starts.'],
    scenes: [{ value: 'one', label: 'Fill-in', clips: [
      { key: 'step07', view: [[0, 540]], says: [[0, 'Pif1 peels the RNA template off the new DNA, and Ipl1 breaks the contact between Est1 and that RNA. Telomerase comes off.']] },
      { key: 'step08', view: [[0, 540], [7, 527], [8, 484], [9, 440], [10, 540]], says: [
        [0, 'Stn1 and Ten1 join a Cdc13 at the tip. The three together are called CST.'],
        [2, 'Stn1 and Ten1 cover the place where Est1 would bind, so telomerase cannot come back. CST brings in the polymerase that makes the blue strand.'],
        [4, 'The polymerase works back toward the older blue strand and pushes RPA off as it goes.'],
        [10, 'The gap is closed. Cdc13, Stn1 and Ten1 keep hold of the short tail that is left.']] }] }],
    parts: [PARTS.ku,
      { label: 'CST', sel: '#actor-cst', text: 'CST is Cdc13, Stn1 and Ten1. It ends the work of telomerase and brings in the polymerase for the blue strand.' },
      { label: 'Polymerase α', sel: '#actor-pola', text: 'DNA polymerase α-primase lays a short primer and extends it with DNA. It is the same enzyme that starts each piece in step 1.' }],
    sources: [
      ref('Boulé & Zakian (2007), Pif1 unwinds RNA from DNA', 'https://academic.oup.com/nar/article/35/17/5809/2402434'),
      ref('Shen et al. (2014), how telomerase is released', 'https://www.nature.com/articles/ncomms6312'),
      ref('Grossi et al. (2004), the contact between CST and the polymerase', 'https://doi.org/10.1101/gad.300004')]
  },
  {
    label: 'Capped',
    headline: 'Three protein systems keep the end from looking like broken DNA',
    text: ['A cell treats a loose DNA end as damage: it stops dividing and tries to join the end to another. A chromosome end is a loose DNA end too, so it has to be covered. Three sets of proteins do this, each on a different part of the telomere.'],
    scenes: [{ value: 'one', label: 'At rest', clips: [{ key: 'step09', view: [[0, 540]], says: [
      [0, 'The finished telomere. Rap1 covers the double strand, Ku sits where it ends, and CST covers the tail. The readout at the top lists the same three. Press a name to find each one.']] }] }],
    parts: [
      { label: 'Rap1', sel: '.rap1', text: 'Rap1 covers the double-stranded repeats. It keeps the end from being joined to another chromosome.' },
      { label: 'Ku', sel: '#actor-ku', text: 'Ku sits where the double strand ends. It keeps enzymes from chewing the end away.' },
      { label: 'CST', sel: '#actor-cst', text: 'CST covers the single-stranded tail. It keeps RPA off, and RPA is what would set off the damage alarm.' }],
    notes: ['Length and protection are different measurements. A telomere can be short and still covered, or near its normal length and exposed, as the next step shows.'],
    sources: [
      ref('Wellinger (2009), CST and telomere maintenance', 'https://www.cell.com/AJHG/fulltext/S1097-2765(09)00736-9'),
      ref('Wellinger (2010), what happens when the cap comes off', 'https://www.sciencedirect.com/science/article/pii/S0014579310005260')]
  },
  {
    label: 'Break it',
    headline: 'Each missing part fails in its own way',
    text: ['Yeast geneticists worked out what each part does by taking it away. Choose a part to remove and watch what happens to the end. The readout at the top of the drawing tracks the three parts of the cap.'],
    sceneLabel: 'Remove',
    scenes: [
      { value: 'cst', label: 'CST', clips: [{ key: 'offC', follow: { sel: '#actor-ku', at: 0.55 }, view: [[15, 400], [16, 430], [17, 522]], says: [
        [0, 'The capped end, before anything is removed.'],
        [1, 'CST is lost, and the tail is uncovered.'],
        [3, 'Exo1 chews the blue strand inward and nothing stops it. RPA coats the gold strand left behind.'],
        [10, 'The chewing runs past the last repeat, into the chromosome itself (gray).'],
        [15, 'The long RPA-coated strand sets off the damage alarm: Mec1, then Rad9, then Rad53. The cell stops dividing.']] }] },
      { value: 'rap1', label: 'Rap1', clips: [{ key: 'offD', view: [[0, 200], [3, 540], [7, 488], [8, 540], [9, 428]], says: [
        [0, 'Rap1 keeps the enzymes that join broken DNA away from the repeats.'],
        [1, 'Rap1 is destroyed. The repeats themselves are still there.'],
        [3, 'The blue strand is trimmed a little. The trimming stays inside the repeats and no alarm goes off.'],
        [7, 'MRX binds the exposed end.'],
        [8, 'A second unprotected telomere is nearby.'],
        [9, 'The repair enzymes join the two. The fused chromosome has two centromeres, and the next division can tear it apart.']] }] },
      { value: 'ku', label: 'Ku', clips: [{ key: 'offE', view: [[0, 540], [6, 518], [7, 462], [8, 422], [9, 390], [10, 350], [11, 310], [12, 292], [13, 540], [14, 430], [16, 533]], says: [
        [0, 'The capped end, before anything is removed.'],
        [1, 'Ku is lost from the edge of the double strand.'],
        [3, 'Exo1 chews the blue strand back slowly. CST still holds the tip, so most ends recover from this state.'],
        [14, 'At 37 °C these cells do worse: the exposed strand sets off the alarm and they stop dividing.']] }] },
      { value: 'telomerase', label: 'Telomerase', clips: [{ key: 'offA', follow: { sel: '#actor-ku', at: 0.6 }, view: [[11, 400]], says: [
        [0, 'The cap is intact. What is missing is the enzyme that adds repeats.'],
        [1, 'Each division removes a little sequence and nothing puts it back. The cap still works for many divisions.'],
        [10, 'The repeats are gone. Rap1 and CST have no sequence left to bind.'],
        [11, 'Other chromosomes in the cell have worn down over the same period.'],
        [12, 'Two worn ends can be joined. The fused chromosome is unstable and can break at the next division.']] }] }
    ],
    parts: [PARTS.rap1, PARTS.ku, PARTS.rpa],
    notes: ['The full model carries the same drawings with every detail left in: each phosphorylation site, a readout of how well the end is capped, and a cited caption for every panel.'],
    sources: [
      ref('Garvik et al. (1995), loss of Cdc13', 'https://www.tandfonline.com/doi/abs/10.1128/mcb.15.11.6128'),
      ref('Pardo & Marcand (2005), loss of Rap1', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1201357/'),
      ref('Maringele & Lydall (2002), loss of Ku', 'https://genesdev.cshlp.org/content/16/15/1919.short'),
      ref('Singer & Gottschling (1994), loss of telomerase', 'https://www.science.org/doi/abs/10.1126/science.7545955')]
  }
];

export { STEPS };
