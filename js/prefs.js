// Preferências deste navegador. A IA começa desligada: o estúdio funciona inteiro sem ela.
const KEY = 'mms.ia';
let ia = false; try { ia = localStorage.getItem(KEY) === '1'; } catch { }
export const prefs = { get ia() { return ia; }, set ia(v) { ia = !!v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { } } };
