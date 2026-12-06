import {
  addMonths, addDays, addWeeks, addQuarters, addYears,
  format, parseISO, getDay
} from 'date-fns';

const FERIADOS_FIXOS = ['01-01','04-21','05-01','09-07','10-12','11-02','11-15','12-25'];

function calcularPascoa(ano) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i2 = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i2 - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

function getFeriadosNacionaisSet(ano) {
  const set = new Set();
  FERIADOS_FIXOS.forEach(mmdd => set.add(`${ano}-${mmdd}`));
  const pascoa = calcularPascoa(ano);
  [addDays(pascoa, -47), addDays(pascoa, -48), addDays(pascoa, -2), addDays(pascoa, 60)]
    .forEach(d => set.add(format(d, 'yyyy-MM-dd')));
  return set;
}

function ajustarParaDiaUtil(dateStr, feriadosCustom = []) {
  if (!dateStr) return dateStr;
  let date = parseISO(dateStr);
  const customSet = new Set();
  feriadosCustom.forEach(f => {
    if (f.recorrente) {
      customSet.add(`${date.getFullYear()}-${f.data.substring(5)}`);
    } else {
      customSet.add(f.data);
    }
  });
  let max = 30;
  while (max > 0) {
    const dow = getDay(date);
    if (dow === 0 || dow === 6) { date = addDays(date, 1); max--; continue; }
    const ds = format(date, 'yyyy-MM-dd');
    const nacionais = getFeriadosNacionaisSet(date.getFullYear());
    if (nacionais.has(ds) || customSet.has(ds)) { date = addDays(date, 1); max--; continue; }
    break;
  }
  return format(date, 'yyyy-MM-dd');
}

function addBusinessDays(dateStr, numDays, feriadosCustom = []) {
  if (!dateStr || numDays <= 0) return dateStr;
  let date = parseISO(dateStr);
  const customSet = new Set();
  feriadosCustom.forEach(f => {
    if (f.recorrente) {
      for (let y = date.getFullYear() - 1; y <= date.getFullYear() + 1; y++) {
        customSet.add(`${y}-${f.data.substring(5)}`);
      }
    } else {
      customSet.add(f.data);
    }
  });
  let added = 0;
  let max = 100;
  while (added < numDays && max > 0) {
    date = addDays(date, 1);
    max--;
    const dow = getDay(date);
    if (dow === 0 || dow === 6) continue;
    const ds = format(date, 'yyyy-MM-dd');
    const nacionais = getFeriadosNacionaisSet(date.getFullYear());
    if (nacionais.has(ds) || customSet.has(ds)) continue;
    added++;
  }
  return format(date, 'yyyy-MM-dd');
}

function calculateDate(dateStr, frequency, amount) {
  const date = new Date(dateStr);
  switch (frequency) {
    case 'Diário': return format(addDays(date, amount), 'yyyy-MM-dd');
    case 'Semanal': return format(addWeeks(date, amount), 'yyyy-MM-dd');
    case 'Quinzenal': return format(addWeeks(date, amount * 2), 'yyyy-MM-dd');
    case 'Mensal': return format(addMonths(date, amount), 'yyyy-MM-dd');
    case 'Trimestral': return format(addQuarters(date, amount), 'yyyy-MM-dd');
    case 'Semestral': return format(addMonths(date, amount * 6), 'yyyy-MM-dd');
    case 'Anual': return format(addYears(date, amount), 'yyyy-MM-dd');
    default: return dateStr;
  }
}

function isInPeriod(dateStr, periodStart, periodEnd) {
  if (!dateStr) return false;
  const d = parseISO(dateStr);
  return d >= periodStart && d <= periodEnd;
}

export { FERIADOS_FIXOS, calcularPascoa, getFeriadosNacionaisSet, ajustarParaDiaUtil, addBusinessDays, calculateDate, isInPeriod };
