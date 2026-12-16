// Throwaway prototype helper: a tiny topic tree with fly-out timing.
import * as THREE from 'three';
import { ease, span } from './shared.js';

export function makeTree(rootTitle, rootPos = new THREE.Vector3()) {
  const nodes = [];
  function add(title, parent, pos, delay = 0) {
    const n = {
      id: nodes.length, title, parent, pos: pos.clone(), shown: parent ? parent.pos.clone() : pos.clone(),
      born: performance.now() + delay, children: [], depth: parent ? parent.depth + 1 : 0,
    };
    nodes.push(n);
    parent?.children.push(n);
    return n;
  }
  const root = add(rootTitle, null, rootPos);
  return {
    nodes, root, add,
    trail(node) { const t = []; for (let n = node; n; n = n.parent) t.unshift(n); return t; },
    /** moves each star from its parent toward its home; returns true while anything is still flying */
    tick(now, dur = 900, instant = false) {
      let moving = false;
      for (const n of nodes) {
        if (!n.parent) { n.shown.copy(n.pos); continue; }
        const k = instant ? 1 : ease.outCubic(span(now - n.born, 0, dur));
        n.shown.lerpVectors(n.parent.shown, n.pos, k);
        n.fly = k;
        if (k < 1) moving = true;
      }
      return moving;
    },
  };
}

export function growDir(node) {
  if (!node.parent) return new THREE.Vector3(0.3, 1, 0.15);
  return node.pos.clone().sub(node.parent.pos);
}
