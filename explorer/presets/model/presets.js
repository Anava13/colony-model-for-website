/* Explorer presets model: the trajectory presets (one colony set loaded
   into the builder) and grid presets (a sweep of colony sets). */

import { F, R, chain, simpleBranch } from '../../trajectory/model/tree.js';

/* ================= Presets ================= */

const U = (det) => ({ n: 1000, v: 40, det: det || 50 });
// Titles match the presets the dissertation's Supplemental 1 names, so a
// reader of the supplemental finds the same colony set here.
const TRAJECTORY_PRESETS = [
  { id: 'flat_control', title: 'Flat control, phi = 0.75, eps = 0', desc: 'The reference plate. Every colony divides with chance 0.75 in all 40 rounds, with no variation between colonies.', u: U(), tree: () => chain([F(0.75, 0, 40)]) },
  { id: 'flat_eps_L14', title: 'Flat with epsilon variation, level 14', desc: 'Division chance held at 0.75, with variation 0.14 between colonies.', u: U(), tree: () => chain([F(0.75, 0.14, 40)]) },
  { id: 'linear_decline_L14', title: 'Linear decline, level 14', desc: 'Division chance falls steadily from 0.82 at round 1 to 0.68 at round 40.', u: U(), tree: () => chain([R(0.82, 0.68, 0, 40)]) },
  { id: 'step_decline_L14', title: 'Step decline, level 14', desc: 'Division chance 0.82 for rounds 1 to 20, then 0.68 for rounds 21 to 40.', u: U(), tree: () => chain([F(0.82, 0, 20), F(0.68, 0, 20)]) },
  { id: 'bottleneck_L7', title: 'Bottleneck, level 7', desc: 'Division chance drops from 0.75 to 0.33 for rounds 16 to 20, then returns to 0.75.', u: U(), tree: () => chain([F(0.75, 0, 15), F(0.33, 0, 5), F(0.75, 0, 20)]) },
  { id: 'early_branch_L14', title: 'Early branch, level 14', desc: 'In 40 percent of colonies, one cell switches from 0.75 to 0.89 at round 5.', u: U(), tree: () => simpleBranch(0.75, 0.89, 5, 0.40) },
  { id: 'late_branch_L14', title: 'Late branch, level 14', desc: 'In 40 percent of colonies, one cell switches from 0.75 to 0.89 at round 35.', u: U(), tree: () => simpleBranch(0.75, 0.89, 35, 0.40) },
  { id: 'branch_A', title: 'Branch variation A', desc: 'In 40 percent of colonies, one cell switches from 0.75 up to 0.85 at round 5.', u: U(), tree: () => simpleBranch(0.75, 0.85, 5, 0.40) },
  { id: 'branch_B', title: 'Branch variation B', desc: 'A smaller switch: from 0.75 up to 0.80 at round 5.', u: U(), tree: () => simpleBranch(0.75, 0.80, 5, 0.40) },
  { id: 'branch_C', title: 'Branch variation C', desc: 'The switch reversed: from 0.85 down to 0.75 at round 5.', u: U(), tree: () => simpleBranch(0.85, 0.75, 5, 0.40) },
  { id: 'branch_D', title: 'Branch variation D', desc: 'The switch from 0.75 to 0.85 happens in 60 percent of colonies.', u: U(), tree: () => simpleBranch(0.75, 0.85, 5, 0.60) },
  { id: 'branch_E', title: 'Branch variation E', desc: 'The switch from 0.75 to 0.85 happens in 20 percent of colonies.', u: U(), tree: () => simpleBranch(0.75, 0.85, 5, 0.20) },
  { id: 'branch_F', title: 'Branch variation F', desc: 'Every dividing cell at round 5 switches from 0.75 to 0.85 with chance 0.40.', u: U(), tree: () => simpleBranch(0.75, 0.85, 5, 0.40, 'per_cell') },
  { id: 'quad_1', title: 'High phi, low eps', desc: 'Division chance 0.75, variation 0.02.', u: U(50), tree: () => chain([F(0.75, 0.02, 40)]) },
  { id: 'quad_2', title: 'High phi, high eps', desc: 'Division chance 0.75, variation 0.15.', u: U(50), tree: () => chain([F(0.75, 0.15, 40)]) },
  { id: 'quad_3', title: 'Low phi, high eps', desc: 'Division chance 0.65, variation 0.15.', u: U(50), tree: () => chain([F(0.65, 0.15, 40)]) },
  { id: 'quad_4', title: 'Low phi, low eps', desc: 'Division chance 0.65, variation 0.02.', u: U(50), tree: () => chain([F(0.65, 0.02, 40)]) }
];
const GRID_PRESETS = [
  { id: 'LibraryDiagnostic', title: 'Six trajectory families, levels 0 to 14', desc: 'Six ways of changing the flat control, each at 15 strengths. Level 0 is the flat control in every family. 90 plates.' },
  { id: 'LevelSubsetWithControl', title: 'Families at levels 7 and 14 beside the flat control', desc: 'Falling and rising versions of every family at levels 7 and 14. 22 plates.' },
  { id: 'ReversedDirection', title: 'Reversed trajectory direction', desc: 'Rising trajectories and downward switches, each beside a flat plate with the same average division chance. 20 plates.' },
  { id: 'BimodalityIsolation', title: 'Branch against shared step at the same phi change', desc: 'A switch in some colonies against the same change applied to every colony. 7 plates.' },
  { id: 'BranchModeComparison', title: 'Per-colony against per-cell branching', desc: 'A switch from 0.75 to 0.85 at round 5, applied once per colony or to every cell, at chances from 0.001 to 0.40. 14 plates.' },
  { id: 'BranchModeVariation', title: 'Branch variations A to F', desc: 'Branch variations A to F side by side. 6 plates.' },
  { id: 'BranchingProbe1', title: 'phi gap x p_branch at round 5', desc: 'Size of the switch against how many colonies switch. 117 plates.' },
  { id: 'BranchingProbe2', title: 'phi_baseline x p_branch at gap 0.10', desc: 'Starting division chance against how many colonies switch. 54 plates.' },
  { id: 'BranchingProbe3', title: 'phi gap x branch round', desc: 'Size of the switch against the round it happens. Shows how large a switch must be to add a second hump. 240 plates.' },
  { id: 'BranchingProbe4', title: 'phi gap x phi_baseline at round 5', desc: 'Size of the switch against the starting division chance. 312 plates.' },
  { id: 'FlatQuadrants', title: 'Four flat phi x eps conditions', desc: 'Division chance 0.75 or 0.65, crossed with variation 0.02 or 0.15. 4 plates.' }
];

export { U, TRAJECTORY_PRESETS, GRID_PRESETS };
