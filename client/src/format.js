export function formatMoney(value) {
  const number = Number(value);
  if (Number.isNaN(number)) return '—';
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(number)} бел. руб.`;
}

export function formatWhen(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
}

export function yearsLabel(value) {
  const number = Number(value);
  if (Number.isNaN(number)) return '—';
  const abs = Math.abs(number) % 100;
  const last = abs % 10;
  let word = 'лет';
  if (abs < 11 || abs > 14) {
    if (last === 1) word = 'год';
    else if (last >= 2 && last <= 4) word = 'года';
  }
  return `${number} ${word}`;
}

export function errorText(error) {
  if (!error) return '';
  const details = Array.isArray(error.details)
    ? error.details.map((item) => item?.message).filter(Boolean)
    : [];
  if (details.length) return `${error.message}. ${details.join('. ')}`;
  return error.message || 'Не удалось выполнить запрос';
}

export function dateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
