import { addDays, getDay, format, parseISO } from 'date-fns';

// Feriados nacionais fixos do Brasil (MM-DD)
const FERIADOS_FIXOS = [
  '01-01', // Confraternização Universal
  '04-21', // Tiradentes
  '05-01', // Dia do Trabalho
  '09-07', // Independência do Brasil
  '10-12', // Nossa Sra. Aparecida
  '11-02', // Finados
  '11-15', // Proclamação da República
  '12-25', // Natal
];

// Calcula Páscoa pelo algoritmo de Meeus
function calcularPascoa(ano) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

// Feriados móveis baseados na Páscoa
function feriadosMoveis(ano) {
  const pascoa = calcularPascoa(ano);
  const carnaval = addDays(pascoa, -47);
  const carnaval2 = addDays(pascoa, -48); // segunda de carnaval (opcional, mas comum)
  const sextaSanta = addDays(pascoa, -2);
  const corpusChristi = addDays(pascoa, 60);
  
  return [
    format(carnaval, 'yyyy-MM-dd'),
    format(carnaval2, 'yyyy-MM-dd'),
    format(sextaSanta, 'yyyy-MM-dd'),
    format(corpusChristi, 'yyyy-MM-dd'),
  ];
}

// Gera todos os feriados nacionais de um ano
export function getFeriadosNacionais(ano) {
  const fixos = FERIADOS_FIXOS.map(mmdd => ({
    nome: getNomeFeriado(mmdd),
    data: `${ano}-${mmdd}`,
    tipo: 'nacional',
    recorrente: true
  }));

  const pascoa = calcularPascoa(ano);
  const moveis = [
    { nome: 'Carnaval (Terça)', data: format(addDays(pascoa, -47), 'yyyy-MM-dd'), tipo: 'nacional', recorrente: false },
    { nome: 'Carnaval (Segunda)', data: format(addDays(pascoa, -48), 'yyyy-MM-dd'), tipo: 'nacional', recorrente: false },
    { nome: 'Sexta-Feira Santa', data: format(addDays(pascoa, -2), 'yyyy-MM-dd'), tipo: 'nacional', recorrente: false },
    { nome: 'Corpus Christi', data: format(addDays(pascoa, 60), 'yyyy-MM-dd'), tipo: 'nacional', recorrente: false },
  ];

  return [...fixos, ...moveis];
}

function getNomeFeriado(mmdd) {
  const map = {
    '01-01': 'Confraternização Universal',
    '04-21': 'Tiradentes',
    '05-01': 'Dia do Trabalho',
    '09-07': 'Independência do Brasil',
    '10-12': 'Nossa Sra. Aparecida',
    '11-02': 'Finados',
    '11-15': 'Proclamação da República',
    '12-25': 'Natal',
  };
  return map[mmdd] || 'Feriado';
}

// Verifica se uma data é feriado ou fim de semana
export function isFeriadoOuFimDeSemana(dateStr, feriadosCustom = []) {
  const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
  const dayOfWeek = getDay(date);
  
  // Sábado (6) ou Domingo (0)
  if (dayOfWeek === 0 || dayOfWeek === 6) return true;
  
  const formatted = format(date, 'yyyy-MM-dd');
  const ano = date.getFullYear();
  
  // Verifica feriados nacionais
  const nacionais = getFeriadosNacionais(ano);
  if (nacionais.some(f => f.data === formatted)) return true;
  
  // Verifica feriados custom
  if (feriadosCustom.some(f => {
    if (f.recorrente) {
      // Compara só mês-dia
      return f.data.substring(5) === formatted.substring(5);
    }
    return f.data === formatted;
  })) return true;
  
  return false;
}

// Ajusta a data para o próximo dia útil
export function ajustarParaDiaUtil(dateStr, feriadosCustom = []) {
  if (!dateStr) return dateStr;
  let date = typeof dateStr === 'string' ? parseISO(dateStr) : new Date(dateStr);
  
  let maxIterations = 30; // Safety
  while (isFeriadoOuFimDeSemana(date, feriadosCustom) && maxIterations > 0) {
    date = addDays(date, 1);
    maxIterations--;
  }
  
  return format(date, 'yyyy-MM-dd');
}

// Gera set de datas (string YYYY-MM-DD) de feriados + custom para um ano
export function buildFeriadoSet(ano, feriadosCustom = []) {
  const set = new Set();
  
  const nacionais = getFeriadosNacionais(ano);
  nacionais.forEach(f => set.add(f.data));
  
  feriadosCustom.forEach(f => {
    if (f.recorrente) {
      set.add(`${ano}-${f.data.substring(5)}`);
    } else if (f.data.startsWith(`${ano}`)) {
      set.add(f.data);
    }
  });
  
  return set;
}