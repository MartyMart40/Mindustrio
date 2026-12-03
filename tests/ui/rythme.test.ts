import { describe, expect, it } from 'vitest';
import { TPS } from '../../src/sim/types';
import {
  ASSAULT_IDLE_SPEED, ASSAULT_MAX_SPEED, PENDING_IDLE_MS, GLIDE_MS, SHAKE_TOUCH, SPEEDS, TIP_PIN_TOUCH_MS, TOOL_SPEED,
  easeOut, effectiveSpeed, glideAt, nextSpeed, rhythmNote, shakeScale, speedLabel, togglePosePref,
} from '../../src/ui/rythme';
import type { SpeedCtx } from '../../src/ui/rythme';
import { PREFS, defaultPref } from '../../src/ui/confort';

const TIRET = new RegExp(String.fromCharCode(8212) + '|' + String.fromCharCode(8211));
const ctx = (o: Partial<SpeedCtx> = {}): SpeedCtx => ({ tool: false, pending: false, tracing: false, pref: 'ralenti', ...o });

describe('vitesse effective', () => {
  it('Doux : la vitesse choisie est multipliée par 0,25, sans plafond', () => {
    expect(effectiveSpeed(4, ctx({ tool: true, pref: 'doux' }))).toBe(1);
    expect(effectiveSpeed(1, ctx({ tool: true, pref: 'doux' }))).toBe(0.25);
    expect(effectiveSpeed(2, ctx({ tool: true, pref: 'doux' }))).toBe(0.5);
    expect(effectiveSpeed(4, ctx({ pref: 'doux' }))).toBe(4);
    expect(effectiveSpeed(1, ctx({ tool: true, pref: 'doux', pending: true }))).toBe(0);
    expect(rhythmNote(4, 1)).toBe('temps x1');
    expect(PREFS.find((p) => p.key === 'pose')!.choices.map((c) => c.value)).toContain('doux');
    expect(PREFS.find((p) => p.key === 'pose')!.defTouch).toBe('ralenti');
  });
  it('bascule de pose : normal vers le dernier ralenti, sinon normal', () => {
    expect(togglePosePref('ralenti', 'ralenti')).toBe('normal');
    expect(togglePosePref('normal', 'ralenti')).toBe('ralenti');
    expect(togglePosePref('normal', 'doux')).toBe('doux');
    expect(togglePosePref('doux', 'doux')).toBe('normal');
  });
  it('la pause du joueur gagne toujours', () => {
    for (const pref of ['normal', 'ralenti', 'pause'] as const) expect(effectiveSpeed(0, ctx({ pref, tool: true }))).toBe(0);
  });
  it('préférence Normal : la vitesse choisie, quoi qu\'il arrive', () => {
    expect(effectiveSpeed(4, ctx({ pref: 'normal', tool: true, pending: true, tracing: true }))).toBe(4);
  });
  it('une confirmation ou un tracé arrête le temps', () => {
    expect(effectiveSpeed(1, ctx({ pending: true }))).toBe(0);
    expect(effectiveSpeed(2, ctx({ tracing: true, tool: true }))).toBe(0);
    expect(effectiveSpeed(2, ctx({ pending: true, pref: 'pause' }))).toBe(0);
  });
  it('proposition en attente : temps arrêté hors assaut, quelle que soit la durée', () => {
    expect(effectiveSpeed(1, ctx({ pending: true, idleMs: 600000 }))).toBe(0);
    expect(effectiveSpeed(4, ctx({ pending: true, assault: false, idleMs: 1e9 }))).toBe(0);
  });
  it('assaut : arrêt complet tant que le joueur manipule, ralenti 0,1 après 20 s sans geste', () => {
    expect(effectiveSpeed(1, ctx({ pending: true, assault: true, idleMs: PENDING_IDLE_MS - 1 }))).toBe(0);
    const eff = effectiveSpeed(4, ctx({ pending: true, assault: true, idleMs: PENDING_IDLE_MS }));
    expect(eff).toBe(0.1);
    expect(eff * TPS).toBeCloseTo(0.1 * TPS, 10); // tics par seconde de simulation
    expect(effectiveSpeed(0, ctx({ pending: true, assault: true, idleMs: 1e9 }))).toBe(0);
    expect(effectiveSpeed(0.05, ctx({ pending: true, assault: true, idleMs: 1e9 }))).toBe(0.05);
  });
  it('un outil en main : ralenti ou pause', () => {
    expect(effectiveSpeed(1, ctx({ tool: true }))).toBe(TOOL_SPEED);
    expect(effectiveSpeed(4, ctx({ tool: true }))).toBe(TOOL_SPEED);
    expect(effectiveSpeed(0.5, ctx({ tool: true }))).toBe(TOOL_SPEED);
    expect(effectiveSpeed(0.1, ctx({ tool: true }))).toBe(0.1);
    expect(effectiveSpeed(1, ctx({ tool: true, pref: 'pause' }))).toBe(0);
  });
  it('sans outil ni attente : la vitesse choisie', () => {
    expect(effectiveSpeed(2, ctx())).toBe(2);
    expect(effectiveSpeed(0.5, ctx({ pref: 'pause' }))).toBe(0.5);
  });
});

describe('boutons et libellés', () => {
  it('cycle : 0,5 puis 1, 2, 4, puis retour', () => {
    expect(SPEEDS).toEqual([0.5, 1, 2, 4]);
    expect(nextSpeed(1)).toBe(2);
    expect(nextSpeed(2)).toBe(4);
    expect(nextSpeed(4)).toBe(0.5);
    expect(nextSpeed(0.5)).toBe(1);
    expect(nextSpeed(3)).toBe(1);
  });
  it('libellés avec virgule', () => {
    expect(speedLabel(0.5)).toBe('x0,5');
    expect(speedLabel(4)).toBe('x4');
  });
  it('mention de rythme', () => {
    expect(rhythmNote(1, 1)).toBe('');
    expect(rhythmNote(0, 0)).toBe('');
    expect(rhythmNote(1, 0.25)).toBe('temps x0,25');
    expect(rhythmNote(4, 0)).toBe('temps arrêté');
  });
});

describe('caméra douce', () => {
  it('interpolation 1 - (1 - t)^3 et arrivée exacte', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeCloseTo(0.875, 6);
    const g = { x0: 0, y0: 0, z0: 10, x1: 10, y1: -4, z1: 20, t0: 1000 };
    const mid = glideAt(g, 1000 + GLIDE_MS / 2);
    expect(mid.done).toBe(false);
    expect(mid.x).toBeCloseTo(8.75, 6);
    expect(mid.zoom).toBeCloseTo(18.75, 6);
    expect(glideAt(g, 1000 + GLIDE_MS)).toEqual({ x: 10, y: -4, zoom: 20, done: true });
  });
});

describe('secousses', () => {
  it('coupées par la préférence, l\'outil ou le doigt posé ; réduites au doigt', () => {
    expect(shakeScale('non', false, false, false)).toBe(0);
    expect(shakeScale('oui', true, false, false)).toBe(0);
    expect(shakeScale('oui', false, true, true)).toBe(0);
    expect(shakeScale('oui', false, false, true)).toBe(SHAKE_TOUCH);
    expect(shakeScale('oui', false, false, false)).toBe(1);
  });
});

describe('réglages et textes', () => {
  it('constantes attendues', () => {
    expect(PENDING_IDLE_MS).toBe(20000);
    expect(ASSAULT_IDLE_SPEED).toBe(0.1);
    expect(TIP_PIN_TOUCH_MS).toBe(8000);
    expect(ASSAULT_MAX_SPEED).toBe(1);
  });
  it('préférences de rythme : défauts doigt et souris', () => {
    expect(defaultPref('pose', true)).toBe('ralenti');
    expect(defaultPref('pose', false)).toBe('normal');
    expect(defaultPref('assautLent', true)).toBe('oui');
    expect(defaultPref('assautLent', false)).toBe('non');
    expect(defaultPref('secousses', true)).toBe('oui');
  });
  it('aucun tiret long dans les textes', () => {
    const txt = [rhythmNote(1, 0.25), rhythmNote(1, 0), speedLabel(0.5), ...PREFS.map((p) => p.label + p.choices.map((c) => c.label).join(' '))].join(' ');
    expect(TIRET.test(txt)).toBe(false);
  });
});
