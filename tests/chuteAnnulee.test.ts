import { describe, expect, it } from 'vitest';
import { RappelFinChute } from '../src/ui/chute';

describe('fin de la chute du cerveau-mère', () => {
  it('le rappel part une seule fois, à la fin comme à l’annulation', () => {
    const r = new RappelFinChute();
    let n = 0;
    r.arme(() => { n++; });
    expect(r.declenche()).toBe(true);
    expect(r.declenche()).toBe(false);
    expect(n).toBe(1);
  });

  it('sans rappel armé, rien ne se passe', () => {
    expect(new RappelFinChute().declenche()).toBe(false);
  });

  it('une nouvelle chute remplace le rappel de la précédente', () => {
    const r = new RappelFinChute();
    const vus: string[] = [];
    r.arme(() => vus.push('a'));
    r.declenche(); // la première est coupée : son rappel rend la main
    r.arme(() => vus.push('b'));
    r.declenche();
    expect(vus).toEqual(['a', 'b']);
  });
});
