import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const SEG = 32;
const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const AXES = { x: 0, y: 1, z: 2 };
const geometries = new Map();
const cached = (key, make) => {
    const hit = geometries.get(key);
    if (hit)
        return hit;
    const made = make();
    geometries.set(key, made);
    return made;
};
const clampSides = (sides) => Math.max(3, Math.min(SEG, Math.round(sides ?? SEG)));
const geometryFor = (node) => {
    const sides = clampSides(node.sides);
    switch (node.shape) {
        case 'box': return cached('box', () => new THREE.BoxGeometry(1, 1, 1));
        case 'roundBox': return cached('roundBox', () => new RoundedBoxGeometry(1, 1, 1, 4, 0.18));
        case 'cylinder': {
            const top = Math.max(0, Math.min(2, node.top ?? 1));
            return cached(`cylinder:${top}:${sides}`, () => {
                const g = new THREE.CylinderGeometry(top, 1, 1, sides);
                if (sides === 4)
                    g.rotateY(Math.PI / 4);
                return g;
            });
        }
        case 'cone': return cached(`cone:${sides}`, () => {
            const g = new THREE.ConeGeometry(1, 1, sides);
            if (sides === 4)
                g.rotateY(Math.PI / 4);
            return g;
        });
        case 'ball': return cached('ball', () => new THREE.SphereGeometry(1, SEG, 20));
        case 'dome': return cached('dome', () => new THREE.SphereGeometry(1, SEG, 12, 0, TAU, 0, Math.PI / 2));
        case 'ring': return cached('ring', () => {
            const g = new THREE.TorusGeometry(1, 0.06, 10, SEG);
            g.rotateX(Math.PI / 2);
            return g;
        });
        case 'torus': return cached('torus', () => new THREE.TorusGeometry(1, 0.06, 10, SEG));
        case 'arch': return cached('arch', () => new THREE.TorusGeometry(1, 0.05, 8, SEG, Math.PI));
        case 'vault': return cached('vault', () => {
            const g = new THREE.CylinderGeometry(1, 1, 1, SEG, 1, false, 0, Math.PI);
            g.rotateZ(Math.PI / 2);
            return g;
        });
        case 'bowl': return cached('bowl', () => {
            const g = new THREE.SphereGeometry(1, SEG, 10, 0, TAU, 0, 0.9);
            g.rotateX(Math.PI);
            g.translate(0, 1, 0);
            return g;
        });
        case 'wedge': return cached('wedge', () => {
            const shape = new THREE.Shape();
            shape.moveTo(-0.5, 0);
            shape.lineTo(0.5, 0);
            shape.lineTo(0, 1);
            shape.closePath();
            const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
            g.translate(0, 0, -0.5);
            return g;
        });
        case 'flag': return cached('flag', () => {
            const shape = new THREE.Shape();
            shape.moveTo(0, 0);
            shape.lineTo(1, -0.3);
            shape.lineTo(0, -0.6);
            shape.closePath();
            return new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
        });
        case 'beam': return cached('beam', () => {
            const g = new THREE.ConeGeometry(0.2, 1.3, 20, 1, true);
            g.rotateZ(Math.PI / 2);
            g.translate(0.65, 0, 0);
            return g;
        });
        case 'lathe': {
            const points = node.points ?? [[0, 0], [1, 0], [1, 1], [0, 1]];
            return cached(`lathe:${JSON.stringify(points)}`, () => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), SEG));
        }
        default: return cached('box', () => new THREE.BoxGeometry(1, 1, 1));
    }
};
const UNSHADOWED = new Set(['clear', 'beam', 'smoke']);
const DOUBLE_SIDED = new Set(['bowl', 'beam', 'vault', 'dome', 'flag', 'wedge']);
const doubled = new WeakMap();
const twoSided = (material) => {
    if (material.side === THREE.DoubleSide)
        return material;
    const hit = doubled.get(material);
    if (hit)
        return hit;
    const copy = material.clone();
    copy.side = THREE.DoubleSide;
    doubled.set(material, copy);
    return copy;
};
const pick = (mat, mats, state) => {
    switch (mat) {
        case 'stone': return mats.stone;
        case 'accent': return state.accent;
        case 'window': return state.status === 'running' ? mats.windowLit : state.status === 'error' ? mats.windowErr : mats.windowOff;
        case 'lamp': return mats.status[state.status] ?? mats.status.idle;
        case 'lit': return mats.windowLit;
        case 'dark': return mats.windowOff;
        case 'glass': return mats.glass;
        case 'clear': return mats.glassClear;
        case 'gold': return mats.gold;
        case 'beam': return mats.beam;
        case 'smoke': return mats.smoke;
        default: return mats.wall;
    }
};
const place = (object, node) => {
    if (node.p)
        object.position.set(node.p[0], node.p[1], node.p[2]);
    if (node.r)
        object.rotation.set(node.r[0] * DEG, node.r[1] * DEG, node.r[2] * DEG);
    if (typeof node.s === 'number')
        object.scale.setScalar(node.s);
    else if (node.s)
        object.scale.set(node.s[0], node.s[1], node.s[2]);
};
const noRaycast = () => null;
export const buildLook = (nodes, mats) => {
    const painted = [];
    const gated = [];
    const moving = [];
    const make = (node, phase) => {
        let object;
        if (node.shape) {
            const mesh = new THREE.Mesh(geometryFor(node), mats.wall);
            const mat = node.mat ?? 'wall';
            const shadow = node.shadow ?? !UNSHADOWED.has(mat);
            mesh.castShadow = shadow;
            mesh.receiveShadow = shadow;
            if (UNSHADOWED.has(mat))
                mesh.raycast = noRaycast;
            mesh.userData.twoSided = DOUBLE_SIDED.has(node.shape);
            painted.push({ mesh, mat });
            object = mesh;
        }
        else {
            const group = new THREE.Group();
            (node.parts ?? []).forEach(child => group.add(build(child, phase)));
            object = group;
        }
        place(object, node);
        if (node.when || node.minLevel !== undefined || node.maxLevel !== undefined)
            gated.push({ object, when: node.when, minLevel: node.minLevel, maxLevel: node.maxLevel });
        if (node.anim) {
            moving.push({
                object,
                anims: Array.isArray(node.anim) ? node.anim : [node.anim],
                always: !!node.always,
                phase,
                position: object.position.clone(),
                rotation: object.rotation.clone(),
                scale: object.scale.clone(),
            });
        }
        return object;
    };
    const build = (node, inherited) => {
        const phase = inherited + (node.phase ?? 0);
        const repeat = node.repeat;
        if (!repeat)
            return make(node, phase);
        const count = Math.max(1, Math.min(24, Math.round(repeat.count)));
        const holder = new THREE.Group();
        for (let i = 0; i < count; i++) {
            const slot = new THREE.Group();
            if (repeat.radius !== undefined) {
                const angle = (repeat.start ?? 0) * DEG + (TAU * i) / count;
                slot.position.set(Math.sin(angle) * repeat.radius, 0, Math.cos(angle) * repeat.radius);
                slot.rotation.y = angle;
            }
            else if (repeat.step) {
                const mid = (count - 1) / 2;
                slot.position.set(repeat.step[0] * (i - mid), repeat.step[1] * (i - mid), repeat.step[2] * (i - mid));
            }
            slot.add(make(node, phase + i / count));
            holder.add(slot);
        }
        return holder;
    };
    const object = new THREE.Group();
    nodes.forEach(node => object.add(build(node, 0)));
    const restless = moving.some(m => m.always);
    let working = false;
    let stilled = true;
    const rest = (m) => {
        m.object.position.copy(m.position);
        m.object.rotation.copy(m.rotation);
        m.object.scale.copy(m.scale);
        m.object.visible = true;
    };
    const set = (state) => {
        working = state.status === 'running' && state.motion !== false;
        const level = state.level ?? 1;
        painted.forEach(({ mesh, mat }) => {
            const material = pick(mat, mats, state);
            mesh.material = mesh.userData.twoSided ? twoSided(material) : material;
        });
        moving.forEach(rest);
        gated.forEach(g => {
            const shown = (g.when === undefined || (g.when === 'working') === (state.status === 'running'))
                && (g.minLevel === undefined || level >= g.minLevel)
                && (g.maxLevel === undefined || level <= g.maxLevel);
            g.object.visible = shown;
        });
        stilled = false;
    };
    const update = (time) => {
        if (!working && stilled && !restless)
            return;
        stilled = !working;
        moving.forEach(m => {
            if (!working && !m.always)
                return;
            const { object: o, phase } = m;
            o.position.copy(m.position);
            o.rotation.copy(m.rotation);
            o.scale.copy(m.scale);
            m.anims.forEach(anim => {
                const turn = time * anim.speed + phase * TAU;
                if (anim.type === 'spin') {
                    const axis = anim.axis ?? 'y';
                    o.rotation[axis] = m.rotation[axis] + time * anim.speed + phase * TAU;
                }
                else if (anim.type === 'sway') {
                    const axis = anim.axis ?? 'y';
                    o.rotation[axis] = m.rotation[axis] + Math.sin(turn) * anim.amount * DEG;
                }
                else if (anim.type === 'bob') {
                    const axis = AXES[anim.axis ?? 'y'];
                    o.position.setComponent(axis, m.position.getComponent(axis) + Math.sin(turn) * anim.distance);
                }
                else if (anim.type === 'pulse') {
                    o.scale.multiplyScalar(1 + Math.sin(turn) * anim.amount);
                }
                else if (anim.type === 'rise') {
                    const k = (((time * anim.speed + phase) % 1) + 1) % 1;
                    o.position.set(m.position.x + anim.to[0] * k, m.position.y + anim.to[1] * k, m.position.z + anim.to[2] * k);
                    o.scale.multiplyScalar((1 + ((anim.grow ?? 1) - 1) * k) * Math.min(1, k * 8, (1 - k) * 4));
                }
                else if (anim.type === 'orbit') {
                    o.position.set(m.position.x + Math.cos(turn) * anim.radius, m.position.y, m.position.z + Math.sin(turn) * anim.radius);
                    o.rotation.y = m.rotation.y - turn;
                }
                else if (anim.type === 'blink') {
                    o.visible = ((((time * anim.speed + phase) % 1) + 1) % 1) < (anim.duty ?? 0.5);
                }
            });
        });
    };
    return { object, animated: moving.length > 0, set, update };
};
export const lookNodes = (spec, district) => {
    if (district === undefined || !spec.districts?.length)
        return spec.parts ?? [];
    return spec.districts[district % spec.districts.length];
};
