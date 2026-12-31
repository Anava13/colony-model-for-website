"""Shared functions: used by more than one script. Every function is terminal."""

import numpy as np

RING_CHAINS = {"2": "MCM2", "3": "MCM3", "4": "MCM4", "5": "MCM5", "6": "MCM6", "7": "MCM7"}
SECOND_RING_CHAINS = {"2": "A", "3": "B", "4": "C", "5": "D", "6": "E", "7": "F"}
CENTER = np.array([139.3, 139.2, 132.3])  # axis and middle of the casting cylinder


def read_cif_atoms(path):
    """MODEL: Read protein and DNA atoms from an mmCIF file (TERMINAL)

    Returns {chain: {"xyz": Nx3 array, "number": residue number per atom, "atom": atom name per atom,
    "ca": {residue number: (xyz, residue name)}}}, using author chain IDs. Alternate conformers and later models are skipped.

    Hydrogens are left out. 7P5Z lists them and 5BK4 and 3JC5 do not, so counting them
    would make contacts and surfaces from 7P5Z disagree with the rest.
    """
    columns, chains, in_table = [], {}, False
    with open(path) as handle:
        for line in handle:
            if line.startswith("_atom_site."):
                columns.append(line.strip().split(".")[1])
                in_table = True
                continue
            if not in_table:
                continue
            if line.startswith("#"):
                break
            if not line.startswith("ATOM"):
                continue
            atom = dict(zip(columns, line.split()))
            if atom.get("pdbx_PDB_model_num", "1") != "1" or atom["label_alt_id"] not in (".", "A"):
                continue
            if atom["type_symbol"] in ("H", "D"):
                continue
            xyz = [float(atom["Cartn_x"]), float(atom["Cartn_y"]), float(atom["Cartn_z"])]
            chain = chains.setdefault(atom["auth_asym_id"], {"xyz": [], "number": [], "atom": [], "ca": {}})
            chain["xyz"].append(xyz)
            chain["number"].append(int(atom["auth_seq_id"]))
            chain["atom"].append(atom["label_atom_id"])
            if atom["label_atom_id"] == "CA":
                chain["ca"][int(atom["auth_seq_id"])] = (np.array(xyz), atom["label_comp_id"])
    for chain in chains.values():
        for key in ("xyz", "number", "atom"):
            chain[key] = np.array(chain[key])
    return chains


def find_structure_file(folder, entry):
    """MODEL: The mmCIF file of one PDB entry, ignoring letter case (TERMINAL)"""
    for path in folder.iterdir():
        if path.suffix.lower() == ".cif" and path.stem.lower() == entry.lower():
            return path
    raise FileNotFoundError(f"Missing structure: {entry}.cif")


def find_second_ring(chains):
    """MODEL: Chain of each subunit of ring 2, or none where chains A to F are other proteins (TERMINAL)

    5V8F holds one ring and names six proteins of the loading factor ORC A to F, so having the names is not enough.
    """
    if not all(chain in chains for chain in SECOND_RING_CHAINS.values()):
        return {}
    first, second = chains["2"]["ca"], chains[SECOND_RING_CHAINS["2"]]["ca"]
    common = first.keys() & second.keys()
    alike = sum(first[number][1] == second[number][1] for number in common)
    return SECOND_RING_CHAINS if common and alike > 0.9 * len(common) else {}


def pair_ring_atoms(source, reference):
    """MODEL: C-alpha pairs shared by the source and reference rings (TERMINAL)"""
    moving, fixed = [], []
    for chain in RING_CHAINS:
        for number, (xyz, name) in source[chain]["ca"].items():
            if number in reference[chain]["ca"] and reference[chain]["ca"][number][1] == name:
                moving.append(xyz)
                fixed.append(reference[chain]["ca"][number][0])
    return np.array(moving), np.array(fixed)


def fit_rigid(source, target):
    """MODEL: Least-squares rotation and translation, target = source @ R.T + t (TERMINAL)"""
    source_center, target_center = source.mean(axis=0), target.mean(axis=0)
    u, _, vt = np.linalg.svd((source - source_center).T @ (target - target_center))
    flip = np.diag([1.0, 1.0, np.sign(np.linalg.det(vt.T @ u.T))])
    rotation = vt.T @ flip @ u.T
    return rotation, target_center - rotation @ source_center


def find_atoms_near(points, atoms, cutoff):
    """MODEL: Flag each point that lies within cutoff of any atom (TERMINAL)"""
    flags = np.zeros(len(points), dtype=bool)
    if len(points) == 0 or len(atoms) == 0:
        return flags
    low, high = points.min(axis=0) - cutoff, points.max(axis=0) + cutoff
    nearby = atoms[((atoms >= low) & (atoms <= high)).all(axis=1)]
    if len(nearby) == 0:
        return flags
    for start in range(0, len(points), 500):
        block = points[start:start + 500]
        squared = ((block[:, None, :] - nearby[None, :, :]) ** 2).sum(axis=2)
        flags[start:start + 500] = squared.min(axis=1) < cutoff ** 2
    return flags
