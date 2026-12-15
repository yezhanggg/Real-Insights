// Procedural tree geometry: branches as tapered tubes and leaves as crossed cards, grown level by level from a
// trunk. Ported (to TypeScript, trimmed: no wind, no trellis, no textures) from EZ-Tree by Daniel Greenheck,
// https://github.com/dgreenheck/ez-tree (src/lib/tree.js, branch.js, rng.js), MIT License:
//
//   Copyright (c) 2024 Daniel Greenheck
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
//   documentation files (the "Software"), to deal in the Software without restriction, including without limitation
//   the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
//   to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above
//   copyright notice and this permission notice shall be included in all copies or substantial portions of the
//   Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.
import * as THREE from "three";

type PerLevel = number[]; // index = branch level (0 = trunk)

export type TreeOptions = {
  seed: number;
  type: "deciduous" | "evergreen";
  levels: number;
  angle: PerLevel; // degrees from the parent, per level (index 1..)
  children: PerLevel; // children per branch, per level (index 0..levels-1)
  force: number; // growth toward +y (negative: droop)
  gnarliness: PerLevel;
  length: PerLevel;
  radius: PerLevel;
  sections: PerLevel;
  segments: PerLevel;
  start: PerLevel; // where children start along the parent (0..1), per level (index 1..)
  taper: PerLevel;
  twist: PerLevel;
  leaves: { angle: number; count: number; start: number; size: number; sizeVariance: number; double: boolean };
};

class RNG {
  private w: number;
  private z: number;
  constructor(seed: number) {
    this.w = (123456789 + seed) & 0xffffffff;
    this.z = (987654321 - seed) & 0xffffffff;
  }
  random(max = 1, min = 0) {
    this.z = (36969 * (this.z & 65535) + (this.z >> 16)) & 0xffffffff;
    this.w = (18000 * (this.w & 65535) + (this.w >> 16)) & 0xffffffff;
    const r = (((this.z << 16) + (this.w & 65535)) >>> 0) / 4294967296;
    return (max - min) * r + min;
  }
}

type Branch = { origin: THREE.Vector3; orientation: THREE.Euler; length: number; radius: number; level: number; sections: number; segments: number };
type Section = { origin: THREE.Vector3; orientation: THREE.Euler; radius: number };

const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

/** The branches (position, normal) and leaf cards (position, uv) of one tree. */
export function growTree(o: TreeOptions): { branches: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const rng = new RNG(o.seed);
  const bv: number[] = [], bn: number[] = [], bi: number[] = [];
  const lv: number[] = [], lu: number[] = [], li: number[] = [];
  const queue: Branch[] = [
    { origin: new THREE.Vector3(), orientation: new THREE.Euler(), length: o.length[0], radius: o.radius[0], level: 0, sections: o.sections[0], segments: o.segments[0] },
  ];
  const qForce = new THREE.Quaternion().setFromUnitVectors(Y, Y);

  const leaf = (origin: THREE.Vector3, orientation: THREE.Euler) => {
    const s = o.leaves.size * (1 + rng.random(o.leaves.sizeVariance, -o.leaves.sizeVariance));
    const card = (rot: number) => {
      const i = lv.length / 3;
      for (const [x, y] of [
        [-s / 2, s],
        [-s / 2, 0],
        [s / 2, 0],
        [s / 2, s],
      ]) {
        const v = new THREE.Vector3(x, y, 0).applyEuler(new THREE.Euler(0, rot, 0)).applyEuler(orientation).add(origin);
        lv.push(v.x, v.y, v.z);
      }
      lu.push(0, 1, 0, 0, 1, 0, 1, 1);
      li.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    card(0);
    if (o.leaves.double) card(Math.PI / 2);
  };

  const along = (sections: Section[], t: number) => {
    const k = Math.floor(t * (sections.length - 1));
    const a = sections[k];
    const b = sections[Math.min(k + 1, sections.length - 1)];
    const alpha = (t - k / (sections.length - 1)) * (sections.length - 1);
    const origin = new THREE.Vector3().lerpVectors(a.origin, b.origin, alpha);
    const qa = new THREE.Quaternion().setFromEuler(a.orientation);
    const qb = new THREE.Quaternion().setFromEuler(b.orientation);
    return { origin, orientation: new THREE.Euler().setFromQuaternion(qb.slerp(qa, alpha)), radius: (1 - alpha) * a.radius + alpha * b.radius };
  };

  const turned = (parent: THREE.Euler, angleDeg: number, radial: number) => {
    const q1 = new THREE.Quaternion().setFromAxisAngle(X, (angleDeg * Math.PI) / 180);
    const q2 = new THREE.Quaternion().setFromAxisAngle(Y, radial);
    const q3 = new THREE.Quaternion().setFromEuler(parent);
    return new THREE.Euler().setFromQuaternion(q3.multiply(q2.multiply(q1)));
  };

  while (queue.length) {
    const br = queue.shift()!;
    const offset = bv.length / 3;
    const ori = br.orientation.clone();
    const org = br.origin.clone();
    const secLen = br.length / br.sections / (o.type === "deciduous" ? o.levels - 1 : 1);
    const sections: Section[] = [];
    for (let i = 0; i <= br.sections; i++) {
      let r = br.radius;
      if (i === br.sections && br.level === o.levels) r = 0.001;
      else if (o.type === "deciduous") r *= 1 - o.taper[br.level] * (i / br.sections);
      else r *= 1 - i / br.sections;
      for (let j = 0; j <= br.segments; j++) {
        const a = (2 * Math.PI * (j % br.segments)) / br.segments;
        const n = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyEuler(ori);
        const v = n.clone().multiplyScalar(r).add(org);
        bv.push(v.x, v.y, v.z);
        bn.push(n.x, n.y, n.z);
      }
      sections.push({ origin: org.clone(), orientation: ori.clone(), radius: r });
      org.add(new THREE.Vector3(0, secLen, 0).applyEuler(ori));
      const g = Math.max(1, 1 / Math.sqrt(Math.max(r, 1e-3))) * o.gnarliness[br.level];
      ori.x += rng.random(g, -g);
      ori.z += rng.random(g, -g);
      const q = new THREE.Quaternion().setFromEuler(ori);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, o.twist[br.level]));
      q.rotateTowards(qForce, o.force / Math.max(r, 1e-3));
      ori.setFromQuaternion(q);
    }
    const N = br.segments + 1;
    for (let i = 0; i < br.sections; i++)
      for (let j = 0; j < br.segments; j++) {
        const v1 = offset + i * N + j;
        const v2 = v1 + 1;
        bi.push(v1, v1 + N, v2, v2, v1 + N, v2 + N);
      }
    if (o.type === "deciduous") {
      const last = sections[sections.length - 1];
      if (br.level < o.levels)
        queue.push({ origin: last.origin, orientation: last.orientation, length: o.length[br.level + 1], radius: last.radius, level: br.level + 1, sections: br.sections, segments: br.segments });
      else leaf(last.origin, last.orientation);
    }
    if (br.level === o.levels) {
      const radial = rng.random();
      for (let i = 0; i < o.leaves.count; i++) {
        const s = along(sections, rng.random(1, o.leaves.start));
        leaf(s.origin, turned(s.orientation, o.leaves.angle, 2 * Math.PI * (radial + i / o.leaves.count)));
      }
    } else if (br.level < o.levels) {
      const level = br.level + 1;
      const radial = rng.random();
      const count = o.children[br.level];
      for (let i = 0; i < count; i++) {
        const t = rng.random(1, o.start[level]);
        const s = along(sections, t);
        queue.push({
          origin: s.origin,
          orientation: turned(s.orientation, o.angle[level], 2 * Math.PI * (radial + i / count)),
          length: o.length[level] * (o.type === "evergreen" ? 1 - t : 1),
          radius: o.radius[level] * s.radius,
          level,
          sections: o.sections[level],
          segments: o.segments[level],
        });
      }
    }
  }
  const branches = new THREE.BufferGeometry();
  branches.setAttribute("position", new THREE.Float32BufferAttribute(bv, 3));
  branches.setAttribute("normal", new THREE.Float32BufferAttribute(bn, 3));
  branches.setIndex(bi);
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute("position", new THREE.Float32BufferAttribute(lv, 3));
  leaves.setAttribute("uv", new THREE.Float32BufferAttribute(lu, 2));
  leaves.setIndex(li);
  return { branches, leaves };
}
